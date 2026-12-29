'use strict';
// ───────────────────────── Процедурный звук (WebAudio, без файлов) ─────────────────────────
const Sound = {
  ctx: null, muted: false, last: {},
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(), n = c.sampleRate * 2, b = this.noise = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.master = c.createGain(); this.master.gain.value = .5; const comp = c.createDynamicsCompressor(); this.master.connect(comp); comp.connect(c.destination);
    // Эхо над водой и шина взрывов с мягким перегрузом
    const ir = c.createBuffer(2, c.sampleRate * 2.2, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < q.length; i++) { const t = i / q.length; lp += (Math.random() * 2 - 1 - lp) * lerp(.5, .06, t); q[i] = lp * Math.pow(1 - t, 3.2); } }
    const rev = c.createConvolver(), rg = c.createGain(); rev.buffer = ir; rg.gain.value = .55; rev.connect(rg); rg.connect(this.master);
    const sh = this.boom = c.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) cv[i] = Math.tanh((i / 511.5 - 1) * 2.4) * .8; sh.curve = cv; sh.connect(this.master); sh.connect(rev);
    // Шум моря: два слоя с медленным дыханием
    for (const [f, g, r] of [[420, .11, .09], [1400, .035, .17]]) {
      const s = c.createBufferSource(); s.buffer = b; s.loop = true; const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = f;
      const v = c.createGain(); v.gain.value = g; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = r; lg.gain.value = g * .55; l.connect(lg); lg.connect(v.gain); l.start(); s.connect(q); q.connect(v); v.connect(this.master); s.start();
    }
    // Шторм: вой ветра и ливень, громкость задаёт storm()
    this.wx = [[520, 2.2, .3, 'bandpass'], [3800, .5, .085, 'highpass'], [160, .7, .5, 'lowpass']].map(([f, q0, g, type]) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const q = c.createBiquadFilter(); q.type = type; q.frequency.value = f; q.Q.value = q0; const v = c.createGain(); v.gain.value = 0; if (type === 'bandpass') { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = .13; lg.gain.value = 210; l.connect(lg); lg.connect(q.frequency); l.start(); } s.connect(q); q.connect(v); v.connect(this.master); s.start(0, Math.random()); return { v, g }; });
  },
  storm(k) { if (this.wx && Math.abs(k - (this.wk || 0)) > .01 || this.wk && !k) { this.wk = k; for (const w of this.wx || []) w.v.gain.setTargetAtTime(w.g * k * k, this.ctx.currentTime, .25); } },
  burst(vol, dur, f0, f1, type = 'lowpass', q = .7, at = 0, out = this.master) {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + dur); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + dur);
  },
  tone(vol, dur, f0, f1, type = 'sine', at = 0, out = this.master) {
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(.0005, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0005, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur);
  },
  play(name, dist = 0, pw = 1) { // pw — калибр: крупные пушки звучат ниже и дольше
    if (!this.ctx || this.muted) return; const now = this.ctx.currentTime; if (now - (this.last[name] || 0) < (name === 'hit' ? .07 : .035)) return; this.last[name] = now;
    const v = 1 / (1 + dist * dist / 14000), w = clamp(1 - dist / 700, .12, 1); if (v < .02) return;
    switch (name) {
      case 'cannon': this.burst(.9 * v * pw, .9 * pw, 2600 * w / pw, 70); this.tone(.9 * v * pw, .45 * pw, 125 / pw, 32 / pw); break;
      // Взрыв при попадании: хлопок, огненный удар, низкий гул, треск и падающие щепки
      case 'hit': { const b = this.boom, k = rnd(.88, 1.14) / pw;
        this.burst(.75 * v * w, .045, 5200, 1800, 'highpass', .7, 0, b); this.burst(1.25 * v, .6, 3400 * w * k, 110, 'lowpass', .8, 0, b); this.tone(1.15 * v, .55, 105 * k, 27, 'sine', 0, b); this.tone(.45 * v, .2, 210 * k, 48, 'triangle', 0, b); this.burst(.55 * v, 1.7, 380, 42, 'lowpass', .7, .03, b);
        for (let i = 0; i < 8; i++) { const f = rnd(700, 2600); this.burst(rnd(.12, .3) * v * w, rnd(.03, .08), f, f * .6, 'bandpass', 4, .06 + Math.pow(Math.random(), 1.6) * .75); } break; }
      // Подводный взрыв: резкий удар, долгий гул, потом обрушивается столб воды
      case 'blast': { const b = this.boom; this.burst(.8 * v * w, .06, 4600, 1200, 'highpass', .7, 0, b); this.burst(1.5 * v, 1.1, 2400 * w, 60, 'lowpass', .8, 0, b); this.tone(1.4 * v, .95, 82, 21, 'sine', 0, b); this.tone(.5 * v, .3, 170, 36, 'triangle', 0, b); this.burst(.8 * v, 2.6, 300, 36, 'lowpass', .7, .05, b); this.burst(.5 * v * w, 1.5, 500, 2600, 'bandpass', .5, .25); this.burst(.45 * v * w, 2.2, 3400, 500, 'bandpass', .5, 1.5); break; }
      case 'crunch': this.burst(.55 * v, .28, 1500 * w, 220, 'bandpass', 1.2); this.tone(.3 * v, .14, 190, 70, 'triangle'); break;
      case 'rip': this.burst(.5 * v, .32, 900, 4200 * w, 'bandpass', 1.6); this.burst(.35 * v, .5, 2600 * w, 300, 'bandpass', .8, .05); break; // рвётся парусина
      case 'rattle': this.burst(1.3 * v, .07, rnd(1200, 3000) * w, 400, 'bandpass', 2.5); this.tone(.4 * v, .08, rnd(240, 420), 120, 'triangle'); break; // дробь по доскам
      case 'hammer': for (let i = 0; i < 6; i++) { const t = i * .19 + (i % 2) * .03; this.burst(.3, .05, 2600, 700, 'bandpass', 2, t); this.tone(.2, .07, rnd(380, 460), 210, 'triangle', t); } break;
      case 'pistol': this.burst(.55 * v, .16, 4200 * w, 260); this.tone(.3 * v, .09, 260, 70, 'triangle'); break;
      case 'harpoon': this.burst(.6 * v, .3, 1500 * w, 120); this.tone(.5 * v, .22, 150, 45); this.burst(.25 * v, .5, 900, 3200 * w, 'bandpass', 1.4, .05); break;
      case 'chain': for (let i = 0; i < 4; i++) { this.burst(.2 * v, .05, rnd(3200, 5200) * w, 1800, 'bandpass', 4, i * .07); this.tone(.05 * v, .09, rnd(1500, 2600), 1300, 'square', i * .07); } break;
      case 'load': this.tone(.12, .07, 320, 160, 'triangle'); this.burst(.12, .09, 2400, 700, 'bandpass', 2, .06); break;
      case 'splash': this.burst(.22 * v, .55, 900, 2600 * w, 'bandpass', .6); break;
      case 'thunder': this.burst(1.3 * v, 3.4, 420 * w + 60, 38, 'lowpass', .7, 0, this.boom); this.burst(.7 * v * w, .5, 2600 * w, 160, 'lowpass', .8, 0, this.boom); this.burst(.8 * v, 2.2, 240, 45, 'lowpass', .7, .7, this.boom); break;
      case 'steel': this.tone(.09 * v, .22, rnd(1900, 3400), 1500, 'square'); this.burst(.12 * v, .1, 5200, 3000, 'highpass'); break;
      case 'sink': this.burst(.7 * v, 2.6, 700, 60); break;
      case 'coin': [880, 1175, 1568].forEach((f, i) => this.tone(.16, .28, f, f, 'triangle', i * .07)); break;
      case 'win': [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(.2, .55, f, f, 'triangle', i * .13)); break;
      case 'lose': [330, 262, 208, 165].forEach((f, i) => this.tone(.22, .7, f, f * .98, 'triangle', i * .22)); break;
      case 'bell': this.tone(.25, 1.6, 1320, 1310); this.tone(.12, 1.1, 2790, 2780); break;
    }
  },
  // Пауза и свёрнутая вкладка: останавливаем звук целиком
  hold(on) { if (!this.ctx || this.held === on) return; this.held = on; on ? this.ctx.suspend() : this.ctx.resume(); },
  toggle() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : .5; return this.muted; },
};
