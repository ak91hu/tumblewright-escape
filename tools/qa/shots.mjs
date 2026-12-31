// Takes pictures of the photo points in a real browser against the e2e build.
// Usage: node tools/qa/shots.mjs [--lang=hu] [--only=camA,title] [--quality=lite,standard | gpu,high] [--webgl] [--size=1440x810] [--perf]
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { startServer } from './server.mjs';

const arg = (name, fallback) => { const a = process.argv.find((x) => x === `--${name}` || x.startsWith(`--${name}=`)); return a ? (a.split('=')[1] ?? true) : fallback; };
const root = new URL('../../', import.meta.url), day = new Date().toISOString().slice(0, 10), out = fileURLToPath(new URL(`qa/shots/${day}/`, root));
const only = arg('only', '')?.toString().split(',').filter(Boolean), list = arg('quality', 'standard').split(','), qualities = list.filter((q) => q !== 'gpu'), [width, height] = arg('size', '1440x810').split('x').map(Number), /** `gpu` in the list of presets asks for WebGPU, also where it runs in software. */ webgl = arg('webgl', false) && !list.includes('gpu'), perf = arg('perf', false), set = arg('set', '');
mkdirSync(out, { recursive: true });

const server = await startServer(8791, { HINT_MINUTES: '0,0,0' }), { base } = server;
// Without a window the pictures are drawn in software, e.g. on a runner without a graphics card: slow, but the same.
const headless = process.env.E2E_HEADLESS === '1', limit = headless ? 1200000 : 180000;
const browser = await chromium.launch(headless ? { headless, ...(webgl ? {} : { channel: 'chromium' }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(webgl ? [] : ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--use-vulkan=swiftshader'])] } : { channel: 'chrome', headless: false, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', `--window-size=${width + 40},${height + 130}`, ...(perf ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });
const results = [];

/** Rooms that open in the course of the game, and what has to be solved for them. Needs the sealed vault. */
const ROOMS = { meeting: 'robot', sorting: 'sorting', belt: 'sorting', chaos: 'suite', suite: 'suite', board: 'exit' };
/** The rooms below the office need nothing that is solved. */
const BELOW = ['dispatch', 'dispatchDesk', 'dispatchBack', 'dispatchRun', 'dispatchConsole', 'studio', 'studioTable', 'studioBack', 'studioPrint', 'studioPosters', 'studioConsole', 'canteen', 'canteenBench', 'canteenBack', 'canteenBar', 'canteenExit', 'canteenBoard', 'canteenConsole', 'landing'];
/** Every photo point prepares the page and returns when the picture is worth taking. */
const CAMS = ['camP1', 'camP2', 'camP3', 'camP4', 'camP5', 'camP6', 'camP7', 'camP8', 'camP9', 'camA', 'camD', 'sofa', 'partition', 'neighbour', 'entry', 'innerDoor', 'kitchen'];
/** An asset that is missing or a shader that fails ends the wait at once. */
const READY = () => { const said = document.body?.textContent.match(/Cannot start: [^.]+/); if (said) throw new Error(said[0]); return window.game?.get().ready; };
const settle = (page, frames = 12) => page.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), frames);
const shown = (p) => p.waitForFunction(() => performance.getEntriesByName('tw:shown').length, null, { timeout: limit });
const points = {
  title: { path: '/?', run: async (p) => { await p.waitForFunction(READY, null, { timeout: limit }); } },
  ...Object.fromEntries(CAMS.map((id) => [id, {
    path: `/?qa=1&shot=${id}`,
    run: async (p) => {
      await p.waitForFunction(READY, null, { timeout: limit });
      await p.evaluate(async (street) => {
        const d = window.director;
        if (street) { await d.world.load('street'); d.world.activate('street'); d.robot.place(11.2, -19.6, 0, (-62 * Math.PI) / 180); d.world.storm.strike(1); d.world.storm.update(0.05, 1); await d.post.compile(); }
        window.game.set({ menu: '', started: false });
      }, id === 'camD');
    },
  }])),
  ...Object.fromEntries(Object.entries(ROOMS).map(([id, to]) => [id, {
    path: `/?qa=1&shot=${id}`,
    run: async (p) => {
      const { progress } = await import('../../packages/vault/src/checks/progress.mjs');
      await p.waitForFunction(READY, null, { timeout: limit });
      await progress(p.context().request, base, to);
      if (to === 'sorting') await p.context().request.post(`${base}/v1/sorting/start`, { data: {} });
      if (id === 'belt') { const { sorting } = (await (await p.context().request.get(`${base}/v1/state`)).json()).state; await p.context().request.post(`${base}/v1/sorting/exam`, { data: { photos: sorting.photos.map((x) => x.id) } }); }
      await p.reload();
      await p.waitForFunction(() => window.game?.get().ready && window.director.world.stages.has('suite'), null, { timeout: limit });
      await p.evaluate(async (belt) => {
        const d = window.director;
        await d.spawn();
        window.game.set({ menu: '', started: false });
        if (!belt) return;
        window.game.set({ mode: 'sorter' });
        void d.playLine();
        await new Promise((r) => setTimeout(r, 1500));
        for (let i = 0; i < 400; i++) d.world.sorter.update(1 / 60);
        d.world.updateShadows();
      }, id === 'belt');
    },
  }])),
  ...Object.fromEntries(BELOW.map((id) => [id, {
    path: `/?qa=1&shot=${id}`,
    run: async (p) => {
      await p.waitForFunction(READY, null, { timeout: limit });
      await p.evaluate(async (shot) => {
        const d = window.director, { world } = d, room = shot.startsWith('studio') ? 'studio' : shot.startsWith('canteen') ? 'canteen' : 'dispatch';
        await world.load(room);
        await world.prepare(room, d.post);
        window.game.set({ menu: '', started: false });
        const step = (m, seconds) => { for (let t = 0; t < seconds; t += 1 / 60) m.update(1 / 60); };
        // The machines stand still while the picture is taken.
        if (shot === 'dispatchRun') { void world.tubes.play([0, 1, 2, 1, 0, 2, 2, 1, 0, 1].map((lane, i) => ({ lane, ok: i % 4 !== 2 }))); step(world.tubes, 4.3); world.tubes.speed = 0; }
        if (shot === 'studioPrint') { void world.press.print(); step(world.press, 2.75); world.press.speed = 0; }
        if (shot === 'studio') world.press.finished();
        if (shot === 'canteenBoard') { world.flaps.set([' THE ROBOT GUESSES', 'CANDLE           64%', 'LAMP             22%', 'LANTERN           9%'], -1); world.flaps.signal('bad'); Object.assign(world.flaps, { running: true, update() {} }); }
        if (shot === 'landing') { const { stages, water } = world; stages.get('stairs').doors.dispatch.set(true, true); water.level = -9.86; water.update(4, new water.group.position.constructor(), 0, 0); }
        world.updateShadows();
      }, id);
    },
  }])),
  /** The three people side by side, one of them alone, and the scanned things of the office. */
  ...Object.fromEntries(Object.entries({
    staff: { at: [0.2, -6.7, 1.6], look: [0.2, -3.6, 0.95], people: { noemi: [-0.7, -3.7, 'agree'], mireille: [0.2, -3.5, 'rest'], subrata: [1.1, -3.8, 'point'] } },
    noemi: { at: [0.2, -5.2, 1.6], look: [0.2, -3.6, 1.25], people: { noemi: [0.2, -3.7, 'rest'] } }, mireille: { at: [0.2, -5.2, 1.6], look: [0.2, -3.6, 1.25], people: { mireille: [0.2, -3.7, 'rest'] } }, subrata: { at: [0.2, -5.2, 1.6], look: [0.2, -3.6, 1.25], people: { subrata: [0.2, -3.7, 'rest'] } },
    walking: { at: [2.6, -4.6, 1.5], look: [0.1, -4, 0.85], people: { noemi: [-0.5, -5.4, 'walk'], subrata: [0.3, -3.4, 'walk'] } },
    reception: { at: [-2.75, -18.15, 1.62], look: [-3.8, -18.7, 1.1] }, cleaning: { at: [0.1, -12.6, 1.6], look: [-1.5, -14.1, 0.3] }, clipboard: { at: [-4.6, -13.9, 1.6], look: [-5.25, -14.6, 1.08] },
  }).map(([id, { at, look, people = {} }]) => [id, {
    path: '/?qa=1&shot=entry',
    run: async (p) => {
      await p.waitForFunction(READY, null, { timeout: limit });
      await p.waitForFunction((n) => window.director.world.stages.get('office').finds && window.director.people.members.length >= n, Object.keys(people).length, { timeout: limit });
      await p.evaluate(({ at, look, people }) => {
        const d = window.director;
        Object.assign(window.__poses.entry, { at, look, fov: 50 });
        for (const { person } of d.people.members) {
          const [x, y, what] = people[person.who] ?? [];
          if (what === undefined) continue;
          person.place(x, 0, -y, Math.atan2(at[0] - x, y - at[1]));
          person.root.visible = true;
          if (what === 'walk') person.path = [[x, y + 9]]; else if (what !== 'rest') person.gesture(what);
          for (let i = 0; i < 70; i++) person.update(1 / 60, false);
        }
        window.game.set({ menu: '', started: false });
        d.world.updateShadows();
      }, { at, look, people });
    },
  }])),
  /** Draw calls and triangles from many places in the stairwell and the three rooms below, all doors open, eight directions each. */
  tour: {
    path: '/?qa=1&shot=landing',
    run: async (p) => {
      await p.waitForFunction(READY, null, { timeout: limit });
      const rows = await p.evaluate(async () => {
        const d = window.director, { world } = d, pose = window.__poses.landing, stairs = world.stages.get('stairs');
        for (const room of ['dispatch', 'studio', 'canteen']) { await world.load(room); await world.prepare(room, d.post); }
        for (const door of Object.values(stairs.doors)) door.set(true, true);
        world.water.level = -9.86;
        world.water.update(4, new world.water.group.position.constructor(), 0, 0);
        window.game.set({ menu: '', started: false });
        world.updateShadows();
        const frames = (n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), places = { door: [0.3, -12.7, 1.65] }, rows = [];
        for (const [f, name] of ['', 'dispatch', 'studio', 'canteen'].entries()) {
          const z = -3.3 * f + 1.65;
          if (f) Object.assign(places, { [`${name} landing`]: [0.6, -13.2, z], [`${name} sill`]: [0.3, -12.1, z], [`flight to ${name}`]: [1.4, -15.6, z + 0.8], [`turn above ${name}`]: [0.3, -17.4, z + 1.65] });
          if (f) Object.assign(places, { [`${name} entry`]: [0.35, -11.3, z], [`${name} middle`]: [3, -8.6, z], [`${name} corner`]: [6.6, -6.4, z], [`${name} west`]: [-0.3, -6.4, z] });
        }
        pose.fov = 72;
        for (const [name, at] of Object.entries(places)) for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          Object.assign(pose, { at, look: [at[0] + Math.sin(a), at[1] + Math.cos(a), at[2] - 0.12] });
          await frames(4);
          rows.push({ name, turn: k * 45, calls: window.__qa.stats.calls, triangles: window.__qa.stats.triangles });
        }
        return rows;
      });
      for (const name of new Set(rows.map((r) => r.name))) { const worst = rows.filter((r) => r.name === name).sort((a, b) => b.calls - a.calls)[0]; console.log(`tour ${JSON.stringify(worst)}`); }
    },
  },
  workstation: { path: '/prompt-injection/?qa=1', run: (p) => p.waitForSelector('.overlay:not(.hidden) .lock', { timeout: limit }).then(() => shown(p)) },
  robot: {
    path: '/robot/?qa=1',
    run: async (p) => {
      const { progress } = await import('../../packages/vault/src/checks/progress.mjs');
      await p.waitForSelector('.locked-room', { timeout: limit });
      await progress(p.context().request, base, 'robot');
      await p.reload();
      await p.waitForSelector('.rb .view:not(:has(.veil))', { timeout: limit });
      await shown(p);
    },
  },
};

