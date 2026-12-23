import { heardAnswer, canContinue, pickQuestion, nextWeight, keyOf, plural } from './logic.js';
import { dogPixels, drawDigits, drawJaw, COLORS, W, H } from './sprite.js';
import * as ear from './listen.js';
import * as voice from './voice.js';

const ROUND = 10, BLOCKS = 10;
const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k)) }; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* приватный режим */ } };
const settings = load('settings', { max: 20, sec: 5, input: 'voice' });
const weights = load('weights', {});
const total = load('total', { bones: 0 });

let mood = 'idle', ctx = null, game = 0, wake = null, pressKey = null;
const screen = (s) => { document.body.dataset.screen = s; };
const status = (t = '') => { if ($('status').textContent !== t) $('status').textContent = t; };
const show = (t) => { $('digits').classList.toggle('on', !!t); drawDigits($('digits'), t || '0', '#2b2320'); };

// ---------- доберман ----------
const dc = $('dog').getContext('2d');
const still = matchMedia('(prefers-reduced-motion: reduce)');
let last = '';
setInterval(() => {
  const px = dogPixels(mood, still.matches && mood !== 'ask' ? 1000 : performance.now());
  const sig = px.map((r) => r.join('')).join('');
  if (sig === last) return;
  last = sig;
  dc.clearRect(0, 0, W, H);
  px.forEach((r, y) => r.forEach((c, x) => { if (c !== '.') { dc.fillStyle = COLORS[c]; dc.fillRect(x, y, 1, 1); } }));
}, 60);

// ---------- меню ----------
for (const el of document.querySelectorAll('#menu input')) {
  el.checked = String(settings[el.name]) === el.value;
  el.onchange = () => { settings[el.name] = /^\d+$/.test(el.value) ? Number(el.value) : el.value; save('settings', settings);
  };
}
function home(message) {
  screen('home'); mood = 'idle'; show('');
  status(message ?? (total.bones ? `Съедено ${total.bones} ${plural(total.bones, 'косточка', 'косточки', 'косточек')}` : 'Доберман спросит. Ответьте вслух. За ошибку укусит.'));
}
$('timer').innerHTML = '<i></i>'.repeat(BLOCKS);
$('keys').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, '←', 0, 'ОК'].map((k) => `<button type="button" data-k="${k}"${k === '←' ? ' aria-label="Стереть"' : ''}>${k}</button>`).join('');
// Цифру берём сразу при касании: click пропадает, если палец съехал или второй коснулся раньше, чем поднялся первый.
$('keys').onpointerdown = (e) => { const k = e.target.dataset?.k; if (k && e.button === 0) pressKey?.(k); };
$('keys').onclick = (e) => { const k = e.target.dataset?.k; if (k && e.detail === 0) pressKey?.(k); }; // экранный диктор
addEventListener('keydown', (e) => { const k = { Enter: 'ОК', Backspace: '←' }[e.key] ?? (/^\d$/.test(e.key) ? e.key : null); if (k && pressKey) { e.preventDefault(); pressKey(k); } });

// ---------- игра ----------
$('play').onclick = start;
$('stop').onclick = () => { quit(); home(); };

function quit() {
  game++; pressKey = null; $('bite').classList.remove('on'); voice.hush(); ear.closeMic();
  wake?.release?.().catch(() => {}); wake = null;
}

