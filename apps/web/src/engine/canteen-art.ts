import type { Guess } from '../../../api/src/canteen.ts';
import { LANG } from '../i18n';

type Ctx = CanvasRenderingContext2D;
const INTER = '"Inter Variable", sans-serif', COND = `'Barlow Condensed', ${INTER}`, SERIF = "'Instrument Serif', serif";
export const COLUMNS = 20, ROWS = 4;
const row = (left: string, right = '') => { const s = [...left.toLocaleUpperCase(LANG)].slice(0, COLUMNS - (right ? right.length + 1 : 0)).join(''); return s + right.padStart(COLUMNS - s.length); };
const middle = (s: string) => ' '.repeat(Math.max(0, Math.floor((COLUMNS - s.length) / 2))) + s;

/** What the flaps show: a heading and the three thoughts of the robot, or a few lines in the middle. */
export const guessRows = (heading: string, guesses: Guess[]) => [row(middle(heading)), ...[0, 1, 2].map((i) => (guesses[i] ? row(guesses[i].word, `${guesses[i].sure}%`) : row('')))];
export const restRows = (lines: string[]) => [row(''), ...[0, 1, 2].map((i) => row(middle(lines[i] ?? '')))];

/** The split-flap board: twenty letters in each of four rows. `hit` is the row of the right word. */
export function drawFlaps(c: Ctx, w: number, h: number, rows: string[], hit = -1) {
  c.fillStyle = '#0a0c0c'; c.fillRect(0, 0, w, h);
  const cw = (w * 0.976) / COLUMNS, ch = (h * 0.94) / ROWS;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${ch * 0.74}px ${COND}`;
  for (let j = 0; j < ROWS; j++) {
    const y = h * 0.03 + j * ch + ch * 0.05, high = ch * 0.9, g = c.createLinearGradient(0, y, 0, y + high), green = hit === j;
    for (const [at, color] of green ? [[0, '#237a52'], [0.49, '#1b6342'], [0.51, '#1f6d49'], [1, '#164f35']] as const : [[0, '#2c3134'], [0.49, '#1f2325'], [0.51, '#25292c'], [1, '#191c1e']] as const) g.addColorStop(at, color);
    for (let i = 0; i < COLUMNS; i++) {
      const x = w * 0.012 + i * cw, sign = [...(rows[j] ?? '')][i] ?? ' ';
      c.fillStyle = g; c.beginPath(); c.roundRect(x + cw * 0.04, y, cw * 0.92, high, h * 0.012); c.fill();
      c.fillStyle = green ? '#ffffff' : j ? '#f7f2e4' : '#e9c97e';
      if (sign !== ' ') c.fillText(sign, x + cw / 2, y + high * 0.53, cw * 0.84);
      c.fillStyle = '#000000b0'; c.fillRect(x + cw * 0.04, y + high * 0.49, cw * 0.92, high * 0.02);
    }
  }
}

/** The till while nobody stands at it: a card on the left, the robot and its board beside it. */
export function drawTill(c: Ctx, w: number, h: number, title: string, stamps: boolean[]) {
  const k = w / 1440, box = (x: number, y: number, a: number, b: number, r: number, color: string) => { c.fillStyle = color; c.beginPath(); c.roundRect(x * k, y * k, a * k, b * k, r * k); c.fill(); };
  c.fillStyle = '#efe5cf'; c.fillRect(0, 0, w, h); c.fillStyle = '#123c3d'; c.fillRect(0, 0, w, 56 * k);
  c.font = `400 ${29 * k}px ${SERIF}`; c.fillStyle = '#fdf6e6'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(title, 72 * k, 30 * k);
  box(32, 80, 372, 520, 18, '#ef6f52'); box(32, 92, 372, 508, 12, '#fffaf0'); box(58, 150, 250, 40, 6, '#17292a');
  for (let i = 0; i < 4; i++) box(58, 262 + i * 46, 200, 12, 4, '#17292a66');
  box(440, 80, 220, 150, 34, '#f4f1ea'); box(453, 93, 194, 124, 24, '#0c1719'); for (const x of [502, 576]) box(x, 125, 22, 34, 11, '#7fe0ff');
  box(440, 272, 560, 262, 12, '#14191a'); for (let i = 0; i < 3; i++) box(460, 322 + i * 66, 520, 56, 6, '#262b2e');
  box(440, 552, 560, 236, 14, '#fffaf0');
  stamps.forEach((done, i) => { c.beginPath(); c.arc((90 + i * 84) * k, 700 * k, 32 * k, 0, 7); c.lineWidth = 4 * k; c.strokeStyle = done ? '#1f6a48' : '#17292a66'; c.stroke(); if (done) { c.fillStyle = '#1f7a5040'; c.fill(); } });
}
