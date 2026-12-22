import type { Poster } from '../../../api/src/posters.ts';

type Ctx = CanvasRenderingContext2D;
type Tone = 'body' | 'accent' | 'dark' | 'cut';
/** One piece of a picture in a box from -0.5 to 0.5: filled, or drawn as a line of this width. */
interface Piece { path: Path2D; tone: Tone; line?: number }

const COLOURS: Record<Poster['colour'], { back: string; deep: string; body: string; accent: string; ink: string }> = {
  red: { back: '#c2392a', deep: '#8f2419', body: '#fbf2df', accent: '#f4b83c', ink: '#fbf2df' },
  blue: { back: '#2a5cae', deep: '#1b3f7d', body: '#fbf2df', accent: '#f4b83c', ink: '#fbf2df' },
  green: { back: '#2a7a50', deep: '#1a5537', body: '#fbf2df', accent: '#f4b83c', ink: '#fbf2df' },
  yellow: { back: '#f0b92f', deep: '#cf9414', body: '#23211f', accent: '#c2392a', ink: '#23211f' },
  black: { back: '#1c1c21', deep: '#37373f', body: '#fbf2df', accent: '#f0803c', ink: '#fbf2df' },
  pink: { back: '#ef9ab8', deep: '#d56c92', body: '#3a1f2b', accent: '#fbf2df', ink: '#3a1f2b' },
};
const shape = (draw: (p: Path2D) => void) => { const p = new Path2D(); draw(p); return p; };
const poly = (...points: [number, number][]) => shape((p) => { points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); });
const disc = (x: number, y: number, r: number, ry = r) => shape((p) => p.ellipse(x, y, r, ry, 0, 0, Math.PI * 2));
const box = (x: number, y: number, w: number, h: number, r = 0.03) => shape((p) => p.roundRect(x, y, w, h, r));
const line = (...points: [number, number][]) => shape((p) => points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))));

