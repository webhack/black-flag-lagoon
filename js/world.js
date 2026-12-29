'use strict';
// ───────────────────────── Волны Герстнера: единые параметры для CPU и GPU ─────────────────────────
// [направление°, длина волны м, крутизна]. GLSL-константы генерируются из этого же массива (см. shaders.js),
// поэтому корабли качаются ровно на тех волнах, которые нарисованы.
const WAVES = [[20, 78, .062], [-14, 51, .066], [48, 33, .068], [-38, 20.5, .064], [66, 12.7, .056], [5, 7.9, .046]].map(([deg, len, steep]) => {
  const k = TAU / len, a = deg * Math.PI / 180;
  return { dx: Math.sin(a), dz: Math.cos(a), k, amp: steep / k, w: Math.sqrt(9.81 * k), len };
});

const WORLD = 3072, HN = 1024, CELL = WORLD / HN, DEEP = -42, CHUNK = 64;

const World = {
  sea: 1, H: null, islands: [], chunks: [], ports: [],

  // Процедурный рельеф: острова → domain warping → гребневый fBm → капельная гидроэрозия
  // Считается порциями с паузами, чтобы страница отвечала и на медленном процессоре
  async generate(seed) {
    const rng = makeRng(seed), noise = makeNoise(rng), H = this.H = new Float32Array(HN * HN);
    this.islands = [];
    for (let tries = 0; tries < 900 && this.islands.length < 11; tries++) {
      const r = lerp(120, 310, Math.pow(rng(), 1.3)), x = lerp(-1180, 1180, rng()), z = lerp(-1180, 1180, rng());
      if (Math.hypot(x, z) < r + 210) continue;
      if (this.islands.some(i => Math.hypot(i.x - x, i.z - z) < i.r + r + 80)) continue;
      const a = rng() * TAU;
      this.islands.push({ x, z, r, ca: Math.cos(a), sa: Math.sin(a), el: lerp(.72, 1, rng()), peak: r * lerp(.14, .46, rng()) });
    }
    for (let j = 0; j < HN; j++) { if (j % 64 === 63) await pause(0); for (let i = 0; i < HN; i++) {
      const x = (i + .5) * CELL - WORLD / 2, z = (j + .5) * CELL - WORLD / 2;
      let near = false;
      for (const s of this.islands) if (Math.abs(x - s.x) < s.r * 1.6 && Math.abs(z - s.z) < s.r * 1.6) { near = true; break; }
      if (!near) { H[j * HN + i] = DEEP; continue; }
      const wx = x + 95 * noise.fbm(x * .0055, z * .0055, 4), wz = z + 95 * noise.fbm(x * .0055 + 40, z * .0055 - 70, 4);
      let m = 0, peak = 0;
      for (const s of this.islands) {
        const dx = wx - s.x, dz = wz - s.z, u = (dx * s.ca + dz * s.sa), v = (-dx * s.sa + dz * s.ca) / s.el;
        const d = 1 - Math.hypot(u, v) / s.r; if (d > m) { m = d; peak = s.peak; }
      }
      // Профиль: свал глубин → мелкая лагуна → пляж → горы
      let h = m < .16 ? lerp(DEEP, -6, smooth(0, .16, m)) : lerp(-6, 2.6, smooth(.13, .36, m));
      const inland = smooth(.3, .74, m);
      if (inland > 0) {
        const ridge = noise.ridge(x * .0062, z * .0062, 6);
        h += inland * (5 + peak * (.1 + 1.15 * ridge * ridge) * (.3 + .7 * inland) * (.72 + .28 * smooth(.55, 1, m))) + inland * 7 * noise.fbm(x * .02, z * .02, 4);
      }
      if (m > .02) h += .9 * noise.fbm(x * .03, z * .03, 3) * smooth(.02, .2, m);
      H[j * HN + i] = h;
    } }
    for (let k = 0; k < 9; k++) { this.erode(rng, 10000); await pause(0); }
    this.harbours(); await pause(0);
    this.build(noise, rng);
  },

  erode(rng, drops) {
    const H = this.H, R = 3, brush = [];
    let ws = 0;
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const w = R - Math.hypot(x, y); if (w > 0) { brush.push([y * HN + x, w]); ws += w; } }
    for (const b of brush) b[1] /= ws;
    for (let n = 0; n < drops; n++) {
      const s = this.islands[rng() * this.islands.length | 0], a = rng() * TAU, q = Math.sqrt(rng()) * s.r;
      let px = (s.x + Math.cos(a) * q + WORLD / 2) / CELL, py = (s.z + Math.sin(a) * q + WORLD / 2) / CELL;
      let dx = 0, dy = 0, vel = 1, water = 1, sed = 0;
      for (let t = 0; t < 36; t++) {
        const ix = px | 0, iy = py | 0;
        if (ix < R + 1 || iy < R + 1 || ix > HN - R - 3 || iy > HN - R - 3) break;
        const fx = px - ix, fy = py - iy, o = iy * HN + ix, a0 = H[o], b = H[o + 1], c = H[o + HN], d = H[o + HN + 1];
        const h0 = a0 * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
        if (h0 < .5) break;
        const gx = (b - a0) * (1 - fy) + (d - c) * fy, gy = (c - a0) * (1 - fx) + (d - b) * fx;
        dx = dx * .06 - gx * .94; dy = dy * .06 - gy * .94;
        const l = Math.hypot(dx, dy); if (l < 1e-5) break;
        dx /= l; dy /= l; px += dx; py += dy;
        const jx = px | 0, jy = py | 0, gx2 = px - jx, gy2 = py - jy, o2 = jy * HN + jx;
        const h1 = H[o2] * (1 - gx2) * (1 - gy2) + H[o2 + 1] * gx2 * (1 - gy2) + H[o2 + HN] * (1 - gx2) * gy2 + H[o2 + HN + 1] * gx2 * gy2;
        const dh = h1 - h0, cap = Math.max(-dh, .02) * vel * water * 3;
        if (sed > cap || dh > 0) {
          const dep = dh > 0 ? Math.min(dh, sed) : (sed - cap) * .3; sed -= dep;
          H[o] += dep * (1 - fx) * (1 - fy); H[o + 1] += dep * fx * (1 - fy); H[o + HN] += dep * (1 - fx) * fy; H[o + HN + 1] += dep * fx * fy;
        } else {
          const er = Math.min((cap - sed) * .3, -dh);
          for (const b2 of brush) H[o + b2[0]] -= er * b2[1];
          sed += er;
        }
        vel = Math.sqrt(Math.max(0, vel * vel - dh * 4)); water *= .985;
      }
    }
  },

  // Порты: на каждом острове ищем пологий берег с открытой водой, затем выравниваем площадку и углубляем бухту
  harbours() {
    const H = this.H, cand = []; this.ports = [];
    for (const s of this.islands) {
      let best = null;
      for (let i = 0; i < 72; i++) {
        const a = i / 72 * TAU, fx = Math.sin(a), fz = Math.cos(a); let r = s.r * 1.5; while (r > 20 && this.height(s.x + fx * r, s.z + fz * r) < .5) r -= 3; if (r <= 20) continue;
        const x = s.x + fx * r, z = s.z + fz * r; if (Math.max(Math.abs(x + fx * 60), Math.abs(z + fz * 60)) > 1280) continue; let c = 0;
        for (const u of [-36, -18, 0, 18, 36]) { const at = v => this.height(x + fz * u + fx * v, z - fx * u + fz * v); for (const v of [-46, -32, -18, -8]) { const h = at(v); c += h < 0 ? 6 - h * .5 : Math.max(0, h - 6) * .6; } for (const v of [25, 60, 110, 180, 250]) { const h = at(v); if (h > -7) c += v > 100 ? 14 : (h + 9) * .6; } }
        if (!best || c < best.c) best = { x, z, yaw: a, fx, fz, c };
      }
      if (best) cand.push(best);
    }
    // Первый — ближайший к старту, остальные как можно дальше друг от друга
    while (cand.length && this.ports.length < 6) {
      const score = q => (this.ports.length ? Math.min(...this.ports.map(p => Math.hypot(p.x - q.x, p.z - q.z))) : -Math.hypot(q.x, q.z)) - q.c * 4; cand.sort((a, b) => score(b) - score(a)); this.ports.push(cand.shift());
    }
    this.ports.forEach((q, i) => { q.name = Ports.names[i]; q.foe = i % 2 === 1; }); // пиратские и чужие города чередуются
    for (const q of this.ports) {
      const R = 215, i0 = Math.max(0, Math.floor((q.x - R + WORLD / 2) / CELL)), i1 = Math.min(HN - 1, Math.ceil((q.x + R + WORLD / 2) / CELL)), j0 = Math.max(0, Math.floor((q.z - R + WORLD / 2) / CELL)), j1 = Math.min(HN - 1, Math.ceil((q.z + R + WORLD / 2) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const [u0, v] = Ports.toLocal(q, (i + .5) * CELL - WORLD / 2, (j + .5) * CELL - WORLD / 2), u = Math.abs(u0), o = j * HN + i, h = H[o]; if (v < -82 || v > 205) continue;
        if (v < -5) H[o] = lerp(h, 2.65 + Math.max(0, -v - 8) * .045, (1 - smooth(37, 62, u)) * smooth(-80, -48, v));
        else { const s = lerp(2.65, -9.5, smooth(-5, 15, v)); H[o] = lerp(h, v < 2 ? s : Math.min(h, s), (1 - smooth(38 + Math.max(0, v) * .2, 64 + Math.max(0, v) * .25, u)) * (1 - smooth(150, 205, v))); }
      }
    }
  },
  // Высота для рулевых: причал считается сушей
  bar(x, z) { for (const q of this.ports) if (Math.abs(x - q.x) < 75 && Math.abs(z - q.z) < 75) { const [u, v] = Ports.toLocal(q, x, z); if (Math.abs(u) < 8 && v > -6 && v < 55) return 3; } return this.height(x, z); },

  build(noise, rng) {
    const H = this.H, tex = this.texData = new Float32Array(HN * HN * 4);
    const at = (i, j) => H[clamp(j, 0, HN - 1) * HN + clamp(i, 0, HN - 1)];
    for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) {
      const o = j * HN + i, h = H[o];
      const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * CELL), gz = (at(i, j + 1) - at(i, j - 1)) / (2 * CELL), l = Math.hypot(gx, 1, gz);
      let ao = 1;
      if (h > -4) { const avg = (at(i + 4, j) + at(i - 4, j) + at(i, j + 4) + at(i, j - 4) + at(i + 3, j + 3) + at(i - 3, j - 3) + at(i + 3, j - 3) + at(i - 3, j + 3)) / 8; ao = clamp(1 + (h - avg) * .09, .35, 1); }
      tex[o * 4] = h; tex[o * 4 + 1] = -gx / l; tex[o * 4 + 2] = -gz / l; tex[o * 4 + 3] = ao;
    }
    // Чанки: глубоководные отбрасываем
    this.chunks = [];
    for (let cj = 0; cj < HN / CHUNK; cj++) for (let ci = 0; ci < HN / CHUNK; ci++) {
      let lo = 1e9, hi = -1e9;
      for (let j = 0; j <= CHUNK; j++) for (let i = 0; i <= CHUNK; i++) { const h = at(ci * CHUNK + i, cj * CHUNK + j); if (h < lo) lo = h; if (h > hi) hi = h; }
      if (hi < -20) continue;
      const S = CHUNK * CELL, x = (ci + .5) * S - WORLD / 2, z = (cj + .5) * S - WORLD / 2;
      const c = { ox: ci * CHUNK, oz: cj * CHUNK, x, y: (lo + hi) / 2, z, r: Math.hypot(S * .72, (hi - lo) / 2), hi, palms: [], bushes: [] };
      if (hi > 2) for (let n = 0; n < 1000; n++) {
        const px = x + (rng() - .5) * S, pz = z + (rng() - .5) * S, h = this.height(px, pz);
        if (h < 1.9 || h > 62 || this.ports.some(q => { const [u, v] = Ports.toLocal(q, px, pz); return Math.abs(u) < 39 && v > -47 && v < 20; })) continue;
        const ny = this.slope(px, pz), den = noise.fbm(px * .018, pz * .018, 3) + (h < 12 ? .1 : 0);
        const tint = [lerp(.75, 1.2, rng()), lerp(.8, 1.1, rng()), lerp(.7, 1, rng())];
        if (ny > .8 && den > .02 && h < 40 && rng() < .3) c.palms.push(px, h - .3, pz, lerp(.75, 1.35, rng()), rng() * TAU, 0, rng() * TAU, 1, ...tint, 0);
        else if (ny > .72 && h > 3 && den > -.12 && rng() < .75) c.bushes.push(px, h - .15, pz, lerp(.7, 1.9, rng()), rng() * TAU, 0, rng() * TAU, 1, ...tint, 0);
      }
      this.chunks.push(c);
    }
  },

  height(x, z) {
    const H = this.H, u = clamp((x + WORLD / 2) / CELL - .5, 0, HN - 1.001), v = clamp((z + WORLD / 2) / CELL - .5, 0, HN - 1.001);
    const i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * HN + i;
    return (H[o] * (1 - a) + H[o + 1] * a) * (1 - b) + (H[o + HN] * (1 - a) + H[o + HN + 1] * a) * b;
  },
  grad(x, z) { return [(this.height(x + 4, z) - this.height(x - 4, z)) / 8, (this.height(x, z + 4) - this.height(x, z - 4)) / 8]; },
  slope(x, z) { const g = this.grad(x, z); return 1 / Math.hypot(g[0], 1, g[1]); },

  // Высота воды в мировой точке: обращаем горизонтальное смещение Герстнера итерациями
  wave(x, z, t) {
    const att = clamp(-this.height(x, z) / 14, .1, 1) * this.sea;
    let px = x, pz = z, y = 0;
    for (let it = 0; it < 3; it++) {
      let ox = 0, oz = 0; y = 0;
      for (const w of WAVES) { const f = w.k * (w.dx * px + w.dz * pz) - w.w * t, a = w.amp * att, c = Math.cos(f); ox += w.dx * a * c; oz += w.dz * a * c; y += a * Math.sin(f); }
      px = x - ox; pz = z - oz;
    }
    return y;
  },

  // Большая карта: пергамент, отмывка рельефа и береговая линия
  chart() {
    const n = HN, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), H = this.H, D = im.data;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const o = j * n + i, h = H[o], r = H[j * n + Math.min(n - 1, i + 1)], b = H[Math.min(n - 1, j + 1) * n + i], k = o * 4, gr = ((Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1) * 5; let q;
      if (h > 0) { const s = clamp(1 + (h - r) * .09 + (h - b) * .09, .55, 1.35), m = clamp(h / 70, 0, 1); q = [lerp(196, 150, m) * s, lerp(172, 120, m) * s, lerp(112, 84, m) * s]; }
      else { const w = clamp(1 + h / 26, 0, 1); q = [lerp(206, 160, w), lerp(192, 176, w), lerp(156, 156, w)]; }
      if ((h > 0) !== (r > 0) || (h > 0) !== (b > 0)) q = [66, 44, 26]; for (let e = 0; e < 3; e++) D[k + e] = q[e] + gr; D[k + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  },
  minimap() {
    const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d'), im = g.createImageData(n, n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const o = (j * 2 * HN + i * 2), h = this.H[o], s = clamp(1 + (h - this.H[Math.min(o + 2, HN * HN - 1)]) * .12, .6, 1.4);
      const k = (j * n + i) * 4;
      const col = h > 28 ? [138, 126, 108] : h > 4 ? [92, 116, 66] : h > 0 ? [214, 192, 142] : h > -7 ? [70, 140, 146] : [22, 58, 76];
      for (let q = 0; q < 3; q++) im.data[k + q] = col[q] * (h > 0 ? s : 1);
      im.data[k + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  },
};

// Прозрачность атмосферы до Солнца — цвет прямого света (та же модель, что в шейдере неба)
function sunTransmittance(dir) {
  const RG = 6360, RT = 6460, ro = [0, RG + .05, 0], b = ro[1] * dir[1], c = (ro[1] - RT) * (ro[1] + RT);
  const tm = -b + Math.sqrt(b * b - c), N = 40; let r = 0, m = 0, o = 0;
  for (let i = 0; i < N; i++) {
    const t = Math.pow((i + .5) / N, 2) * tm, dt = tm * (Math.pow((i + 1) / N, 2) - Math.pow(i / N, 2));
    const h = Math.max(0, Math.hypot(dir[0] * t, ro[1] + dir[1] * t, dir[2] * t) - RG);
    r += Math.exp(-h / 8) * dt; m += Math.exp(-h / 1.2) * dt; o += Math.max(0, 1 - Math.abs(h - 25) / 15) * dt;
  }
  return [[5.802e-3, .65e-3], [13.558e-3, 1.881e-3], [33.1e-3, .085e-3]].map(([br, bo]) => Math.exp(-(br * r + 4.4e-3 * 1.4 * m + bo * o)));
}
