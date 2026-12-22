// Пиксельный доберман-учёный. Рисуется левая половина, правая отражается.
export const COLORS = { K: '#120f12', F: '#2f2a31', L: '#4a424d', T: '#bd6a2c', D: '#7d4644', C: '#f4f6f3', S: '#c3ced4', R: '#b3262e', G: '#f0c04a', E: '#d6f0f3', N: '#0b090b', W: '#ffffff', M: '#7a1420', B: '#ffe08a', P: '#ff5a4d' };
export const W = 32, H = 37;
const EARS = [
  '...K........', '...KK.......', '...KFK......', '...KFK......', '...KDFK.....', '...KDFK.....', '...KDDFK....',
];
const EARS_BACK = [
  '............', '............', '............', '.KK.........', '.KFKK.......', '..KDFKK.....', '..KDDFFK....',
];
const HEAD = [
  '...KDDFKKKKK', '...KFDFFFFFF', '...KFFFFFFLL', '...KFFFFFFFL', '...KFTTTFFFF', '...KFFFFFFFF', '...KFFFFFFFF',
  '...KFFFFFFFF', '...KFFFFFFFF', '...KFFFFFFFF', '....KTFFFFFF', '....KTTTFFFF', '.....KTTTFNN', '.....KTTTTNN',
  '.....KTTTTTN', '.....KTTTTTK', '.....KTTTTTK', '......KTTTTT', '......KKKKKK',
];
const BODY = [
  '......KFFFFFFFFF', '....KKKSFFFFFFFF', '..KKCCCSSFTTTTTT', '.KCCCCCCSSTTTTRR', '.KCCCCCCCSSTTTRR', 'KCCCCCCCCCSSTTRR',
  'KCCCCKCCCCCSSTRR', 'KCCCCKCCCCCCSSRR', 'KCCCCKCCCCCCCSSR', 'KCCCCKCSSSSCCCCK', 'KCCCCKCCCCCCCCCK', 'KCCCCKCCCCCCCCCK',
];
const BONE = ['.KK..............KK.', 'KBBKKKKKKKKKKKKKKBBK', 'KBBBBBBBBBBBBBBBBBBK', 'KBBBBBBBBBBBBBBBBBBK', 'KBBKKKKKKKKKKKKKKBBK', '.KK..............KK.'];

/** mood: idle | ask | listen | happy | bite; t в миллисекундах */
export function dogPixels(mood, t = 0) {
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  const put = (x, y, c) => { if (c !== '.' && g[y] && x >= 0 && x < W) g[y][x] = c; };
  const stamp = (rows, x0, y0) => rows.forEach((r, y) => [...r].forEach((c, x) => put(x0 + x, y0 + y, c)));
  const half = (rows, x0, y0) => rows.forEach((r, y) => [...r].forEach((c, x) => { put(x0 + x, y0 + y, c); put(x0 + r.length * 2 - 1 - x, y0 + y, c); }));
  half(BODY, 0, 25);
  const hx = 4 + (mood === 'listen' ? 1 : 0);
  const hy = mood === 'happy' ? Math.floor(t / 180) % 2 : mood === 'bite' ? 1 : 0;
  half([...(mood === 'bite' ? EARS_BACK : EARS), ...HEAD], hx, hy);
  const both = (x, y, c) => { put(hx + x, hy + y, c); put(hx + 23 - x, hy + y, c); };
  // очки: x — от левого края головы, правая линза зеркальная
  for (let x = 4; x <= 9; x++) for (let y = 12; y <= 16; y++) {
    const rim = x === 4 || x === 9 || y === 12 || y === 16;
    if (!((x === 4 || x === 9) && (y === 12 || y === 16))) both(x, y, rim ? 'G' : mood === 'bite' ? 'P' : 'E');
  }
  both(10, 13, 'G'); both(11, 13, 'G');
  // глаза: тяжёлые веки, строгий взгляд
  const blink = (mood === 'idle' || mood === 'listen') && t % 4200 < 130;
  if (mood === 'happy') { both(5, 15, 'N'); both(6, 14, 'N'); both(7, 14, 'N'); both(8, 15, 'N'); }
  else if (blink) for (let x = 5; x <= 8; x++) both(x, 14, 'N');
  else {
    for (const x of [7, 8]) for (const y of [14, 15]) both(x, y, 'N');
    both(8, 13, 'F'); both(7, 13, 'F');
    if (mood === 'bite') { both(6, 13, 'F'); both(8, 14, 'F'); }
  }
  // пасть
  if (mood === 'happy') stamp(BONE, hx + 2, hy + 21);
  else if (mood === 'bite') {
    for (let y = 21; y <= 25; y++) for (let x = 7; x <= 11; x++) both(x, y, 'M');
    for (const x of [7, 9, 11]) both(x, 21, 'W');
    both(7, 22, 'W'); both(8, 25, 'W'); both(10, 25, 'W'); both(8, 24, 'W');
    for (let y = 21; y <= 25; y++) both(6, y, 'K');
    for (let x = 6; x <= 11; x++) both(x, 26, 'K');
  } else if (mood === 'ask' && Math.floor(t / 130) % 2) {
    for (let x = 8; x <= 11; x++) { both(x, 22, 'K'); both(x, 23, 'M'); both(x, 24, 'K'); }
    both(8, 23, 'W');
  } else { for (let x = 8; x <= 11; x++) both(x, 23, 'K'); both(7, 24, 'K'); }
  return g;
}

/** Челюсть на весь экран: зубы вниз (верхняя) или вверх (нижняя). */
export function drawJaw(canvas, up) {
  const w = canvas.width = 54, h = canvas.height = 40, c = canvas.getContext('2d');
  const px = (x, y, col) => { c.fillStyle = col; c.fillRect(x, up ? h - 1 - y : y, 1, 1); };
  for (let x = 0; x < w; x++) {
    const k = x % 9, d = Math.abs(k - 4), fang = Math.floor(x / 9) === 1 || Math.floor(x / 9) === 4;
    const gum = 21 + (d > 2 ? 1 : 0), tip = d === 4 ? 0 : gum + (fang ? 17 : 11) - d * (fang ? 4 : 3);
    for (let y = 0; y < gum; y++) px(x, y, y > gum - 3 ? '#6d0a14' : '#a80f1b');
    for (let y = gum; y < tip; y++) px(x, y, k > 5 ? '#d9cfc0' : '#fffdf5');
  }
}

const F = {
  0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111',
  3: '11110000010000101110000010000111110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110',
  6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110',
  9: '01110100011000101111000010001001100', '×': '00000000001000101010001000101010001', '=': '00000000001111100000111110000000000',
};
/** Рисует «2×8=16» крупными пикселями. */
export function drawDigits(canvas, text, color) {
  canvas.width = Math.max(1, text.length * 6 - 1); canvas.height = 7;
  const c = canvas.getContext('2d');
  c.fillStyle = color;
  [...text].forEach((ch, i) => [...(F[ch] ?? '')].forEach((p, k) => p === '1' && c.fillRect(i * 6 + (k % 5), Math.floor(k / 5), 1, 1)));
}