const SUBJECTS: Record<Poster['subject'], () => Piece[]> = {
  robot: () => [
    { path: line([0, -0.46], [0, -0.34]), tone: 'accent', line: 0.03 }, { path: disc(0, -0.46, 0.04), tone: 'accent' },
    { path: line([-0.3, 0.02], [-0.4, 0.2]), tone: 'body', line: 0.07 }, { path: line([0.3, 0.02], [0.4, 0.2]), tone: 'body', line: 0.07 },
    { path: box(-0.23, -0.35, 0.46, 0.29, 0.08), tone: 'body' }, { path: disc(-0.1, -0.21, 0.05), tone: 'dark' }, { path: disc(0.1, -0.21, 0.05), tone: 'dark' },
    { path: box(-0.28, -0.03, 0.56, 0.38, 0.06), tone: 'body' }, { path: box(-0.16, 0.07, 0.32, 0.14, 0.03), tone: 'accent' },
    { path: disc(-0.17, 0.4, 0.08), tone: 'dark' }, { path: disc(0.17, 0.4, 0.08), tone: 'dark' },
  ],
  letter: () => [{ path: box(-0.46, -0.3, 0.92, 0.62, 0.03), tone: 'body' }, { path: line([-0.44, -0.27], [0, 0.08], [0.44, -0.27]), tone: 'dark', line: 0.035 }, { path: disc(0, 0.09, 0.09), tone: 'accent' }],
  clock: () => [
    { path: disc(0, 0, 0.45), tone: 'body' }, { path: disc(0, 0, 0.38), tone: 'dark', line: 0.025 },
    ...Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6, r = i % 3 ? 0.31 : 0.27; return { path: line([Math.sin(a) * r, Math.cos(a) * r], [Math.sin(a) * 0.345, Math.cos(a) * 0.345]), tone: 'dark' as const, line: 0.022 }; }),
    { path: line([0, 0], [-0.14, -0.13]), tone: 'dark', line: 0.045 }, { path: line([0, 0], [0.16, -0.2]), tone: 'accent', line: 0.035 }, { path: disc(0, 0, 0.035), tone: 'dark' },
  ],
  cup: () => [
    { path: shape((p) => p.ellipse(0.27, 0.08, 0.15, 0.15, 0, -Math.PI / 2, Math.PI / 2)), tone: 'body', line: 0.065 },
    { path: shape((p) => { p.moveTo(-0.34, -0.13); p.lineTo(0.28, -0.13); p.lineTo(0.22, 0.28); p.quadraticCurveTo(0.2, 0.36, 0.1, 0.36); p.lineTo(-0.16, 0.36); p.quadraticCurveTo(-0.26, 0.36, -0.28, 0.28); p.closePath(); }), tone: 'body' },
    { path: shape((p) => p.rect(-0.325, 0.03, 0.58, 0.08)), tone: 'accent' }, { path: box(-0.42, 0.4, 0.78, 0.055, 0.02), tone: 'dark' },
    ...[-0.16, 0, 0.16].map((x) => ({ path: shape((p) => { p.moveTo(x - 0.03, -0.2); p.bezierCurveTo(x + 0.08, -0.28, x - 0.1, -0.34, x, -0.44); }), tone: 'body' as const, line: 0.03 })),
  ],
  bicycle: () => [
    ...[-0.28, 0.28].flatMap((x) => [{ path: disc(x, 0.14, 0.2), tone: 'body' as const, line: 0.04 }, { path: disc(x, 0.14, 0.035), tone: 'accent' as const }]),
    { path: line([-0.28, 0.14], [-0.12, -0.13], [0.17, -0.13], [-0.02, 0.15], [-0.28, 0.14]), tone: 'accent', line: 0.04 }, { path: line([-0.02, 0.15], [-0.15, -0.2]), tone: 'accent', line: 0.04 },
    { path: line([0.28, 0.14], [0.15, -0.26], [0.28, -0.3]), tone: 'body', line: 0.04 }, { path: line([-0.24, -0.21], [-0.07, -0.21]), tone: 'body', line: 0.055 },
  ],
  lighthouse: () => [
    { path: poly([0.05, -0.36], [0.5, -0.47], [0.5, -0.24]), tone: 'accent' }, { path: poly([-0.05, -0.36], [-0.5, -0.47], [-0.5, -0.24]), tone: 'accent' },
    { path: poly([-0.1, -0.23], [0.1, -0.23], [0.18, 0.42], [-0.18, 0.42]), tone: 'body' }, { path: poly([-0.121, -0.06], [0.121, -0.06], [0.139, 0.08], [-0.139, 0.08]), tone: 'dark' }, { path: poly([-0.157, 0.22], [0.157, 0.22], [0.174, 0.36], [-0.174, 0.36]), tone: 'dark' },
    { path: box(-0.085, -0.42, 0.17, 0.17, 0.01), tone: 'accent' }, { path: poly([-0.13, -0.42], [0, -0.5], [0.13, -0.42]), tone: 'dark' }, { path: box(-0.14, -0.26, 0.28, 0.04, 0.01), tone: 'dark' }, { path: box(-0.34, 0.42, 0.68, 0.06, 0.02), tone: 'dark' },
  ],
  cat: () => [
    { path: shape((p) => { p.moveTo(0.18, 0.36); p.bezierCurveTo(0.46, 0.38, 0.48, 0.1, 0.36, -0.02); }), tone: 'body', line: 0.075 }, { path: disc(0, 0.2, 0.24, 0.27), tone: 'body' },
    { path: poly([-0.25, -0.14], [-0.23, -0.47], [-0.03, -0.32]), tone: 'body' }, { path: poly([0.25, -0.14], [0.23, -0.47], [0.03, -0.32]), tone: 'body' }, { path: disc(0, -0.17, 0.26, 0.21), tone: 'body' },
    { path: disc(-0.1, -0.19, 0.035, 0.05), tone: 'accent' }, { path: disc(0.1, -0.19, 0.035, 0.05), tone: 'accent' }, { path: poly([-0.03, -0.1], [0.03, -0.1], [0, -0.065]), tone: 'dark' },
    ...[-1, 1].flatMap((s) => [-0.02, 0.03].map((d) => ({ path: line([s * 0.1, -0.08 + d / 2], [s * 0.34, -0.1 + d * 2]), tone: 'dark' as const, line: 0.012 }))),
  ],
  key: () => [
    { path: disc(-0.24, 0, 0.17), tone: 'body', line: 0.085 }, { path: box(-0.06, -0.045, 0.52, 0.09, 0.02), tone: 'body' },
    { path: box(0.24, 0.03, 0.075, 0.17, 0.01), tone: 'body' }, { path: box(0.375, 0.03, 0.075, 0.13, 0.01), tone: 'body' }, { path: disc(-0.24, 0, 0.055), tone: 'accent' },
  ],
};

