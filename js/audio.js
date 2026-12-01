// HOT POTATO — Procedural Web Audio API Sound Engine (zero external assets)

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterGain = null;
    this._noiseBuffer = null;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.35;
      this.masterGain.connect(this.ctx.destination);
      this._createNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.35, this.ctx.currentTime, 0.02);
    }
  }

  _createNoiseBuffer() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 0.6;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this._noiseBuffer = buf;
  }

  _tone(type, startFreq, endFreq, dur, vol = 0.25) {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  _noise(dur, filterFreq, vol = 0.3) {
    if (this.muted || !this.ctx || !this.masterGain || !this._noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  playTick(urgency = 0) {
    // urgency 0..1 -> pitch rises as bomb is about to blow!
    const freq = 520 + urgency * 560;
    this._tone('square', freq, freq * 0.85, 0.045, 0.14 + urgency * 0.12);
  }

  playEvent(ev) {
    if (this.muted || !this.ctx || !ev) return;
    switch (ev.t) {
      case 'shot':
        if (ev.w === 'shotgun') {
          this._noise(0.22, 2000, 0.55);
          this._tone('sawtooth', 175, 42, 0.17, 0.38);
        } else if (ev.w === 'rocket') {
          this._noise(0.28, 950, 0.42);
          this._tone('sawtooth', 240, 68, 0.24, 0.32);
        } else if (ev.w === 'aircannon') {
          this._noise(0.24, 3400, 0.52);
          this._tone('sine', 280, 65, 0.18, 0.36);
        } else if (ev.w === 'repulsor') {
          this._tone('sine', 420, 120, 0.2, 0.34);
          this._tone('triangle', 840, 220, 0.15, 0.22);
        } else if (ev.w === 'megamg') {
          this._noise(0.09, 2100, 0.34);
          this._tone('sawtooth', 240, 75, 0.08, 0.28);
        } else if (ev.w === 'minigun') {
          this._noise(0.045, 3200, 0.22);
          this._tone('square', 460 + Math.random() * 90, 140, 0.045, 0.17);
        } else {
          this._tone('triangle', 640, 180, 0.08, 0.24);
          this._noise(0.055, 2500, 0.18);
        }
        break;
      case 'impact':
        this._tone('sine', ev.power >= 2 ? 210 : 260, 55, ev.power >= 2 ? 0.12 : 0.08, ev.power >= 2 ? 0.28 : 0.18);
        if (ev.power >= 2) this._noise(0.08, 1600, 0.22);
        break;
      case 'dash':
        this._noise(0.09, 2600, 0.16);
        this._tone('sine', 340, 680, 0.08, 0.14);
        break;
      case 'shove':
        this._tone('sawtooth', 190, 85, 0.09, 0.22);
        break;
      case 'jump_pad':
        this._tone('sine', 240, 820, 0.18, 0.24);
        break;
      case 'wall_jump':
        this._tone('triangle', 320, 620, 0.09, 0.2);
        this._noise(0.05, 2200, 0.12);
        break;
      case 'double_jump':
        this._tone('sine', 420, 740, 0.08, 0.16);
        break;
      case 'pickup':
        this._tone('triangle', 440, 880, 0.11, 0.18);
        break;
      case 'bomb_transfer':
        this._tone('sawtooth', 380, 960, 0.12, 0.26);
        this._tone('square', 720, 460, 0.1, 0.14);
        break;
      case 'explosion':
        if (ev.kind === 'bomb') {
          this._noise(0.58, 1200, 0.72);
          this._tone('sawtooth', 140, 26, 0.52, 0.5);
        } else if (ev.kind === 'repulsor') {
          this._tone('sine', 340, 45, 0.36, 0.48);
          this._tone('triangle', 680, 110, 0.26, 0.32);
          this._noise(0.22, 2400, 0.35);
        } else {
          this._noise(0.32, 1500, 0.48);
          this._tone('sawtooth', 170, 38, 0.28, 0.38);
        }
        break;
      case 'elimination':
        this._tone('square', 320, 95, 0.28, 0.22);
        break;
      case 'global_event':
        this._tone('triangle', 330, 660, 0.15, 0.2);
        setTimeout(() => this._tone('triangle', 495, 990, 0.18, 0.2), 110);
        break;
      case 'victory':
        this._tone('triangle', 523, 523, 0.12, 0.22);
        setTimeout(() => this._tone('triangle', 659, 659, 0.12, 0.22), 120);
        setTimeout(() => this._tone('triangle', 784, 1046, 0.35, 0.26), 240);
        break;
      default:
        break;
    }
  }
}
