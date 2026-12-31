import type * as THREE from 'three/webgpu';
import { toWorld, type Impact, type Stuff, type V3 } from '@tumblewright/scene';
import { bakedUrl, hasBaked } from '../engine/baked';
import { LANG } from '../i18n';
import { cues, decode, near, type Cue } from '../near';
import { useSettings } from '../settings';
import { handheld } from '../ui/device';
import { NEARBY, PLACES, REACH, type Ambience, type Happening } from './ambience';

export type Floor = 'carpet' | 'wood' | 'tile' | 'stone' | 'wet';
type File = 'water' | 'rooms';
interface Options { gain?: number; /** Place in Blender axes; without one the sound is heard everywhere. */ at?: V3; rate?: number; delay?: number; /** Share that goes to the echo of the room. */ echo?: number; /** Nothing above this frequency gets through. */ below?: number }
export interface Loop { level(gain: number, seconds?: number): void; stop(seconds?: number): void }

/** Names of the voices that browsers bring along, for Kate and for the others. */
const VOICES = { en: [/zira|aria|jenny|samantha|female/i, /david|guy|mark|daniel|male/i], hu: [/noémi|noemi|mariska/i, /szabolcs|tamás|tamas/i] };
const LEAVES = { glass: 'doorGlass', wood: 'doorWood', heavy: 'doorHeavy' } as const;
/** What a thing sounds like when it is struck. */
const HITS: Record<Stuff, string> = { soft: 'hitSoft', stone: 'hitWood', wood: 'hitWood', metal: 'hitMetal', glass: 'hitGlass', paper: 'hitPaper', plastic: 'hitPlastic', ceramic: 'hitCeramic' };
const random = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Plays the sounds that the workflow "audio" computes (tools/audio). They lie one after the other in two files: the
 * prologue brings its own, the rest follows in the background. Sounds with a place are heard from there.
 */
class Sound {
  #ctx?: AudioContext;
  #out?: GainNode;
  /** Everything outside the head of the player; under water its treble is lost. */
  #world?: BiquadFilterNode;
  /** The air of the place, which steps back while somebody speaks. */
  #air?: GainNode;
  #echo?: ConvolverNode;
  #echoLevel?: GainNode;
  #cues?: Record<string, Cue>;
  #buffers = new Map<File, AudioBuffer>();
  #last = new Map<string, number>();
  #ambience?: { kind: Ambience; stop(): void };
  #under?: Loop;
  #phone?: ReturnType<typeof setInterval>;
  #whistling = 0;
  #dragged: Record<'castors' | 'scrape', Loop | undefined> = { castors: undefined, scrape: undefined };
  #paused = false;
  #talk?: ReturnType<typeof setTimeout>;