/** The same places from a camera that moves 4 mm in every frame and then stops: shows what flickers, crawls or drags. */
const FRAMES = 26, KEPT = [16, 17, 18, 19, 25];
for (const id of ['camA', 'camD', 'belt']) points[`motion${id}`] = {
  path: points[id].path,
  run: points[id].run,
  sequence: (p) => p.evaluate(([n, kept]) => new Promise((done) => {
    const out = [], canvas = document.querySelector('canvas');
    let i = 0;
    window.__qa.drift = 0.004;
    const f = () => {
      if (window.director.world.sorter && location.search.includes('belt')) window.director.world.sorter.update(1 / 60);
      if (kept.includes(i)) out.push(canvas.toDataURL('image/png'));
      if (i === 19) window.__qa.drift = 0;
      if (++i < n) requestAnimationFrame(f); else done(out);
    };
    requestAnimationFrame(f);
  }), [FRAMES, KEPT]),
};

for (const quality of qualities) for (const [id, point] of Object.entries(points)) {
  if (only.length && !only.includes(id)) continue;
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addInitScript((l) => localStorage.setItem('tw-lang', l), arg('lang', 'en'));
  context.setDefaultTimeout(limit);
  await context.addInitScript((q) => localStorage.setItem('tw-settings', JSON.stringify({ state: { quality: q, volume: 0, voices: false }, version: 3 })), quality);
  const page = await context.newPage(), errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || /TSL|shader|THREE/.test(m.text()) && m.type() === 'warning') errors.push(m.text().slice(0, 600)); });
  page.on('pageerror', (e) => errors.push(`${e.message}\n${e.stack?.split('\n').slice(0, 4).join('\n')}`));
  const name = `${id}-${quality}${webgl ? '-webgl2' : ''}${set ? `-${set.replace(/\W+/g, '_')}` : ''}`, t = Date.now();
  try {
    await page.goto(base + point.path + (webgl ? '&webgl=1' : '') + (set ? `&set=${set}` : '') + (perf ? '&pace=1' : ''));
    await point.run(page);
    await settle(page, perf ? 30 : 12);
    if (point.sequence) for (const [i, url] of (await point.sequence(page)).entries()) writeFileSync(`${out}${name}-f${KEPT[i]}.png`, Buffer.from(url.split(',')[1], 'base64'));
    const row = { name, secondsToReady: (Date.now() - t) / 1000 };
    if (perf) {
      // Nothing may load, bake or compile in the background while the frames are timed, and the dynamic resolution has to settle.
      await page.waitForFunction(() => performance.getEntriesByName('tw:shown').length > 0 && (!window.director || ['office', 'stairs', 'sorting', 'suite', 'street'].every((s) => window.director.world.stages.has(s))), null, { timeout: limit });
      for (let last = -1, calm = 0; calm < 4;) { await settle(page, 60); const now = await page.evaluate(() => window.__qa.scale); calm = now === last ? calm + 1 : 0; last = now; }
      await page.evaluate(() => { window.__qa.times.length = 0; });
      await settle(page, 150);
      const times = (await page.evaluate(() => [...window.__qa.times])).sort((a, b) => a - b), mean = times.reduce((a, b) => a + b, 0) / times.length;
      Object.assign(row, { width, height, fps: +(1000 / mean).toFixed(1), median: +(1000 / times[times.length >> 1]).toFixed(1), low1: +(1000 / times[Math.floor(times.length * 0.99)]).toFixed(1), scale: +(await page.evaluate(() => window.__qa.scale)).toFixed(2) });
    }
    Object.assign(row, await page.evaluate(() => ({ ...window.__qa.stats, heapMb: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6) })));
    results.push(row);
    console.log(JSON.stringify(row));
  } catch (e) { errors.push(e.message.split('\n')[0]); }
  await page.screenshot({ timeout: limit, path: `${out}${name}.png` }).catch((e) => errors.push(e.message));
  if (errors.length) console.log(`${name}: ${[...new Set(errors)].slice(0, 6).join('\n  ')}`);
  await context.close();
}
if (perf) { const file = fileURLToPath(new URL('qa/perf.json', root)), old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}; writeFileSync(file, `${JSON.stringify({ ...old, ...Object.fromEntries(results.map((r) => [r.name, r])) }, null, 2)}\n`); }
await browser.close();
server.kill();
