// Голос добермана: готовые мужские записи (voice/*.bin). Если файл не загрузился, говорит сам телефон.
import { toWords } from './logic.js';
let pack = null;
let playing = null;

export function loadVoice() {
  pack ??= Promise.all([
    fetch('voice/dmitri.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
    fetch('voice/dmitri.bin').then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }),
  ]).then(([index, data]) => ({ index, data })).catch((e) => { pack = null; throw e; });
  return pack;
}

export function hush() {
  const p = playing; playing = null;
  try { p?.source.stop(); } catch { /* уже закончил */ }
  p?.done(false);
  window.speechSynthesis?.cancel();
}

function playBuffer(ctx, buffer) {
  return new Promise((resolve) => {
    const source = ctx.createBufferSource();
    let guard;
    const done = (ok) => { clearTimeout(guard); if (playing?.source === source) playing = null; resolve(ok); };
    source.buffer = buffer; source.connect(ctx.destination);
    source.onended = () => done(true);
    guard = setTimeout(() => done(ctx.state === 'running'), buffer.duration * 1000 + 700);
    playing = { source, done };
    source.start();
  });
}

function systemVoice(text) {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) return resolve(false);
    const t0 = performance.now(), u = new SpeechSynthesisUtterance(text);
    const guard = setTimeout(() => resolve(false), 5000);
    const end = (ok) => { clearTimeout(guard); resolve(ok); };
    u.lang = 'ru-RU'; u.voice = speechSynthesis.getVoices().find((v) => /^ru/i.test(v.lang)) ?? null;
    u.onend = () => end(performance.now() - t0 > 250); u.onerror = () => end(false);
    systemVoice.keep = u; // иначе часть браузеров теряет событие end
    speechSynthesis.speak(u);
  });
}

/** key: "2x8" (вопрос) или "16" (ответ). true, если фраза прозвучала. */
async function speak(ctx, key, text) {
  try {
    const { index, data } = await loadVoice();
    const [from, size] = index[key];
    return await playBuffer(ctx, await ctx.decodeAudioData(data.slice(from, from + size)));
  } catch (e) { console.warn('voice', e); return systemVoice(text); }
}
export const sayQuestion = (ctx, a, b) => speak(ctx, `${a}x${b}`, `${toWords(a)} на ${toWords(b)}`);
export const sayNumber = (ctx, n) => speak(ctx, String(n), toWords(n));

function tone(ctx, from, to, at, len, type, vol) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
}
function noise(ctx, at, len, freq, vol) {
  const t = ctx.currentTime + at, b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(ctx.destination); s.start(t);
}
export const bark = (ctx) => [0, 0.2].forEach((at) => { tone(ctx, 260, 80, at, 0.14, 'sawtooth', 0.2); noise(ctx, at, 0.1, 1400, 0.3); });
/** Щелчок челюстей ровно в момент, когда они смыкаются на экране. */
export const chomp = (ctx) => { tone(ctx, 95, 60, 0, 0.16, 'sawtooth', 0.25); noise(ctx, 0.16, 0.09, 3200, 0.7); tone(ctx, 150, 45, 0.16, 0.22, 'square', 0.3); };
