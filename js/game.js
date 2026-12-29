'use strict';
// ───────────────────────── Игровая логика ─────────────────────────
const LOOKS = {
  player: { sail: [.1, .09, .088], flag: [.012, .012, .014], stripe: [.17, .026, .018], emblem: 1, css: '#ffcf6b', shirt: [[.3, .05, .035], [.5, .46, .37], [.08, .085, .11], [.28, .2, .11]] },
  navy: { sail: [.9, .87, .8], flag: [.03, .09, .4], stripe: [.5, .3, .06], emblem: 2, css: '#7db4ff', shirt: [[.035, .06, .19], [.04, .07, .22], [.55, .53, .48]] },
  merchant: { sail: [.86, .7, .46], flag: [.05, .3, .12], stripe: [.07, .17, .1], emblem: 3, css: '#8fdc9a', shirt: [[.27, .19, .1], [.12, .2, .11], [.5, .45, .36]] },
  rival: { sail: [.4, .05, .035], flag: [.25, .01, .01], stripe: [.03, .026, .026], emblem: 1, css: '#ff7a66', shirt: [[.06, .055, .055], [.27, .035, .03], [.24, .19, .13]] },
};
const FNAME = { player: 'Ваша эскадра', navy: 'Королевский флот', merchant: 'Торговец', rival: 'Багровые пираты' };
const NAMES = {
  navy: ['Непреклонный', 'Виктория', 'Король Георг', 'Гром', 'Гордость Короны', 'Аякс', 'Юнона'],
  merchant: ['Толстая Марта', 'Золотой Лев', 'Санта-Клара', 'Удача купца', 'Пряный ветер', 'Изабелла'],
  rival: ['Кровавая Мэри', 'Висельник', 'Чёрный Клык', 'Месть вдовы', 'Скорпион', 'Морской волк'],
};
const hostile = (a, b) => a !== b && !(a === 'navy' && b === 'merchant') && !(a === 'merchant' && b !== 'player' && b !== 'rival');
const GRAV = 15, NEED = 5, PEACE = 25; // PEACE — сколько секунд тишины нужно, чтобы порт открыл причал
// Снаряды: V — начальная скорость, R — дальность, err — множитель разброса, dth/daz — угловой разброс (вертикаль/горизонт), n — штук на ствол
const AMMO = {
  ball: { name: 'Ядра', use: 'корпус', V: 82, R: 290, err: 1, dth: .006, daz: 0, n: 1, r: .3 },
  chain: { name: 'Книппели', use: 'паруса', V: 72, R: 210, err: 1.1, dth: .008, daz: .008, n: 1, r: .26 },
  grape: { name: 'Картечь', use: 'команда', V: 74, R: 130, err: .8, dth: .014, daz: .035, n: 9, r: .1 },
};
const AMMO_KEYS = ['ball', 'chain', 'grape'];
const RELOAD = 4.2, SWAP = 2.8; // секунды для шлюпа с полной командой

class Ship {
  constructor(type, faction, x, z, yaw, name) {
    Object.assign(this, { type, faction, x, z, yaw, name });
    const c = this.cls = SHIP_CLASSES[type]; this.look = LOOKS[faction]; this.isPlayer = false;
    this.hull = this.maxHull = c.hull; this.crew = c.crew; this.maxCrew = c.crew;
    this.speed = c.speed * .4; this.throttle = .7; this.rudder = 0; this.yawV = 0; this.px = this.pz = 0;
    this.y = 0; this.pitch = 0; this.roll = 0; this.kick = 0; this.kickV = 0; this.reload = { 1: 0, '-1': 0 }; this.sail = .7; this.belly = 1; this.damage = 0; this.sinkT = 0; this.dead = false;
    this.ai = { t: 0, wp: null, target: null, side: Math.random() < .5 ? 1 : -1, react: 0, provoked: 0 }; this.bumpT = 0; this.fireT = 0; this.matrix = M4.pose(x, 0, z, yaw, 0, 0); this.seed = Math.random() * 100;
    // Следы боя в координатах корабля: пробоины, дыры в парусах, кровь (vec4: точка + радиус)
    this.marks = { hull: new Float32Array(64), sail: new Float32Array(96), blood: new Float32Array(32) }; this.count = { hull: 0, sail: 0, blood: 0 }; this.markI = { hull: 0, sail: 0, blood: 0 };
    this.luff = .1; this.brace = 0; this.flagA = 0; this.men = null; this.set = this.throttle; this.reloadT = { 1: 1, '-1': 1 }; this.kind = 'ball'; this.swapT = 0; this.cap = null; this.ord = null; this.lane = null; this.kegs = KEGS_MAX[type]; this.kegT = this.kegR = 0; this.dye = 'black'; this.rig = 1; // целость парусов и снастей
  }
  addMark(k, v) { const a = this.marks[k], n = a.length / 4; a.set(v, this.markI[k] * 4); this.markI[k] = (this.markI[k] + 1) % n; this.count[k] = Math.min(n, this.count[k] + 1); }
  patch(f) { for (const k of ['hull', 'sail', 'blood']) { this.count[k] = Math.floor(this.count[k] * f); this.markI[k] = this.count[k] % (this.marks[k].length / 4); } }
  // Дыра в прямом парусе, ближайшем к точке попадания
  tear(z, x, y, r) { const S = this.cls.sails; let b = null, bd = 1e9; for (const q of S) { const d = Math.abs(q.z - z) + (y === undefined ? Math.random() * 9 : Math.abs((q.yt + q.yb) / 2 - y)); if (d < bd) { bd = d; b = q; } } if (!b) return; const w = lerp(b.wB, b.wT, .5) * .85; this.addMark('sail', [x === undefined ? rnd(-w, w) : clamp(x, -w, w), y === undefined ? rnd(b.yb + .8, b.yt - .5) : clamp(y, b.yb + .5, b.yt - .4), b.z, r || rnd(.35, .85)]); }
  get fwd() { return [Math.sin(this.yaw), Math.cos(this.yaw)]; }
  get port() { return [Math.cos(this.yaw), -Math.sin(this.yaw)]; } // левый борт (+1)
  get alive() { return !this.dead && !this.sinkT; }
  get weak() { return this.struck || this.hull < this.maxHull * .5 || this.crew < this.maxCrew * .4; }
  // Рабочие руки: от 1 при полной команде до .3, когда людей почти нет. Замедляет пушки и работу с парусами
  get hands() { return .3 + .7 * clamp(this.crew / this.maxCrew, 0, 1); }
  mod(k) { return this.cap && this.cap.m[k] || 1; } // умение капитана: множитель
  get reloadTime() { return RELOAD * this.cls.work / this.hands * this.mod('reload') * (1 + .35 * Weather.k); }
  // Какая доля полного хода доступна при нынешних парусах и корпусе
  get pace() { return (this.faction === 'merchant' ? .58 : 1) * (.15 + .85 * this.rig) * (this.isPlayer ? .75 + .25 * this.hull / this.maxHull : .4 + .6 * this.hull / this.maxHull); }
  // Сменить снаряд: заряды достают из стволов обоих бортов
  load(kind) { if (this.kind === kind) return; this.kind = kind; const t = this.swapT = SWAP * this.cls.work / this.hands; for (const s of [1, -1]) if (this.reload[s] < t) this.reload[s] = this.reloadT[s] = t; }
  // Высота, в которую целят снарядом: борт, паруса или палуба
  aimY(kind) { const c = this.cls; return kind === 'chain' ? c.sails.reduce((a, q) => a + (q.yt + q.yb) / 2, 0) / c.sails.length * .85 : kind === 'grape' ? c.H + .9 : 1.6; }
  world(p) { return M4.pt(this.matrix, p); }

  update(dt, g) {
    const c = this.cls, f = this.fwd, sunk = this.sinkT > 0;
    if (sunk) { this.throttle = 0; this.rudder = 0; this.sinkT += dt; }
    const w = g.wind, wl = Math.hypot(w[0], w[1]), wind = .82 + .22 * (f[0] * w[0] + f[1] * w[1]) / wl;
    const held = !!g.grap(this);
    const target = held ? 0 : c.speed * Math.min(1.12, this.set + Weather.k * .3 * Math.min(1, this.set * 4)) * wind * this.pace * this.mod('speed');
    // throttle — приказ, set — сколько парусов команда успела поставить или убрать
    const rate = .5 / c.work * this.hands * this.mod('sail') * dt; this.set += clamp(this.throttle - this.set, -rate, rate); this.swapT = Math.max(0, this.swapT - dt);
    this.speed += (target - this.speed) * (1 - Math.exp(-dt * (held ? 1.6 : (target > this.speed ? .42 : .55) * c.agil)));
    this.yawV += ((held ? 0 : this.rudder) * c.turn * this.mod('turn') * (.65 + .35 * this.rig) * (.3 + .7 * clamp(this.speed / c.speed, 0, 1)) - this.yawV) * (1 - Math.exp(-dt * 1.8 * c.agil));
    Weather.ship(this, dt, g); this.yaw += this.yawV * dt;
    this.x += (f[0] * this.speed + this.px) * dt; this.z += (f[1] * this.speed + this.pz) * dt;
    const dr = Math.exp(-dt * 1.7); this.px *= dr; this.pz *= dr;
    Ports.block(this, dt);
    // Мели и берега
    this.bumpT -= dt;
    for (const k of [.5, .25, 0, -.25, -.48]) {
      const x = this.x + f[0] * c.L * k, z = this.z + f[1] * c.L * k, pen = World.height(x, z) + c.D + .4;
      if (pen > 0) {
        const n = World.grad(x, z), l = Math.hypot(n[0], n[1]) || 1, s = Math.min(pen, 3) * 3.2;
        this.px -= n[0] / l * s * dt * 9; this.pz -= n[1] / l * s * dt * 9; this.x -= n[0] / l * pen * dt * 1.5; this.z -= n[1] / l * pen * dt * 1.5; this.speed *= Math.exp(-dt * 2.6);
        if (this.bumpT <= 0 && this.speed > 5) { this.bumpT = 1.5; g.damage(this, this.speed * .7, null); if (this.isPlayer) { g.msg(tr('Мель! Уводите нос от берега'), 'bad'); g.shake = .5; Sound.play('crunch'); } }
      }
    }
    const lim = WORLD / 2 - 90; if (Math.abs(this.x) > lim || Math.abs(this.z) > lim) { this.x = clamp(this.x, -lim, lim); this.z = clamp(this.z, -lim, lim); if (this.isPlayer) g.edge = 1; }
    // Плавучесть: пять точек корпуса на волнах Герстнера
    const p = this.port, hl = c.L * .38, hb = c.B * .42, W = (a, b) => World.wave(this.x + f[0] * a + p[0] * b, this.z + f[1] * a + p[1] * b, g.time);
    const B = W(hl, 0), S = W(-hl, 0), P = W(0, hb), R = W(0, -hb), C = W(0, 0), e = 1 - Math.exp(-dt * 3.2);
    this.kickV += (-this.kick * 16 - this.kickV * 2.6) * dt; this.kick += this.kickV * dt;
    let ty = (B + S + P + R + C * 2) / 6 * .85, tp = -Math.atan2(B - S, 2 * hl) * .8, rl = Math.atan2(P - R, 2 * hb) * (.5 + .22 * Weather.k) + this.yawV * this.speed * .012 + this.kick;
    if (sunk) { const k = this.sinkT; ty -= k * k * .16 + k * .25; tp += Math.min(.75, k * .06) * (this.seed > 50 ? 1 : -1); rl += Math.min(.9, k * .075) * this.ai.side; }
    this.y += (ty - this.y) * e; this.pitch += (tp - this.pitch) * e; this.roll += (rl - this.roll) * e;
    this.matrix = M4.pose(this.x, this.y, this.z, this.yaw, this.pitch, this.roll);
    this.sail += ((g.harbor && g.place === 'sails' && (g.fit || g.player) === this ? .96 : held || sunk ? .12 : .12 + .88 * this.set) - this.sail) * (1 - Math.exp(-dt * 1.4)); 
    // Паруса: рей брасопится к ветру; против ветра полотнища теряют тягу и полощут
    const wa = Math.atan2(w[0], w[1]), rel = angDiff(wa, this.yaw), cs = Math.cos(rel), gust = .5 + .32 * Math.sin(g.time * .43 + this.seed) + .18 * Math.sin(g.time * 1.31 + this.seed * 2), q = 1 - Math.exp(-dt * 1.1);
    this.belly += (lerp(.12, 1.02, smooth(-.75, .35, cs)) * (.82 + .26 * gust) - this.belly) * q; this.luff += (clamp(smooth(.15, -.8, cs) * .85 + .1 + .16 * gust * gust + Math.abs(this.yawV) * .35, 0, 1) - this.luff) * q;
    this.brace += (clamp(rel * .5, -.5, .5) - this.brace) * (1 - Math.exp(-dt * .7)); this.flagA += angDiff(rel + Math.PI, this.flagA) * (1 - Math.exp(-dt * 2.5));
    this.damage = clamp(1 - this.hull / this.maxHull, 0, 1); const mend = this.cap && this.cap.m.mend || 1; if (!sunk && this.rig < (mend > 1 ? 1 : .5)) this.rig = Math.min(1, this.rig + dt * .0025 * mend); // в море команда латает снасти только до половины, полностью чинят в порту
    for (const s of [1, -1]) this.reload[s] = Math.max(0, this.reload[s] - dt);
    this.fx(dt, g, f, p);
    if (sunk && (this.sinkT > 16 || this.y < -c.H - 32)) this.dead = true;
  }

