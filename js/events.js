'use strict';
// ───────────────────────── Погода и случайные события в море ─────────────────────────

// Шторм: k — сила от 0 до 1. Волны растут одинаково на CPU (World.sea) и в шейдере (uSea)
const REEF = .35; // выше этой доли парусов шторм их рвёт
const Weather = {
  k: 0, on: false, t: 0, next: 300, flash: 0, bolt: [0, 0, 0, 0], warnT: 0, boltT: 5, manT: 0,
  reset() { Object.assign(this, { k: 0, on: false, t: 0, next: rnd(200, 380), flash: 0, warnT: 0, boltT: 6, manT: 20 }); this.bolt[3] = 0; World.sea = 1; },
  begin(g, len = rnd(85, 135)) { if (this.on) return; this.on = true; this.t = len; this.warnT = g.time + 13; this.boltT = 9; g.slow(); g.msg(tr('Надвигается шторм! Уберите паруса до трети, иначе их порвёт'), 'bad'); Sound.play('thunder', 500); Sound.play('bell'); },
  update(dt, g) {
    if (g.mode === 'play') {
      if (this.on) { if ((this.t -= dt) <= 0) { this.on = false; this.next = rnd(260, 480); g.msg(tr('Шторм стихает, можно ставить паруса'), 'good'); } }
      else if (!g.harbor && !g.board && !g.choice && !(g.bossT > 0) && !g.boss && (this.next -= dt) <= 0) this.begin(g);
    } else if (g.mode === 'menu') this.on = false;
    this.k = clamp(this.k + clamp((this.on ? 1 : 0) - this.k, -dt / 16, dt / 15), 0, 1); const k = this.k; World.sea = 1 + 1.15 * smooth(0, 1, k); this.flash *= Math.exp(-dt * 7); this.bolt[3] *= Math.exp(-dt * 9); Sound.storm(k); if (k <= 0) return;
    // Молнии: вспышка сразу, гром приходит позже
    if (k > .55 && (this.boltT -= dt) <= 0) { this.boltT = rnd(4, 13); const d = rnd(300, 1500); this.flash = clamp(900 / d, .5, 1.5); this.bolt = [g.cam.yaw + rnd(-1.6, 1.6), Math.random(), d, 1]; this.rumble = (this.rumble || []).concat({ t: d / 340, d }); if (Math.random() < .5) this.boltT = Math.min(this.boltT, .16); }
    if (this.rumble) this.rumble = this.rumble.filter(r => { if ((r.t -= dt) > 0) return true; Sound.play('thunder', r.d * .35); return false; });
    // Дождь живёт в объёме вокруг камеры
    const c = g.cam, w = g.wind, f = [Math.sin(c.yaw), Math.cos(c.yaw)]; Render.emit(9, Math.min(150, dt * 5200 * k * Render.quality), [c.pos[0] + f[0] * 16 - w[0] * 6, c.pos[1] + 7, c.pos[2] + f[1] * 16 - w[1] * 6], [w[0] * 9, -25, w[1] * 9], { spread: 1.5, life: .95, size: 1, r: 27 });
    if (g.mode !== 'play' || g.harbor) return; const p = g.player; if (!p.alive) return;
    if (k > .4 && p.set > REEF + .04 && g.time > this.warnT) { this.warnT = g.time + 8; g.msg(tr('Шторм рвёт паруса! Убирайте их, держите S'), 'bad'); }
    if (k > .6 && p.set > .6 && p.crew > 6 && (this.manT -= dt) <= 0) { this.manT = rnd(16, 30); p.crew--; const m = p.men && p.men.filter(m => !m.helm); if (m && m.length) Crew.leap(p, pick(m)); g.msg(tr('Волной смыло матроса за борт'), 'bad'); }
  },
  // Действие шторма на корабль: рвёт лишние паруса, сбивает с курса, окатывает палубу
  ship(s, dt, g) {
    const k = this.k; if (k < .05 || s.sinkT) return; s.yawV += Math.sin(g.time * .83 + s.seed * 3) * .07 * k * dt * s.cls.agil;
    const over = s.set - REEF; if (k > .35 && over > 0) { s.rig = Math.max(.08, s.rig - dt * .017 * k * over / (1 - REEF)); if (Math.random() < dt * .55 * over) { s.tear(rnd(-.3, .3) * s.cls.L); const d = Math.hypot(s.x - g.cam.pos[0], s.z - g.cam.pos[2]); if (d < 300) Sound.play('rip', d); } }
    if (Math.random() < dt * 1.5 * k * (.4 + s.speed / 12) && Math.hypot(s.x - g.cam.pos[0], s.z - g.cam.pos[2]) < 260) { const L = s.cls.L, e = Math.random() < .6 ? 0 : Math.random() < .5 ? 1 : -1, q = s.world([e * s.cls.B * .5, s.cls.H * .7, e ? rnd(-.3, .3) * L : L * .47]), v = [s.fwd[0] * s.speed * .5, 6.5, s.fwd[1] * s.speed * .5]; Render.emit(2, 34, q, v, { spread: 4.2, life: 1.5, size: .13, r: 1.2 }); Render.emit(5, 9, q, [v[0], 4, v[2]], { spread: 2.6, life: 1.5, size: 1.8, r: 1 }); }
  },
  sight() { return 1 - .45 * this.k; }, // во сколько раз хуже видно
};

