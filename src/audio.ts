// All sound is synthesised with Web Audio: no audio files.
// Music: an original, breezy steel-pan style tune in C major over a soft bass.

let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, verb: ConvolverNode;
const KEY = 'tidepeek';
const prefs = { music: localStorage.getItem(`${KEY}.music`) !== '0', sfx: localStorage.getItem(`${KEY}.sfx`) !== '0' };
const MUSIC_VOL = 0.32;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
  verb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.5, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
  verb.buffer = buf;
  const wet = ctx.createGain(); wet.gain.value = 0.4; verb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? MUSIC_VOL : 0; musicBus.connect(master); musicBus.connect(verb);
  return ctx;
}
export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !timer) startMusic();
}
export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) {
  prefs.music = on; localStorage.setItem(`${KEY}.music`, on ? '1' : '0');
  if (ctx) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.1);
}
export function setSfx(on: boolean) {
  prefs.sfx = on; localStorage.setItem(`${KEY}.sfx`, on ? '1' : '0');
  if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
function tone(bus: AudioNode, t: number, f: number, vol: number, dur: number, type: OscillatorType = 'sine', f2?: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
// music-box tine: sine plus a bright, fast-decaying overtone
function tine(bus: AudioNode, t: number, f: number, vol: number) {
  tone(bus, t, f, vol, 1.4, 'sine');
  tone(bus, t, f * 4.02, vol * 0.25, 0.25, 'sine');
}
function noiseHit(t: number, vol: number, dur: number, freq: number) {
  const c = ctx!;
  const b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(sfxBus); n.start(t);
}

export type Sfx = 'flip' | 'match' | 'miss' | 'tide' | 'win' | 'click' | 'best';
// steel-pan style note: a sine with a slightly sharp fifth partial and fast decay
function pan(bus: AudioNode, t: number, f: number, vol: number) {
  tone(bus, t, f, vol, 0.7, 'sine');
  tone(bus, t, f * 2.01, vol * 0.3, 0.35, 'sine');
  tone(bus, t, f * 3.02, vol * 0.12, 0.18, 'sine');
}
let streak = 0;
export function resetStreak() { streak = 0; }
export function sfx(kind: Sfx) {
  const c = ensure(); if (!c || !prefs.sfx) return;
  const t = c.currentTime + 0.005;
  switch (kind) {
    case 'flip': noiseHit(t, 0.06, 0.06, 2600); tone(sfxBus, t, 520, 0.03, 0.06, 'sine', 700); break;
    case 'match': { const sc = [72, 74, 76, 79, 81, 84, 86, 88]; const m = sc[Math.min(sc.length - 1, streak++)]; pan(sfxBus, t, mtof(m), 0.09); pan(sfxBus, t + 0.08, mtof(m + 7), 0.06); break; }
    case 'miss': streak = 0; tone(sfxBus, t, 300, 0.07, 0.25, 'sine', 160); tone(sfxBus, t + 0.08, 240, 0.05, 0.25, 'sine', 120); break;
    case 'tide': noiseHit(t, 0.12, 0.9, 700); noiseHit(t + 0.2, 0.08, 0.8, 1200); break;
    case 'win': [72, 76, 79, 84, 88, 91].forEach((m, i) => pan(sfxBus, t + i * 0.09, mtof(m), 0.09)); break;
    case 'best': [79, 84, 88, 91].forEach((m, i) => tine(sfxBus, t + i * 0.1, mtof(m), 0.08)); break;
    case 'click': pan(sfxBus, t, mtof(84), 0.05); break;
  }
}

// ---- music: 4/4 at 100 BPM, eighth notes, C major ----
let timer = 0, step = 0, next = 0;
const E8 = 60 / 100 / 2;
// C – Am – F – G
const ROOTS = [36, 33, 41, 43];
const CHORD = [[0, 4, 7], [0, 3, 7], [0, 4, 7], [0, 4, 7]];
const MEL = [
  [76, -1, 79, 76, -1, 72, 74, -1], [76, -1, 72, -1, 69, -1, -1, -1],
  [77, -1, 81, 77, -1, 74, 76, -1], [74, -1, 71, -1, 67, -1, -1, -1],
];
const BASS = [0, -1, -1, 7, 12, -1, 7, -1];
function scheduleStep(t: number, s: number) {
  const bar = Math.floor(s / 8) % 4, pos = s % 8, cycle = Math.floor(s / 32);
  const r = ROOTS[bar], ch = CHORD[bar];
  if (BASS[pos] >= 0) tone(musicBus, t, mtof(r + BASS[pos]), 0.1, E8 * 1.6, 'triangle');
  if (pos === 2 || pos === 6) for (const k of ch) pan(musicBus, t, mtof(r + 24 + k), 0.018);
  const n = MEL[bar][pos];
  if (cycle % 2 === 1 && n > 0) pan(musicBus, t, mtof(n), 0.045);
}
function startMusic() {
  const c = ctx!;
  next = c.currentTime + 0.1;
  timer = window.setInterval(() => {
    if (c.state !== 'running') return;
    while (next < c.currentTime + 0.25) { scheduleStep(next, step++); next += E8; }
  }, 40);
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else { ctx.resume(); next = ctx.currentTime + 0.1; }
});
