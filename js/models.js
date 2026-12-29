'use strict';
// ───────────────────────── Процедурные модели ─────────────────────────
// Материалы: 0 дерево (трипланар) · 1 парус · 2 флаг · 3 простой · 4 светящийся · 5 листва · 7 цвет инстанса · 8 крашеное дерево · 9 кожа · 10/11 ткань · 12 рангоут · 13 рей (поворачивается) · 15 палуба
class MeshBuilder {
  constructor() { this.v = []; this.i = []; this.n = 0; }
  vert(p, n, c, uv = [0, 0], aux = [0, 0], mat = 0) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], uv[0], uv[1], aux[0], aux[1], mat); return this.n++; }
  // Параметрическая поверхность: fn(u,v) → точка; нормали — из конечных разностей
  grid(fn, nu, nv, col, mat = 0, o = {}) {
    const base = this.n, e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = fn(u, v);
      const du = V3.sub(fn(Math.min(1, u + e), v), fn(Math.max(0, u - e), v)), dv = V3.sub(fn(u, Math.min(1, v + e)), fn(u, Math.max(0, v - e)));
      let n = V3.cross(du, dv); n = V3.len(n) < 1e-10 ? [0, 1, 0] : V3.norm(n);
      this.vert(p, n, col, o.uv ? o.uv(u, v) : [u, v], o.aux ? o.aux(u, v) : [0, 0], mat);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + nu + 1; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
    return this;
  }
  cyl(a, b, r0, r1, seg, col, mat = 3, aux = [0, 0]) {
    const d = V3.norm(V3.sub(b, a)), t = Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0], x = V3.norm(V3.cross(t, d)), y = V3.cross(d, x), base = this.n;
    for (let j = 0; j < 2; j++) for (let i = 0; i <= seg; i++) {
      const q = i / seg * TAU, n = V3.add(V3.mul(x, Math.cos(q)), V3.mul(y, Math.sin(q)));
      this.vert(V3.add(j ? b : a, V3.mul(n, j ? r1 : r0)), n, col, [i / seg, j], aux, mat);
    }
    for (let i = 0; i < seg; i++) { const p = base + i, q = p + seg + 1; this.i.push(p, q, p + 1, p + 1, q, q + 1); }
    if (r1 > .04) { const c = this.vert(b, d, col, [0, 0], aux, mat), k = this.n; for (let i = 0; i <= seg; i++) { const q = i / seg * TAU; this.vert(V3.add(b, V3.add(V3.mul(x, Math.cos(q) * r1), V3.mul(y, Math.sin(q) * r1))), d, col, [0, 0], aux, mat); } for (let i = 0; i < seg; i++) this.i.push(c, k + i, k + i + 1); }
    return this;
  }
  box(c, s, col, mat = 0) {
    for (let a = 0; a < 3; a++) for (const d of [-1, 1]) {
      const b = (a + 1) % 3, e = (a + 2) % 3, n = [0, 0, 0]; n[a] = d; const q = [];
      for (const [p, r] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = [...c]; v[a] += d * s[a] / 2; v[b] += p * s[b] / 2; v[e] += r * s[e] / 2; q.push(this.vert(v, n, col, [(p + 1) / 2, (r + 1) / 2], [0, 0], mat)); }
      this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
    return this;
  }
  ball(c, r, nu, nv, col, mat = 3) {
    const base = this.n;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu * TAU, b = j / nv * Math.PI, n = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)];
      this.vert([c[0] + n[0] * r[0], c[1] + n[1] * r[1], c[2] + n[2] * r[2]], n, col, [0, 0], [0, 0], mat);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + nu + 1; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
    return this;
  }
}

const SHIP_CLASSES = {
  sloop: { name: 'Шлюп', L: 20, B: 6, H: 2.1, D: 1.7, guns: 4, hull: 110, crew: 20, speed: 16, turn: .6, agil: 1.1, work: 1, power: 1, hold: 20, gold: 120, masts: [[.5, 20]], levels: 2 },
  brig: { name: 'Бриг', L: 29, B: 8, H: 2.9, D: 2.3, guns: 7, hull: 200, crew: 38, speed: 13.5, turn: .4, agil: .65, work: 1.2, power: 1.25, hold: 40, gold: 260, masts: [[.34, 25], [.68, 23]], levels: 3 },
  galleon: { name: 'Галеон', L: 41, B: 11.5, H: 4.2, D: 3.2, guns: 14, hull: 370, crew: 70, speed: 11, turn: .27, agil: .4, work: 1.5, power: 1.55, hold: 90, gold: 600, masts: [[.2, 27], [.48, 35], [.76, 30]], levels: 3 },
};

