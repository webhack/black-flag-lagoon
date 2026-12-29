'use strict';
// ───────────────────────── Ввод, HUD, главный цикл ─────────────────────────
const $ = id => document.getElementById(id);
const canvas = $('gl'), over = $('over'), octx = over.getContext('2d'), mm = $('mm').getContext('2d');
let mapImg = null, chartImg = null, mapOpen = false, paused = false, locked = false, noLock = false, dragging = false, moved = 0, lastT = 0, slow = 0, frames = 0, ready = false;

// ───────── Экраны ─────────
const panels = { pStart: () => Game.mode === 'menu', pChoice: () => !!Game.choice, pPause: () => paused, pMap: () => mapOpen, pRaid: () => !!Game.raid, pLoot: () => !!Game.spoils, pPort: () => !!Game.harbor, pOver: () => Game.mode === 'over' && Game.player.sinkT > 3, pWin: () => Game.mode === 'win' && !Game.choice };
let shown = 'pStart';
function syncPanels() {
  let cur = ''; for (const k in panels) if (!cur && panels[k]()) cur = k; if (cur === shown) return; shown = cur;
  for (const k in panels) $(k).classList.toggle('show', k === cur); document.body.classList.toggle('play', Game.mode !== 'menu'); document.body.classList.toggle('dock', !!Game.harbor); if (cur === 'pPort') { dockSel = Game.player; drawPort(); } if (cur === 'pLoot') drawLoot(); if (cur) ordOpen(false);
  if (cur && document.pointerLockElement) document.exitPointerLock();
  if (cur === 'pChoice') {
    const c = Game.choice, s = c.s, p = Game.player, pw = q => q.cls.guns * q.cls.power, cmp = (a, b, up, dn) => Math.abs(a / b - 1) < .05 ? '' : tr`${a > b ? up : dn} в ${(a > b ? a / b : b / a).toFixed(1).replace('.', Lang.dot)} раза`, diff = [cmp(pw(s), pw(p), tr('залп мощнее'), tr('залп слабее')), cmp(s.cls.turn, p.cls.turn, tr('поворачивает быстрее'), tr('поворачивает медленнее'))].filter(Boolean).join(', '); $('cTitle').textContent = tr`«${s.name}» ваш!`; $('cText').textContent = tr`${s.cls.name}, ${s.cls.guns} ${s.cls.guns < 5 ? tr('орудия') : tr('орудий')} на борт. В казне ${c.g} золотых, в трюме ${Ports.list(c.cargo)}. У вас свободно ${Ports.cap(Game) - Ports.used(Game.hold)} мест из ${Ports.cap(Game)}.`;
    for (const b of $('pChoice').querySelectorAll('button')) b.disabled = !Game.canChoose(+b.dataset.n); const few = tr('Не хватает людей: нужно хотя бы 6 матросов на два корабля.'); $('o1').textContent = !c.fleet ? tr('В эскадре уже четыре корабля, больше не удержать.') : !c.man ? few : tr`Пойдёт за вами и будет сражаться. Для груза прибавится ${s.cls.hold / 2} мест.`; $('split').style.display = c.man ? 'block' : 'none'; const r = $('sGive'); r.min = c.min; r.max = c.max; r.value = c.give; drawSplit();
    $('o2').textContent = !c.fleet ? tr('Вся команда и капитан перейдут на него, старый корабль придётся затопить.') : !c.man ? few : tr`Трюм ${s.cls.hold}, корпус ${s.maxHull}, орудий на борт ${s.cls.guns}. Сейчас у вас: ${p.cls.hold}, ${p.maxHull} и ${p.cls.guns}.${diff ? tr` По сравнению с вашим: ${diff}.` : ''}`; $('o3').textContent = tr`${c.salvage} золотых за снятые пушки. Вся команда останется с вами.`;
  }
  if (cur === 'pOver') $('oText').textContent = tr`Захвачено: ${Game.captured}. Потоплено: ${Game.sunk}. Золота на дне: ${Game.gold}.`;
  if (cur === 'pWin') $('wText').textContent = tr`Флагман короны повержен. Захвачено: ${Game.captured}, потоплено: ${Game.sunk}, золота: ${Game.gold}.`;
}
// После Esc браузер около секунды отклоняет захват, поэтому повторяем. Режим без захвата — только после трёх отказов подряд.
let lockFails = 0, lockFailT = -1e9, lockRetry = 0;
function lockFailed() {
  const t = performance.now(); if (t - lockFailT < 150) return; lockFailT = t; // событие и отказ промиса — один и тот же сбой
  if (noLock) return; if (++lockFails >= 3) { noLock = true; return; }
  clearTimeout(lockRetry); lockRetry = setTimeout(() => { if (Game.mode === 'play' && !paused && !Game.choice && !Game.harbor && !mapOpen && !locked) grab(); }, 1300);
}
function grab() { if (noLock) return; if (!canvas.requestPointerLock) { noLock = true; return; } try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(lockFailed); } catch (e) { lockFailed(); } }
function begin() { if (!ready) return; Sound.start(); if (Game.mode === 'menu') { Game.reset(); Game.msg(tr('Торговец рядом. Подойдите бортом и дайте залп')); } Game.mode = 'play'; paused = mapOpen = false; syncPanels(); if (!Game.harbor) grab(); document.activeElement && document.activeElement.blur(); }
function choose(n) { if (!Game.canChoose(n)) return; Game.choose(n); syncPanels(); if (Game.mode === 'play') grab(); document.activeElement && document.activeElement.blur(); }
$('bStart').onclick = begin; $('bResume').onclick = begin; $('bCont').onclick = begin;
$('bAgain').onclick = () => { Game.mode = 'menu'; begin(); };
for (const b of $('pChoice').querySelectorAll('button')) b.onclick = () => choose(+b.dataset.n);
function drawSplit() { const c = Game.choice; $('sA').textContent = tr`«${Game.player.name}»: ${c.total - c.give}`; $('sB').textContent = tr`«${c.s.name}»: ${c.give} из ${c.s.maxCrew}`; }
$('sGive').oninput = e => { if (Game.choice) { Game.choice.give = +e.target.value; drawSplit(); } };

