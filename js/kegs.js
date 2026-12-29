'use strict';
// ───────────────────────── Пороховые бочки: сбросить за корму, взрыв, горящая вода ─────────────────────────
// arm — через сколько секунд взведена, fuse — когда рванёт сама, near — на каком расстоянии от борта срабатывает,
// R — радиус поражения, dmg — урон вплотную, cool — пауза между сбросами, regen — за сколько команда снаряжает новую
const KEG = { arm: 2.2, fuse: 32, near: 14, R: 32, dmg: 46, cool: 1.1, regen: 30 };
const KEGS_MAX = { sloop: 3, brig: 4, galleon: 6 };

function buildKeg() {
  const m = new MeshBuilder(), W = [1.25, .95, .7], IR = [.09, .09, .1];
  const barrel = (x, z, s) => { m.cyl([x, -.5 * s, z], [x, .25 * s, z], .42 * s, .54 * s, 12, W, 0); m.cyl([x, .25 * s, z], [x, s, z], .54 * s, .42 * s, 12, W, 0); for (const h of [-.25, .25, .75]) m.cyl([x, h * s - .05, z], [x, h * s + .05, z], .545 * s, .545 * s, 12, IR, 3); };
  barrel(0, .62, 1.25); barrel(.62, -.42, 1.15); barrel(-.62, -.42, 1.15); m.cyl([-1.1, .7, 0], [1.1, .7, 0], .05, .05, 5, [.5, .42, .3], 0);
  m.cyl([0, .4, 0], [0, 2.5, 0], .06, .045, 6, [.5, .4, .3], 0); m.ball([0, 2.62, 0], [.17, .21, .17], 8, 6, [1, .3, .06], 4); return m;
}

