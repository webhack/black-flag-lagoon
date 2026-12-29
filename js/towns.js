'use strict';
// ───────────────────────── Морские пути, чужие города, десант и приказы эскадре ─────────────────────────

// ───────── Поиск пути по воде: сетка глубин, A*, затем спрямление ─────────
const Sea = {
  N: 96, S: WORLD / 96, bad: null,
  build() {
    const { N, S } = this, B = this.bad = new Uint8Array(N * N), q = S * .42;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + .5) * S - WORLD / 2, z = (j + .5) * S - WORLD / 2; let h = -99; for (const a of [-q, 0, q]) for (const b of [-q, 0, q]) h = Math.max(h, World.height(x + a, z + b));
      B[j * N + i] = h > -7.5 || Math.max(Math.abs(x), Math.abs(z)) > 1400 ? 1 : 0;
    }
  },
  cell(x, z) { const { N, S, bad } = this, ci = clamp((x + WORLD / 2) / S | 0, 0, N - 1), cj = clamp((z + WORLD / 2) / S | 0, 0, N - 1); let b = -1, bd = 1e9; for (let r = 0; r < 14 && b < 0; r++) for (let j = Math.max(0, cj - r); j <= Math.min(N - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(N - 1, ci + r); i++) if (!bad[j * N + i]) { const d = Math.hypot(i - ci, j - cj); if (d < bd) { bd = d; b = j * N + i; } } return b; },
  at(c) { return [(c % this.N + .5) * this.S - WORLD / 2, ((c / this.N | 0) + .5) * this.S - WORLD / 2]; },
  // Чистая вода по прямой с запасом на ширину корабля
  clear(a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, n = Math.ceil(l / 12), px = -dz / l * 16, pz = dx / l * 16; for (let i = 0; i <= n; i++) { const x = a[0] + dx * i / n, z = a[1] + dz * i / n; if (World.height(x, z) > -7 || World.height(x + px, z + pz) > -6 || World.height(x - px, z - pz) > -6) return false; } return true; },
  path(ax, az, bx, bz) {
    const { N, bad } = this, A = this.cell(ax, az), B = this.cell(bx, bz); if (A < 0 || B < 0) return null;
    const g = new Float32Array(N * N).fill(1e9), from = new Int32Array(N * N).fill(-1), heap = [], bi = B % N, bj = B / N | 0, est = c => Math.hypot(c % N - bi, (c / N | 0) - bj);
    const push = (c, f) => { let i = heap.push([f, c]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const r = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let i = 0; for (;;) { let m = i; for (const k of [i * 2 + 1, i * 2 + 2]) if (k < heap.length && heap[k][0] < heap[m][0]) m = k; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return r; };
    g[A] = 0; push(A, est(A));
    while (heap.length) {
      const [f, c] = pop(); if (c === B) break; if (f > g[c] + est(c) + .01) continue; const ci = c % N, cj = c / N | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const i = ci + di, j = cj + dj; if (!di && !dj || i < 0 || j < 0 || i >= N || j >= N) continue; const n = j * N + i; if (bad[n] || di && dj && (bad[cj * N + i] || bad[j * N + ci])) continue;
        let near = 0; for (const o of [1, -1, N, -N]) near += bad[n + o] || 0; const v = g[c] + Math.hypot(di, dj) + near * .5; if (v < g[n] - 1e-4) { g[n] = v; from[n] = c; push(n, v + est(n)); }
      }
    }
    if (g[B] > 1e8) return null; const raw = [[bx, bz]]; for (let c = B; c >= 0; c = from[c]) raw.push(this.at(c)); raw.push([ax, az]); raw.reverse();
    const out = [raw[0]]; let i = 0; while (i < raw.length - 1) { let j = raw.length - 1; while (j > i + 1 && !this.clear(raw[i], raw[j])) j--; out.push(raw[j]); i = j; } return out;
  },
  length(p) { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; },
  // Равномерные точки вдоль пути, чтобы купец мог войти в него с любого места
  dense(p, step) { const o = [p[0]]; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 1; k <= n; k++) o.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); } return o; },
};

// ───────── Чужие города ─────────
const TOWN = [{ hp: 300, gar: 16, guns: 6, gold: 600, cargo: 45, join: 14 }, { hp: 480, gar: 24, guns: 8, gold: 900, cargo: 70, join: 22 }, { hp: 680, gar: 34, guns: 10, gold: 1300, cargo: 100, join: 30 }];
const TOWN_GOODS = [['sugar', 'rum'], ['tobacco', 'cloth'], ['spice', 'silver']];
const TWR = [[-32, -13, 14.4], [36, -10, 10.6]]; // башни: u, v, высота площадки
const FORT_GUNS = [[18, 3.95, -3.1], [-18, 3.95, -3.1], [22.5, 3.95, -3.1], [-22.5, 3.95, -3.1], [27, 3.95, -3.1], [-27, 3.95, -3.1], [37.2, 11.8, -5.6], [-30.8, 15.6, -9], [34.4, 11.8, -5.6], [-33.6, 15.6, -9]];
const FORT_AIM = [[-32, 9, -11], [36, 7, -8], [-22.5, 4, -4.5], [22.5, 4, -4.5]];
const SACK = 420; // секунд город оправляется после грабежа