// ───────── Порт ─────────
let dockSel = null;
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = tr(text); return e; };
function drawPort() {
  const q = Game.harbor; if (!q) return; const F = Game.fleet; if (!F.includes(dockSel)) dockSel = Game.player; const s = Game.fit = dockSel, g = Game.gold, at = Game.place;
  $('dName').textContent = tr(q.name); $('dGold').textContent = tr`${g} золотых`;
  const act = (label, small, on, fn, cls) => { const b = mk('button', cls, label); if (small) b.append(mk('small', '', small)); b.disabled = !on; b.onclick = () => { fn(); drawPort(); }; return b; };
  $('dTabs').replaceChildren(...F.map(x => { const b = mk('button', x === s ? 'on' : '', x.name); b.append(mk('small', '', tr`${x.cls.name}${x.isPlayer ? tr(', флагман') : ''} · корпус ${Math.round(x.hull / x.maxHull * 100)}%`)); b.setAttribute('aria-pressed', x === s); b.onclick = () => { dockSel = x; drawPort(); }; return b; }));
  const bar = (name, val, k, col) => { const d = mk('div'), r = mk('div', 'row'), w = mk('div', 'bar'), i = mk('i'); r.append(mk('span', '', name), mk('b', '', val)); i.style.transform = `scaleX(${k})`; i.style.background = col; w.append(i); d.append(r, w); return d; };
  const used = Ports.used(Game.hold), cap = Ports.cap(Game);
  $('dShip').replaceChildren(bar(tr('Корпус'), `${Math.ceil(s.hull)} / ${s.maxHull}`, s.hull / s.maxHull, 'var(--brass)'), bar(tr('Паруса'), `${Math.round(s.rig * 100)}%`, s.rig, 'var(--paper)'), bar(tr('Команда'), `${s.crew} / ${s.maxCrew}`, s.crew / s.maxCrew, 'var(--green)'), bar(tr('Трюм эскадры'), `${used} / ${cap}`, Math.min(1, used / cap), '#b99a6b'));
  $('dFlag').replaceChildren(...(s.isPlayer ? [] : [act(tr('Сделать флагманом'), Game.canFlag(s) ? tr('вы перейдёте на него') : tr('сначала продайте груз'), Game.canFlag(s), () => Game.flagship(s), 'good')]));
  // Вывески
  const cost = F.reduce((a, x) => a + Ports.repairCost(Game, x), 0), H = Object.keys(GOODS).filter(k => Game.hold[k]), lack = F.reduce((a, x) => a + x.maxCrew - x.crew, 0), note = { yard: cost > 0 ? tr`ремонт: ${cost} золотых` : tr('корабли целы'), tavern: lack ? tr`не хватает ${lack} матросов` : tr('матросы и капитаны'), market: H.length ? tr`груз на ${Ports.value(Game, q)} золотых` : tr('трюм пуст'), sails: tr`цвет парусов, от ${Math.min(...Object.keys(DYES).map(k => Ports.dyeCost(Game, s, k)))} золотых` };
  for (const k in signs) { signs[k].lastChild.textContent = note[k]; signs[k].classList.toggle('on', k === at); signs[k].setAttribute('aria-pressed', k === at); }
  $('dCard').style.display = at ? 'block' : 'none'; if (!at) return; $('dTitle').textContent = tr(PLACES[at].name); const say = t => mk('p', '', t), line = (...e) => { const d = mk('div', 'acts'); d.append(...e); return d; }, body = [], row = (x, text, btn) => { const d = mk('div', 'cap'), t = mk('div'); t.append(mk('b', '', x.name), mk('small', '', text)); d.append(t, btn); return d; };
  if (at === 'yard') {
    body.push(say(cost > 0 ? tr('Чем больше корабль, тем дороже ремонт.') : tr('Все корабли в полном порядке.')));
    for (const x of F) { const rc = Ports.repairCost(Game, x); body.push(row(x, tr`корпус ${Math.round(x.hull / x.maxHull * 100)}%, паруса ${Math.round(x.rig * 100)}%`, rc > 0 ? act(tr('Починить'), g >= rc || !g ? tr`${rc} золотых` : tr`на ${g} из ${rc} золотых`, g > 0, () => Game.repair(x)) : mk('small', 'okay', tr('цел')))); }
    if (F.length > 1 && cost > 0) body.push(line(act(tr('Починить всю эскадру'), tr`${cost} золотых`, g >= cost, () => F.forEach(x => Game.repair(x)), 'good')));
  } else if (at === 'tavern') {
    const mc = Ports.manCost(Game); const hn = Math.floor(q.hands); body.push(say(hn ? tr`Готовы пойти в море: ${hn}. Матрос просит ${mc} золотых. Новые люди собираются, пока вы плаваете.` : tr('Все, кто хотел, уже нанялись. Новые люди соберутся, пока вы плаваете. Есть ещё другие порты.')));
    for (const x of F) { const need = x.maxCrew - x.crew, can = Math.min(need, Math.floor(g / mc), hn), n = can || need, b = mk('div', 'two'); if (n > 5) b.append(act('+5', `${5 * mc}`, can >= 5, () => Game.hire(x, 5), 'good')); b.append(need && !hn ? mk('small', 'okay', tr('людей нет')) : need ? act(tr`Нанять ${n}`, tr`${n * mc} золотых`, can > 0, () => Game.hire(x, n)) : mk('small', 'okay', tr('полная'))); body.push(row(x, tr`команда ${x.crew} из ${x.maxCrew}`, b)); }
    body.push(mk('h3', '', tr('Капитаны')), say(s.cap ? tr`На корабле «${s.name}» служит ${s.cap.name}. ${s.cap.skill}: ${s.cap.text}. Новый капитан займёт это место.` : tr`На корабле «${s.name}» капитана пока нет.`));
    for (const c of q.caps) { const d = mk('div', 'cap'), t = mk('div'), p = Ports.capCost(Game, c); t.append(mk('b', '', c.name), mk('small', '', tr`${c.skill}: ${c.text}`)); d.append(t, act(tr('Нанять'), tr`${p} золотых`, g >= p, () => Game.hireCaptain(s, c))); body.push(d); } if (!q.caps.length) body.push(say(tr`Свободных капитанов нет. Следующий появится примерно через ${Math.max(1, Math.ceil((q.capT - Game.seaT) / 60))} мин плавания.`));
  } else if (at === 'sails') {
    body.push(say(tr`Красим паруса корабля «${s.name}». Чем он больше, тем дороже ткань. Череп остаётся на флаге.`)); if (Game.mask) body.push(say(tr('Пока поднят торговый флаг, паруса скрыты под купеческими.')));
    const box = mk('div', 'dyes'), hex = v => Math.round(255 * Math.pow(v, 1 / 2.2)); for (const k in DYES) { const D = DYES[k], c = Ports.dyeCost(Game, s, k), cur = s.dye === k, b = act(D.name, cur ? tr('сейчас') : tr`${c} золотых`, !cur && g >= c, () => Game.dye(s, k), 'good' + (cur ? ' on' : '')), i = mk('i'); i.style.background = `rgb(${D.c.map(hex)})`; b.prepend(i); b.setAttribute('aria-pressed', cur); box.append(b); } body.push(box);
    const L = F.filter(x => x.dye !== s.dye), sum = L.reduce((a, x) => a + Ports.dyeCost(Game, x, s.dye), 0); if (L.length) body.push(line(act(tr`Вся эскадра: ${tr(DYES[s.dye].name).toLowerCase()}`, tr`${sum} золотых`, g >= sum, () => L.forEach(x => Game.dye(x, s.dye)))));
  } else if (H.length) {
    body.push(say(tr`Занято ${used} мест из ${cap}. Цены в каждом порту свои.`)); for (const k of H) { const n = Game.hold[k], p = Ports.price(Game, q, k), r = q.rate[k], d = mk('div', 'cap'), t = mk('div'); t.append(mk('b', '', tr`${GOODS[k].name}: ${n}`), mk('small', '', tr`по ${p} золотых${r > 1.13 ? tr(', здесь дорого') : r < .87 ? tr(', здесь дёшево') : ''}`)); d.append(t, act(tr('Продать'), tr`${n * p} золотых`, true, () => Game.sell(k), 'good')); body.push(d); }
    body.push(line(act(tr('Продать всё'), tr`${Ports.value(Game, q)} золотых`, true, () => H.forEach(k => Game.sell(k)))));
  } else body.push(say(tr('Продавать нечего. Груз берут с захваченных кораблей и из ящиков на воде.')));
  $('dBody').replaceChildren(...body);
}
const signs = {}; Object.keys(PLACES).forEach((k, i) => { const b = signs[k] = mk('button', 'sign'), t = mk('b'); t.append(mk('kbd', '', i + 1), PLACES[k].name); b.append(t, mk('small')); b.onclick = () => visit(k); $('signs').append(b); });
function visit(k) { Game.place = Game.place === k ? null : k; drawPort(); document.activeElement && document.activeElement.blur(); }
const onScreen = k => { const [u, y, v] = PLACES[k].at, w = Ports.toWorld(Game.harbor, u, v), o = M4.proj(Render.VP, [w[0], y, w[1]]); return o[2] < 1 ? null : [(o[0] * .5 + .5) * innerWidth, (.5 - o[1] * .5) * innerHeight]; };
function placeSigns() { for (const k in signs) { const o = onScreen(k), e = signs[k], lim = Game.place && innerWidth > 800 ? innerWidth - 540 : innerWidth - 90; e.style.visibility = o && o[0] > 60 && o[0] < lim || !Game.place ? 'visible' : 'hidden'; if (o) e.style.transform = `translate(${clamp(o[0], 90, innerWidth - 90).toFixed(1)}px,${clamp(o[1], 70, innerHeight - 90).toFixed(1)}px) translate(-50%,-100%)`; } }
$('dBack').onclick = () => { Game.place = null; drawPort(); };
let fading = false;
function dock(fn) { if (fading) return; fading = true; $('fade').classList.add('on'); setTimeout(() => { fn(); syncPanels(); $('fade').classList.remove('on'); fading = false; }, 260); }
function leave() { dock(() => { Game.leavePort(); if (Game.mode === 'play' && !paused) setTimeout(() => { if (!Game.harbor && !paused) grab(); }); }); document.activeElement && document.activeElement.blur(); }
$('bLeave').onclick = leave;