  /** What the three people say was recorded in English: start and length of every line in one file. */
  #lines?: { table: Record<string, [number, number]>; sound: AudioBuffer };
  #saying?: AudioBufferSourceNode;
  whereIs?: (who: string) => V3;
  async loadPeople() {
    if (LANG !== 'en' || !hasBaked('people.voices.webm')) return;
    const [table, sound] = await Promise.all([fetch(bakedUrl('people.voices.json')).then((r) => r.json() as Promise<Record<string, [number, number]>>), decode('people.voices', handheld ? 24000 : 48000)]);
    this.#lines = { table, sound };
  }
  /** One of the three says a line of the texts, heard from where they stand. Returns its length in seconds, or 0 when the browser reads it. */
  tell(who: 'noemi' | 'mireille' | 'subrata', step: string, text: string): number {
    const { volume, voices } = useSettings.getState(), line = this.#lines?.table[`${who}.${step}`], ctx = this.#ctx;
    if (!line || !ctx) { this.speak(text, who); return 0; }
    if (!voices || !volume) return 0;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    this.#saying?.stop();
    const src = (this.#saying = ctx.createBufferSource()), level = ctx.createGain(), p = ctx.createPanner(), send = ctx.createGain(), [x, y, z] = toWorld(this.whereIs!(who));
    src.buffer = this.#lines!.sound;
    level.gain.value = 1.5;
    send.gain.value = 0.25;
    // Gentler than for other sounds: what they say should be understood across the room.
    Object.assign(p, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 2.5, rolloffFactor: 0.7 });
    p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z;
    src.connect(level).connect(p).connect(this.#world!);
    p.connect(send).connect(this.#echo!);
    src.start(0, ...line);
    this.#listen(true, line[1] * 1000 + 300);
    return line[1];
  }
  /** The rest of the world steps back while somebody speaks. */
  #listen(on: boolean, ms: number) { clearTimeout(this.#talk); this.#talk = on ? setTimeout(() => this.#listen(false, 0), ms) : undefined; near.spoken(on); this.#levels(); }

  /** Decodes a file before the first click, when the browser does not allow a running audio context yet. */
  async load(file: File) {
    if (this.#buffers.has(file)) return;
    this.#cues ??= await cues();
    this.#buffers.set(file, await decode(file, handheld ? 32000 : 48000));
    // The place may be waiting for its background sounds.
    const now = this.#ambience;
    if (now) { now.stop(); this.#ambience = undefined; this.ambience(now.kind); }
  }

  /** Browsers allow audio only after a user action. */
  start() {
    near.wake();
    if (this.#ctx) { this.#wake(); return; }
    const ctx = (this.#ctx = new AudioContext({ latencyHint: 'interactive' })), limiter = ctx.createDynamicsCompressor();
    this.#out = ctx.createGain();
    Object.assign(limiter.threshold, { value: -8 });
    Object.assign(limiter.ratio, { value: 6 });
    Object.assign(limiter.attack, { value: 0.003 });
    Object.assign(limiter.release, { value: 0.18 });
    this.#out.connect(limiter).connect(ctx.destination);
    this.#world = ctx.createBiquadFilter();
    this.#world.type = 'lowpass';
    this.#world.frequency.value = 20000;
    this.#world.connect(this.#out);
    this.#air = ctx.createGain();
    this.#air.connect(this.#world);
    this.#echo = ctx.createConvolver();
    this.#echoLevel = ctx.createGain();
    this.#echo.connect(this.#echoLevel).connect(this.#world);
    this.#levels();
    useSettings.subscribe(() => this.#levels());
    document.addEventListener('visibilitychange', () => this.#wake());
  }
  #levels() {
    const { volume, ambience } = useSettings.getState(), t = this.#ctx!.currentTime;
    this.#out!.gain.setTargetAtTime(volume * 1.4, t, 0.05);
    this.#air!.gain.setTargetAtTime(ambience * (this.#talk ? 0.55 : 1), t, 0.25);
  }
  #wake() { if (this.#paused || document.hidden) void this.#ctx?.suspend(); else void this.#ctx?.resume(); }
  pause(on: boolean) {
    this.#paused = on;
    near.quiet(on);
    this.#wake();
    if (on) speechSynthesis?.cancel();
  }
  get #running() { return this.#ctx?.state === 'running'; }

  /** The ears follow the camera. */
  listen(camera: THREE.Camera) {
    const l = this.#ctx?.listener, e = camera.matrixWorld.elements;
    if (!l) return;
    if (l.positionX) {
      l.positionX.value = e[12]; l.positionY.value = e[13]; l.positionZ.value = e[14];
      l.forwardX.value = -e[8]; l.forwardY.value = -e[9]; l.forwardZ.value = -e[10];
      l.upX.value = e[4]; l.upY.value = e[5]; l.upZ.value = e[6];
    } else { l.setPosition(e[12], e[13], e[14]); l.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); }
  }

  #source(name: string, { gain: share = 1, at, rate = 1, delay = 0, echo = 1, below }: Options, fade: number, to: AudioNode) {
    const ctx = this.#ctx, cue = this.#cues?.[name], buffer = cue && this.#buffers.get(cue.file as File), gain = share * (at ? NEARBY : 1);
    if (!ctx || !cue || !buffer) return undefined;
    // Never the same take twice in a row.
    let take = Math.floor(Math.random() * cue.takes.length);
    if (cue.takes.length > 1 && take === this.#last.get(name)) take = (take + 1) % cue.takes.length;
    this.#last.set(name, take);
    const [start, length] = cue.takes[take], src = ctx.createBufferSource(), level = ctx.createGain(), t = ctx.currentTime + delay;
    src.buffer = buffer;
    src.playbackRate.value = rate;
    level.gain.setValueAtTime(fade ? 0 : gain, t);
    if (fade) level.gain.linearRampToValueAtTime(gain, t + fade);
    let last: AudioNode = src.connect(level);
    if (below) { const dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = below; last = last.connect(dull); }
    if (at) {
      const p = ctx.createPanner(), [x, y, z] = toWorld(at);
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = REACH.near;
      p.rolloffFactor = REACH.fall;
      p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z;
      last = last.connect(p);
    }
    last.connect(to);
    if (echo && !cue.loop) { const send = ctx.createGain(); send.gain.value = echo; last.connect(send).connect(this.#echo!); }
    if (cue.loop) { src.loop = true; src.loopStart = start; src.loopEnd = start + length; src.start(t, start + Math.random() * length); }
    else src.start(t, start, length);
    return { src, level, length: length / rate };
  }
  /** `effects` of the settings holds for everything that somebody or something does. */
  play(name: string, { gain = 1, ...options }: Options = {}): number { return (this.#ctx && this.#source(name, { ...options, gain: gain * useSettings.getState().effects }, 0, this.#world!)?.length) ?? 0; }
  loop(name: string, { gain = 1, ...options }: Options = {}, fade = 2): Loop { return this.#loop(name, { ...options, gain: gain * useSettings.getState().effects }, fade, this.#world!); }
  #loop(name: string, options: Options, fade: number, to: AudioNode): Loop {
    const s = this.#source(name, options, fade, to), ctx = this.#ctx;
    return {
      level: (gain, seconds = 0.3) => s?.level.gain.setTargetAtTime(gain, ctx!.currentTime, seconds / 3),
      stop: (seconds = 1.5) => { if (!s) return; const t = ctx!.currentTime; s.level.gain.cancelScheduledValues(t); s.level.gain.setTargetAtTime(0, t, seconds / 4); s.src.stop(t + seconds * 1.5); },
    };
  }

  // ---------------------------------------------------------------- things that are pushed, dropped and broken
  /** Heavy things answer lower, soft floors swallow the treble, and what falls hard is loud. */
  impact({ at, speed, kind, stuff, against, mass, broke, splinter }: Impact) {
    const hard = Math.min(1, (speed / 4) ** 1.2), rate = random(0.94, 1.07);
    if (splinter) { this.play(stuff === 'ceramic' ? 'shardCeramic' : 'shardGlass', { at, gain: 0.3 + 0.5 * hard, rate: random(0.8, 1.3), echo: 0.6 }); return; }
    if (broke) this.play(kind === 'monitor' ? 'breakScreen' : stuff === 'ceramic' ? 'breakCeramic' : 'breakGlass', { at, gain: 1.1, rate: rate * (mass > 5 ? 0.82 : 1) });
    const weight = Math.min(1.35, 0.4 + 0.32 * Math.log2(1 + mass)), muffled = against === 'soft' ? { below: 900 + 2600 * hard } : {};
    this.play(HITS[stuff], { at, gain: hard * weight, rate: rate * Math.min(1.5, Math.max(0.6, 1.12 * (mass + 0.15) ** -0.13)), ...muffled });
    if (mass > 0.8) this.play(against === 'soft' ? 'thudSoft' : 'thudHard', { at, gain: hard * weight, rate: rate * Math.max(0.75, 1.15 - mass * 0.02) });
    if (mass > 4 && speed > 1.6) this.play('clatter', { at, gain: 0.35 + 0.65 * hard, rate });
  }
  grab(stuff: Stuff, at: V3) { this.play('grab', { at, gain: 0.9, rate: random(0.9, 1.1), echo: 0.2 }); this.play(HITS[stuff], { at, gain: 0.14, rate: random(1, 1.2), delay: 0.05, echo: 0.2 }); }
  hurl(at: V3) { this.play('whoosh', { at, rate: random(0.9, 1.15), echo: 0.1 }); this.play('cloth', { gain: 0.9, echo: 0 }); }
  shove(stuff: Stuff, at: V3) { this.play('grab', { at, gain: 1.1, rate: random(0.8, 0.95), echo: 0.2 }); this.play(HITS[stuff], { at, gain: 0.5, rate: random(0.8, 0.95), echo: 0.3 }); }
  /** What rolls or is dragged over the floor; `share` is between 0 and 1. */
  drag(kind: 'castors' | 'scrape', share: number) {
    const now = this.#dragged[kind];
    if (share < 0.03) { now?.stop(0.2); this.#dragged[kind] = undefined; return; }
    (this.#dragged[kind] ??= this.loop(kind, { gain: 0.001 }, 0.05)).level(share * useSettings.getState().effects, 0.12);
  }

  // ---------------------------------------------------------------- the player
  /** `loud` scales the step, `wet` adds the squelch of soaked shoes. */
  step(floor: Floor, loud = 1, wet = false) {
    this.play(floor, { gain: loud * random(0.8, 1.1), rate: random(0.94, 1.07), echo: floor === 'carpet' ? 0.25 : 1 });
    this.play('cloth', { gain: loud * random(0.5, 1), rate: random(0.85, 1.2), delay: 0.12, echo: 0 });
    if (wet) this.play('squelch', { gain: random(0.5, 0.9), rate: random(0.9, 1.15), delay: 0.03, echo: 0.3 });
  }
  splash(level: number) { this.play(level > 0.45 ? 'plunge' : 'splash', { gain: Math.min(1, 0.45 + level), rate: random(0.9, 1.15), echo: 0.3 }); }
  stroke(hard: boolean) { this.play('stroke', { gain: hard ? 1 : 0.6, rate: hard ? random(1, 1.2) : random(0.85, 1), echo: 0.3 }); }
  gasp() { this.play('gasp', { echo: 0.2 }); }
  pant(tired: number) { this.play('pant', { gain: 0.5 + tired, rate: 0.95 + tired * 0.2, echo: 0.2 }); }
  heart(gain: number) { this.play('heart', { gain, echo: 0 }); }
  /** Head under water: the world turns dull, and only the bubbles are near. */
  submerge(on: boolean) {
    const ctx = this.#ctx;
    if (!ctx || Boolean(this.#under) === on) return;
    this.#world!.frequency.setTargetAtTime(on ? 320 : 20000, ctx.currentTime, on ? 0.04 : 0.06);
    if (on) { this.play('dive', { echo: 0 }); this.#under = this.loop('under', {}, 0.15); }
    else { this.#under!.stop(0.25); this.#under = undefined; this.play('surface', { echo: 0.2 }); this.play('gasp', { delay: 0.12, gain: 0.9, echo: 0.1 }); }
  }
  /** The hero whistles a tune when there is nothing else to do. Returns false when it is not the moment. */
  whistle(): boolean {
    if (!this.#running || !useSettings.getState().whistle || performance.now() < this.#whistling) return false;
    this.#whistling = performance.now() + this.play('whistle', { echo: 0.5 }) * 1000;
    return true;
  }

  // ---------------------------------------------------------------- doors, devices, small things
  groan() { this.play('groan', { rate: random(0.85, 1.15), echo: 0.4 }); }
  knock(at: V3, gain = 1) { this.play('knock', { at, gain, rate: random(0.8, 1.25), echo: 0.4 }); }
  /** The door gives way and the stairwell empties into the office. */
  burst() { this.play('burst', { echo: 0.3 }); }
  thunder(delay: number, strength: number) { this.play('thunder', { delay, gain: strength, rate: random(0.85, 1.1), echo: 0.2 }); }
  key() { this.play('keypad', { echo: 0.3 }); }
  ok() { this.play('ok', { echo: 0.2 }); }
  item() { this.play('item', { echo: 0.2 }); }
  bad() { this.play('bad', { echo: 0.2 }); }
  latch(at?: V3) { this.play('latch', { at }); }
  locked(at: V3) { this.play('doorLocked', { at }); }
  unlock(at: V3) { this.play('unlock', { at }); }
  grille(at: V3) { this.play('grille', { at }); }
  door(kind: keyof typeof LEAVES, at?: V3) { this.play(LEAVES[kind], { at }); }
  /** Feet that walk through loose paper. */
  rustle() { this.play('rustle', { gain: random(0.6, 1), rate: random(0.9, 1.15), echo: 0.2 }); }
  paper() { this.play('paper', { rate: random(0.9, 1.1), echo: 0.2 }); }
  keys() { this.play('keys', { echo: 0.3 }); }
  chair() { this.play('chair', { rate: random(0.9, 1.1), echo: 0.3 }); }
  handset() { this.play('handset', { echo: 0.2 }); }
  coffee(at: V3) { this.play('coffee', { at }); }
  printer(at: V3) { this.play('printer', { at, gain: 1.8 }); }
  lift(at: V3) { this.play('lift', { at }); }
  /** The phone at the reception rings until somebody listens to the message. */
  ring(on: boolean, at: V3 = [0, 0, 0]) {
    clearInterval(this.#phone);
    this.#phone = undefined;
    if (!on) return;
    const once = () => { if (this.#running) this.play('phone', { at, gain: 1.4 }); };
    once();
    this.#phone = setInterval(once, 4200);
  }
  get ringing() { return this.#phone !== undefined; }
  robot(kind: 'hello' | 'move' | 'turn' | 'crash' | 'goal', at?: V3) { this.play(`robot${kind[0].toUpperCase()}${kind.slice(1)}`, { at, gain: at ? 1.2 : 0.8, rate: kind === 'move' || kind === 'turn' ? random(0.96, 1.04) : 1 }); }

  // ---------------------------------------------------------------- places
  #space(kind: Ambience) {
    const ctx = this.#ctx!, [seconds, share] = PLACES[kind].echo, n = Math.ceil(ctx.sampleRate * seconds), tail = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = tail.getChannelData(c);
      let soft = 0;
      // The treble dies first: a low-pass that closes along the tail.
      for (let i = 0; i < n; i++) { const t = i / n; soft += (Math.random() * 2 - 1 - soft) * (0.75 - 0.6 * t); d[i] = soft * Math.exp(-6.9 * t) * (i < ctx.sampleRate * 0.008 ? 0 : 1); }
    }
    this.#echo!.buffer = tail;
    this.#echoLevel!.gain.setTargetAtTime(share, ctx.currentTime, 0.2);
  }
  ambience(kind: Ambience) {
    if (!this.#ctx) return;
    this.#ambience?.stop();
    this.#space(kind);
    const { beds, now } = PLACES[kind], loops = beds.map(({ name, ...bed }) => this.#loop(name, bed, 2, this.#air!)), timers = new Set<ReturnType<typeof setTimeout>>();
    const wait = (h: Happening) => {
      const id = setTimeout(() => {
        timers.delete(id);
        const { ambience } = useSettings.getState();
        if (this.#running && ambience) this.#source(h.name, { gain: (h.gain ?? 1) * ambience * random(0.8, 1.1), rate: h.rate && random(...h.rate), at: h.at && (h.at[0].map((a, i) => random(a, h.at![1][i])) as V3), echo: h.dry ? 0 : 1 }, 0, this.#world!);
        wait(h);
      }, random(...h.every) * 1000);
      timers.add(id);
    };
    now.forEach(wait);
    this.#ambience = { kind, stop: () => { for (const l of loops) l.stop(); timers.forEach(clearTimeout); timers.clear(); } };
  }

  /** Reads a line aloud with the voice of the browser; every line also has a subtitle. */
  speak(text: string, who: 'kate' | 'robot' | 'director' | 'noemi' | 'mireille' | 'subrata') {
    const { volume, voices } = useSettings.getState();
    if (!('speechSynthesis' in window) || !voices || !volume || !this.#ctx) return;
    const voicesOf = speechSynthesis.getVoices().filter((v) => v.lang.startsWith(LANG)), named = voicesOf.find((v) => VOICES[LANG][['kate', 'noemi', 'mireille'].includes(who) ? 0 : 1].test(v.name));
    speechSynthesis.cancel();
    this.#saying?.stop();
    this.#saying = undefined;
    // Another language is read by a voice that speaks it, or not at all.
    if (LANG !== 'en' && !voicesOf.length) return;
    const u = new SpeechSynthesisUtterance(text.replace(/[“”]/g, ''));
    u.lang = LANG === 'hu' ? 'hu-HU' : 'en-US';
    u.volume = volume;
    u.pitch = { robot: 0.6, director: 0.85, kate: 1.1, noemi: 1.25, mireille: 0.9, subrata: 0.75 }[who];
    u.rate = who === 'robot' ? 0.95 : 1;
    u.voice = named ?? (LANG === 'en' ? null : voicesOf[0]);
    // Some browsers forget to say when they have finished.
    this.#listen(true, 3000 + text.length * 90);
    u.onend = () => this.#listen(false, 0);
    speechSynthesis.speak(u);
  }
}
export const sound = new Sound();
