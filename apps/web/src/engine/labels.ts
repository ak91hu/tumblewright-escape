import '@fontsource-variable/caveat/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import * as THREE from 'three/webgpu';
import type { Label } from '@tumblewright/scene';
import { lit, PLACES, type Place } from './materials';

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
export const fontsReady = () => Promise.all([`600 40px ${INTER}`, `300 40px ${INTER}`, `700 40px ${HAND}`, `500 40px ${MONO}`].map((f) => document.fonts.load(f)));

const fill = (c: Ctx, w: number, h: number, color: string) => { c.fillStyle = color; c.fillRect(0, 0, w, h); };
const write = (c: Ctx, text: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'center') => {
  c.font = font; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(text, x, y);
};
let strokes = 1;
const jitter = (k: number) => { strokes = (strokes * 16807) % 2147483647; return (strokes / 2147483647 - 0.5) * 2 * k; };
/** Handwriting: every letter has its own slant, size and place on a wavy baseline, so no two are alike; the ink bleeds a little. */
function hand(c: Ctx, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', tilt = 0) {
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
  write(c, '6:12 PM', w / 2, 240 * k, `300 ${168 * k}px ${INTER}`, '#f3f5f8');
  write(c, 'Thursday, September 24', w / 2, 352 * k, `400 ${30 * k}px ${INTER}`, '#d5dbe4');
  c.fillStyle = '#5a6b86'; c.beginPath(); c.arc(w / 2, 660 * k, 60 * k, 0, 7); c.fill();
  write(c, 'KH', w / 2, 662 * k, `500 ${44 * k}px ${INTER}`, '#fff');
  write(c, 'Kate Horvath', w / 2, 760 * k, `500 ${34 * k}px ${INTER}`, '#fff');
  write(c, 'k.horvath', w / 2, 798 * k, `400 ${20 * k}px ${INTER}`, '#b9c2cf');
  c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.roundRect(w / 2 - 220 * k, 830 * k, 440 * k, 58 * k, 12 * k); c.fill();
  write(c, 'Password', w / 2 - 198 * k, 860 * k, `400 ${22 * k}px ${INTER}`, '#c9d1dc', 'left');
  write(c, 'This computer is locked', w / 2, 920 * k, `400 ${18 * k}px ${INTER}`, '#9aa5b4');
}

function drawDesktop(c: Ctx, w: number, h: number) {
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#22304a'); g.addColorStop(1, '#121a28');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#0a0f18'; c.fillRect(0, h * 0.94, w, h * 0.06);
  ['AI Helpdesk', 'Mail', 'Notes'].forEach((name, i) => {
    c.fillStyle = ['#2f6fde', '#3a7be8', '#d9a53a'][i]; c.beginPath(); c.roundRect(w * 0.03, h * (0.06 + i * 0.15), w * 0.04, w * 0.04, 14); c.fill();
    write(c, name, w * 0.05, h * (0.06 + i * 0.15) + w * 0.05, `500 ${w * 0.009}px ${INTER}`, '#e5eaf2');
  });
}

function drawTv(c: Ctx, w: number, h: number) {
  const k = w / 1920;
  fill(c, w, h, '#111418');
  write(c, 'Robot Control', 48 * k, 50 * k, `600 ${32 * k}px ${INTER}`, '#e8ecf1', 'left');
  write(c, '● Robot connected', w - 48 * k, 50 * k, `500 ${24 * k}px ${INTER}`, '#5fc79b', 'right');
  c.strokeStyle = '#262b33'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 96 * k); c.lineTo(w, 96 * k); c.moveTo(w - 520 * k, 96 * k); c.lineTo(w - 520 * k, h); c.stroke();
  ['// Write the algorithm with any AI tool,', '// then paste it here.', '', 'while (!atGoal()) {', '  // ...', '}'].forEach((line, i) => {
    write(c, String(i + 1), 70 * k, (170 + i * 52) * k, `400 ${28 * k}px ${MONO}`, '#4b5563', 'right');
    write(c, line, 100 * k, (170 + i * 52) * k, `400 ${28 * k}px ${MONO}`, line.startsWith('//') || line.includes('...') ? '#6b7686' : '#d7deea', 'left');
  });
  [['Copy prompt for AI', '#1f2630', '#e8ecf1'], ['Test run', '#2b6fd6', '#fff'], ['Submit', '#e8ecf1', '#111418']].forEach(([text, bg, fg], i) => {
    c.fillStyle = bg; c.beginPath(); c.roundRect(w - 480 * k, (140 + i * 94) * k, 440 * k, 72 * k, 12 * k); c.fill();
    write(c, text, w - 260 * k, (177 + i * 94) * k, `600 ${26 * k}px ${INTER}`, fg);
  });
  write(c, 'Press E to use this display', w - 260 * k, h - 60 * k, `500 ${24 * k}px ${INTER}`, '#9aa4b2');
}