async function start() {
  const id = ++game, alive = () => id === game;
  let mode = settings.input, note = '';
  // Звук и микрофон телефон разрешает только прямо по нажатию.
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume();
  voice.hush();
  try { if (navigator.audioSession) navigator.audioSession.type = mode === 'voice' ? 'play-and-record' : 'playback'; } catch { /* старые iOS */ }
  screen('load'); show(''); mood = 'idle';
  if (mode === 'voice') {
    status('Разрешите микрофон, чтобы доберман вас слышал');
    try { await ear.openMic(); } catch {
      if (!alive()) return;
      quit(); return home('Доберман не слышит: микрофон запрещён. Разрешите его в настройках телефона или отвечайте кнопками.');
    }
    if (!alive()) return ear.closeMic();
    try {
      status('Доберман протирает очки…');
      const saved = await ear.isModelSaved();
      await ear.loadModel((p) => { if (alive()) status(p < 1 && !saved ? `Доберман учится понимать речь: ${Math.floor(p * 100)}%. Это только в первый раз.` : 'Доберман протирает очки…'); });
      if (!alive()) return;
      ear.connect(ctx);
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      quit(); return home('Не получилось загрузить слух добермана. Проверьте интернет и нажмите «Играть» ещё раз.');
    }
  }
  await voice.loadVoice().catch(() => {});
  if (!alive()) return;
  navigator.wakeLock?.request('screen').then((w) => { if (alive()) wake = w; else w.release(); }).catch(() => {});
  document.body.dataset.input = mode;
  $('bones').innerHTML = '<i></i>'.repeat(ROUND);
  screen('game');

  const recent = [], retry = [], missed = new Map();
  let bones = 0;
  for (let n = 0; n < ROUND; n++) {
    const again = retry[0]?.at <= n ? retry.shift().q : null;
    const q = again ?? pickQuestion(settings.max, weights, recent);
    const key = keyOf(q.a, q.b);
    recent.push(key); if (recent.length > ROUND) recent.shift();

    mood = 'ask'; status(note); show(''); tick(1);
    // Можно набирать, не дожидаясь конца вопроса: нажатия отдадим ответу.
    const early = [];
    if (mode === 'keys') pressKey = (k) => { early.push(k); status(early.reduce(typeKey, '')); };
    const spoken = await voice.sayQuestion(ctx, q.a, q.b);
    if (!alive()) return;
    note = spoken ? '' : 'Вопрос не прозвучал. Проверьте громкость телефона.';
    if (!spoken) show(`${q.a}×${q.b}`);
    await wait(150);
    if (!alive()) return;
    mood = 'listen'; if (!early.length) status(note);
    const r = await answer(q.answer, settings.sec, mode, alive, early);
    if (!alive()) return;

    weights[key] = nextWeight(weights[key], r.ok, r.seconds); save('weights', weights);
    $('bones').children[n].className = r.ok ? 'got' : 'miss';
    show(`${q.a}×${q.b}=${q.answer}`);
    if (r.ok) {
      bones++; total.bones++; save('total', total);
      mood = 'happy'; status('Верно! Кость заслужена'); voice.bark(ctx);
      await wait(1200);
    } else {
      missed.set(key, q);
      if (!again) retry.push({ q, at: n + 3 });
      status(r.heard == null ? 'Время вышло' : `Время вышло. ${mode === 'keys' ? 'Вы набрали' : 'Я услышал'} ${r.heard}`);
      await bite();
      if (!alive()) return;
      if (await voice.sayQuestion(ctx, q.a, q.b) && alive()) await voice.sayNumber(ctx, q.answer);
      if (!alive()) return;
      await wait(700);
    }
    if (!alive()) return;
  }
  quit();
  screen('end'); show(''); mood = bones >= ROUND / 2 ? 'happy' : 'idle';
  status(`${bones} ${plural(bones, 'косточка', 'косточки', 'косточек')} из ${ROUND}`);
  $('missed').innerHTML = [...missed.values()].map((q) => `<span>${q.a} × ${q.b} = ${q.answer}</span>`).join('');
  $('play').textContent = 'Ещё раз';
}

// ---------- укус ----------
drawJaw($('jaw-up'), false); drawJaw($('jaw-down'), true);
async function bite() {
  mood = 'bite'; voice.chomp(ctx); navigator.vibrate?.([0, 150, 120]);
  const el = $('bite');
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  await wait(850);
  el.classList.remove('on');
}

