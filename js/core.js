'use strict';
// ───────────────────────── Математика, шум, обёртки над WebGL2 ─────────────────────────
const TAU = Math.PI * 2;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];

const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
};

// Матрицы 4×4, column-major
const M4 = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  persp(fov, asp, n, f) {
    const t = 1 / Math.tan(fov / 2), o = new Float32Array(16);
    o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
    return o;
  },
  ortho(r, t, n, f) {
    const o = new Float32Array(16);
    o[0] = 1 / r; o[5] = 1 / t; o[10] = -2 / (f - n); o[14] = -(f + n) / (f - n); o[15] = 1;
    return o;
  },
  lookAt(e, c, up) {
    const z = V3.norm(V3.sub(e, c)), x = V3.norm(V3.cross(up, z)), y = V3.cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -V3.dot(x, e), -V3.dot(y, e), -V3.dot(z, e), 1]);
  },
  // R = Ry(yaw)·Rx(pitch)·Rz(roll); +Z — нос корабля, +X — левый борт
  pose(x, y, z, yaw, pitch, roll) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    const R = (a, b, c) => [cy * a + sy * c, b, -sy * a + cy * c];
    const X = R(cr, cp * sr, sp * sr), Y = R(-sr, cp * cr, sp * cr), Z = R(0, -sp, cp);
    return new Float32Array([...X, 0, ...Y, 0, ...Z, 0, x, y, z, 1]);
  },
  pt(m, p) {
    return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
      m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
      m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
  },
  // Мир → координаты корабля (матрица ортонормирована)
  local(m, p) { const x = p[0] - m[12], y = p[1] - m[13], z = p[2] - m[14]; return [m[0] * x + m[1] * y + m[2] * z, m[4] * x + m[5] * y + m[6] * z, m[8] * x + m[9] * y + m[10] * z]; },
  proj(m, p) {
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, w];
  },
  // Плоскости пирамиды видимости
  planes(m) {
    const out = [];
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
      const a = m[3] + s * m[i], b = m[7] + s * m[4 + i], c = m[11] + s * m[8 + i], d = m[15] + s * m[12 + i];
      const l = Math.hypot(a, b, c); out.push([a / l, b / l, c / l, d / l]);
    }
    return out;
  },
  sphereIn(pl, x, y, z, r) {
    for (const p of pl) if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return false;
    return true;
  },
};

function makeRng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// Градиентный 2D-шум (примерно −1…1)
function makeNoise(rng) {
  const P = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256);
  for (let i = 0; i < 256; i++) { P[i] = i; const a = rng() * TAU; GX[i] = Math.cos(a); GY[i] = Math.sin(a); }
  for (let i = 255; i > 0; i--) { const j = rng() * (i + 1) | 0, t = P[i]; P[i] = P[j]; P[j] = t; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const n = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, X = xi & 255, Y = yi & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = P[P[X] + Y], b = P[P[X + 1] + Y], c = P[P[X] + Y + 1], d = P[P[X + 1] + Y + 1];
    const n0 = GX[a] * fx + GY[a] * fy, n1 = GX[b] * (fx - 1) + GY[b] * fy;
    const n2 = GX[c] * fx + GY[c] * (fy - 1), n3 = GX[d] * (fx - 1) + GY[d] * (fy - 1);
    return 1.5 * (n0 + (n1 - n0) * u + (n2 + (n3 - n2) * u - n0 - (n1 - n0) * u) * v);
  };
  n.fbm = (x, y, o) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * n(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= .5; } return s; };
  n.ridge = (x, y, o) => { let s = 0, a = .55, w = 1; for (let i = 0; i < o; i++) { let r = 1 - Math.abs(n(x, y)); r *= r * w; w = clamp(r * 1.6, 0, 1); s += a * r; x = x * 2.07 + 31.7; y = y * 2.07 + 11.3; a *= .5; } return s; };
  return n;
}

// ───────────────────────── WebGL ─────────────────────────
let gl = null;
const pause = ms => new Promise(r => setTimeout(r, ms));
// Дождаться, пока видеокарта выполнит всё отправленное: тоже без остановки страницы
async function gpuIdle() { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (!s) return; for (;;) { const r = gl.clientWaitSync(s, 0, 0); if (r !== gl.TIMEOUT_EXPIRED) break; await pause(4); } gl.deleteSync(s); }

