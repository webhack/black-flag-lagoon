'use strict';
// ───────────────────────── Рендер ─────────────────────────
const STRIDE = 14 * 4, ISTRIDE = 48, PMAX = 32768, SHN = 2048;
const NOAIM = { uAimS: [0, 0, 1, 0], uAimT: [0, 0, 1, 1], uAimC: [0, 0, 0, 0], uAimK: [0, 0, 0, 0] };

const Render = {
  quality: 1, scale: 1, msaa: 4, soft: false, expo: .4, hurt: 0, sun: [0, 1, 0], sunCol: [1, 1, 1], pcur: 0, phead: 0, ppend: [], stamps: [], foamC: [0, 0], shKey: '',

  // Первая половина: контекст и запуск фоновой компиляции. Вторая — prepare
  init(canvas) {
    this.canvas = canvas;
    gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error(tr('Браузер не поддерживает WebGL2.'));
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error(tr('Видеокарта не поддерживает рендер в HDR-текстуры (EXT_color_buffer_float).'));
    gl.getExtension('OES_texture_float_linear'); Program.par = gl.getExtension('KHR_parallel_shader_compile');
    const dbg = gl.getExtension('WEBGL_debug_renderer_info'); this.gpu = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); this.soft = /swiftshader|llvmpipe|softpipe|basic render|software/i.test(this.gpu);
    const S = SHADERS, full = HEAD + S.fullVS, P = this.P = {}, pg = (n, v, f, tf) => P[n] = new Program(n, v, f, tf);
    for (let l = 0; l < 8; l++) for (const n of ['matHgt', 'matAlb']) pg(n + l, full, HEAD + `const int uLayer=${l};\n` + S[n]);
    for (const n of ['matNor', 'noise', 'ripple', 'sky', 'terrShadow', 'skyDraw', 'foamUpd', 'down', 'up', 'post']) pg(n, full, HEAD + S[n]);
    pg('terr', HEAD + S.terrVS, HEAD + S.terrFS);
    pg('ship', HEAD + S.solidVS, HEAD + '#define SHIP\n' + S.solidFS);
    pg('human', HEAD + '#define HUMAN\n' + S.solidVS, HEAD + S.solidFS); pg('humanD', HEAD + '#define HUMAN\n' + S.solidVS, HEAD + S.depthFS);
    pg('inst', HEAD + '#define INST\n' + S.solidVS, HEAD + S.solidFS);
    pg('shipD', HEAD + S.solidVS, HEAD + S.depthFS);
    pg('instD', HEAD + '#define INST\n' + S.solidVS, HEAD + S.depthFS);
    pg('water', HEAD + S.waterVS, HEAD + S.waterFS);
    pg('foam', HEAD + S.foamVS, HEAD + S.foamFS);
    pg('partUpd', HEAD + S.partUpdVS, HEAD + S.depthFS, ['oP', 'oV', 'oD']);
    pg('part', HEAD + S.partVS, HEAD + S.partFS);
    this.empty = gl.createVertexArray();
  },
  async prepare(step) {
    const P = this.P; await Program.all(Object.values(P), step);
    const T = this.T = {};
    T.alb = makeTex(1024, 1024, { layers: 8, format: gl.RGBA8, mips: true, repeat: true, aniso: true });
    T.nor = makeTex(1024, 1024, { layers: 8, format: gl.RGBA8, mips: true, repeat: true, aniso: true });
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const hg = makeTex(1024, 1024, { format: gl.R32F, nearest: true }), fh = makeFbo(hg), tmp = [fh];
    for (let l = 0; l < 8; l++) {
      const fa = makeFbo(T.alb, null, l), fn = makeFbo(T.nor, null, l); tmp.push(fa, fn);
      this.pass(fh, 1024, 1024, 'matHgt' + l); this.pass(fa, 1024, 1024, 'matAlb' + l, { uHgt: hg }); this.pass(fn, 1024, 1024, 'matNor', { uHgt: hg, uLayer: l }); await gpuIdle();
    }
    for (const f of tmp) gl.deleteFramebuffer(f); gl.deleteTexture(hg.t); for (let l = 0; l < 8; l++) for (const n of ['matHgt', 'matAlb']) { gl.deleteProgram(P[n + l].p); delete P[n + l]; }
    T.noise = makeTex(512, 512, { format: gl.RGBA8, mips: true, repeat: true, aniso: true }); this.pass(makeFbo(T.noise), 512, 512, 'noise');
    T.ripple = makeTex(512, 512, { mips: true, repeat: true, aniso: true }); this.pass(makeFbo(T.ripple), 512, 512, 'ripple');
    genMips(T.alb); genMips(T.nor); genMips(T.noise); genMips(T.ripple);
    T.sky = makeTex(256, 128, { mips: true, repeatS: true }); this.fSky = makeFbo(T.sky);
    T.shH = makeTex(512, 512); this.fShH = makeFbo(T.shH);
    T.shadow = makeTex(SHN, SHN, { format: gl.DEPTH_COMPONENT24, compare: true }); this.fShadow = makeFbo(null, T.shadow);
    T.foam = [makeTex(1024, 1024), makeTex(1024, 1024)]; this.fFoam = T.foam.map(t => makeFbo(t));
    for (const f of this.fFoam) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    this.fi = 0;

    this.initGrids(); this.initParticles();
    this.mesh = { man: this.upload(buildMan(), true), plank: this.upload(buildPlank(), true), ball: this.upload(buildBall(), true), crate: this.upload(buildCrate(), true), rope: this.upload(buildRope(), true), link: this.upload(buildLink(), true), harp: this.upload(buildHarpoon(), true), keg: this.upload(buildKeg(), true) };
    for (const k in SHIP_CLASSES) this.mesh[k] = this.upload(buildShip(SHIP_CLASSES[k]));
  },

  setWorld() {
    const t = this.T.height || (this.T.height = makeTex(HN, HN));
    gl.bindTexture(gl.TEXTURE_2D, t.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, HN, HN, gl.RGBA, gl.FLOAT, World.texData);
    const palm = buildPalm(), bush = buildBush(), pv = this.geo(palm), bv = this.geo(bush);
    for (const c of World.chunks) {
      c.pv = c.palms.length ? this.instVao(pv, makeBuf(new Float32Array(c.palms))) : null; c.pn = c.palms.length / 12;
      c.bv = c.bushes.length ? this.instVao(bv, makeBuf(new Float32Array(c.bushes))) : null; c.bn = c.bushes.length / 12;
    }
    const pg = this.geo(buildPort()); const at = (g, L, foe) => ({ v: this.instVao(g, makeBuf(new Float32Array(L.flatMap(q => [q.x, 0, q.z, 1, q.yaw, 0, 0, 1, 1, 1, 1, 0])))), count: g.count, n: L.length, foe }), foes = World.ports.filter(q => q.foe); this.portG = [at(pg, World.ports.filter(q => !q.foe), false), at(pg, foes, true), at(this.geo(buildFort()), foes, true)];
    this.palmN = pv.count; this.bushN = bv.count; this.shKey = '';
  },

  geo(b) { gl.bindVertexArray(null); return { vb: makeBuf(new Float32Array(b.v)), ib: makeBuf(new Uint32Array(b.i), gl.ELEMENT_ARRAY_BUFFER), count: b.i.length }; },
  vao(g) {
    const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, g.vb);
    [[3, 0], [3, 12], [3, 24], [4, 36], [1, 52]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE, o); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ib); return v;
  },
  instVao(g, ibuf) {
    const v = this.vao(g); gl.bindBuffer(gl.ARRAY_BUFFER, ibuf);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(5 + i); gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, ISTRIDE, i * 16); gl.vertexAttribDivisor(5 + i, 1); }
    gl.bindVertexArray(null); return v;
  },
  upload(b, inst) {
    const g = this.geo(b);
    if (!inst) { g.v = this.vao(g); gl.bindVertexArray(null); return g; }
    g.cap = 1024; g.ibuf = makeBuf(g.cap * ISTRIDE, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); g.v = this.instVao(g, g.ibuf); return g;
  },

  initGrids() {
    gl.bindVertexArray(null); this.lod = [1, 2, 4, 8].map(st => {
      const n = CHUNK / st, v = [], ix = [], W = n + 1;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) v.push(i * st, j * st, 0);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * W + i; ix.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
      // «Юбка» закрывает щели между уровнями детализации
      const edge = f => { const b = v.length / 3; for (let i = 0; i <= n; i++) { const [x, y] = f(i); v.push(x * st, y * st, 1); } for (let i = 0; i < n; i++) { const [x, y] = f(i), [x2, y2] = f(i + 1), a = y * W + x, c = y2 * W + x2; ix.push(a, b + i, c, c, b + i, b + i + 1); } };
      edge(i => [i, 0]); edge(i => [i, n]); edge(i => [0, i]); edge(i => [n, i]);
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); makeBuf(new Float32Array(v)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      makeBuf(new Uint16Array(ix), gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); return { vao, n: ix.length };
    });
    // Вода: радиальная сетка, шаг растёт с расстоянием
    const SEG = 256, v = [0, 0], ix = []; let r = 1.2, rings = 0;
    while (r < 9000) { for (let i = 0; i < SEG; i++) { const a = i / SEG * TAU; v.push(Math.cos(a) * r, Math.sin(a) * r); } r = r * 1.0246 + .06; rings++; }
    for (let i = 0; i < SEG; i++) ix.push(0, 1 + i, 1 + (i + 1) % SEG);
    for (let k = 0; k < rings - 1; k++) for (let i = 0; i < SEG; i++) { const a = 1 + k * SEG + i, b = 1 + k * SEG + (i + 1) % SEG; ix.push(a, a + SEG, b, b, a + SEG, b + SEG); }
    const w = gl.createVertexArray(); gl.bindVertexArray(w); makeBuf(new Float32Array(v)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    makeBuf(new Uint32Array(ix), gl.ELEMENT_ARRAY_BUFFER); this.ring = { vao: w, n: ix.length };
    // Штампы пены
    this.stampBuf = makeBuf(256 * 32, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); const f = this.stampVao = gl.createVertexArray(); gl.bindVertexArray(f);
    makeBuf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.stampBuf); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(1 + i); gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(1 + i, 1); }
    gl.bindVertexArray(null);
  },

  initParticles() {
    this.pbuf = [0, 1].map(() => makeBuf(new Float32Array(PMAX * 12), gl.ARRAY_BUFFER, gl.DYNAMIC_COPY));
    const mk = div => this.pbuf.map(b => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, div); } gl.bindVertexArray(null); return v; });
    this.pUpd = mk(0); this.pDraw = mk(1); this.tf = gl.createTransformFeedback();
  },

  // Испускание: CPU только задаёт начальные условия, дальше частица живёт на GPU
  emit(type, n, pos, vel, o = {}) {
    const sp = o.spread ?? 1, r = o.r ?? 0, life = o.life ?? 1, size = o.size ?? 1;
    n = Math.max(1, Math.round(n));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, z = Math.random() * 2 - 1, s = Math.sqrt(1 - z * z), q = Math.cbrt(Math.random()) * sp, k = o.along ? Math.random() : 1;
      this.ppend.push(pos[0] + rnd(-r, r), pos[1] + rnd(-r, r) * .5, pos[2] + rnd(-r, r), life * rnd(.6, 1.2), vel[0] * k + Math.cos(a) * s * q, vel[1] * k + z * q, vel[2] * k + Math.sin(a) * s * q, 0, type, size * rnd(.6, 1.4), Math.random(), 0);
      this.ppend[this.ppend.length - 5] = this.ppend[this.ppend.length - 9];
    }
  },
  stamp(x, z, w, l, yaw, k, type) { if (this.stamps.length < 256) this.stamps.push([x, z, w, l, yaw, k, type, 0]); },

  resize() {
    const c = this.canvas, dpr = Math.min(devicePixelRatio || 1, 2), W = Math.max(2, Math.round(c.clientWidth * dpr)), H = Math.max(2, Math.round(c.clientHeight * dpr));
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const w = Math.max(2, Math.round(W * this.scale)), h = Math.max(2, Math.round(H * this.scale));
    if (this.w === w && this.h === h && this.ms === this.msaa) return;
    this.w = w; this.h = h; this.ms = this.msaa; const T = this.T;
    for (const f of this.rtF || []) gl.deleteFramebuffer(f);
    for (const t of this.rtT || []) gl.deleteTexture(t.t);
    for (const r of this.rtR || []) gl.deleteRenderbuffer(r.rb);
    const smp = Math.min(this.msaa, gl.getParameter(gl.MAX_SAMPLES)), rc = makeRb(w, h, gl.RGBA16F, smp), rd = makeRb(w, h, gl.DEPTH_COMPONENT24, smp);
    this.fMain = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fMain);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rc.rb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rd.rb);
    T.scene = makeTex(w, h); this.fScene = makeFbo(T.scene);
    const rw = this.rw = Math.max(2, w >> 1), rh = this.rh = Math.max(2, h >> 1), rrd = makeRb(rw, rh, gl.DEPTH_COMPONENT24);
    T.refl = makeTex(rw, rh); this.fRefl = makeFbo(T.refl, rrd);
    this.bloom = []; let bw = w, bh = h;
    for (let i = 0; i < 6 && bw > 8 && bh > 8; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); const t = makeTex(bw, bh); this.bloom.push({ t, f: makeFbo(t) }); }
    this.rtF = [this.fMain, this.fScene, this.fRefl, ...this.bloom.map(b => b.f)]; this.rtT = [T.scene, T.refl, ...this.bloom.map(b => b.t)]; this.rtR = [rc, rd, rrd];
  },

  pass(fbo, w, h, prog, u) { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h); this.P[prog].use(u); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); },

  setSun(dir) {
    this.sun = dir; const t = sunTransmittance(dir), k = Weather.k, I = 22 * (1 - .52 * k); this.sunCol = t.map((x, i) => lerp(x, .55, k * .6) * 22 * .92 * (1 - .84 * k));
    this.expo = lerp(.62, .3, smooth(.03, .55, dir[1])) * (1 + .5 * k);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    this.pass(this.fSky, 256, 128, 'sky', { uSun: dir, uSunI: I, uSt: k }); genMips(this.T.sky);
    const key = dir.map(x => x.toFixed(2)).join();
    if (key !== this.shKey) { this.shKey = key; this.pass(this.fShH, 512, 512, 'terrShadow', { uHeight: this.T.height, uSun: dir }); }
  },

  // scene: { cam:{pos,look,fov}, time, dt, wind, focus, ships:[…], inst:{pirate:[],ball:[],crate:[],rope:[]} }
  frame(sc) {
    this.resize(); const T = this.T, P = this.P, cam = sc.cam;
    const fwd = V3.norm(V3.sub(cam.look, cam.pos)), right = V3.norm(V3.cross(fwd, [0, 1, 0])), up = V3.cross(right, fwd), asp = this.w / this.h, tf = Math.tan(cam.fov / 2);
    const view = M4.lookAt(cam.pos, cam.look, [0, 1, 0]), proj = M4.persp(cam.fov, asp, 1, 12000), VP = this.VP = M4.mul(proj, view);
    const mirror = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), VPm = M4.mul(VP, mirror);
    // Карта теней кораблей
    const sd = this.sun, R = 125, se = V3.add(sc.focus, V3.mul(sd, 260)); let lv = M4.lookAt(se, sc.focus, [0, 1, 0]);
    const px = 2 * R / SHN; lv[12] = Math.round(lv[12] / px) * px; lv[13] = Math.round(lv[13] / px) * px; const SVP = M4.mul(M4.ortho(R, R, 20, 520), lv);
    const G = { uTime: sc.time, uCam: cam.pos, uSun: sd, uSunCol: this.sunCol, uWind: sc.wind, uSky: T.sky, uNoise: T.noise, uHeight: T.height, uShadowH: T.shH, uShadow: T.shadow, uShadowVP: SVP, uExpo: this.expo, uSea: World.sea, uStorm: [Weather.k, Weather.flash], uBolt: Weather.bolt };
    this.G = G;

    // ── GPU-частицы: загрузка новых и шаг симуляции
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    if (this.ppend.length) {
      let d = new Float32Array(this.ppend); this.ppend.length = 0; if (d.length > PMAX * 12) d = d.subarray(0, PMAX * 12);
      const n = d.length / 12, a = Math.min(n, PMAX - this.phead); gl.bindBuffer(gl.ARRAY_BUFFER, this.pbuf[this.pcur]);
      gl.bufferSubData(gl.ARRAY_BUFFER, this.phead * 48, d.subarray(0, a * 12)); if (n > a) gl.bufferSubData(gl.ARRAY_BUFFER, 0, d.subarray(a * 12)); this.phead = (this.phead + n) % PMAX;
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }
    P.partUpd.use(G).set({ uDt: sc.dt }); gl.bindVertexArray(this.pUpd[this.pcur]); gl.enable(gl.RASTERIZER_DISCARD);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fSky);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.tf); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, this.pbuf[1 - this.pcur]);
    gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, PMAX); gl.endTransformFeedback();
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.disable(gl.RASTERIZER_DISCARD); this.pcur = 1 - this.pcur;

    // ── Карта пены (кильватер, всплески)
    const tx = .5, nc = [Math.round(sc.focus[0] / tx) * tx, Math.round(sc.focus[2] / tx) * tx], ni = 1 - this.fi;
    this.pass(this.fFoam[ni], 1024, 1024, 'foamUpd', { uPrev: T.foam[this.fi], uShift: [(nc[0] - this.foamC[0]) / 512, (nc[1] - this.foamC[1]) / 512], uDt: sc.dt }); this.fi = ni; this.foamC = nc;
    if (this.stamps.length) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.stampBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(this.stamps.flat())); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
      P.foam.use({ uFoamC: nc }); gl.bindVertexArray(this.stampVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.stamps.length); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); this.stamps.length = 0;
    }
    // ── Инстансы
    for (const k in sc.inst) {
      const g = this.mesh[k], a = sc.inst[k]; g.n = a.length / 12; if (!g.n) continue; gl.bindBuffer(gl.ARRAY_BUFFER, g.ibuf);
      if (g.n > g.cap) { g.cap = g.n * 2; gl.bufferData(gl.ARRAY_BUFFER, g.cap * ISTRIDE, gl.DYNAMIC_DRAW); } gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(a));
    }

    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fShadow); gl.viewport(0, 0, SHN, SHN); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
    this.objects(sc, SVP, G, 'D', 0); gl.disable(gl.POLYGON_OFFSET_FILL);

    // ── Планарное отражение (зеркальная камера, половинное разрешение)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fRefl); gl.viewport(0, 0, this.rw, this.rh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.terrain(VPm, G, 1, 1); this.objects(sc, VPm, G, '', 1);

    // ── Основной проход
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fMain); gl.viewport(0, 0, this.w, this.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.terrain(VP, G, 0, 0); this.objects(sc, VP, G, '', 0);
    gl.depthRange(1, 1); gl.depthMask(false); P.skyDraw.use(G).set({ uFwd: fwd, uRight: V3.mul(right, tf * asp), uUp: V3.mul(up, tf) }); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthRange(0, 1); gl.depthMask(true);
    this.resolve();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fMain);
    P.water.use(G).set({ uVP: VP, uRefl: T.refl, uScene: T.scene, uRipple: T.ripple, uFoam: T.foam[this.fi], uFoamC: this.foamC, uRes: [this.w, this.h], uRight: right, uFwd: fwd }).set(sc.aim || NOAIM).set(sc.fires);
    gl.bindVertexArray(this.ring.vao); gl.drawElements(gl.TRIANGLES, this.ring.n, gl.UNSIGNED_INT, 0);
    // ── Частицы
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    P.part.use(G).set({ uVP: VP, uRight: right, uUp: up }); gl.bindVertexArray(this.pDraw[this.pcur]); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, PMAX);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    this.resolve();

    // ── Bloom + ACES
    let src = T.scene; this.bloom.forEach((b, i) => { this.pass(b.f, b.t.w, b.t.h, 'down', { uTex: src, uPx: [.5 / src.w * (i ? 2 : 1), .5 / src.h * (i ? 2 : 1)], uFirst: i ? 0 : 1, uExpo: this.expo }); src = b.t; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.bloom.length - 1; i > 0; i--) { const a = this.bloom[i], b = this.bloom[i - 1]; this.pass(b.f, b.t.w, b.t.h, 'up', { uTex: a.t, uPx: [1 / a.t.w, 1 / a.t.h] }); }
    gl.disable(gl.BLEND);
    this.pass(null, this.canvas.width, this.canvas.height, 'post', { uTex: T.scene, uBloom: this.bloom[0].t, uExpo: this.expo * (1 + Weather.flash), uHurt: this.hurt, uTime: sc.time });
  },

  resolve() { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fMain); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fScene); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); },

  terrain(VP, G, clip, bias) {
    const pl = M4.planes(VP), p = this.P.terr.use(G).set({ uVP: VP, uAlb: this.T.alb, uNor: this.T.nor, uRipple: this.T.ripple, uClip: clip });
    for (const c of World.chunks) {
      if (clip && c.hi < 0 || !M4.sphereIn(pl, c.x, c.y, c.z, c.r)) continue;
      const d = Math.hypot(c.x - G.uCam[0], c.z - G.uCam[2]), l = Math.min(3, (d < 380 ? 0 : d < 850 ? 1 : d < 1700 ? 2 : 3) + bias);
      p.set({ uChunk: [c.ox, c.oz, 4 << l, 0] }); gl.bindVertexArray(this.lod[l].vao); gl.drawElements(gl.TRIANGLES, this.lod[l].n, gl.UNSIGNED_SHORT, 0);
    }
  },

  men(D, mat, G, clip) { const g = this.mesh.man; if (!g.n || clip) return; this.P['human' + D].use(D ? { uTime: G.uTime, uWind: G.uWind, uStorm: G.uStorm } : G).set(mat); gl.bindVertexArray(g.v); gl.drawElementsInstanced(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0, g.n); },

  objects(sc, VP, G, D, clip) {
    const pl = M4.planes(VP), mat = { uVP: VP, uAlb: this.T.alb, uNor: this.T.nor, uClip: clip };
    let p = this.P['ship' + D].use(D ? { uTime: G.uTime, uWind: G.uWind, uStorm: G.uStorm } : G).set(mat);
    for (const s of sc.ships) {
      let m = s.matrix; const hz = Math.hypot(m[12] - G.uCam[0], m[14] - G.uCam[2]) - 800; if (hz > 0) { if (hz > 500) continue; m = new Float32Array(m); m[13] -= hz * hz / 5000; } // кривизна моря: издалека сперва видны мачты
      if (!M4.sphereIn(pl, m[12], m[13] + 10, m[14], s.cls.L)) continue;
      const g = this.mesh[s.type]; p.set({ uModel: m, uSail: s.sail, uBelly: s.belly, uLuff: s.luff, uBrace: s.brace, uFlagA: s.flagA, uDamage: Math.max(s.damage, 1.1 - 1.1 * s.rig), uHits: s.marks.hull, uHitN: s.count.hull, uHoles: s.marks.sail, uHoleN: s.count.sail, uBlood: s.marks.blood, uBloodN: s.count.blood, uSailCol: s.look.sail, uFlagCol: s.look.flag, uStripe: s.look.stripe, uEmblem: s.look.emblem });
      gl.bindVertexArray(g.v); gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0);
    }
    p = this.P['inst' + D].use(D ? { uTime: G.uTime, uWind: G.uWind, uStorm: G.uStorm } : G).set(mat).set({ uDamage: 0, uStripe: [1, 1, 1], uSailCol: [1, 1, 1], uFlagCol: [.012, .012, .014], uEmblem: 1 });
    for (const k in sc.inst) { const g = this.mesh[k]; if (!g.n || clip && k !== 'crate' && k !== 'plank' && k !== 'keg' || k === 'man') continue; gl.bindVertexArray(g.v); gl.drawElementsInstanced(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0, g.n); }
    for (const q of this.portG) if (q.n) { p.set(q.foe ? { uFlagCol: LOOKS.navy.flag, uEmblem: 2 } : { uFlagCol: [.012, .012, .014], uEmblem: 1 }); gl.bindVertexArray(q.v); gl.drawElementsInstanced(gl.TRIANGLES, q.count, gl.UNSIGNED_INT, 0, q.n); }
    this.men(D, mat, G, clip); p.use();
    const far = (clip ? 700 : 1500) * this.quality, fb = (clip ? 0 : 420) * this.quality;
    for (const c of World.chunks) {
      if (!c.pv && !c.bv || !M4.sphereIn(pl, c.x, c.y, c.z, c.r + 12)) continue; const d = Math.hypot(c.x - G.uCam[0], c.z - G.uCam[2]) - c.r;
      if (c.pv && d < far) { gl.bindVertexArray(c.pv); gl.drawElementsInstanced(gl.TRIANGLES, this.palmN, gl.UNSIGNED_INT, 0, c.pn); }
      if (c.bv && d < fb) { gl.bindVertexArray(c.bv); gl.drawElementsInstanced(gl.TRIANGLES, this.bushN, gl.UNSIGNED_INT, 0, c.bn); }
    }
  },
};
