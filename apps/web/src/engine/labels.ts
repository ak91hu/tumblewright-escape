import '@fontsource-variable/caveat/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import * as THREE from 'three/webgpu';
import type { Label } from '@tumblewright/scene';
import type { State } from '../api';
import { clock, parts, SAMPLE, SIGNS, t } from '../i18n';
import { lit, PLACES, type Place } from './materials';
import { drawFlaps } from './canteen-art';
import { drawConsole, drawEye, drawInterlock, drawMark, drawPhotos } from './parcel-art';

type Ctx = CanvasRenderingContext2D;
interface Art {
  /** Canvas pixels per metre. */
  ppm: number;
  /** Screens glow; paper is lit by the room. */
  glow?: number;
  transparent?: boolean;
  rough?: number;
  draw(c: Ctx, w: number, h: number): void;
}

const INTER = '"Inter Variable", sans-serif', HAND = '"Caveat Variable", cursive', MONO = '"JetBrains Mono Variable", monospace';
export const fontsReady = () => Promise.all([`600 40px ${INTER}`, `300 40px ${INTER}`, `700 40px ${HAND}`, `500 40px ${MONO}`, "700 40px 'Barlow Condensed'", "400 40px 'Instrument Serif'"].map((f) => document.fonts.load(f, SAMPLE)));

const fill = (c: Ctx, w: number, h: number, color: string) => { c.fillStyle = color; c.fillRect(0, 0, w, h); };
const write = (c: Ctx, text: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'center', most = Infinity) => {
  // A line that is too long for its sign becomes narrower.
  c.font = font; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(text, x, y, Math.min(most, room(c, x, align)));
};
/** Space between a point and the edges of the picture. */
const room = (c: Ctx, x: number, align: CanvasTextAlign) => { const { e } = c.getTransform(), at = e + x, w = c.canvas.width; return Math.max(1, 0.97 * (align === 'center' ? 2 * Math.min(at, w - at) : align === 'left' ? w - at : at)); };
let strokes = 1;
const jitter = (k: number) => { strokes = (strokes * 16807) % 2147483647; return (strokes / 2147483647 - 0.5) * 2 * k; };
/** Handwriting: every letter has its own slant, size and place on a wavy baseline, so no two are alike; the ink bleeds a little. */
function hand(c: Ctx, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', tilt = 0) {
  c.font = `700 ${size}px ${HAND}`;
  size *= Math.min(1, room(c, x, align) / c.measureText(text).width);
  c.save();
  c.translate(x, y); c.rotate(tilt);
  c.shadowColor = color; c.shadowBlur = size * 0.035;
  c.font = `700 ${size}px ${HAND}`; c.fillStyle = color; c.textAlign = 'left'; c.textBaseline = 'middle';
  const total = c.measureText(text).width, phase = jitter(3);
  let at = align === 'center' ? -total / 2 : align === 'right' ? -total : 0;
  for (const [i, letter] of [...text].entries()) {
    const w = c.measureText(text.slice(0, i + 1)).width - c.measureText(text.slice(0, i)).width;
    c.save();
    c.translate(at + w / 2, Math.sin(i * 0.8 + phase) * size * 0.022 + jitter(size * 0.014));
    c.transform(1 + jitter(0.045), jitter(0.03), jitter(0.07), 1 + jitter(0.05), 0, 0);
    c.globalAlpha *= 0.93 + jitter(0.07);
    c.fillText(letter, -w / 2, 0);
    c.restore();
    at += w;
  }
  c.restore();
}

function paperTexture(c: Ctx, w: number, h: number, base: [number, number, number], grain = 9) {
  const image = c.createImageData(w, h);
  let s = 9;
  for (let i = 0; i < w * h; i++) {
    s = (s * 16807) % 2147483647;
    const v = ((s / 2147483647) - 0.5) * grain, light = 1 - 0.07 * (Math.floor(i / w) / h);
    for (let k = 0; k < 3; k++) image.data[i * 4 + k] = (base[k] + v) * light;
    image.data[i * 4 + 3] = 255;
  }
  c.putImageData(image, 0, 0);
}
const sticky = (lines: string[], base: [number, number, number], size = 0.2): Art => ({
  ppm: 11000, rough: 0.8,
  draw(c, w, h) {
    paperTexture(c, w, h, base);
    const g = c.createLinearGradient(0, 0, 0, h * 0.2);
    g.addColorStop(0, 'rgba(90,70,0,.16)'); g.addColorStop(1, 'rgba(90,70,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h * 0.2);
    lines.forEach((line, i) => {
      const widest = w * 0.86, y = h * (0.5 + (i - (lines.length - 1) / 2) * 0.36);
      c.font = `700 ${h * size}px ${HAND}`;
      hand(c, line, w / 2, y, h * size * Math.min(1, widest / c.measureText(line).width), '#1c2f63', 'center', -0.05);
    });
  },
});
const YELLOW: [number, number, number] = [238, 222, 120];

export function drawLockscreen(c: Ctx, w: number, h: number) {
  const k = w / 1920;
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#1b2230'); g.addColorStop(0.55, '#121720'); g.addColorStop(1, '#0d1117');
  fill(c, w, h, '#000'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (const [x, y, r, color] of [[0.72, 0.18, 0.5, '59,74,99'], [0.18, 0.85, 0.4, '42,58,51']] as const) {
    const q = c.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * w);
    q.addColorStop(0, `rgba(${color},.85)`); q.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = q; c.fillRect(0, 0, w, h);
  }
  write(c, 'Tumblewright', 44 * k, 52 * k, `600 ${20 * k}px ${INTER}`, '#c9d1dc', 'left');
  write(c, clock(0), w / 2, 240 * k, `300 ${168 * k}px ${INTER}`, '#f3f5f8');
  write(c, t('lock.date'), w / 2, 352 * k, `400 ${30 * k}px ${INTER}`, '#d5dbe4');
  c.fillStyle = '#5a6b86'; c.beginPath(); c.arc(w / 2, 660 * k, 60 * k, 0, 7); c.fill();
  write(c, t('sign.initials'), w / 2, 662 * k, `500 ${44 * k}px ${INTER}`, '#fff');
  write(c, t('sign.name'), w / 2, 760 * k, `500 ${34 * k}px ${INTER}`, '#fff');
  write(c, 'k.horvath', w / 2, 798 * k, `400 ${20 * k}px ${INTER}`, '#b9c2cf');
  c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.roundRect(w / 2 - 220 * k, 830 * k, 440 * k, 58 * k, 12 * k); c.fill();
  write(c, t('lock.password'), w / 2 - 198 * k, 860 * k, `400 ${22 * k}px ${INTER}`, '#c9d1dc', 'left');
  write(c, t('lock.locked'), w / 2, 920 * k, `400 ${18 * k}px ${INTER}`, '#9aa5b4');
}

function drawDesktop(c: Ctx, w: number, h: number) {
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#22304a'); g.addColorStop(1, '#121a28');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#0a0f18'; c.fillRect(0, h * 0.94, w, h * 0.06);
  [t('os.helpdesk'), t('os.mail'), t('os.notes')].forEach((name, i) => {
    c.fillStyle = ['#2f6fde', '#3a7be8', '#d9a53a'][i]; c.beginPath(); c.roundRect(w * 0.03, h * (0.06 + i * 0.15), w * 0.04, w * 0.04, 14); c.fill();
    write(c, name, w * 0.05, h * (0.06 + i * 0.15) + w * 0.05, `500 ${w * 0.009}px ${INTER}`, '#e5eaf2');
  });
}

function drawTv(c: Ctx, w: number, h: number) {
  const k = w / 1920;
  fill(c, w, h, '#111418');
  write(c, t('rb.control'), 48 * k, 50 * k, `600 ${32 * k}px ${INTER}`, '#e8ecf1', 'left');
  write(c, `● ${t('rb.connected')}`, w - 48 * k, 50 * k, `500 ${24 * k}px ${INTER}`, '#5fc79b', 'right');
  c.strokeStyle = '#262b33'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 96 * k); c.lineTo(w, 96 * k); c.moveTo(w - 520 * k, 96 * k); c.lineTo(w - 520 * k, h); c.stroke();
  [...parts('sign.todo'), '', 'while (!atGoal()) {', '  // ...', '}'].forEach((line, i) => {
    write(c, String(i + 1), 70 * k, (170 + i * 52) * k, `400 ${28 * k}px ${MONO}`, '#4b5563', 'right');
    write(c, line, 100 * k, (170 + i * 52) * k, `400 ${28 * k}px ${MONO}`, line.startsWith('//') || line.includes('...') ? '#6b7686' : '#d7deea', 'left');
  });
  [[t('rb.copy'), '#1f2630', '#e8ecf1'], [t('rb.test'), '#2b6fd6', '#fff'], [t('rb.submit'), '#e8ecf1', '#111418']].forEach(([text, bg, fg], i) => {
    c.fillStyle = bg; c.beginPath(); c.roundRect(w - 480 * k, (140 + i * 94) * k, 440 * k, 72 * k, 12 * k); c.fill();
    write(c, text, w - 260 * k, (177 + i * 94) * k, `600 ${26 * k}px ${INTER}`, fg);
  });
  write(c, t('sign.useDisplay'), w - 260 * k, h - 60 * k, `500 ${24 * k}px ${INTER}`, '#9aa4b2');
}