function tick(left) {
  const on = Math.ceil(left * BLOCKS);
  [...$('timer').children].forEach((el, i) => el.classList.toggle('off', i >= on));
  $('timer').classList.toggle('last', left <= 0.4);
}

const typeKey = (typed, k) => k === '←' ? typed.slice(0, -1) : k !== 'ОК' && typed.length < 3 ? typed + k : typed;

/** Ждёт верный ответ. Ошибку можно исправить, пока есть время. */
function answer(right, seconds, mode, alive, early) {
  return new Promise((done) => {
    let t0 = performance.now(), biting = false;
    let heard = null, since = 0, speaking = 0, typed = '', firstAt = null, pressed = 0;
    const finish = (ok) => {
      clearInterval(loop); ear.stopListening(); pressKey = null;
      done({ ok, heard, seconds: (firstAt ?? performance.now() - t0) / 1000 });
    };
    const loop = setInterval(() => {
      if (!alive()) return finish(false);
      if (biting) return;
      const now = performance.now(), left = 1 - (now - t0) / (seconds * 1000);
      tick(Math.max(0, left));
      // Промежуточный результат меняется («шесть» → «шестнадцать»), поэтому ждём, пока он устоится.
      if (mode === 'voice' && heard === right && since && now - since >= (canContinue(right) ? 650 : 300)) return finish(true);
      // Начал отвечать вовремя: даём договорить.
      // Начал набирать вовремя: даём ввести остальные цифры, но не бесконечно.
      if (typed && now - pressed < 2000 && now - t0 < seconds * 1000 + 4000) return;
      const grace = speaking && now - speaking < 900 ? 1500 : 0;
      if (left <= 0 && now - t0 > seconds * 1000 + grace) finish(false);
    }, 50);
    // Ошибка: укус, часы на это время стоят, потом можно ответить ещё раз.
    const wrong = async (n) => {
      biting = true; ear.stopListening();
      const at = performance.now();
      status(mode === 'keys' ? `${n}? Неверно. Ещё раз` : `Я услышал ${n}. Ещё раз`);
      await bite();
      if (!alive()) return;
      t0 += performance.now() - at; since = 0; speaking = 0; biting = false; mood = 'listen';
      if (mode === 'voice') ear.startListening(hear);
    };
    if (mode === 'keys') {
      pressKey = (k) => {
        if (biting) return;
        typed = typeKey(typed, k); pressed = performance.now();
        status(typed);
        heard = typed ? Number(typed) : null;
        if (heard === right) return finish(true);
        if (k === 'ОК' && typed) { const n = heard; typed = ''; wrong(n); }
      };
      early.forEach((k) => pressKey?.(k));
      return;
    }
    const hear = (text, final) => {
      const n = heardAnswer(text), now = performance.now();
      if (n == null) return;
      if (n !== heard || !since) { since = now; if (n === right) firstAt = now - t0; }
      if (n !== heard || !speaking) speaking = now;
      heard = n;
      if (final) {
        if (n === right) return finish(true);
        wrong(n);
      }
    };
    ear.startListening(hear);
  });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && ['game', 'load'].includes(document.body.dataset.screen)) {
    if (document.body.dataset.screen === 'game') { quit(); home('Пауза. Нажмите «Играть», чтобы продолжить.'); }
  }
});

// ---------- установка на телефон ----------
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (!standalone && ios) { $('hint').hidden = false; $('hint').textContent = 'Чтобы установить: «Поделиться», затем «На экран „Домой“».'; }
let prompt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; $('install').hidden = false; });
addEventListener('appinstalled', () => { $('install').hidden = true; });
$('install').onclick = async () => { await prompt?.prompt(); prompt = null; $('install').hidden = true; };
navigator.serviceWorker?.register('sw.js').catch(console.error);

home();
if (settings.input === 'voice') ear.isModelSaved().then((yes) => yes && ear.loadModel().catch(() => {}));