// ───────── Ввод ─────────
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === canvas; if (locked) { lockFails = 0; noLock = false; dragging = false; clearTimeout(lockRetry); } if (was && !locked) Game.setAim(false); if (was && !locked && Game.mode === 'play' && !Game.choice && !Game.harbor && !paused && !mapOpen) { paused = true; Game.keys = {}; } });
document.addEventListener('pointerlockerror', lockFailed);
document.addEventListener('visibilitychange', () => { if (document.hidden && Game.mode === 'play' && !Game.choice) { paused = true; Game.keys = {}; syncPanels(); } Sound.hold(paused || document.hidden); });
canvas.addEventListener('mousedown', e => {
  if (Game.mode !== 'play' || paused || mapOpen || Game.raid || Game.spoils) return;
  if (Game.harbor) { let b = null, bd = 130; for (const k in PLACES) { const o = onScreen(k), d = o ? Math.hypot(o[0] - e.clientX, o[1] + 60 - e.clientY) : 1e9; if (d < bd) { bd = d; b = k; } } if (b && b !== Game.place) visit(b); return; } // щелчок по самому зданию
  if (noLock && !locked && canvas.requestPointerLock) try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (_) {} // окно могло быть не в фокусе: пробуем снова на каждом клике
  if (e.button === 2) { Game.setAim(true); return; } if (e.button) return;
  if (locked) Game.playerFire(); else { dragging = true; moved = 0; }
});
addEventListener('mouseup', e => { if (e.button === 2) Game.setAim(false); if (!e.button && dragging) { dragging = false; if (moved < 5) { if (noLock) Game.playerFire(); else grab(); } } });
addEventListener('mousemove', e => {
  if (!locked && !dragging && !(noLock && Game.aiming)) return; const ai = Game.aiming, k = (ai ? .0012 : .0021) * (locked ? 1 : 1.6), kv = ai && Game.aimInfo ? k * clamp(90 / Game.aimInfo.dist, .3, 1) : k; moved += Math.abs(e.movementX) + Math.abs(e.movementY); // вдаль прицел идёт мельче
  Game.cam.yaw -= e.movementX * k; Game.cam.pitch = clamp(Game.cam.pitch + e.movementY * kv, .015, .95);
});
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { Game.cam.dist = clamp(Game.cam.dist * (1 + Math.sign(e.deltaY) * .09), .55, 2.4); }, { passive: true });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const c = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c) && Game.mode === 'play' && !paused && !Game.choice) e.preventDefault();
  if (e.repeat) return; if (Game.choice) { const n = +c.replace(/Digit|Numpad/, ''), d = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[c], h = Game.choice; if (n >= 1 && n <= 3) choose(n); else if (d && h.man && e.target !== $('sGive')) { h.give = clamp(h.give + d, h.min, h.max); $('sGive').value = h.give; drawSplit(); } return; }
  if (mapOpen && !paused) { if (c === 'KeyM' || c === 'Escape') { e.preventDefault(); openMap(false); } return; }
  if (Game.raid) { if (c === 'KeyF') retreat(); return; } if (Game.spoils) { if (['KeyF', 'Enter', 'Escape', 'Space'].includes(c)) { e.preventDefault(); outTown(); } return; }
  if (ord.on && !paused) { const n = +c.replace(/Digit|Numpad/, ''); if (n >= 1 && n <= ORDERS.length) { giveOrder(n - 1); return; } if (c === 'Tab' || c === 'KeyV') { e.preventDefault(); const F = [null, ...Game.fleet.filter(s => !s.isPlayer)]; ord.who = F[(F.indexOf(ord.who) + 1) % F.length]; return; } if (c === 'KeyG' || c === 'Escape') { ordOpen(false); return; } }
  if (Game.harbor && !paused) { const k = Object.keys(PLACES)[+c.replace(/Digit|Numpad/, '') - 1]; if (k) visit(k); else if (c === 'Escape' && Game.place) { Game.place = null; drawPort(); } else if (c === 'KeyF' || c === 'Escape') leave(); return; }
  if (c === 'KeyN') { Sound.toggle(); Game.msg(Sound.muted ? tr('Звук выключен') : tr('Звук включён')); }
  if (c === 'KeyT') Game.todT += .17;
  if (Game.mode !== 'play') return; if (c === 'KeyP') { if (paused) begin(); else { paused = true; Game.keys = {}; } return; } if (paused) return;
  Game.keys[c] = true; if (c === 'KeyC') Game.setAim(!K_ZOOM.on); const am = AMMO_KEYS[+c.replace(/Digit|Numpad/, '') - 1]; if (am) Game.setAmmo(am);
  if (c === 'Space') Game.playerFire(); if (c === 'KeyQ') Game.playerFire(1); if (c === 'KeyE') Game.playerFire(-1); if (c === 'KeyF') { const t = Game.boardTarget(), q = Game.portHere(), no = q && Game.portBlock(); if (Game.board) Game.unhook(); else if (q && !(t && t.ok)) no ? Game.msg(tr`Порт закрыт: ${no}`, 'bad') : dock(() => Game.enterPort(q)); else { const L = Game.landHere(); if (L && L.ok && !(t && t.ok)) dock(() => Game.startRaid()); else Game.startBoard(); } }
  if (c === 'KeyB') Game.setMask(!Game.mask);
  if (c === 'KeyM') { openMap(true); return; } if (c === 'KeyG') ordOpen(true);
  if (c === 'KeyX') Game.setWarp(); if (c === 'KeyV') Game.playerKeg();
  if (c === 'KeyR') { const n = Game.nearPort(q => !q.foe); if (n) Game.msg(tr`Ремонт и наём только в пиратском порту. Ближайший: ${n.q.name}, ${Math.round(n.d)} м`); }
});
addEventListener('keyup', e => { Game.keys[e.code] = false; });
addEventListener('blur', () => { Game.keys = {}; Game.setAim(false); });

