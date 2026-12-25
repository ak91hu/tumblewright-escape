// Films the game for the trailer: real scenes with the real controls, one picture after the other on a clock that this tool moves.
// So a machine without a graphics card gets the same film, only later. No scene shows how a room is solved.
// Usage: node tools/qa/film.mjs --scene=door [--from=0 --to=60] [--size=3840x2160] [--sound] | --plan [--only=door,wake] [--chunk=20]
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FPS, SCENES } from './scenes.mjs';

const arg = (name, fallback) => { const a = process.argv.find((x) => x === `--${name}` || x.startsWith(`--${name}=`)); return a ? (a.split('=')[1] ?? true) : fallback; };
if (arg('plan')) {
  const only = arg('only', '').toString().split(',').filter(Boolean), chunk = Number(arg('chunk', 60)), names = Object.keys(SCENES).filter((n) => !only.length || only.includes(n));
  // Long scenes first: the last machine to finish decides how long everything takes.
  const pictures = names.flatMap((scene) => Array.from({ length: Math.ceil(SCENES[scene].frames / chunk) }, (_, i) => ({ scene, from: i * chunk, to: Math.min(SCENES[scene].frames, (i + 1) * chunk) })));
  console.log(JSON.stringify([...names.map((scene) => ({ scene, sound: true, from: 0, to: SCENES[scene].frames })), ...pictures]));
  process.exit(0);
}

const { chromium } = await import('playwright-core'), { startServer } = await import('./server.mjs'), { progress } = await import('../../packages/vault/src/checks/progress.mjs');
const id = arg('scene'), scene = SCENES[id], from = Number(arg('from', 0)), to = Number(arg('to', scene.frames)), sound = Boolean(arg('sound')), [width, height] = arg('size', '3840x2160').split('x').map(Number);
const out = fileURLToPath(new URL('../../qa/film/', import.meta.url)), name = sound ? id : `${id}-${String(from).padStart(4, '0')}`, limit = 3000000, begun = Date.now();
const log = (text) => console.log(`${((Date.now() - begun) / 1000).toFixed(0).padStart(5)} s  ${text}`);
mkdirSync(out, { recursive: true });

const server = await startServer(8795, { HINT_MINUTES: '0,6,9' }), { base } = server;
const browser = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
// The page is always 1920 wide, so that the display has its usual size; the pixels are finer. Until the scene stands, the picture is tiny.
const context = await browser.newContext({ viewport: { width: 320, height: 180 }, deviceScaleFactor: height / 1080, serviceWorkers: 'block' });
context.setDefaultTimeout(limit);
await context.addInitScript(({ quality, volume }) => {
  localStorage.setItem('tw-lang', 'en');
  localStorage.setItem('tw-settings', JSON.stringify({ state: { quality, volume, music: 0, voices: false }, version: 3 }));
  Element.prototype.requestPointerLock = () => Promise.resolve();
  addEventListener('blur', (e) => e.stopImmediatePropagation(), true);
  if (window.parent !== window) return;
  // The clock: until it is held everything runs as usual, then time passes only in `tick`.
  const real = { now: performance.now.bind(performance), date: Date.now, raf: requestAnimationFrame.bind(window), set: setTimeout.bind(window), clear: clearTimeout.bind(window), fetch: fetch.bind(window) }, start = real.date() - real.now();
  let held = false, now = 0, ids = 1e9, calls = [], open = 0;
  const timers = new Map(), time = () => (held ? now : real.now()), fire = (t) => { if (!timers.has(t.id)) return; if (t.every === undefined) timers.delete(t.id); else { t.due += Math.max(1, t.every); arm(t); } t.f(...t.args); };
  const arm = (t) => { if (!held) t.native = real.set(() => fire(t), Math.max(0, t.due - real.now())); };
  const later = (repeat) => (f, ms = 0, ...args) => { const t = { id: ++ids, f, args, due: time() + (Number(ms) || 0), every: repeat ? Number(ms) || 0 : undefined }; timers.set(t.id, t); arm(t); return t.id; };
  const forget = (i) => { const t = timers.get(i); if (t) { real.clear(t.native); timers.delete(i); } };
  performance.now = time;
  Date.now = () => start + time();
  Object.assign(window, {
    setTimeout: later(false), setInterval: later(true), clearTimeout: forget, clearInterval: forget,
    requestAnimationFrame: (f) => { const c = { id: ++ids, f }; calls.push(c); if (!held) real.raf(() => { if (!held && calls.includes(c)) { calls = calls.filter((x) => x !== c); f(time()); } }); return c.id; },
    cancelAnimationFrame: (i) => { calls = calls.filter((c) => c.id !== i); },
    fetch: async (...a) => { open++; try { return await real.fetch(...a); } finally { real.set(() => { open--; }, 5); } },
  });
  const rest = (ms = 0) => new Promise((r) => real.set(r, ms));
  let seed = 1;
  Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const tapes = [], connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (node, ...a) {
    if (node instanceof AudioDestinationNode && this.context instanceof AudioContext) { const to = this.context.createMediaStreamDestination(); connect.call(this, to); tapes.push(to.stream); }
    return connect.call(this, node, ...a);
  };
  window.film = {
    real, rest,
    hold() { now = real.now(); held = true; for (const t of timers.values()) real.clear(t.native); },
    seed(n) { seed = n; },
    async tick(ms) {
      now += ms;
      for (const t of [...timers.values()].filter((x) => x.due <= now).sort((a, b) => a.due - b.due)) fire(t);
      for (const a of document.getAnimations()) { if (a.playState === 'finished') continue; a.pause(); const at = (Number(a.currentTime) || 0) + ms, end = Number(a.effect?.getComputedTiming().endTime); if (at >= end) a.finish(); else a.currentTime = at; }
      const due = calls;
      calls = [];
      for (const c of due) c.f(now);
      await rest();
      for (let i = 0; open && i < 2000; i++) await rest(5);
      await rest();
    },
    /** Records the world of the game. The sounds of the menus come from another sound card and stay out. */
    record() { return tapes.slice(-1).map((stream) => { const r = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 256000 }), parts = []; r.ondataavailable = (e) => parts.push(e.data); r.start(); return () => new Promise((done) => { r.onstop = async () => { const b = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); done(btoa(s)); }; r.stop(); }); }); },
  };
}, { quality: sound ? 'lite' : arg('quality', 'high'), volume: sound ? 0.5 : 0 });