  fx(dt, g, f, p) {
    const c = this.cls, d = Math.hypot(this.x - g.cam.pos[0], this.z - g.cam.pos[2]); if (d > 900) return; const v = clamp(this.speed / 13, 0, 1.2);
    if (!this.sinkT) Render.stamp(this.x - f[0] * c.L * .06, this.z - f[1] * c.L * .06, c.B * .82, c.L * .6, this.yaw, clamp(.12 + v * .8, 0, .85), 0);
    else if (this.sinkT < 9) { Render.stamp(this.x, this.z, c.L * .5, c.L * .5, 0, .75, 1); if (Math.random() < dt * 25) Render.emit(5, 2, [this.x + rnd(-1, 1) * c.L * .3, .5, this.z + rnd(-1, 1) * c.L * .3], [0, 3, 0], { spread: 2.5, life: 1.8, size: 2.4 }); }
    if (d > 420) return;
    if (v > .4 && Math.random() < dt * 40 * v) for (const s of [1, -1]) {
      const b = [this.x + f[0] * c.L * .46 + p[0] * s * .7, this.y + .5, this.z + f[1] * c.L * .46 + p[1] * s * .7];
      Render.emit(2, 2, b, [f[0] * this.speed * .7 + p[0] * s * 3.4, 3.2 * v, f[1] * this.speed * .7 + p[1] * s * 3.4], { spread: 1.7, life: .9, size: .1 }); if (Math.random() < .4) Render.emit(5, 1, b, [f[0] * this.speed * .5 + p[0] * s * 2, 1.6, f[1] * this.speed * .5 + p[1] * s * 2], { spread: 1, life: 1.1, size: 1 });
    }
    if (this.damage > .45 && this.y > -3 && !g.grap(this) && !(g.choice && g.choice.s === this)) { const k = this.damage - .35, b = this.world([Math.sin(this.seed) * c.B * .2, c.H, Math.cos(this.seed * 3) * c.L * .22]); if (Math.random() < dt * 16 * k) Render.emit(6, 1, b, [0, 2.5, 0], { spread: .8, life: 4.5, size: 1.5, r: .7 }); if (this.damage > .6 && Math.random() < dt * 34 * k) Render.emit(1, 1, b, [0, 2, 0], { spread: .8, life: .7, size: .75, r: .9 }); if (this.damage > .6 && Math.random() < dt * 5) Render.emit(3, 1, b, [0, 4, 0], { spread: 2, life: 1.6, size: .06 }); }
  }
}