Object.assign(Game, {
  kegs: [], fires: [], waves: [],
  // Расстояние от точки до борта
  hullGap(s, x, z) { const dx = x - s.x, dz = z - s.z, f = s.fwd, h = (s.cls.L - s.cls.B) / 2, l = clamp(dx * f[0] + dz * f[1], -h, h); return Math.hypot(dx - f[0] * l, dz - f[1] * l) - s.cls.B / 2; },
  ours: (a, b) => !hostile(a, b) && !hostile(b, a),
  dropKeg(s) {
    if (!s.alive || s.kegs < 1 || s.kegT > 0 || this.grap(s) || this.kegs.length > 40) return false; const f = s.fwd, d = s.cls.L * .5 + 2, x = s.x - f[0] * d, z = s.z - f[1] * d; if (World.height(x, z) > -1) return false;
    s.kegs--; s.kegT = KEG.cool; this.kegs.push({ x, z, h: s.cls.H + 1, s, fac: s.faction, t: 0, fuse: KEG.fuse + rnd(-3, 3), yaw: rnd(TAU), wet: false, clear: false, hot: null, eyes: new Map() }); return true;
  },
  playerKeg() {
    const p = this.player; if (this.mode !== 'play' || this.board || this.choice || this.harbor || !p.alive || p.kegT > 0) return;
    if (p.kegs < 1) { this.msg(tr`Бочек не осталось: новую снарядят через ${Math.ceil(KEG.regen - p.kegR)} с`, 'bad'); return; }
    if (!this.dropKeg(p)) return; this.slow(); Sound.play('load'); if (!this.kegTold) { this.kegTold = true; this.msg(tr('Бочка за кормой! Она рванёт, когда к ней подойдут, или сама через полминуты'), 'good'); }
  },
  // Беглец кидает бочки под нос тому, кто висит на хвосте
  bait(s, T, d, dt) {
    const a = s.ai; if (T.isFort || d > 150 || d < 20 || s.speed < 3 || s.kegs < 1) return; const f = s.fwd; if (-((T.x - s.x) * f[0] + (T.z - s.z) * f[1]) / d < .55) return;
    if ((a.bait = (a.bait ?? rnd(1, 4)) - dt) > 0) return; a.bait = rnd(5, 10); if (this.dropKeg(s) && T.isPlayer && !a.baited) { a.baited = true; this.msg(tr`«${s.name}» сбрасывает за корму пороховые бочки! Обходите их`, 'bad'); }
  },
  // Заметил ли корабль бочку: свои знают, где она, чужие часто прозевают
  sees(s, k) { if (s === k.s || this.ours(s.faction, k.fac)) return true; let v = k.eyes.get(s); if (v === undefined) k.eyes.set(s, v = Math.random() < (s.faction === 'player' ? .85 : .3 + .3 * this.thr)); return v; },
  kegCost(s, sx, sz) { let c = 0; for (const k of this.kegs) { const dx = k.x - s.x, dz = k.z - s.z, al = dx * sx + dz * sz; if (al < 0 || al > 110 || Math.abs(dx * sz - dz * sx) > KEG.near + s.cls.B + 7 || !this.sees(s, k)) continue; c += 7 * (1 - al / 140); } return c; },
  // Ядро попало в бочку
  kegShot(b) { for (const k of this.kegs) if (k.wet && b.p[1] < 3.2 && Math.hypot(k.x - b.p[0], k.z - b.p[2]) < 2.2) { k.hot = 0; return true; } return false; },
  stepKegs(dt) {
    for (const s of this.ships) { s.kegT = Math.max(0, s.kegT - dt); const M = KEGS_MAX[s.type]; if (s.kegs >= M) s.kegR = 0; else if (s.alive && !this.harbor && (s.kegR += dt) >= KEG.regen) { s.kegR = 0; s.kegs++; } }
    const cam = this.cam.pos, boom = [];
    for (const k of this.kegs) {
      k.t += dt; const cd = Math.hypot(k.x - cam[0], k.z - cam[2]); if (!k.wet && k.t > .55) { k.wet = true; const q = [k.x, World.wave(k.x, k.z, this.time) + .2, k.z]; Render.emit(2, 26, q, [0, 6, 0], { spread: 2.6, life: 1.2, size: .12, along: 1 }); Render.emit(5, 5, q, [0, 2.5, 0], { spread: 1.2, life: 1.2, size: 1.2 }); Render.stamp(k.x, k.z, 2.4, 2.4, 0, .9, 1); Sound.play('splash', cd); }
      if (k.wet && cd < 260 && Math.random() < dt * 16) Render.emit(3, 1, [k.x, World.wave(k.x, k.z, this.time) + 2.6, k.z], [0, 1.6, 0], { spread: 1.1, life: .5, size: .035 });
      if (k.hot !== null) { if ((k.hot -= dt) <= 0) boom.push(k); continue; } if (k.t > k.fuse) { boom.push(k); continue; } if (k.t < KEG.arm) continue;
      for (const s of this.ships) {
        if (!s.alive) continue; const own = s === k.s; if (!own && this.ours(s.faction, k.fac)) continue; const g = this.hullGap(s, k.x, k.z);
        if (own && !k.clear) { k.clear = g > 24; continue; } if (g < KEG.near) { k.hot = .22; break; } // свой корабль бочка щадит, пока он от неё не отошёл
      }
    }
    if (boom.length) { this.kegs = this.kegs.filter(k => !boom.includes(k)); for (const k of boom) this.blast(k); }
    // Расходящееся кольцо пены
    for (const w of this.waves) { w.t += dt; const r = 7 + w.t * 13, k = 1 - w.t / 1.7; if (k > 0) for (let i = 0; i < 10; i++) { const a = w.a + i / 10 * TAU; Render.stamp(w.x + Math.cos(a) * r, w.z + Math.sin(a) * r, 3 + r * .22, 3 + r * .22, 0, .85 * k, 1); } } this.waves = this.waves.filter(w => w.t < 1.7);
    this.burn(dt, cam);
  },
  burn(dt, cam) {
    for (const f of this.fires) {
      f.t += dt; const k = f.k = clamp(f.t / .5, 0, 1) * clamp((f.T - f.t) / 6, 0, 1), cd = Math.hypot(f.x - cam[0], f.z - cam[2]); f.R = f.r * (.55 + .45 * k);
      if (cd < 800) { const q = Render.quality * (cd < 300 ? 1 : .5) * k; f.e = (f.e || 0) + dt * 80 * q; while (f.e >= 1) { f.e--; const a = rnd(TAU), r = Math.sqrt(Math.random()) * f.R, x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r, y = World.wave(x, z, this.time), c = 1.25 - .6 * r / f.R; Render.emit(11, 1, [x, y + .4, z], [0, 2 * c, 0], { spread: .8, life: .95 * c, size: 1.15 * c }); if (Math.random() < .13) Render.emit(6, 1, [x, y + 2.5, z], [0, 3.2, 0], { spread: .8, life: 4, size: 1.6 }); if (Math.random() < .07) Render.emit(3, 1, [x, y + 1, z], [0, 4, 0], { spread: 2, life: 1.3, size: .05 }); } }
      // Огонь лижет борт тому, кто встал в пятно
      if (k > .3 && (f.tick = (f.tick || 0) - dt) <= 0) { f.tick = 1; for (const s of this.ships) if (s.alive && this.hullGap(s, f.x, f.z) < f.R - 1.5) { this.damage(s, 2.2, hostile(f.s.faction, s.faction) ? f.s : null, [0, 1, 0], [0, 0, 1], .06); s.rig = Math.max(.08, s.rig - .006); if (s.isPlayer && this.time > (this.burnT || 0)) { this.burnT = this.time + 9; this.msg(tr('Вокруг горит вода: уводите корабль из огня'), 'bad'); } } }
    }
    this.fires = this.fires.filter(f => f.t < f.T);
  },
  blast(k) {
    const { x, z } = k, y = World.wave(x, z, this.time), q = [x, y + .5, z], cd = V3.len(V3.sub(q, this.cam.pos)), p = this.player, pd = Math.hypot(x - p.x, z - p.z);
    // Вспышка, столб воды, брызги, дым, обломки
    Render.emit(1, 46, q, [0, 7, 0], { spread: 10, life: .5, size: 3.4, r: 1.5 }); Render.emit(3, 70, q, [0, 13, 0], { spread: 15, life: 1.7, size: .08 });
    Render.emit(10, 150, q, [0, 25, 0], { spread: 2.4, life: 3.8, size: 2.3, r: 1.8, along: 1 }); Render.emit(10, 80, q, [0, 23, 0], { spread: 4, life: 4, size: 1.9, r: 1.6 }); Render.emit(10, 70, q, [0, 12, 0], { spread: 8, life: 2.6, size: 2.6, r: 2.5, along: 1 }); Render.emit(2, 240, q, [0, 21, 0], { spread: 8.5, life: 3.6, size: .22, r: 1.5, along: 1 });
    Render.emit(5, 34, [x, y + .8, z], [0, 1.5, 0], { spread: 15, life: 2.6, size: 3.2, r: 3 }); Render.emit(6, 26, [x, y + 5, z], [0, 7, 0], { spread: 6, life: 4.5, size: 3.2, r: 3 }); Render.emit(4, 30, q, [0, 15, 0], { spread: 9, life: 3.4, size: .2 });
    Render.stamp(x, z, 11, 11, 0, 1, 1); Sound.play('blast', cd * .7); this.waves.push({ x, z, t: 0, a: rnd(TAU) }); this.fires.push({ x, z, s: k.s, t: 0, T: rnd(15, 20), r: rnd(8, 11) }); if (this.fires.length > 12) this.fires.shift(); this.shake = Math.min(1, this.shake + .9 * clamp(1 - pd / 230, 0, 1));
    for (const o of this.kegs) if (o.wet && o.hot === null && Math.hypot(o.x - x, o.z - z) < 24) o.hot = rnd(.15, .45);
    for (const s of this.ships) {
      if (s.dead || s.sinkT > 5) continue; const g = this.hullGap(s, x, z); if (g > KEG.R) continue; const n = clamp(1 - Math.max(0, g - 7) / (KEG.R - 7), 0, 1), dx = s.x - x, dz = s.z - z, l = Math.hypot(dx, dz) || 1, dir = [dx / l, 0, dz / l], by = hostile(k.fac, s.faction) && s !== k.s ? k.s : null, was = s.alive;
      s.px += dir[0] * 9 * n * 20 / s.cls.L; s.pz += dir[2] * 9 * n * 20 / s.cls.L; s.kickV += Math.sign(dx * s.port[0] + dz * s.port[1]) * -.55 * n * Math.sqrt(20 / s.cls.L); if (!was) continue;
      if (n > .3) { const L = M4.local(s.matrix, [x, y + 1.2, z]); L[2] = clamp(L[2], -s.cls.L * .42, s.cls.L * .42); const w = s.world([Math.sign(L[0]) * s.cls.B * .45, 1.3, L[2]]); this.impact(s, L, w, dir, 1.7); if (n > .7) this.impact(s, [L[0], 1, clamp(L[2] + rnd(-4, 4), -s.cls.L * .42, s.cls.L * .42)], w, dir, 1.2); if (s.isPlayer) this.hurt = .4; }
      this.ripped(s, by, .16 * n); this.damage(s, KEG.dmg * n * rnd(.85, 1.15) * (s.isPlayer ? .6 : s.faction === 'player' ? .7 : 1), by, [0, 1.5, 0], dir, .9);
      if (n < .2) continue; if (s.isPlayer) this.msg(tr('Нас накрыло взрывом бочки!'), 'bad'); else if (was && !s.alive && !by) { if (s.faction === 'player') this.msg(tr`«${s.name}» погиб от взрыва бочки`, 'bad'); } else if (s.alive && k.fac === 'player') this.msg(tr`Бочка рванула у борта «${s.name}»`, by ? 'good' : 'bad');
    }
  },
  kegInstances(I, t) {
    for (const k of this.kegs) { const w = World.wave(k.x, k.z, t), u = Math.min(1, k.t / .55); I.keg.push(k.x, lerp(k.h, w - .05, u * u), k.z, 1, k.yaw + t * .12, Math.sin(t * 1.3 + k.yaw) * .13 + (1 - u) * 1.4, 0, 1, 1, 1, 1, 0); }
  },
  // Для шейдера воды: шесть ближайших к камере горящих пятен
  fireU() { const c = this.cam.pos, F = this.fires.filter(f => f.k > .01).sort((a, b) => Math.hypot(a.x - c[0], a.z - c[2]) - Math.hypot(b.x - c[0], b.z - c[2])).slice(0, 6), a = new Float32Array(24); F.forEach((f, i) => a.set([f.x, f.z, f.R, f.k], i * 4)); return { uFires: a, uFireN: F.length }; },
});