/** How many stand in each row, from the top. */
const ROWS: Record<Poster['count'], number[]> = { one: [1], two: [2], three: [1, 2], five: [2, 1, 2] };
const layer = (w: number, h: number) => { const el = document.createElement('canvas'); el.width = Math.max(1, Math.round(w)); el.height = Math.max(1, Math.round(h)); return el.getContext('2d')!; };

function drawSky(c: Ctx, p: Poster, w: number, h: number, outline: boolean) {
  const { body, deep } = COLOURS[p.colour], light = p.colour === 'yellow' ? '#c2392a' : '#ffd75e', x = p.place === 'right' ? w * 0.2 : w * 0.8, y = h * 0.13, r = w * 0.1;
  c.lineCap = 'round';
  if (p.sky === 'sun') {
    c.fillStyle = c.strokeStyle = light; c.lineWidth = w * 0.014;
    c.beginPath(); c.arc(x, y, r * 0.75, 0, 7); if (outline) c.stroke(); else c.fill();
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; c.beginPath(); c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.lineTo(x + Math.cos(a) * r * 1.32, y + Math.sin(a) * r * 1.32); c.stroke(); }
  } else if (p.sky === 'moon') {
    c.fillStyle = c.strokeStyle = body; c.lineWidth = w * 0.012;
    c.beginPath(); c.arc(x, y, r, 0.35 * Math.PI, 1.65 * Math.PI); c.quadraticCurveTo(x - r * 0.35, y, x + Math.cos(0.35 * Math.PI) * r, y + Math.sin(0.35 * Math.PI) * r); if (outline) c.stroke(); else c.fill();
    for (const [sx, sy] of [[0.12, 0.09], [0.36, 0.05], [0.5, 0.15], [0.22, 0.2]] as const) { c.beginPath(); c.arc(p.place === 'right' ? w * (1 - sx) : w * sx, h * sy, w * 0.009, 0, 7); c.fill(); }
  } else {
    const rain = p.sky === 'rain';
    c.strokeStyle = rain ? (p.colour === 'black' ? '#8db8ea' : deep) : body; c.fillStyle = body; c.lineWidth = w * (rain ? 0.013 : 0.007);
    for (let i = 0; i < 54; i++) {
      // An even scatter without a pattern that the eye finds.
      const a = ((i * 0.6180339) % 1) * w, b = ((i * 0.7548777) % 1) * h * 0.7;
      if (rain) { c.beginPath(); c.moveTo(a, b); c.lineTo(a - w * 0.022, b + h * 0.045); c.stroke(); continue; }
      const s = w * (0.009 + 0.009 * ((i * 0.37) % 1));
      for (let k = 0; k < 3; k++) { const t = (k * Math.PI) / 3; c.beginPath(); c.moveTo(a - Math.cos(t) * s, b - Math.sin(t) * s); c.lineTo(a + Math.cos(t) * s, b + Math.sin(t) * s); c.stroke(); }
    }
  }
}