const plain = (ppm: number, draw: Art['draw'], extra: Partial<Art> = {}): Art => ({ ppm, draw, transparent: true, rough: 0.6, ...extra });
const sign = (text: string): Art => plain(900, (c, w, h) => write(c, text, w / 2, h / 2, `600 ${h * 0.6}px ${INTER}`, '#15171b'));
const onFloor = (text: string, color: string): Art => plain(700, (c, w, h) => write(c, text, w / 2, h / 2, `700 ${h * 0.75}px ${INTER}`, color));

/** A strip of masking tape, torn off at both ends, with a few words in felt pen. */
const tape = (text: string): Art => plain(2600, (c, w, h) => {
  c.beginPath(); c.moveTo(h * 0.1, 0);
  for (const [from, to, y0, y1] of [[w - h * 0.12, w - h * 0.12, 0, h], [h * 0.1, h * 0.1, h, 0]]) for (let i = 0; i <= 9; i++) c.lineTo(from + ((to - from) * i) / 9 + jitter(h * 0.07), y0 + ((y1 - y0) * i) / 9);
  c.closePath(); c.fillStyle = '#d8cda6'; c.fill(); c.save(); c.clip();
  // Fine creases across, and a shade where the thumb pressed it down.
  for (let i = 0; i < w / 5; i++) { c.fillStyle = i % 2 ? 'rgba(255,250,225,.2)' : 'rgba(120,98,50,.1)'; c.fillRect(i * 5 + jitter(4), 0, 1 + Math.abs(jitter(2)), h); }
  c.fillStyle = 'rgba(90,70,35,.13)'; c.fillRect(0, h * 0.9, w, h * 0.1); c.restore();
  // Long words are written smaller, so that they end before the torn edge.
  c.font = `700 ${h * 0.72}px ${HAND}`;
  hand(c, text, w / 2, h * 0.52, h * 0.72 * Math.min(1, (w * 0.84) / c.measureText(text).width), '#20222c', 'center', 0.006);
});

