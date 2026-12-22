type Ctx = CanvasRenderingContext2D;
const INTER = '"Inter Variable", sans-serif', COND = `'Barlow Condensed', ${INTER}`, SERIF = "'Instrument Serif', serif";
export const LANE_COLOURS = ['#56c795', '#f0b44a', '#7fb6ff'] as const;
const text = (c: Ctx, s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left', most?: number) => { c.font = font; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y, most); };

/** The split-flap counter over the stations: the minutes won, and how many the night needs. */
export function drawCounter(c: Ctx, w: number, h: number, minutes: number, needed: number) {
  c.fillStyle = '#0b0d0c'; c.fillRect(0, 0, w, h);
  const cells = [...`${String(Math.min(999, minutes)).padStart(3, ' ')}/${needed ? String(needed).padStart(3, ' ') : '   '}`], cw = (w * 0.95) / cells.length, y = h * 0.1, high = h * 0.8, reached = needed > 0 && minutes >= needed;
  cells.forEach((sign, i) => {
    const x = w * 0.025 + i * cw, g = c.createLinearGradient(0, y, 0, y + high);
    if (sign !== '/') { g.addColorStop(0, '#2b3033'); g.addColorStop(0.49, '#1e2224'); g.addColorStop(0.51, '#24282b'); g.addColorStop(1, '#181b1d'); c.fillStyle = g; c.beginPath(); c.roundRect(x, y, cw * 0.92, high, h * 0.05); c.fill(); }
    text(c, sign, x + cw * 0.46, h * 0.53, `700 ${h * (sign === '/' ? 0.5 : 0.7)}px ${COND}`, i > 3 ? '#e9c97e' : reached ? '#7fe3b0' : '#f7f2e4', 'center');
    if (sign !== '/') { c.fillStyle = '#000000b0'; c.fillRect(x, h * 0.495, cw * 0.92, h * 0.014); }
  });
}
/** The enamel sign of a station: number and name. */
export function drawLane(c: Ctx, w: number, h: number, lane: 0 | 1 | 2, name: string) {
  c.fillStyle = '#efe6cf'; c.fillRect(0, 0, w, h);
  c.fillStyle = ['#1f7a50', '#a86708', '#28589c'][lane]; c.fillRect(0, 0, h * 0.95, h);
  text(c, String(lane + 1), h * 0.475, h * 0.54, `700 ${h * 0.8}px ${COND}`, '#fffdf4', 'center');
  text(c, name.toUpperCase(), h * 1.12, h * 0.54, `700 ${h * 0.5}px ${COND}`, '#17231d', 'left', w - h * 1.25);
}
/** What the desk shows while nobody stands at it. */
export function drawNightDesk(c: Ctx, w: number, h: number, title: string, lanes: string[]) {
  const k = w / 1440, g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#14201b'); g.addColorStop(1, '#0b110e'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#0a0f0c'; c.fillRect(0, 0, w, 56 * k); text(c, title, 72 * k, 30 * k, `400 ${29 * k}px ${SERIF}`, '#f3efe6');
  c.fillStyle = '#f2ecdb'; c.beginPath(); c.roundRect(24 * k, 76 * k, 500 * k, 484 * k, 6 * k); c.fill();
  c.fillStyle = '#24211b'; c.fillRect(52 * k, 130 * k, 300 * k, 22 * k); c.fillStyle = '#24211b66';
  for (let i = 0; i < 4; i++) c.fillRect(52 * k, (180 + i * 30) * k, (i === 3 ? 210 : 440) * k, 9 * k);
  lanes.forEach((name, i) => {
    const x = (552 + i * 293) * k;
    c.fillStyle = '#0a100d'; c.beginPath(); c.roundRect(x, 76 * k, 277 * k, 590 * k, 12 * k); c.fill();
    c.fillStyle = LANE_COLOURS[i]; c.fillRect(x, 235 * k, 277 * k, 3 * k); text(c, name.toUpperCase(), x + 18 * k, 130 * k, `600 ${22 * k}px ${COND}`, '#f3efe6', 'left', 240 * k);
  });
}