function drawSubjects(c: Ctx, p: Poster, w: number, h: number) {
  const colours = COLOURS[p.colour], rows = ROWS[p.count], cols = Math.max(...rows), wide = w * (p.place === 'middle' ? 0.8 : 0.5), tall = h * 0.5, size = Math.min(wide / cols, tall / rows.length, w * 0.62), cx = w * { left: 0.3, middle: 0.5, right: 0.7 }[p.place], cy = h * 0.5;
  const tones: Record<Tone, string> = { body: colours.body, accent: colours.accent, dark: p.colour === 'yellow' || p.colour === 'pink' ? colours.back : '#22252c', cut: colours.back }, pieces = SUBJECTS[p.subject]();
  rows.forEach((n, row) => {
    for (let i = 0; i < n; i++) {
      const s = size * 0.94;
      c.save();
      c.translate(cx + (i - (n - 1) / 2) * size, cy + (row - (rows.length - 1) / 2) * size);
      c.scale(s, s); c.lineJoin = 'round'; c.lineCap = 'round';
      for (const { path, tone, line: width } of pieces) {
        if (p.look === 'lines') { c.strokeStyle = tones[tone === 'dark' ? 'body' : tone]; c.lineWidth = width ? Math.max(0.018, width * 0.45) : 0.02; if (!width) { c.fillStyle = colours.back; c.fill(path); } c.stroke(path); continue; }
        if (p.look === 'paper') { c.shadowColor = '#0006'; c.shadowBlur = s * 0.03; c.shadowOffsetX = s * 0.008; c.shadowOffsetY = s * 0.018; }
        if (width) { c.strokeStyle = tones[tone]; c.lineWidth = width; c.stroke(path); } else { c.fillStyle = tones[tone]; c.fill(path); }
      }
      c.restore();
    }
  });
}

function drawEdge(c: Ctx, p: Poster, w: number, h: number) {
  if (p.edge === 'none') return;
  const { accent, body } = COLOURS[p.colour], t = w * 0.045, ring = () => { c.beginPath(); c.rect(0, 0, w, h); c.rect(t, t, w - 2 * t, h - 2 * t); };
  c.save();
  if (p.edge === 'solid') { ring(); c.fillStyle = accent; c.fill('evenodd'); }
  if (p.edge === 'stripes') {
    ring(); c.clip('evenodd'); c.fillStyle = body; c.fillRect(0, 0, w, h); c.strokeStyle = accent; c.lineWidth = t * 0.7;
    for (let x = -h; x < w; x += t * 1.6) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + h, 0); c.stroke(); }
  }
  if (p.edge === 'waves') {
    c.strokeStyle = accent; c.lineWidth = w * 0.018; c.lineJoin = 'round'; c.beginPath();
    // Whole waves on every side, so that the corners meet.
    const m = t * 0.9, sides: [number, number, number, number][] = [[m, m, w - m, m], [w - m, m, w - m, h - m], [w - m, h - m, m, h - m], [m, h - m, m, m]];
    sides.forEach(([x0, y0, x1, y1], side) => {
      const length = Math.hypot(x1 - x0, y1 - y0), waves = Math.round(length / (w * 0.085)), ux = (x1 - x0) / length, uy = (y1 - y0) / length;
      for (let i = side ? 1 : 0; i <= waves * 12; i++) { const d = (i / (waves * 12)) * length, o = Math.sin((i / 12) * Math.PI * 2) * t * 0.36; c.lineTo(x0 + ux * d - uy * o, y0 + uy * d + ux * o); }
    });
    c.closePath(); c.stroke();
  }
  c.restore();
}