// Батареи на набережной и вторая башня: ставятся только в чужих городах
function buildFort() {
  const m = new MeshBuilder(), ST = [1.05, 1.02, .98], IR = [.07, .07, .08], WD = [.75, .5, .32];
  const gun = (u, y, v) => { m.cyl([u, y - .06, v - 1.9], [u, y, v], .24, .16, 10, IR); m.cyl([u, y - .01, v - .12], [u, y, v + .02], .2, .2, 10, IR); m.ball([u, y - .07, v - 1.98], [.13, .13, .13], 7, 5, IR); m.box([u, y - .42, v - 1.35], [.62, .42, 1.5], WD, 0); for (const s of [-1, 1]) for (const z of [-1.85, -.8]) m.cyl([u + s * .32, y - .68, v + z], [u + s * .44, y - .68, v + z], .24, .24, 10, WD, 0); };
  for (const s of [-1, 1]) { for (const u of [15.8, 20.2, 24.8, 29.2]) { m.box([s * u, 3.5, -3.95], [2.5, 1.5, 1.05], ST, 16); m.box([s * u, 4.29, -3.95], [2.7, .12, 1.25], [1.3, 1.25, 1.15], 16); } for (const u of [20.2, 24.8]) for (let k = 0; k < 4; k++) m.ball([s * u + (k % 3 - 1) * .3, 2.98 + (k > 2 ? .2 : 0), -5.2], [.14, .14, .14], 7, 5, IR); }
  { const [x, z] = TWR[1], y = 10.6; m.cyl([x, -4, z], [x, y, z], 5, 4.1, 18, [1.3, 1.24, 1.12], 16); m.cyl([x, y - .4, z], [x, y + .5, z], 4.6, 4.6, 18, ST, 16); for (let i = 0; i < 11; i++) { const a = (i + .5) / 11 * TAU, c = Math.cos(a), s = Math.sin(a); if (c > .75) continue; m.cyl([x + s * 4.2, y + .4, z + c * 4.2], [x + s * 4.2, y + 1.7, z + c * 4.2], .72, .66, 6, ST, 16); }
    m.cyl([x, y, z - 1], [x, y + 11, z - 1], .13, .08, 7, [.55, .47, .4], 0); m.grid((u, v) => [x, y + 7.4 + v * 3.2, z - .9 + u * 5], 18, 5, [1, 1, 1], 2, { aux: () => [x, z - 1] }); }
  for (const [u, y, v] of FORT_GUNS) gun(u, y, v); return m;
}