function buildShip(c) {
  const m = new MeshBuilder(), { L, B, H, D } = c, big = L > 25;
  // Цвет дерева теперь несут текстуры, цвет вершин — только оттенок
  const WOOD = [1, .97, .93], DARK = [.42, .36, .32], DECK = [1, 1, 1], ROPE = [.13, .1, .065], IRON = [.035, .035, .04], SPAR = [.24, .155, .09], GOLD = [.5, .34, .09];
  const half = t => Math.max(.03, B / 2 * (t < .45 ? lerp(.7, 1, Math.sin(t / .45 * Math.PI / 2)) : Math.pow(Math.max(0, 1 - Math.pow((t - .45) / .55, 2.4)), .72)));
  const sheer = t => H * (1 + (t > .4 ? .42 * Math.pow((t - .4) / .6, 2) : .5 * Math.pow((.4 - t) / .4, 2)));
  const keel = t => t > .78 ? lerp(-D, H * .25, Math.pow((t - .78) / .22, 1.8)) : t < .14 ? lerp(-D * .3, -D, Math.sin(t / .14 * Math.PI / 2)) : -D;
  const sec = (t, u, s) => [s * half(t) * Math.pow(Math.sin(Math.min(1, u * 1.22 + .02) * Math.PI / 2), .6) * (u > .75 ? 1 - .3 * (u - .75) : 1), lerp(keel(t), sheer(t), u), (t - .5) * L + Math.pow(t, 6) * u * L * .09 - Math.pow(1 - t, 6) * u * L * .03];
  const bul = big ? 1.15 : .85, yd = t => sheer(t) - bul, udeck = t => (yd(t) - keel(t)) / (sheer(t) - keel(t));
  c.trim = { half, sheer, yd }; c.sails = []; c.obst = [];
  for (const s of [1, -1]) {
    const band = (a, b, col, mat, n = 3) => m.grid((t, v) => sec(t, lerp(a, b, v), s), 40, n, col, mat);
    band(0, .42, [.7, .66, .6], 0, 6); band(.42, .69, WOOD, 0); band(.69, .79, [1, 1, 1], 8, 2); band(.79, 1, WOOD, 0, 2);
    // Бархоуты — выступающие усиленные пояса обшивки
    for (const [u, w, o] of [[.44, .02, .1], [.68, .018, .1], [.8, .016, .09]]) m.grid((t, v) => { const p = sec(t, u + (v - .5) * 2 * w, s); return [p[0] + s * o * Math.min(1, half(t)) * Math.pow(Math.sin(Math.PI * v), .4), p[1], p[2]]; }, 40, 4, DARK, 0);
    // Планширь
    m.grid((t, v) => { const p = sec(t, 1, s), a = v * Math.PI; return [p[0] + s * .17 * Math.cos(a), p[1] + .09 * Math.sin(a), p[2]]; }, 40, 4, DARK, 0);
    // Шпангоуты изнутри фальшборта
    for (let t = .28; t < .78; t += .045) { const p = sec(t, .97, s), q = sec(t, udeck(t), s); m.cyl([q[0] - s * .02, q[1] - .3, q[2]], [p[0] - s * .04, p[1], p[2]], .08, .08, 4, [.17, .115, .07], 12); }
  }
  m.grid((t, a) => { const u = udeck(t), p = sec(t, u, 1); return [lerp(-p[0], p[0], a) * .995, p[1], p[2]]; }, 40, 10, DECK, 15);
  m.grid((a, u) => { const p = sec(0, u, 1); return [lerp(-p[0], p[0], a), p[1], p[2]]; }, 6, 8, WOOD, 0);
  const castle = (t0, t1, h, windows) => {
    const wall = (t, v, s) => { const p = sec(t, 1, s); return [p[0] * (1 - .07 * v), p[1] + v * h, p[2] - (t0 === 0 ? v * .35 * (1 - t / t1) : 0)]; };
    for (const s of [1, -1]) {
      for (const [a, b, col, mat] of [[0, .3, WOOD, 0], [.3, .52, [1, 1, 1], 8], [.52, .93, WOOD, 0], [.93, 1, DARK, 0]]) m.grid((x, v) => wall(lerp(t0, t1, x), lerp(a, b, v), s), 10, 1, col, mat);
      for (const v0 of [.27, .54, .98]) m.grid((x, v) => { const p = wall(lerp(t0, t1, x), v0, s), a = v * Math.PI - Math.PI / 2; return [p[0] + s * .1 * Math.cos(a), p[1] + .07 * Math.sin(a), p[2]]; }, 10, 4, DARK, 0);
    }
    const roof = (a, x) => { const p = wall(lerp(t0, t1, a), .66, 1); return [lerp(-p[0], p[0], x), p[1], p[2]]; };
    m.grid(roof, 8, 6, DECK, 15);
    for (const t of [t0, t1]) m.grid((x, v) => { const p = wall(t, 0, 1), q = wall(t, 1, 1), lo = t === 0 || t0 > .5 && t === t1 ? p[1] : yd(t), y = lerp(lo, t === 0 ? q[1] : roof(t === t1 ? 1 : 0, .5)[1], v); return [lerp(-p[0], p[0], x) * (1 - .07 * v), y, lerp(p[2], q[2], v)]; }, 6, 3, WOOD, 0);
    if (t0 === 0) { // Балюстрада и трап к палубе
      const y = roof(1, .5)[1], p = wall(t1, .66, 1); m.cyl([-p[0], y + .85, p[2]], [p[0], y + .85, p[2]], .06, .06, 6, SPAR, 12);
      for (let i = 0; i <= 10; i++) if (Math.abs(i - 5) < 4.6) { const x = lerp(-p[0], p[0], i / 10); m.cyl([x, y, p[2]], [x, y + .85, p[2]], .045, .045, 5, SPAR, 12); }
      const lo = yd(t1), n = Math.max(3, Math.round((y - lo) / .32)); for (let i = 0; i < n; i++) m.box([p[0] * .72, lo + (i + .5) / n * (y - lo) - .04, p[2] + .25 * (n - i) - .05], [.8, .06, .28], [.8, .76, .7], 0);
    }
    if (windows) {
      const p = wall(0, .35, 1), n = big ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const x = ((i + .5) / n - .5) * p[0] * 1.7, w = p[0] * 1.1 / n, hh = h * .42; m.box([x, p[1], p[2] - .1], [w, hh, .12], [.75, .4, .12], 4); m.box([x, p[1], p[2] - .06], [w * 1.25, hh * 1.32, .12], GOLD, 3);
        for (let k = 1; k < 3; k++) m.box([x - w / 2 + w * k / 3, p[1], p[2] - .17], [.035, hh, .03], [.06, .04, .02], 3); m.box([x, p[1], p[2] - .17], [w, .035, .03], [.06, .04, .02], 3);
      }
      const q = wall(0, 1, 1); m.cyl([-p[0] * 1.02, p[1] - h * .34, p[2] - .12], [p[0] * 1.02, p[1] - h * .34, p[2] - .12], .09, .09, 6, GOLD); m.cyl([-q[0], q[1], q[2]], [q[0], q[1], q[2]], .11, .11, 6, GOLD);
      m.cyl([0, q[1], q[2]], [0, q[1] + 1, q[2] - .5], .05, .05, 5, IRON); m.box([0, q[1] + 1.2, q[2] - .5], [.3, .42, .3], [.9, .45, .12], 4); for (const y of [.95, 1.45]) m.box([0, q[1] + y, q[2] - .5], [.4, .07, .4], IRON, 3);
      for (const x of [-.16, .16]) for (const z of [-.16, .16]) m.cyl([x, q[1] + .95, q[2] - .5 + z], [x, q[1] + 1.45, q[2] - .5 + z], .022, .022, 4, IRON);
    }
    return t => roof(clamp((t - t0) / (t1 - t0), 0, 1), .5)[1];
  };
  const q0 = c.q0 = big ? .24 : .17, aft = castle(0, q0, big ? H * .62 : 1.3, true), fore = c.fore = L > 35 ? castle(.8, .95, 1.9, false) : null;
  c.deckAt = z => { const t = clamp(z / L + .5, 0, 1); return t < q0 - .01 ? aft(t) : fore && t > .81 && t < .94 ? fore(t) : yd(t); };
  c.deckHalf = z => half(clamp(z / L + .5, 0, 1)) * .8;
  // Руль, якоря
  m.box([0, (H * .2 - D) / 2, -L / 2 - .42], [.2, D + H * .45, .85], [.7, .66, .6], 0);
  for (const s of [1, -1]) { const p = sec(.88, .82, s), x = p[0] + s * .22, z = p[2]; m.cyl([x, p[1] + .5, z], [x, p[1] - .9, z], .06, .07, 6, IRON); m.cyl([x, p[1] - .9, z], [x, p[1] - .55, z + .5], .07, .03, 5, IRON); m.cyl([x, p[1] - .9, z], [x, p[1] - .55, z - .5], .07, .03, 5, IRON); m.cyl([x - .4, p[1] + .4, z], [x + .4, p[1] + .4, z], .05, .05, 5, SPAR, 12); }

  // Пушки: порт с рамой, крышка, ствол на лафете
  c.gunPos = { 1: [], '-1': [] };
  const rows = c.guns > 10 ? 2 : 1, per = c.guns / rows;
  for (let r = 0; r < rows; r++) for (let i = 0; i < per; i++) {
    const t = lerp(q0 + .05, .76, per > 1 ? i / (per - 1) : .5), u = r ? .6 : udeck(t) + (1 - udeck(t)) * .42;
    for (const s of [1, -1]) {
      const p = sec(t, u, s), z = p[2], y = p[1];
      m.box([p[0], y, z], [.18, .66, .74], [.012, .01, .01], 3); for (const e of [-1, 1]) { m.box([p[0] + s * .05, y, z + e * .42], [.2, .9, .1], DARK, 0); m.box([p[0] + s * .05, y + e * .39, z], [.2, .1, .92], DARK, 0); }
      m.box([p[0] + s * .36, y + .54, z], [.68, .06, .8], [1, 1, 1], 8);
      m.cyl([p[0] - s * .95, y, z], [p[0] - s * .2, y + .04, z], .25, .22, 10, IRON); m.cyl([p[0] - s * .2, y + .04, z], [p[0] + s * 1, y + .1, z], .19, .145, 10, IRON); m.cyl([p[0] + s * .88, y + .095, z], [p[0] + s * 1.06, y + .1, z], .2, .2, 10, IRON);
      if (!r) { m.box([p[0] - s * .75, y - .24, z], [.95, .22, .5], [.6, .5, .42], 0); for (const e of [-.28, .28]) for (const x of [.42, 1.08]) m.cyl([p[0] - s * x, y - .33, z + e - .04], [p[0] - s * x, y - .33, z + e + .04], .13, .13, 8, [.1, .06, .04]); }
      c.gunPos[s].push([p[0] + s * 1.2, y + .1, z]);
    }
  }
  const bowP = sec(1, 1, 1), bt = [0, bowP[1] + L * .1, bowP[2] + L * .27];
  m.cyl([0, bowP[1] - .5, bowP[2] - 2.5], bt, .24 * B / 7, .1, 9, SPAR, 12);
  // Мачты, реи, паруса. Реи и прямые паруса поворачиваются вокруг мачты (брасопка): ось передаётся в вершинах
  c.masts.forEach(([t, mh], mi) => {
    const z = (t - .5) * L, y0 = yd(t), top = y0 + mh, main = c.masts.length === 1 || mi === (c.masts.length > 2 ? 1 : 0), R = .28 * B / 7; c.obst.push({ x: 0, z, r: R });
    m.cyl([0, y0, z], [0, top, z], R, R * .35, 10, SPAR, 12);
    m.cyl([0, y0 + mh * .6, z], [0, y0 + mh * .63, z], R * 2.6, R * 3.2, 12, DARK, 0);
    const lv = c.levels === 2 ? [[.17, .56, 2.05, 1.8], [.6, .9, 1.6, 1.1]] : [[.15, .5, 1.95, 1.75], [.54, .78, 1.6, 1.3], [.81, .96, 1.15, .85]];
    lv.forEach(([a, b, w0, w1], li) => {
      const yb = y0 + mh * a, yt = y0 + mh * b, wB = B * w0 / 2, wT = B * w1 / 2, zf = z + R + .2, h = yt - yb, bel = wB * .42, r = .13 * B / 8;
      m.cyl([0, yt + .1, zf], [wT * 1.12, yt + .1, zf], r * 1.15, r * .6, 7, SPAR, 13, [z, 0]); m.cyl([0, yt + .1, zf], [-wT * 1.12, yt + .1, zf], r * 1.15, r * .6, 7, SPAR, 13, [z, 0]);
      const bulge = (u, v) => bel * Math.pow(Math.sin(Math.PI * u), .75) * Math.sin(Math.PI * (.06 + .74 * v)), drop = (u, v) => v * h - Math.sin(Math.PI * u) * h * .1 * v * v;
      m.grid((u, v) => [lerp(-1, 1, u) * lerp(wT, wB, v), yt - drop(u, v), zf + .1 + bulge(u, v)], 22, 16, [main && li === (c.levels === 2 ? 0 : 1) ? 2 : 1, z, 1], 1, { uv: (u, v) => [u, 1 - v], aux: (u, v) => [bulge(u, v), drop(u, v) * .93] });
      c.sails.push({ z, yt, yb, wT, wB });
    });
    // Ванты с выбленками
    for (const s of [1, -1]) {
      const T = [s * .1, y0 + mh * .6, z], foot = k => { const zz = z - 1.2 + k * 1.1, tt = clamp(zz / L + .5, .02, .97); return [s * half(tt) * .96, sheer(tt), zz]; };
      for (let k = -1; k <= 1; k++) { m.cyl(foot(k), T, .035, .03, 3, ROPE); if (k) m.cyl([s * R * 2.8, y0 + mh * .62, z + k * .3], [0, y0 + mh * .93, z], .025, .02, 3, ROPE); }
      for (let f = .05; f < .86; f += big ? .055 : .07) m.cyl(V3.lerp(foot(-1), T, f), V3.lerp(foot(1), T, f), .014, .014, 3, ROPE);
    }
    if (main) { const fl = L * .17; m.grid((u, v) => [0, top + .6 - v * fl * .62, z - .1 - u * fl], 20, 8, [1, z, 0], 2, { uv: (u, v) => [u, 1 - v], aux: () => [fl * .13, 0] }); m.cyl([0, top - .2, z], [0, top + .9, z], .07, .07, 5, SPAR, 12); }
    if (mi === c.masts.length - 1) {
      const A = [0, y0 + mh * .74, z + .5], Bp = V3.lerp([0, bowP[1], bowP[2]], bt, .92), C = [0, sheer(t) + 2.2, z + 1.8];
      m.cyl(A, bt, .03, .03, 3, ROPE);
      m.grid((u, v) => { const p = V3.lerp(A, V3.lerp(C, Bp, u), v); p[0] += Math.sin(Math.PI * u) * v * 1.1; return p; }, 12, 14, [1, 0, 0], 1, { uv: (u, v) => [u, 1 - v], aux: (u, v) => { const p = V3.lerp(A, V3.lerp(C, Bp, u), v); return [0, -(p[1] - lerp(C[1], Bp[1], u)) * .93]; } });
    }
    if (mi) { const [pt, ph] = c.masts[mi - 1]; m.cyl([0, yd(pt) + ph * .8, (pt - .5) * L], [0, y0 + mh * .55, z], .03, .03, 3, ROPE); }
  });
  // Люк с решёткой, бочки, бухты троса, штурвал
  const hz = -.08 * L, hw = B * .3, hl = L * .09, hy = yd(.42); m.box([0, hy + .14, hz], [hw, .3, hl], DARK, 0); m.box([0, hy + .3, hz], [hw * .86, .02, hl * .86], [.01, .01, .01], 3);
  for (let i = 0; i < 6; i++) { m.box([lerp(-.4, .4, i / 5) * hw, hy + .32, hz], [.06, .05, hl * .88], [.7, .62, .55], 0); m.box([0, hy + .32, hz + lerp(-.4, .4, i / 5) * hl], [hw * .88, .05, .06], [.7, .62, .55], 0); }
  c.obst.push({ x: 0, z: hz, r: Math.max(hw, hl) * .5 });
  for (let i = 0; i < 4; i++) { const z = (.58 + i * .035 - .5) * L, x = half(.6) * .45 * (i % 2 ? 1 : -1), y = yd(.6); m.cyl([x, y, z], [x, y + .48, z], .3, .37, 12, [.8, .72, .62], 0); m.cyl([x, y + .48, z], [x, y + .95, z], .37, .3, 12, [.8, .72, .62], 0); for (const h of [.1, .3, .66, .85]) m.cyl([x, y + h, z], [x, y + h + .05, z], .355, .355, 12, IRON); c.obst.push({ x, z, r: .4 }); }
  for (const [t, x] of [[.33, .5], [.46, -.55], [.72, .45]]) for (let k = 0; k < 4; k++) m.cyl([half(t) * x, yd(t) + k * .06, (t - .5) * L], [half(t) * x, yd(t) + k * .06 + .055, (t - .5) * L], .34 - k * .02, .34 - k * .02, 12, [.1, .075, .045]);
  const wz = (.1 - .5) * L, wy = aft(.1) + 1.02; c.helmZ = wz - .62; m.box([0, wy - .55, wz + .12], [.3, .95, .22], DARK, 0);
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, b = (i + 1) / 16 * TAU; m.cyl([Math.cos(a) * .5, wy + Math.sin(a) * .5, wz - .04], [Math.cos(b) * .5, wy + Math.sin(b) * .5, wz - .04], .035, .035, 5, SPAR, 12); if (i % 2) m.cyl([0, wy, wz - .04], [Math.cos(a) * .68, wy + Math.sin(a) * .68, wz - .04], .025, .02, 5, SPAR, 12); }
  return m;
}

