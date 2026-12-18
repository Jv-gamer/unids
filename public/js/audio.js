// Efeitos sonoros sintetizados (sem arquivos), narração por voz e vibração.
import { settings } from './profile.js';

let ctx = null, master = null, musicTimer = null;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  master.gain.value = settings.volume;
  return ctx;
}

function tone(freq, { dur = 0.15, type = 'sine', vol = 0.25, when = 0, pan = 0, slide = 0 } = {}) {
  if (!settings.sfx) return;
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + when;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let node = g;
  if (settings.stereo && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); node = p; }
  o.connect(g); node.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

function noise(dur = 0.12, { vol = 0.2, when = 0, pan = 0, freq = 2500 } = {}) {
  if (!settings.sfx) return;
  const c = ac(); if (!c) return;
  const n = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(); s.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  const g = c.createGain(); g.gain.value = vol;
  s.connect(f); f.connect(g);
  let node = g;
  if (settings.stereo && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
  node.connect(master);
  s.start(c.currentTime + when);
}

// Cada cor tem um "timbre" e altura própria: dá para reconhecer a cor só de ouvir.
const COLOR_TONE = {
  R: { f: 262, type: 'sawtooth' }, Y: { f: 392, type: 'triangle' }, G: { f: 330, type: 'square' }, B: { f: 494, type: 'sine' },
};

export const sfx = {
  unlock() { ac(); },
  click() { tone(660, { dur: 0.06, vol: 0.12, type: 'triangle' }); },
  play(pan = 0) { noise(0.1, { vol: 0.28, pan, freq: 3000 }); tone(180, { dur: 0.12, vol: 0.25, pan, slide: 0.6 }); },
  draw(pan = 0) { noise(0.07, { vol: 0.2, pan, freq: 4500 }); noise(0.07, { vol: 0.16, pan, when: 0.08, freq: 4000 }); },
  turn() { tone(660, { dur: 0.14, vol: 0.2 }); tone(880, { dur: 0.22, vol: 0.2, when: 0.12 }); },
  color(c, pan = 0, special) {
    if (c === 'W') { [392, 494, 587, 784].forEach((f, i) => tone(f, { dur: 0.1, vol: 0.16, when: i * 0.06, pan })); return; }
    const t = COLOR_TONE[c] || COLOR_TONE.B;
    tone(t.f, { dur: 0.16, type: t.type, vol: t.type === 'sine' ? 0.25 : 0.12, pan });
    if (special) tone(t.f * 1.5, { dur: 0.12, type: t.type, vol: 0.1, when: 0.1, pan });
  },
  error() { tone(150, { dur: 0.22, type: 'sawtooth', vol: 0.18 }); },
  nope() { tone(220, { dur: 0.12, type: 'square', vol: 0.1 }); tone(180, { dur: 0.14, type: 'square', vol: 0.1, when: 0.1 }); },
  skip(pan = 0) { tone(500, { dur: 0.18, type: 'square', vol: 0.12, slide: 0.4, pan }); },
  reverse() { tone(300, { dur: 0.3, type: 'triangle', vol: 0.2, slide: 2.4 }); tone(600, { dur: 0.3, type: 'triangle', vol: 0.15, slide: 0.5, when: 0.15 }); },
  plus(n) { for (let i = 0; i < Math.min(n, 4); i++) tone(200 + i * 40, { dur: 0.12, type: 'sawtooth', vol: 0.18, when: i * 0.08 }); },
  emoji() { tone(880, { dur: 0.08, vol: 0.15 }); tone(1175, { dur: 0.1, vol: 0.15, when: 0.07 }); },
  alert() { for (let i = 0; i < 3; i++) tone(1000, { dur: 0.09, type: 'square', vol: 0.15, when: i * 0.14 }); },
  unids() { tone(523, { dur: 0.12, vol: 0.22 }); tone(659, { dur: 0.12, vol: 0.22, when: 0.1 }); tone(784, { dur: 0.3, vol: 0.25, when: 0.2 }); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, { dur: 0.22, type: 'triangle', vol: 0.25, when: i * 0.13 })); },
  lose() { [392, 349, 330, 262].forEach((f, i) => tone(f, { dur: 0.3, type: 'triangle', vol: 0.2, when: i * 0.2 })); },
  join() { tone(587, { dur: 0.12, vol: 0.18 }); tone(784, { dur: 0.16, vol: 0.18, when: 0.1 }); },
  coin() { tone(1319, { dur: 0.08, vol: 0.15 }); tone(1760, { dur: 0.2, vol: 0.15, when: 0.07 }); },
};

// Música de fundo suave (pentatônica gerada em tempo real).
export function setMusic(on) {
  clearInterval(musicTimer); musicTimer = null;
  if (!on || !settings.music) return;
  const scale = [262, 294, 330, 392, 440, 523];
  let i = 0;
  musicTimer = setInterval(() => {
    if (!settings.music || document.hidden) return;
    const f = scale[(i * 3 + (Math.random() * 3 | 0)) % scale.length];
    tone(f, { dur: 1.2, type: 'sine', vol: 0.04 });
    if (i % 4 === 0) tone(f / 2, { dur: 1.8, type: 'triangle', vol: 0.04 });
    i++;
  }, 650);
}

export function vibrate(p) { if (settings.haptics && navigator.vibrate) navigator.vibrate(p); }

// ---------- fala ----------
let voice = null;
function pickVoice() {
  const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  voice = vs.find(v => /pt[-_]BR/i.test(v.lang)) || vs.find(v => /^pt/i.test(v.lang)) || null;
}
if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

export function speak(text, { pitch = 1, interrupt = false, onstart } = {}) {
  if (!window.speechSynthesis || !text) return;
  if (interrupt) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'pt-BR'; if (voice) u.voice = voice;
  if (onstart) u.onstart = onstart;
  u.rate = settings.rate; u.pitch = pitch; u.volume = Math.min(1, settings.volume + 0.2);
  speechSynthesis.speak(u);
}

const live = () => document.getElementById('live');
const liveNow = () => document.getElementById('liveNow');
/** Fala conforme a configuração: leitor de tela (aria-live) ou narração do próprio jogo. */
export function say(text, { urgent = false, pitch = 1, interrupt = false } = {}) {
  if (!text) return;
  if (settings.sr) {
    const el = urgent ? liveNow() : live();
    if (el) { el.textContent = ''; setTimeout(() => { el.textContent = text; }, 40); }
  } else if (settings.narration) {
    speak(text, { pitch, interrupt: interrupt || urgent });
  }
}

/** Para a fala do narrador na hora. */
export function stopSpeech() { if (window.speechSynthesis) speechSynthesis.cancel(); }
