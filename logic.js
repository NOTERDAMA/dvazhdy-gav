// Числа словами, разбор услышанного и выбор примеров. Без браузера, проверяется тестами.
const UNITS = ['ноль', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять',
  'десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать',
  'семнадцать', 'восемнадцать', 'девятнадцать'];
const TENS = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
const HUNDREDS = ['', 'сто', 'двести', 'триста', 'четыреста'];

export function toWords(n) {
  if (n === 0) return UNITS[0];
  const out = [];
  if (n >= 100) out.push(HUNDREDS[Math.floor(n / 100)]);
  const r = n % 100;
  if (r >= 20) {
    out.push(TENS[Math.floor(r / 10)]);
    if (r % 10) out.push(UNITS[r % 10]);
  } else if (r) out.push(UNITS[r]);
  return out.join(' ');
}

const WORDS = new Map([['одна', { v: 1, kind: 'unit' }], ['две', { v: 2, kind: 'unit' }]]);
UNITS.forEach((w, v) => WORDS.set(w, { v, kind: v === 0 ? 'zero' : v < 10 ? 'unit' : 'teen' }));
TENS.forEach((w, i) => w && WORDS.set(w, { v: i * 10, kind: 'ten' }));
HUNDREDS.forEach((w, i) => w && WORDS.set(w, { v: i * 100, kind: 'hundred' }));

/** «два на восемь шестнадцать» → [2, 8, 16] */
export function parseNumbers(text) {
  const out = [];
  let prev = null;
  for (const token of text.toLowerCase().split(/\s+/)) {
    const w = WORDS.get(token);
    if (!w) { prev = null; continue; }
    const joins = (prev === 'hundred' && ['ten', 'teen', 'unit'].includes(w.kind)) || (prev === 'ten' && w.kind === 'unit');
    if (joins) out[out.length - 1] += w.v;
    else out.push(w.v);
    prev = w.kind;
  }
  return out;
}

/** Последнее названное число считаем ответом. */
export function heardAnswer(text) {
  const nums = parseNumbers(text);
  return nums.length ? nums[nums.length - 1] : null;
}

/** После «двадцать» может прозвучать «четыре», поэтому такие числа надо дослушать. */
export function canContinue(n) {
  return n > 0 && (n % 100 === 0 || (n % 10 === 0 && n % 100 >= 20));
}

/** Все фразы, которые распознаватель вообще может услышать. */
export function grammar() {
  const set = new Set(['одна', 'две', 'на', 'это', 'будет', 'дважды', 'трижды']);
  for (let n = 0; n <= 400; n++) set.add(toWords(n));
  return JSON.stringify([...set, '[unk]']);
}

export const keyOf = (a, b) => `${Math.min(a, b)}x${Math.max(a, b)}`;

/** Трудные примеры встречаются чаще, лёгкие реже. */
export function pickQuestion(max, weights, recent, rnd = Math.random) {
  const pool = [];
  let total = 0;
  for (let a = 1; a <= max; a++) for (let b = 1; b <= max; b++) {
    const key = keyOf(a, b);
    if (recent.includes(key)) continue;
    const w = (weights[key] ?? 1) * (a === 1 || b === 1 ? 0.2 : 1);
    total += w;
    pool.push([a, b, total]);
  }
  const r = rnd() * total;
  const [a, b] = pool.find((p) => r < p[2]) ?? pool[pool.length - 1];
  return { a, b, answer: a * b };
}

export function nextWeight(old = 1, ok, seconds) {
  if (!ok) return Math.min(8, old * 2 + 1);
  return Math.max(0.3, old * (seconds <= 3 ? 0.5 : 0.85));
}

export function plural(n, one, few, many) {
  const d = n % 10, h = n % 100;
  if (d === 1 && h !== 11) return one;
  return d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
}
