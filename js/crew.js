'use strict';
// ───────────────────────── Матросы: скелетная модель, поведение, гибель; обломки ─────────────────────────
// Кости: 0 торс · 1 голова · 2/3 левая рука · 4/5 правая рука · 6/7 левая нога · 8/9 правая нога · 10 таз.
// Вершина хранит кость и вес родителя, поза вычисляется в вершинном шейдере (HUMAN в shaders.js).
const ACT = { idle: 0, walk: 1, haul: 2, ram: 3, swab: 4, helm: 5, fight: 6, flail: 7, dead: 8, spy: 9, climb: 10, shoot: 11, cheer: 12 };

function buildMan() {
  const m = new MeshBuilder(), HAIR = [.055, .035, .022], LEATHER = [.07, .042, .026], STEEL = [.5, .52, .55];
  // rings: [x, y, z, rx, rz, кость, вес родителя]; id — деталь, видимая не у всех; k — вариант окраски
  const tube = (rings, seg, col, mat, id = 0, k = 0, mod) => {
    const pos = rings.map(([x, y, z, rx, rz]) => Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * TAU, p = [x + Math.cos(a) * rx, y, z + Math.sin(a) * rz]; return mod ? mod(p, a) : p; })), base = m.n;
    rings.forEach((r, j) => { for (let i = 0; i <= seg; i++) {
      const du = V3.sub(pos[j][(i + 1) % seg], pos[j][(i - 1 + seg) % seg]), dv = V3.sub(pos[Math.min(j + 1, rings.length - 1)][i], pos[Math.max(j - 1, 0)][i]);
      m.vert(pos[j][i], V3.norm(V3.cross(dv, du)), col, [id, k], [r[5], r[6] || 0], mat);
    } });
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, b = a + seg + 1; m.i.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  const tag = (n0, bone, id, k = 0) => { for (let i = n0; i < m.n; i++) { m.v[i * 14 + 9] = id; m.v[i * 14 + 10] = k; m.v[i * 14 + 11] = bone; m.v[i * 14 + 12] = 0; } };
  const ball = (c, r, nu, nv, col, mat, bone, id = 0) => { const n = m.n; m.ball(c, r, nu, nv, col, mat); tag(n, bone, id); };
  const rod = (a, b, r0, r1, seg, col, mat, bone, id = 0) => { const n = m.n; m.cyl(a, b, r0, r1, seg, col, mat); tag(n, bone, id); };

  // Торс: свободная рубаха, поверх — жилет (k = 1), кушак
  tube([[0, .84, 0, .02, .02, 10], [0, .85, 0, .15, .118, 10], [0, .93, 0, .15, .115, 10], [0, 1.0, 0, .138, .104, 0, .5], [0, 1.09, 0, .136, .1, 0, .15], [0, 1.2, .004, .154, .112, 0], [0, 1.32, .006, .172, .118, 0], [0, 1.4, 0, .168, .104, 0], [0, 1.45, -.004, .118, .082, 0], [0, 1.485, -.004, .066, .064, 0], [0, 1.5, -.004, .054, .056, 0]], 16, [1, 1, 1], 7, 0, 1);
  tube([[0, .955, 0, .15, .113, 0, .6], [0, .97, 0, .158, .122, 0, .55], [0, 1.03, 0, .152, .117, 0, .4], [0, 1.045, 0, .14, .105, 0, .35]], 16, [.26, .05, .035], 10);
  ball([0, 1.0, .118], [.03, .024, .012], 6, 4, [.55, .4, .14], 3, 0);
  tube([[0, 1.45, 0, .054, .054, 0], [0, 1.5, .002, .05, .052, 1, .5], [0, 1.555, .004, .049, .052, 1]], 10, [1, 1, 1], 9);
  // Голова: подбородок, скулы, нос, глаза, уши
  const nose = p => { if (Math.abs(p[0]) < .02 && p[2] > .05 && p[1] > 1.57 && p[1] < 1.635) p[2] += .026 * (1 - (p[1] - 1.575) / .09); if (p[2] > .06 && Math.abs(p[1] - 1.64) < .012 && Math.abs(p[0]) > .015) p[2] -= .008; return p; };
  tube([[0, 1.502, .03, .02, .022, 1], [0, 1.512, .03, .04, .046, 1], [0, 1.54, .02, .054, .066, 1], [0, 1.575, .008, .066, .082, 1], [0, 1.6, .004, .07, .088, 1], [0, 1.625, .001, .073, .092, 1], [0, 1.64, 0, .074, .093, 1], [0, 1.665, -.002, .075, .096, 1], [0, 1.7, -.006, .071, .09, 1], [0, 1.735, -.01, .052, .066, 1], [0, 1.757, -.01, .006, .006, 1]], 18, [1, 1, 1], 9, 0, 0, nose);
  for (const s of [1, -1]) { ball([s * .029, 1.638, .083], [.0125, .0065, .008], 6, 4, [.75, .72, .66], 3, 1); ball([s * .029, 1.638, .0885], [.0055, .0055, .005], 5, 4, [.02, .015, .01], 3, 1); ball([s * .03, 1.654, .086], [.018, .0045, .008], 5, 3, HAIR, 3, 1); ball([s * .075, 1.615, -.004], [.01, .024, .016], 5, 4, [.95, .9, .88], 9, 1); }
  ball([0, 1.553, .083], [.022, .0055, .008], 6, 3, [.62, .4, .36], 9, 1);
  // Головные уборы: 1 треуголка · 2 бандана · 3 волосы · 4 борода
  const back = p => { if (p[2] > .02 && p[1] < 1.69) p[2] -= .04; return p; };
  tube([[0, 1.6, -.022, .076, .085, 1], [0, 1.65, -.012, .082, .102, 1], [0, 1.7, -.012, .08, .101, 1], [0, 1.745, -.014, .06, .076, 1], [0, 1.772, -.014, .005, .005, 1]], 14, HAIR, 10, 3, 0, back);
  tube([[0, 1.62, -.03, .074, .075, 1], [0, 1.67, -.016, .078, .09, 1], [0, 1.7, -.016, .07, .08, 1]], 12, HAIR, 10, 1, 0, back);
  tube([[0, 1.62, -.09, .02, .018, 1], [0, 1.57, -.112, .026, .022, 1], [0, 1.47, -.125, .02, .016, 1], [0, 1.42, -.125, .003, .003, 1]], 7, HAIR, 10, 3);
  tube([[0, 1.662, -.004, .079, .1, 1], [0, 1.675, -.004, .083, .104, 1], [0, 1.71, -.008, .078, .098, 1], [0, 1.75, -.012, .056, .07, 1], [0, 1.774, -.012, .005, .005, 1]], 14, [.34, .035, .03], 10, 2);
  tube([[.012, 1.68, -.1, .02, .014, 1], [.02, 1.62, -.13, .03, .008, 1], [.03, 1.53, -.14, .014, .005, 1]], 6, [.34, .035, .03], 10, 2);
  tube([[0, 1.68, -.004, .085, .106, 1], [0, 1.74, -.006, .083, .102, 1], [0, 1.785, -.008, .066, .082, 1], [0, 1.8, -.008, .005, .005, 1]], 14, [.035, .028, .024], 10, 1);
  { const n = m.n; m.grid((u, v) => { const a = u * TAU, tri = Math.pow(.5 + .5 * Math.cos(3 * (a - Math.PI / 2)), .8), r = lerp(.085, .15 + .075 * tri, v); return [Math.cos(a) * r, 1.688 + v * v * (.088 - .07 * tri), Math.sin(a) * r * 1.1 - .004]; }, 24, 3, [.04, .032, .028], 10); tag(n, 1, 1); }
  tube([[0, 1.462, .055, .008, .008, 1], [0, 1.485, .045, .034, .034, 1], [0, 1.52, .03, .054, .058, 1], [0, 1.555, .016, .066, .078, 1], [0, 1.59, .004, .072, .076, 1]], 14, HAIR, 10, 4, 0, p => { if (p[2] > .07 && p[1] > 1.54) p[2] -= .02; return p; });

  for (const s of [1, -1]) {
    const A = s > 0 ? 2 : 4, B = A + 1, T = s > 0 ? 6 : 8, S = T + 1;
    // Рука: широкий рукав, закатанный у предплечья, кисть
    tube([[s * .13, 1.455, 0, .02, .05, A, .8], [s * .165, 1.45, 0, .05, .062, A, .55], [s * .195, 1.41, 0, .062, .066, A, .2], [s * .205, 1.33, 0, .061, .064, A], [s * .222, 1.22, 0, .058, .06, A], [s * .235, 1.14, 0, .055, .056, B, .5], [s * .241, 1.07, 0, .059, .06, B], [s * .244, 1.03, 0, .05, .052, B], [s * .244, 1.02, 0, .034, .036, B]], 10, [1, 1, 1], 7);
    tube([[s * .243, 1.05, 0, .038, .04, B], [s * .248, .96, .004, .034, .035, B], [s * .25, .88, .008, .024, .028, B], [s * .251, .855, .01, .026, .036, B], [s * .25, .81, .014, .026, .04, B], [s * .247, .775, .02, .02, .032, B], [s * .245, .755, .024, .004, .006, B]], 9, [1, 1, 1], 9);
    ball([s * .232, .822, .05], [.011, .03, .013], 5, 4, [1, 1, 1], 9, B);
    // Нога: штаны до середины голени, сапог
    tube([[s * .075, .95, 0, .05, .08, T, .8], [s * .09, .9, 0, .088, .102, T, .45], [s * .098, .82, 0, .09, .098, T, .1], [s * .1, .68, 0, .076, .082, T], [s * .1, .56, 0, .066, .07, T], [s * .1, .5, .004, .063, .067, S, .5], [s * .1, .43, -.004, .064, .069, S], [s * .1, .36, -.008, .066, .07, S], [s * .1, .345, -.008, .05, .052, S]], 11, [1, 1, 1], 10, 0, 2);
    tube([[s * .1, .4, -.006, .058, .062, S], [s * .1, .385, -.006, .068, .072, S], [s * .1, .3, -.01, .06, .066, S], [s * .1, .16, -.008, .046, .052, S], [s * .1, .09, 0, .046, .06, S], [s * .1, .03, 0, .044, .062, S], [s * .1, 0, 0, .042, .06, S]], 10, LEATHER, 10);
    ball([s * .104, .035, .075], [.044, .04, .1], 9, 6, LEATHER, 10, S);
  }
  // 5 сабля · 6 древко (банник / швабра) · 7 подзорная труба · 8 веник швабры
  const H = [-.25, .82, .02];
  rod([H[0], H[1], -.06], [H[0], H[1], .08], .014, .014, 5, [.12, .07, .04], 3, 5, 5); rod([H[0], H[1] - .05, .08], [H[0], H[1] + .06, .085], .012, .012, 5, [.5, .36, .12], 3, 5, 5);
  rod([H[0], H[1], .08], [H[0], H[1] + .03, .5], .017, .015, 4, STEEL, 3, 5, 5); rod([H[0], H[1] + .03, .5], [H[0], H[1] + .1, .84], .015, .003, 4, STEEL, 3, 5, 5);
  rod([H[0] + .03, H[1] + .55, .03], [H[0] + .06, H[1] - .84, .03], .016, .016, 6, [.34, .23, .13], 3, 5, 6);
  ball([H[0] + .06, H[1] - .86, .03], [.085, .1, .085], 8, 6, [.4, .37, .3], 10, 5, 8);
  rod([H[0] + .06, H[1], .16], [H[0] + .06, H[1], -.04], .018, .022, 8, [.45, .32, .1], 3, 5, 7); rod([H[0] + .06, H[1], -.04], [H[0] + .06, H[1], -.26], .025, .028, 8, [.1, .05, .03], 3, 5, 7);
  // 9 пистолет: ствол вдоль руки
  rod([H[0], H[1] + .02, .035], [H[0], H[1] - .3, .05], .02, .015, 7, [.16, .15, .14], 3, 5, 9); rod([H[0], H[1] + .06, .075], [H[0], H[1] - .16, .035], .026, .02, 6, [.2, .1, .05], 3, 5, 9); rod([H[0], H[1] + .05, .07], [H[0], H[1] + .02, .16], .024, .028, 6, [.2, .1, .05], 3, 5, 9);
  return m;
}
// Звено цепи и гарпун (остриё в нуле, древко назад по −Z)
function buildLink() { const m = new MeshBuilder(), P = i => { const a = i / 12 * TAU; return [Math.cos(a) * .1, 0, Math.sin(a) * .1 + Math.sign(Math.sin(a)) * .1]; }; for (let i = 0; i < 12; i++) m.cyl(P(i), P(i + 1), .036, .036, 5, [.1, .095, .09]); return m; }
function buildHarpoon() {
  const m = new MeshBuilder(), S = [.2, .19, .18]; m.cyl([0, 0, -2], [0, 0, -.3], .05, .045, 7, [.3, .2, .12]); m.cyl([0, 0, -.5], [0, 0, -.2], .06, .05, 7, S); m.cyl([0, 0, -.25], [0, 0, .25], .075, .005, 6, S);
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; m.cyl([Math.cos(a) * .03, Math.sin(a) * .03, .05], [Math.cos(a) * .2, Math.sin(a) * .2, -.3], .03, .008, 5, S); } m.cyl([0, 0, -2.06], [0, 0, -1.94], .085, .085, 8, S); return m;
}
// Обломок доски с расщеплёнными концами, единичная длина вдоль Z
function buildPlank() {
  const m = new MeshBuilder(), C = [1.15, 1.05, .9];
  m.box([0, 0, 0], [.2, .05, .62], C, 0);
  for (const [x, z0, z1, w] of [[-.07, .3, .5, .05], [0, .3, .42, .06], [.065, .3, .56, .04], [-.06, -.3, -.55, .05], [.03, -.3, -.46, .08]]) {
    const a = [x - w / 2, 0, z0], b = [x + w / 2, 0, z0], t = [x + .01, 0, z1];
    for (const h of [.024, -.024]) m.i.push(m.vert([a[0], h, a[2]], [0, Math.sign(h), 0], [1.7, 1.35, .95]), m.vert([b[0], h, b[2]], [0, Math.sign(h), 0], [1.7, 1.35, .95]), m.vert(t, [0, Math.sign(h), 0], [1.9, 1.5, 1.05]));
  }
  return m;
}

