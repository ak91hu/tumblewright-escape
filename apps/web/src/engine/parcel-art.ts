import { t } from '../i18n';
import { ADDRESS, BOX, H, hash, heat, judge, pixels, random, STICKERS, STRIP, TILE, W, type Model, type Parcel, type Photo } from '@tumblewright/classifier';

type Ctx = CanvasRenderingContext2D;
const CARD = { brown: ['#b98d5c', '#a97d4e'], white: ['#e6e3da', '#d5d1c6'] }, TAPE = { red: ['#c03024', '#8f1d15'], blue: ['#2b62b8', '#1b4486'] }, MAT = { dark: ['#30353c', '#23272d'], light: ['#a9aea9', '#949a95'] };

/** The two signs of the stickers: a wine glass and a heavy weight. */
export function drawMark(c: Ctx, mark: Parcel['mark'], x: number, y: number, size: number, ink = '#17191c') {
  c.save(); c.translate(x, y); c.scale(size, size); c.fillStyle = c.strokeStyle = ink; c.lineWidth = 0.055; c.lineJoin = c.lineCap = 'round';
  c.beginPath();
  if (mark === 'glass') {
    c.moveTo(-0.25, -0.4); c.lineTo(0.25, -0.4); c.bezierCurveTo(0.29, -0.06, 0.15, 0.07, 0.035, 0.09); c.lineTo(0.035, 0.32); c.lineTo(0.2, 0.36); c.lineTo(0.2, 0.41); c.lineTo(-0.2, 0.41); c.lineTo(-0.2, 0.36); c.lineTo(-0.035, 0.32); c.lineTo(-0.035, 0.09); c.bezierCurveTo(-0.15, 0.07, -0.29, -0.06, -0.25, -0.4); c.fill();
    c.strokeStyle = '#f4f2ea'; c.lineWidth = 0.035; c.beginPath(); c.moveTo(0.03, -0.4); c.lineTo(-0.05, -0.24); c.lineTo(0.04, -0.17); c.lineTo(-0.02, -0.03); c.stroke();
  } else {
    c.arc(0, -0.27, 0.12, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(-0.24, -0.13); c.lineTo(0.24, -0.13); c.lineTo(0.37, 0.4); c.lineTo(-0.37, 0.4); c.closePath(); c.fill();
    c.fillStyle = '#f4f2ea'; c.font = '700 0.27px "Inter Variable", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('KG', 0, 0.16);
  }
  c.restore();
}
export function drawSticker(c: Ctx, mark: Parcel['mark'], x: number, y: number, w: number, h: number) {
  c.fillStyle = '#f4f2ea'; c.beginPath(); c.roundRect(x, y, w, h, w * 0.05); c.fill();
  c.strokeStyle = '#17191c'; c.lineWidth = w * 0.03; c.beginPath(); c.roundRect(x + w * 0.05, y + h * 0.05, w * 0.9, h * 0.9, w * 0.04); c.stroke();
  drawMark(c, mark, x + w / 2, y + h / 2, Math.min(w, h) * 0.88);
}

/** A photo of a parcel from above, `w` pixels wide; its height is two thirds of that. */
export function drawParcel(c: Ctx, p: Parcel, x: number, y: number, w: number) {
  const u = w / W, h = H * u, r = random(hash(`art${p.seed}`)), light = 0.94 + 0.12 * random(p.seed)();
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y);
  const shade = ([a, b]: string[], x0: number, y0: number, x1: number, y1: number) => { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  c.fillStyle = shade(MAT[p.mat], 0, 0, w, h); c.fillRect(0, 0, w, h);
  c.fillStyle = '#0000001c'; for (let k = 0; k < 13; k++) c.fillRect(((k * 2 + 0.5) * u), 0, u * 0.18, h);
  c.translate(w / 2, h / 2); c.rotate((r() - 0.5) * 0.035); c.translate(-w / 2, -h / 2);
  const [bx, by, bw, bh] = BOX.map((v) => v * u);
  c.save(); c.shadowColor = '#000b'; c.shadowBlur = u * 1.6; c.shadowOffsetX = u * 0.4; c.shadowOffsetY = u * 0.7; c.fillStyle = CARD[p.card][1]; c.beginPath(); c.roundRect(bx, by, bw, bh, u * 0.25); c.fill(); c.restore();
  c.fillStyle = shade(CARD[p.card], bx, by, bx + bw * 0.7, by + bh); c.beginPath(); c.roundRect(bx, by, bw, bh, u * 0.25); c.fill();
  // Fibres of the cardboard, the seam under the tape, and edges that have been bumped.
  c.save(); c.beginPath(); c.rect(bx, by, bw, bh); c.clip();
  for (let k = 0; k < 90; k++) { c.fillStyle = k % 2 ? '#0000000d' : '#ffffff12'; c.fillRect(bx + r() * bw, by + r() * bh, u * (0.4 + r() * 2.4), u * 0.05); }
  for (let k = 0; k < 5; k++) { c.fillStyle = '#00000016'; c.beginPath(); c.ellipse(bx + (r() < 0.5 ? 0 : bw), by + r() * bh, u * (0.2 + r() * 0.4), u * (0.3 + r() * 0.8), 0, 0, 7); c.fill(); }
  c.restore();
  const [tx, ty, tw, th] = STRIP.map((v) => v * u);
  c.fillStyle = shade(TAPE[p.tape], tx, ty, tx, ty + th); c.fillRect(tx, ty, tw, th);
  c.fillStyle = '#ffffff30'; c.fillRect(tx, ty + th * 0.16, tw, th * 0.12);
  for (let k = 0; k < 4; k++) { c.fillStyle = '#ffffff1c'; const q = tx + r() * tw; c.beginPath(); c.moveTo(q, ty); c.lineTo(q + u * 0.5, ty); c.lineTo(q + u * (0.2 + r()), ty + th); c.lineTo(q, ty + th); c.fill(); }
  const [ax, ay, aw, ah] = ADDRESS.map((v) => v * u);
  c.fillStyle = '#f4f2ea'; c.fillRect(ax, ay, aw, ah); c.fillStyle = '#3a3c40'; for (let k = 0; k < 4; k++) c.fillRect(ax + u * 0.4, ay + u * (0.42 + k * 0.62), aw * (0.35 + r() * 0.5), u * 0.22);
  const [sx, sy, sw, sh] = STICKERS[p.spot].map((v) => v * u);
  c.save(); c.translate(sx + sw / 2, sy + sh / 2); c.rotate((r() - 0.5) * 0.05); drawSticker(c, p.mark, -sw * 0.47, -sh * 0.47, sw * 0.94, sh * 0.94); c.restore();
  c.restore();
  c.fillStyle = light > 1 ? `rgba(255,255,255,${(light - 1) * 1.6})` : `rgba(0,0,0,${(1 - light) * 2.4})`; c.fillRect(x, y, w, h);
}

const byte = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v)) ** (1 / 1.35));
/** The same parcel as the model gets it: a few hundred pixels. */
export function drawPixels(c: Ctx, p: Parcel, x: number, y: number, w: number) {
  const v = pixels(p), u = w / W;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 3; c.fillStyle = `rgb(${byte(v[k])},${byte(v[k + 1])},${byte(v[k + 2])})`; c.fillRect(x + i * u, y + j * u, u + 0.6, u + 0.6); }
}
/** Where the answer of the model comes from: bright tiles spoke for it, the rest of the picture is dimmed. */
export function drawHeat(c: Ctx, m: Model, p: Parcel, x: number, y: number, w: number) {
  const map = heat(m, p), u = (w / W) * TILE, across = W / TILE;
  c.save(); c.beginPath(); c.rect(x, y, w, (w * H) / W); c.clip();
  map.forEach((v, i) => { const tx = x + (i % across) * u, ty = y + Math.floor(i / across) * u; c.fillStyle = `rgba(6,10,20,${0.62 * (1 - v)})`; c.fillRect(tx, ty, u + 0.6, u + 0.6); if (v > 0.12) { c.fillStyle = `rgba(255,${Math.round(210 - 130 * v)},40,${0.62 * v})`; c.fillRect(tx, ty, u + 0.6, u + 0.6); } });
  c.restore();
}

