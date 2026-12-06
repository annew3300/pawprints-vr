/* ==========================================================================
 * audio.js — procedural cat sounds with spatial (HRTF) audio.
 * Everything is synthesised with WebAudio, so no sound files are needed.
 * Replace with recorded samples later (Milestone 5) — keep the same method names.
 *
 * Babylon is LEFT-handed (z forward); WebAudio is RIGHT-handed (-z forward),
 * so every z coordinate is mirrored when passed to WebAudio.
 * ========================================================================== */
export class CatAudio {
  constructor() { this.ctx = null; this.enabled = true; }

  init() {            // must be called from a user gesture (button press)
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = .9; this.master.connect(ctx.destination);

    this.panner = ctx.createPanner();
    this.panner.panningModel = 'HRTF'; this.panner.distanceModel = 'inverse';
    this.panner.refDistance = .6; this.panner.rolloffFactor = 1.3; this.panner.maxDistance = 20;
    this.panner.connect(this.master);

    // noise buffer (2 s)
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + .04 * w) / 1.04; d[i] = last * 6; }
    this.noiseBuf = buf;

    // purr: looping low noise, amplitude-modulated ~25 Hz
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = .8;
    const am = ctx.createGain(); am.gain.value = .5;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 24; const lfoG = ctx.createGain(); lfoG.gain.value = .5;
    lfo.connect(lfoG); lfoG.connect(am.gain);
    this.purrLevel = ctx.createGain(); this.purrLevel.gain.value = 0;
    src.connect(lp); lp.connect(am); am.connect(this.purrLevel); this.purrLevel.connect(this.panner);
    src.start(); lfo.start();
    this.purrLfo = lfo;
  }

  /* listener = player's head (Babylon coords) */
  setListener(pos, fwd) {
    if (!this.ctx) return;
    const L = this.ctx.listener;
    if (L.positionX) {
      L.positionX.value = pos.x; L.positionY.value = pos.y; L.positionZ.value = -pos.z;
      L.forwardX.value = fwd.x; L.forwardY.value = fwd.y; L.forwardZ.value = -fwd.z;
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else if (L.setPosition) { L.setPosition(pos.x, pos.y, -pos.z); L.setOrientation(fwd.x, fwd.y, -fwd.z, 0, 1, 0); }
  }
  setCatPos(pos) {
    if (!this.ctx) return;
    const p = this.panner;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = -pos.z; }
    else p.setPosition(pos.x, pos.y, -pos.z);
  }

  setPurr(level) {                      // called every frame: only touch WebAudio when the level changes
    if (!this.ctx || level === this._purr) return;
    this._purr = level;
    this.purrLevel.gain.setTargetAtTime(level * .55, this.ctx.currentTime, .35);
    this.purrLfo.frequency.setTargetAtTime(22 + Math.random() * 5, this.ctx.currentTime, .5);
  }

  _env(gainNode, t, a, peak, d) {
    gainNode.gain.setValueAtTime(.0001, t);
    gainNode.gain.exponentialRampToValueAtTime(peak, t + a);
    gainNode.gain.exponentialRampToValueAtTime(.0001, t + d);
  }

  meow() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, dur = .55 + Math.random() * .4, base = 620 + Math.random() * 260;  // kitten = high
    const osc = ctx.createOscillator(); osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(base * .85, t);
    osc.frequency.linearRampToValueAtTime(base * 1.3, t + dur * .35);
    osc.frequency.exponentialRampToValueAtTime(base * .7, t + dur);
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 4;
    f1.frequency.setValueAtTime(700, t); f1.frequency.linearRampToValueAtTime(1400, t + dur * .4); f1.frequency.linearRampToValueAtTime(800, t + dur);
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 6; f2.frequency.value = 2600;
    const mix = ctx.createGain(), g2 = ctx.createGain(); g2.gain.value = .35;
    const out = ctx.createGain();
    osc.connect(f1); f1.connect(mix); osc.connect(f2); f2.connect(g2); g2.connect(mix); mix.connect(out); out.connect(this.panner);
    this._env(out, t, .06, .55, dur);
    osc.start(t); osc.stop(t + dur + .05);
  }

  chirp() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const o = ctx.createOscillator(); o.type = 'triangle'; const g = ctx.createGain(); const s = t + i * .13;
      const f = 900 + Math.random() * 200;
      o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * 1.7, s + .08);
      o.connect(g); g.connect(this.panner); this._env(g, s, .015, .35, .1);
      o.start(s); o.stop(s + .12);
    }
  }

  trill() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, dur = .35 + Math.random() * .15;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(750, t); o.frequency.linearRampToValueAtTime(1100, t + dur);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 26; const lg = ctx.createGain(); lg.gain.value = 140;
    lfo.connect(lg); lg.connect(o.frequency);
    const g = ctx.createGain(); o.connect(g); g.connect(this.panner); this._env(g, t, .03, .4, dur);
    o.start(t); lfo.start(t); o.stop(t + dur + .05); lfo.stop(t + dur + .05);
  }

  hiss() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200;
    const g = ctx.createGain(); s.connect(hp); hp.connect(g); g.connect(this.panner); this._env(g, t, .05, .5, .55);
    s.start(t, Math.random()); s.stop(t + .6);
  }
}