const plain = (ppm: number, draw: Art['draw'], extra: Partial<Art> = {}): Art => ({ ppm, draw, transparent: true, rough: 0.6, ...extra });
const sign = (text: string): Art => plain(900, (c, w, h) => write(c, text, w / 2, h / 2, `600 ${h * 0.6}px ${INTER}`, '#15171b'));
const onFloor = (text: string, color: string): Art => plain(700, (c, w, h) => write(c, text, w / 2, h / 2, `700 ${h * 0.75}px ${INTER}`, color));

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

const ART: Record<string, Art> = {
  lockscreen: { ppm: 3210, glow: 1.25, draw: drawLockscreen },
  desktop: { ppm: 2400, glow: 1.25, draw: drawDesktop },
  screensaver: { ppm: 1000, glow: 0.35, draw(c, w, h) { fill(c, w, h, '#05070a'); write(c, 'Tumblewright', w * 0.62, h * 0.6, `600 ${h * 0.09}px ${INTER}`, '#5b6b82'); } },
  tv: { ppm: 1340, glow: 1.15, draw: drawTv },
  standup: { ...sticky(['standup 9:30'], [236, 186, 204], 0.24) },
  decoy0: sticky(['old pw:', 'Summer2021!'], YELLOW), decoy1: sticky(['guest network', 'GreenTea-77'], [176, 222, 238]), decoy2: sticky(['password', 'Qwerty123?'], YELLOW),
  sign1: sign('Meeting 1'), sign2: sign('Meeting 2'), sign3: sign('Meeting 3'), liftSign: sign('3rd floor'),
  entranceSign: plain(1400, (c, w, h) => { fill(c, w, h, '#f4f5f6'); write(c, 'Locked after 6:00 PM', w / 2, h / 2, `600 ${h * 0.38}px ${INTER}`, '#23272d'); }, { transparent: false }),
  company: plain(420, (c, w, h) => {
    c.strokeStyle = '#1b1e22'; c.lineWidth = h * 0.09; c.beginPath(); c.arc(h * 0.42, h * 0.36, h * 0.2, 0, 7); c.moveTo(h * 0.42, h * 0.55); c.lineTo(h * 0.42, h * 0.92); c.stroke();
    write(c, 'Tumblewright', h * 0.95, h * 0.54, `650 ${h * 0.6}px ${INTER}`, '#1b1e22', 'left');
  }),
  exit: plain(1200, (c, w, h) => { fill(c, w, h, '#0a8a45'); write(c, 'EXIT', w * 0.6, h * 0.54, `700 ${h * 0.6}px ${INTER}`, '#f2fff7'); c.fillStyle = '#f2fff7'; c.beginPath(); c.moveTo(w * 0.1, h / 2); c.lineTo(w * 0.22, h * 0.2); c.lineTo(w * 0.22, h * 0.4); c.lineTo(w * 0.32, h * 0.4); c.lineTo(w * 0.32, h * 0.6); c.lineTo(w * 0.22, h * 0.6); c.lineTo(w * 0.22, h * 0.8); c.fill(); }, { transparent: false, glow: 1.1 }),
  phone: plain(3000, (c, w, h) => {
    fill(c, w, h, '#191b1e'); c.fillStyle = '#8fb7a6'; c.fillRect(w * 0.08, h * 0.05, w * 0.84, h * 0.26); write(c, '1 new message', w / 2, h * 0.18, `600 ${h * 0.09}px ${INTER}`, '#14201a');
    for (let i = 0; i < 12; i++) { const x = w * (0.2 + (i % 3) * 0.3), y = h * (0.42 + Math.floor(i / 3) * 0.155); c.fillStyle = '#3a3e44'; c.beginPath(); c.roundRect(x - w * 0.11, y - h * 0.055, w * 0.22, h * 0.11, 6); c.fill(); write(c, '123456789*0#'[i], x, y, `600 ${h * 0.075}px ${INTER}`, '#e8eaed'); }
  }, { transparent: false }),
  coffeePanel: plain(2500, (c, w, h) => { fill(c, w, h, '#0b0d10'); write(c, '☕ Ready', w / 2, h / 2, `500 ${h * 0.5}px ${INTER}`, '#e9eef5'); }, { transparent: false, glow: 0.9 }),
  printerPanel: plain(2500, (c, w, h) => { fill(c, w, h, '#0d1f33'); write(c, 'Printer · 3rd floor', w / 2, h * 0.36, `600 ${h * 0.17}px ${INTER}`, '#dce9f8'); write(c, 'Ready', w / 2, h * 0.66, `500 ${h * 0.17}px ${INTER}`, '#7fd6a6'); }, { transparent: false, glow: 0.8 }),
  photo: plain(2200, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9cc4dd'); g.addColorStop(0.55, '#e9d9b6'); g.addColorStop(0.56, '#5d7a4d'); g.addColorStop(1, '#3f5a34'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (const [x, s, shirt] of [[0.36, 1, '#3b4d6b'], [0.62, 0.92, '#9a4a42'], [0.5, 0.6, '#d2b04c']] as const) { c.fillStyle = shirt; c.beginPath(); c.ellipse(w * x, h * 0.98, w * 0.15 * s, h * 0.36 * s, 0, 0, 7); c.fill(); c.fillStyle = '#c99a78'; c.beginPath(); c.ellipse(w * x, h * (0.98 - 0.44 * s), w * 0.075 * s, h * 0.075 * s, 0, 0, 7); c.fill(); c.fillStyle = '#3a271b'; c.beginPath(); c.ellipse(w * x, h * (0.98 - 0.475 * s), w * 0.08 * s, h * 0.05 * s, 0, 0, 7); c.fill(); }
    c.strokeStyle = '#f3f0e8'; c.lineWidth = w * 0.08; c.strokeRect(0, 0, w, h);
  }, { transparent: false }),
  lockerNote: plain(2600, (c, w, h) => {
    paperTexture(c, w, h, [240, 238, 228], 6);
    ['Dear colleague,', 'the pilot robot moves into', 'Meeting 2 this week.', 'It does exactly what its', 'code says. Nothing more,', 'nothing less.', '', 'If you stay late: the main', 'entrance needs the key,', 'and the robot keeps it.', '', '– Facility team'].forEach((l, i) => hand(c, l, w * 0.09, h * (0.1 + i * 0.073), h * 0.068, '#26324f', 'left'));
  }, { transparent: false }),
  whiteboardOffice: plain(500, (c, w, h) => {
    hand(c, 'Sprint 18', w * 0.05, h * 0.1, h * 0.13, 'rgba(25,60,140,.9)', 'left');
    c.strokeStyle = 'rgba(25,60,140,.75)'; c.lineWidth = 5;
    for (const [x, y, t] of [[0.1, 0.35, 'mail'], [0.36, 0.35, 'assistant'], [0.36, 0.7, 'badge API']] as const) { c.strokeRect(w * x, h * y, w * 0.18, h * 0.17); hand(c, t, w * (x + 0.09), h * (y + 0.085), h * 0.09, 'rgba(25,60,140,.9)'); }
    c.beginPath(); c.moveTo(w * 0.28, h * 0.435); c.lineTo(w * 0.36, h * 0.435); c.moveTo(w * 0.45, h * 0.52); c.lineTo(w * 0.45, h * 0.7); c.stroke();
    hand(c, 'who checks the sender??', w * 0.58, h * 0.44, h * 0.1, 'rgba(180,40,40,.85)', 'left', -0.04);
    c.globalAlpha = 0.16; for (let i = 0; i < 7; i++) hand(c, 'Σ demand × 1.2 → Q4', w * 0.62, h * (0.62 + i * 0.045), h * 0.09, '#1a7a4a', 'left', 0.03 * i - 0.08); c.globalAlpha = 1;
  }),
  whiteboardRobot: plain(650, (c, w, h) => drawRobotBoard(c, w, h, false)),
  floor3: floorSign('3', 'TUMBLEWRIGHT', 'Offices · Meeting 1–3'), floor2: floorSign('2', 'ARCHIVE', 'Authorised staff'), floor1: floorSign('1', 'PLANT ROOM', 'Authorised staff'), floor0: floorSign('G', 'MAIN ENTRANCE', 'Lobby · Reception'),
  floorPlan: plain(1100, (c, w, h) => {
    fill(c, w, h, '#f4f5f3'); write(c, 'Floor 3 · Escape plan', w * 0.06, h * 0.1, `600 ${h * 0.07}px ${INTER}`, '#23272d', 'left');
    c.strokeStyle = '#3b424b'; c.lineWidth = h * 0.012; c.strokeRect(w * 0.06, h * 0.2, w * 0.88, h * 0.64);
    for (const [x, y, rw, rh] of [[0.06, 0.2, 0.2, 0.64], [0.6, 0.42, 0.13, 0.16], [0.42, 0.28, 0.13, 0.2], [0.42, 0.56, 0.13, 0.2]]) c.strokeRect(w * x, h * y, w * rw, h * rh);
    c.strokeStyle = '#16834a'; c.lineWidth = h * 0.022; c.beginPath(); c.moveTo(w * 0.34, h * 0.52); c.lineTo(w * 0.58, h * 0.52); c.lineTo(w * 0.55, h * 0.49); c.moveTo(w * 0.58, h * 0.52); c.lineTo(w * 0.55, h * 0.55); c.stroke();
    c.fillStyle = '#b3261e'; c.beginPath(); c.arc(w * 0.34, h * 0.52, h * 0.022, 0, 7); c.fill(); write(c, 'You are here', w * 0.66, h * 0.93, `500 ${h * 0.05}px ${INTER}`, '#b3261e', 'left');
  }, { transparent: false }),
  hazard: plain(1600, (c, w, h) => { c.fillStyle = '#e8b62c'; c.strokeStyle = '#17191c'; c.lineWidth = w * 0.05; c.lineJoin = 'round'; c.beginPath(); c.moveTo(w / 2, h * 0.06); c.lineTo(w * 0.96, h * 0.94); c.lineTo(w * 0.04, h * 0.94); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#17191c'; c.beginPath(); c.moveTo(w * 0.55, h * 0.3); c.lineTo(w * 0.38, h * 0.62); c.lineTo(w * 0.49, h * 0.62); c.lineTo(w * 0.45, h * 0.86); c.lineTo(w * 0.63, h * 0.52); c.lineTo(w * 0.52, h * 0.52); c.closePath(); c.fill(); }),
  soot: plain(64, (c, w, h) => {
    const image = c.createImageData(w, h); let q = 5;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { q = (q * 16807) % 2147483647; const across = Math.abs(x / w - 0.5) * 2, up = y / h, rag = 0.75 + 0.25 * Math.sin(x * 0.09 + Math.sin(y * 0.05) * 2) * Math.cos(x * 0.031), i = (y * w + x) * 4; image.data.set([4, 4, 3, 255 * Math.min(0.97, up ** 0.8 * Math.max(0, 1 - across ** 3) * rag + (q / 2147483647 - 0.5) * 0.04)], i); }
    c.putImageData(image, 0, 0);
  }),
  graffitiPower: plain(360, (c, w, h) => spray(c, w, h, ['NO POWER', 'NO WATER'], '158,22,16')),
  graffitiSealed: plain(360, (c, w, h) => spray(c, w, h, ['3RD FLOOR', 'SEALED'], '205,205,198')),
  evacuation: plain(620, (c, w, h) => {
    fill(c, w, h, '#b9b9b3'); c.fillStyle = '#8c150f'; c.fillRect(0, 0, w, h * 0.24); write(c, 'STOP', w / 2, h * 0.13, `700 ${h * 0.16}px ${INTER}`, '#e4e2da');
    write(c, 'EVACUATION ZONE', w / 2, h * 0.47, `700 ${h * 0.145}px ${INTER}`, '#17191c'); write(c, 'NO ENTRY BEYOND THIS POINT', w / 2, h * 0.68, `600 ${h * 0.085}px ${INTER}`, '#17191c');
    c.globalAlpha = 0.2; for (let i = 0; i < 26; i++) { c.fillStyle = i % 3 ? '#4a3a28' : '#1d1f1c'; c.fillRect((i * 97) % w, (i * 53) % h, 3 + (i % 5) * 3, 30 + (i % 7) * 26); } c.globalAlpha = 1;
  }, { transparent: false }),
  start: onFloor('START', 'rgba(236,236,226,.95)'), goal: onFloor('GOAL', 'rgba(232,160,50,.95)'),
};
for (let i = 1; i <= 10; i++) ART[`locker${i}`] = sign(String(i));

export function drawRobotBoard(c: Ctx, w: number, h: number, hint: boolean) {
  c.clearRect(0, 0, w, h);
  const ink = 'rgba(14,40,120,.95)';
  hand(c, 'robot API', w * 0.05, h * 0.1, h * 0.14, ink, 'left');
  ['forward()', 'turnLeft()  turnRight()', 'sense() → front / left / right', 'scan() → 3×3, north up', 'position()  heading()', 'atGoal()'].forEach((l, i) => hand(c, l, w * 0.07, h * (0.25 + i * 0.115), h * 0.105, ink, 'left'));
  c.strokeStyle = ink; c.lineWidth = 4;
  for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(w * (0.68 + i * 0.065), h * 0.14); c.lineTo(w * (0.68 + i * 0.065), h * 0.6); c.moveTo(w * 0.68, h * (0.14 + i * 0.115)); c.lineTo(w * 0.94, h * (0.14 + i * 0.115)); c.stroke(); }
  hand(c, 'S', w * 0.712, h * 0.54, h * 0.1, '#14793f'); hand(c, 'G', w * 0.907, h * 0.2, h * 0.1, '#b5651d');
  if (hint) { hand(c, 'right-hand wall following', w * 0.4, h * 0.94, h * 0.12, 'rgba(176,30,30,.95)', 'left', -0.03); c.strokeStyle = 'rgba(176,30,30,.9)'; c.beginPath(); c.moveTo(w * 0.4, h * 1.0 - 4); c.lineTo(w * 0.86, h * 0.975); c.stroke(); }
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

export const noteArt = (password: string) => sticky(['password:', password], YELLOW, 0.23);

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
export function picture(label: Label, place: Place, anisotropy: number, password = ''): Picture {
  const art = label.id === 'note' ? noteArt(password) : label.id === 'robotFace' ? { ppm: 2560, glow: 1.5, draw: () => {} } : label.id === 'keypad' ? KEYPAD : ART[label.id.replace(/^soot\d$/, 'soot')];
  if (!art) throw new Error(`No picture for label "${label.id}"`);
  return new Picture(label, art, place, anisotropy);
}
export const desktopArt = drawDesktop;

export function drawKeypad(c: Ctx, w: number, h: number, light: 'idle' | 'ok' | 'bad' = 'idle', text = 'ENTER PIN') {
  fill(c, w, h, '#101215');
  c.fillStyle = { idle: '#3b7fe0', ok: '#37c978', bad: '#e8483b' }[light]; c.fillRect(w * 0.1, h * 0.012, w * 0.8, h * 0.014);
  c.fillStyle = '#16302a'; c.beginPath(); c.roundRect(w * 0.1, h * 0.035, w * 0.8, h * 0.085, 6); c.fill();
  write(c, text, w / 2, h * 0.08, `500 ${h * 0.048}px ${MONO}`, '#9fe8cc');
  for (let i = 0; i < 12; i++) { const x = w * (0.22 + (i % 3) * 0.28), y = h * (0.2 + Math.floor(i / 3) * 0.145); c.fillStyle = '#22262c'; c.beginPath(); c.roundRect(x - w * 0.11, y - h * 0.058, w * 0.22, h * 0.116, 12); c.fill(); write(c, '123456789C0✓'[i], x, y, `600 ${h * 0.07}px ${INTER}`, '#dfe5ee'); }
  c.strokeStyle = '#8e99a8'; c.lineWidth = 4; c.beginPath(); c.roundRect(w * 0.3, h * 0.79, w * 0.4, h * 0.14, 8); c.stroke();
  write(c, 'PASS', w / 2, h * 0.86, `600 ${h * 0.06}px ${INTER}`, '#8e99a8');
}
const KEYPAD: Art = { ppm: 3000, glow: 0.8, draw: (c, w, h) => drawKeypad(c, w, h) };