const Towns = {
  lanes: [],
  get foes() { return World.ports.filter(q => q.foe); },
  init() {
    Sea.build(); this.foes.forEach((q, i) => {
      q.lvl = Math.min(i, 2); q.goods = TOWN_GOODS[i % 3]; q.fort = { faction: 'navy', isPlayer: false, get name() { return tr`Форт ${q.name}`; }, alive: false, cls: { power: 1.2 } };
      // Точки прицеливания ведут себя как неподвижный корабль, поэтому прицел и союзники работают с ними без особых случаев
      q.bat = FORT_AIM.map(([u, y, v]) => { const [x, z] = Ports.toWorld(q, u, v); return { x, z, q, isFort: true, get name() { return tr`форт ${q.name}`; }, faction: 'navy', cls: { L: 13, B: 8 }, fwd: [q.fz, -q.fx], port: [q.fx, q.fz], speed: 0, set: 0, rig: 1, weak: false, aimY: () => y, get alive() { return q.hp > 0; } }; });
    });
    this.makeLanes(); this.reset();
  },
  reset() { for (const q of this.foes) { const T = TOWN[q.lvl]; Object.assign(q, { max: T.hp, hp: T.hp, garM: T.gar, gar: T.gar, sack: 0, alert: 0, grace: 0, load: 2, fires: [], warned: 0, cried: false }); } },
  dockAt(q, v = 125) { return Ports.toWorld(q, 0, v); },
  makeLanes() {
    this.lanes = []; const F = this.foes, add = (a, b, p) => { if (p) this.lanes.push({ a, b, pts: Sea.dense(p, 70), line: p, len: Sea.length(p), goods: [...new Set([...a.goods, ...(b ? b.goods : ['cloth'])])], to: b ? b.name : 'Старый Свет' }); };
    for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) add(F[i], F[j], Sea.path(...this.dockAt(F[i]), ...this.dockAt(F[j])));
    // Океанские пути: от крайних городов к ближайшему открытому краю карты
    for (const q of F.length > 1 ? [F[0], F[F.length - 1]] : F) { const c = this.dockAt(q); let b = null; for (let k = -1200; k <= 1200; k += 300) for (const e of [[k, -1370], [k, 1370], [-1370, k], [1370, k]]) { const d = Math.hypot(e[0] - c[0], e[1] - c[1]); if (d < 500 || World.height(...e) > -12 || this.lanes.some(l => !l.b && Math.hypot(l.line[l.line.length - 1][0] - e[0], l.line[l.line.length - 1][1] - e[1]) < 700)) continue; const p = Sea.path(...c, ...e), l = p ? Sea.length(p) : 1e9; if (l < (b ? b.l : 1e8)) b = { l, p }; } if (b) add(q, null, b.p); }
  },
  near(x, z) { let b = null; for (const q of this.foes) { const d = Math.hypot(q.x - x, q.z - z); if (!b || d < b.d) b = { q, d }; } return b; },

  // Высота построек в точке города: по ней ядро «видит» стены
  top(u, v) {
    for (const [a, b, h] of TWR) if (Math.hypot(u - a, v - b) < 5.4) return [h + 1.4, 1];
    if (v > -7.5 && v < -2.6 && Math.abs(u) < 34) return [Math.abs(u) > 14 ? 5.2 : 3.4, 1]; if (Math.abs(u + 9) < 6 && Math.abs(v + 17) < 4.2) return [11, .3]; if (v < -13 && v > -41 && Math.abs(u) < 34) return [7, .3]; return null;
  },
  hit(b, g) {
    const [x, y, z] = b.p; if (y > 16 || y < .8) return false;
    for (const q of World.ports) {
      if (!q.foe || b.s === q.fort || Math.abs(x - q.x) > 60 || Math.abs(z - q.z) > 60) continue; const [u, v] = Ports.toLocal(q, x, z), T = this.top(u, v); if (!T || y > T[0]) continue;
      const by = b.s, gr = b.k === 'grape', d = V3.len(V3.sub(b.p, g.cam.pos)), n = V3.mul(V3.norm(b.v), -1), pw = b.pw;
      if (gr) { Render.emit(0, 2, b.p, [n[0] * 2, 1.5, n[2] * 2], { spread: 1, life: .8, size: .3 }); Sound.play('rattle', d); }
      else { Render.emit(0, 12, b.p, [n[0] * 5, 4, n[2] * 5], { spread: 3.5, life: 2.4, size: 1.5 }); Render.emit(6, 6, b.p, [n[0] * 3, 3, n[2] * 3], { spread: 2.5, life: 2.4, size: 1.3 }); Render.emit(4, 16, b.p, [n[0] * 6, 7, n[2] * 6], { spread: 6, life: 2.2, size: .24 }); Render.emit(1, 12, b.p, [n[0] * 2, 2, n[2] * 2], { spread: 4 * pw, life: .35, size: 1.1 * pw }); Sound.play('hit', d / pw, pw); if (T[1] < 1) Crew.planks(b.p, n, 5); }
      if (by.faction !== 'player' || q.sack > 0) return true; this.wake(q, by, g); if (q.hp <= 0) return true;
      if (Math.random() < (gr ? .17 * pw : T[1] < 1 ? .3 : .12) && q.gar > 4) q.gar--;
      q.hp -= rnd(7.5, 11.5) * (gr ? .05 : b.k === 'chain' ? .3 : 1) * pw * T[1] * (by.isPlayer ? 1.12 : .6); if (!gr && Math.random() < .3 && q.fires.length < 7) q.fires.push([u, Math.min(y, T[0]), v]);
      if (q.hp <= 0) { q.hp = 0; q.gar = Math.max(4, Math.round(q.gar * .8)); for (const [a, c, h] of TWR) { const w = Ports.toWorld(q, a, c), p = [w[0], h, w[1]]; Render.emit(1, 40, p, [0, 8, 0], { spread: 8, life: .9, size: 2.6, r: 2.5 }); Render.emit(6, 26, p, [0, 6, 0], { spread: 5, life: 5, size: 3, r: 3 }); Render.emit(4, 50, p, [0, 12, 0], { spread: 9, life: 3.5, size: .35, r: 2 }); q.fires.push([a, h, c]); } Sound.play('sink', d); g.msg(tr`Форт «${q.name}» подавлен! Идите к причалу и высаживайте десант`, 'good'); }
      return true;
    }
    return false;
  },
  // Город поднял тревогу: жители прячутся, ближний королевский корабль идёт на помощь
  wake(q, by, g) {
    if (q.alert <= 0) { g.msg(tr`${q.name} поднимает тревогу!`, 'bad'); Sound.play('bell'); if (q.men) for (const m of q.men) { let k = 0; m.v0 = rnd(2.4, 3.2); m.carry = false; m.next = () => { if (k++) m.gone = true; return { u: m.u, w: m.w, job: 0, t: 0 }; }; m.tu = clamp(m.u + rnd(-8, 8), -30, 30); m.tw = -30; if (m.w > -3.6) { m.tu = 0; m.tw = -6; k = -1; } m.t = 0; } } q.alert = 45;
    if (!q.cried) { q.cried = true; const s = g.ships.filter(s => s.alive && s.faction === 'navy' && !s.ai.target && Math.hypot(s.x - q.x, s.z - q.z) < 800).sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z))[0]; if (s && by.alive) { s.ai.target = by; s.ai.provoked = 40; s.ai.seen = true; g.msg(tr`«${s.name}» спешит на помощь городу`, 'bad'); } }
  },
  update(dt, g) {
    for (const q of World.ports) {
      if (!q.foe) continue; const cd = Math.hypot(q.x - g.cam.pos[0], q.z - g.cam.pos[2]);
      if (cd < 1100) for (const [u, y, v] of q.fires) { const k = cd < 350 ? 1 : .4; if (Math.random() < dt * 9 * k) { const [x, z] = Ports.toWorld(q, u, v); Render.emit(6, 1, [x, y, z], [0, 3, 0], { spread: .9, life: 5, size: 1.7, r: .6 }); if (cd < 350) Render.emit(1, 2, [x, y - .4, z], [0, 2.2, 0], { spread: .9, life: .7, size: .8, r: .7 }); } }
      if (g.mode !== 'play') continue; q.grace -= dt; q.alert -= dt;
      if (q.sack > 0) { if ((q.sack -= dt) <= 0) { Object.assign(q, { sack: 0, hp: q.max, gar: q.garM, fires: [], cried: false, warned: 0 }); g.msg(tr`${q.name} отстроился: форт снова в строю`); } else if (q.fires.length && Math.random() < dt / 45) q.fires.shift(); continue; }
      if (q.alert <= 0 && q.hp > 0 && q.hp < q.max) { q.hp = Math.min(q.max, q.hp + dt * 1.2); q.cried = false; if (q.fires.length && Math.random() < dt / 12) q.fires.shift(); } // бросили осаду — форт чинится
      if (q.hp <= 0 && q.alert < -90) { q.hp = q.max * .25; g.msg(tr`Гарнизон «${q.name}» вернулся к пушкам`, 'bad'); }
      if (g.harbor || q.hp <= 0 || q.grace > 0) continue; const R = (q.alert > 0 ? 285 : g.mask ? 62 : 195) * (1 - .3 * Weather.k); let T = null, bd = R, seen = 0;
      for (const s of g.ships) if (s.alive && s.faction === 'player') { const d = Math.hypot(s.x - q.x, s.z - q.z); if (s.isPlayer) seen = d; if (Ports.toLocal(q, s.x, s.z)[1] < 4) continue; if (d < bd) { bd = d; T = s; } }
      if (seen && seen < 330 && g.time > q.warned) { q.warned = g.time + 120; if (q.alert <= 0) g.msg(g.mask ? tr`${q.name}: чужой город. Под торговым флагом форт пока молчит` : tr`${q.name}: чужой город. Ближе 200 м форт откроет огонь`, g.mask ? '' : 'bad'); }
      if (!T) { q.load = Math.max(q.load, 1.5); continue; } if ((q.load -= dt) > 0) continue; q.alert = Math.max(q.alert, 20); q.load = rnd(7.5, 9.5);
      const n = Math.max(2, Math.ceil(TOWN[q.lvl].guns * (.35 + .65 * q.hp / q.max))); for (let i = 0; i < n; i++) q.shots = (q.shots || []).concat({ t: i * .16 + Math.random() * .1, G: FORT_GUNS[i], T });
    }
    for (const q of World.ports) if (q.shots) { for (const s of q.shots) if ((s.t -= dt) <= 0 && q.hp > 0 && s.T.alive && !g.harbor) this.shoot(q, s, g); q.shots = q.shots.filter(s => s.t > 0); }
  },
  shoot(q, { G, T }, g) {
    const w = Ports.toWorld(q, G[0], G[2]), m = [w[0], G[1], w[1]], V = AMMO.ball.V, d0 = Math.hypot(T.x - m[0], T.z - m[2]), tf = d0 / V * 1.05, e = (6 + d0 * .05) * (1 + .8 * Weather.k), tx = T.x + T.fwd[0] * T.speed * tf + rnd(-e, e) - m[0], tz = T.z + T.fwd[1] * T.speed * tf + rnd(-e, e) - m[2], d = Math.hypot(tx, tz), h = 1.6 - m[1], v2 = V * V;
    const th = Math.atan((v2 - Math.sqrt(Math.max(0, v2 * v2 - GRAV * (GRAV * d * d + 2 * h * v2)))) / (GRAV * d)), dir = [tx / d * Math.cos(th), Math.sin(th), tz / d * Math.cos(th)]; g.balls.push({ p: m, v: V3.mul(dir, V), s: q.fort, life: 9, tr: 0, k: 'ball', spin: 0, pw: 1.3 });
    Render.emit(1, 7, m, V3.mul(dir, 13), { spread: 3, life: .16, size: .9, along: 1 }); Render.emit(0, 14, m, V3.mul(dir, 16), { spread: 2.8, life: 3.6, size: 1.3, along: 1 }); Sound.play('cannon', V3.len(V3.sub(m, g.cam.pos)), 1.3);
  },
  // Солдаты у пушек вместо гуляющих жителей
  guard(q) { return Array.from({ length: q.sack > 0 ? 0 : 10 }, (_, i) => { const G = FORT_GUNS[i % 6], u = G[0] + (i % 2 ? .9 : -.9), w = -5.4 - (i > 5 ? .9 : 0); return Ports.person([u, w], () => ({ u: u + rnd(-.3, .3), w: w + rnd(-.3, .3), job: pick([ACT.ram, ACT.ram, ACT.haul, ACT.spy]), t: rnd(3, 7), face: 0 }), { col: pick(LOOKS.navy.shirt) }); }); },
};

