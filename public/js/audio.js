export class Audio {
  constructor() { this.ctx = null; this.hype = 0.2; this.target = 0.2; this.noCrowd = true; }
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.8; this.master.connect(c.destination);
    const len = c.sampleRate * 4, buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } }
    this.noise = buf;
    const white = c.createBuffer(1, c.sampleRate, c.sampleRate); const wd = white.getChannelData(0); for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1; this.white = white;
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    this.crowdGain = c.createGain(); this.crowdGain.gain.value = 0.25;
    src.connect(lp); lp.connect(this.crowdGain); this.crowdGain.connect(this.master); src.start();
    const src2 = c.createBufferSource(); src2.buffer = buf; src2.loop = true; src2.playbackRate.value = 1.7;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.8;
    this.murmur = c.createGain(); this.murmur.gain.value = 0.18;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.23; const lg = c.createGain(); lg.gain.value = 0.06; lfo.connect(lg); lg.connect(this.murmur.gain); lfo.start();
    src2.connect(bp); bp.connect(this.murmur); this.murmur.connect(this.master); src2.start();
    this.lp = lp;
  }
  update(dt) {
    if (!this.ctx) return;
    this.hype += (this.target - this.hype) * Math.min(1, dt * 1.5);
    this.target += (0.2 - this.target) * Math.min(1, dt * 0.25);
    const t = this.ctx.currentTime;
    this.crowdGain.gain.setTargetAtTime(this.noCrowd ? 0.05 : (0.18 + this.hype * 0.9), t, 0.1);
    this.lp.frequency.setTargetAtTime(700 + this.hype * 2200, t, 0.1);
    this.murmur.gain.setTargetAtTime(this.noCrowd ? 0 : 0.14 + this.hype * 0.3, t, 0.2);
  }
  excite(v) { this.target = Math.max(this.target, v); }
  vol(d) { return Math.max(0.05, Math.min(1, 14 / (d + 4))); }
  whistle(n = 1, strong = false) {
    if (!this.ctx) return; const c = this.ctx;
    for (let i = 0; i < n; i++) {
      const t0 = c.currentTime + i * 0.45, dur = (i === n - 1 && n > 1) || strong ? 0.75 : 0.3;
      const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.22, t0 + 0.02); g.gain.setValueAtTime(0.22, t0 + dur - 0.05); g.gain.linearRampToValueAtTime(0, t0 + dur);
      const trem = c.createOscillator(); trem.frequency.value = 38; const tg = c.createGain(); tg.gain.value = 0.08; trem.connect(tg); tg.connect(g.gain);
      for (const f of [2950, 3180]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g); o.start(t0); o.stop(t0 + dur); }
      trem.start(t0); trem.stop(t0 + dur);
      g.connect(this.master);
    }
  }
  stinger(red) {
    if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime;
    const n = c.createBufferSource(); n.buffer = this.white; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(400, t0); bp.frequency.exponentialRampToValueAtTime(5000, t0 + 0.3);
    const ng = c.createGain(); ng.gain.setValueAtTime(0.001, t0); ng.gain.exponentialRampToValueAtTime(0.22, t0 + 0.28); ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
    n.connect(bp); bp.connect(ng); ng.connect(this.master); n.start(t0); n.stop(t0 + 0.45);
    const o = c.createOscillator(); const f0 = red ? 90 : 120, len = red ? 1.4 : 0.9;
    o.frequency.setValueAtTime(f0, t0 + 0.3); o.frequency.exponentialRampToValueAtTime(f0 * 0.38, t0 + 0.3 + len);
    const g = c.createGain(); g.gain.setValueAtTime(0.001, t0); g.gain.setValueAtTime(0.001, t0 + 0.29); g.gain.exponentialRampToValueAtTime(0.75, t0 + 0.31); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3 + len);
    o.connect(g); g.connect(this.master); o.start(t0 + 0.28); o.stop(t0 + 0.32 + len);
  }
  kick(power, dist) {
    if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime, v = this.vol(dist) * (0.3 + power * 0.7);
    const o = c.createOscillator(); o.frequency.setValueAtTime(160, t0); o.frequency.exponentialRampToValueAtTime(45, t0 + 0.12);
    const g = c.createGain(); g.gain.setValueAtTime(v * 0.9, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16); o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + 0.2);
    const n = c.createBufferSource(); n.buffer = this.white; const hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 1800; hp.Q.value = 0.7;
    const ng = c.createGain(); ng.gain.setValueAtTime(v * 0.5, t0); ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.05); n.connect(hp); hp.connect(ng); ng.connect(this.master); n.start(t0); n.stop(t0 + 0.08);
  }
  strike(power, dist) {
    if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime, v = this.vol(dist) * (0.45 + power * 0.75);
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(115, t0); o.frequency.exponentialRampToValueAtTime(38, t0 + 0.22);
    const g = c.createGain(); g.gain.setValueAtTime(v * 1.1, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28); o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + 0.3);
    const n = c.createBufferSource(); n.buffer = this.white; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.9;
    const ng = c.createGain(); ng.gain.setValueAtTime(v * 0.9, t0); ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.035); n.connect(bp); bp.connect(ng); ng.connect(this.master); n.start(t0); n.stop(t0 + 0.05);
    const w = c.createBufferSource(); w.buffer = this.white; const lp = c.createBiquadFilter(); lp.type = 'bandpass'; lp.Q.value = 1.2; lp.frequency.setValueAtTime(900, t0 + 0.02); lp.frequency.exponentialRampToValueAtTime(260, t0 + 0.45);
    const wg = c.createGain(); wg.gain.setValueAtTime(0.001, t0); wg.gain.exponentialRampToValueAtTime(v * 0.22 * power, t0 + 0.06); wg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.5); w.connect(lp); lp.connect(wg); wg.connect(this.master); w.start(t0); w.stop(t0 + 0.55);
  }
  tackle(dist, hard) {
    if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime, v = this.vol(dist) * (hard ? 1 : 0.7);
    const o = c.createOscillator(); o.frequency.setValueAtTime(90, t0); o.frequency.exponentialRampToValueAtTime(40, t0 + 0.15);
    const g = c.createGain(); g.gain.setValueAtTime(v * 0.8, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18); o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + 0.2);
    const n = c.createBufferSource(); n.buffer = this.white; const bp = c.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = 1400;
    const ng = c.createGain(); ng.gain.setValueAtTime(v * 0.5, t0); ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22); n.connect(bp); bp.connect(ng); ng.connect(this.master); n.start(t0); n.stop(t0 + 0.25);
  }
  thud(v, dist) { this.kick(Math.min(1, v / 12) * 0.4, dist); }
  glove(v, dist) {
    if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime, k = Math.min(1, v / 25), a = this.vol(dist) * (0.35 + k * 0.65);
    const o = c.createOscillator(); o.frequency.setValueAtTime(130, t0); o.frequency.exponentialRampToValueAtTime(55, t0 + 0.09);
    const g = c.createGain(); g.gain.setValueAtTime(a * 0.7, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12); o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + 0.14);
    const n = c.createBufferSource(); n.buffer = this.white; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 1.4;
    const ng = c.createGain(); ng.gain.setValueAtTime(a * 0.8, t0); ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.07); n.connect(bp); bp.connect(ng); ng.connect(this.master); n.start(t0); n.stop(t0 + 0.09);
  }
  post(dist) {
    if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime, v = this.vol(dist);
    for (const [f, a] of [[620, 0.3], [1340, 0.15], [2210, 0.08]]) { const o = c.createOscillator(); o.frequency.value = f; const g = c.createGain(); g.gain.setValueAtTime(a * v, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.1); o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + 1.2); }
    this.ooh();
  }
  net(dist) {
    if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime;
    const n = c.createBufferSource(); n.buffer = this.white; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500;
    const g = c.createGain(); g.gain.setValueAtTime(0.25 * this.vol(dist), t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35); n.connect(f); f.connect(g); g.connect(this.master); n.start(t0); n.stop(t0 + 0.4);
  }
  fence(v, dist) {
    if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime, a = this.vol(dist) * Math.min(1, v / 14);
    const n = c.createBufferSource(); n.buffer = this.white; n.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 1.6;
    const am = c.createOscillator(); am.frequency.value = 23; const ag = c.createGain(); ag.gain.value = 0.5; am.connect(ag);
    const g = c.createGain(); g.gain.setValueAtTime(0.5 * a, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.7); ag.connect(g.gain);
    n.connect(f); f.connect(g); g.connect(this.master); n.start(t0); n.stop(t0 + 0.75); am.start(t0); am.stop(t0 + 0.75);
    this.kick(Math.min(1, v / 14) * 0.5, dist);
  }
  ooh() {
    if (!this.ctx || this.noCrowd) return; const c = this.ctx, t0 = c.currentTime;
    const n = c.createBufferSource(); n.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(380, t0); f.frequency.linearRampToValueAtTime(300, t0 + 1.4);
    const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.9, t0 + 0.3); g.gain.linearRampToValueAtTime(0, t0 + 1.6);
    n.connect(f); f.connect(g); g.connect(this.master); n.start(t0); n.stop(t0 + 1.7);
  }
  roar() { this.excite(1.3); if (!this.ctx || this.noCrowd) return; const c = this.ctx, t0 = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 233; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.06, t0 + 0.2); g.gain.linearRampToValueAtTime(0, t0 + 2.2);
    o.connect(f); f.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + 2.3);
  }
  boo() { if (!this.ctx || this.noCrowd) return; const c = this.ctx, t0 = c.currentTime;
    const n = c.createBufferSource(); n.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 5; f.frequency.value = 210;
    const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(1.2, t0 + 0.5); g.gain.linearRampToValueAtTime(0, t0 + 2.4);
    n.connect(f); f.connect(g); g.connect(this.master); n.start(t0); n.stop(t0 + 2.5);
  }
}