const Game = {
  mode: 'menu', time: 0, ships: [], balls: [], loot: [], queue: [], cam: { pos: [0, 20, -60], look: [0, 5, 0], fov: 1.0, yaw: .4, pitch: .2, dist: 1, focus: [0, 0, 0] },
  wind: [.6, .8], ammo: 'ball', shake: 0, tod: .12, todT: .12, keys: {}, listeners: {}, log: [],

  reset() {
    Crew.reset(); Weather.reset(); Events.reset(); this.mask = false; this.ammo = 'ball'; Towns.reset(); this.raid = this.spoils = this.prize = this.course = null; this.towns = 0;
    this.warp = this.warpK = 1; this.harbor = null; for (const q of World.ports) { q.rate = {}; for (const k in GOODS) q.rate[k] = rnd(.7, 1.35); } Ports.fresh(this); this.hold = {}; this.bossT = 0; this.fullT = 0; this.seaT = 0; this.hotT = -99; this.fray = null; this.thr = 0; this.fresh = true;
    this.ships = []; this.balls = []; this.loot = []; this.queue = []; this.kegs = []; this.fires = []; this.waves = []; this.board = null; this.choice = null; this.gold = 100; this.captured = 0; this.sunk = 0; this.boss = null; this.won = false; this.spawnT = 0; this.edge = 0; this.log = [];
    const p = this.player = new Ship('sloop', 'player', 0, 0, .5, 'Чёрная Каракатица'); p.isPlayer = true; p.throttle = .66; p.maxHull = p.hull = 150; p.maxCrew = 30; p.crew = 26; this.ships.push(p);
    this.cam.yaw = p.yaw; this.cam.pitch = .19;
    this.spawn('sloop', 'merchant', 260, .7); this.spawn('sloop', 'merchant', 560); this.spawn('sloop', 'rival', 520); for (let i = 0; i < 3; i++) this.spawn(); this.fresh = false;
  },

  msg(text, kind = '') { this.log.push({ text, kind, t: 0 }); if (this.log.length > 3) this.log.shift(); },

  // Насколько грозен игрок: 0 — один шлюп, 1 — эскадра из четырёх галеонов. От этого зависят сила и число врагов
  threat() { let m = 0; for (const s of this.ships) if (s.alive && s.faction === 'player') m += s.cls.guns * s.cls.power; return clamp(Math.log2(Math.max(4, m) / 4) / 4.5 * .85 + Math.min(.3, this.captured * .025 + this.towns * .05), 0, 1.1); },
  // Точка, которую сейчас не видно: за горизонтом или за островом
  unseen(x, z) {
    const p = this.player, d = Math.hypot(x - p.x, z - p.z); if (this.fresh) return d > 480; if (d > 1360) return true; if (d < 500) return false;
    const px = -(z - p.z) / d * 28, pz = (x - p.x) / d * 28, n = Math.ceil(d / 24); for (const k of [-1, 0, 1]) { let hid = false; for (let i = 1; i < n && !hid; i++) { const u = i / n; hid = World.height(lerp(p.x, x + px * k, u), lerp(p.z, z + pz * k, u)) > lerp(24, 42, u); } if (!hid) return false; } return true;
  },
  // Ближайшая из случайных скрытых точек
  offstage(r = 60, max = 2200) { const p = this.player; let b = null, n = 0; for (let i = 0; i < 260 && n < 7; i++) { const x = rnd(-1340, 1340), z = rnd(-1340, 1340), d = Math.hypot(x - p.x, z - p.z); if (d > max || !this.unseen(x, z) || !this.deep(x, z, r) || this.ships.some(s => Math.hypot(s.x - x, s.z - z) < 110) || World.ports.some(q => Math.hypot(q.x - x, q.z - z) < 230)) continue; n++; if (!b || d < b.d) b = { x, z, d }; } return b && [b.x, b.z]; },
  // Бывалые экипажи: чем сильнее игрок, тем крепче корабли и больше команды
  vet(s) { if (s.faction === 'merchant' || s.faction === 'player') return s; const t = this.thr = this.threat(); s.maxHull = s.hull = Math.round(s.cls.hull * (1 + .2 * t * rnd(.6, 1.2))); s.maxCrew = s.crew = Math.round(s.cls.crew * (1 + .2 * t)); return s; },
  plain(s) { s.hull *= s.cls.hull / s.maxHull; s.maxHull = s.cls.hull; s.ai.lead = null; }, // захваченный корабль — обычный корабль своего класса
  // Патруль: ведомые держатся за ведущим и вместе с ним нападают
  wings(L, n) { const O = ['sloop', 'brig', 'galleon']; for (let i = 0; i < n; i++) { const e = i % 2 ? -1 : 1, b = 60 + (i >> 1) * 55, x = L.x - L.fwd[0] * b + L.port[0] * e * 55, z = L.z - L.fwd[1] * b + L.port[1] * e * 55; if (!this.deep(x, z, 30)) continue; const s = Events.make(this, O[Math.max(0, O.indexOf(L.type) - (Math.random() < .55 ? 1 : 0))], L.faction, x, z, L.yaw); s.ai.lead = L; s.ai.gs = e; s.ai.gb = b; } },
  spawn(type, faction, dist, ang) {
    const n = this.captured, th = this.fresh ? 0 : this.threat(); if (!faction) faction = pick(n < 1 ? ['merchant', 'merchant', 'rival', 'navy'] : ['merchant', 'merchant', 'rival', 'navy', 'navy']);
    if (!type) { const r = Math.random() + th * (faction === 'merchant' ? .5 : .75); type = r < .55 ? 'sloop' : r < 1.0 ? 'brig' : 'galleon'; }
    const L = SHIP_CLASSES[type].L, p = this.player;
    // Купец появляется на своём торговом пути, за пределами видимости
    if (faction === 'merchant' && !dist) for (let i = 0; i < 60; i++) { const w = this.lanePoint(); if (!w) break; const [x, z] = w.L.pts[w.i], d = Math.hypot(x - p.x, z - p.z); if (!this.unseen(x, z) || !this.deep(x, z, L) || this.ships.some(s => Math.hypot(s.x - x, s.z - z) < 90)) continue; const dir = Math.random() < .5 ? 1 : -1, n = w.L.pts[clamp(w.i + dir, 0, w.L.pts.length - 1)], s = new Ship(type, faction, x, z, Math.atan2(n[0] - x, n[1] - z), pick(NAMES[faction].filter(n => !this.ships.some(s => s.name === n)).concat(NAMES[faction][0]))); s.lane = { L: w.L, i: w.i, d: dir }; s.kinds = w.L.goods; this.ships.push(s); return s; }
    // Военные и пираты выходят из своих портов или из-за горизонта и идут в сторону игрока
    if (!this.fresh && !dist) {
      const H = World.ports.filter(q => !!q.foe === (faction !== 'rival') && !(q.sack > 0)).map(q => Towns.dockAt(q, 150)).filter(w => this.unseen(...w) && !this.ships.some(s => Math.hypot(s.x - w[0], s.z - w[1]) < 90)), o = H.length && Math.random() < .5 ? pick(H) : this.offstage(L * 1.6); if (!o) return null;
      const s = Events.make(this, type, faction, o[0], o[1], Math.atan2(p.x - o[0], p.z - o[1])); if (faction !== 'merchant') { this.wings(s, Math.min(3, Math.floor((this.fleet.length - 1) * .45 + th * 1.1 + Math.random() * .75))); if (Math.random() < .65) for (let i = 0; i < 20; i++) { const a = rnd(TAU), r = rnd(150, 450), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (Math.abs(x) < 1300 && Math.abs(z) < 1300 && this.deep(x, z, 40)) { s.ai.wp = [x, z]; s.ai.haste = true; break; } } } return s;
    }
    for (let i = 0; i < 80; i++) {
      const a = ang !== undefined && i < 8 ? p.yaw + ang * (i % 2 ? 1 : -1) * .6 : Math.random() * TAU, d = (dist || rnd(480, 1050)) + i * 4, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
      if (Math.abs(x) > 1350 || Math.abs(z) > 1350 || !this.deep(x, z, L * 1.6) || this.ships.some(s => Math.hypot(s.x - x, s.z - z) < 90)) continue;
      const s = new Ship(type, faction, x, z, Math.random() * TAU, pick(NAMES[faction].filter(n => !this.ships.some(s => s.name === n)).concat(NAMES[faction][0]))); this.ships.push(s); return s;
    }
    return null;
  },
  deep(x, z, r) { for (let i = 0; i < 9; i++) { const a = i * .785, q = i === 8 ? 0 : r; if (World.height(x + Math.cos(a) * q, z + Math.sin(a) * q) > -7) return false; } return true; },

  // ───────── Стрельба ─────────
  sideTo(s, x, z) { const p = s.port, dx = x - s.x, dz = z - s.z, l = Math.hypot(dx, dz) || 1, c = (dx * p[0] + dz * p[1]) / l; return { side: c > 0 ? 1 : -1, off: Math.abs(c), dist: l }; },
  fire(s, side, aim, err, kind = 'ball') {
    if (s.reload[side] > 0 || !s.alive) return false;
    if (s.faction === 'player' && this.mask) this.setMask(false, tr('Залп выдал нас: над кораблём чёрный флаг')); const guns = s.cls.gunPos[side]; s.reload[side] = s.reloadT[side] = s.reloadTime * (s.isPlayer ? 1 : s.faction === 'merchant' ? 2 : s.faction === 'player' ? 1.4 : (s.faction === 'navy' ? 1.3 : 1.4) - .3 * this.thr);
    const order = guns.map((_, i) => i).sort((a, b) => guns[b][2] - guns[a][2]);
    order.forEach((gi, k) => this.queue.push({ t: k * .075 + Math.random() * .05, s, side, g: guns[gi], aim: [...aim], err: err * s.mod('err') * (1 + 1.3 * Weather.k), kind }));
    return true;
  },
  shot(q) {
    const s = q.s, K = AMMO[q.kind]; if (!s.alive) return; const m = s.world(q.g), pt = s.port, dir0 = [pt[0] * q.side, pt[1] * q.side];
    let tx = q.aim[0] + rnd(-1, 1) * q.err * K.err - m[0] + s.fwd[0] * q.g[2] * .55, tz = q.aim[2] + rnd(-1, 1) * q.err * K.err - m[2] + s.fwd[1] * q.g[2] * .55, d = Math.hypot(tx, tz), a = Math.atan2(tx, tz); const a0 = Math.atan2(dir0[0], dir0[1]);
    a = a0 + clamp(angDiff(a, a0), -.75, .75); d = clamp(d, 18, K.R + 20);
    const h = q.aim[1] - m[1], v2 = K.V * K.V, D = v2 * v2 - GRAV * (GRAV * d * d + 2 * h * v2), th = Math.atan((v2 - Math.sqrt(Math.max(0, D))) / (GRAV * d)) + rnd(-K.dth, K.dth) + (q.kind === 'ball' && Math.random() < .1 ? rnd(4, 9) / d : 0) + Weather.k * .28 * clamp(s.world([q.side, 0, 0])[1] - s.world([0, 0, 0])[1], -.5, .5), ch = Math.cos(th); // в шторм бортовая качка задирает и опускает стволы
    const shoot = (a, th) => [Math.sin(a) * Math.cos(th) * K.V, Math.sin(th) * K.V, Math.cos(a) * Math.cos(th) * K.V], v = shoot(a, th), dir = V3.norm(v), base = [s.fwd[0] * s.speed, 0, s.fwd[1] * s.speed];
    for (let i = 0; i < K.n; i++) this.balls.push({ p: [...m], v: shoot(a + rnd(-K.daz, K.daz), th + (K.n > 1 ? rnd(-K.dth, K.dth) : 0)), s, life: 9, tr: 0, k: q.kind, spin: Math.random() * 6, pw: s.cls.power });
    Render.emit(1, 7, m, V3.add(V3.mul(dir, 13), base), { spread: 3, life: .16, size: .8, along: 1 }); Render.emit(0, 13, m, V3.add(V3.mul(dir, 17), base), { spread: 2.6, life: 3.4, size: 1.15, along: 1 }); Render.emit(3, 5, m, V3.add(V3.mul(dir, 24), base), { spread: 6, life: .6, size: .045 });
    s.kickV += q.side * .22 / Math.sqrt(s.cls.guns / 4) * .5; const cd = V3.len(V3.sub(m, this.cam.pos)); Sound.play('cannon', cd, s.cls.power); if (s.isPlayer) this.shake = Math.min(.55, this.shake + .13);
  },
  stepBalls(dt) {
    for (const b of this.balls) {
      const n = 3, h = dt / n;
      for (let i = 0; i < n && b.life > 0; i++) {
        b.v[1] -= GRAV * h; if (Weather.k) { b.v[0] += this.wind[0] * Weather.k * 2.6 * h; b.v[2] += this.wind[1] * Weather.k * 2.6 * h; } b.p = V3.add(b.p, V3.mul(b.v, h)); b.life -= h; const [x, y, z] = b.p;
        for (const s of this.ships) {
          if (s === b.s || s.dead || s.sinkT > 5) continue; // ядро не разбирает, где свои
          const dx = x - s.x, dz = z - s.z, f = s.fwd, p = s.port, lz = dx * f[0] + dz * f[1], lx = dx * p[0] + dz * p[1], c = s.cls; if (Math.abs(lz) > c.L * .52 || Math.abs(lx) > c.B * .6) continue;
          const t = clamp(lz / c.L + .5, 0, 1);
          // Ядро прошивает парус насквозь и летит дальше
          if (b.k !== 'grape' && b.torn !== s && y - s.y > c.trim.sheer(t) + 1) { const h = y - s.y; for (const q of c.sails) if (h > q.yb && h < q.yt && Math.abs(lz - q.z) < (b.k === 'chain' ? 4 : 2.6) && Math.abs(lx) < q.wB) { b.torn = s; const ch = b.k === 'chain'; s.tear(q.z, lx, h, ch ? rnd(.9, 1.5) : rnd(.4, .8)); if (ch) { s.tear(q.z, lx + rnd(-1.6, 1.6), h + rnd(-1.4, 1.4), rnd(.5, .9)); Crew.planks(b.p, V3.norm(b.v), 2, s); Sound.play('rip', V3.len(V3.sub(b.p, this.cam.pos))); b.v = V3.mul(b.v, .45); } this.ripped(s, b.s, (ch ? 2.8 : .35) * b.pw / c.L * (s.isPlayer ? .5 : 1)); Render.emit(5, 3, b.p, [b.v[0] * .04, .4, b.v[2] * .04], { spread: .8, life: .7, size: .5 }); break; } }
          const own = this.friends(s, b.s); // над палубой своего корабля ядро тоже не проходит: мачты, надстройки, люди
          if (y - s.y > c.trim.sheer(t) + (own ? 5 : b.k === 'grape' ? 2 : 1) || Math.abs(lx) > c.trim.half(t) + .5 || y < s.y - 1.5) continue;
          if (own) b.p[1] = Math.min(y, s.y + c.trim.sheer(t) + .5);
          if (b.k === 'grape') { this.grapeHit(b, s); break; }
          b.life = 0; const back = V3.mul(V3.norm(b.v), -7), dm = rnd(7.5, 11.5) * (b.k === 'chain' ? .3 : 1) * b.pw * (b.s.isPlayer ? lerp(1.1, .9, this.thr) : s.isPlayer ? lerp(.37, .62, this.thr) : s.faction === 'player' ? lerp(.42, .62, this.thr) : b.s.faction !== 'player' && Math.hypot(s.x - this.player.x, s.z - this.player.z) > 420 ? .2 : .75); // чужой бой вдали тянется дольше, чтобы к нему можно было успеть
          const loc = M4.local(s.matrix, b.p), dir = V3.norm(b.v); const pw2 = b.pw * b.pw; this.impact(s, loc, b.p, dir, b.pw); this.damage(s, dm, b.s, loc, dir);
          Render.emit(4, 12, b.p, [back[0], 6, back[2]], { spread: 6.5, life: 2.4, size: .2 }); Render.emit(6, 9, b.p, [back[0] * .4, 2.4, back[2] * .4], { spread: 2.6 * b.pw, life: 2.4, size: 1.25 * b.pw }); Render.emit(0, 5, b.p, [back[0] * .6, 1.5, back[2] * .6], { spread: 3, life: 1.4, size: .9 }); Render.emit(1, 14 * pw2, b.p, [back[0] * .3, 1.6, back[2] * .3], { spread: 4.5 * b.pw, life: .38 * b.pw, size: 1.15 * b.pw }); Render.emit(3, 7, b.p, [back[0], 4, back[2]], { spread: 9, life: 1.1, size: .06 });
          const cd = V3.len(V3.sub(b.p, this.cam.pos)); Sound.play('hit', cd / b.pw, b.pw); s.kickV += Math.sign(-lx) * -.05 * pw2; if (s.isPlayer) { this.shake = Math.min(.8, this.shake + .25); this.hurt = Math.min(.42, (this.hurt || 0) + .13); } break;
        }
        if (b.life <= 0) break;
        if (Towns.hit(b, this) || this.kegs.length && this.kegShot(b)) { b.life = 0; break; } const gh = World.height(x, z);
        if (b.k === 'grape' && y < Math.max(gh, .4)) { b.life = 0; Render.emit(y < gh ? 0 : 2, 3, [x, y + .2, z], [0, 3.2, 0], { spread: .8, life: .7, size: y < gh ? .3 : .08 }); if (y >= gh) Render.stamp(x, z, .6, .6, 0, .7, 1); }
        else if (y < gh) { b.life = 0; Render.emit(0, 7, b.p, [0, 5, 0], { spread: 3.5, life: 1.8, size: 1.3 }); Render.emit(4, 8, b.p, [0, 8, 0], { spread: 5, life: 1.6, size: .16 }); Sound.play('hit', V3.len(V3.sub(b.p, this.cam.pos))); }
        else if (y < 2.6 && y < World.wave(x, z, this.time)) { b.life = 0; const q = [x, y + .2, z]; Render.emit(2, 34, q, [b.v[0] * .05, 10.5, b.v[2] * .05], { spread: 3.6, life: 1.9, size: .16, along: 1 }); Render.emit(5, 9, q, [0, 5.5, 0], { spread: 1.7, life: 1.7, size: 1.4, along: 1 }); Render.stamp(x, z, 2.6, 2.6, 0, .95, 1); Sound.play('splash', V3.len(V3.sub(q, this.cam.pos))); }
      }
      b.tr -= dt; if (b.life > 0 && b.tr <= 0 && b.k !== 'grape') { b.tr = .035; Render.emit(0, 1, b.p, V3.mul(b.v, .05), { spread: .15, life: .75, size: .28 }); }
    }
    this.balls = this.balls.filter(b => b.life > 0);
  },
  // Картечь: почти не вредит корпусу, но выкашивает палубу
  grapeHit(b, s) {
    b.life = 0; const loc = M4.local(s.matrix, b.p), dir = V3.norm(b.v), d = V3.len(V3.sub(b.p, this.cam.pos)); Render.emit(4, 2, b.p, [-dir[0] * 3, 3, -dir[2] * 3], { spread: 2.5, life: 1, size: .07 }); if (Math.random() < .25) Render.emit(3, 2, b.p, [0, 2, 0], { spread: 4, life: .4, size: .04 });
    Sound.play('rattle', d); this.damage(s, .25, b.s, loc, dir, (s.isPlayer ? .05 : .19) * b.pw);
  },
  friends: (a, b) => a !== b && !hostile(a.faction, b.faction) && !hostile(b.faction, a.faction),
  // Кто из своих стоит на линии огня от s к точке (x, z); lat — на сколько он левее линии
  inLine(s, x, z) {
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d; let best = null, bm = d + 30;
    for (const q of this.ships) {
      if (!q.alive || !this.friends(s, q)) continue; const ox = q.x - s.x, oz = q.z - s.z, m = ox * ux + oz * uz; if (m < 4 || m > bm) continue;
      const lat = ox * uz - oz * ux, f = q.fwd, ext = Math.abs(f[0] * uz - f[1] * ux) * q.cls.L / 2 + Math.abs(f[0] * ux + f[1] * uz) * q.cls.B / 2 + 2 + s.cls.L * .3 * Math.max(.4, 1 - m / d) + m * .035;
      if (Math.abs(lat) < ext) { bm = m; best = { q, lat }; }
    }
    return best;
  },
  ownHit(s, by) { if (s.faction !== 'player' || this.time < (this.ownT || 0)) return; this.ownT = this.time + 5; this.msg(by.isPlayer ? tr`Мы попали по своему: «${s.name}»!` : s.isPlayer ? tr`«${by.name}» задел нас своим залпом` : tr`«${by.name}» попал по своему: «${s.name}»`, 'bad'); },
  // Урон снастям; b — кто стрелял
  ripped(s, by, k) { const r0 = s.rig; s.rig = Math.max(.08, s.rig - k); if (by && this.friends(s, by)) this.ownHit(s, by); else if (by) { s.ai.provoked = 25; if (by.faction === 'player') this.alarm(s, by); if (by.isPlayer && r0 >= .4 && s.rig < .4) this.msg(tr`«${s.name}» теряет ход: паруса изорваны`, 'good'); if (s.isPlayer && r0 >= .5 && s.rig < .5) this.msg(tr('Наши паруса изорваны: ход упал, починить их можно в порту'), 'bad'); } },
  // Попадание в корпус: пробоина, вырванные доски, осколки рвут паруса
  impact(s, L, p, dir, pw = 1) {
    const c = s.cls, t = clamp(L[2] / c.L + .5, 0, 1), sd = L[0] > 0 ? 1 : -1, y = clamp(L[1], .5, c.trim.sheer(t) - .25); s.addMark('hull', [sd * c.trim.half(t) * (y > c.trim.sheer(t) * .75 ? .96 : 1), y, L[2], rnd(.42, .78) * pw]);
    Crew.planks(p, [-dir[0], 0, -dir[2]], (5 + Math.random() * 6) * pw, s); if (Math.random() < .5) s.tear(L[2]);
  },
  damage(s, d, by, hit, dir, kp = s.isPlayer ? lerp(.16, .3, this.thr) : s.faction === 'player' ? .3 : .5) {
    if (by && s.alive && (s.faction === 'player') !== (by.faction === 'player')) this.hotT = this.seaT;
    if (!s.alive || this.harbor && s.faction === 'player') return; if (by && s.faction === 'player') this.slow(s.isPlayer ? tr('по нам стреляют') : tr`«${s.name}» под огнём`); d *= s.mod('armor'); if (this.board && s.isPlayer) d *= .35; const gr = this.grap(s); if (gr && gr.b === s && by && by !== gr.a) return;
    s.hull -= d; if (by && s.crew > 3 && Math.random() < kp) { s.crew--; Crew.kill(s, hit, dir); } if (by && this.friends(s, by)) this.ownHit(s, by); else if (by) { s.ai.provoked = 25; if (by.faction === 'player') this.alarm(s, by); if (!s.isPlayer && s.faction !== 'player' && hostile(s.faction, by.faction)) s.ai.target = by; }
    if (by && by.isPlayer && s.faction !== 'player' && s.weak && !s.told) { s.told = true; this.msg(tr`«${s.name}» ослаблен — подойдите вплотную и жмите F`, 'good'); }
    if (s.hull <= 0) this.sink(s, by);
  },
  sink(s, by) {
    const share = s.faction === 'player' ? Ports.holdOf(s) / Math.max(1, Ports.cap(this)) : 0; s.hull = 0; s.sinkT = .01; if (this.board && (this.board.a === s || this.board.b === s)) this.board = null; if (this.prize && (this.prize.a === s || this.prize.b === s)) { Crew.recall(this.prize.a); this.prize = null; }
    const c = s.cls, m = [s.x, 3, s.z]; for (let i = 0; i < 6; i++) Crew.planks([s.x + rnd(-3, 3), 3, s.z + rnd(-3, 3)], V3.norm([rnd(-1, 1), 0, rnd(-1, 1)]), 6, s); for (let i = 0; i < 3; i++) Crew.kill(s, [0, 2, rnd(-6, 6)], V3.norm([rnd(-1, 1), 0, rnd(-1, 1)])); Render.emit(1, 40, m, [0, 7, 0], { spread: 9, life: .9, size: 2.8, r: 3 }); Render.emit(6, 34, m, [0, 6, 0], { spread: 6, life: 5, size: 3.4, r: 4 }); Render.emit(4, 70, m, [0, 13, 0], { spread: 11, life: 4, size: .32, r: 3 }); Render.emit(3, 60, m, [0, 10, 0], { spread: 13, life: 1.8, size: .08 }); Sound.play('sink', V3.len(V3.sub(m, this.cam.pos)));
    if (by && by.faction === 'player' && s.faction === 'player') this.msg(tr`«${s.name}» потоплен своими же ядрами`, 'bad'); else if (by && (by.faction === 'player' || !by.isFort)) { if (by.faction === 'player') { this.sunk++; this.msg(tr`«${s.name}» идёт ко дну. Подберите груз!`, 'good'); if (s.hunter) { const n = this.prizeGold(s); this.gold += n; this.msg(tr`Кошелёк охотника наш: +${n} золотых`, 'good'); } } const N = Math.ceil(2 + c.guns / 5); for (let i = 0; i < N; i++) { const a = rnd(TAU), r = rnd(5, c.L * .6); this.loot.push({ x: s.x + Math.cos(a) * r, z: s.z + Math.sin(a) * r, yaw: rnd(TAU), kind: pick(s.kinds || CARGO[s.faction] || CARGO.rival), n: Math.max(2, Math.round(c.hold * rnd(.35, .55) / N)), t: 0 }); } }
    if (s === this.boss) this.victory();
    if (s.isPlayer) {
      const a = this.ships.filter(q => q.alive && q.faction === 'player' && q !== s).sort((x, y) => y.hull - x.hull)[0]; s.isPlayer = false; this.shake = 1;
      if (a) { this.player = a; a.isPlayer = true; a.kind = this.ammo; a.throttle = .6; this.msg(tr`Флагман потерян! Вы перебрались на «${a.name}»`, 'bad'); Sound.play('bell'); } else { this.mode = 'over'; this.player = s; Sound.play('lose'); }
    }
    if (share && this.mode === 'play') { const n = Ports.lose(this, share); if (n) this.msg(tr`С кораблём утонула часть груза, мест: ${n}`, 'bad'); }
  },

  // ───────── Абордаж ─────────
  boardTarget() {
    if (this.board || this.choice || this.harbor || !this.player.alive) return null; const p = this.player; let best = null, bd = 1e9;
    for (const s of this.ships) if (s.alive && s.faction !== 'player' && !this.grap(s)) { const d = this.gap(p, s); if (d < bd) { bd = d; best = s; } }
    return best && bd < 60 ? { s: best, gap: bd, ok: bd < 24 && best.weak } : null;
  },
  gap(a, b) { // зазор между корпусами-«капсулами»
    let m = 1e9; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const u = i / 2 * (a.cls.L - a.cls.B) / 2, v = j / 2 * (b.cls.L - b.cls.B) / 2, d = Math.hypot(a.x + a.fwd[0] * u - b.x - b.fwd[0] * v, a.z + a.fwd[1] * u - b.z - b.fwd[1] * v); if (d < m) m = d; } return m - (a.cls.B + b.cls.B) / 2;
  },
  startBoard() {
    const t = this.boardTarget(); if (!t) return;
    if (!t.ok) { this.msg(t.s.weak ? tr('Подойдите ближе для абордажа') : tr('Враг ещё силён: разбейте корпус или выбейте команду картечью'), 'bad'); return; }
    this.setMask(false, tr('Обман раскрыт: мы поднимаем чёрный флаг')); const a = this.player, b = t.s, { side } = this.board = this.grapple(a, b, t.gap); this.msg(tr('Гарпуны к бою! Берём на абордаж'), 'good'); Sound.play('bell'); a.throttle = 0; b.throttle = 0; this.setAim(false);
    const c = this.cam; c.pitch = .5; const y = a.yaw + side * 1.05; c.dy = angDiff(c.yaw + (c.dy || 0), y); c.yaw = y;
  },
  grapple(a, b, gap) {
    const side = this.sideTo(a, b.x, b.z).side, flip = Math.abs(angDiff(b.yaw, a.yaw)) > Math.PI / 2;
    // Гарпуны расставлены вдоль общего борта; T — время полёта, arc — высота дуги
    const n = a.cls.L > 35 ? 7 : a.cls.L > 25 ? 6 : 4, sp = Math.min(a.cls.L, b.cls.L) * .56, hooks = Array.from({ length: n }, (_, i) => { const z = (i / (n - 1) - .5) * sp; return { z, zb: (z + rnd(-.8, .8)) * (flip ? -1 : 1), dy: rnd(.35, .9), d: .45 + i * .13 + rnd(0, .08), T: clamp(gap / 34, .22, .8), arc: .3 + gap * .045, shot: false, hit: false }; });
    return { a, b, side, flip, hooks, t: 0, tick: 0, clank: 0, pull: null, cross: null, a0: a.crew, b0: b.crew };
  },
  stepBoard(dt, o = this.board) {
    if (!o) return; const { a, b } = o, mine = o === this.board, far = p => V3.len(V3.sub(p, this.cam.pos)); o.t += dt; if (o.done) { if ((o.done -= dt) <= 0) this.prizeWon(o); return; }
    // 1. Залп гарпунов
    for (const h of o.hooks) {
      if (!h.shot && o.t >= h.d) { h.shot = true; const p = Crew.hookA(o, h), v = V3.norm(V3.sub(Crew.hookB(o, h), p)); Render.emit(1, 5, p, V3.mul(v, 9), { spread: 1.5, life: .14, size: .4, along: 1 }); Render.emit(0, 8, p, V3.mul(v, 8), { spread: 1.6, life: 2.4, size: .7, along: 1 }); Sound.play('harpoon', V3.len(V3.sub(p, this.cam.pos))); a.kickV += o.side * .03; }
      if (!h.hit && o.t >= h.d + h.T) { h.hit = true; const p = Crew.hookB(o, h), v = V3.norm(V3.sub(p, Crew.hookA(o, h))); Crew.planks(p, V3.mul(v, -1), 4, b); Render.emit(4, 8, p, [-v[0] * 4, 3, -v[2] * 4], { spread: 3, life: 1.4, size: .1 }); Render.emit(6, 3, p, [0, 1, 0], { spread: 1, life: 1.2, size: .5 }); Sound.play('crunch', V3.len(V3.sub(p, this.cam.pos))); b.kickV += -o.side * .04; if (o.pull == null && o.hooks.every(q => q.hit)) { o.pull = o.t + .25; Sound.play('chain', far(p)); } }
    }
    if (o.pull == null || o.t < o.pull) return;
    // 2. Лебёдки стягивают корабли борт к борту
    const p = a.port, d = (a.cls.B + b.cls.B) / 2 + 1.1, tx = a.x + p[0] * o.side * d, tz = a.z + p[1] * o.side * d, e = 1 - Math.exp(-dt * Math.min(1.7, .35 + (o.t - o.pull) * .7));
    b.x += (tx - b.x) * e; b.z += (tz - b.z) * e; const ty = a.yaw + (o.flip ? Math.PI : 0); b.yaw += angDiff(ty, b.yaw) * e; b.yawV = 0; b.px = b.pz = 0;
    if (o.cross == null) { if ((o.clank -= dt) < 0) { o.clank = .42; Sound.play('chain', mine ? 12 : far([b.x, 2, b.z])); } if (Math.hypot(tx - b.x, tz - b.z) < .9 && Math.abs(angDiff(ty, b.yaw)) < .1 || o.t - o.pull > 7) { o.cross = o.t; o.tick = 2.6; Sound.play('crunch', mine ? 0 : far([b.x, 2, b.z])); if (mine) this.shake = Math.max(this.shake, .4); a.kickV -= o.side * .05; b.kickV += o.side * .05; if (mine) this.msg(tr('Борт к борту! Команда пошла на палубу'), 'good'); } return; }
    // 3. Рукопашная: исход решают численность и умение капитана
    if (b.struck) { if ((o.tick -= dt) <= .9) b.crew = 0; } else if (Math.random() < dt * 5) this.clash(o); o.tick -= dt; // сдавшийся корабль берут без боя
    if (o.tick <= 0) {
      const a1 = a.crew, b1 = b.crew; o.tick = .62; const ra = a.crew * 1.25 * a.mod('board'), rb = b.crew * (b === this.boss ? 1 : lerp(.75, 1, this.thr)), k = ra / (ra + rb), n = Math.max(1, Math.round((a.crew + b.crew) / 24));
      for (let i = 0; i < n; i++) if (Math.random() < .28 + .66 * k) b.crew--; if (Math.random() < .85 * (1 - k) + .08) a.crew -= Math.max(1, n >> 1);
      if (a.crew < a1) Crew.kill(a, null, null, a); for (let i = 0; i < Math.min(2, b1 - b.crew); i++) Crew.kill(b, null, null, b);
    }
    b.crew = Math.max(0, b.crew); a.crew = Math.max(0, a.crew);
    if (!mine) { if (b.crew <= 0) o.done = 2.5; else if (a.crew <= 2) this.prizeLost(o); return; }
    if (b.crew <= 0) this.capture(b); else if (a.crew <= 2) { a.crew = 3; this.unhook(true); }
  },
  // Цепи перерублены: отступили сами или абордаж отбит
  unhook(beaten) {
    const o = this.board; if (!o || o.t < 1) return; const { a, b } = o, p = a.port, s = -o.side; this.board = null; Crew.recall(a); a.px += p[0] * s * 14; a.pz += p[1] * s * 14; b.px -= p[0] * s * 14; b.pz -= p[1] * s * 14; b.men && b.men.forEach(m => { m.foe = null; }); b.ai.provoked = 25; a.throttle = .6; Sound.play('chain');
    if (beaten) { b.hull = Math.min(b.maxHull, b.hull + b.maxHull * .15); Sound.play('lose'); } this.msg(beaten ? tr('Абордаж отбит! Отступаем') : tr('Цепи перерублены, отходим'), 'bad');
  },
  // Звон и искры там, где сейчас рубятся
  clash(o) { const m = pick((o.a.men || []).filter(q => q.on && q.foe && q.act === ACT.fight && q.wp && q.foe.wp).concat(null)); if (!m) return; const q = V3.lerp(m.wp, m.foe.wp, .5); q[1] += 1.35; Render.emit(3, 5, q, [0, 1.5, 0], { spread: 3, life: .3, size: .025 }); Sound.play('steel', V3.len(V3.sub(q, this.cam.pos))); },
  capture(b) {
    this.board = null; const cargo = Ports.cargo(b, b === this.boss), g = Math.round(b.cls.gold * rnd(.2, .3) * (b === this.boss ? 4 : 1)) + this.prizeGold(b); this.gold += g; b.struck = b.hunter = b.convoy = false; b.ai.guard = null; this.captured++; b.faction = 'player'; this.dress(b); this.plain(b); b.crew = 0; b.ai.target = null; Sound.play('win');
    this.msg(tr`Захвачен «${b.name}»! В казне ${g} золотых`, 'good'); const boss = b === this.boss; b.maxCrew = b.cls.crew; const T = this.player.crew, max = Math.min(T - 3, b.maxCrew); this.choice = { s: b, g, cargo, salvage: Math.round(b.cls.gold * rnd(.35, .5)), fleet: this.ships.filter(s => s.alive && s.faction === 'player' && s !== b).length < 4, man: T >= 6, total: T, min: 3, max, give: clamp(Math.round(T * b.maxCrew / (b.maxCrew + this.player.maxCrew)), 3, Math.max(3, max)) }; if (boss) { b.isBoss = false; b.wasBoss = true; this.boss = null; this.pendingWin = true; }
  },
  // Захваченный корабль ведут свои люди: c.give матросов переходят на него с флагмана
  canChoose(n) { const c = this.choice; return !!c && (n === 3 || n === 1 && c.fleet && c.man || n === 2 && (c.man || !c.fleet)); },
  choose(n) {
    if (!this.canChoose(n)) return; const c = this.choice, s = c.s, p = this.player; this.choice = null; p.men = s.men = null; // люди расходятся по своим кораблям
    const push = () => { const q = this.sideTo(p, s.x, s.z).side, v = p.port; s.px += v[0] * q * 9; s.pz += v[1] * q * 9; };
    if (n === 1 || n === 2) { s.kind = this.ammo; s.hull = Math.max(s.hull, s.maxHull * .35); const t = n === 2 && !c.fleet ? Math.min(p.crew, s.maxCrew) : c.give; s.crew = t; p.crew -= t; s.throttle = .5; push(); }
    if (n === 1) this.msg(tr`«${s.name}» поднимает чёрный флаг и идёт за вами`, 'good');
    if (n === 2) { p.isPlayer = false; s.isPlayer = true; this.player = s; if (!c.fleet) { s.cap = p.cap; p.cap = null; p.crew = 0; p.sinkT = .01; } this.msg(tr`Новый флагман — «${s.name}»`, 'good'); }
    if (n === 3) { this.gold += c.salvage; s.hull = 0; s.sinkT = .01; push(); this.msg(tr`Пушки сняты и проданы: +${c.salvage} золотых`, 'good'); }
    const over = Ports.stow(this, c.cargo); if (over) this.msg(tr`Трюм полон: груз на ${over} мест пришлось бросить. Пора в порт`, 'bad'); else if (Ports.used(this.hold) >= Ports.cap(this) * .85) this.msg(tr('Трюм почти полон, пора продавать груз в порту'));
    const boss = this.pendingWin; this.pendingWin = false; this.afterPrize(boss);
  },
  afterPrize(boss) {
    if (boss) this.victory();
    else if (this.captured >= NEED && !this.boss && !this.won && !(this.bossT > 0)) { this.bossT = 120; this.msg(tr('Корона выслала за вами свой флагман. Есть две минуты: чинитесь и набирайте людей'), 'bad'); Sound.play('bell'); }
  },
  callBoss() { const o = this.offstage(70), p = this.player, b = this.boss = o && Events.make(this, 'galleon', 'navy', o[0], o[1], Math.atan2(p.x - o[0], p.z - o[1])); if (!b) { this.bossT = 5; return; } const t = this.threat(); this.bossT = 0; b.name = 'Несокрушимый'; b.maxHull = b.hull = Math.round(430 * (1 + .5 * t)); b.crew = b.maxCrew = Math.round(72 * (1 + .25 * t)); b.isBoss = true; this.wings(b, clamp(Math.round((this.fleet.length - 1) * .7 + t * .8), 0, 3)); this.slow(); this.msg(tr('На горизонте флагман короны — «Несокрушимый»! Потопите или захватите его'), 'bad'); Sound.play('bell'); },
  victory() { if (this.won) return; this.won = true; this.boss = null; this.mode = 'win'; Sound.play('win'); },

  // ───────── Порт ─────────
  nearPort(ok) { let b = null; const p = this.player; for (const q of World.ports) { if (ok && !ok(q)) continue; const h = Ports.toWorld(q, 0, PIER.v1), d = Math.hypot(h[0] - p.x, h[1] - p.z); if (!b || d < b.d) b = { q, d, x: h[0], z: h[1] }; } return b; },
  portHere() { if (this.board || this.choice || this.harbor || this.mode !== 'play' || !this.player.alive) return null; const n = this.nearPort(q => !q.foe); return n && n.d < 75 ? n.q : null; },
  get fleet() { return this.ships.filter(s => s.alive && s.faction === 'player').sort((a, b) => b.isPlayer - a.isPlayer); },
  berth(s, q) { [s.x, s.z] = Ports.toWorld(q, -(PIER.w + s.cls.B / 2 + .9), 28); s.yaw = q.yaw; s.speed = s.yawV = s.px = s.pz = s.rudder = s.throttle = s.set = 0; },
  // Почему порт сейчас не пустит: враг рядом или бой только что стих
  portBlock() {
    for (const s of this.ships) if (s.alive && s.faction !== 'player' && !s.struck && s.ai.mood === 'hunt' && s.ai.target && s.ai.target.faction === 'player' && Math.min(Math.hypot(s.x - this.player.x, s.z - this.player.z), Math.hypot(s.x - s.ai.target.x, s.z - s.ai.target.z)) < 480) return tr`на хвосте «${s.name}»`;
    if (this.prize) return tr('идёт абордаж'); const w = PEACE - (this.seaT - this.hotT); return w > 0 ? tr`бой только что стих, ещё ${Math.ceil(w)} с` : '';
  },
  enterPort(q) {
    if (this.portHere() !== q || this.portBlock()) return false; this.served = false; this.setAim(false); this.harbor = q; this.place = null; this.cam.dock = null; this.keys = {}; this.balls = []; this.queue = []; this.kegs = []; for (const s of this.fleet) s.kegs = KEGS_MAX[s.type]; this.berth(this.player, q); Sound.play('bell'); return true;
  },
  leavePort() { if (!this.harbor) return; const p = this.player; if (this.served) for (const s of this.ships) if (s.alive && s.faction !== 'player' && !s.struck) { s.hull += (s.maxHull - s.hull) * .7; s.rig += (1 - s.rig) * .7; s.crew += Math.round((s.maxCrew - s.crew) * .5); s.patch(.4); s.told = s.weak; } this.served = false; // пока чинились мы, чинились и враги
    this.msg(tr`«${this.harbor.name}» остаётся за кормой`); this.harbor = null; p.throttle = .6; this.cam.yaw = p.yaw; this.cam.pitch = .19; },
  // Ремонт корпуса и парусов. Не хватает золота на всё — чинят на сколько хватит
  repair(s) {
    const c = Ports.repairCost(this, s); if (!this.harbor || c <= 0 || this.gold <= 0) return; const pay = Math.min(c, this.gold), k = pay / c;
    this.served = true; this.gold -= pay; s.hull += (s.maxHull - s.hull) * k; s.rig += (1 - s.rig) * k; s.patch(1 - k); s.damage = 1 - s.hull / s.maxHull; if (s.hull > s.maxHull * .5) s.told = false; Sound.play('hammer');
  },
  hire(s, n) { const c = Ports.manCost(this); n = Math.min(n, s.maxCrew - s.crew, Math.floor(this.gold / c), Math.floor(this.harbor ? this.harbor.hands : 0)); if (!this.harbor || n <= 0) return; this.served = true; this.harbor.hands -= n; this.gold -= n * c; s.crew += n; Ports.recruit(this.harbor, n); Sound.play('coin'); },
  hireCaptain(s, cap) { const q = this.harbor, c = Ports.capCost(this, cap); if (!q || !q.caps.includes(cap) || this.gold < c) return; this.gold -= c; q.caps = q.caps.filter(x => x !== cap); s.cap = cap; Sound.play('win'); },
  sell(k) { const q = this.harbor, n = this.hold[k]; if (!q || !n) return; this.gold += n * Ports.price(this, q, k); delete this.hold[k]; Sound.play('coin'); },
  // Покраска парусов: цена зависит от краски и размера корабля
  dye(s, k) { const c = Ports.dyeCost(this, s, k); if (!this.harbor || !DYES[k] || s.dye === k || this.gold < c || s.faction !== 'player') return; this.gold -= c; s.dye = k; this.dress(s); Sound.play('coin'); },
  // Новый флагман отдаёт под груз весь трюм, прежний — только половину
  canFlag(s) { return Ports.used(this.hold) <= Ports.cap(this) + (s.cls.hold - this.player.cls.hold) / 2; },
  flagship(s) { const p = this.player, q = this.harbor; if (!q || !this.canFlag(s) || s === p || !s.alive || s.faction !== 'player') return; const o = [p.x, p.z, p.yaw]; p.isPlayer = false; s.isPlayer = true; p.x = s.x; p.z = s.z; p.yaw = s.yaw; [s.x, s.z, s.yaw] = o; this.player = s; s.kind = this.ammo; this.berth(s, q); s.men = p.men = null; Sound.play('bell'); },

  // ───────── ИИ ─────────
  steer(s, want, thr) {
    // Веер лучей: минимизируем отклонение от курса + штраф за мели и чужие корпуса
    let best = 0, bc = 1e9; const L = s.cls.L, dmin = -(s.cls.D + 2.2);
    for (const o of [0, .35, -.35, .7, -.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, 3]) {
      const a = want + o, sx = Math.sin(a), sz = Math.cos(a); let c = Math.abs(o) + Math.abs(angDiff(a, s.yaw)) * .16;
      for (const [d, w] of [[L * .8, 9], [L * 1.6, 7], [L * 2.8, 4], [L * 4.5, 2]]) { const x = s.x + sx * d, z = s.z + sz * d; if (World.bar(x, z) > dmin) c += w; if (Math.abs(x) > 1430 || Math.abs(z) > 1430) c += w * .6; }
      for (const q of this.ships) if (q !== s && !q.dead) { const dx = q.x - s.x, dz = q.z - s.z, l = Math.hypot(dx, dz); if (l < (L + q.cls.L) * 1.1) { const k = (dx * sx + dz * sz) / l; if (k > .55) c += 3 * k; } }
      if (this.kegs.length) c += this.kegCost(s, sx, sz);
      if (c < bc) { bc = c; best = a; }
    }
    const d = angDiff(best, s.yaw); s.rudder = clamp(d * 1.9, -1, 1); s.throttle += (clamp(thr * (Math.abs(d) > 1.4 ? .6 : 1), 0, 1) - s.throttle) * .08;
  },
  // Услышав пальбу по торговцу или своему, королевские корабли идут на помощь
  alarm(s, by) {
    if (s.faction !== 'merchant' && s.faction !== 'navy' || this.time < (s.ai.cried || 0)) return; s.ai.cried = this.time + 15;
    for (const q of this.ships) if (q !== s && q.alive && q.faction === 'navy' && Math.hypot(q.x - s.x, q.z - s.z) < 600) { if (q.ai.provoked <= 0 && this.ships.filter(w => w.alive && w.faction === 'navy' && w.ai.target && w.ai.target.faction === 'player').length < 1 + (this.captured >> 1)) { q.ai.target = by; this.msg(tr`«${q.name}» спешит на помощь`, 'bad'); q.ai.seen = true; q.ai.provoked = 30; } }
  },
  notice(s, flee) { if (s.ai.seen) return; s.ai.seen = true; if (this.time < (this.noteT || 0)) return; this.noteT = this.time + 9; this.msg(flee ? tr`«${s.name}» ${s.faction === 'merchant' ? tr('увидел чёрный флаг и уходит') : tr('отступает')}` : tr`«${s.name}» идёт на вас в атаку`, flee ? '' : 'bad'); },
  think(s, dt) {
    const a = s.ai, ally = s.faction === 'player', P = this.player; if (s.struck) return this.yielded(s, dt); a.t -= dt; if ((s.hunter || s.isBoss) && P.alive && !this.harbor && !a.target) { a.target = P; a.provoked = 20; a.t = 6; } a.provoked -= dt;
    if (this.harbor) { a.target = null; a.provoked = 0; a.t = 1; if (ally) { a.loot = null; s.throttle = 0; s.rudder = 0; return; } } // пока игрок в порту, бой не идёт
    if (a.target && (!a.target.alive || a.target.struck || !hostile(s.faction, a.target.faction))) a.target = null; if (ally && s.ord) { this.checkOrder(s); if (s.ord && s.ord.T) { a.target = s.ord.T; a.t = 1; } } const O = ally ? s.ord : null;
    if (a.t <= 0) {
      a.t = rnd(.8, 1.5); const eng = this.ships.filter(q => q !== s && q.alive && q.ai.target === P && q.faction !== 'player' && q.faction !== 'merchant').length, navy = s.faction === 'navy', cap = Math.min(5, 1 + Math.max(this.captured >> 1, Math.round(this.thr * 3)));
      let best = null, bs = O ? 215 : ally ? 380 : s.faction === 'merchant' ? 560 : navy ? 560 : 430; bs *= Weather.sight(); // купец смотрит в оба, флот ищет пиратов дальше всех
      for (const q of this.ships) { if (q === s || !q.alive || q.struck || !hostile(s.faction, q.faction)) continue; if (ally && q.faction === 'merchant' && q.ai.provoked <= 0) continue; if (q.isPlayer && s.faction !== 'merchant' && a.target !== P && a.provoked <= 0 && eng >= cap) continue; if (this.grap(q)) continue; const d = Math.hypot(q.x - s.x, q.z - s.z) * (q === a.target ? .75 : 1); if (!ally && q.faction === 'player' && this.hidden(s, d)) continue; if (d < bs) { bs = d; best = q; } }
      const L = a.lead; if (L && !L.alive) a.lead = null; else if (L && !best && L.ai.target && L.ai.target.alive && L.ai.mood === 'hunt') { best = L.ai.target; a.provoked = 8; }
      if (best || a.provoked <= 0) a.target = best;
    }
    const T = a.target; a.mood = '';
    if (T) {
      a.loot = null;
      const dx = T.x - s.x, dz = T.z - s.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz), scared = s.faction === 'merchant' || (s.hull < s.maxHull * .28 && !s.isBoss && !ally && !s.hunter);
      const angry = s.faction === 'navy'; a.mood = scared ? 'flee' : 'hunt'; if (scared) this.bait(s, T, d, dt); this.nerve(s, T, d, dt); if (T.faction === 'player' && !ally && d < 600) this.notice(s, scared);
      if (O && this.maneuver(s, O, T, d, to)); else if (scared) this.steer(s, to + Math.PI, 1); // удирает на всех парусах, вплотную огрызается бортом
      else {
        const ideal = T.isFort ? 150 : O && O.k === 'board' ? 38 + s.cls.L : (angry ? 72 : 85) + s.cls.L; const own = d < 260 ? this.inLine(s, T.x, T.z) : null; a.go = (a.go || 0) - dt;
        if (own) { if (a.go <= 0) a.side = own.lat > 0 ? 1 : -1; a.go = 2.5; } // свой на линии огня: обходим его с той стороны, где линия откроется быстрее
        else if (a.go > 0); else if (Math.abs(angDiff(to, s.yaw - Math.PI / 2)) < .5) a.side = -1; else if (Math.abs(angDiff(to, s.yaw + Math.PI / 2)) < .5) a.side = 1;
        const broad = to - a.side * Math.PI / 2; // курс, при котором цель на траверзе
        const run = !ally && !own && T.faction === 'player' && !T.isFort && T.speed > T.cls.speed * .4 && Math.cos(angDiff(T.yaw, to)) > .6 && d > 50 + s.cls.L / 2 && (d > 125 || (a.tail = (a.tail || 0) - dt) > 0); // цель удирает: между залпами идём по её следу
        const k = clamp((d - ideal) / 110, -.6, own ? .45 : 1); if (run) { const w = Math.max(0, -dx * -T.fwd[0] - dz * -T.fwd[1] - 45); this.steer(s, Math.atan2(dx - T.fwd[0] * w, dz - T.fwd[1] * w), 1); } else this.steer(s, broad + a.side * k * Math.PI / 2 * .95, own || d > (angry ? 130 : 220) ? 1 : angry ? .75 : .62);
      }
      const q = this.sideTo(s, T.x, T.z);
      if (d < 235 && !this.quiet(O, T) && !(this.grap(T)) && q.off > .86 && s.reload[q.side] <= 0) { a.react += dt; if (a.react > (s.faction === 'navy' ? .25 : .45)) { a.react = 0; const kind = s.kind; if (d > AMMO[kind].R - 8) { if (!O || O.k !== 'chase') s.load('ball'); return; } const tf = d / AMMO[kind].V * 1.05, lead = [T.x + T.fwd[0] * T.speed * tf, kind === 'ball' && !T.isFort ? 1.8 : T.aimY(kind), T.z + T.fwd[1] * T.speed * tf]; if (this.inLine(s, lead[0], lead[2])) return; a.tail = 12; this.fire(s, q.side, lead, (s.isBoss ? 4.5 : ally ? 6 : (s.faction === 'navy' ? 7.5 : 8) - 2 * this.thr) + d * .035, kind); s.load(T.isFort ? 'ball' : O && O.T ? this.ordKind(O, T, d) : s.cls.guns > 5 && d < 95 && Math.random() < .3 ? 'grape' : !ally && d < 190 && T.set > .5 && Math.random() < .15 ? 'chain' : 'ball'); } }
    } else if (ally && !O && this.forage(s, dt)); else if (ally) { a.loot = null; if (!O || !this.maneuver(s, O, null, 1e9, 0)) this.formation(s); }
    else if (this.escort(s) || this.follow(s)); else if (s.faction === 'merchant' && this.trade(s, dt)); // купец идёт своим торговым путём
    else {
      if (!a.wp || Math.hypot(a.wp[0] - s.x, a.wp[1] - s.z) < 70) for (let i = 0; i < 30; i++) { const w = s.faction === 'navy' && i < 6 && Math.random() < .6 && this.lanePoint(), x = w ? w.L.pts[w.i][0] : rnd(-1250, 1250), z = w ? w.L.pts[w.i][1] : rnd(-1250, 1250); if (this.deep(x, z, 40)) { a.wp = [x, z]; a.haste = false; break; } }
      if (a.wp) this.steer(s, Math.atan2(a.wp[0] - s.x, a.wp[1] - s.z), a.haste ? .9 : .55); if (a.provoked <= 0 && s.hull < s.maxHull) s.hull = Math.min(s.maxHull, s.hull + dt * .5); // вне боя команда чинит корпус
    }
  },
  collide(dt) {
    const S = this.ships; for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      const a = S[i], b = S[j]; if (a.sinkT > 3 || b.sinkT > 3 || this.grap(a) && this.grap(a) === this.grap(b)) continue;
      if (Math.hypot(a.x - b.x, a.z - b.z) > (a.cls.L + b.cls.L) / 2 + 4) continue; const g = this.gap(a, b), own = a.faction === b.faction && !this.harbor && !(this.choice && (this.choice.s === a || this.choice.s === b)); if (g > (own ? 5 : .4)) continue;
      if (own) { // свои расходятся сами: толкаем поперёк корпуса, флагман при этом не сносит
        const v = a.port, sd = (b.x - a.x) * v[0] + (b.z - a.z) * v[1] < 0 ? -1 : 1, k = (5 - g) * 1.5 * dt, wa = a.isPlayer ? 0 : b.isPlayer ? 1 : .5; a.px -= v[0] * sd * k * wa; a.pz -= v[1] * sd * k * wa; b.px += v[0] * sd * k * (1 - wa); b.pz += v[1] * sd * k * (1 - wa); if (g > .4) continue;
      }
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, ma = a.cls.L ** 2, mb = b.cls.L ** 2, k = Math.min(3, .4 - g) * 12 * dt, wa = mb / (ma + mb), wb = 1 - wa; a.x -= dx / l * k * wa; a.z -= dz / l * k * wa; b.x += dx / l * k * wb; b.z += dz / l * k * wb;
      const rel = Math.hypot(a.fwd[0] * a.speed - b.fwd[0] * b.speed, a.fwd[1] * a.speed - b.fwd[1] * b.speed); const dr = Math.exp(-dt * (own ? .3 : 1.5)); a.speed *= dr; b.speed *= dr;
      if (rel > 7 && a.bumpT <= 0 && b.bumpT <= 0) { a.bumpT = b.bumpT = 2; if (hostile(a.faction, b.faction) || hostile(b.faction, a.faction)) { this.damage(a, rel * wa * .8, null); this.damage(b, rel * wb * .8, null); } Render.emit(4, 20, [(a.x + b.x) / 2, 2, (a.z + b.z) / 2], [0, 6, 0], { spread: 6, life: 2, size: .22 }); if (a.isPlayer || b.isPlayer) { this.shake = .6; Sound.play('crunch'); } }
    }
  },

  // ───────── Прицеливание игрока ─────────
  aim() {
    const K = AMMO[this.ammo], RANGE = K.R, p = this.player, c = this.cam, f = V3.norm(V3.sub(c.look, c.pos)), fl = Math.hypot(f[0], f[2]), dx = f[0] / fl, dz = f[2] / fl;
    const t = f[1] < -.012 ? c.pos[1] / -f[1] * fl : 1e4; let x = c.pos[0] + dx * t, z = c.pos[2] + dz * t; let d = Math.hypot(x - p.x, z - p.z);
    if (d > RANGE || t > 9e3) { x = p.x + dx * RANGE; z = p.z + dz * RANGE; d = RANGE; } if ((x - p.x) * dx + (z - p.z) * dz < 30) { x = p.x + dx * 45; z = p.z + dz * 45; d = 45; }
    // Помощь в прицеливании: ближайшая к лучу цель + упреждение
    let lock = null, bs = 1; for (const s of this.targets()) { if (!s.alive || s.faction === 'player') continue; const sx = s.x - p.x, sz = s.z - p.z, l = Math.hypot(sx, sz); if (l > RANGE + 10) continue; const off = Math.abs(sx * dz - sz * dx) / (s.cls.L * .55 + l * .1), al = sx * dx + sz * dz; if (al > 0 && off + l * .0008 < bs) { bs = off + l * .0008; lock = s; } }
    let y = .5; if (lock) { const l = Math.hypot(lock.x - p.x, lock.z - p.z), tf = l / K.V * 1.05; x = lock.x + lock.fwd[0] * lock.speed * tf; z = lock.z + lock.fwd[1] * lock.speed * tf; y = lock.aimY(this.ammo); d = l; }
    const q = this.sideTo(p, x, z); return { p: [x, y, z], side: q.side, ok: q.off > .72, lock, dist: d, max: !lock && d >= RANGE - 1 };
  },
  // Во что может целиться игрок: корабли и батареи чужих фортов
  targets() { const p = this.player, r = [...this.ships]; for (const q of World.ports) if (q.foe && q.hp > 0 && Math.hypot(q.x - p.x, q.z - p.z) < 380) r.push(...q.bat); return r; },
  // Баллистика залпа: дуга, размер зоны падения (тот же разброс, что в shot) и остров на пути
  solve(a) {
    const K = AMMO[this.ammo], p = this.player, v = p.port, f = p.fwd, m = [p.x + v[0] * a.side * p.cls.B * .6, p.y + p.cls.H, p.z + v[1] * a.side * p.cls.B * .6], dx = a.p[0] - m[0], dz = a.p[2] - m[2], d = Math.max(1, Math.hypot(dx, dz)), v2 = K.V * K.V, h = a.p[1] - m[1], th = (v2 - Math.sqrt(Math.max(0, v2 * v2 - GRAV * (GRAV * d * d + 2 * h * v2)))) / (GRAV * d);
    const at = u => { const x = d * u; return [m[0] + dx * u, m[1] + x * th - GRAV * x * x * (1 + th * th) / (2 * v2), m[2] + dz * u]; };
    const gs = p.cls.gunPos[a.side], ext = Math.max(...gs.map(g => Math.abs(g[2]))) * .55, e = (1.6 + a.dist * .027) * 1.15 * (1 + 1.3 * Weather.k) * K.err * p.mod('err'), al = Math.abs(dx * f[0] + dz * f[1]) / d, vx = K.V / Math.sqrt(1 + th * th), fall = Math.sqrt((th * vx) ** 2 + 2 * GRAV * Math.max(0, m[1])) / vx, dth = K.dth * (K.n > 1 ? 1.7 : 1.15);
    let block = null; for (let i = 3; i < 40 && !block; i++) { const q = at(i / 40); if (World.height(q[0], q[2]) > q[1]) block = q; }
    return { at, m, d, along: e + ext * al + (d * dth * (1 + th * th) + 1.1) / Math.max(.05, fall), across: e + ext * Math.sqrt(1 - al * al) + d * K.daz, block };
  },
  // Вид из-за борта: паруса остаются за спиной камеры
  get aiming() { return K_ZOOM.on && this.mode === 'play' && !this.board && !this.choice && !this.harbor && this.player.alive; },
  sidePos(side) { const p = this.player, c = p.cls, v = p.port, o = c.B * 1.25 + 3; return [p.x + v[0] * side * o, c.H + 11 + p.y * .4, p.z + v[1] * side * o]; },
  setAim(on) {
    if (K_ZOOM.on === on) return; const c = this.cam, a = this.mode === 'play' && this.player.alive ? this.aim() : null, y0 = c.yaw + (c.dy || 0), p0 = c.pitch + (c.dp || 0); K_ZOOM.on = on; if (on) this.slow(); if (!a) return;
    if (on) { c.keep = c.pitch; const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), v = this.player.port; c.side = fx * v[0] + fz * v[1] > 0 ? 1 : -1; c.back = null;
      // Смотрели мимо сектора орудий — сразу поворачиваемся к борту, где ближе враг, а после прицеливания вернём взгляд
      if (!a.ok) { const p = this.player; let bd = 330, tg = null; for (const q of this.ships) if (q.alive && q.faction !== 'player') { const w = this.sideTo(p, q.x, q.z); if (w.off > .74 && w.dist < bd) { bd = w.dist; c.side = w.side; tg = q; } } const r = Math.min(110, AMMO[this.ammo].R * .8); c.back = angDiff(c.yaw, p.yaw); a.p = tg ? [tg.x, 0, tg.z] : [p.x + v[0] * c.side * r, 0, p.z + v[1] * c.side * r]; }
      const s = this.sidePos(c.side), dx = a.p[0] - s[0], dz = a.p[2] - s[2]; c.yaw = Math.atan2(dx, dz); c.pitch = clamp(Math.atan(s[1] / Math.hypot(dx, dz)), .015, .95); }
    else { c.yaw = c.back != null ? this.player.yaw + c.back : Math.atan2(a.p[0] - this.player.x, a.p[2] - this.player.z); c.back = null; c.pitch = c.keep ?? c.pitch; }
    c.dy = angDiff(y0, c.yaw); c.dp = p0 - c.pitch; // остаток поворота плавно гаснет в camera()
  },
  playerFire(side) {
    if (this.mode !== 'play' || this.board || this.choice || this.harbor || !this.player.alive) return; const p = this.player, kind = this.ammo, RANGE = AMMO[kind].R; this.slow(); p.load(kind);
    if (!side) { const a = this.aim(); if (!a.ok) return this.msg(tr('Цель вне сектора: разверните корабль бортом'), 'bad'); this.fire(p, a.side, a.p, 1.6 + a.dist * .027, kind); return; }
    let best = null, bd = RANGE; for (const s of this.targets()) if (s.alive && s.faction !== 'player') { const q = this.sideTo(p, s.x, s.z); if (q.side === side && q.off > .72 && q.dist < bd) { bd = q.dist; best = s; } }
    const v = p.port, tf = bd / AMMO[kind].V * 1.05, aim = best ? [best.x + best.fwd[0] * best.speed * tf, best.aimY(kind), best.z + best.fwd[1] * best.speed * tf] : [p.x + v[0] * side * 110, .5, p.z + v[1] * side * 110]; this.fire(p, side, aim, 1.6 + bd * .027, kind);
  },
  setAmmo(k) { if (this.mode !== 'play' || this.ammo === k) return; this.ammo = k; this.player.load(k); Sound.play('load'); },

  // ───────── Ускорение времени ─────────
  // Мир считается несколькими обычными шагами за кадр, поэтому ускоряются все корабли. При угрозе время само возвращается к обычному.
  warp: 1, warpK: 1, warpPort: null,
  danger() {
    const p = this.player; if (this.board) return tr('идёт абордаж'); let near = null, nd = 230;
    for (const s of this.ships) {
      if (!s.alive || s.faction === 'player') continue; const d = Math.hypot(s.x - p.x, s.z - p.z), T = s.ai.target;
      if (T && T.faction === 'player' && T.alive && s.ai.mood === 'hunt' && (d < 450 || Math.hypot(s.x - T.x, s.z - T.z) < 300)) return tr`«${s.name}» атакует`;
      if (d < nd) { nd = d; near = s; }
    }
    const w = Towns.near(p.x, p.z); if (w && w.d < 330 && w.q.hp > 0) return tr`рядом чужой форт, ${w.q.name}`;
    if (this.kegs.some(k => (k.clear || k.fac !== 'player') && Math.hypot(k.x - p.x, k.z - p.z) < 110)) return tr('рядом пороховая бочка'); if (Weather.k > .3) return tr('шторм'); if (near) return tr`рядом «${near.name}»`; if (this.edge) return tr('впереди край карты');
    if (p.speed > 1) for (let d = p.cls.L * .6; d < p.cls.L * .6 + 30 + p.speed * 7; d += 12) if (World.bar(p.x + p.fwd[0] * d, p.z + p.fwd[1] * d) > -(p.cls.D + 1.2)) return tr('впереди мель');
    const n = this.nearPort(); if (this.warpPort && (!n || n.q !== this.warpPort || n.d > 170)) this.warpPort = null; if (n && n.d < 130 && n.q !== this.warpPort) return tr`рядом порт ${n.q.name}`;
    return '';
  },
  setWarp() { // ×1 → ×3 → ×6 → ×1
    if (this.mode !== 'play' || this.choice || this.harbor || !this.player.alive) return; if (this.warp === 6) { this.warp = 1; return; }
    if (this.warp === 1) { const n = this.nearPort(); this.warpPort = n && n.d < 170 ? n.q : null; } // из порта можно уйти сразу на ускорении
    const r = this.danger(); if (r) { this.warp = 1; this.msg(tr`Сейчас время не ускорить: ${r}`, 'bad'); return; } this.warp = this.warp === 1 ? 3 : 6;
  },
  slow(why) { if (this.warp === 1) return; this.warp = 1; this.warpK = Math.min(this.warpK, 1.6); if (why) { this.msg(tr`Время снова обычное: ${why}`, 'bad'); Sound.play('bell'); } },
  // Возвращает, сколько игрового времени прошло за кадр
  advance(dt) {
    if (this.warp > 1) { if (this.mode !== 'play' || this.choice || this.harbor) this.slow(); else { const r = this.danger(); if (r) this.slow(r); } }
    const K = this.keys, turn = K.KeyA || K.KeyD || K.ArrowLeft || K.ArrowRight, want = turn ? Math.min(2, this.warp) : this.warp; // на повороте руля сбавляем, иначе не удержать курс
    this.warpK += (want - this.warpK) * (1 - Math.exp(-dt * (want < this.warpK ? 9 : 3))); if (Math.abs(want - this.warpK) < .03) this.warpK = want;
    const all = dt * this.warpK, n = this.warpK > 1 ? Math.ceil(all / .025) : 1, w = this.warp; let done = 0; for (let i = 0; i < n; i++) { this.update(all / n); done += all / n; if (this.warp < w) break; } return done;
  },

  update(dt) {
    if (this.mode === 'play' && !this.harbor) { this.seaT += dt; Ports.trickle(dt, this); if ((this.thrT = (this.thrT || 0) - dt) <= 0) { this.thrT = 1; this.thr = this.threat(); } }
    this.time += dt; const p = this.player, K = this.keys, play = this.mode === 'play'; const wa = .64 + Math.sin(this.time * .011) * .8; this.wind = [Math.sin(wa), Math.cos(wa)]; this.edge = 0; this.hurt = Math.max(0, (this.hurt || 0) - dt * 1.3); this.shake = Math.max(0, this.shake - dt * 1.5);
    if (this.harbor) p.rudder = p.throttle = 0; else if (play && p.alive && !this.board) { p.throttle = clamp(p.throttle + ((K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0)) * dt * .95, 0, 1); p.rudder = (K.KeyA || K.ArrowLeft ? 1 : 0) - (K.KeyD || K.ArrowRight ? 1 : 0); } else if (this.mode === 'menu') { p.throttle = .45; if (!p.alive) return; this.steer(p, p.yaw + .06, .45); }
    for (const s of this.ships) { if (!s.isPlayer && s.alive && this.mode !== 'menu' && !this.grap(s) && !(this.choice && this.choice.s === s)) { this.think(s, dt); if (Weather.k > .25) s.throttle = Math.min(s.throttle, REEF - .04); } s.update(dt, this); } Weather.update(dt, this); Events.update(dt, this);
    for (const q of this.queue) { q.t -= dt; if (q.t <= 0) this.shot(q); } this.queue = this.queue.filter(q => q.t > 0);
    this.stepBalls(dt); this.stepKegs(dt); Crew.update(dt, this); Ports.update(dt, this.cam.pos); Towns.update(dt, this); this.collide(dt); this.stepBoard(dt); if (this.prize) this.stepBoard(dt, this.prize); this.stepRaid(dt); if (play && !this.harbor) this.stepCourse();
    for (const l of this.loot) { l.t += dt; for (const s of this.ships) if (s.alive && s.faction === 'player' && l.n > 0 && Math.hypot(l.x - s.x, l.z - s.z) < s.cls.L * .5 + 7) this.gather(l, s); } this.loot = this.loot.filter(l => l.t < 150);
    this.ships = this.ships.filter(s => !s.dead && (s.isPlayer || s.faction === 'player' || s.isBoss || s.convoy || Math.hypot(s.x - p.x, s.z - p.z) < 1700));
    if (this.bossT > 0 && play && !this.harbor && !this.board && !this.choice && (this.bossT -= dt) <= 0) this.callBoss();
    this.spawnT -= dt; if (this.spawnT <= 0) { this.spawnT = 5; if (this.ships.filter(s => s.alive && s.faction !== 'player' && !s.convoy).length < 8) this.spawn(); }
    for (const m of this.log) m.t += dt; this.log = this.log.filter(m => m.t < 6.5);
    // Время суток: Солнце плавно ходит между рассветом и закатом, ночи нет
    this.todT += dt * .0011; this.tod += (this.todT - this.tod) * (1 - Math.exp(-dt * 1.2));
  },
  sunDir() { const a = this.tod * Math.PI, e = lerp(.075, .95, Math.pow(Math.abs(Math.sin(a)), 1.2)), z = .9 + this.tod * 1.7; return [Math.sin(z) * Math.cos(e), Math.sin(e), Math.cos(z) * Math.cos(e)]; },

  camera(dt) {
    const c = this.cam, p = this.player, L = p.cls.L;
    // У причала камера стоит перед берегом, а при выборе заведения подходит к нему; правую часть экрана занимает карточка
    if (this.harbor) {
      const q = this.harbor, o = this.raid || this.spoils ? { cam: [12.5, 8.2, 13], look: [-2.5, 2.6, -8] } : PLACES[this.place] || { cam: [21, 12.5, 55], look: [0, 4.5, -14] }, W = v => { const a = Ports.toWorld(q, v[0], v[2]); return [a[0], v[1], a[1]]; }, asp = innerWidth / innerHeight, wide = innerWidth > 800; let A = W(o.cam), B = W(o.look);
      if (this.place === 'sails' && !this.raid && !this.spoils) { const s = this.fit && this.fit.alive ? this.fit : p, h = Math.max(...s.cls.masts.map(m => m[1])), r = h * 1.3 + 12, u = .8, v = .6; B = [s.x, h * .5, s.z]; A = [s.x + (u * q.fz + v * q.fx) * r, h * .45 + 4, s.z + (v * q.fz - u * q.fx) * r]; A[1] = Math.max(A[1], World.height(A[0], A[2]) + 4); } // парусный мастер: смотрим на сам корабль
      const back = Math.max(1, (this.place ? 1.25 : 1.5) / asp), f = V3.sub(B, A), l = V3.len(f), y = Math.atan2(f[0], f[2]); A = V3.sub(B, V3.mul(f, back)); if (this.place && wide) { const s = l * back * Math.tan(.45) * asp * 440 / innerWidth, d = [-Math.cos(y) * s, 0, Math.sin(y) * s]; A = V3.add(A, d); B = V3.add(B, d); }
      const k = 1 - Math.exp(-dt * 3.2), sw = Math.sin(this.time * .16) * .7; c.dock = c.dock ? [V3.lerp(c.dock[0], A, k), V3.lerp(c.dock[1], B, k)] : [A, B]; c.pos = [c.dock[0][0] - Math.cos(y) * sw, c.dock[0][1] + Math.sin(this.time * .23) * .25, c.dock[0][2] + Math.sin(y) * sw]; c.look = c.dock[1]; c.fov = .9; c.ab = 0; return;
    }
    if (this.mode === 'menu') { c.yaw += dt * .05; c.pitch = .13; }
    const bo = this.board, bk = this.bk = lerp(this.bk || 0, bo ? 1 : 0, 1 - Math.exp(-dt * 1.8)); if (bo) this.bp = [(bo.b.x - p.x) * .5, (bo.b.z - p.z) * .5]; else if (this.choice) this.bk = 1; const bp = this.bp || [0, 0]; // в абордаже камера ближе и смотрит между кораблями
    const D = lerp((L * 1.25 + 24) * c.dist, (L * .55 + 15) * c.dist, bk), tgt = [p.x + bp[0] * bk, lerp(L * .34 + 3.5, p.cls.H + 2.2, bk) + p.y * .3, p.z + bp[1] * bk], k = 1 - Math.exp(-dt * 7); c.focus = this.camInit ? V3.lerp(c.focus, tgt, k) : tgt; this.camInit = true; c.focus[0] = tgt[0]; c.focus[2] = tgt[2];
    const ek = Math.exp(-dt * 11); c.dy = (c.dy || 0) * ek; c.dp = (c.dp || 0) * ek; const yaw = c.yaw + c.dy, pit = c.pitch + c.dp;
    const cp = Math.cos(pit), dir = [Math.sin(yaw) * cp, -Math.sin(pit), Math.cos(yaw) * cp]; let pos = V3.sub(c.focus, V3.mul(dir, D));
    // Прицеливание: камера уходит за тот борт, куда смотрит игрок; вплотную к чужому кораблю остаётся обычный вид
    const across = dir[0] * p.port[0] + dir[2] * p.port[1]; if (!c.side) c.side = 1; if (across * c.side < -.25) c.side = -c.side; c.sm = lerp(c.sm ?? c.side, c.side, 1 - Math.exp(-dt * 9)); const sp = this.sidePos(c.sm);
    const tight = this.ships.some(s => s !== p && !s.dead && Math.abs((sp[0] - s.x) * s.port[0] + (sp[2] - s.z) * s.port[1]) < s.cls.B * 1.2 + 2 && Math.abs((sp[0] - s.x) * s.fwd[0] + (sp[2] - s.z) * s.fwd[1]) < s.cls.L * .6);
    c.ab = lerp(c.ab || 0, this.aiming && !tight ? 1 : 0, 1 - Math.exp(-dt * 11)); if (c.ab > .001) pos = V3.lerp(pos, sp, c.ab);
    const gy = Math.max(World.height(pos[0], pos[2]) + 3, World.wave(pos[0], pos[2], this.time) + 2.2); const lift = Math.max(0, gy - pos[1]); this.lift = lerp(this.lift || 0, lift, lift > (this.lift || 0) ? .3 : k * .4); pos[1] = Math.max(pos[1] + this.lift, gy - 1);
    const s = this.shake * this.shake * 1.3, t = this.time * 38; c.pos = [pos[0] + Math.sin(t) * s, pos[1] + Math.sin(t * 1.3 + 2) * s, pos[2] + Math.cos(t * .9) * s]; c.look = V3.add(c.pos, V3.mul(dir, 50)); c.fov = lerp(c.fov, this.aiming ? .66 : 1.02, 1 - Math.exp(-dt * 9));
  },

  // ───────── Инстансы для рендера ─────────
  instances() {
    const I = { man: [], plank: [], ball: [], crate: [], rope: [], link: [], harp: [], keg: [] }, o = this.board, cam = this.cam.pos, t = this.time;
    for (const b of this.balls) {
      const r = AMMO[b.k].r * b.pw; if (b.k !== 'chain') { I.ball.push(...b.p, b.k === 'grape' ? r + .0012 * V3.len(V3.sub(b.p, cam)) : r, 0, 0, 0, 1, 1, 1, 1, 0); continue; }
      // Книппель: два полуядра, вращающиеся на цепи
      const a = t * 17 + b.spin, w = Math.atan2(b.v[0], b.v[2]) + Math.PI / 2, d = [Math.cos(a) * Math.sin(w) * .8, Math.sin(a) * .8, Math.cos(a) * Math.cos(w) * .8], A = V3.sub(b.p, d), B = V3.add(b.p, d); for (const q of [A, B]) I.ball.push(...q, r, 0, 0, 0, 1, 1, 1, 1, 0); I.rope.push(...A, .05, Math.atan2(d[0], d[2]), -Math.asin(d[1] / .8), 0, 1.6 / .05, 1, 1, 1, 0);
    }
    for (const l of this.loot) I.crate.push(l.x, World.wave(l.x, l.z, t) - .35, l.z, 1.15, l.yaw + t * .1, Math.sin(t * 1.1 + l.yaw) * .16, 0, 1, 1, 1, 1, 0);
    for (const l of this.loot) if (l.men) for (let i = 0; i < Math.min(3, l.men); i++) { const a = l.yaw + i * 2.1, y = World.wave(l.x, l.z, t); l.m = l.m || [0, 1, 2].map(() => Ports.person([0, 0], null)); Crew.push(I, [l.x + Math.sin(a) * 1.1, y - .75, l.z + Math.cos(a) * 1.1], l.m[i], a + 3, 0, 0, i ? ACT.flail : ACT.cheer, .99, t * 5 + i); }
    this.kegInstances(I, t); Crew.instances(I, this); Ports.instances(I, t);
    if (o) Crew.gear(I, o, t); if (this.prize) Crew.gear(I, this.prize, t); this.raidInstances(I);
    // Траектория залпа
    this.aimInfo = null; this.aimU = null;
    if (this.mode === 'play' && !o && !this.choice && !this.harbor && this.player.alive) {
      const a = this.aimInfo = this.aim(), p = this.player, q = a.sol = this.solve(a), own = a.own = this.inLine(p, a.p[0], a.p[2]), rdy = p.reload[a.side] <= 0, v = p.port, ab = this.cam.ab || 0;
      const col = !a.ok || !rdy ? [.6, .63, .66] : q.block || own ? [1, .5, .1] : a.lock ? [1, .2, .06] : [1, .78, .3];
      this.aimU = { uAimS: [p.x, p.z, v[0] * a.side, v[1] * a.side], uAimT: [a.p[0], a.p[2], q.along, q.across], uAimC: [...col, a.ok && !rdy ? .6 : 1], uAimK: [AMMO[this.ammo].R, ab, a.ok ? 1 : 0, 0] };
      if (a.ok) for (let i = 2; i < 34; i++) { const w = q.at(i / 34); if (q.block && Math.hypot(w[0] - q.m[0], w[2] - q.m[2]) > Math.hypot(q.block[0] - q.m[0], q.block[2] - q.m[2])) break; I.ball.push(...w, .0018 * V3.len(V3.sub(w, cam)) + .03, 0, 0, 0, 1, col[0] * .45, col[1] * .45, col[2] * .45, 2); }
    }
    return I;
  },
};
const pick2 = (a, r) => a[Math.min(a.length - 1, r * a.length | 0)];
const K_ZOOM = { on: false };