/** Turns the picture into coarse squares. */
function pixelate(from: Ctx, w: number, h: number) {
  const nw = 72, small = layer(nw, Math.round((nw * h) / w)), out = layer(w, h);
  small.drawImage(from.canvas, 0, 0, small.canvas.width, small.canvas.height);
  out.imageSmoothingEnabled = false;
  out.drawImage(small.canvas, 0, 0, w, h);
  return out;
}
/** Prints the picture in rows of dots, like an old comic. */
function halftone(from: Ctx, w: number, h: number, back: string) {
  const nx = 62, step = w / nx, small = layer(nx, Math.round(h / step)), out = layer(w, h);
  small.drawImage(from.canvas, 0, 0, small.canvas.width, small.canvas.height);
  const { data, width, height } = small.getImageData(0, 0, small.canvas.width, small.canvas.height);
  out.fillStyle = back; out.fillRect(0, 0, w, h);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4, a = data[i + 3] / 255;
    if (a < 0.08) continue;
    out.fillStyle = `rgb(${data[i]} ${data[i + 1]} ${data[i + 2]})`;
    out.beginPath(); out.arc((x + 0.5 + (y % 2 ? 0.25 : -0.25)) * step, (y + 0.5) * step, step * 0.53 * Math.sqrt(a), 0, 7); out.fill();
  }
  return out;
}

export function drawPoster(c: Ctx, w: number, h: number, p: Poster) {
  const { back, deep, ink } = COLOURS[p.colour], art = layer(w, h);
  c.fillStyle = back; c.fillRect(0, 0, w, h);
  drawSky(art, p, w, h, p.look === 'lines');
  drawSubjects(art, p, w, h);
  if (p.look === 'pixels') c.drawImage(pixelate(art, w, h).canvas, 0, 0); else if (p.look === 'dots') c.drawImage(halftone(art, w, h, back).canvas, 0, 0); else c.drawImage(art.canvas, 0, 0);
  c.fillStyle = deep; c.fillRect(0, h * 0.79, w, h * 0.21);
  if (p.word) {
    let size = h * 0.135;
    const font = () => `700 ${size}px 'Barlow Condensed', 'Inter Variable', sans-serif`;
    c.font = font(); size *= Math.min(1, (w * 0.84) / c.measureText(p.word).width); c.font = font();
    c.fillStyle = p.colour === 'black' ? '#fbf2df' : ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.word, w / 2, h * 0.888);
  }
  drawEdge(c, p, w, h);
}
/** An empty sheet in a frame, before anything is printed. */
export function drawBlank(c: Ctx, w: number, h: number, text = '') {
  c.fillStyle = '#efece4'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#b9b2a4'; c.setLineDash([w * 0.03, w * 0.025]); c.lineWidth = w * 0.006; c.strokeRect(w * 0.06, w * 0.06, w * 0.88, h - w * 0.12); c.setLineDash([]);
  if (text) { c.fillStyle = '#5d574b'; c.font = `600 ${w * 0.09}px 'Barlow Condensed', 'Inter Variable', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2, w * 0.8); }
}
/** What the screen at the press shows while nobody stands at it. */
export function drawStudio(c: Ctx, w: number, h: number, title: string, poster?: Poster) {
  const k = w / 1440;
  c.fillStyle = '#ece6d8'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#23201a'; c.fillRect(0, 0, w, 56 * k);
  c.font = `400 ${29 * k}px 'Instrument Serif', serif`; c.fillStyle = '#f6f1e4'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(title, 72 * k, 30 * k);
  [poster, undefined].forEach((p, i) => { c.save(); c.translate((32 + i * 452) * k, 110 * k); if (p) drawPoster(c, 420 * k, 630 * k, p); else drawBlank(c, 420 * k, 630 * k); c.restore(); });
  c.fillStyle = '#fffdf6'; c.fillRect(940 * k, 76 * k, 468 * k, 250 * k); c.fillStyle = '#c2392a'; c.fillRect(940 * k, 76 * k, 468 * k, 6 * k);
}