// ───────── HUD ─────────
const cache = {}, put = (id, v) => { v = tr(v); if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } }, scaleX = (el, v) => { el.style.transform = `scaleX(${clamp(v, 0, 1).toFixed(3)})`; };
const fleetRows = new Map();
// Подчинённые корабли: имя, занятие, корпус, паруса, команда
function drawFleet() {
  const A = Game.mode === 'menu' ? [] : Game.fleet.filter(s => !s.isPlayer), box = $('fleet'); for (const [s, r] of fleetRows) if (!A.includes(s)) { r.el.remove(); fleetRows.delete(s); } box.style.display = A.length ? 'block' : 'none';
  for (const s of A) {
    let r = fleetRows.get(s); if (!r) { const el = mk('div', 'ally'), top = mk('div', 'row'), name = mk('b', '', s.name), st = mk('span'), od = mk('div', 'eff'), bars = mk('div', 'tri'); od.style.color = 'var(--brass)'; top.append(name, st); r = { el, st, od, b: [['корпус', 'var(--brass)'], ['паруса', 'var(--paper)'], ['команда', 'var(--green)']].map(([t, col]) => { const w = mk('div'), v = mk('small'), b = mk('div', 'bar'), i = mk('i'); i.style.background = col; b.append(i); w.append(v, b); bars.append(w); return { t, v, i, col }; }) }; el.append(top, od, bars); box.append(el); fleetRows.set(s, r); }
    const k = [s.hull / s.maxHull, s.rig, s.crew / s.maxCrew], bad = Math.min(...k) < .35, d = Math.hypot(s.x - Game.player.x, s.z - Game.player.z), tx = Game.grap(s) ? tr('абордаж') : s.ai.mood === 'hunt' ? tr('в бою') : bad ? tr('нужен порт') : s.ai.loot ? tr('идёт за грузом') : d > 160 ? tr`отстал, ${Math.round(d / 10) * 10} м` : tr('в строю'); if (r.st.textContent !== tx) r.st.textContent = tx; r.st.style.color = bad ? '#ff9c86' : ''; const ot = Game.orderText(s); if (r.od.textContent !== ot) r.od.textContent = ot;
    r.b.forEach((q, i) => { const v = i === 2 ? tr`${q.t} ${s.crew}` : tr`${q.t} ${Math.round(k[i] * 100)}%`; if (q.v.textContent !== v) q.v.textContent = v; scaleX(q.i, k[i]); q.i.style.background = k[i] < .35 ? 'var(--red)' : q.col; });
  }
}
const gunL = $('gL').querySelector('i'), gunR = $('gR').querySelector('i');
const ammoEl = AMMO_KEYS.map((k, i) => { const d = document.createElement('div'), b = document.createElement('kbd'), s = document.createElement('small'); b.textContent = i + 1; s.textContent = tr`${AMMO[k].use} · ${AMMO[k].R} м`; d.append(b, AMMO[k].name, s); $('ammo').append(d); return d; });
const kegEl = mk('div', 'keg'); kegEl.append(mk('kbd', '', 'V'), 'Бочки', mk('small')); $('ammo').append(kegEl);
for (let i = 0; i < NEED; i++) $('pips').append(document.createElement('i'));
function hud() {
  const p = Game.player, W = innerWidth, H = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2); if (over.width !== Math.round(W * dpr) || over.height !== Math.round(H * dpr)) { over.width = Math.round(W * dpr); over.height = Math.round(H * dpr); }
  const c = octx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); if (Game.mode === 'menu') return;
  put('sName', p.name); put('vCap', p.cap ? tr`${p.cap.name}: ${tr(p.cap.skill).toLowerCase()}` : ''); put('sCls', tr`${p.cls.name}, ${p.cls.guns} ${p.cls.guns < 5 ? tr('орудия') : tr('орудий')} на борт`); put('vHull', `${Math.max(0, Math.ceil(p.hull))} / ${p.maxHull}`); put('vCrew', `${p.crew} / ${p.maxCrew}`); put('vGold', String(Game.gold)); const now = Math.round(p.set * 100), ord = Math.round(p.throttle * 100); put('vSail', Math.abs(now - ord) > 1 ? `${now}% → ${ord}%` : `${ord}%`); const sec = v => v.toFixed(1).replace('.', Lang.dot); put('vEff', tr`перезарядка ${sec(p.reloadTime)} с`); put('vPace', tr`ход до ${Math.round(p.pace * 100)}%`); put('vRig', `${Math.round(p.rig * 100)}%`); scaleX($('bRig'), p.rig); $('bRig').style.background = p.rig < .4 ? 'var(--red)' : 'var(--paper)'; ammoEl.forEach((e, i) => { const k = AMMO_KEYS[i], on = k === Game.ammo, tx = on && p.swapT > 0 ? tr`заряжаем ${sec(p.swapT)} с` : tr`${AMMO[k].use} · ${AMMO[k].R} м`; e.classList.toggle('on', on); const sm = e.lastChild; if (sm.textContent !== tx) sm.textContent = tx; });
  { const tx = p.kegs ? tr`за корму · ${p.kegs} из ${KEGS_MAX[p.type]}` : tr`готовим, ещё ${Math.ceil(KEG.regen - p.kegR)} с`, sm = kegEl.lastChild; if (sm.textContent !== tx) sm.textContent = tx; kegEl.style.opacity = p.kegs ? 1 : .6; }
  const hk = p.hull / p.maxHull; scaleX($('bHull'), hk); $('bHull').style.background = hk < .3 ? 'var(--red)' : 'var(--brass)'; scaleX($('bCrew'), p.crew / p.maxCrew); scaleX($('bSail'), p.set);
  scaleX(gunL, 1 - p.reload[1] / p.reloadT[1]); scaleX(gunR, 1 - p.reload[-1] / p.reloadT[-1]); const a = Game.aimInfo; $('gL').classList.toggle('act', !!a && a.ok && a.side === 1); $('gR').classList.toggle('act', !!a && a.ok && a.side === -1);
  const hc = Ports.cap(Game), hu = Ports.used(Game.hold); put('vHold', `${hu} / ${hc}`); scaleX($('bHold'), hu / Math.max(1, hc)); $('bHold').style.background = hu >= hc ? 'var(--red)' : '#b99a6b';
  put('gText', Game.bossT > 0 ? tr`Флагман короны через ${Math.floor(Game.bossT / 60)}:${String(Math.floor(Game.bossT % 60)).padStart(2, '0')}` : Game.boss ? tr('Цель: «Несокрушимый»') : Game.won ? tr('Свободное плавание') : tr('Захватить кораблей')); [...$('pips').children].forEach((e, i) => e.classList.toggle('on', i < Game.captured));
  const key = Game.log.map(m => m.text).join('|') + (Game.edge ? 'E' : ''); if (cache.log !== key) { cache.log = key; $('log').replaceChildren(...Game.log.map(m => { const d = document.createElement('div'); d.className = m.kind; d.textContent = m.text; return d; })); if (Game.edge) { const d = document.createElement('div'); d.className = 'bad'; d.textContent = tr('Край карты: разворачивайтесь'); $('log').append(d); } }
  const b = Game.board, t = !b && Game.boardTarget(), port = !(t && t.ok) && Game.portHere(), pr = $('prompt'); $('board').style.display = b ? 'block' : 'none'; document.body.classList.toggle('fight', !!b); pr.style.display = (t || port) && !p.sinkT ? 'block' : 'none';
  if (b) { put('bState', b.pull == null ? tr('Гарпуны!') : b.cross == null ? tr('Подтягиваем корабль') : tr('Абордаж!')); put('tA', b.a.crew); put('tB', b.b.crew); $('tug').firstElementChild.style.width = b.a.crew / Math.max(1, b.a.crew + b.b.crew) * 100 + '%'; }
  const land = !port && !(t && t.ok) && !b && Game.landHere(); if (land && !p.sinkT) { const q = land.q; pr.style.display = 'block'; pr.classList.toggle('ok', land.ok); put('prompt', land.ok ? tr`F: высадить десант (${Game.party().reduce((a, x) => a + x.n, 0)} против ${q.gar})` : q.hp <= 0 ? tr('Форт молчит: подойдите к концу причала') : tr`${q.name}: форт ${Math.ceil(q.hp / q.max * 100)}%. Подавите пушки, потом высаживайтесь`); }
  else if (port) { const no = Game.portBlock(); put('prompt', no ? tr`Порт закрыт: ${no}` : tr`F: войти в порт ${port.name}`); pr.classList.toggle('ok', !no); } else if (t) { put('prompt', t.ok ? tr('F: на абордаж!') : t.s.weak ? tr('Подойдите вплотную для абордажа') : tr`Корпус врага ${Math.round(t.s.hull / t.s.maxHull * 100)}%, команда ${Math.round(t.s.crew / t.s.maxCrew * 100)}%: для абордажа нужен корпус ниже 50% или команда ниже 40%`); pr.classList.toggle('ok', t.ok); }
  if (Game.raid) { const R = Game.raid; put('rState', R.done ? R.win ? tr('Город взят!') : tr('Десант разбит') : R.t < 6 ? tr('Десант пошёл!') : tr('Бой на набережной')); put('rA', R.A); put('rB', R.B); $('rTug').firstElementChild.style.width = R.A / Math.max(1, R.A + R.B) * 100 + '%'; }
  if (Game.harbor) { if (!Game.raid && !Game.spoils) placeSigns(); return; }
  if (mapOpen) { drawMap(); return; } drawOrders();
  drawFleet(); put('vWarp', tr`Время ×${Game.warp}`); const st = Weather.on || Weather.k > .3, hot = st && p.set > REEF + .04; $('wx').style.display = st ? 'block' : 'none'; if (st) put('wx', hot ? tr('Шторм рвёт паруса: убирайте!') : tr('Шторм: паруса убраны вовремя')); $('wx').classList.toggle('hot', hot); $('bSail').style.background = hot ? 'var(--red)' : 'var(--paper)'; put('vFlag', Game.mask ? tr('под торговым флагом') : ''); $('warp').classList.toggle('on', Game.warp > 1);
  // Метки кораблей
  c.textAlign = 'center'; const used = [], near = s => Math.hypot(s.x - p.x, s.z - p.z);
  for (const s of [...Game.ships].sort((u, v) => near(u) - near(v))) {
    if (s === p || !s.alive) continue; const d = Math.hypot(s.x - p.x, s.z - p.z); if (d > 620 * Weather.sight() && !s.isBoss) continue; const q = M4.proj(Render.VP, [s.x, s.y + s.cls.masts[0][1] + s.cls.H + 5, s.z]); if (q[2] < 1 || Math.abs(q[0]) > 1.05 || q[1] < -1.1) continue;
    const x = (q[0] * .5 + .5) * W, y = clamp((.5 - q[1] * .5) * H, 30, H), k = clamp(1.25 - d / 620, .45, 1), w = 84; if (used.some(r => Math.abs(r[0] - x) < 125 && Math.abs(r[1] - y) < 42)) continue; used.push([x, y]); c.globalAlpha = s.isBoss ? 1 : k; c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = 4;
    c.font = '600 13px "Segoe UI",sans-serif'; c.fillStyle = s.look.css; c.fillText(tr(s.name), x, y - 9); c.shadowBlur = 0; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(x - w / 2 - 1, y - 4, w + 2, 7); c.fillStyle = s.weak ? '#d9523a' : s.look.css; c.fillRect(x - w / 2, y - 3, w * s.hull / s.maxHull, 5); if (s.faction !== 'player') { c.fillStyle = '#fff'; c.fillRect(x - .5, y - 4, 1, 7); }
    c.font = '12px "Segoe UI",sans-serif'; c.fillStyle = '#e6e6dc'; c.shadowBlur = 4; c.fillText(tr`${Math.round(d)} м · команда ${s.crew}${s.rig < .97 ? tr` · паруса ${Math.round(s.rig * 100)}%` : ''}${s.struck ? tr(' · сдался') : s.hunter ? tr(' · охотник') : s.faction === 'player' || !s.ai.mood ? '' : s.ai.mood === 'flee' ? tr(' · убегает') : s.ai.target && s.ai.target.faction === 'player' ? tr(' · атакует') : tr(' · в бою')}`, x, y + 17); c.shadowBlur = 0;
  }
  // Метки портов: ближайший виден всегда, остальные вблизи
  const np = Game.nearPort(q => !q.foe), cq = Game.course && Game.course.q, pc = q => !q.foe ? '#f3ead6' : q.sack > 0 ? '#a9b7b8' : '#9cc6ff'; for (const q of World.ports) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d > 700 && (!np || q !== np.q) && q !== cq) continue; const o = M4.proj(Render.VP, [q.x, 34, q.z]); if (o[2] < 1 || Math.abs(o[0]) > .97) continue; const x = (o[0] * .5 + .5) * W, y = clamp((.5 - o[1] * .5) * H, 70, H); if (used.some(r => Math.abs(r[0] - x) < 110 && Math.abs(r[1] - y) < 38)) continue; used.push([x, y]); c.globalAlpha = .92; c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = 4; (q.foe ? castle : anchor)(c, x, y - 32, 8, pc(q)); c.font = '600 13px "Segoe UI",sans-serif'; c.fillStyle = pc(q); c.fillText(tr(q.name), x, y - 7); c.font = '12px "Segoe UI",sans-serif'; c.fillText(tr`${q === cq ? tr('курс · ') : ''}${!q.foe ? tr('порт') : q.sack > 0 ? tr('разграблен') : q.hp <= 0 ? tr('форт подавлен') : tr`форт ${Math.ceil(q.hp / q.max * 100)}%`} · ${Math.round(d)} м`, x, y + 8); c.shadowBlur = 0; }
  // Пороховые бочки рядом: свои жёлтые, чужие красные
  for (const k of Game.kegs) { const d = Math.hypot(k.x - p.x, k.z - p.z); if (d > 190 || !k.wet) continue; const o = M4.proj(Render.VP, [k.x, World.wave(k.x, k.z, Game.time) + 3.6, k.z]); if (o[2] < 1 || Math.abs(o[0]) > .98 || Math.abs(o[1]) > .98) continue; const x = (o[0] * .5 + .5) * W, y = (.5 - o[1] * .5) * H, col = k.fac === 'player' ? '#ffcf6b' : '#ff6a4d'; c.globalAlpha = clamp(1.5 - d / 150, .35, 1); c.beginPath(); c.moveTo(x, y); c.lineTo(x - 6, y - 10); c.lineTo(x + 6, y - 10); c.closePath(); c.fillStyle = col; c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 3; c.stroke(); c.fill(); c.font = '600 12px "Segoe UI",sans-serif'; const tx = tr`порох · ${Math.round(d)} м`; c.strokeText(tx, x, y - 15); c.fillText(tx, x, y - 15); }
  c.globalAlpha = 1; if (Game.mode === 'play' && !Game.board && !Game.choice && !paused) { c.strokeStyle = a && a.ok ? (a.lock ? '#ff8a5c' : '#f3ead6') : 'rgba(243,234,214,.45)'; c.lineWidth = 1.6; c.beginPath(); c.arc(W / 2, H / 2, 7, 0, TAU); c.moveTo(W / 2 - 14, H / 2); c.lineTo(W / 2 - 9, H / 2); c.moveTo(W / 2 + 9, H / 2); c.lineTo(W / 2 + 14, H / 2); c.stroke(); }
  if (a && a.sol && !paused) aimHud(c, a, p, W, H);
  minimap(p);
}
// Подписи к разметке на воде: дальность залпа, причина запрета, метры на дугах сектора
function aimHud(c, a, p, W, H) {
  const say = (s, x, y, col, f = '600 14px') => { c.font = f + ' "Segoe UI",sans-serif'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.65)'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); }; c.textAlign = 'center'; c.globalAlpha = 1;
  const rl = p.reload[a.side]; say(tr`${Math.round(a.dist)} м${a.max ? tr(' · предел') : ''}`, W / 2, H / 2 + 34, a.ok ? '#fff' : '#c9c9c0');
  const st = !a.ok ? tr('вне сектора орудий') : a.own ? tr`на линии огня свой: «${a.own.q.name}»` : rl > 0 ? tr`${p.swapT > 0 ? tr('смена снаряда') : tr('перезарядка')} ${rl.toFixed(1).replace('.', Lang.dot)} с` : a.sol.block ? tr('остров на пути ядер') : ''; if (st) say(st, W / 2, H / 2 + 52, '#ffc27a', '13px');
  if ((Game.cam.ab || 0) < .5) return; const v = p.port, b = Math.atan2(v[0] * a.side, v[1] * a.side), y = Math.atan2(a.p[0] - p.x, a.p[2] - p.z);
  const RANGE = AMMO[Game.ammo].R; for (const r of [100, 200, RANGE]) { if (r !== RANGE && r > RANGE - 45) continue; const g = b + clamp(angDiff(y, b) + .24, -.74, .74), x = p.x + Math.sin(g) * r, z = p.z + Math.cos(g) * r, q = M4.proj(Render.VP, [x, World.wave(x, z, Game.time) + 1, z]); if (q[2] > 1 && Math.abs(q[0]) < .95 && Math.abs(q[1]) < .9) say(r === RANGE ? tr`${r} м, предел` : tr`${r} м`, (q[0] * .5 + .5) * W, (.5 - q[1] * .5) * H - 5, '#ffe9b8', '600 13px'); }
}
function anchor(c, x, y, r, col) { c.strokeStyle = col; c.lineWidth = r * .28; c.lineCap = 'round'; c.beginPath(); c.arc(x, y - r * .85, r * .28, 0, TAU); c.moveTo(x, y - r * .55); c.lineTo(x, y + r); c.moveTo(x - r * .5, y - r * .2); c.lineTo(x + r * .5, y - r * .2); c.moveTo(x - r * .85, y + r * .25); c.quadraticCurveTo(x - r * .7, y + r, x, y + r); c.quadraticCurveTo(x + r * .7, y + r, x + r * .85, y + r * .25); c.stroke(); c.lineCap = 'butt'; }
function minimap(p) {
  const g = mm, R = 196, k = .34, y = Game.cam.yaw, fx = Math.sin(y), fz = Math.cos(y), rx = -fz, rz = fx, sc = k * WORLD / 512; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#16394a'; g.fillRect(0, 0, 392, 392);
  const at = (x, z) => { const dx = x - p.x, dz = z - p.z; return [R + (dx * rx + dz * rz) * k, R - (dx * fx + dz * fz) * k]; }, o = at(-WORLD / 2, -WORLD / 2);
  g.setTransform(rx * sc, -fx * sc, rz * sc, -fz * sc, o[0], o[1]); g.drawImage(mapImg, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
  for (const l of Game.loot) { const [x, y2] = at(l.x, l.z); g.fillStyle = l.men ? '#8fdc9a' : '#f0d9a0'; g.fillRect(x - 3, y2 - 3, 6, 6); }
  for (const l of Game.kegs) { const [x, y2] = at(l.x, l.z); g.fillStyle = l.fac === 'player' ? '#ffcf6b' : '#ff6a4d'; g.strokeStyle = '#08151c'; g.lineWidth = 2; g.beginPath(); g.arc(x, y2, 5, 0, TAU); g.stroke(); g.fill(); }
  const cr = Game.course; if (cr) { g.strokeStyle = '#ffd98a'; g.lineWidth = 4; g.setLineDash([10, 9]); g.beginPath(); cr.pts.forEach((v, i) => { const [x, y2] = at(...v); i ? g.lineTo(x, y2) : g.moveTo(x, y2); }); g.stroke(); g.setLineDash([]); }
  const np = Game.nearPort(q => !q.foe); for (const q of World.ports) { let [x, y2] = at(q.x, q.z); const d = Math.hypot(x - R, y2 - R); if (d > R - 24) { if ((!np || q !== np.q) && (!cr || q !== cr.q)) continue; x = R + (x - R) / d * (R - 24); y2 = R + (y2 - R) / d * (R - 24); } g.fillStyle = 'rgba(8,22,30,.85)'; g.beginPath(); g.arc(x, y2, 15, 0, TAU); g.fill(); (q.foe ? castle : anchor)(g, x, y2, 9, !q.foe ? '#e7c480' : q.sack > 0 ? '#8b989a' : '#7db4ff'); }
  for (const s of Game.ships) {
    if (!s.alive) continue; let [x, y2] = at(s.x, s.z); const d = Math.hypot(x - R, y2 - R); if (d > R - 14) { if (!s.isBoss) continue; x = R + (x - R) / d * (R - 16); y2 = R + (y2 - R) / d * (R - 16); }
    const f = s.fwd, a = Math.atan2(f[0] * rx + f[1] * rz, f[0] * fx + f[1] * fz), z = s.isPlayer ? 12 : s.isBoss ? 13 : 9; g.save(); g.translate(x, y2); g.rotate(a); g.beginPath(); g.moveTo(0, -z); g.lineTo(z * .62, z * .8); g.lineTo(0, z * .4); g.lineTo(-z * .62, z * .8); g.closePath(); g.fillStyle = s.isPlayer ? '#fff' : s.look.css; g.strokeStyle = '#08151c'; g.lineWidth = 2; g.stroke(); g.fill(); g.restore();
  }
  // Ветер
  const w = Game.wind, a = Math.atan2(w[0] * rx + w[1] * rz, w[0] * fx + w[1] * fz); g.save(); g.translate(R, R); g.rotate(a); g.translate(0, -R + 24); g.fillStyle = '#cfe6ee'; g.beginPath(); g.moveTo(0, -16); g.lineTo(7, -6); g.lineTo(-7, -6); g.fill(); g.fillRect(-1.5, -8, 3, 20); g.rotate(-a); g.font = '20px "Segoe UI",sans-serif'; g.textAlign = 'center'; g.fillText(tr('ветер'), Math.sin(a) * -34, 7 + Math.cos(a) * 30); g.restore();
}

function castle(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.moveTo(x - r * .8, y + r); c.lineTo(x - r * .8, y - r); for (const k of [-.4, -.4, 0, 0, .4, .4].entries()) { const [i, v] = k; c.lineTo(x + v * r, y - r * (i % 4 < 1 || i === 3 || i === 4 ? 1 : .55)); } c.lineTo(x + r * .8, y - r * .55); c.lineTo(x + r * .8, y + r); c.lineTo(x + r * .22, y + r); c.lineTo(x + r * .22, y + r * .3); c.lineTo(x - r * .22, y + r * .3); c.lineTo(x - r * .22, y + r); c.closePath(); c.fill(); }

// ───────── Приказы ─────────
const ord = { on: false, who: null, T: null };
const ordEl = ORDERS.map((o, i) => { const d = mk('div'), k = mk('kbd', '', i + 1); d.append(k, o.name, mk('small', '', o.hint)); $('oList').append(d); return d; });
function ordOpen(v) { if (v && (Game.mode !== 'play' || Game.harbor || Game.board || Game.choice)) return; if (v && Game.fleet.length < 2) { Game.msg(tr('Приказывать некому: захватите корабль и возьмите его в эскадру')); return; } if (ord.on === v) return; ord.on = v; ord.who = null; if (v) { Game.slow(); Game.setAim(false); } $('orders').style.display = v ? 'block' : 'none'; document.body.classList.toggle('ording', v); }
function giveOrder(i) { const o = ORDERS[i]; if (o.t && !ord.T) { Game.msg(tr('Не вижу цели: поверните взгляд на врага'), 'bad'); return; } if (Game.order(o.k, ord.who, ord.T)) ordOpen(false); }
function drawOrders() {
  if (ord.who && !ord.who.alive) ord.who = null; if (ord.on && Game.fleet.length < 2) ordOpen(false); const c = octx, p = Game.player, T = ord.on ? ord.T = Game.orderTarget() : null;
  if (ord.on) { put('oWho', ord.who ? tr`«${ord.who.name}»` : tr('вся эскадра')); put('oT', T ? tr`${T.isFort ? T.name : tr`«${T.name}»`}, ${Math.round(Math.hypot(T.x - p.x, T.z - p.z))} м` : tr('нет врагов рядом')); ordEl.forEach((e, i) => e.classList.toggle('off', ORDERS[i].t && !T || !!ORDERS[i].ship && !!T && !!T.isFort)); }
  const mark = (s, col, tx) => { const q = M4.proj(Render.VP, [s.x, s.isFort ? 6 : s.y + 5, s.z]); if (q[2] < 1 || Math.abs(q[0]) > 1 || Math.abs(q[1]) > 1) return; const x = (q[0] * .5 + .5) * innerWidth, y = (.5 - q[1] * .5) * innerHeight, r = clamp(2600 / Math.hypot(s.x - p.x, s.z - p.z), 14, 46); c.strokeStyle = col; c.lineWidth = 2.5; c.beginPath(); for (const a of [-1, 1]) for (const b of [-1, 1]) { c.moveTo(x + a * r, y + b * r * .45); c.lineTo(x + a * r, y + b * r); c.lineTo(x + a * r * .45, y + b * r); } c.stroke(); if (tx) { c.textAlign = 'center'; c.font = '600 13px "Segoe UI",sans-serif'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.7)'; c.strokeText(tx, x, y + r + 16); c.fillStyle = col; c.fillText(tx, x, y + r + 16); } };
  c.globalAlpha = 1; const done = new Set(); for (const s of Game.fleet) if (s.ord && s.ord.T && !done.has(s.ord.T)) { done.add(s.ord.T); if (s.ord.T !== T) mark(s.ord.T, 'rgba(255,207,107,.8)'); } if (T) mark(T, '#ffcf6b', tr('цель приказа'));
}

// ───────── Десант ─────────
function retreat() { const R = Game.raid; if (R && !R.done) dock(() => { if (Game.raid && !Game.raid.done) Game.raidLost(true); if (!paused) setTimeout(() => { if (!Game.harbor && !paused) grab(); }); }); }
function drawLoot() { const s = Game.spoils; $('lTitle').textContent = tr`${s.q.name} взят!`; const L = [tr`Золото: ${s.gold}`, Object.keys(s.got).length ? tr`В трюм погружено: ${Ports.list(s.got)}` : tr('Трюм уже был полон'), s.join ? tr`К вам примкнуло людей: ${s.join}` : tr('Команда и так в сборе'), tr`Погибло при штурме: ${s.lost}`]; if (s.over) L.push(tr`Не поместилось груза на ${s.over} мест`); $('lList').replaceChildren(...L.map(t => mk('li', '', t))); }
function outTown() { dock(() => { Game.leaveTown(); if (!paused) setTimeout(() => { if (!Game.harbor && !paused) grab(); }); }); document.activeElement && document.activeElement.blur(); }
$('bRetreat').onclick = retreat; $('bOut').onclick = outTown;

// ───────── Большая карта ─────────
const mp = $('mapC'), mctx = mp.getContext('2d'), route = { from: '', to: '', act: 'to', pts: null, len: 0, lane: null, S: 700 };
const town = i => i === '' ? null : World.ports[+i];
function openMap(v) {
  if (v && (Game.mode !== 'play' || Game.harbor || Game.choice || paused || !Game.player.alive)) return; mapOpen = v; Game.keys = {}; ordOpen(false); Game.setAim(false);
  if (v) { route.act = 'to'; route.from = ''; if (Game.course) route.to = String(World.ports.indexOf(Game.course.q)); const opt = (t, v) => { const o = mk('option', '', t); o.value = v; return o; }, L = World.ports.map((q, i) => opt(tr`${q.name}${q.foe ? tr(' (чужой)') : tr(' (пиратский)')}`, i)); $('mFrom').replaceChildren(opt(tr('Мой корабль'), ''), ...L.map(o => o.cloneNode(true))); $('mTo').replaceChildren(opt(tr('Выберите город'), ''), ...L); $('mFrom').value = route.from; $('mTo').value = route.to; plan(); }
  syncPanels(); if (!v && Game.mode === 'play' && !paused) grab(); document.activeElement && document.activeElement.blur();
}
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function plan() {
  const a = town(route.from), b = town(route.to), p = Game.player; route.pts = null; if (b && a !== b) { const A = a ? Towns.dockAt(a, 75) : [p.x, p.z]; route.pts = Sea.path(...A, ...Towns.dockAt(b, 75)); route.len = route.pts ? Sea.length(route.pts) : 0; }
  const info = [], say = (t, c) => info.push(mk('p', c, t)); if (!b) say(tr('Щёлкните по городу на карте или выберите его в списке.')); else if (a === b) say(tr('Это один и тот же город.')); else if (!route.pts) say(tr('Пути по воде нет.')); else { const t = route.len / Math.max(3, p.cls.speed * p.pace * p.mod('speed') * .85); say(tr`Путь ${Math.round(route.len)} м, около ${clock(t)} на полных парусах, с ускорением ×6 около ${clock(t / 6)}.`); }
  if (b) { if (!b.foe) say(tr`${b.name}: пиратский порт. Ремонт, матросы, капитаны и рынок.`); else if (b.sack > 0) say(tr`${b.name}: разграблен, оправится через ${clock(b.sack)}.`); else { const T = TOWN[b.lvl]; say(tr`${b.name}: чужой город. Форт ${Math.ceil(b.hp)} / ${b.max}, орудий ${T.guns}, гарнизон ${b.gar}. Добыча: около ${T.gold} золотых и груз на ${T.cargo} мест (${b.goods.map(k => tr(GOODS[k].name).toLowerCase()).join(', ')}).`); } }
  $('mInfo').replaceChildren(...info); $('mGo').disabled = !b; $('mGo').textContent = Game.course && Game.course.q === b ? tr('Снять курс') : tr('Проложить курс');
  const show = $('mLanes').checked; $('mList').style.display = show ? '' : 'none'; $('mList').replaceChildren(...Towns.lanes.map(L => { const n = Game.ships.filter(s => s.alive && s.faction === 'merchant' && s.lane && s.lane.L === L).length, e = mk('button', route.lane === L ? 'on' : '', tr`${L.a.name} – ${L.to}`); e.append(mk('small', '', tr`${L.goods.map(k => tr(GOODS[k].name).toLowerCase()).join(', ')} · ${Math.round(L.len)} м · купцов сейчас: ${n}`)); e.setAttribute('aria-pressed', route.lane === L); e.onclick = () => { route.lane = route.lane === L ? null : L; plan(); }; return e; }));
}
for (const [id, k] of [['mFrom', 'from'], ['mTo', 'to']]) { $(id).onchange = e => { route[k] = e.target.value; plan(); }; $(id).onfocus = () => { route.act = k; }; }
$('mLanes').onchange = plan; $('mClose').onclick = () => openMap(false); $('mGo').onclick = () => { const b = town(route.to); if (!b) return; if (Game.course && Game.course.q === b) { Game.course = null; plan(); } else { Game.setCourse(b); openMap(false); } };
const onMap = (x, z) => [(x / WORLD + .5) * route.S, (z / WORLD + .5) * route.S];
mp.onmousemove = mp.onclick = e => { const r = mp.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = -1, bd = 34; World.ports.forEach((q, i) => { const o = onMap(q.x, q.z), d = Math.hypot(o[0] - x, o[1] - y); if (d < bd) { bd = d; b = i; } }); mp.style.cursor = b < 0 ? 'default' : 'pointer'; if (e.type !== 'click' || b < 0) return; route[route.act] = String(b); $(route.act === 'to' ? 'mTo' : 'mFrom').value = b; route.act = 'to'; plan(); };
function drawMap() {
  const wide = innerWidth > 800, S = route.S = Math.floor(wide ? Math.min(innerHeight - 40, innerWidth - 400) : Math.min(innerWidth - 24, innerHeight * .5)), dpr = Math.min(devicePixelRatio || 1, 2), px = Math.round(S * dpr); if (mp.width !== px) { mp.width = mp.height = px; mp.style.width = mp.style.height = S + 'px'; }
  const c = mctx, p = Game.player, INK = '#3a2413', trace = P => { c.beginPath(); P.forEach((v, i) => { const o = onMap(...v); i ? c.lineTo(...o) : c.moveTo(...o); }); }; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1; c.imageSmoothingQuality = 'high'; c.drawImage(chartImg, 0, 0, S, S); c.lineJoin = c.lineCap = 'round';
  const v = c.createRadialGradient(S / 2, S / 2, S * .45, S / 2, S / 2, S * .75); v.addColorStop(0, 'rgba(70,40,15,0)'); v.addColorStop(1, 'rgba(70,40,15,.5)'); c.fillStyle = v; c.fillRect(0, 0, S, S); c.strokeStyle = 'rgba(58,36,19,.13)'; c.lineWidth = 1; for (let i = 1; i < 8; i++) { c.beginPath(); c.moveTo(S * i / 8, 0); c.lineTo(S * i / 8, S); c.moveTo(0, S * i / 8); c.lineTo(S, S * i / 8); c.stroke(); }
  const label = (t, x, y, f, col = INK) => { t = tr(t); c.font = f; c.textAlign = 'center'; c.lineWidth = 4; c.strokeStyle = 'rgba(232,218,182,.9)'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); };
  const arrow = (s, r, col) => { const [x, y] = onMap(s.x, s.z), f = s.fwd; c.save(); c.translate(x, y); c.rotate(Math.atan2(f[0], -f[1])); c.beginPath(); c.moveTo(0, -r); c.lineTo(r * .65, r * .8); c.lineTo(0, r * .4); c.lineTo(-r * .65, r * .8); c.closePath(); c.fillStyle = col; c.strokeStyle = '#f2e6c4'; c.lineWidth = 1.6; c.stroke(); c.fill(); c.restore(); };
  if ($('mLanes').checked) { for (const L of Towns.lanes) { const on = route.lane === L; c.strokeStyle = on ? '#1d5c3a' : 'rgba(29,92,58,.62)'; c.lineWidth = on ? 4 : 2; c.setLineDash(on ? [] : [7, 6]); trace(L.line); c.stroke(); c.setLineDash([]); if (!L.b) { const e = onMap(...L.line[L.line.length - 1]); label(tr('в Старый Свет'), clamp(e[0], 52, S - 52), clamp(e[1], 16, S - 8), 'italic 12px Georgia,serif', '#1d5c3a'); } } for (const s of Game.ships) if (s.alive && s.faction === 'merchant') arrow(s, 6, '#1d5c3a'); }
  if (route.pts) { c.strokeStyle = '#a3211b'; c.lineWidth = 3; c.setLineDash([11, 8]); trace(route.pts); c.stroke(); c.setLineDash([]); }
  for (const s of Game.ships) if (s.alive && !s.isPlayer && s.faction !== 'merchant' && (s.faction === 'player' || s.isBoss || Math.hypot(s.x - p.x, s.z - p.z) < 620)) arrow(s, 6, s.faction === 'player' ? '#1b1b1b' : s.faction === 'navy' ? '#1f4f9c' : '#a3211b');
  World.ports.forEach((q, i) => { const [x, y] = onMap(q.x, q.z), sel = String(i) === route.to || String(i) === route.from; c.beginPath(); c.arc(x, y, sel ? 16 : 13, 0, TAU); c.fillStyle = q.foe ? q.sack > 0 ? '#7d7565' : '#1f4f9c' : '#1b1511'; c.fill(); c.lineWidth = sel ? 3.5 : 2; c.strokeStyle = sel ? '#a3211b' : '#f2e6c4'; c.stroke(); (q.foe ? castle : anchor)(c, x, y, 6.5, '#f2e6c4'); label(q.name, clamp(x, 46, S - 46), y > S - 40 ? y - 22 : y + 31, '600 15px Georgia,serif'); });
  { const f = Game.fray; if (f && f.every(s => s.alive)) { const [x, y] = onMap((f[0].x + f[1].x) / 2, (f[0].z + f[1].z) / 2); c.beginPath(); c.arc(x, y, 15 + Math.sin(performance.now() / 260) * 2, 0, TAU); c.strokeStyle = '#a3211b'; c.lineWidth = 3; c.stroke(); label(tr('бой'), x, y - 22, '600 13px Georgia,serif', '#8a1c14'); } }
  { const s = Game.ships.find(s => s.alive && s.convoy && s.faction === 'merchant'); if (s) { const [x, y] = onMap(s.x, s.z); c.beginPath(); c.arc(x, y, 13 + Math.sin(performance.now() / 260) * 2, 0, TAU); c.strokeStyle = '#b8860b'; c.lineWidth = 3; c.stroke(); label(tr('конвой'), x, y - 20, '600 13px Georgia,serif', '#8a5a00'); } }
  arrow(p, 10, '#a3211b'); { const [x, y] = onMap(p.x, p.z); label(tr('Вы'), x, y - 15, '600 13px Georgia,serif', '#a3211b'); }
  const k = S / WORLD * 500; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(18, S - 16); c.lineTo(18, S - 22); c.moveTo(18, S - 18); c.lineTo(18 + k, S - 18); c.moveTo(18 + k, S - 16); c.lineTo(18 + k, S - 22); c.stroke(); label(tr('500 м'), 18 + k / 2, S - 26, '12px Georgia,serif');
  const w = Game.wind; c.save(); c.translate(S - 40, 44); c.rotate(Math.atan2(w[0], -w[1])); c.strokeStyle = c.fillStyle = INK; c.beginPath(); c.moveTo(0, 16); c.lineTo(0, -10); c.stroke(); c.beginPath(); c.moveTo(0, -19); c.lineTo(6, -7); c.lineTo(-6, -7); c.fill(); c.restore(); label(tr('ветер'), S - 40, 78, 'italic 12px Georgia,serif');
}

// ───────── Смена языка ─────────
// Надписи, которые создаются один раз, обновляем здесь. Остальное перерисовывается само
let startKey = 'Рисуем карту…';
Lang.onchange = () => {
  ammoEl.forEach((d, i) => { d.childNodes[1].textContent = tr(AMMO[AMMO_KEYS[i]].name); });
  ordEl.forEach((d, i) => { d.childNodes[1].textContent = tr(ORDERS[i].name); d.lastChild.textContent = tr(ORDERS[i].hint); });
  for (const k in signs) signs[k].firstChild.lastChild.textContent = tr(PLACES[k].name); kegEl.childNodes[1].textContent = tr('Бочки');
  for (const r of fleetRows.values()) r.el.remove(); fleetRows.clear(); put('bStart', startKey);
};
Lang.onchange();

// ───────── Цикл ─────────
function tick(dt) {
  const f = Game.choice ? .12 : ord.on ? .35 : 1; dt *= f; const real = dt, stop = paused || mapOpen; dt = stop ? 0 : Game.advance(dt); Game.camera(stop ? .001 : real); Render.setSun(Game.sunDir()); Render.hurt = Game.hurt || 0;
  Render.frame({ cam: Game.cam, time: Game.time, dt, wind: Game.wind, focus: [Game.player.x, 0, Game.player.z], ships: Game.ships.filter(s => !s.dead), inst: Game.instances(), aim: Game.aimU, fires: Game.fireU() }); hud(); syncPanels(); Sound.hold(paused || document.hidden);
}
// Адаптивное разрешение: кадр стабильно дороже 24 мс — пробуем снизить внутренний масштаб.
// Если это не ускорило кадр (упёрлись в лимит FPS, а не в видеокарту), возвращаем как было и больше не трогаем.
const auto = { off: false, before: 0 };
function adapt(raw) {
  if (auto.off || ++frames < 6) return; auto.n = (auto.n || 0) + 1; slow += (raw - slow) / Math.min(60, auto.n); auto.t = (auto.t || 0) + raw; if (auto.n < 90 && !(auto.t > 2500 && slow > 45)) return; // чем медленнее кадры, тем раньше решаем
  const avg = slow; slow = frames = auto.n = auto.t = 0;
  if (auto.before && avg < 45 && avg > auto.before * .93) { Render.scale = auto.prev; Render.quality = 1; auto.off = true; return; }
  if (avg > 24 && Render.scale > (avg > 45 ? .3 : .5)) { auto.before = avg; auto.prev = Render.scale; Render.scale = Math.max(avg > 45 ? .3 : .5, Render.scale * (avg > 45 ? .65 : .82)); if (Render.scale < .7) Render.quality = .65; if (avg > 45) Render.msaa = 0; } else auto.before = 0;
}
function loop(t) {
  requestAnimationFrame(loop); const raw = t - lastT; lastT = t;
  if (raw < 5000 && !document.hidden && !paused) adapt(raw);
  tick(clamp(raw / 1000, .001, .05));
}
function fail(e) { console.error(e); $('err').textContent = tr('Не удалось запустить игру.') + '\n' + (e && e.message || e); put('bStart', startKey = 'Ошибка'); }
// Загрузка идёт шагами с паузами: ни один шаг не держит страницу долго, иначе браузер предложит её закрыть
const progress = k => { $('bStart').textContent = tr(startKey) + ' ' + Math.round(k * 100) + '%'; };
// Подбираем качество до начала игры: меряем настоящие кадры и упрощаем картинку, пока они слишком дорогие
async function tune() {
  if (Render.soft) { Render.scale = .3; Render.msaa = 0; Render.quality = .5; $('err').textContent = tr('Браузер рисует без видеокарты, поэтому игра будет сильно тормозить. Включите аппаратное ускорение в настройках браузера и перезапустите его.'); }
  tick(.016); await gpuIdle();
  for (let i = 0; i < 4; i++) {
    const t = performance.now(); tick(.016); await gpuIdle(); const ms = performance.now() - t; if (ms < 45 || Render.scale <= .3) break;
    Render.scale = Math.max(.3, Render.scale * clamp(Math.sqrt(30 / ms), .4, .85)); Render.msaa = 0; if (Render.scale < .7) Render.quality = .65; tick(.016); await gpuIdle();
  }
}
setTimeout(async () => {
  try {
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail(new Error(tr('Потерян контекст WebGL. Обновите страницу.'))); });
    Render.init(canvas); progress(0); await pause(20); await World.generate(+new URLSearchParams(location.search).get('seed') || (Math.random() * 1e9 | 0)); await pause(0);
    await Render.prepare(k => progress(.05 + k * .75)); progress(.85); await pause(0); Render.setWorld(); mapImg = World.minimap(); await pause(0); Towns.init(); await pause(0); chartImg = World.chart(); Game.reset(); progress(.92); await tune();
    if (gl.isContextLost()) return; ready = true; $('bStart').disabled = false; put('bStart', startKey = 'Поднять паруса'); requestAnimationFrame(t => { lastT = t; loop(t); });
  } catch (e) { fail(e); }
}, 60);
