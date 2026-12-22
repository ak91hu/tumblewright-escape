import type * as THREE from 'three/webgpu';
import { BEACON, BELT, CONSOLE, DISPATCH, FIRE_DOOR, PRINTER, STUDIO, SUITE, TARGET, toWorld, type V3 } from '@tumblewright/scene';
import { bakedUrl } from '../engine/baked';
import { LANG } from '../i18n';
import { useSettings } from '../settings';

export type Floor = 'carpet' | 'wood' | 'tile' | 'stone' | 'wet';
export type Ambience = 'flood' | 'office' | 'sorting' | 'suite' | 'dispatch' | 'studio' | 'stairs' | 'lobby' | 'street';
type File = 'water' | 'rooms';
interface Cue { file: File; loop: boolean; takes: [number, number][] }
interface Options { gain?: number; /** Place in Blender axes; without one the sound is heard everywhere. */ at?: V3; rate?: number; delay?: number; /** Share that goes to the echo of the room. */ echo?: number }
export interface Loop { level(gain: number, seconds?: number): void; stop(seconds?: number): void }

/** Length of the echo and share of each place. */
const ROOMS: Record<Ambience, [number, number]> = { flood: [2.4, 0.5], office: [0.5, 0.2], sorting: [0.9, 0.3], suite: [0.42, 0.16], dispatch: [0.8, 0.26], studio: [0.95, 0.3], stairs: [2.6, 0.6], lobby: [1.5, 0.45], street: [0.35, 0.12] };
/** Names of the voices that browsers bring along, for Kate and for the others. */
const VOICES = { en: [/zira|aria|jenny|samantha|female/i, /david|guy|mark|daniel|male/i], hu: [/noémi|noemi|mariska/i, /szabolcs|tamás|tamas/i] };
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
  #echo?: ConvolverNode;
  #echoLevel?: GainNode;
  #cues?: Record<string, Cue>;
  #buffers = new Map<File, AudioBuffer>();
  #last = new Map<string, number>();
  #ambience?: { kind: Ambience; stop(): void };
  #under?: Loop;
  #phone?: ReturnType<typeof setInterval>;
  #whistling = 0;

  /** Decodes a file before the first click, when the browser does not allow a running audio context yet. */
  async load(file: File) {
    if (this.#buffers.has(file)) return;
    this.#cues ??= (await (await fetch(bakedUrl('sounds.json'))).json()) as Record<string, Cue>;
    const data = await (await fetch(bakedUrl(`${file}.webm`))).arrayBuffer();
    this.#buffers.set(file, await new OfflineAudioContext(1, 1, 48000).decodeAudioData(data));
    // The place may be waiting for its background sounds.
    const now = this.#ambience;
    if (now) { now.stop(); this.#ambience = undefined; this.ambience(now.kind); }
  }

  /** Browsers allow audio only after a user action. */
  start() {
    if (this.#ctx) { void this.#ctx.resume(); return; }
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
    this.#echo = ctx.createConvolver();
    this.#echoLevel = ctx.createGain();
    this.#echo.connect(this.#echoLevel).connect(this.#world);
    const volume = () => this.#out!.gain.setTargetAtTime(useSettings.getState().volume * 1.4, ctx.currentTime, 0.05);
    volume();
    useSettings.subscribe(volume);
  }
  pause(on: boolean) {
    if (on) { void this.#ctx?.suspend(); speechSynthesis?.cancel(); } else void this.#ctx?.resume();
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

  #source(name: string, { gain = 1, at, rate = 1, delay = 0, echo = 1 }: Options, fade = 0) {
    const ctx = this.#ctx, cue = this.#cues?.[name], buffer = cue && this.#buffers.get(cue.file);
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
    if (at) {
      const p = ctx.createPanner(), [x, y, z] = toWorld(at);
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 1.6;
      p.rolloffFactor = 1.1;
      p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z;
      last = last.connect(p);
    }
    last.connect(this.#world!);
    if (echo && !cue.loop) { const send = ctx.createGain(); send.gain.value = echo; last.connect(send).connect(this.#echo!); }
    if (cue.loop) { src.loop = true; src.loopStart = start; src.loopEnd = start + length; src.start(t, start + Math.random() * length); }
    else src.start(t, start, length);
    return { src, level, length: length / rate };
  }
  play(name: string, options: Options = {}): number { return this.#source(name, options)?.length ?? 0; }
  loop(name: string, options: Options = {}, fade = 2): Loop {
    const s = this.#source(name, options, fade), ctx = this.#ctx;
    return {
      level: (gain, seconds = 0.3) => s?.level.gain.setTargetAtTime(gain, ctx!.currentTime, seconds / 3),
      stop: (seconds = 1.5) => { if (!s) return; const t = ctx!.currentTime; s.level.gain.cancelScheduledValues(t); s.level.gain.setTargetAtTime(0, t, seconds / 4); s.src.stop(t + seconds * 1.5); },
    };
  }

  // ---------------------------------------------------------------- the player
  /** `loud` scales the step, `wet` adds the squelch of soaked shoes. */
  step(floor: Floor, loud = 1, wet = false) {
    this.play(floor, { gain: loud * random(0.8, 1.1), rate: random(0.94, 1.07), echo: floor === 'carpet' ? 0.25 : 1 });
    if (wet) this.play('squelch', { gain: random(0.5, 0.9), rate: random(0.9, 1.15), delay: 0.03, echo: 0.3 });
  }
  splash(level: number) { this.play(level > 0.45 ? 'plunge' : 'splash', { gain: Math.min(1, 0.45 + level), rate: random(0.9, 1.15), echo: 0.3 }); }
  stroke(hard: boolean) { this.play('stroke', { gain: hard ? 1 : 0.6, rate: hard ? random(1, 1.2) : random(0.85, 1), echo: 0.3 }); }
  gasp() { this.play('gasp', { echo: 0.2 }); }
  pant(tired: number) { this.play('pant', { gain: 0.5 + tired, rate: 0.95 + tired * 0.2, echo: 0.2 }); }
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
  type() { this.play('type', { rate: random(0.94, 1.08), echo: 0.2 }); }
  key() { this.play('keypad', { echo: 0.3 }); }
  ok() { this.play('ok', { echo: 0.2 }); }
  item() { this.play('item', { echo: 0.2 }); }
  bad() { this.play('bad', { echo: 0.2 }); }
  latch(at?: V3) { this.play('latch', { at, gain: at ? 2 : 1 }); }
  locked(at: V3) { this.play('doorLocked', { at, gain: 2 }); }
  unlock(at: V3) { this.play('unlock', { at, gain: 2 }); }
  door(kind: 'glass' | 'heavy', at?: V3) { this.play(kind === 'glass' ? 'doorGlass' : 'doorHeavy', { at, gain: at ? 2 : 1 }); }
  /** Feet that walk through loose paper. */
  rustle() { this.play('rustle', { gain: random(0.6, 1), rate: random(0.9, 1.15), echo: 0.2 }); }
  paper() { this.play('paper', { rate: random(0.9, 1.1), echo: 0.2 }); }
  keys() { this.play('keys', { echo: 0.3 }); }
  chair() { this.play('chair', { rate: random(0.9, 1.1), echo: 0.3 }); }
  handset() { this.play('handset', { echo: 0.2 }); }
  coffee(at: V3) { this.play('coffee', { at, gain: 2 }); }
  printer(at: V3) { this.play('printer', { at, gain: 3 }); }
  lift(at: V3) { this.play('lift', { at, gain: 2 }); }
  /** The phone at the reception rings until somebody listens to the message. */
  ring(on: boolean, at: V3 = [0, 0, 0]) {
    clearInterval(this.#phone);
    this.#phone = undefined;
    if (!on) return;
    const once = () => { if (this.#running) this.play('phone', { at, gain: 2.6 }); };
    once();
    this.#phone = setInterval(once, 4200);
  }
  get ringing() { return this.#phone !== undefined; }
  robot(kind: 'hello' | 'move' | 'turn' | 'crash' | 'goal', at?: V3) { this.play(`robot${kind[0].toUpperCase()}${kind.slice(1)}`, { at, gain: at ? 2.2 : 0.8, rate: kind === 'move' || kind === 'turn' ? random(0.96, 1.04) : 1 }); }

  // ---------------------------------------------------------------- places
  #space(kind: Ambience) {
    const ctx = this.#ctx!, [seconds, share] = ROOMS[kind], n = Math.ceil(ctx.sampleRate * seconds), tail = ctx.createBuffer(2, n, ctx.sampleRate);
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
    const ctx = this.#ctx;
    if (!ctx) return;
    this.#ambience?.stop();
    this.#space(kind);
    const loops: Loop[] = [], timers = new Set<ReturnType<typeof setTimeout>>();
    const bed = (name: string, options?: Options) => { loops.push(this.loop(name, options)); };
    const every = (min: number, max: number, play: () => void) => {
      const next = () => { const id = setTimeout(() => { timers.delete(id); if (this.#running) play(); next(); }, random(min, max) * 1000); timers.add(id); };
      next();
    };
    const drip = (at: V3, gain = 1) => this.play('drip', { at: [at[0] + random(-1.2, 1.2), at[1] + random(-1.2, 1.2), at[2]], gain, rate: random(0.8, 1.3) });
    if (kind === 'flood') {
      const well: V3 = [FIRE_DOOR.x, FIRE_DOOR.y - 3, 1.2];
      bed('flood');
      every(0.8, 2.6, () => drip(well, 1.6));
      every(8, 17, () => this.groan());
    }
    if (kind === 'office') {
      bed('air');
      // Kate's computer has been running all day, and so has its fan.
      bed('fan', { at: [TARGET.x + 0.35, TARGET.monitorY + 0.1, 0.9], gain: 2.4 });
      bed('tube', { at: [-3.8, -15.5, 2.7], gain: 1.6 });
      bed('tube', { at: [2, 3, 2.7], gain: 1.4 });
      every(2.5, 8, () => drip([FIRE_DOOR.x, FIRE_DOOR.y + 1, 0.2], 1.4));
      every(24, 55, () => this.play('settle', { at: [random(-8, 8), random(-18, 8), 3], gain: 2 }));
    }
    if (kind === 'sorting') {
      bed('air', { gain: 1.1 });
      bed('fan', { at: [CONSOLE.x, CONSOLE.y, 0.6], gain: 1.8 });
      bed('tube', { at: [2.4, BELT.y, 2.7], gain: 1.8 });
      // The compressor of the arm lets off air, and somewhere a parcel shifts.
      every(9, 21, () => this.play('hiss', { at: [3.3, BELT.y - 0.4, 0.6], gain: 0.9, rate: random(0.9, 1.1) }));
      every(20, 45, () => this.play('parcel', { at: [random(0, 4), BELT.y + 1.6, 1], gain: 0.5, rate: random(0.8, 1) }));
    }
    if (kind === 'suite') {
      bed('air', { gain: 0.7 });
      // An old clock on the sideboard, the fan of the computer, and paper that will not lie still.
      bed('clock', { at: [1.9, SUITE.y0 + 6.7, 0.9], gain: 1.6 });
      bed('fan', { at: [3.5, SUITE.y0 + 4.1, 0.5], gain: 1.5 });
      every(6, 15, () => this.play('rustle', { at: [random(0, 6.5), random(SUITE.y0 + 0.8, SUITE.y0 + 6.3), 0.1], gain: 0.8, rate: random(0.8, 1) }));
      every(26, 60, () => this.play('settle', { at: [random(0, 7), random(SUITE.y0 + 0.8, SUITE.y0 + 6.8), 3], gain: 2 }));
    }
    if (kind === 'dispatch') {
      const z = DISPATCH.z;
      bed('air', { gain: 1.3 });
      bed('clock', { at: [4.3, -6.2, z + 2.4], gain: 1.2 });
      // The blower keeps the tubes under pressure, and now and then one of them sighs.
      bed('fan', { at: [6.6, -6.4, z + 0.5], gain: 2.2 });
      every(7, 18, () => this.play('hiss', { at: [random(2.5, 6), -6.3, z + 2.2], gain: 0.8, rate: random(0.7, 0.95) }));
    }
    if (kind === 'studio') {
      const z = STUDIO.z;
      bed('air');
      bed('tube', { at: [3.2, -9, z + 2.8], gain: 1.4 });
      bed('fan', { at: [PRINTER.x, PRINTER.y, z + 0.8], gain: 1.6 });
      every(8, 20, () => this.play('rustle', { at: [random(2, 6), random(-11, -7), z + 0.9], gain: 0.6, rate: random(0.8, 1.05) }));
    }
    if (kind === 'stairs') {
      bed('shaft');
      every(1, 3.2, () => drip([FIRE_DOOR.x, FIRE_DOOR.y - 3, random(-6, 1)], 1.8));
      every(14, 30, () => this.play('settle', { gain: 0.7, rate: 0.8 }));
    }
    if (kind === 'lobby') { bed('shaft'); bed('rain', { at: [2, -4, 1.5], gain: 0.9 }); every(1, 3, () => drip([-3, -2, 0.5], 1.4)); }
    if (kind === 'street') {
      bed('rain');
      every(1.3, 1.3, () => this.play('relay', { at: BEACON, gain: 2 }));
      every(15, 30, () => this.play('alarm', { echo: 0 }));
    }
    this.#ambience = { kind, stop: () => { for (const l of loops) l.stop(); timers.forEach(clearTimeout); timers.clear(); } };
  }

  /** Reads a line aloud with the voice of the browser; every line also has a subtitle. */
  speak(text: string, who: 'kate' | 'robot' | 'director') {
    const { volume, voices } = useSettings.getState();
    if (!('speechSynthesis' in window) || !voices || !volume || !this.#ctx) return;
    const voicesOf = speechSynthesis.getVoices().filter((v) => v.lang.startsWith(LANG)), named = voicesOf.find((v) => VOICES[LANG][who === 'kate' ? 0 : 1].test(v.name));
    speechSynthesis.cancel();
    // Another language is read by a voice that speaks it, or not at all.
    if (LANG !== 'en' && !voicesOf.length) return;
    const u = new SpeechSynthesisUtterance(text.replace(/[“”]/g, ''));
    u.lang = LANG === 'hu' ? 'hu-HU' : 'en-US';
    u.volume = volume;
    u.pitch = who === 'robot' ? 0.6 : who === 'director' ? 0.85 : 1.1;
    u.rate = who === 'robot' ? 0.95 : 1;
    u.voice = named ?? (LANG === 'en' ? null : voicesOf[0]);
    speechSynthesis.speak(u);
  }
}
export const sound = new Sound();