const Crew = {
  bodies: [], debris: [],
  reset() { this.bodies = []; this.debris = []; },
  cap: c => c.L > 35 ? 22 : c.L > 25 ? 15 : 10,

  // ───────── Живые ─────────
  make(s, i, hatch) {
    const c = s.cls, r = Math.random, aft = i === 0 || i % 6 === 4, fore = c.fore && i % 7 === 5, zone = aft ? 'a' : fore ? 'f' : 'm', hat = r() < .22 ? 0 : r() < .55 ? 1 : 2;
    const m = { born: Game.time, zone, helm: i === 0, seed: r() * 100, ph: r() * 9, act: 0, st: 1, next: 0, t: r() * 3, spd: 0, yaw: r() * TAU, scale: 1.05 * (.94 + r() * .12), col: pick(s.look.shirt), v: hat | (r() < .5 ? 4 : 0) | (r() * 4 | 0) << 3 | (r() * 3 | 0) << 5 | (r() < .3 ? 128 : 0) | (r() < .4 ? 256 : 0), wp: null, face: null, jump: i % 3 !== 2, on: null, hop: null, foe: null };
    [m.x, m.z] = hatch ? [0, c.L * -.02] : this.spot(s, m); m.tx = m.x; m.tz = m.z; m.job = 'idle'; if (m.helm) { m.x = 0; m.z = c.helmZ; } return m;
  },
  range(c, zone) { const L = c.L; return zone === 'a' ? [-.47 * L, (c.q0 - .54) * L] : zone === 'f' ? [.325 * L, .425 * L] : [(c.q0 - .45) * L, .25 * L]; },
  lim(s, z) { return Math.max(.2, s.cls.deckHalf(z) - .42); },
  spot(s, m) { const [a, b] = this.range(s.cls, m.zone), z = lerp(a, b, Math.random()), h = this.lim(s, z); return [rnd(-h, h), z]; },
  setAct(m, a) { if (m.act !== a) m.next = a; else m.next = a; },
  plan(s, m, combat) {
    const c = s.cls, r = Math.random(), side = Math.random() < .5 ? 1 : -1; m.face = null;
    if (m.zone === 'm' && combat && r < .8) { const g = pick(c.gunPos[side]); m.tz = clamp(g[2] + rnd(-.7, .7), ...this.range(c, 'm')); m.tx = side * Math.max(.3, c.deckHalf(m.tz) - rnd(1.1, 1.5)); m.face = side * Math.PI / 2; m.job = 'ram'; m.dur = rnd(3, 7); }
    else if (m.zone === 'm' && r < .32) { const mz = (pick(c.masts)[0] - .5) * c.L - rnd(.4, 1.8); m.tz = clamp(mz, ...this.range(c, 'm')); m.tx = side * this.lim(s, m.tz); m.face = side * 1.2; m.job = 'haul'; m.dur = rnd(5, 11); }
    else if (m.zone === 'm' && r < .55) { [m.tx, m.tz] = this.spot(s, m); m.job = 'swab'; m.dur = rnd(5, 10); }
    else if (r < .72) { [m.tx, m.tz] = this.spot(s, m); m.tx = side * this.lim(s, m.tz); m.face = side * (Math.PI / 2 - rnd(0, .8)); m.job = 'spy'; m.dur = rnd(4, 8); }
    else { [m.tx, m.tz] = this.spot(s, m); m.job = 'idle'; m.dur = rnd(2, 5); }
    m.arrived = false; m.stuck = 0;
  },
  update(dt, g) {
    const cam = g.cam.pos;
    for (const s of g.ships) {
      const near = Math.hypot(s.x - cam[0], s.z - cam[2]) < 340, fight = g.grap(s), want = Math.min(s.crew, Math.round(this.cap(s.cls) * (fight ? 1.8 : 1))); if (!near) { s.men = null; continue; }
      if (!s.men) { s.men = []; if (!s.sinkT) for (let i = 0; i < want; i++) s.men.push(this.make(s, i)); }
      if (s.sinkT > 0) { for (const m of [...s.men]) if (Math.random() < dt * .55 || s.sinkT > 5) this.leap(s, m); continue; }
      while (s.men.length > want) s.men.pop();
      s.menT = (s.menT || 0) - dt; if (s.men.length < want && s.menT <= 0) { s.menT = fight ? .22 : .8; const hasHelm = s.men.some(m => m.helm); s.men.push(this.make(s, hasHelm ? 1 + (Math.random() * 40 | 0) : 0, hasHelm)); }
      const combat = s.reload[1] > 0 || s.reload[-1] > 0 || !!s.ai.target || s.ai.provoked > 0, o = fight;
      for (const m of [...s.men]) o ? this.brawl(s, m, dt, o) : this.live(s, m, dt, combat);
    }
    this.stepBodies(dt, g); this.stepDebris(dt, g);
  },
  // ───────── Абордаж ─────────
  // Роли: board — лезет на чужую палубу, melee — рубится на своей, shoot — стреляет из-за борта и с надстроек.
  // m.on — палуба, на которой матрос стоит сейчас; m.hop — переход через борт
  walk(on, m, tx, tz, v, dt) {
    const c = on.cls, dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz); if (d < .1) return d; let vx = dx / d, vz = dz / d;
    for (const o of c.obst) { const ox = m.x - o.x, oz = m.z - o.z, l = Math.hypot(ox, oz) || .01, R = o.r + .3; if (l < R + .5) { const k = clamp((R + .5 - l) / .5, 0, 1.6), sg = ox * vz - oz * vx > 0 ? 1 : -1; vx += ox / l * k * .7 + oz / l * sg * -k * .6; vz += oz / l * k * .7 - ox / l * sg * -k * .6; } }
    const l = Math.hypot(vx, vz) || 1, st = Math.min(d, v * dt), R = this.range(c, m.zone); m.z = clamp(m.z + vz / l * st, R[0], R[1]); const h = this.lim(on, m.z) + .1; m.x = clamp(m.x + vx / l * st, -h, h); m.ph += st * 3.4; m.yaw += angDiff(Math.atan2(vx, vz), m.yaw) * Math.min(1, dt * 10); m.next = ACT.walk; return d;
  },
  pose(m, dt) { if (m.next !== m.act) { m.st -= dt * 7; if (m.st <= 0) { m.st = 0; m.act = m.next; } } else m.st = Math.min(1, m.st + dt * 7); },
  top(s, x, z) { const c = s.cls, t = z / c.L + .5; return s.world([x, c.trim.sheer(t) + .12, z]); },
  // Точки сходней: две, на ровной части обеих палуб
  gate(o, i) { const { a, b } = o, sb = (o.flip ? 1 : -1) * o.side, za = (i ? .14 : -.1) * Math.min(a.cls.L, b.cls.L), zb = za * (o.flip ? -1 : 1), ha = a.cls.trim.half(za / a.cls.L + .5), hb = b.cls.trim.half(zb / b.cls.L + .5); return { za, zb, xa: o.side * ha, xb: sb * hb, A: this.top(a, o.side * ha, za), B: this.top(b, sb * hb, zb) }; },
  gunshot(m, at) {
    const f = [Math.sin(m.wyaw || 0), Math.cos(m.wyaw || 0)]; if (!m.wp) return; const p = [m.wp[0] + f[0] * .95, m.wp[1] + 1.5, m.wp[2] + f[1] * .95], d = at ? V3.norm(V3.sub(at, p)) : [f[0], 0, f[1]];
    m.ph = 0; m.gun = rnd(3.4, 5.5); Render.emit(1, 3, p, V3.mul(d, 5), { spread: .8, life: .1, size: .16 }); Render.emit(0, 5, p, V3.mul(d, 3.2), { spread: .7, life: 1.8, size: .3, along: 1 }); Render.emit(3, 3, p, V3.mul(d, 12), { spread: 2, life: .25, size: .025 }); Sound.play('pistol', V3.len(V3.sub(p, Game.cam.pos)));
  },
  brawl(s, m, dt, o) {
    const { a, b } = o, mine = s === a, on = m.on || s, tc = o.cross == null ? -1 : o.t - o.cross, rail = mine ? o.side : (o.flip ? 1 : -1) * o.side; this.pose(m, dt); if (m.helm) { m.next = ACT.helm; m.ph += dt * .6; return; }
    if (!m.role) m.role = m.zone !== 'm' ? 'shoot' : mine ? (m.jump ? 'board' : 'shoot') : Math.random() < .2 ? 'shoot' : 'melee';
    // Через борт: влезть на планширь, перебежать сходни (или прыгнуть), спрыгнуть на палубу
    if (m.hop) {
      const h = m.hop, G = this.gate(o, h.i), off = h.off, P = [a.world([G.xa * .82, a.cls.deckAt(G.za) + .02, G.za + off]), [G.A[0] + a.fwd[0] * off, G.A[1], G.A[2] + a.fwd[1] * off], [G.B[0] + a.fwd[0] * off, G.B[1], G.B[2] + a.fwd[1] * off], b.world([G.xb * .72, b.cls.deckAt(G.zb) + .02, G.zb + off * (o.flip ? -1 : 1)])], T = [.6, Math.max(.45, V3.len(V3.sub(P[2], P[1])) / 2.6), .38];
      h.t += dt; let i = 0, t = h.t; while (i < 3 && t > T[i]) t -= T[i++]; if (i > 2) { m.on = b; m.hop = null; m.x = G.xb * .72; m.z = G.zb + off * (o.flip ? -1 : 1); m.yaw = angDiff(h.yaw, b.yaw); return; }
      const k = t / T[i]; m.wp = V3.lerp(P[i], P[i + 1], k); if (h.jump && i === 1) m.wp[1] += Math.sin(k * Math.PI) * 1.5; if (i === 2) m.wp[1] += Math.sin(k * Math.PI) * .35; h.yaw = Math.atan2(P[2][0] - P[1][0], P[2][2] - P[1][2]); m.ph += dt * (i === 1 ? 9 : 7); m.next = i === 0 ? ACT.climb : i === 1 && !h.jump ? ACT.walk : ACT.flail; return;
    }
    for (const q of [...a.men, ...(b.men || [])]) if (q !== m && !q.hop && ((q.on || (a.men.includes(q) ? a : b)) === on)) { const ox = m.x - q.x, oz = m.z - q.z, l = Math.hypot(ox, oz); if (l < .7) { const k = (.7 - l) * dt * 3 / (l || .01), R = this.range(on.cls, m.zone), h = this.lim(on, m.z) + .1; m.x = clamp(m.x + (l ? ox : m.seed % 1 - .5) * k, -h, h); m.z = clamp(m.z + (l ? oz : .3) * k, R[0], R[1]); } }
    // Стрелки: прицелился, выстрелил, перезаряжает
    if (m.role === 'shoot') {
      const near = !mine && m.zone === 'm' && a.men.some(q => q.on === b && !q.hop && Math.hypot(q.x - m.x, q.z - m.z) < 2.2); if (near) { m.role = 'melee'; return; }
      if (m.px === undefined) { m.px = rail * this.lim(on, m.z); m.pz = m.z; m.gun = rnd(.2, 3); } if (Math.abs(m.x - m.px) > .25 && (m.t -= dt) > -4) { this.walk(on, m, m.px, m.pz, 2.6, dt); return; }
      m.gun -= dt; m.yaw += angDiff(rail * Math.PI / 2 + Math.sin(m.seed) * .3, m.yaw) * Math.min(1, dt * 6); if (o.pull == null) { m.next = ACT.idle; m.ph += dt; return; }
      if (m.gun < 1 || m.gun > 90) { m.next = ACT.shoot; if (m.act !== ACT.shoot) m.ph = 9; else m.ph += dt; if (m.gun < 0 && m.act === ACT.shoot) { this.gunshot(m); m.hold = .7; } } else if ((m.hold = (m.hold || 0) - dt) > 0) { m.next = ACT.shoot; m.ph += dt; } else { m.next = ACT.ram; m.ph += dt * 5; } return;
    }
    if (m.role === 'board' && !m.on) {
      if (m.gate === undefined) { m.gate = m.seed * 10 % 2 | 0; m.off = rnd(-.35, .35); m.wait = rnd(0, 1.3); } const G = this.gate(o, m.gate), d = Math.hypot(G.xa * .82 - m.x, G.za + m.off - m.z);
      if (tc > .55 + m.wait && d < 1.1) { m.hop = { t: 0, i: m.gate, off: m.off, jump: m.seed * 7 % 1 < .4, yaw: 0 }; return; }
      if (d > .9 || tc > .55) { this.walk(on, m, G.xa * .82, G.za + m.off, 3, dt); if (d < .3) m.x += (G.xa * .82 - m.x) * Math.min(1, dt * 4); } else { m.next = ACT.cheer; m.ph += dt * 6; m.yaw += angDiff(rail * Math.PI / 2, m.yaw) * Math.min(1, dt * 6); } return;
    }
    // Поединок: ближайший противник на той же палубе, не больше двух на одного
    const foes = mine ? (b.men || []).filter(q => !q.helm) : a.men.filter(q => q.on === b && !q.hop); if (m.foe && !foes.includes(m.foe)) m.foe = null;
    if (!m.foe || Math.random() < dt * .3) { let bd = 1e9; for (const q of foes) { const n = s.men.reduce((k, r) => k + (r !== m && r.foe === q ? 1 : 0), 0), d = Math.hypot(q.x - m.x, q.z - m.z) + n * 3.5 + (q.zone !== 'm' ? 6 : 0); if (d < bd) { bd = d; m.foe = q; } } }
    const f = m.foe; if (!f) { if (mine) { m.next = ACT.cheer; m.ph += dt * 6; } else { const z = clamp(m.z, ...this.range(on.cls, 'm')); if (this.walk(on, m, rail * this.lim(on, z) * (.25 + .5 * (m.seed % 1)), z, 2.6, dt) < .4 || true) { m.next = tc < 0 && Math.abs(m.x) > .3 ? ACT.fight : ACT.idle; m.ph += dt * 1.6; m.yaw += angDiff(rail * Math.PI / 2, m.yaw) * Math.min(1, dt * 8); } } return; }
    const dx = f.x - m.x, dz = f.z - m.z, d = Math.hypot(dx, dz) || .01; if (d > 1.35) { const e = this.walk(on, m, f.x - dx / d * 1.1, f.z - dz / d * 1.1, 2.9, dt); if (d < 2.4) { m.next = ACT.fight; } return e; }
    m.next = ACT.fight; m.ph += dt * (5.2 + m.seed % 2.6); m.yaw += angDiff(Math.atan2(dx, dz), m.yaw) * Math.min(1, dt * 9); // выпады и круговое движение
    const lg = Math.sin(m.ph * .5) * .55 + (d < .85 ? -.9 : d > 1.2 ? .5 : 0), cr = Math.sin(m.seed + o.t * .7) * .3, R = this.range(on.cls, m.zone), h = this.lim(on, m.z) + .1; m.x = clamp(m.x + (dx / d * lg - dz / d * cr) * dt, -h, h); m.z = clamp(m.z + (dz / d * lg + dx / d * cr) * dt, R[0], R[1]);
  },
  // Абордаж кончился: s — чьи люди остались на чужой палубе, прыгают к своим в воду
  recall(s) { for (const m of [...(s.men || [])]) { if (m.on || m.hop) this.leap(s, m); else { m.role = m.foe = m.gate = m.px = undefined; m.arrived = true; m.t = 0; } } },
  // Гарпуны, цепи и сходни
  gear(I, o, t) {
    const chain = (A, B, sag, ph) => { const L = V3.len(V3.sub(B, A)), n = clamp(Math.ceil(L / .32), 2, 110), C = u => { const p = V3.lerp(A, B, u); p[1] -= 4 * u * (1 - u) * sag; return p; }; for (let i = 0; i < n; i++) { const p = C(i / n), q = C((i + 1) / n), d = V3.sub(q, p), l = V3.len(d) || .01; I.link.push((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, 1, Math.atan2(d[0], d[2]), -Math.asin(clamp(d[1] / l, -1, 1)), i % 2 * Math.PI / 2 + .3, Math.max(.8, l / .32), 1, 1, 1, 1); } };
    for (const h of o.hooks) {
      const A = this.hookA(o, h), u = clamp((o.t - h.d) / h.T, 0, 1); if (o.t < h.d) { const B = this.hookB(o, h), d = V3.norm(V3.sub(B, A)); I.harp.push(A[0] + d[0] * 1.3, A[1] + .25, A[2] + d[2] * 1.3, 1, Math.atan2(d[0], d[2]), -.08, 0, 1, 1, 1, 1, 0); continue; }
      const B = this.hookB(o, h), at = v => { const p = V3.lerp(A, B, v); p[1] += Math.sin(v * Math.PI) * h.arc; return p; }, P = at(u), d = V3.norm(V3.sub(u < 1 ? at(Math.min(1, u + .02)) : B, u < 1 ? P : A)), tail = V3.sub(P, V3.mul(d, 2)), L = V3.len(V3.sub(tail, A));
      I.harp.push(...P, 1, Math.atan2(d[0], d[2]), -Math.asin(d[1]), 0, 1, 1, 1, 1, 0); const tight = o.pull != null && o.cross == null; chain(A, tail, tight ? .06 + Math.abs(Math.sin(t * 9 + h.z)) * .07 : u < 1 ? L * .05 : o.cross != null ? .18 + L * .04 : L * .07, h.z);
    }
    if (o.cross != null) for (let i = 0; i < 2; i++) { const G = this.gate(o, i), k = clamp((o.t - o.cross - .1 - i * .15) / .45, 0, 1), d = V3.sub(G.B, G.A), l = V3.len(d), y = Math.atan2(d[0], d[2]), p = -Math.asin(clamp(d[1] / l, -1, 1)), pit = lerp(-1.35, p, k * k), len = l + 1.1, c = Math.cos(pit), D = [Math.sin(y) * c, -Math.sin(pit), Math.cos(y) * c]; for (const s of [-1, 1]) I.plank.push(G.A[0] + D[0] * (len / 2 - .5) + Math.cos(y) * s * .28, G.A[1] + D[1] * (len / 2 - .5), G.A[2] + D[2] * (len / 2 - .5) - Math.sin(y) * s * .28, 2.5, y, pit, 0, len / 2.5 / .62, 1, .95, .9, 1); }
  },
  hookA(o, h) { const c = o.a.cls, t = h.z / c.L + .5; return o.a.world([o.side * c.trim.half(t) * .96, c.trim.sheer(t) + .25, h.z]); },
  hookB(o, h) { const c = o.b.cls, z = h.zb, t = z / c.L + .5; return o.b.world([(o.flip ? 1 : -1) * o.side * c.trim.half(t) * .96, c.trim.sheer(t) - h.dy, z]); },

  live(s, m, dt, combat) {
    const c = s.cls;
    if (m.on || m.hop) { this.pose(m, dt); if (m.hop || m.on.sinkT || m.on.dead) return this.leap(s, m); m.next = ACT.cheer; m.ph += dt * 6; return; } // победители празднуют на захваченной палубе
    if (m.role) m.role = m.foe = m.gate = m.px = undefined;
    // Поза меняется через нейтральную: сила старой гаснет, новой — растёт
    if (m.next !== m.act) { m.st -= dt * 6; if (m.st <= 0) { m.st = 0; m.act = m.next; } } else m.st = Math.min(1, m.st + dt * 5);
    if (m.helm) { m.next = ACT.helm; m.yaw = 0; m.ph += dt * (.5 + Math.abs(s.yawV) * 14); return; }
    // Не слипаться: мягко расталкиваем соседей
    for (const o of s.men) if (o !== m) { const ox = m.x - o.x, oz = m.z - o.z, l = Math.hypot(ox, oz); if (l < .75) { const k = (.75 - l) * dt * 2.2 / (l || .01), h = this.lim(s, m.z) + .05, R = this.range(c, m.zone); m.x = clamp(m.x + (l ? ox : m.seed % 1 - .5) * k, -h, h); m.z = clamp(m.z + (l ? oz : .3) * k, R[0], R[1]); } }
    m.t -= dt; const dx = m.tx - m.x, dz = m.tz - m.z, d = Math.hypot(dx, dz);
    if (!m.arrived) {
      if (d < .14 || m.stuck > 2.5) { m.arrived = true; m.t = m.dur || 2; m.spd = 0; m.next = ACT[m.job]; }
      else {
        const v = combat ? 2.7 : 1.15; m.spd += (v - m.spd) * Math.min(1, dt * 5); let vx = dx / d, vz = dz / d;
        for (const o of c.obst) { const ox = m.x - o.x, oz = m.z - o.z, l = Math.hypot(ox, oz) || .01, R = o.r + .3; if (l < R + .5) { const k = clamp((R + .5 - l) / .5, 0, 1.6), sg = ox * vz - oz * vx > 0 ? 1 : -1; vx += ox / l * k * .7 + oz / l * sg * -k * .6; vz += oz / l * k * .7 - ox / l * sg * -k * .6; } }
        const l = Math.hypot(vx, vz) || 1, st = m.spd * dt, ox = m.x, oz = m.z, R = this.range(c, m.zone); m.z = clamp(m.z + vz / l * st, R[0], R[1]); const h = this.lim(s, m.z) + .05; m.x = clamp(m.x + vx / l * st, -h, h);
        const mv = Math.hypot(m.x - ox, m.z - oz); m.stuck += mv < st * .3 ? dt * 2 : dt * .12; m.ph += mv * 3.9; m.yaw += angDiff(Math.atan2(vx, vz), m.yaw) * Math.min(1, dt * 9); m.next = ACT.walk;
      }
    } else {
      if (m.face !== null) m.yaw += angDiff(m.face, m.yaw) * Math.min(1, dt * 6);
      m.ph += dt * (m.job === 'haul' ? 3.4 : m.job === 'ram' ? 4.6 : m.job === 'swab' ? 3 : 1.4);
      if (m.t <= 0 || combat && m.job === 'swab') { this.plan(s, m, combat); m.t = 99; }
    }
  },

  // ───────── Гибель ─────────
  body(s, m, o) { const q = m.wp || s.world([m.x, s.cls.deckAt(m.z) + .02, m.z]); this.bodies.push(Object.assign({ m, s, p: [q[0], q[1] + .95, q[2]], v: [0, 0, 0], yaw: (m.wyaw ?? s.yaw + m.yaw), pit: 0, rol: 0, av: [0, 0], t: 0, state: 'fly', ph: Math.random() * 9 }, o)); if (this.bodies.length > 60) this.bodies.shift(); },
  bleed(p, v, k = 1) { Render.emit(7, 26 * k, p, V3.add(v, [0, 2.2, 0]), { spread: 3, life: 1.5, size: .055, r: .12 }); Render.emit(8, 6 * k, p, V3.mul(v, .5), { spread: 1.1, life: .8, size: .5, r: .15 }); },
  // hit — точка попадания в координатах корабля, dir — направление полёта ядра
  kill(s, hit, dir, deck) {
    if (!s.men || !s.men.length) return; let pool = s.men.filter(m => !m.helm || s.men.length < 3); if (deck) { const hot = pool.filter(m => m.act === ACT.fight && m.foe && !m.hop); if (hot.length) pool = hot; } if (!pool.length) return;
    let m = pick(pool); if (deck && Math.random() < .4) { const o = Game.grap(s), sh = o && ((s === o.a ? o.b : o.a).men || []).filter(q => q.role === 'shoot' && q.wp && q.px !== undefined); if (sh && sh.length && m.wp) { const q = pick(sh); q.wyaw = Math.atan2(m.wp[0] - q.wp[0], m.wp[2] - q.wp[2]); this.gunshot(q, [m.wp[0], m.wp[1] + 1.3, m.wp[2]]); q.act = q.next = ACT.shoot; q.st = 1; q.hold = .7; } } if (hit) { let b = 1e9; for (const q of pool) { const d = Math.hypot(q.z - hit[2], (q.x - hit[0]) * .5) + Math.random() * 2.5; if (d < b) { b = d; m = q; } } }
    s.men.splice(s.men.indexOf(m), 1); s.menT = Math.max(s.menT || 0, .4); const on = m.on || s, q = m.wp || on.world([m.x, on.cls.deckAt(m.z), m.z]), chest = [q[0], q[1] + 1.3, q[2]];
    if (hit && dir && Math.random() < .68) {
      const k = rnd(4, 8.5), v = [dir[0] * k + rnd(-2, 2) + s.fwd[0] * s.speed, rnd(5.5, 9.5), dir[2] * k + rnd(-2, 2) + s.fwd[1] * s.speed]; this.body(s, m, { v, av: [rnd(-6, 6), rnd(-4, 4)] }); this.bleed(chest, V3.mul(v, .5), 1.2);
    } else if (deck && Math.random() < .22) { const e = on.port, k = m.x > 0 ? 1 : -1; this.body(on, m, { v: [e[0] * k * rnd(2.5, 4), rnd(3, 4.5), e[1] * k * rnd(2.5, 4)], av: [rnd(-3, 3), rnd(-2, 2)] }); this.bleed(chest, [0, .6, 0], .8);
    } else { this.body(on, m, { state: 'fall', back: Math.random() < .5 ? -1 : 1 }); this.bleed(chest, [dir ? dir[0] * 3 : rnd(-1, 1), .6, dir ? dir[2] * 3 : rnd(-1, 1)], .8); }
    const L = M4.local(on.matrix, q); on.addMark('blood', [L[0], L[1], L[2], rnd(.5, 1.05)]);
  },
  leap(s, m) { const i = s.men.indexOf(m); if (i >= 0) s.men.splice(i, 1); const on = m.on || s, side = m.x > 0 ? 1 : -1, p = on.port; this.body(on, m, { v: [p[0] * side * rnd(3, 5.5), rnd(4, 6), p[1] * side * rnd(3, 5.5)], alive: true, av: [rnd(-.6, .6), 0], yaw: Math.atan2(p[0] * side, p[1] * side) }); },
  onDeck(s, L) { const c = s.cls, t = L[2] / c.L + .5; return !s.sinkT && t > .02 && t < .96 && Math.abs(L[0]) < c.trim.half(t) * .92; },
  stepBodies(dt, g) {
    for (const b of this.bodies) {
      b.t += dt; b.ph += dt * (b.alive ? 7 : 9);
      if (b.state === 'fly') {
        b.v[1] -= 12.5 * dt; b.p = V3.add(b.p, V3.mul(b.v, dt)); b.pit += b.av[0] * dt; b.rol += b.av[1] * dt; if (!b.alive && Math.random() < dt * 30) Render.emit(7, 2, b.p, V3.mul(b.v, .4), { spread: .8, life: .9, size: .04 });
        const L = M4.local(b.s.matrix, b.p);
        if (!b.alive && b.v[1] < 0 && !b.s.dead && this.onDeck(b.s, L) && L[1] < b.s.cls.deckAt(L[2]) + .3 && L[1] > b.s.cls.deckAt(L[2]) - 1.2) { this.lie(b, L); this.bleed(b.p, [0, 1, 0], .6); b.s.addMark('blood', [L[0], L[1], L[2], rnd(.7, 1.2)]); }
        else if (b.p[1] < World.wave(b.p[0], b.p[2], g.time) - .1) { b.state = 'sea'; b.t = 0; const q = [b.p[0], .3, b.p[2]]; Render.emit(2, 26, q, [0, 5.5, 0], { spread: 2, life: 1.2, size: .1, along: 1 }); Render.emit(5, 5, q, [0, 2.4, 0], { spread: 1, life: 1.2, size: .9 }); Render.stamp(q[0], q[2], 1.5, 1.5, 0, .85, 1); if (!b.alive) Render.stamp(q[0], q[2], 2.4, 2.4, 0, .8, 2); Sound.play('splash', V3.len(V3.sub(q, g.cam.pos)) + 40); }
      } else if (b.state === 'fall') { const k = Math.min(1, b.t / .55); b.pit = b.back * Math.PI / 2 * k * k; if (k === 1) { const f = [Math.sin(b.yaw), Math.cos(b.yaw)], w = [b.p[0] + f[0] * .95 * b.back, b.p[1], b.p[2] + f[1] * .95 * b.back], L = M4.local(b.s.matrix, w); this.lie(b, L); b.t = 0; } }
      else if (b.state === 'sea') { b.p[1] = World.wave(b.p[0], b.p[2], g.time) + (b.alive ? .05 : .02) - Math.max(0, b.t - (b.alive ? 11 : 7)) * .4; if (b.alive) { b.pit *= Math.exp(-dt * 3); b.rol *= Math.exp(-dt * 3); } else { b.pit += angDiff(Math.PI / 2, b.pit) * Math.min(1, dt * 3); b.rol += angDiff(0, b.rol) * Math.min(1, dt * 3); if (b.t < 5 && Math.random() < dt * 4) Render.stamp(b.p[0], b.p[2], 1.8 + b.t * .3, 1.8 + b.t * .3, 0, .6, 2); } }
    }
    this.bodies = this.bodies.filter(b => !(b.state === 'sea' && b.t > 13) && !(b.state === 'deck' && (b.t > 16 || b.s.dead)));
  },
  lie(b, L) { b.state = 'deck'; b.t = 0; b.back = b.back || (Math.random() < .5 ? -1 : 1); b.L = [clamp(L[0], -b.s.cls.trim.half(clamp(L[2] / b.s.cls.L + .5, 0, 1)) * .8, b.s.cls.trim.half(clamp(L[2] / b.s.cls.L + .5, 0, 1)) * .8), 0, L[2]]; b.L[1] = b.s.cls.deckAt(b.L[2]) + .13; b.lyaw = b.yaw - b.s.yaw; },

  // ───────── Обломки ─────────
  planks(p, dir, n, s) {
    for (let i = 0; i < n; i++) this.debris.push({ p: [p[0] + rnd(-.4, .4), p[1] + rnd(-.3, .5), p[2] + rnd(-.4, .4)], v: [dir[0] * rnd(2, 9) + rnd(-4, 4), rnd(3, 11), dir[2] * rnd(2, 9) + rnd(-4, 4)], r: [rnd(TAU), rnd(TAU), rnd(TAU)], a: [rnd(-5, 5), rnd(-9, 9), rnd(-9, 9)], len: rnd(.7, 2.9), w: rnd(.75, 1.7), t: 0, sea: false, life: rnd(9, 16), tint: rnd(.7, 1.15) });
    if (this.debris.length > 260) this.debris.splice(0, this.debris.length - 260);
  },
  stepDebris(dt, g) {
    for (const d of this.debris) {
      d.t += dt; const h = d.p[1] < 4 ? World.wave(d.p[0], d.p[2], g.time) : -9;
      if (!d.sea) { d.v[1] -= 11 * dt; const k = Math.exp(-dt * .35); d.v[0] *= k; d.v[2] *= k; d.p = V3.add(d.p, V3.mul(d.v, dt)); for (let i = 0; i < 3; i++) d.r[i] += d.a[i] * dt; if (d.p[1] < h) { d.sea = true; d.t = 0; Render.emit(2, 7, [d.p[0], h + .1, d.p[2]], [0, 3.4, 0], { spread: 1.3, life: .8, size: .07 }); Render.stamp(d.p[0], d.p[2], .9, .9, 0, .6, 1); } }
      else { const k = Math.exp(-dt * 1.8); d.v[0] *= k; d.v[2] *= k; d.p[0] += (d.v[0] + g.wind[0] * .25) * dt; d.p[2] += (d.v[2] + g.wind[1] * .25) * dt; d.p[1] += (h + .02 - Math.max(0, d.t - d.life) * .35 - d.p[1]) * Math.min(1, dt * 7); d.r[0] += d.a[0] * .04 * dt; d.r[1] += angDiff(Math.sin(g.time * 1.3 + d.life) * .13, d.r[1]) * Math.min(1, dt * 3); d.r[2] += angDiff(Math.sin(g.time * 1.1 + d.len) * .15, d.r[2]) * Math.min(1, dt * 3); }
    }
    this.debris = this.debris.filter(d => !d.sea || d.t < d.life + 3);
  },

  // ───────── В рендер ─────────
  push(I, p, m, yaw, pit, rol, act, st, ph) { I.man.push(p[0], p[1], p[2], m.v + m.scale * .5, yaw, pit, rol, act + clamp(st, .001, .99), m.col[0], m.col[1], m.col[2], ph); },
  instances(I, g) {
    const cam = g.cam.pos;
    for (const s of g.ships) {
      if (!s.men || s.dead) continue;
      for (const m of s.men) {
        if (m.hop) { if (m.wp) { m.wyaw = m.hop.yaw; this.push(I, m.wp, m, m.hop.yaw, 0, 0, m.act, m.st, m.ph); } continue; }
        const on = m.on || s, w = on.world([m.x, on.cls.deckAt(m.z) + .02, m.z]), yaw = on.yaw + m.yaw; m.wp = w; m.wyaw = yaw; this.push(I, w, m, yaw, 0, 0, m.act, m.st, m.ph);
      }
    }
    for (const b of this.bodies) {
      if (Math.hypot(b.p[0] - cam[0], b.p[2] - cam[2]) > 340) continue; const h = .95 * b.m.scale;
      if (b.state === 'deck') { const e = b.back, f = b.lyaw, q = b.s.world([b.L[0] - Math.sin(f) * h * e, b.L[1] - Math.max(0, b.t - 13) * .12, b.L[2] - Math.cos(f) * h * e]); this.push(I, q, b.m, b.s.yaw + f, e * Math.PI / 2, 0, ACT.dead, .99, 0); }
      else if (b.state === 'fall') this.push(I, [b.p[0], b.p[1] - .95 + .1 * Math.min(1, b.t / .55), b.p[2]], b.m, b.yaw, b.pit, 0, ACT.dead, b.t * 2.2, 0);
      else { const R = M4.pose(0, 0, 0, b.yaw, b.pit, b.rol), q = M4.pt(R, [0, h, 0]), up = b.alive && b.state === 'sea' ? .55 : 0; this.push(I, [b.p[0] - q[0], b.p[1] - q[1] - up, b.p[2] - q[2]], b.m, b.yaw, b.pit, b.rol, b.state === 'sea' && !b.alive ? ACT.dead : ACT.flail, .99, b.ph); }
    }
    for (const d of this.debris) I.plank.push(d.p[0], d.p[1], d.p[2], d.w, d.r[0], d.r[1], d.r[2], d.len / d.w, d.tint, d.tint, d.tint, 1);
  },
};