const page = await context.newPage(), problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of 40[13]/.test(m.text())) problems.push(m.text().slice(0, 400)); });
page.on('pageerror', (e) => problems.push(`${e.message}\n${e.stack}`));
const wait = (f, value) => page.waitForFunction(f, value, { timeout: limit, polling: 250 }), ready = () => wait(() => { const said = document.body?.textContent.match(/Cannot start: [^.]+/); if (said) throw new Error(said[0]); return window.game?.get().ready; });
const post = async (path, data = {}) => { const r = await context.request.post(`${base}/v1${path}`, { data }); if (!r.ok()) throw new Error(`${path}: ${r.status()}`); return r; };
const get = async (path) => (await context.request.get(`${base}/v1${path}`)).json();
/** Lets time pass without drawing. */
const step = (frames) => page.evaluate(async ([n, ms]) => { while (n-- > 0) await window.film.tick(ms); }, [frames, 1000 / FPS]);
const until = async (what, f, value) => { for (let i = 0; i < 3000; i++) { if (await page.evaluate(f, value)) return; await step(1); await new Promise((r) => setTimeout(r, 30)); } throw new Error(`Timeout: ${what}`); };
const tools = { page, step, until, post, get, progress: (stop, after) => progress(context.request, base, stop, after) };

try {
  await page.goto(`${base}/?webgl=1&set=scale:1,minScale:1`);
  await ready();
  if (scene.before) { await scene.before(tools); await page.reload(); await ready(); }
  log('ready');
  // Everything is there before the first picture, the fine light of the rooms too.
  await page.evaluate(() => {
    const { world, post } = window.director, refine = world.refine.bind(world);
    post.render = () => {};
    world.refine = () => (window.film.fine = refine().then(() => { window.film.done = true; }));
  });
  if (!sound || scene.rooms) await wait(() => window.film.done);
  log('all rooms');
  await page.evaluate(() => { window.film.hold(); window.game.set({ pointer: true }); });
  // The clock on the wall of the server runs while the pictures are drawn, so the film does without it.
  await page.evaluate((css) => { const sheet = new CSSStyleSheet(); sheet.replaceSync(css); document.adoptedStyleSheets.push(sheet); }, `.s-elapsed, .s-bars { display: none !important } ${scene.style ?? ''}`);
  if (!sound) await page.setViewportSize({ width: 1920, height: 1080 });
  await step(3);
  if (scene.button) { await page.getByRole('button', { name: scene.button }).first().click({ timeout: 60000 }); await until('the game goes on', () => window.game.get().started && !window.game.get().fade); }
  await scene.setup?.(tools);
  await page.evaluate((act) => {
    const d = window.director, V = d.player.position.constructor, press = (type) => (code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
    window.film.help = {
      down: press('keydown'), up: press('keyup'),
      /** Turns the head a little further towards a point (Blender axes). */
      face(at, k = 0.08) { const p = d.player, c = d.camera.position, dx = at[0] - c.x, dz = -at[1] - c.z, yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(at[2] - c.y, Math.hypot(dx, dz)); p.yaw += Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) * k; p.pitch += (pitch - p.pitch) * k; },
      stand(stage, at, look) { const p = d.player; p.enter(stage, new V(at[0], at[2] ?? 0, -at[1]), 0); const q = p.position, dx = look[0] - q.x, dz = -look[1] - q.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(look[2] - q.y - p.eye, Math.hypot(dx, dz)); },
    };
    window.film.act = (0, eval)(`(${act})`);
  }, String(scene.act ?? (() => {})));
  if (scene.place) await page.evaluate(([a, l, s]) => window.film.help.stand(s, a, l), [...scene.place, scene.stage ?? 'building']);
  // Every machine that films a part of this scene begins at the same moment.
  await page.evaluate(() => { const { world } = window.director; world.time = 100; const frame = world.renderer._nodes?.nodeFrame; if (frame) frame.time = 100; window.film.seed(7); window.game.set({ pointer: true }); });
  log('the scene stands');
  const act = (f) => page.evaluate(async ([n, ms]) => { const { film, director, game } = window; await film.act(n, director, game, film.help, film); await film.tick(ms); }, [f, 1000 / FPS]);
  const lead = scene.lead ?? 0;

  if (sound) {
    const { late, files } = await page.evaluate(async ([first, last, ms]) => {
      const { film, director, game } = window, { real } = film;
      let tapes, zero = real.now(), late = 0;
      for (let f = 0; f < last; f++) {
        if (f === first) { tapes = film.record(); zero = real.now() - f * ms; }
        await film.act(f, director, game, film.help, film);
        await film.tick(ms);
        const ahead = zero + (f + 1) * ms - real.now();
        if (ahead > 0) await film.rest(ahead);
        late = Math.max(late, -ahead);
      }
      return { late, files: await Promise.all(tapes.map((stop) => stop())) };
    }, [lead, lead + scene.frames, 1000 / FPS]);
    files.forEach((b, i) => writeFileSync(`${out}${id}-${i}.webm`, Buffer.from(b, 'base64')));
    log(`${files.length} tracks, up to ${Math.round(late)} ms late`);
    if (late > 250) throw new Error('The sound does not fit the pictures');
  } else {
    for (let f = 0; f < lead + from; f++) await act(f);
    await page.evaluate(() => { delete window.director.post.render; });
    const cdp = await context.newCDPSession(page);
    const coder = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'fast', '-crf', '10', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', `${out}${name}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] }), ended = new Promise((r) => coder.on('close', r));
    for (let f = from; f < to; f++) {
      await act(lead + f);
      await page.evaluate(() => new Promise((r) => window.film.real.raf(() => window.film.real.raf(r))));
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
      if (!coder.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => coder.stdin.once('drain', r));
      if (f - from < 3 || f % 10 === 0) log(`picture ${f}`);
    }
    coder.stdin.end();
    if (await ended) throw new Error('ffmpeg failed');
    log(execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-show_entries', 'stream=width,height,nb_read_packets', '-of', 'csv=p=0', `${out}${name}.mp4`], { encoding: 'utf8' }).trim());
  }
  if (problems.length) throw new Error('Browser errors');
} catch (e) {
  console.error(e.message, JSON.stringify(await page.evaluate(() => { const g = window.game?.get(); return g && { mode: g.mode, place: g.place, menu: g.menu, fade: g.fade, error: g.error }; }).catch(() => null)));
  console.error([...new Set(problems)].slice(0, 6).join('\n'));
  process.exitCode = 1;
}
await browser.close();
server.kill();
process.exit();
