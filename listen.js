// Слух добермана: микрофон + Vosk. Всё считается в телефоне, звук никуда не отправляется.
import { grammar } from './logic.js';
const PARTS = 6, TOTAL = 46234369, CACHE = 'dog-model-v1';
let model, rec, stream, node, source, open = false, onHeard = () => {};

export async function isModelSaved() {
  try { return !!(await (await caches.open(CACHE)).match('model/part5.bin')); } catch { return false; }
}

async function fetchPart(i, onBytes) {
  const url = `model/part${i}.bin`;
  let cache = null;
  try { cache = await caches.open(CACHE); } catch { /* приватный режим */ }
  const hit = cache && await cache.match(url);
  if (hit) { const b = await hit.blob(); onBytes(b.size); return b; }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`model ${res.status}`);
  const chunks = [], reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); onBytes(value.length);
  }
  const blob = new Blob(chunks);
  try { await cache?.put(url, new Response(blob)); } catch { /* мало места: просто скачаем снова */ }
  return blob;
}

const loadScript = (src) => new Promise((ok, no) => {
  if (window.Vosk) return ok();
  const s = document.createElement('script');
  s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('vosk.js')); };
  document.head.append(s);
});

let loading = null;
export function loadModel(onProgress = () => {}) {
  progress = onProgress;
  loading ??= doLoad().catch((e) => { loading = null; throw e; });
  return loading;
}
let progress = () => {};
async function doLoad() {
  navigator.storage?.persist?.().catch(() => {});
  let got = 0;
  const parts = [];
  for (let i = 0; i < PARTS; i++) parts.push(await fetchPart(i, (n) => { got += n; progress(Math.min(1, got / TOTAL)); }));
  await loadScript('vosk.js');
  const url = URL.createObjectURL(new Blob(parts));
  try {
    model = await new Promise((ok, no) => {
      const m = new Vosk.Model(url, -2);
      m.on('load', (e) => (e.result ? ok(m) : no(new Error('model load'))));
      m.on('error', (e) => no(new Error(e.error)));
      setTimeout(() => no(new Error('model timeout')), 60000);
    });
  } finally { URL.revokeObjectURL(url); }
}

/** Вызывать по нажатию кнопки, иначе iPhone не даст микрофон. */
export async function openMic() {
  if (stream?.getAudioTracks()[0]?.readyState === 'live') return;
  // Подавление эха переводит телефон в режим звонка, и голос звучит глухо. Оно не нужно: пока доберман говорит, микрофон не слушаем.
  stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: 1 } });
}

export function connect(ctx) {
  if (!rec) {
    rec = new model.KaldiRecognizer(ctx.sampleRate, grammar());
    rec.on('partialresult', (m) => open && m.result.partial && onHeard(m.result.partial, false));
    rec.on('result', (m) => open && m.result.text && onHeard(m.result.text, true));
  }
  source?.disconnect(); node?.disconnect();
  source = ctx.createMediaStreamSource(stream);
  node = ctx.createScriptProcessor(4096, 1, 1);
  node.onaudioprocess = (e) => { if (open) rec.acceptWaveformFloat(new Float32Array(e.inputBuffer.getChannelData(0)), ctx.sampleRate); };
  source.connect(node); node.connect(ctx.destination);
}

export function startListening(cb) { onHeard = cb; open = true; }
export function stopListening() {
  if (!open) return;
  open = false;
  rec?.retrieveFinalResult(); // сбрасывает хвост прошлой фразы
}
export function closeMic() {
  stopListening();
  source?.disconnect(); node?.disconnect(); source = node = null;
  stream?.getTracks().forEach((t) => t.stop()); stream = null;
}
