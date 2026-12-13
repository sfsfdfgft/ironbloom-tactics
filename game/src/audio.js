// audio.js — tiny synthesized sound effects (WebAudio oscillators + noise).
// No audio files, no network. Starts on first user interaction; M mutes.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, gain = 0.1, delay = 0, lowpass = 1200) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.06),
  move:   () => { noiseBurst(0.12, 0.05, 0, 700); tone(220, 0.1, 'triangle', 0.04, 180); },
  swing:  () => noiseBurst(0.14, 0.09, 0, 2400),
  hit:    () => { tone(140, 0.16, 'square', 0.1, 70); noiseBurst(0.1, 0.08, 0, 900); },
  crit:   () => { tone(880, 0.2, 'sawtooth', 0.09, 220); noiseBurst(0.18, 0.12, 0, 3000); },
  miss:   () => tone(520, 0.14, 'sine', 0.06, 260),
  bow:    () => { tone(340, 0.1, 'triangle', 0.07, 120); noiseBurst(0.06, 0.04, 0, 3200); },
  magic:  () => { tone(520, 0.3, 'sine', 0.09, 1180); tone(780, 0.3, 'sine', 0.05, 1560, 0.05); },
  boom:   () => { noiseBurst(0.45, 0.2, 0, 500); tone(70, 0.4, 'sine', 0.16, 40); },
  heal:   () => { tone(523, 0.18, 'sine', 0.08); tone(784, 0.26, 'sine', 0.08, null, 0.12); },
  buff:   () => { tone(392, 0.16, 'triangle', 0.09); tone(587, 0.24, 'triangle', 0.09, null, 0.1); },
  death:  () => tone(300, 0.45, 'sawtooth', 0.07, 60),
  levelUp:() => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.09, null, i * 0.11)),
  victory:() => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, null, i * 0.16)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.09, null, i * 0.2)),
  turn:   () => tone(440, 0.08, 'triangle', 0.05),
};