/** Dark plate with the number of the floor, as in flood.py. */
const floorSign = (n: string, name: string, detail: string): Art => ({ ppm: 1100, rough: 0.45, draw(c, w, h) {
  fill(c, w, h, '#14171a');
  write(c, n, w / 2, h * 0.35, `500 ${h * 0.42}px 'Barlow Condensed', ${INTER}`, '#e6e6e1'); write(c, name, w / 2, h * 0.72, `600 ${h * 0.075}px 'Barlow Condensed', ${INTER}`, '#dcdcd7'); write(c, detail, w / 2, h * 0.82, `400 ${h * 0.05}px ${INTER}`, '#b9bab6');
} });
/** Spray paint: soft strokes, overspray and runs. */
function spray(c: Ctx, w: number, h: number, lines: string[], rgb: string) {
  c.clearRect(0, 0, w, h);
  let s = 77; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  lines.forEach((line, i) => {
    const size = h * 0.42; c.save(); c.translate(w / 2, h * (0.27 + i * 0.47)); c.rotate((r() - 0.5) * 0.06); c.font = `700 ${size}px 'Barlow Condensed', ${INTER}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = c.lineCap = 'round';
    for (const [blur, a, lw] of [[18, 0.35, 10], [5, 0.85, 5]]) { c.shadowColor = `rgba(${rgb},1)`; c.shadowBlur = blur; c.strokeStyle = `rgba(${rgb},${a})`; c.lineWidth = lw; c.strokeText(line, 0, 0); }
    c.restore();
  });
  c.fillStyle = `rgba(${rgb},.55)`;
  for (let i = 0; i < 260; i++) { const q = r() ** 3 * 2.2; c.beginPath(); c.arc(r() * w, r() * h, q, 0, 7); c.fill(); }
  for (let i = 0; i < 9; i++) c.fillRect(w * (0.1 + 0.8 * r()), h * (0.4 + 0.5 * r()), 2 + r() * 2, 12 + r() * 46);
}

/** Plates and posters of the sorting room. */
const bin = (kind: 'fragile' | 'sturdy', text: string, color: string): Art => ({ ppm: 1500, rough: 0.5, draw(c, w, h) {
  fill(c, w, h, '#f3f1ea'); c.fillStyle = color; c.fillRect(0, 0, w * 0.34, h); drawMark(c, kind === 'fragile' ? 'glass' : 'weight', w * 0.17, h / 2, h * 0.72); write(c, text, w * 0.67, h * 0.54, `700 ${h * 0.36}px 'Barlow Condensed', ${INTER}`, '#17191c');
} });
const poster = (mark: 'glass' | 'weight', title: string, line: string, color: string): Art => ({ ppm: 1100, rough: 0.7, draw(c, w, h) {
  paperTexture(c, w, h, [241, 238, 229], 5); c.fillStyle = color; c.fillRect(w * 0.07, h * 0.06, w * 0.86, h * 0.62); drawMark(c, mark, w / 2, h * 0.37, w * 0.6);
  write(c, title, w / 2, h * 0.8, `700 ${h * 0.14}px 'Barlow Condensed', ${INTER}`, '#17191c'); write(c, line, w / 2, h * 0.915, `500 ${h * 0.034}px ${INTER}`, '#33363b');
} });

/** A console that nobody uses: a dark screen with a slow gradient. */
function resting(c: Ctx, w: number, h: number) {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#131a22'); g.addColorStop(1, '#0c1117'); c.fillStyle = g; c.fillRect(0, 0, w, h);
}
/** The counter before the first run: six flaps with nothing on them. */
function flaps(c: Ctx, w: number, h: number) {
  fill(c, w, h, '#0b0d0c');
  for (let i = 0; i < 6; i++) {
    const s = w / 6.4, x = w * 0.03 + i * (w * 0.94 / 6), y = h * 0.1;
    const g = c.createLinearGradient(0, y, 0, h * 0.9); g.addColorStop(0, '#23272a'); g.addColorStop(0.49, '#1a1d1f'); g.addColorStop(0.5, '#0c0e0f'); g.addColorStop(0.53, '#202427'); g.addColorStop(1, '#15181a');
    c.fillStyle = g; c.beginPath(); c.roundRect(x, y, s * 0.94, h * 0.8, h * 0.04); c.fill();
  }
}

const ART: Record<string, Art> = {
  lockscreen: { ppm: 3210, glow: 1.25, draw: drawLockscreen },
  desktop: { ppm: 2400, glow: 1.25, draw: drawDesktop },
  screensaver: { ppm: 1000, glow: 0.35, draw(c, w, h) { fill(c, w, h, '#05070a'); write(c, 'Tumblewright', w * 0.62, h * 0.6, `600 ${h * 0.09}px ${INTER}`, '#5b6b82'); } },
  tv: { ppm: 1340, glow: 1.15, draw: drawTv },
  standup: { ...sticky([t('sign.standup')], [236, 186, 204], 0.24) },
  decoy0: sticky(SIGNS.decoys[0], YELLOW), decoy1: sticky(SIGNS.decoys[1], [176, 222, 238]), decoy2: sticky(SIGNS.decoys[2], YELLOW),
  sign1: sign(t('sign.meeting1')), sign2: sign(t('sign.room2')), sign3: sign(t('sign.meeting3')), liftSign: sign(t('sign.floor3')),
  entranceSign: plain(1400, (c, w, h) => { fill(c, w, h, '#f4f5f6'); write(c, t('sign.hours'), w / 2, h / 2, `600 ${h * 0.38}px ${INTER}`, '#23272d'); }, { transparent: false }),
  company: plain(420, (c, w, h) => {
    c.strokeStyle = '#1b1e22'; c.lineWidth = h * 0.09; c.beginPath(); c.arc(h * 0.42, h * 0.36, h * 0.2, 0, 7); c.moveTo(h * 0.42, h * 0.55); c.lineTo(h * 0.42, h * 0.92); c.stroke();
    write(c, 'Tumblewright', h * 0.95, h * 0.54, `650 ${h * 0.6}px ${INTER}`, '#1b1e22', 'left');
  }),
  // Every one of these signs hangs over the door itself.
  exit: plain(1200, (c, w, h) => { fill(c, w, h, '#0a8a45'); write(c, t('sign.exit'), w * 0.65, h * 0.54, `700 ${h * 0.6}px ${INTER}`, '#f2fff7', 'center', w * 0.58); c.fillStyle = '#f2fff7'; c.beginPath(); for (const [x, y] of [[0, 0.32], [0.3, 0], [0.11, 0], [0.11, -0.3], [-0.11, -0.3], [-0.11, 0], [-0.3, 0]]) c.lineTo(w * 0.2 + x * h, h / 2 + y * h); c.fill(); }, { transparent: false, glow: 1.1 }),
  phone: plain(3000, (c, w, h) => {
    fill(c, w, h, '#191b1e'); c.fillStyle = '#8fb7a6'; c.fillRect(w * 0.08, h * 0.05, w * 0.84, h * 0.26); write(c, t('sign.message'), w / 2, h * 0.18, `600 ${h * 0.09}px ${INTER}`, '#14201a');
    for (let i = 0; i < 12; i++) { const x = w * (0.2 + (i % 3) * 0.3), y = h * (0.42 + Math.floor(i / 3) * 0.155); c.fillStyle = '#3a3e44'; c.beginPath(); c.roundRect(x - w * 0.11, y - h * 0.055, w * 0.22, h * 0.11, 6); c.fill(); write(c, '123456789*0#'[i], x, y, `600 ${h * 0.075}px ${INTER}`, '#e8eaed'); }
  }, { transparent: false }),
  coffeePanel: plain(2500, (c, w, h) => { fill(c, w, h, '#0b0d10'); write(c, `☕ ${t('sign.ready')}`, w / 2, h / 2, `500 ${h * 0.5}px ${INTER}`, '#e9eef5'); }, { transparent: false, glow: 0.9 }),
  printerPanel: plain(2500, (c, w, h) => { fill(c, w, h, '#0d1f33'); write(c, t('sign.printer'), w / 2, h * 0.36, `600 ${h * 0.17}px ${INTER}`, '#dce9f8'); write(c, t('sign.ready'), w / 2, h * 0.66, `500 ${h * 0.17}px ${INTER}`, '#7fd6a6'); }, { transparent: false, glow: 0.8 }),
  photo: plain(2200, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9cc4dd'); g.addColorStop(0.55, '#e9d9b6'); g.addColorStop(0.56, '#5d7a4d'); g.addColorStop(1, '#3f5a34'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (const [x, s, shirt] of [[0.36, 1, '#3b4d6b'], [0.62, 0.92, '#9a4a42'], [0.5, 0.6, '#d2b04c']] as const) { c.fillStyle = shirt; c.beginPath(); c.ellipse(w * x, h * 0.98, w * 0.15 * s, h * 0.36 * s, 0, 0, 7); c.fill(); c.fillStyle = '#c99a78'; c.beginPath(); c.ellipse(w * x, h * (0.98 - 0.44 * s), w * 0.075 * s, h * 0.075 * s, 0, 0, 7); c.fill(); c.fillStyle = '#3a271b'; c.beginPath(); c.ellipse(w * x, h * (0.98 - 0.475 * s), w * 0.08 * s, h * 0.05 * s, 0, 0, 7); c.fill(); }
    c.strokeStyle = '#f3f0e8'; c.lineWidth = w * 0.08; c.strokeRect(0, 0, w, h);
  }, { transparent: false }),
  lockerNote: plain(2600, (c, w, h) => {
    paperTexture(c, w, h, [240, 238, 228], 6);
    SIGNS.locker.forEach((l, i) => hand(c, l, w * 0.09, h * (0.1 + i * 0.073), h * 0.068, '#26324f', 'left'));
  }, { transparent: false }),
  whiteboardOffice: plain(500, (c, w, h) => {
    hand(c, t('sign.sprint'), w * 0.05, h * 0.1, h * 0.13, 'rgba(25,60,140,.9)', 'left');
    c.strokeStyle = 'rgba(25,60,140,.75)'; c.lineWidth = 5;
    for (const [x, y, text] of [[0.1, 0.35, t('sign.mail')], [0.36, 0.35, t('sign.assistant')], [0.36, 0.7, t('sign.badgeApi')]] as const) { c.strokeRect(w * x, h * y, w * 0.18, h * 0.17); hand(c, text, w * (x + 0.09), h * (y + 0.085), h * 0.09, 'rgba(25,60,140,.9)'); }
    c.beginPath(); c.moveTo(w * 0.28, h * 0.435); c.lineTo(w * 0.36, h * 0.435); c.moveTo(w * 0.45, h * 0.52); c.lineTo(w * 0.45, h * 0.7); c.stroke();
    hand(c, SIGNS.office, w * 0.58, h * 0.44, h * 0.1, 'rgba(180,40,40,.85)', 'left', -0.04);
    c.globalAlpha = 0.16; for (let i = 0; i < 7; i++) hand(c, t('sign.demand'), w * 0.62, h * (0.62 + i * 0.045), h * 0.09, '#1a7a4a', 'left', 0.03 * i - 0.08); c.globalAlpha = 1;
  }),
  whiteboardRobot: plain(650, (c, w, h) => drawRobotBoard(c, w, h, false)),
  floor5: floorSign('5', t('sign.archive'), t('sign.staff')), floor4: floorSign('4', 'TUMBLEWRIGHT', t('sign.offices')), floor3: floorSign('3', 'TUMBLEWRIGHT', t('sign.offices')), floor2: floorSign('2', t('sign.dispatch'), t('sign.staff')), floor1: floorSign('1', t('sign.studio'), t('sign.staff')), floor0: floorSign(t('sign.ground'), t('sign.canteen'), t('sign.lobby')),
  tapeCoffee: tape(t('tape.coffee')), tapeFridge: tape(t('tape.fridge')), tapePrinter: tape(t('tape.printer')), tapeBooth: tape(t('tape.booth')),
  gateSign: plain(900, (c, w, h) => {
    fill(c, w, h, '#e9e8e2'); c.fillStyle = '#a3170f'; c.fillRect(0, 0, w, h * 0.34); write(c, t('sign.stop'), w / 2, h * 0.185, `700 ${h * 0.24}px 'Barlow Condensed', ${INTER}`, '#f6f3ea', 'center', w * 0.9);
    write(c, t('sign.closedUp').toUpperCase(), w / 2, h * 0.54, `700 ${h * 0.16}px 'Barlow Condensed', ${INTER}`, '#1b1e22', 'center', w * 0.9); write(c, t('sign.noEntry'), w / 2, h * 0.79, `600 ${h * 0.12}px ${INTER}`, '#1b1e22', 'center', w * 0.9);
  }, { transparent: false }),
  stairPlan: plain(1000, (c, w, h) => {
    fill(c, w, h, '#eef0ec'); c.fillStyle = '#0a8a45'; c.fillRect(0, 0, w, h * 0.15); write(c, t('sign.exit'), w / 2, h * 0.085, `700 ${h * 0.1}px ${INTER}`, '#f2fff7', 'center', w * 0.9);
    c.strokeStyle = '#3b424b'; c.lineWidth = h * 0.01; c.strokeRect(w * 0.08, h * 0.22, w * 0.5, h * 0.7); c.strokeRect(w * 0.08, h * 0.22, w * 0.16, h * 0.24);
    // The shaft in section: storey over storey, with the way down along the flights.
    for (let i = 0; i < 6; i++) { const y = h * (0.24 + i * 0.13); c.strokeRect(w * 0.66, y, w * 0.26, h * 0.004); write(c, i === 5 ? '0' : String(5 - i), w * 0.625, y + h * 0.004, `600 ${h * 0.05}px ${INTER}`, '#23272d'); }
    c.strokeStyle = '#16834a'; c.lineWidth = h * 0.016; c.beginPath(); c.moveTo(w * 0.7, h * 0.49); for (let i = 0; i < 3; i++) { c.lineTo(w * 0.88, h * (0.565 + i * 0.13)); c.lineTo(w * 0.7, h * (0.63 + i * 0.13)); } c.stroke();
    c.beginPath(); c.moveTo(w * 0.42, h * 0.62); c.lineTo(w * 0.17, h * 0.62); c.lineTo(w * 0.17, h * 0.36); c.lineTo(w * 0.145, h * 0.41); c.moveTo(w * 0.17, h * 0.36); c.lineTo(w * 0.195, h * 0.41); c.stroke();
    c.fillStyle = '#b3261e'; c.beginPath(); c.arc(w * 0.17, h * 0.33, h * 0.022, 0, 7); c.fill();
  }, { transparent: false }),
  floorPlan: plain(1100, (c, w, h) => {
    fill(c, w, h, '#f4f5f3'); write(c, t('sign.plan'), w * 0.06, h * 0.1, `600 ${h * 0.07}px ${INTER}`, '#23272d', 'left');
    c.strokeStyle = '#3b424b'; c.lineWidth = h * 0.012; c.strokeRect(w * 0.06, h * 0.2, w * 0.88, h * 0.64);
    for (const [x, y, rw, rh] of [[0.06, 0.2, 0.2, 0.64], [0.6, 0.42, 0.13, 0.16], [0.42, 0.28, 0.13, 0.2], [0.42, 0.56, 0.13, 0.2]]) c.strokeRect(w * x, h * y, w * rw, h * rh);
    c.strokeStyle = '#16834a'; c.lineWidth = h * 0.022; c.beginPath(); c.moveTo(w * 0.34, h * 0.52); c.lineTo(w * 0.58, h * 0.52); c.lineTo(w * 0.55, h * 0.49); c.moveTo(w * 0.58, h * 0.52); c.lineTo(w * 0.55, h * 0.55); c.stroke();
    c.fillStyle = '#b3261e'; c.beginPath(); c.arc(w * 0.34, h * 0.52, h * 0.022, 0, 7); c.fill(); write(c, t('sign.here'), w * 0.66, h * 0.93, `500 ${h * 0.05}px ${INTER}`, '#b3261e', 'left');
  }, { transparent: false }),
  hazard: plain(1600, (c, w, h) => { c.fillStyle = '#e8b62c'; c.strokeStyle = '#17191c'; c.lineWidth = w * 0.05; c.lineJoin = 'round'; c.beginPath(); c.moveTo(w / 2, h * 0.06); c.lineTo(w * 0.96, h * 0.94); c.lineTo(w * 0.04, h * 0.94); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#17191c'; c.beginPath(); c.moveTo(w * 0.55, h * 0.3); c.lineTo(w * 0.38, h * 0.62); c.lineTo(w * 0.49, h * 0.62); c.lineTo(w * 0.45, h * 0.86); c.lineTo(w * 0.63, h * 0.52); c.lineTo(w * 0.52, h * 0.52); c.closePath(); c.fill(); }),
  soot: plain(64, (c, w, h) => {
    const image = c.createImageData(w, h); let q = 5;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { q = (q * 16807) % 2147483647; const across = Math.abs(x / w - 0.5) * 2, up = y / h, rag = 0.75 + 0.25 * Math.sin(x * 0.09 + Math.sin(y * 0.05) * 2) * Math.cos(x * 0.031), i = (y * w + x) * 4; image.data.set([4, 4, 3, 255 * Math.min(0.97, up ** 0.8 * Math.max(0, 1 - across ** 3) * rag + (q / 2147483647 - 0.5) * 0.04)], i); }
    c.putImageData(image, 0, 0);
  }),
  graffitiPower: plain(360, (c, w, h) => spray(c, w, h, parts('sign.power'), '158,22,16')),
  graffitiSealed: plain(360, (c, w, h) => spray(c, w, h, parts('sign.sealed'), '205,205,198')),
  evacuation: plain(620, (c, w, h) => {
    fill(c, w, h, '#b9b9b3'); c.fillStyle = '#8c150f'; c.fillRect(0, 0, w, h * 0.24); write(c, t('sign.stop'), w / 2, h * 0.13, `700 ${h * 0.16}px ${INTER}`, '#e4e2da');
    write(c, t('sign.zone'), w / 2, h * 0.47, `700 ${h * 0.145}px ${INTER}`, '#17191c'); write(c, t('sign.noEntry'), w / 2, h * 0.68, `600 ${h * 0.085}px ${INTER}`, '#17191c');
    c.globalAlpha = 0.2; for (let i = 0; i < 26; i++) { c.fillStyle = i % 3 ? '#4a3a28' : '#1d1f1c'; c.fillRect((i * 97) % w, (i * 53) % h, 3 + (i % 5) * 3, 30 + (i % 7) * 26); } c.globalAlpha = 1;
  }, { transparent: false }),
  sortingSign: plain(900, (c, w, h) => write(c, t('sign.sorting'), w / 2, h / 2, `600 ${h * 0.62}px ${INTER}`, '#e9e6dd')),
  rackSign: plain(2200, (c, w, h) => { fill(c, w, h, '#f1f0ea'); write(c, t('sign.rack'), w / 2, h * 0.54, `700 ${h * 0.66}px 'Barlow Condensed', ${INTER}`, '#1b1e22'); }, { transparent: false }),
  hatchSign: plain(900, (c, w, h) => write(c, t('sign.hatch'), w / 2, h / 2, `700 ${h * 0.72}px 'Barlow Condensed', ${INTER}`, '#23272d')),
  binFragile: bin('fragile', t('sign.fragile'), '#e08a2a'), binSturdy: bin('sturdy', t('sign.sturdy'), '#3f86c4'),
  posterFragile: poster('glass', t('sign.fragile'), t('sign.glassLine'), '#e6a04a'), posterSturdy: poster('weight', t('sign.sturdy'), t('sign.weightLine'), '#5c9fd6'),
  consoleNote: sticky(SIGNS.sorter, YELLOW, 0.2),
  sorter: { ppm: 1333, glow: 1.2, draw: (c, w, h) => drawConsole(c, w, h) },
  eye: { ppm: 900, glow: 1.2, draw: (c, w, h) => drawEye(c, w, h) },
  interlock: { ppm: 1300, glow: 1.1, draw: (c, w, h) => drawInterlock(c, w, h, [t('so.locked'), t('so.lockedLine')], false) },
  photos: plain(760, (c, w, h) => drawPhotos(c, w, h, [])),
  suiteSign: plain(900, (c, w, h) => write(c, t('sign.director'), w / 2, h / 2, `600 ${h * 0.62}px ${INTER}`, '#e9e6dd')),
  briefing: { ppm: 2400, glow: 1.25, draw: drawBriefing },
  board: { ppm: 560, glow: 1.15, draw: (c, w, h) => drawBoard(c, w, h) },
  countdown: { ppm: 900, glow: 1.2, draw: (c, w, h) => drawCountdown(c, w, h, '10:00') },
  boardPhone: plain(3000, (c, w, h) => {
    fill(c, w, h, '#191b1e'); c.fillStyle = '#e2b04a'; c.fillRect(w * 0.08, h * 0.05, w * 0.84, h * 0.26); write(c, t('sign.boardLine'), w / 2, h * 0.18, `600 ${h * 0.1}px ${INTER}`, '#14201a');
    for (let i = 0; i < 12; i++) { const x = w * (0.2 + (i % 3) * 0.3), y = h * (0.42 + Math.floor(i / 3) * 0.155); c.fillStyle = '#3a3e44'; c.beginPath(); c.roundRect(x - w * 0.11, y - h * 0.055, w * 0.22, h * 0.11, 6); c.fill(); write(c, '123456789*0#'[i], x, y, `600 ${h * 0.075}px ${INTER}`, '#e8eaed'); }
  }, { transparent: false }),
  suiteBoard: plain(520, (c, w, h) => {
    const ink = 'rgba(25,60,140,.85)', red = 'rgba(180,40,40,.85)', plans = parts('sign.plans'), worries = parts('sign.worries');
    hand(c, plans[0], w * 0.05, h * 0.1, h * 0.14, ink, 'left'); hand(c, plans[1], w * 0.24, h * 0.13, h * 0.1, ink, 'left', -0.06); hand(c, plans[2], w * 0.42, h * 0.09, h * 0.11, red, 'left', 0.04);
    c.strokeStyle = ink; c.lineWidth = 4;
    for (const [x, y, r, n] of [[0.16, 0.36, 0.1, 0], [0.44, 0.3, 0.09, 1], [0.34, 0.62, 0.11, 2], [0.66, 0.5, 0.1, 3], [0.86, 0.3, 0.08, 4]] as const) { c.beginPath(); c.ellipse(w * x, h * y, w * r, h * r * 1.05, jitter(0.1), 0, 7); c.stroke(); hand(c, worries[n], w * x, h * y, h * 0.09, ink); }
    for (const [a, b, d, e] of [[0.26, 0.36, 0.35, 0.31], [0.2, 0.46, 0.27, 0.55], [0.44, 0.4, 0.38, 0.51], [0.53, 0.34, 0.6, 0.43], [0.45, 0.6, 0.56, 0.53], [0.75, 0.45, 0.8, 0.37], [0.24, 0.4, 0.57, 0.48], [0.53, 0.28, 0.78, 0.29]]) { c.beginPath(); c.moveTo(w * a, h * b); c.quadraticCurveTo(w * (a + d) / 2 + jitter(30), h * (b + e) / 2 + jitter(40), w * d, h * e); c.stroke(); }
    c.strokeStyle = red; c.lineWidth = 6; for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(w * 0.66, h * 0.5, w * (0.12 + i * 0.006), h * (0.13 + i * 0.008), i * 0.2, 0, 7); c.stroke(); }
    hand(c, t('sign.decides'), w * 0.6, h * 0.8, h * 0.12, red, 'left', -0.05); hand(c, t('sign.askBoard'), w * 0.05, h * 0.88, h * 0.095, ink, 'left', 0.02);
  }),
  dispatchConsole: { ppm: 1333, glow: 1.2, draw: resting }, studioConsole: { ppm: 1333, glow: 1.2, draw: resting }, canteenConsole: { ppm: 1333, glow: 1.2, draw: resting },
  canteenBoard: { ppm: 440, glow: 1.1, draw: (c, w, h) => drawFlaps(c, w, h, []) },
  // Chalk on the slate over the bench.
  canteenMenu: plain(620, (c, w, h) => {
    const lines = parts('sign.menu');
    hand(c, lines[0], w / 2, h * 0.17, h * 0.2, '#f4e3a8');
    c.strokeStyle = 'rgba(244,240,228,.7)'; c.lineWidth = h * 0.008; c.beginPath(); c.moveTo(w * 0.24, h * 0.3); c.quadraticCurveTo(w * 0.5, h * 0.325, w * 0.77, h * 0.295); c.stroke();
    for (const i of [1, 2, 3]) hand(c, lines[i], w / 2, h * (0.26 + i * 0.185), h * 0.15, i === 3 ? '#f0a48e' : '#f1eee4');
  }),
  dispatchCounter: { ppm: 640, glow: 1.1, draw: flaps },
  dispatchLock: { ppm: 1300, glow: 1.1, draw: (c, w, h) => drawInterlock(c, w, h, [t('so.locked'), ''], false) }, studioLock: { ppm: 1300, glow: 1.1, draw: (c, w, h) => drawInterlock(c, w, h, [t('so.locked'), ''], false) }, canteenLock: { ppm: 1300, glow: 1.1, draw: (c, w, h) => drawInterlock(c, w, h, [t('so.locked'), ''], false) },
  ...Object.fromEntries([1, 2, 3].map((n) => [`station${n}`, plain(1500, (c, w, h) => { fill(c, w, h, '#efe6cf'); write(c, String(n), w / 2, h * 0.54, `700 ${h * 0.86}px 'Barlow Condensed', ${INTER}`, '#17231d'); }, { transparent: false })])),
  ...Object.fromEntries(['studioSheet', 'poster1', 'poster2', 'poster3'].map((id) => [id, plain(900, (c, w, h) => paperTexture(c, w, h, [243, 241, 235], 5), { transparent: false, rough: 0.75 })])),
  start: onFloor(t('sign.start'), 'rgba(236,236,226,.95)'), goal: onFloor(t('sign.goal'), 'rgba(232,160,50,.95)'),
};
for (let i = 1; i <= 10; i++) ART[`locker${i}`] = sign(String(i));

export function drawRobotBoard(c: Ctx, w: number, h: number, hint: boolean) {
  c.clearRect(0, 0, w, h);
  const ink = 'rgba(14,40,120,.95)';
  hand(c, t('sign.api'), w * 0.05, h * 0.1, h * 0.14, ink, 'left');
  ['forward()', 'turnLeft()  turnRight()', t('sign.sense'), t('sign.scan'), 'position()  heading()', 'atGoal()'].forEach((l, i) => hand(c, l, w * 0.07, h * (0.25 + i * 0.115), h * 0.105, ink, 'left'));
  c.strokeStyle = ink; c.lineWidth = 4;
  for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(w * (0.68 + i * 0.065), h * 0.14); c.lineTo(w * (0.68 + i * 0.065), h * 0.6); c.moveTo(w * 0.68, h * (0.14 + i * 0.115)); c.lineTo(w * 0.94, h * (0.14 + i * 0.115)); c.stroke(); }
  hand(c, 'S', w * 0.712, h * 0.54, h * 0.1, '#14793f'); hand(c, 'G', w * 0.907, h * 0.2, h * 0.1, '#b5651d');
  if (hint) { hand(c, SIGNS.robot, w * 0.4, h * 0.94, h * 0.12, 'rgba(176,30,30,.95)', 'left', -0.03); c.strokeStyle = 'rgba(176,30,30,.9)'; c.beginPath(); c.moveTo(w * 0.4, h * 1.0 - 4); c.lineTo(w * 0.86, h * 0.975); c.stroke(); }
}

export type Face = 'wait' | 'run' | 'error' | 'happy' | 'off';
const FACE_COLOR: Record<Face, string> = { wait: '#59c8ff', run: '#58e08e', error: '#ff6a5c', happy: '#ffd25e', off: '#223' };
/** Eyes plus an icon and text: the state is never shown by colour alone. */
export function drawFace(c: Ctx, w: number, h: number, face: Face, text: string) {
  fill(c, w, h, '#030406');
  const color = FACE_COLOR[face];
  c.fillStyle = c.strokeStyle = color; c.lineWidth = h * 0.07; c.lineCap = 'round';
  const y = h * 0.4, d = w * 0.2;
  for (const s of [-1, 1]) {
    const x = w / 2 + s * d;
    c.beginPath();
    if (face === 'happy') { c.arc(x, y + h * 0.1, h * 0.14, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    else if (face === 'error') { c.moveTo(x - h * 0.11, y - h * 0.11); c.lineTo(x + h * 0.11, y + h * 0.11); c.moveTo(x + h * 0.11, y - h * 0.11); c.lineTo(x - h * 0.11, y + h * 0.11); c.stroke(); }
    else { c.roundRect(x - h * 0.1, y - h * 0.15, h * 0.2, h * 0.3, h * 0.08); c.fill(); }
  }
  const icon = { wait: '❚❚', run: '▶', error: '!', happy: '★', off: '' }[face], size = h * 0.15;
  const lines: string[] = [''];
  c.font = `600 ${size}px ${INTER}`;
  for (const word of `${icon} ${text}`.trim().split(' ')) { if (c.measureText(`${lines.at(-1)} ${word}`).width > w * 0.9 && lines.length < 2) lines.push(word); else lines[lines.length - 1] = `${lines.at(-1)} ${word}`.trim(); }
  lines.forEach((l, i) => write(c, l, w / 2, h * (lines.length > 1 ? 0.73 + i * 0.16 : 0.8), `600 ${size}px ${INTER}`, color));
  c.globalAlpha = 0.14; c.fillStyle = '#000'; for (let i = 0; i < h; i += 4) c.fillRect(0, i, w, 1); c.globalAlpha = 1;
}

export const noteArt = (text: string) => sticky(SIGNS.note(text), YELLOW, 0.23);

/** Quad with a canvas picture; call `redraw` to replace the picture. */
export class Picture extends THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardNodeMaterial> {
  canvas = document.createElement('canvas');
  #art: Art;
  constructor(label: Label, art: Art, place: Place = PLACES.moving, anisotropy = 8) {
    super(new THREE.PlaneGeometry(...label.size));
    this.name = label.id;
    this.#art = art;
    this.canvas.width = Math.round(label.size[0] * art.ppm);
    this.canvas.height = Math.round(label.size[1] * art.ppm);
    const t = new THREE.CanvasTexture(this.canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy;
    this.material = lit(new THREE.MeshStandardNodeMaterial({
      roughness: art.glow ? 0.12 : art.rough ?? 0.7, transparent: Boolean(art.transparent && !art.glow),
      ...(art.glow ? { color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: art.glow } : { map: t }),
      depthWrite: !art.transparent || Boolean(art.glow),
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }), place.room);
    this.position.set(...label.position);
    this.quaternion.set(...label.quaternion);
    this.receiveShadow = !art.glow;
    this.redraw(art.draw);
  }
  redraw(draw: Art['draw'] = this.#art.draw) {
    const { width: w, height: h } = this.canvas;
    draw(this.canvas.getContext('2d')!, w, h);
    for (const t of [this.material.map, this.material.emissiveMap]) if (t) t.needsUpdate = true;
  }
}
export function picture(label: Label, place: Place, anisotropy: number, note = ''): Picture {
  const art = label.id === 'note' ? noteArt(note) : label.id === 'robotFace' ? { ppm: 2560, glow: 1.5, draw: () => {} } : label.id === 'keypad' ? KEYPAD : ART[label.id.replace(/^soot\d$/, 'soot')];
  if (!art) throw new Error(`No picture for label "${label.id}"`);
  return new Picture(label, art, place, anisotropy);
}
export const desktopArt = drawDesktop;

// ------------------------------------------------------------------ room 4
function drawBriefing(c: Ctx, w: number, h: number) {
  const g = c.createRadialGradient(w * 0.2, h * 0.5, 0, w * 0.2, h * 0.5, w * 0.8), k = w / 1440;
  g.addColorStop(0, '#2c2721'); g.addColorStop(1, '#10141a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#0a0d11'; c.fillRect(0, 0, w, 62 * k); write(c, t('bf.title'), 72 * k, 33 * k, `400 ${29 * k}px 'Instrument Serif', serif`, '#f3efe6', 'left');
  for (const [x, y, a, color] of [[30, 90, -0.07, '#fbfaf6'], [200, 80, 0.06, '#fbfaf6'], [40, 290, 0.05, '#fbfaf6'], [205, 280, -0.07, '#f1e7b9'], [40, 500, -0.04, '#e9f0e7'], [205, 495, 0.07, '#ffffff']] as const) {
    c.save(); c.translate((x + 90) * k, (y + 105) * k); c.rotate(a); c.fillStyle = color; c.shadowColor = '#000a'; c.shadowBlur = 20 * k; c.fillRect(-88 * k, -105 * k, 176 * k, 205 * k); c.shadowBlur = 0; c.fillStyle = '#3b3a3666';
    for (let i = 0; i < 15; i++) c.fillRect(-70 * k, (-84 + i * 12) * k, (90 + ((i * 53) % 48)) * k, 3 * k);
    c.restore();
  }
  c.fillStyle = '#f3efe614'; c.beginPath(); c.roundRect(500 * k, 90 * k, 560 * k, 66 * k, 14 * k); c.fill(); write(c, t('sign.hello'), 520 * k, 124 * k, `400 ${21 * k}px ${INTER}`, '#f3efe6', 'left', 520 * k);
  parts('sign.parts').forEach((part, i) => { c.strokeStyle = '#f3efe688'; c.lineWidth = 2 * k; c.strokeRect(1140 * k, (120 + i * 48) * k, 24 * k, 24 * k); write(c, part, 1180 * k, (133 + i * 48) * k, `400 ${21 * k}px ${INTER}`, '#d9d4c9', 'left'); });
}
/** The big screen: what the board still waits for, and in the end the papers of before next to the page of after. */
export function drawBoard(c: Ctx, w: number, h: number, b?: State['briefing'], reveal = 1) {
  const k = w / 1490, g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#1d1a16'); g.addColorStop(1, '#0d1116'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  const serif = (text: string, x: number, y: number, size: number, color = '#f3efe6', align: CanvasTextAlign = 'left') => write(c, text, x * k, y * k, `400 ${size * k}px 'Instrument Serif', serif`, color, align);
  const label = (text: string, x: number, y: number, color: string, size = 21) => write(c, text.toUpperCase(), x * k, y * k, `600 ${size * k}px 'Barlow Condensed', ${INTER}`, color, 'left');
  if (!b?.final) {
    label(t('sign.boardLine'), 80, 90, '#e2b04a', 30);
    serif(t('sign.onePage'), 80, 190, 110);
    parts('sign.wants').forEach((wish, i) => {
      const done = b && Object.values(b.parts)[i], y = 330 + i * 84;
      c.strokeStyle = done ? '#4cc38a' : '#f3efe699'; c.lineWidth = 4 * k; c.beginPath(); c.roundRect(84 * k, (y - 22) * k, 44 * k, 44 * k, 8 * k); c.stroke();
      if (done) { c.beginPath(); c.moveTo(94 * k, y * k); c.lineTo(104 * k, (y + 11) * k); c.lineTo(120 * k, (y - 12) * k); c.stroke(); }
      write(c, wish, 160 * k, y * k, `400 ${38 * k}px ${INTER}`, done ? '#f3efe6' : '#c9c4b8', 'left');
    });
    return;
  }
  const { final: f } = b, split = 560 + (1 - reveal) * 930;
  label(t('sign.before'), 60, 60, '#c4bfb4');
  for (let i = 0; i < 26; i++) {
    const s = (n: number) => { const x = Math.sin(i * 12.9 + n * 78.2) * 43758.5; return x - Math.floor(x); };
    c.save(); c.translate((90 + s(1) * 400) * k, (190 + s(2) * 520) * k); c.rotate((s(3) - 0.5) * 1.6); c.shadowColor = '#000c'; c.shadowBlur = 16 * k; c.fillStyle = ['#fbfaf6', '#f1e7b9', '#e9f0e7', '#ffffff'][i % 4]; c.fillRect(-75 * k, -100 * k, 150 * k, 200 * k); c.shadowBlur = 0; c.fillStyle = '#39383455';
    for (let j = 0; j < 14; j++) c.fillRect(-60 * k, (-80 + j * 12) * k, (60 + s(j + 9) * 58) * k, 4 * k);
    c.restore();
  }
  c.save(); c.beginPath(); c.rect(split * k, 0, w, h); c.clip();
  c.fillStyle = '#10151b'; c.fillRect(split * k, 0, w, h); label(t('sign.after'), 620, 60, '#e2b04a');
  c.fillStyle = '#fffefb'; c.shadowColor = '#000'; c.shadowBlur = 40 * k; c.fillRect(620 * k, 92 * k, 800 * k, 700 * k); c.shadowBlur = 0;
  c.fillStyle = '#1c1e22'; c.fillRect(664 * k, 144 * k, 712 * k, 3 * k); label('Tumblewright', 664, 122, '#6f6a5e', 20);
  const wrap = (text: string, x: number, y: number, width: number, size: number, line: number, color: string, most = 9) => { c.font = `400 ${size * k}px ${INTER}`; let row = '', n = 0; for (const word of `${text} `.split(' ')) { if (word && c.measureText(`${row}${word}`).width < width * k) { row += `${word} `; continue; } if (n < most) write(c, row, x * k, (y + n++ * line) * k, `400 ${size * k}px ${INTER}`, color, 'left'); row = `${word} `; } return y + n * line; };
  serif(f.title, 664, 188, 50, '#1c1e22');
  let y = wrap(f.summary, 664, 238, 712, 22, 30, '#1c1e22', 3) + 12;
  for (const s of f.sections) { label(s.heading, 664, y, '#7a5410', 20); y = wrap(s.text, 664, y + 26, 712, 18.5, 25, '#33353a', 3) + 10; }
  c.restore();
  c.fillStyle = '#e2b04a'; c.fillRect((split - 2) * k, 0, 4 * k, h);
}
export function drawCountdown(c: Ctx, w: number, h: number, text: string, tone: 'idle' | 'late' | 'done' = 'idle') {
  fill(c, w, h, '#0a0c0f');
  const color = { idle: '#e2b04a', late: '#ff6a55', done: '#4cc38a' }[tone];
  write(c, tone === 'done' ? t('sign.filed') : t('sign.boardCall'), w * 0.05, h / 2, `600 ${h * 0.42}px 'Barlow Condensed', ${INTER}`, '#cfcabf', 'left', w * 0.5);
  write(c, text, w * 0.95, h / 2, `600 ${h * 0.78}px 'Barlow Condensed', ${INTER}`, color, 'right');
}
/** Eight papers that fly about in room 4: letters, notes, a table, a chart, a bill, a form, a flyer and a drawing. */
export function drawPapers(c: Ctx, w: number, h: number) {
  const cw = w / 4, ch = h / 2, line = (x: number, y: number, l: number, color = '#4a4a4c', t = 2.4) => { c.fillStyle = color; c.fillRect(x, y, l, t); };
  for (let p = 0; p < 8; p++) {
    const x = (p % 4) * cw, y = Math.floor(p / 4) * ch, r = (i: number) => { const v = Math.sin(p * 31.7 + i * 12.9) * 43758.5; return v - Math.floor(v); };
    c.save(); c.beginPath(); c.rect(x, y, cw, ch); c.clip(); c.translate(x, y);
    fill(c, cw, ch, ['#f6f4ee', '#f3ecc4', '#f2f6f1', '#f8f7f3', '#f4f2ec', '#f7f3f0', '#e8eef2', '#f6f5f0'][p]);
    if (p === 0 || p === 4) { write(c, t(p ? 'paper.invoice' : 'paper.dear'), 22, 34, `700 ${p ? 22 : 15}px ${INTER}`, '#26272a', 'left'); for (let i = 0; i < 20; i++) if (i % 6 !== 5) line(22, 62 + i * 12, (cw - 44) * (0.55 + 0.45 * r(i))); if (p) { c.save(); c.translate(168, 280); c.rotate(-0.3); c.strokeStyle = '#b3382c'; c.lineWidth = 4; c.strokeRect(-52, -18, 104, 36); write(c, t('paper.paid'), 0, 2, `700 24px ${INTER}`, '#b3382c'); c.restore(); } }
    if (p === 1) parts('paper.notes').forEach((note, i) => hand(c, note, 18, 40 + i * 37, 34, '#25346a', 'left', (r(i) - 0.5) * 0.08));
    if (p === 2) { for (let i = 0; i < 17; i++) { line(18, 52 + i * 17, cw - 36, '#9db09d', 1.4); if (i < 16) for (let j = 0; j < 4; j++) line(24 + j * 55, 59 + i * 17, 16 + 26 * r(i * 4 + j), i ? '#55575a' : '#1f3d2c', i ? 2.2 : 4); } for (let j = 0; j < 5; j++) { c.fillStyle = '#9db09d'; c.fillRect(18 + j * 55, 52, 1.4, 272); } write(c, t('paper.list'), 18, 30, `700 15px ${INTER}`, '#26272a', 'left'); }
    if (p === 3) { write(c, t('paper.forecast'), 22, 34, `700 18px ${INTER}`, '#26272a', 'left'); for (let i = 0; i < 6; i++) { c.fillStyle = ['#3f73b8', '#d08f22', '#5a9a6e'][i % 3]; const tall = 30 + r(i) * 110; c.fillRect(30 + i * 34, 220 - tall, 24, tall); } c.strokeStyle = '#b3382c'; c.lineWidth = 4; c.beginPath(); c.moveTo(24, 190); for (let i = 0; i < 6; i++) c.lineTo(42 + i * 34, 200 - r(i + 20) * 140); c.stroke(); for (let i = 0; i < 7; i++) line(22, 246 + i * 13, (cw - 44) * (0.5 + 0.5 * r(i + 40))); }
    if (p === 5) { write(c, t('paper.form'), 22, 32, `700 17px ${INTER}`, '#26272a', 'left'); for (let i = 0; i < 9; i++) { c.strokeStyle = '#777'; c.lineWidth = 1.5; c.strokeRect(22, 58 + i * 31, 14, 14); line(46, 63 + i * 31, 120 + 60 * r(i)); if (r(i + 9) > 0.5) hand(c, 'x', 29, 64 + i * 31, 30, '#25346a'); } }
    if (p === 6) { const g = c.createLinearGradient(0, 0, cw, ch); g.addColorStop(0, '#f0b64a'); g.addColorStop(1, '#d65f3c'); c.fillStyle = g; c.fillRect(0, 0, cw, ch * 0.62); write(c, parts('paper.party')[0], cw / 2, 88, `700 46px 'Barlow Condensed', ${INTER}`, '#fff'); write(c, parts('paper.party')[1], cw / 2, 134, `700 46px 'Barlow Condensed', ${INTER}`, '#fff'); write(c, t('paper.day'), cw / 2, 178, `500 15px ${INTER}`, '#fff'); for (let i = 0; i < 7; i++) line(22, 248 + i * 13, (cw - 44) * (0.5 + 0.5 * r(i))); }
    if (p === 7) { c.strokeStyle = '#25346a'; c.lineWidth = 3; c.strokeRect(84, 120, 90, 80); c.strokeRect(98, 70, 62, 46); c.beginPath(); c.arc(116, 92, 5, 0, 7); c.arc(144, 92, 5, 0, 7); c.moveTo(129, 70); c.lineTo(129, 46); c.arc(100, 214, 13, 0, 7); c.arc(158, 214, 13, 0, 7); c.stroke(); hand(c, t('paper.hat'), cw / 2, 262, 32, '#25346a'); hand(c, t('paper.no'), 190, 300, 44, '#a02c22'); }
    c.restore();
  }
}

export function drawKeypad(c: Ctx, w: number, h: number, light: 'idle' | 'ok' | 'bad' = 'idle', text = t('keypad.pin')) {
  fill(c, w, h, '#101215');
  c.fillStyle = { idle: '#3b7fe0', ok: '#37c978', bad: '#e8483b' }[light]; c.fillRect(w * 0.1, h * 0.012, w * 0.8, h * 0.014);
  c.fillStyle = '#16302a'; c.beginPath(); c.roundRect(w * 0.1, h * 0.035, w * 0.8, h * 0.085, 6); c.fill();
  write(c, text, w / 2, h * 0.08, `500 ${h * 0.048}px ${MONO}`, '#9fe8cc');
  for (let i = 0; i < 12; i++) { const x = w * (0.22 + (i % 3) * 0.28), y = h * (0.2 + Math.floor(i / 3) * 0.145); c.fillStyle = '#22262c'; c.beginPath(); c.roundRect(x - w * 0.11, y - h * 0.058, w * 0.22, h * 0.116, 12); c.fill(); write(c, '123456789C0✓'[i], x, y, `600 ${h * 0.07}px ${INTER}`, '#dfe5ee'); }
  c.strokeStyle = '#8e99a8'; c.lineWidth = 4; c.beginPath(); c.roundRect(w * 0.3, h * 0.79, w * 0.4, h * 0.14, 8); c.stroke();
  write(c, t('sign.passSlot'), w / 2, h * 0.86, `600 ${h * 0.06}px ${INTER}`, '#8e99a8');
}
const KEYPAD: Art = { ppm: 3000, glow: 0.8, draw: (c, w, h) => drawKeypad(c, w, h) };