// ───────── События ─────────
const Events = {
  t: 40,
  reset() { this.t = rnd(35, 55); },
  tier: g => ({ sloop: 0, brig: 1, galleon: 2 })[g.player.type], // величина нашего корабля
  fame: g => g.captured + g.towns * 2 + g.sunk * .5,
  where(g, x, z) { const p = g.player, a = angDiff(Math.atan2(x - p.x, z - p.z), g.cam.yaw); return Math.abs(a) < .6 ? tr('Впереди') : Math.abs(a) > 2.5 ? tr('Позади') : a > 0 ? tr('Слева') : tr('Справа'); },
  // Свободная вода на нужном расстоянии от игрока, чаще впереди по курсу
  spot(g, a, b, r = 60) { const p = g.player; for (let i = 0; i < 70; i++) { const w = p.yaw + rnd(-1, 1) * (i < 35 ? 1.1 : 3.1), d = rnd(a, b), x = p.x + Math.sin(w) * d, z = p.z + Math.cos(w) * d; if (Math.abs(x) < 1320 && Math.abs(z) < 1320 && g.deep(x, z, r) && !g.ships.some(s => Math.hypot(s.x - x, s.z - z) < 110) && !World.ports.some(q => Math.hypot(q.x - x, q.z - z) < 330)) return [x, z]; } return null; },
  make(g, type, faction, x, z, yaw) { const s = new Ship(type, faction, x, z, yaw, pick(NAMES[faction].filter(n => !g.ships.some(q => q.name === n)).concat(NAMES[faction].every(n => g.ships.some(q => q.name === n)) ? NAMES[faction] : []))); g.ships.push(s); return g.vet(s); },
  update(dt, g) {
    if (g.mode !== 'play' || g.harbor || g.board || g.choice || !g.player.alive || g.boss || Weather.k > .5) return; if ((this.t -= dt) > 0) return; const T = this.tier(g); this.t = rnd(48, 85) - T * 9;
    const W = [['flotsam', 3], ['duel', 3]]; if (!g.ships.some(s => s.convoy)) W.push(['convoy', 2 + T]); if (this.fame(g) >= 2 && !g.ships.some(s => s.hunter)) W.push(['hunters', 1.2 + T * .8]);
    let r = Math.random() * W.reduce((a, w) => a + w[1], 0); for (const [k, w] of W) if ((r -= w) <= 0) { if (!this[k](g, T)) this.t = 12; return; }
  },
  flotsam(g, T) {
    const o = this.spot(g, 430, 560, 25); if (!o) return false; const n = 4 + (Math.random() * 4 | 0); for (let i = 0; i < n; i++) { const a = rnd(TAU), r = rnd(4, 34); g.loot.push({ x: o[0] + Math.cos(a) * r, z: o[1] + Math.sin(a) * r, yaw: rnd(TAU), kind: pick(Object.keys(GOODS)), n: 2 + (Math.random() * 4 | 0) + T * 2, t: -200 }); }
    const men = Math.random() < .55 ? 2 + (Math.random() * 4 | 0) : 0; if (men) g.loot.push({ x: o[0], z: o[1], yaw: rnd(TAU), kind: 'rum', n: 1, men, t: -200 }); g.msg(tr`${this.where(g, ...o)} дрейфует груз с погибшего корабля${men ? tr(', на обломках есть люди') : ''}`, 'good'); return true;
  },
  duel(g, T) {
    // Сперва сводим тех, кто уже ходит по морю, и только потом зовём новых из-за горизонта
    const p = g.player, far = s => Math.hypot(s.x - p.x, s.z - p.z), idle = g.ships.filter(s => s.alive && s.faction !== 'player' && !s.convoy && !s.hunter && !s.struck && !s.isBoss && !(s.ai.target && s.ai.target.faction === 'player') && far(s) > 330 && far(s) < 1500);
    let pr = null, bd = 650; for (const a of idle) if (a.faction === 'rival') for (const b of idle) if (b.faction !== 'rival') { const d = Math.hypot(a.x - b.x, a.z - b.z); if (d < bd) { bd = d; pr = [a, b]; } }
    if (pr) { const [A, B] = pr; A.ai.target = B; B.ai.target = A; A.ai.provoked = B.ai.provoked = 90; A.ai.t = B.ai.t = 20; g.fray = pr; g.msg(tr`${this.where(g, A.x, A.z)} «${A.name}» нападает на «${B.name}». Место отмечено на карте (M)`); return true; }
    const o = g.offstage(90); if (!o) return false; const ty = () => pick(T > 1 ? ['brig', 'brig', 'galleon'] : T ? ['sloop', 'brig', 'brig'] : ['sloop', 'sloop', 'brig']), m = Math.random() < .45, y = rnd(TAU), A = this.make(g, ty(), 'rival', o[0], o[1], y), B = this.make(g, ty(), m ? 'merchant' : 'navy', o[0] + Math.cos(y) * 95, o[1] - Math.sin(y) * 95, y + rnd(-.3, .3));
    if (!g.deep(B.x, B.z, 40)) { B.x = A.x + A.fwd[0] * 80; B.z = A.z + A.fwd[1] * 80; } A.ai.target = B; B.ai.target = A; A.ai.provoked = B.ai.provoked = 50; A.ai.t = B.ai.t = 12; g.fray = [A, B]; g.msg(tr`${this.where(g, ...o)} за горизонтом слышна канонада. Место отмечено на карте (M)`); Sound.play('cannon', 420, 1.2); return true;
  },
  // Конвой: гружёные купцы с казной и охрана, которая не бежит, а принимает бой
  convoy(g, T) {
    const p = g.player, C = []; for (const L of Towns.lanes) for (const e of [0, 1]) for (let i = 1; i < L.pts.length - 1; i++) { if (e && !L.b || (e ? i : L.pts.length - i) * 70 < 420) continue; const [x, z] = L.pts[i], d = Math.hypot(x - p.x, z - p.z); if (g.unseen(x, z) && g.deep(x, z, 75) && !g.ships.some(s => Math.hypot(s.x - x, s.z - z) < 120)) C.push({ L, i, d: e ? -1 : 1, x, z, dist: d }); } if (!C.length) return false;
    const c = C.sort((a, b) => a.dist - b.dist)[Math.random() * Math.min(3, C.length) | 0], nx = c.L.pts[clamp(c.i + c.d * 2, 0, c.L.pts.length - 1)], yaw = Math.atan2(nx[0] - c.x, nx[1] - c.z), fw = [Math.sin(yaw), Math.cos(yaw)], big = ['sloop', 'brig', 'galleon'][T], M = [];
    for (let i = 0; i < (T ? 2 : 1); i++) { const s = this.make(g, i ? 'brig' : T ? 'galleon' : 'brig', 'merchant', c.x - fw[0] * i * 75, c.z - fw[1] * i * 75, yaw); s.lane = { L: c.L, i: c.i, d: c.d }; s.kinds = ['silver', 'spice', 'cloth']; s.purse = Math.round(rnd(120, 200) * (1 + T * .6)); s.convoy = true; M.push(s); }
    for (let i = 0; i < Math.min(4, 1 + (T > 1 ? 1 : 0) + Math.round((g.fleet.length - 1) * .6)); i++) { const e = i ? -1 : 1, s = this.make(g, i ? 'brig' : big, 'navy', c.x + fw[1] * 55 * e - fw[0] * (i >> 1) * 60, c.z - fw[0] * 55 * e - fw[1] * (i >> 1) * 60, yaw); s.ai.gb = -(i >> 1) * 60; s.ai.guard = M[0]; s.ai.gs = e; s.convoy = true; }
    const from = c.d > 0 ? c.L.a.name : c.L.b.name, to = c.d > 0 ? c.L.to : c.L.a.name; g.msg(tr`Слух: конвой с серебром идёт из порта ${from} в ${to}. Он отмечен на карте (M)`, 'good'); return true;
  },
  hunters(g, T) {
    const o = g.offstage(110); if (!o) return false; const n = clamp(1 + Math.floor((g.fleet.length - 1) * .6 + g.threat() * 1.1 + Math.random() * .6), 1, 4), fc = Math.random() < .5 ? 'navy' : 'rival', p = g.player; let first = null;
    for (let i = 0; i < n; i++) { const s = this.make(g, i ? ['sloop', 'brig', 'brig'][T] : ['sloop', 'brig', 'galleon'][T], fc, o[0] + (i & 1) * 65, o[1] + (i >> 1) * 65, Math.atan2(p.x - o[0], p.z - o[1])); s.hunter = true; s.purse = Math.round((110 + this.fame(g) * 14) * [1, 1.6, 2.4][T] * (i ? .5 : 1)); s.ai.seen = true; first = first || s; } g.msg(tr`За вашу голову назначена награда! «${first.name}» идёт по следу`, 'bad'); Sound.play('bell'); return true;
  },
};