// ───────── Десант ─────────
Object.assign(Game, {
  raid: null, spoils: null, prize: null, course: null, towns: 0,
  // Чужой город рядом: ok — форт молчит и можно высаживаться
  landHere() { if (this.board || this.choice || this.harbor || this.mode !== 'play' || !this.player.alive) return null; const n = this.nearPort(q => q.foe); if (!n || n.d > 150 || n.q.sack > 0) return null; return { q: n.q, d: n.d, ok: n.q.hp <= 0 && n.d < 75 }; },
  party() { const F = this.fleet.filter(s => (s.isPlayer || Math.hypot(s.x - this.player.x, s.z - this.player.z) < 420) && !this.grap(s)); return F.map(s => ({ s, n: s.isPlayer ? Math.max(0, s.crew - 2) : s.crew >> 1 })).filter(x => x.n > 0); },
  startRaid() {
    const L = this.landHere(); if (!L || !L.ok) return false; const q = L.q, party = this.party(), A = party.reduce((a, x) => a + x.n, 0); if (A < 5) { this.msg(tr('Для десанта слишком мало людей'), 'bad'); return false; }
    this.setAim(false); this.harbor = q; this.place = null; this.cam.dock = null; this.keys = {}; this.balls = []; this.queue = []; this.berth(this.player, q); q.men = []; Sound.play('bell');
    const R = this.raid = { q, party, A, A0: A, B: q.gar, B0: q.gar, t: 0, tick: 6.5, men: [], done: 0, win: false }, nA = Math.min(A, 24), nB = Math.min(R.B, 22);
    const man = (side, u, w, o) => R.men.push(Ports.person([u, w], null, { side, shoot: false, gun: rnd(.5, 3), wait: 0, dead: 0, foe: null, seed: Math.random() * 100, ...o }));
    for (let i = 0; i < nA; i++) man(0, -1.8 + rnd(0, .7), rnd(23, 33), { wait: i * .13, shoot: i % 5 === 4, yaw: Math.PI, v0: rnd(3, 3.7), col: pick(LOOKS.player.shirt) });
    for (let i = 0; i < nB; i++) { const u = (i - (nB - 1) / 2) * 1.05; man(1, u, -6.1 - i % 3 * .9 - Math.abs(u) * .08, { shoot: i % 3 === 0, yaw: 0, v0: rnd(2.4, 2.9), col: pick(LOOKS.navy.shirt) }); }
    R.nA = nA; R.nB = nB; return true;
  },
  stepRaid(dt) {
    const R = this.raid; if (!R) return; R.t += dt; const q = R.q, live = s => R.men.filter(m => m.side === s && !m.dead), LA = live(0), LB = live(1), W = m => { const [x, z] = Ports.toWorld(q, m.u, m.w); return [x, Ports.ground(m.u, m.w), z]; };
    for (const m of R.men) {
      if (m.dead) { m.dead += dt; continue; } if (m.nx !== m.act) { m.st -= dt * 7; if (m.st <= 0) { m.st = 0; m.act = m.nx; } } else m.st = Math.min(1, m.st + dt * 7);
      m.wp = W(m); m.wyaw = q.yaw + m.yaw; if ((m.wait -= dt) > 0) { m.nx = ACT.cheer; m.ph += dt * 5; continue; }
      const foes = m.side ? LA : LB, go = (u, w, v = m.v0) => { const du = u - m.u, dw = w - m.w, d = Math.hypot(du, dw); if (d < .12) return d; const s = Math.min(d, v * dt); m.u += du / d * s; m.w += dw / d * s; m.ph += s * 3.5; m.nx = ACT.walk; m.yaw += angDiff(Math.atan2(du, dw), m.yaw) * Math.min(1, dt * 9); return d; };
      if (R.done || !foes.length) { const mine = m.side === (R.win ? 0 : 1); if (mine) { m.nx = ACT.cheer; m.ph += dt * 6; } else if (m.side) go(m.u, -30, 3.4); else go(-1.2, 28, 3.6); continue; }
      if (!m.foe || m.foe.dead || Math.random() < dt * .5) { let bd = 1e9; for (const f of foes) { const d = Math.hypot(f.u - m.u, f.w - m.w) + (f.foe && f.foe !== m ? 1.6 : 0) + (f.wait > 0 ? 20 : 0); if (d < bd) { bd = d; m.foe = f; } } }
      const f = m.foe, du = f.u - m.u, dw = f.w - m.w, d = Math.hypot(du, dw) || .01, face = Math.atan2(du, dw);
      if (m.shoot && d > 2.2 && (m.side || m.w < 9)) { m.gun -= dt; m.yaw += angDiff(face, m.yaw) * Math.min(1, dt * 6); if (m.gun < 1) { m.nx = ACT.shoot; if (m.act !== ACT.shoot) m.ph = 9; else m.ph += dt; if (m.gun < 0 && m.act === ACT.shoot && f.wp) { Crew.gunshot(m, [f.wp[0], f.wp[1] + 1.3, f.wp[2]]); m.hold = .7; } } else if ((m.hold = (m.hold || 0) - dt) > 0) { m.nx = ACT.shoot; m.ph += dt; } else { m.nx = ACT.ram; m.ph += dt * 5; } continue; }
      if (m.side && d > 6 && R.t < 9) { m.nx = ACT.fight; m.ph += dt * 1.6; m.yaw += angDiff(face, m.yaw) * Math.min(1, dt * 6); continue; } // строй ждёт удара
      if (d > 1.35) { if (m.w > -4.4 && !m.side) go(clamp(f.u, -1.7, 1.7), -5); else go(f.u - du / d * 1.05, f.w - dw / d * 1.05); if (d < 2.3) m.nx = ACT.fight; }
      else { m.nx = ACT.fight; m.ph += dt * (5.2 + m.seed % 2.4); m.yaw += angDiff(face, m.yaw) * Math.min(1, dt * 9); const cr = Math.sin(m.seed + R.t * .8) * .4; m.u += -dw / d * cr * dt; m.w += du / d * cr * dt; if (Math.random() < dt * .8) { const p = V3.add(m.wp, [0, 1.35, 0]); Render.emit(3, 4, p, [0, 1.5, 0], { spread: 3, life: .3, size: .025 }); Sound.play('steel', V3.len(V3.sub(p, this.cam.pos))); } }
    }
    for (const L of [LA.concat(LB)]) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], du = a.u - b.u, dw = a.w - b.w, l = Math.hypot(du, dw); if (l < .72) { const k = (.72 - l) * dt * 3 / (l || .01); a.u += du * k; a.w += dw * k; b.u -= du * k; b.w -= dw * k; } }
    for (const m of R.men) if (!m.dead) { if (m.w > -3.7) m.u = clamp(m.u, -2.2, 2.2); else if (!R.done) { m.u = clamp(m.u, -24, 20); m.w = Math.max(-10.1, m.w); } }
    if (R.done) { if ((R.done -= dt) <= 0) R.win ? this.raidWon() : this.raidLost(); return; }
    if ((R.tick -= dt) > 0) return; R.tick = .55;
    const ra = R.A * 1.2 * Ports.best(this, 'board'), rb = R.B * .95, k = ra / (ra + rb), n = Math.max(1, Math.round((R.A + R.B) / 22)); for (let i = 0; i < n; i++) { if (Math.random() < .22 + .62 * k) R.B--; if (Math.random() < .72 * (1 - k)) R.A--; } R.A = Math.max(0, R.A); R.B = Math.max(0, R.B);
    const fall = (L, want) => { while (L.length > want) { const hot = L.filter(m => m.act === ACT.fight), m = pick(hot.length ? hot : L); L.splice(L.indexOf(m), 1); m.dead = .01; m.back = Math.random() < .5 ? -1 : 1; if (m.wp) Crew.bleed([m.wp[0], m.wp[1] + 1.3, m.wp[2]], [rnd(-1, 1), .6, rnd(-1, 1)], .8); } }; fall(LA, Math.ceil(R.A / R.A0 * R.nA)); fall(LB, Math.ceil(R.B / R.B0 * R.nB));
    if (R.B <= 0) { R.win = true; R.done = 3; Sound.play('win'); } else if (R.A <= Math.max(2, R.A0 * .15)) { R.done = 2.4; Sound.play('lose'); }
  },
  // Убитые делятся между кораблями так же, как делился десант
  casualties(R) { let lost = 0; for (const { s, n } of R.party) { const l = Math.min(Math.round(n * (1 - R.A / R.A0)), Math.max(0, s.crew - 3)); s.crew -= l; lost += l; } return lost; },
  raidWon() {
    const R = this.raid, q = R.q, T = TOWN[q.lvl], lost = this.casualties(R), gold = Math.round(T.gold * rnd(.85, 1.15) / 10) * 10; this.raid = null; this.gold += gold; this.towns++;
    let pool = T.join, join = 0; for (const { s } of R.party) { const n = Math.min(pool, Math.ceil((s.maxCrew - s.crew) * .6)); s.crew += n; pool -= n; join += n; }
    const was = { ...this.hold }, load = {}; let n = T.cargo; const kinds = [...q.goods, ...q.goods, 'silver', 'cloth']; while (n > 0) { const k = pick(kinds), c = Math.min(n, 8); load[k] = (load[k] || 0) + c; n -= c; } const over = Ports.stow(this, load), got = {}; for (const k in this.hold) if (this.hold[k] > (was[k] || 0)) got[k] = this.hold[k] - (was[k] || 0);
    Object.assign(q, { sack: SACK, hp: 0, gar: 0, alert: 0, shots: null }); this.spoils = { q, gold, got, over, join, lost };
  },
  raidLost(run) {
    const R = this.raid; if (!R || run && R.done) return; const q = R.q, lost = this.casualties(R); this.raid = null; Object.assign(q, { hp: q.max * .3, gar: Math.max(4, R.B), grace: 14, alert: 20, shots: null }); this.harbor = null; const p = this.player; p.throttle = .8; this.cam.yaw = p.yaw; this.cam.pitch = .19;
    this.msg(tr`${run ? tr('Десант отступил') : tr('Десант разбит')}, потеряно людей: ${lost}. Уходите, пока форт перезаряжает пушки`, 'bad');
  },
  leaveTown() { const s = this.spoils; if (!s) return; this.spoils = null; this.leavePort(); s.q.men = null; },
  raidInstances(I) {
    const R = this.raid; if (!R) return; for (const m of R.men) { const [x, z] = Ports.toWorld(R.q, m.u, m.w), y = Ports.ground(m.u, m.w) + .02, a = R.q.yaw + m.yaw; if (!m.dead) { Crew.push(I, [x, y, z], m, a, 0, 0, m.act, m.st, m.ph); continue; } const k = Math.min(1, m.dead / .55); Crew.push(I, [x, y + .1 * k, z], m, a, m.back * Math.PI / 2 * k * k, 0, ACT.dead, m.dead * 2.2, 0); }
  },

  // ───────── Приказы эскадре ─────────
  // Кто с кем сцепился: абордаж игрока (board) или абордаж по приказу (prize)
  grap(s) { const h = o => o && (o.a === s || o.b === s); return h(this.board) ? this.board : h(this.prize) ? this.prize : null; },
  // Цель приказа: ближе всего к направлению взгляда, а если там пусто — ближайший враг
  orderTarget() {
    const c = this.cam, f = [Math.sin(c.yaw), Math.cos(c.yaw)], p = this.player; let best = null, bs = 1e9; const C = this.ships.filter(s => s.alive && s.faction !== 'player'); for (const q of Towns.foes) if (q.hp > 0) C.push(q.bat[2]);
    for (const s of C) { const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz); if (d > (s.isFort ? 900 : 1100)) continue; const al = dx * f[0] + dz * f[1], off = Math.abs(dx * f[1] - dz * f[0]), a = Math.atan2(off, al), sc = a < .3 ? a * 900 + d * .25 : 700 + d + a * 60; if (sc < bs) { bs = sc; best = s; } } return best;
  },
  order(k, who, T) {
    const O = ORDERS.find(o => o.k === k), F = this.fleet.filter(s => !s.isPlayer && (!who || s === who)); if (!O || !F.length || O.t && !T || O.ship && T.isFort) return false;
    for (const s of F) { const g = this.grap(s); if (g) continue; s.ai.go = 0; s.ai.target = null; s.ai.t = 0; if (k === 'free') { s.ord = null; continue; } s.ord = { k, T: O.t ? T : null, x: s.x, z: s.z, told: false }; if (k === 'chase') s.load('chain'); else if (O.t) s.load('ball'); }
    const nm = T ? (T.isFort ? T.name : tr`«${T.name}»`) : ''; this.msg(tr`${who ? tr`«${who.name}»` : tr('Эскадре')}: ${O.say}${O.t ? ` ${nm}` : ''}`, 'good'); Sound.play('bell'); return true;
  },
  orderText(s) { const o = s.ord; if (!o) return ''; const O = ORDERS.find(q => q.k === o.k); return tr`${O.doing}${o.T ? tr` ${o.T.isFort ? o.T.name : tr`«${o.T.name}»`}` : ''}`; },
  checkOrder(s) {
    const o = s.ord; if (!o || !o.T) return; const T = o.T, gone = T.isFort ? !T.alive : !T.alive || T.faction === 'player' || !this.ships.includes(T);
    if (gone) { s.ord = null; s.ai.target = null; this.msg(tr`«${s.name}»: приказ выполнен, возвращаюсь в строй`); return; }
    if (!o.told && (o.k === 'attack' && T.weak || o.k === 'chase' && T.rig < .4)) { o.told = true; this.msg(o.k === 'attack' ? tr`«${s.name}»: «${T.name}» ослаблен, можно брать` : tr`«${s.name}»: «${T.name}» теряет ход`, 'good'); }
  },
  quiet: (o, T) => !!o && (o.k === 'attack' || o.k === 'board' ? !!T.weak : o.k === 'chase' && T.rig < .4), // не стрелять, чтобы не потопить добычу
  ordKind: (o, T, d) => o.k === 'chase' ? 'chain' : o.k === 'board' && T.ai && T.ai.mood === 'flee' && T.rig > .45 && d > 60 ? 'chain' : o.k === 'board' && d < 118 ? 'grape' : 'ball',
  formation(s) {
    const P = this.player, i = this.ships.filter(q => q.faction === 'player' && !q.isPlayer).indexOf(s), side = i % 2 ? 1 : -1, back = 34 + (i >> 1) * 45, x = P.x - P.fwd[0] * back + P.port[0] * side * 42, z = P.z - P.fwd[1] * back + P.port[1] * side * 42, d = Math.hypot(x - s.x, z - s.z);
    this.steer(s, d > 22 ? Math.atan2(x - s.x, z - s.z) : P.yaw, d > 60 ? 1 : clamp(P.speed / s.cls.speed + (d - 15) * .012, 0, 1));
  },
  // ───────── Груз на воде: трюм у эскадры общий, поэтому подбирает любой наш корабль ─────────
  gather(l, s) {
    const me = s.isPlayer; if (l.men) { let n = 0; for (const q of [s, ...this.fleet]) { const k = Math.min(l.men, q.maxCrew - q.crew); if (k > 0) { q.crew += k; l.men -= k; n += k; } } l.men = 0; this.msg(!n ? tr('Подобрали уцелевших: на борту и так тесно') : me ? tr`Подобрали уцелевших, людей в команде больше на ${n}` : tr`«${s.name}» подобрал уцелевших, людей в команде больше на ${n}`, 'good'); Sound.play('bell'); }
    const n = Math.min(l.n, Ports.cap(this) - Ports.used(this.hold)); if (n > 0) { this.hold[l.kind] = (this.hold[l.kind] || 0) + n; l.n -= n; if (!l.n) l.t = 1e9; const nm = tr(GOODS[l.kind].name).toLowerCase(); this.msg(me ? tr`Груз поднят: ${nm} ${n}` : tr`«${s.name}» поднял груз: ${nm} ${n}`); if (me) Sound.play('load'); } else if (me && this.time > this.fullT) { this.fullT = this.time + 8; this.msg(tr('Трюм полон: продайте груз в порту'), 'bad'); }
  },
  // Свободный корабль эскадры сам идёт за грузом рядом с флагманом. true — курс задан
  forage(s, dt) {
    const a = s.ai, P = this.player, far = l => Math.hypot(l.x - P.x, l.z - P.z); if (this.raid || this.spoils || !P.alive) { a.loot = null; return false; }
    if (a.loot && (!this.loot.includes(a.loot) || a.loot.n <= 0 || far(a.loot) > LOOT_R + 90)) a.loot = null;
    if ((a.lootT = (a.lootT || 0) - dt) <= 0) { // раз в секунду заново выбираем ближайший ящик
      a.lootT = 1; const room = Ports.cap(this) > Ports.used(this.hold), men = this.fleet.some(q => q.crew < q.maxCrew), F = this.fleet; let b = null, bs = 1e9;
      for (const l of this.loot) {
        if (l.n <= 0 || !room && !(l.men && men) || (l.no && l.no.get(s) > this.time) || far(l) > LOOT_R || far(l) < P.cls.L * .5 + 25 && P.speed > 2 || F.some(q => q !== s && q.ai.loot === l)) continue; // занятый другим кораблём не трогаем
        const d = Math.hypot(l.x - s.x, l.z - s.z) * (l === a.loot ? .6 : 1); if (d > LOOT_R || d >= bs || Towns.foes.some(q => q.hp > 0 && Math.hypot(q.x - l.x, q.z - l.z) < 260) || World.bar(l.x, l.z) > -(s.cls.D + 2.2) || !Sea.clear([s.x, s.z], [l.x, l.z])) continue; bs = d; b = l;
      }
      if (b !== a.loot) { a.loot = b; a.lootS = 0; }
    }
    const l = a.loot; if (!l) return false; if ((a.lootS += dt) > 55) { (l.no = l.no || new Map()).set(s, this.time + 40); a.loot = null; return false; } // не выходит подойти — пусть попробует другой
    const to = Math.atan2(l.x - s.x, l.z - s.z), d = Math.hypot(l.x - s.x, l.z - s.z), off = Math.abs(angDiff(to, s.yaw)); this.steer(s, to, d < 90 && off > .5 ? .3 : d < 60 ? .55 : 1); return true;
  },
  // Манёвр по приказу. true — курс задан, обычный бой не нужен
  maneuver(s, o, T, d, to) {
    if (o.k === 'follow') { this.formation(s); return true; }
    if (o.k === 'hold') { const h = Math.hypot(o.x - s.x, o.z - s.z); if (h > 45) this.steer(s, Math.atan2(o.x - s.x, o.z - s.z), h > 120 ? .8 : .4); else if (T && d < 260) { const a = Math.abs(angDiff(to - Math.PI / 2, s.yaw)) < Math.PI / 2 ? 1 : -1; this.steer(s, to - a * Math.PI / 2, .14); } else { s.throttle = 0; s.rudder = 0; } return true; }
    if (T.isFort) return false; const tf = Math.min(12, d / Math.max(6, s.speed)) * .6, lead = Math.atan2(T.x + T.fwd[0] * T.speed * tf - s.x, T.z + T.fwd[1] * T.speed * tf - s.z);
    if (o.k === 'chase' && (d > 140 || T.rig < .4)) { this.steer(s, d < 70 ? T.yaw : lead, d < 70 ? clamp(T.speed / s.cls.speed, .1, 1) : 1); return true; }
    if (!T.weak && o.k !== 'chase' && T.ai.mood === 'flee' && d > 125) { this.steer(s, lead, 1); return true; } // убегающего сперва догоняем
    if (o.k === 'board' && T.weak) {
      const g = this.gap(s, T); if (g < 24 && !this.grap(T) && !this.prize && s.crew > 5) { this.startPrize(s, T, g); return true; } if (d > 260) { this.steer(s, lead, 1); return true; }
      s.rudder = clamp(angDiff(lead, s.yaw) * 1.9, -1, 1); s.throttle += ((g < 45 ? clamp(T.speed / s.cls.speed + .2, .3, 1) : 1) - s.throttle) * .1; const ahead = World.bar(s.x + s.fwd[0] * s.cls.L * 1.4, s.z + s.fwd[1] * s.cls.L * 1.4) > -(s.cls.D + 2); if (ahead) this.steer(s, lead, .5); return true;
    }
    return false;
  },
  startPrize(a, b, gap) { this.setMask(false, tr('Обман раскрыт: мы поднимаем чёрный флаг')); this.prize = this.grapple(a, b, gap); a.throttle = b.throttle = 0; a.rudder = b.rudder = 0; this.msg(tr`«${a.name}» берёт на абордаж «${b.name}»`, 'good'); },
  prizeWon(o) {
    const { a, b } = o, boss = b === this.boss, g = Math.round(b.cls.gold * rnd(.2, .3) * (boss ? 4 : 1)) + this.prizeGold(b), cargo = Ports.cargo(b, boss), room = this.fleet.length < 5 && a.crew >= 8; this.prize = null; this.gold += g; this.captured++; b.faction = 'player'; this.dress(b); this.plain(b); b.struck = b.hunter = b.convoy = false; b.ai.guard = null; b.ai.target = null; b.maxCrew = b.cls.crew; b.isBoss = false; a.men = b.men = null; a.ord = null; Sound.play('win');
    const e = this.sideTo(a, b.x, b.z).side, v = a.port; b.px += v[0] * e * 9; b.pz += v[1] * e * 9; const over = Ports.stow(this, cargo);
    if (room) { const n = clamp(Math.round(a.crew * .4), 3, b.maxCrew); b.crew = n; a.crew -= n; b.hull = Math.max(b.hull, b.maxHull * .35); b.kind = 'ball'; b.throttle = .5; this.msg(tr`«${a.name}» захватил «${b.name}»: он идёт за вами, в казне ${g} золотых`, 'good'); }
    else { const c = Math.round(b.cls.gold * .4); this.gold += c; b.hull = 0; b.crew = 0; b.sinkT = .01; this.msg(tr`«${a.name}» захватил и затопил «${b.name}»: +${g + c} золотых`, 'good'); }
    if (over) this.msg(tr`Трюм полон: груз на ${over} мест брошен`, 'bad'); this.afterPrize(boss);
  },
  prizeLost(o) { const { a, b } = o, p = a.port, e = -o.side; this.prize = null; Crew.recall(a); a.crew = Math.max(3, a.crew); a.px += p[0] * e * 14; a.pz += p[1] * e * 14; b.px -= p[0] * e * 14; b.pz -= p[1] * e * 14; b.hull = Math.min(b.maxHull, b.hull + b.maxHull * .15); b.ai.provoked = 25; a.ord = null; this.msg(tr`«${a.name}»: абордаж отбит, отходим`, 'bad'); },

  // ───────── Купцы на маршрутах ─────────
  // Возвращает false, если путей нет и купец просто бродит
  trade(s, dt) {
    if (!Towns.lanes.length) return false;
    if (!s.lane) { let bd = 1e9; for (const L of Towns.lanes) L.pts.forEach((p, i) => { const d = Math.hypot(p[0] - s.x, p[1] - s.z); if (d < bd) { bd = d; s.lane = { L, i, d: Math.random() < .5 ? 1 : -1 }; } }); s.kinds = s.kinds || s.lane.L.goods; }
    if (s.wait > 0) { s.wait -= dt; s.throttle = 0; s.rudder = 0; return true; } const l = s.lane, P = l.L.pts;
    if (Math.hypot(P[l.i][0] - s.x, P[l.i][1] - s.z) < 55) {
      l.i += l.d; if (l.i < 0 || l.i >= P.length) {
        const q = l.i < 0 ? l.L.a : l.L.b; if (!q) { if (this.unseen(s.x, s.z)) { s.dead = true; return true; } l.i = P.length - 1; l.d = -1; }
        else { const N = pick(Towns.lanes.filter(x => x.a === q || x.b === q)), up = N.a === q; s.lane = { L: N, i: up ? 0 : N.pts.length - 1, d: up ? 1 : -1 }; s.kinds = N.goods; s.convoy = false; s.wait = rnd(10, 20); return true; }
      }
    }
    // Если волной боя снесло далеко, возвращаемся в ближайшую точку пути
    const p = P[l.i], d = Math.hypot(p[0] - s.x, p[1] - s.z); if (d > 260) { s.lane = null; return true; } this.steer(s, Math.atan2(p[0] - s.x, p[1] - s.z), .62); return true;
  },
  lanePoint() { const L = pick(Towns.lanes); return L ? { L, i: Math.random() * L.pts.length | 0 } : null; },

  // ───────── Курс, проложенный по карте ─────────
  setCourse(q) { const p = this.player, pts = Sea.path(p.x, p.z, ...Towns.dockAt(q, q.foe ? 150 : 75)); this.course = pts ? { q, pts } : null; if (pts) this.msg(tr`Курс проложен: ${q.name}, ${Math.round(Sea.length(pts))} м`, 'good'); },
  stepCourse() { const c = this.course, p = this.player; if (!c) return; c.pts[0] = [p.x, p.z]; while (c.pts.length > 2 && (Math.hypot(c.pts[1][0] - p.x, c.pts[1][1] - p.z) < 60 || (this.time * 4 | 0) !== c.k && Sea.clear(c.pts[0], c.pts[2]))) c.pts.splice(1, 1); c.k = this.time * 4 | 0; if (Math.hypot(c.q.x - p.x, c.q.z - p.z) < 170) { this.msg(tr`Прибыли: ${c.q.name}`, 'good'); this.course = null; } },
});
const LOOT_R = 380; // как далеко от флагмана корабли эскадры ходят за грузом
// t — нужна цель, ship — только корабль (не форт)
const ORDERS = [
  { k: 'attack', name: 'Атаковать', hint: 'ослабить, не топить', t: true, say: 'атаковать', doing: 'атакует' },
  { k: 'chase', name: 'Догнать', hint: 'бить по парусам', t: true, ship: true, say: 'догнать', doing: 'догоняет' },
  { k: 'sink', name: 'Уничтожить', hint: 'стрелять до конца', t: true, say: 'уничтожить', doing: 'топит' },
  { k: 'board', name: 'На абордаж', hint: 'ослабить и захватить', t: true, ship: true, say: 'взять на абордаж', doing: 'берёт' },
  { k: 'follow', name: 'За мной', hint: 'держать строй', say: 'следовать за флагманом', doing: 'идёт за вами' },
  { k: 'hold', name: 'Стоять здесь', hint: 'держать позицию', say: 'держать позицию', doing: 'держит позицию' },
  { k: 'free', name: 'Действовать самим', hint: 'как обычно', say: 'действовать самостоятельно', doing: '' },
];
