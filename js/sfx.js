// Efek suara Project Sim: disintesis dengan Web Audio, tanpa berkas audio (ringan dan lolos CSP).
// Browser hanya mengizinkan suara setelah interaksi pengguna, jadi konteks audio dibuat saat klik pertama.

const KEY = 'projectsim_sound';
let ctx = null;
let master = null;
let on = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; } })();

export const soundOn = () => on;
export function setSound(v) {
  on = !!v;
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { /* abaikan */ }
}

function audio() {
  if (!on) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// satu nada: frekuensi, mulai (detik dari sekarang), durasi, bentuk gelombang, volume, geser frekuensi
function tone(f, t0, dur, type = 'sine', vol = 0.5, slideTo = null) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + t0;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(t0, dur, vol = 0.3, freq = 1200) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + t0;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp); bp.connect(g); g.connect(master);
  src.start(t);
}

const N = { C4: 261.6, E4: 329.6, G4: 392, A4: 440, B4: 493.9, C5: 523.3, D5: 587.3, E5: 659.3, G5: 784, C6: 1046.5 };

export const SFX = {
  click: () => tone(880, 0, 0.05, 'triangle', 0.25),
  select: () => { tone(660, 0, 0.06, 'triangle', 0.25); tone(990, 0.04, 0.06, 'triangle', 0.2); },
  toggleOn: () => { tone(520, 0, 0.07, 'square', 0.12); tone(780, 0.06, 0.08, 'square', 0.12); },
  toggleOff: () => { tone(780, 0, 0.07, 'square', 0.12); tone(520, 0.06, 0.08, 'square', 0.12); },
  locked: () => tone(160, 0, 0.12, 'square', 0.15),
  start: () => [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(f, i * 0.09, 0.18, 'triangle', 0.35)),
  // satu minggu berjalan: ketukan alat berat + denting progres
  week: () => { noise(0, 0.08, 0.25, 300); noise(0.11, 0.08, 0.2, 300); tone(N.G4, 0.2, 0.12, 'sine', 0.3); },
  overtime: () => { noise(0, 0.06, 0.25, 500); noise(0.08, 0.06, 0.25, 500); noise(0.16, 0.06, 0.25, 500); },
  // aktivitas selesai
  complete: () => { tone(N.E5, 0, 0.12, 'triangle', 0.35); tone(N.G5, 0.09, 0.12, 'triangle', 0.35); tone(N.C6, 0.18, 0.25, 'triangle', 0.35); },
  // kejadian baru masuk
  event: () => { tone(N.A4, 0, 0.14, 'sine', 0.4); tone(N.E5, 0.16, 0.22, 'sine', 0.4); },
  decideGood: () => { tone(N.C5, 0, 0.1, 'triangle', 0.35); tone(N.G5, 0.08, 0.2, 'triangle', 0.35); },
  decideBad: () => { tone(N.E4, 0, 0.16, 'sawtooth', 0.15); tone(N.C4, 0.14, 0.28, 'sawtooth', 0.15); },
  // status memburuk (SPI/CPI/mutu turun melewati ambang)
  warn: () => { tone(740, 0, 0.12, 'square', 0.15); tone(740, 0.18, 0.12, 'square', 0.15); },
  // status membaik
  recover: () => { tone(N.G4, 0, 0.1, 'sine', 0.3); tone(N.B4, 0.08, 0.1, 'sine', 0.3); tone(N.D5, 0.16, 0.18, 'sine', 0.3); },
  // insiden K3
  alarm: () => { for (let i = 0; i < 3; i++) tone(880, i * 0.22, 0.18, 'sawtooth', 0.18, 600); },
  // ledakan kembang api saat lulus level
  burst: () => { noise(0, 0.35, 0.22, 420); noise(0.12, 0.4, 0.06, 4200); },
  finishGood: () => [N.C5, N.E5, N.G5, N.C6, N.G5, N.C6].forEach((f, i) => tone(f, i * 0.11, i === 5 ? 0.6 : 0.16, 'triangle', 0.35)),
  finishOk: () => [N.C5, N.E5, N.G5].forEach((f, i) => tone(f, i * 0.13, i === 2 ? 0.5 : 0.18, 'triangle', 0.3)),
  finishBad: () => [N.G4, N.E4, N.C4].forEach((f, i) => tone(f, i * 0.2, i === 2 ? 0.6 : 0.22, 'sawtooth', 0.14)),
};

export function play(name) {
  try { if (SFX[name]) SFX[name](); } catch (e) { /* suara tidak boleh mengganggu permainan */ }
}
