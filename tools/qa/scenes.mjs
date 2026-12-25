// The scenes of the trailer in their order. `before` plays the server up to the room, `setup` prepares the room, `lead` passes
// unseen, and `act` runs in the page before every picture: picture, director, game, help (keys and head), film.

export const FPS = 30;
/** One of the pieces that were composed for the game, and the second at which it begins. */
export const MUSIC = { file: 'music.tense.webm', from: 0, loud: 0.8 };
const office = async ({ post }) => { await post('/prologue'); await post('/voicemail'); };
const at = (seconds) => Math.round(seconds * FPS);

export const SCENES = {
  wake: {
    button: 'New game', frames: at(5.4), lead: 30,
    // Space on the beat, as a player would press it.
    act: (f, d, game, { down }) => { const p = d.prologue; if (game.get().mode === 'float' && !p.diving && p.beat > 0.77 && p.beat < 0.85) down('Space'); },
  },
  door: {
    button: 'New game', frames: at(10.4),
    setup: async ({ page, step }) => { await step(72); await page.evaluate(() => { const { prologue: p } = window.director; p.breath = 70; p.position.y += 1.15; window.game.set({ mode: 'swim', subtitle: undefined }); }); },
    act: (f, d, game, { down, up, face }, film) => {
      const { mode } = game.get(), p = d.prologue;
      if (f === 0) { down('KeyW'); down('ShiftLeft'); }
      if (mode === 'swim') face([0.15, -12, 1], 0.05);
      if (mode === 'push' && film.pushed === undefined) { film.pushed = f; up('KeyW'); up('ShiftLeft'); down('KeyE'); p.push = 0.8; }
      if (mode === 'cutscene') up('KeyE');
    },
  },
  office: {
    title: 'Seven rooms between you and the street.',
    button: 'Continue', before: office, frames: at(4.4), lead: 10, place: [[-0.35, -9.4], [0.9, 4, 1.5]],
    act: (f, d, game, { down, face }) => { if (f === 0) down('KeyW'); face(f < 75 ? [-0.1, 8, 1.5] : [1.6, 8, 1.3], 0.03); },
  },
  throw: {
    button: 'Continue', before: office, frames: at(3.8),
    setup: async ({ page, step, until }) => {
      // The things of the office get their bodies one after the other.
      await step(90);
      const list = await page.evaluate(() => window.director.player.tumble.things.filter((l) => l.kind === 'mug' && !l.gone && l.turn.y ** 2 + l.turn.w ** 2 > 0.98).map((l) => [l.at.x, -l.at.z, l.at.y]));
      for (const [x, y, z] of list) for (const [dx, dy] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) {
        await page.evaluate(([px, py, tx, ty, tz]) => { const p = window.director.player, V = p.position.constructor; p.enter('building', new V(px, 0, -py), 0); const q = p.position, a = tx - q.x, b = -ty - q.z; p.yaw = Math.atan2(-a, -b); p.pitch = Math.atan2(tz - q.y - p.eye, Math.hypot(a, b)); }, [x + dx * 0.95, y + dy * 0.95, x, y, z + 0.05]);
        await step(4);
        if (await page.evaluate(() => window.director.things.target?.kind) === 'mug') { console.log(`mug at ${[x, y, z].map((v) => v.toFixed(2))}, from ${[dx, dy]}`); await until('silence', () => !window.game.get().subtitle); return; }
      }
      throw new Error('no mug within reach');
    },
    act: (f, d, game, { down, up }, film) => {
      const p = d.player;
      if (f === 10) { down('KeyG'); up('KeyG'); film.yaw = p.yaw; }
      if (f > 26 && f < 60) { p.yaw += (film.yaw + 1.9 - p.yaw) * 0.11; p.pitch += (0.02 - p.pitch) * 0.11; }
      if (f === 62) { down('KeyR'); up('KeyR'); }
      if (f > 66 && f < 100) p.pitch += (-0.3 - p.pitch) * 0.07;
    },
  },
  robot: {
    title: 'A robot that does exactly what your code says.',
    button: 'Continue', before: ({ progress }) => progress('robot'), frames: at(4.2), lead: 38,
    setup: async ({ page }) => {
      const { PREVIEW, run } = await import('../../packages/robot-sim/src/index.ts');
      // A program that nobody would hand in: it walks into the furniture of the course that everybody can see.
      const result = await run('forward(); forward(); turnRight(); forward(); turnLeft(); forward(); forward(); turnLeft(); turnLeft(); turnLeft(); turnLeft(); forward();', PREVIEW);
      await page.evaluate((runs) => { window.game.set({ subtitle: undefined }); window.film.runs = runs; }, JSON.stringify([{ course: PREVIEW, result, label: 'Test run' }]));
    },
    act: (f, d, game, help, film) => { if (f === 0) { d.setMode('tv'); void d.playRuns(film.runs, 'test'); } },
  },
  sorting: {
    title: 'A machine that learned the wrong lesson.',
    button: 'Continue', rooms: true, frames: at(4.6), lead: 105,
    before: async ({ progress, post, get }) => { await progress('sorting'); await post('/sorting/start'); const { state } = await get('/state'); await post('/sorting/exam', { photos: state.sorting.photos.map((x) => x.id) }); },
    act: (f, d, game) => { if (f === 0) { game.set({ mode: 'sorter', subtitle: undefined }); void d.playLine(); } },
  },
  papers: {
    title: 'An office buried in its own paper.',
    button: 'Continue', rooms: true, before: ({ progress }) => progress('suite'), frames: 104, lead: 64,
    setup: async ({ page, progress }) => { await progress('exit', 'suite'); await page.evaluate(() => { window.game.set({ subtitle: undefined }); void window.director.reveal(); }); },
  },
  tubes: {
    title: 'One night of work to share out.',
    button: 'Continue', rooms: true, frames: at(4.2), lead: 60,
    before: async ({ progress, post, get }) => { await progress('exit'); await post('/key/pickup'); await post('/dispatch/start'); const { cards } = await get('/dispatch/cards'); await post('/dispatch/run', { lanes: Object.fromEntries(cards.map((c, i) => [c.id, i % 3])) }); },
    act: (f, d, game) => { if (f === 0) { game.set({ mode: 'dispatch', subtitle: undefined }); void d.playTubes(); } },
  },
  press: {
    title: 'A press that prints exactly what you say.',
    button: 'Continue', rooms: true, before: ({ progress }) => progress('studio'), frames: at(3.8), lead: 24,
    act: (f, d, game) => { if (f === 0) { game.set({ mode: 'studio', subtitle: undefined }); void d.playPress(JSON.stringify({ subject: 'cat', colour: 'pink', sky: 'moon', count: 'three', look: 'dots', place: 'middle', edge: 'waves', word: 'MEOW' })); } },
  },
  flaps: {
    title: 'A robot that guesses what you mean.',
    button: 'Continue', rooms: true, before: ({ progress }) => progress('ground'), frames: 80, lead: 10,
    act: (f, d, game) => { if (f === 0) { game.set({ mode: 'canteen', subtitle: undefined }); void d.playFlaps(JSON.stringify({ guesses: [{ word: 'CANDLE', sure: 64 }, { word: 'LAMP', sure: 22 }, { word: 'LANTERN', sure: 9 }], hit: -1 })); } },
  },
  street: {
    title: 'And a city that did not fare any better.', from: 4.6,
    button: 'Continue', rooms: true, before: ({ progress }) => progress('lobby'), frames: at(8), lead: 60, stage: 'street', place: [[-2.6, -3.8], [-1.2, -4, 1.2]],
    setup: async ({ page, until }) => { await page.evaluate(() => { void window.director.spawn('street'); }); await until('the lobby', () => window.game.get().place === 'lobby' && !window.game.get().fade); },
    act: (f, d, game, { down, face }) => {
      if (f === 6) { game.set({ subtitle: undefined }); d.use('E'); }
      if (f < 66) face([-0.2, -4, 1.4], 0.06);
      if (f === 78) down('KeyW');
      if (f > 130) face([7, 6, 4.2], 0.022);
    },
  },
  title: { title: 'tumblewright-escape.pages.dev', small: 'Play free in your browser', end: true, frames: at(4.6), style: '.title nav, .title footer, .title aside { visibility: hidden !important }' },
};