// Компиляция идёт в фоне: конструктор только запускает её, результат забирает finish(), когда ready.
// Любой запрос статуса раньше времени останавливает страницу, пока драйвер не закончит, — так браузер решает, что она зависла
class Program {
  constructor(name, vs, fs, tf) {
    this.name = name; this.p = gl.createProgram(); this.t0 = performance.now(); this.ms = 0;
    this.sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(this.p, s); return [type, src, s]; });
    if (tf) gl.transformFeedbackVaryings(this.p, tf, gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(this.p);
  }
  get ready() { return !Program.par || gl.getProgramParameter(this.p, Program.par.COMPLETION_STATUS_KHR) !== false; }
  finish() {
    const name = this.name; this.ms = performance.now() - this.t0;
    if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) {
      if (gl.isContextLost()) throw new Error(tr('Потерян контекст WebGL. Обновите страницу.'));
      for (const [type, src, s] of this.sh) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s) || '', ln = +(/0:(\d+)/.exec(log) || [])[1];
        const ctx = src.split('\n').slice(Math.max(0, ln - 2), ln + 1).join('\n');
        throw new Error(`Shader ${name} (${type === gl.VERTEX_SHADER ? 'VS' : 'FS'}):\n${log}\n${ctx}`);
      }
      throw new Error(`Link ${name}: ` + gl.getProgramInfoLog(this.p));
    }
    for (const [, , s] of this.sh) gl.deleteShader(s); this.sh = null;
    this.u = {}; let unit = 0;
    gl.useProgram(this.p);
    const n = gl.getProgramParameter(this.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(this.p, i), loc = gl.getUniformLocation(this.p, a.name);
      const e = { loc, type: a.type, unit: -1 };
      if ([gl.SAMPLER_2D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW].includes(a.type)) { e.unit = unit++; gl.uniform1i(loc, e.unit); }
      this.u[a.name.replace('[0]', '')] = e;
    }
  }
  // Дождаться всех программ, не блокируя страницу
  static async all(list, step) {
    const left = new Set(list); while (left.size) { for (const p of left) if (p.ready) { p.finish(); left.delete(p); if (step) step(1 - left.size / list.length); if (!Program.par) break; } await pause(12); }
  }
  use(vals) { gl.useProgram(this.p); return vals ? this.set(vals) : this; }
  set(vals) {
    for (const k in vals) {
      const e = this.u[k]; if (!e) continue;
      const v = vals[k];
      if (e.unit >= 0) { gl.activeTexture(gl.TEXTURE0 + e.unit); gl.bindTexture(v.target, v.t); continue; }
      switch (e.type) {
        case gl.FLOAT: gl.uniform1f(e.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2f(e.loc, v[0], v[1]); break;
        case gl.FLOAT_VEC3: gl.uniform3f(e.loc, v[0], v[1], v[2]); break;
        case gl.FLOAT_VEC4: if (v.length > 4) gl.uniform4fv(e.loc, v); else gl.uniform4f(e.loc, v[0], v[1], v[2], v[3]); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(e.loc, false, v); break;
        default: gl.uniform1i(e.loc, v);
      }
    }
    return this;
  }
}

function makeTex(w, h, o = {}) {
  const target = o.layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, t = gl.createTexture();
  const levels = o.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, f = o.format || gl.RGBA16F;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(target, t);
  if (o.layers) gl.texStorage3D(target, levels, f, w, h, o.layers); else gl.texStorage2D(target, levels, f, w, h);
  const wrap = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE, flt = o.nearest ? gl.NEAREST : gl.LINEAR;
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, o.repeatS ? gl.REPEAT : wrap);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, flt);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : flt);
  if (o.compare) { gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  if (o.aniso) { const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(target, e.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
  return { t, target, w, h };
}
const genMips = x => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(x.target, x.t); gl.generateMipmap(x.target); };

function makeFbo(color, depth, layer) {
  const f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  if (color) {
    if (layer !== undefined) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, color.t, 0, layer);
    else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color.t, 0);
  } else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
  if (depth) {
    if (depth.rb) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth.rb);
    else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.t, 0);
  }
  const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (s !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Framebuffer incomplete: 0x' + s.toString(16));
  return f;
}
function makeRb(w, h, format, samples) {
  const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
  if (samples) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
  else gl.renderbufferStorage(gl.RENDERBUFFER, format, w, h);
  return { rb };
}
function makeBuf(data, target, usage) {
  const b = gl.createBuffer(); gl.bindBuffer(target || gl.ARRAY_BUFFER, b);
  gl.bufferData(target || gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW); return b;
}
