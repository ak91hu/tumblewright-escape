// Cuts the scenes that tools/qa/film.mjs has filmed into the trailer: titles, sounds and music of the game, one file for everybody.
// Usage: node tools/qa/cut.mjs [--size=3840x2160]; reads qa/film/raw, writes qa/film/out. Needs ffmpeg.
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { FPS, MUSIC, SCENES } from './scenes.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), raw = `${root}qa/film/raw/`, work = `${root}qa/film/work/`, out = `${root}qa/film/out/`;
const [width, height] = (process.argv.find((x) => x.startsWith('--size='))?.slice(7) ?? '3840x2160').split('x').map(Number), files = readdirSync(raw);
for (const d of [work, out]) mkdirSync(d, { recursive: true });
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args.map(String)], { stdio: ['ignore', 'inherit', 'inherit'] });
const probe = (file, entry) => Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries', `stream=${entry}`, '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim());
const names = Object.keys(SCENES).filter((n) => files.some((f) => f.startsWith(`${n}-`) && f.endsWith('.mp4')));

// The titles are set by the browser, in the typefaces of the game.
const font = (file) => `data:font/woff2;base64,${readFileSync(`${root}packages/hud/fonts/${file}`).toString('base64')}`;
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {}), page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: height / 1080 });
for (const name of names) {
  const { title, small, end } = SCENES[name];
  if (!title) continue;
  await page.setContent(`<style>@font-face{font-family:S;src:url(${font('instrument-serif.woff2')})}@font-face{font-family:B;font-weight:600;src:url(${font('barlow-condensed-600.woff2')})}
    body{margin:0;height:1080px;color:#f6f1e4;text-align:center} div{position:absolute;left:0;right:0;bottom:${end ? 96 : 150}px;padding:110px 0 0;text-shadow:0 2px 6px #000c,0 0 34px #000c,0 0 90px #000a}
    h1{font:400 ${end ? 72 : 66}px/1.1 S;margin:0} p{font:600 25px/1 B;letter-spacing:.16em;text-transform:uppercase;color:#e2b04a;margin:0 0 14px}</style><div>${small ? `<p>${small}</p>` : ''}<h1>${title}</h1></div>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${work}${name}.png`, omitBackground: true });
}
await browser.close();

const run = promisify(execFile), length = {};
const parts = Object.fromEntries(names.map((name) => [name, files.filter((f) => new RegExp(`^${name}-\\d{4}\\.mp4$`).test(f)).sort()]));
for (const name of names) {
  length[name] = parts[name].reduce((n, f) => n + probe(raw + f, 'nb_read_packets'), 0);
  if (length[name] !== SCENES[name].frames) throw new Error(`${name}: ${length[name]} of ${SCENES[name].frames} pictures`);
}
// Sound of every scene: all sound cards together, exactly as long as its pictures, without a click at the cuts.
await Promise.all(names.map(async (name) => {
  const seconds = length[name] / FPS, tracks = files.filter((f) => new RegExp(`^${name}-\\d+\\.webm$`).test(f)).map((f) => raw + f);
  const inputs = tracks.length ? tracks.flatMap((f) => ['-i', f]) : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo'];
  await run('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', `${(tracks.length ? tracks : ['']).map((_, i) => `[${i}:a]aresample=48000:async=1,aformat=channel_layouts=stereo[a${i}]`).join(';')};${(tracks.length ? tracks : ['']).map((_, i) => `[a${i}]`).join('')}amix=inputs=${tracks.length || 1}:normalize=0,volume=${SCENES[name].loud ?? 1},apad,atrim=0:${seconds},afade=t=in:d=0.03,afade=t=out:st=${seconds - 0.12}:d=0.12[a]`, '-map', '[a]', `${work}${name}.wav`]);
}));

const total = names.reduce((n, name) => n + length[name], 0) / FPS, music = `${root}assets-cache/${MUSIC.file}`;
if (!existsSync(music)) throw new Error('Please run "pnpm assets" first.');
writeFileSync(`${work}pictures.txt`, names.flatMap((n) => parts[n].map((f) => `file '${raw}${f}'`)).join('\n'));
writeFileSync(`${work}sounds.txt`, names.map((n) => `file '${work}${n}.wav'`).join('\n'));
const titled = names.filter((n) => SCENES[n].title), begins = Object.fromEntries(names.map((n, i) => [n, names.slice(0, i).reduce((s, x) => s + length[x], 0) / FPS]));
const layers = titled.map((n, i) => { const { from = 0.35, until = length[n] / FPS - 0.25 } = SCENES[n], a = begins[n] + from, b = begins[n] + until; return `[${i + 1}:v]format=rgba,fade=t=in:st=${a}:d=0.3:alpha=1,fade=t=out:st=${b - 0.3}:d=0.3:alpha=1[t${i}];[v${i}][t${i}]overlay=enable='between(t,${a},${b})'[v${i + 1}]`; });
const mixed = `${work}mix.wav`;
ffmpeg('-f', 'concat', '-safe', 0, '-i', `${work}sounds.txt`, '-ss', MUSIC.from, '-i', music, '-filter_complex', `[1:a]aresample=48000,volume=${MUSIC.loud},atrim=0:${total},asetpts=PTS-STARTPTS,afade=t=in:d=1.5[m];[0:a][m]amix=inputs=2:normalize=0,afade=t=out:st=${total - 1.6}:d=1.6,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]`, '-map', '[a]', mixed);
/** One pass over all pictures makes the best copy; the smaller ones come from it. */
const master = `${out}tumblewright-trailer-4k.mp4`, colours = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
ffmpeg('-f', 'concat', '-safe', 0, '-r', FPS, '-i', `${work}pictures.txt`, ...titled.flatMap((n) => ['-loop', 1, '-framerate', FPS, '-t', total, '-i', `${work}${n}.png`]), '-i', mixed, '-filter_complex', [`[0:v]setpts=N/${FPS}/TB[v0]`, ...layers, `[v${titled.length}]fade=t=in:d=0.4,fade=t=out:st=${total - 0.9}:d=0.9,format=yuv420p[v]`].join(';'), '-map', '[v]', '-map', `${titled.length + 1}:a`, '-r', FPS, '-t', total, '-c:v', 'libx264', '-preset', 'slow', '-crf', 17, '-maxrate', '60M', '-bufsize', '120M', ...colours, '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', master);
await Promise.all([
  run('ffmpeg', ['-y', '-loglevel', 'error', '-i', master, '-vf', 'scale=1920:-2:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-maxrate', '14M', '-bufsize', '28M', ...colours, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', `${out}tumblewright-trailer-1080p.mp4`]),
  run('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(total / 2), '-i', master, '-frames:v', '1', `${out}middle.png`]),
]);
writeFileSync(`${out}cut.json`, JSON.stringify({ total, begins, width, height }, null, 2));
console.log(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height,r_frame_rate,color_space,nb_frames:format=duration,size', '-of', 'compact', master], { encoding: 'utf8' }));
