// Sonidos sintetizados con WebAudio (sin archivos). Se pueden silenciar desde el menú.

let ctx = null;
let muted = false;
try { muted = localStorage.getItem('bh-muted') === '1'; } catch (e) { /* sin almacenamiento */ }

function audio() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur = 0.12, { type = 'sine', vol = 0.13, delay = 0, to = null } = {}) {
  const a = audio();
  if (!a || muted) return;
  const t0 = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
}

const SOUNDS = {
  tap: () => tone(520, 0.06, { type: 'triangle' }),
  play: () => { tone(300, 0.09, { type: 'triangle', to: 180 }); tone(620, 0.05, { delay: 0.05, vol: 0.06 }); },
  draw: () => tone(700, 0.07, { type: 'triangle', to: 900, vol: 0.08 }),
  turn: () => { tone(660, 0.09, { type: 'triangle' }); tone(880, 0.12, { delay: 0.09, type: 'triangle' }); },
  mission: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, { type: 'square', vol: 0.07, delay: i * 0.08 })),
  built: () => [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, { type: 'square', vol: 0.07, delay: i * 0.07 })),
  fail: () => { tone(220, 0.25, { type: 'sawtooth', vol: 0.08, to: 110 }); tone(165, 0.3, { type: 'sawtooth', vol: 0.08, delay: 0.18, to: 80 }); },
  flip: () => tone(420, 0.08, { type: 'triangle', to: 760, vol: 0.09 }),
  shuffle: () => [0, 1, 2, 3, 4, 5].forEach((i) => tone(200 + (i % 2) * 90, 0.05, { type: 'square', vol: 0.04, delay: i * 0.06 })),
  win: () => [523, 659, 784, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.2, { type: 'square', vol: 0.08, delay: i * 0.11 })),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, { type: 'sawtooth', vol: 0.07, delay: i * 0.2 })),
  msg: () => tone(880, 0.08, { type: 'sine', vol: 0.07 }),
  ping: () => { tone(988, 0.1, { type: 'square', vol: 0.06 }); tone(740, 0.14, { type: 'square', vol: 0.06, delay: 0.11 }); },
  error: () => tone(160, 0.14, { type: 'square', vol: 0.06 }),
};

export const sfx = {
  play(name) { try { (SOUNDS[name] || (() => {}))(); } catch (e) { /* noop */ } },
  get muted() { return muted; },
  toggle() {
    muted = !muted;
    try { localStorage.setItem('bh-muted', muted ? '1' : '0'); } catch (e) { /* noop */ }
    if (!muted) sfx.play('tap');
    return muted;
  },
  unlock() { audio(); }, // los navegadores exigen un gesto del usuario antes de sonar
};