function leaf(m, a, y0, len, rise, droop, w, ty) {
  const cx = Math.cos(a), cz = Math.sin(a), off = ty || [0, 0];
  m.grid((u, v) => { const r = v * len, y = y0 + rise * v - droop * v * v, k = (u - .5) * 2, ww = w * Math.sin(Math.PI * Math.pow(.06 + .9 * v, .7)); return [off[0] + cx * r - cz * k * ww, y - Math.abs(k) * ww * .45, off[1] + cz * r + cx * k * ww]; }, 2, 6, [.13, .24, .05], 5);
}
function buildPalm() {
  const m = new MeshBuilder(), P = t => [t * t * 1.5, t * 8.2, t * .5];
  for (let i = 0; i < 5; i++) m.cyl(P(i / 5), P((i + 1) / 5), .27 - i * .025, .24 - i * .025, 6, [.3, .22, .14]);
  const T = P(1); for (let i = 0; i < 10; i++) leaf(m, i / 10 * TAU + (i % 2) * .2, T[1], 4.1 - (i % 3) * .4, i % 2 ? 1.9 : .8, i % 2 ? 3.4 : 3.6, .62, [T[0], T[2]]);
  for (let i = 0; i < 3; i++) m.ball([T[0] + Math.cos(i * 2.1) * .3, T[1] - .25, T[2] + Math.sin(i * 2.1) * .3], [.17, .2, .17], 5, 4, [.2, .12, .05]);
  return m;
}
function buildBush() { const m = new MeshBuilder(); for (let i = 0; i < 9; i++) leaf(m, i / 9 * TAU * 2.1, 0, 1.5 + (i % 3) * .35, 1.5 + (i % 2) * .9, 1.3, .42); return m; }
function buildCrate() { const m = new MeshBuilder(); m.box([0, .3, 0], [1.4, 1.2, 1.4], [1, .95, .88], 0); for (const s of [-.6, .6]) m.box([s, .3, 0], [.18, 1.26, 1.46], [.5, .44, .4], 0); m.cyl([1.5, .2, -.8], [1.5, .2, .8], .5, .5, 12, [.8, .72, .62], 0); return m; }
const buildBall = () => new MeshBuilder().ball([0, 0, 0], [1, 1, 1], 10, 7, [.03, .03, .035]);
const buildRope = () => new MeshBuilder().cyl([0, 0, 0], [0, 0, 1], 1, 1, 4, [.45, .35, .2]);