Object.assign(Game, {
  mask: false,
  // Чужой флаг: купцы подпускают ближе, флот и форты не стреляют, пока обман не раскрыт
  setMask(on, why) {
    if (this.mask === on) return; if (on) { const e = this.ships.find(s => s.alive && s.faction !== 'player' && s.ai.target && s.ai.target.faction === 'player' && s.ai.mood === 'hunt' && Math.hypot(s.x - this.player.x, s.z - this.player.z) < 380); if (e) { this.msg(tr`Поздно менять флаг: «${e.name}» уже нас узнал`, 'bad'); return; } }
    this.mask = on; for (const s of this.fleet) this.dress(s); if (on) for (const s of this.ships) if (s.ai.target && s.ai.target.faction === 'player' && s.ai.provoked <= 0) { s.ai.target = null; s.ai.seen = false; } this.msg(why || (on ? tr('Поднят торговый флаг: подходите ближе, до первого залпа нас примут за купца') : tr('Поднят чёрный флаг')), on ? 'good' : ''); Sound.play('load');
  },
  dress(s) { s.look = this.mask ? { ...LOOKS.merchant, css: LOOKS.player.css, shirt: LOOKS.player.shirt } : { ...LOOKS.player, sail: DYES[s.dye].c }; },
  hidden(s, d) { return this.mask && s.faction !== 'rival' && s.ai.provoked <= 0 && !s.hunter && d > (s.faction === 'navy' ? 110 : 48); },
  might: s => s.cls.guns * s.cls.power * (.4 + .6 * s.hull / s.maxHull) + s.crew * .12,
  // Купец взвешивает шансы: рядом с кораблём намного сильнее он спускает флаг
  nerve(s, T, d, dt) {
    if (s.faction !== 'merchant' || !T || T.faction !== 'player') return; const r = this.might(T) / Math.max(1, this.might(s)), hurt = 1 - s.hull / s.maxHull, near = d < 150; if (!near || r < 1.4 && hurt < .35) { s.fear = Math.max(0, (s.fear || 0) - dt * .5); return; }
    if (s.ai.guard || s.convoy && this.ships.some(q => q.alive && q.ai.guard && Math.hypot(q.x - s.x, q.z - s.z) < 350)) return; // пока охрана цела, конвой держится
    s.fear = (s.fear || 0) + dt * (.5 + (r - 1.4) * .5 + hurt * 2.2 + (d < 80 ? .5 : 0)); if (s.fear > 11) { s.struck = true; s.fear = 0; s.freeT = 100; s.look = { ...s.look, flag: [.82, .82, .8], emblem: 1.6 }; s.ai.target = null; this.msg(tr`«${s.name}» спускает флаг и сдаётся! Подойдите вплотную и жмите F`, 'good'); Sound.play('bell'); }
  },
  yielded(s, dt) { s.throttle = 0; s.rudder = 0; s.ai.mood = ''; s.ai.target = null; if (Math.hypot(s.x - this.player.x, s.z - this.player.z) > 260 && !this.grap(s) && (s.freeT -= dt) <= 0) { s.struck = false; s.look = LOOKS.merchant; this.msg(tr`«${s.name}» снова поднял паруса и уходит`); } },
  escort(s) { const G = s.ai.guard; if (!G) return false; if (!G.alive || G.faction !== 'merchant') { s.ai.guard = null; s.convoy = false; return false; } const x = G.x + G.port[0] * 55 * s.ai.gs + G.fwd[0] * (15 + (s.ai.gb || 0)), z = G.z + G.port[1] * 55 * s.ai.gs + G.fwd[1] * (15 + (s.ai.gb || 0)), d = Math.hypot(x - s.x, z - s.z); this.steer(s, d > 25 ? Math.atan2(x - s.x, z - s.z) : G.yaw, d > 70 ? .9 : clamp(G.speed / s.cls.speed + (d - 12) * .01, .05, 1)); return true; },
  // Ведомый держится сбоку и чуть позади ведущего
  follow(s) { const L = s.ai.lead; if (!L || !L.alive) return false; const x = L.x + L.port[0] * 55 * s.ai.gs - L.fwd[0] * s.ai.gb, z = L.z + L.port[1] * 55 * s.ai.gs - L.fwd[1] * s.ai.gb, d = Math.hypot(x - s.x, z - s.z); this.steer(s, d > 25 ? Math.atan2(x - s.x, z - s.z) : L.yaw, d > 70 ? 1 : clamp(L.speed / s.cls.speed + (d - 12) * .01, .05, 1)); return true; },
  prizeGold(s) { const n = s.purse || 0; s.purse = 0; return n; },
});
