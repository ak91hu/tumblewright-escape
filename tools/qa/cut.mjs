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
    body{margin:0;height:1080px;color:#f6f1e4;text-align:center} div{position:absolute;left:0;right:0;bottom:0;padding:190px 0 ${end ? 96 : 140}px;background:linear-gradient(#0000,#000a 62%,#000c);text-shadow:0 2px 6px #000c,0 0 34px #000c,0 0 90px #000a}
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
// Sound of every scene, exactly as long as its pictures and without a click at the cuts.
await Promise.all(names.map((name) => { const seconds = length[name] / FPS; return run('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${raw}${name}.wav`, '-af', `volume=${SCENES[name].loud ?? 1},apad,atrim=0:${seconds},afade=t=in:d=0.03,afade=t=out:st=${seconds - 0.12}:d=0.12`, `${work}${name}.wav`]); }));

const total = names.reduce((n, name) => n + length[name], 0) / FPS, baked = `${root}apps/web/public/baked/`, music = baked + readdirSync(baked).find((f) => f.startsWith(`${MUSIC.name}.`));
if (!existsSync(music)) throw new Error('Please run "pnpm assets" first.');
writeFileSync(`${work}sounds.txt`, names.map((n) => `file '${work}${n}.wav'`).join('\n'));
const begins = Object.fromEntries(names.map((n, i) => [n, names.slice(0, i).reduce((s, x) => s + length[x], 0) / FPS]));
const mixed = `${work}mix.wav`;
ffmpeg('-f', 'concat', '-safe', 0, '-i', `${work}sounds.txt`, '-ss', MUSIC.from, '-i', music, '-filter_complex', `[1:a]aresample=48000,volume=${MUSIC.loud},atrim=0:${total},asetpts=PTS-STARTPTS,afade=t=in:d=1.5[m];[0:a][m]amix=inputs=2:normalize=0,afade=t=out:st=${total - 1.6}:d=1.6,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]`, '-map', '[a]', mixed);
const master = `${out}tumblewright-trailer-4k.mp4`, colours = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
/** Every scene is drawn by itself. No -r before the pictures: ffmpeg 6.1 then holds the first one for as long as a title lies over them. */
for (const name of names) {
  const { title, from = 0.35, until = length[name] / FPS - 0.25 } = SCENES[name], seconds = length[name] / FPS, long = until - from;
  writeFileSync(`${work}${name}.txt`, parts[name].map((f) => `file '${raw}${f}'`).join('\n'));
  const ends = [name === names[0] && 'fade=t=in:d=0.4', name === names.at(-1) && `fade=t=out:st=${seconds - 0.9}:d=0.9`, 'format=yuv420p'].filter(Boolean).join(',');
  const chain = title ? `[0:v]setpts=N/${FPS}/TB[p];[1:v]format=rgba,fade=t=in:d=0.3:alpha=1,fade=t=out:st=${long - 0.3}:d=0.3:alpha=1,setpts=PTS+${from}/TB[t];[p][t]overlay=eof_action=pass,${ends}[v]` : `[0:v]setpts=N/${FPS}/TB,${ends}[v]`;
  ffmpeg('-f', 'concat', '-safe', 0, '-i', `${work}${name}.txt`, ...(title ? ['-loop', 1, '-framerate', FPS, '-t', long, '-i', `${work}${name}.png`] : []), '-filter_complex', chain, '-map', '[v]', '-r', FPS, '-frames:v', length[name], '-c:v', 'libx264', '-preset', 'slow', '-crf', 17, '-maxrate', '60M', '-bufsize', '120M', ...colours, `${work}${name}.mp4`);
}
writeFileSync(`${work}pictures.txt`, names.map((n) => `file '${work}${n}.mp4'`).join('\n'));
ffmpeg('-f', 'concat', '-safe', 0, '-i', `${work}pictures.txt`, '-i', mixed, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', master);
await Promise.all([
  run('ffmpeg', ['-y', '-loglevel', 'error', '-i', master, '-vf', 'scale=1920:-2:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-maxrate', '14M', '-bufsize', '28M', ...colours, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', `${out}tumblewright-trailer-1080p.mp4`]),
  run('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(total / 2), '-i', master, '-frames:v', '1', `${out}middle.png`]),
]);
// A silent taste of it for pages that play no video, such as the README.
const taste = Object.entries({ door: 4.4, office: 1, papers: 0.2, tubes: 1.2, press: 1, flaps: 0.9, street: 5, title: 1.2 }).filter(([n]) => names.includes(n)).map(([n, at]) => [begins[n] + at, begins[n] + at + 1.5]);
ffmpeg('-i', `${out}tumblewright-trailer-1080p.mp4`, '-an', '-vf', `select='${taste.map(([a, b]) => `gte(t,${a})*lt(t,${b})`).join('+')}',setpts=N/${FPS}/TB,fps=12,scale=960:-2:flags=lanczos`, '-c:v', 'libwebp_anim', '-quality', 62, '-compression_level', 5, '-loop', 0, `${out}tumblewright-trailer.webp`);
writeFileSync(`${out}cut.json`, JSON.stringify({ total, begins, width, height }, null, 2));
console.log(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height,r_frame_rate,color_space,nb_frames:format=duration,size', '-of', 'compact', master], { encoding: 'utf8' }));
const pictures = probe(master, 'nb_read_packets'), dark = (await run('ffmpeg', ['-hide_banner', '-nostats', '-i', `${out}tumblewright-trailer-1080p.mp4`, '-an', '-vf', 'blackdetect=d=0.5:pix_th=0.05', '-f', 'null', '-'])).stderr.match(/black_start.*/g) ?? [];
if (pictures !== Math.round(total * FPS)) throw new Error(`${pictures} pictures in the film, ${total * FPS} were filmed`);
if (dark.some((d) => Number(d.match(/black_start:([\d.]+)/)[1]) < total - 1.5)) throw new Error(`The film is black: ${dark.join('; ')}`);
