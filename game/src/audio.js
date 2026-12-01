// Sound, synthesized live with WebAudio — no audio files. A tiny synth for
// chops, pickups, crafting, growls, hurt and win/lose jingles, plus a soft
// night-wind loop made from filtered noise.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let windGain = null;
  let windSource = null;

  function ensure() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    // Night wind: looping brown-ish noise through a low-pass filter.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    windSource = ctx.createBufferSource();
    windSource.buffer = buffer;
    windSource.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSource.connect(filter);
    filter.connect(windGain);
    windGain.connect(ctx.destination);
    windSource.start();
    return ctx;
  }

  /** Short tone: frequency slide, envelope, and a waveform. */
  function tone(freq, endFreq, duration, type, volume, delay = 0) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t0 + duration);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  /** Burst of noise through a band-pass — a thock, a crackle, a thud. */
  function noise(duration, freq, volume, delay = 0) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const t0 = ac.currentTime + delay;
    const len = Math.max(1, Math.floor(ac.sampleRate * duration));
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = ac.createGain();
    gain.gain.value = volume;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(t0);
  }

  return {
    unlock() {
      const ac = ensure();
      if (ac && ac.state === 'suspended') ac.resume();
    },
    toggleMute() {
      muted = !muted;
      if (windGain) windGain.gain.value = muted ? 0 : 0.05;
      return muted;
    },
    get muted() {
      return muted;
    },
    setWind(night) {
      if (muted) return;
      ensure();
      if (windGain) windGain.gain.linearRampToValueAtTime(night ? 0.06 : 0.018, ctx.currentTime + 1.5);
    },
    chop() { noise(0.09, 900, 0.5); tone(180, 90, 0.08, 'triangle', 0.25); },
    pickup() { tone(660, 990, 0.12, 'sine', 0.3); },
    eat() { tone(420, 560, 0.1, 'sine', 0.25); tone(520, 700, 0.1, 'sine', 0.2, 0.09); },
    craft() { tone(523, 523, 0.12, 'triangle', 0.25); tone(784, 784, 0.16, 'triangle', 0.25, 0.1); },
    fire() { noise(0.4, 1400, 0.3); tone(220, 330, 0.25, 'sawtooth', 0.08); },
    swing() { noise(0.12, 2400, 0.22); },
    hit() { noise(0.1, 500, 0.5); tone(140, 70, 0.15, 'square', 0.22); },
    hurt() { tone(220, 110, 0.25, 'sawtooth', 0.3); noise(0.15, 300, 0.35); },
    growl() { tone(85, 60, 0.7, 'sawtooth', 0.16); tone(110, 75, 0.6, 'sawtooth', 0.1, 0.15); },
    dawn() { tone(392, 392, 0.2, 'sine', 0.22); tone(523, 523, 0.2, 'sine', 0.22, 0.15); tone(659, 659, 0.3, 'sine', 0.22, 0.3); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.28, 'triangle', 0.28, i * 0.16)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, f, 0.35, 'triangle', 0.25, i * 0.2)); },
  };
}