const INTER = '"Inter Variable", sans-serif', COND = `'Barlow Condensed', ${INTER}`;
const text = (c: Ctx, s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') => { c.font = font; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; const { a, e } = c.getTransform(), at = e + x * a; c.fillText(s, x, y, align === 'center' ? 1.94 * Math.min(at, c.canvas.width - at) : undefined); };
export const TONE = { fragile: '#ffb347', sturdy: '#6cc6ff', right: '#4cc38a', wrong: '#ff6a55' };

/** The cork board on the wall: the photos that are in the machine, each with the word that somebody gave it. */
export function drawPhotos(c: Ctx, w: number, h: number, photos: Photo[]) {
  c.clearRect(0, 0, w, h);
  const cw = w / 4, ch = h / 3;
  photos.slice(0, 12).forEach((p, i) => {
    const r = random(hash(`pin${p.id}`)), x = (i % 4) * cw + cw / 2 + (r() - 0.5) * cw * 0.06, y = Math.floor(i / 4) * ch + ch / 2 + (r() - 0.5) * ch * 0.05, pw = Math.min(cw * 0.84, ch * 1.2), ph = pw * 0.8;
    c.save(); c.translate(x, y); c.rotate((r() - 0.5) * 0.11);
    c.shadowColor = '#0008'; c.shadowBlur = w * 0.006; c.shadowOffsetY = w * 0.003; c.fillStyle = '#f7f5ee'; c.fillRect(-pw / 2, -ph / 2, pw, ph); c.shadowColor = 'transparent';
    drawParcel(c, p, -pw / 2 + pw * 0.035, -ph / 2 + pw * 0.035, pw * 0.93);
    text(c, t(`sign.${p.tag}`), 0, ph / 2 - pw * 0.069, `700 ${pw * 0.1}px ${COND}`, p.tag === 'fragile' ? '#a4501a' : '#24558c', 'center');
    c.fillStyle = '#b3261e'; c.beginPath(); c.arc(0, -ph / 2 + pw * 0.012, pw * 0.026, 0, 7); c.fill(); c.fillStyle = '#ffffff90'; c.beginPath(); c.arc(-pw * 0.007, -ph / 2 + pw * 0.004, pw * 0.008, 0, 7); c.fill();
    c.restore();
  });
}

/** The screen over the tunnel: the parcel under the camera, what the model looks at, and what it says. */
export function drawEye(c: Ctx, w: number, h: number, now?: { model: Model; parcel: Parcel; words: [string, string, string] }) {
  c.fillStyle = '#080b0f'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#ffffff14'; c.lineWidth = 1; for (let k = 1; k < 12; k++) { c.beginPath(); c.moveTo((k * w) / 12, 0); c.lineTo((k * w) / 12, h); c.stroke(); }
  if (!now) { text(c, t('sign.camera'), w * 0.06, h * 0.12, `600 ${h * 0.075}px ${COND}`, '#8f9aa8'); text(c, t('sign.noParcel'), w / 2, h * 0.54, `600 ${h * 0.14}px ${COND}`, '#8f9aa8', 'center'); return; }
  const v = judge(now.model, now.parcel), pw = w * 0.92, x = w * 0.04;
  drawPixels(c, now.parcel, x, h * 0.05, pw * 0.76); drawHeat(c, now.model, now.parcel, x, h * 0.05, pw * 0.76);
  c.fillStyle = '#0a0d12'; c.fillRect(0, h * 0.82, w, h * 0.18);
  text(c, now.words[0], x, h * 0.91, `700 ${h * 0.14}px ${COND}`, TONE[v.said]);
  text(c, now.words[1], w * 0.96, h * 0.91, `600 ${h * 0.1}px ${COND}`, v.right ? TONE.right : TONE.wrong, 'right');
  text(c, now.words[2], w * 0.955, h * 0.12, `600 ${h * 0.075}px ${COND}`, '#c9d1dc', 'right');
}

/** The sign beside the door of the director. */
export function drawInterlock(c: Ctx, w: number, h: number, [title, line]: [string, string], open: boolean) {
  c.fillStyle = '#0b0d10'; c.fillRect(0, 0, w, h);
  c.fillStyle = open ? '#2f9e68' : '#b3382c'; c.fillRect(0, 0, w, h * 0.16);
  text(c, title, w / 2, h * 0.45, `700 ${h * 0.25}px ${COND}`, open ? '#7fe3b0' : '#ff9a86', 'center');
  text(c, line, w / 2, h * 0.74, `500 ${h * 0.115}px ${INTER}`, '#dfe4ea', 'center');
}
/** What the console shows while nobody stands at it. */
export function drawConsole(c: Ctx, w: number, h: number, photos: Photo[] = []) {
  const k = w / 1440, g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#131a22'); g.addColorStop(1, '#0c1117'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#0a0d11'; c.fillRect(0, 0, w, 62 * k); text(c, t('so.title'), 72 * k, 33 * k, `400 ${29 * k}px 'Instrument Serif', serif`, '#f3efe6');
  for (let i = 0; i < 12; i++) { const x = (24 + (i % 4) * 176) * k, y = (120 + Math.floor(i / 4) * 160) * k; if (photos[i]) drawParcel(c, photos[i], x, y, 164 * k); else { c.fillStyle = '#ffffff0d'; c.fillRect(x, y, 164 * k, 109 * k); } }
  for (let i = 0; i < 8; i++) { c.fillStyle = '#ffffff0d'; c.fillRect((760 + (i % 4) * 164) * k, (120 + Math.floor(i / 4) * 200) * k, 150 * k, 100 * k); }
  c.fillStyle = '#e2b04a'; c.beginPath(); c.roundRect(1100 * k, 720 * k, 300 * k, 60 * k, 10 * k); c.fill(); text(c, t('so.release'), 1250 * k, 751 * k, `600 ${23 * k}px ${INTER}`, '#15110a', 'center');
}
