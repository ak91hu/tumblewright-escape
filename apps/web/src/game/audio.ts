import { useSettings } from '../settings';

type Floor = 'carpet' | 'tile' | 'wet';
export type Ambience = 'flood' | 'office' | 'stairs' | 'lobby' | 'street';

/** All sounds are synthesised, so the game needs no audio downloads. */
class Sound {
  #ctx?: AudioContext;
  #master?: GainNode;
  #noise?: AudioBuffer;
  #ambience?: { stop(): void };

  /** Browsers allow audio only after a user action. */
  start() {
    if (this.#ctx) { void this.#ctx.resume(); return; }
    const ctx = (this.#ctx = new AudioContext());
    this.#master = ctx.createGain();
    this.#master.connect(ctx.destination);
    this.#noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.#noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const volume = () => this.#master!.gain.setTargetAtTime(useSettings.getState().volume, ctx.currentTime, 0.05);
    volume();
    useSettings.subscribe(volume);
  }
  pause(on: boolean) {
    if (on) { void this.#ctx?.suspend(); speechSynthesis?.cancel(); } else void this.#ctx?.resume();
  }

  #burst(type: BiquadFilterType, freq: number, q: number, peak: number, length: number, delay = 0) {
    const ctx = this.#ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.#noise!;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + Math.min(0.012, length / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(f).connect(g).connect(this.#master!);
    src.start(t, Math.random());
    src.stop(t + length);
  }
  #tone(freq: number, length: number, peak = 0.08, delay = 0, type: OscillatorType = 'sine', to = freq) {
    const ctx = this.#ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(this.#master!);
    o.start(t);
    o.stop(t + length);
  }

  /** `loud` scales the step, `wet` adds the squelch of soaked shoes. */
  step(floor: Floor, loud = 1, wet = false) {
    const v = 0.8 + Math.random() * 0.4;
    if (wet || floor === 'wet') this.#burst('bandpass', 1900 * v, 1.4, 0.09 * loud, 0.12, 0.02);
    if (floor === 'carpet') this.#burst('lowpass', 380 * v, 0.7, 0.16 * loud, 0.13);
    else { this.#burst('bandpass', (floor === 'tile' ? 1500 : 950) * v, 1.2, 0.2, 0.07); this.#burst('lowpass', 200 * v, 0.7, 0.18, 0.1); }
  }
  splash(level: number) { const v = 0.8 + Math.random() * 0.5; this.#burst('bandpass', 900 * v, 0.7, 0.4 * level, 0.35); this.#burst('highpass', 2600, 0.5, 0.14 * level, 0.5, 0.06); }
  /** Head under water: everything muffled for a moment, then a gasp. */
  dunk() { this.#burst('lowpass', 240, 1.2, 0.5, 0.9); this.splash(0.8); this.#breathe(0.95); }
  /** TODO(audio): synthetic breath until a human take is recorded (see QUESTIONS.md, number 13). */
  gasp() { for (const d of [0.6, 1.5, 2.6]) this.#breathe(d); }
  #breathe(delay: number) { this.#burst('bandpass', 1250, 1.6, 0.075, 0.42, delay); this.#burst('bandpass', 780, 1.8, 0.055, 0.5, delay + 0.5); }
  creak() { this.#tone(95 + Math.random() * 40, 0.5, 0.05, 0, 'sawtooth', 70 + Math.random() * 30); this.#burst('bandpass', 420, 5, 0.12, 0.4); }
  /** The door gives way and the stairwell empties into the office. */
  burst() {
    this.latch();
    this.#burst('lowpass', 130, 0.9, 1, 0.8);
    this.#burst('lowpass', 900, 0.4, 0.75, 5.5, 0.05);
    this.#burst('bandpass', 2200, 0.5, 0.28, 4.2, 0.15);
    for (let i = 0; i < 9; i++) this.splash2(0.4 + i * 0.42);
  }
  splash2(delay: number) { this.#burst('bandpass', 700 + Math.random() * 900, 0.8, 0.22, 0.6, delay); }
  thunder(delay: number, strength: number) {
    this.#burst('lowpass', 900, 0.4, 0.4 * strength, 0.5, delay);
    for (let i = 0; i < 6; i++) this.#burst('lowpass', 110 + Math.random() * 90, 0.8, (0.75 - i * 0.1) * strength, 1.6 + Math.random(), delay + 0.1 + i * 0.5 + Math.random() * 0.2);
  }
  key() { this.#tone(1250, 0.07, 0.06, 0, 'square'); }
  ok() { this.#tone(880, 0.13, 0.08); this.#tone(1320, 0.22, 0.08, 0.13); }
  bad() { this.#tone(220, 0.28, 0.09, 0, 'sawtooth'); }
  latch() { this.#burst('bandpass', 2400, 3, 0.35, 0.06); this.#burst('bandpass', 1300, 2, 0.3, 0.09, 0.09); }
  door() { this.latch(); this.#burst('lowpass', 500, 0.8, 0.1, 1.1, 0.15); }
  pickup() { this.#burst('highpass', 3200, 0.8, 0.16, 0.16); }
  keys() { for (let i = 0; i < 5; i++) this.#tone(3200 + Math.random() * 2400, 0.12, 0.035, i * 0.05 + Math.random() * 0.02, 'triangle'); }
  phone() { for (const d of [0, 0.35]) { this.#tone(440, 0.22, 0.05, d); this.#tone(480, 0.22, 0.05, d); } }
  coffee() { this.#burst('bandpass', 420, 2.5, 0.4, 2.6); this.#burst('highpass', 3400, 0.6, 0.09, 4.2, 2.4); }
  printer() { for (let i = 0; i < 7; i++) { this.#burst('bandpass', 900 + (i % 2) * 400, 4, 0.22, 0.3, i * 0.36); this.#tone(160 + (i % 3) * 40, 0.3, 0.05, i * 0.36, 'sawtooth'); } this.#burst('highpass', 2600, 0.8, 0.2, 0.35, 2.7); }
  beep(kind: 'hello' | 'move' | 'turn' | 'crash' | 'goal') {
    if (kind === 'hello') { this.#tone(660, 0.12, 0.06); this.#tone(990, 0.16, 0.06, 0.14); }
    if (kind === 'move') this.#tone(120, 0.45, 0.035, 0, 'sawtooth', 165);
    if (kind === 'turn') this.#tone(210, 0.28, 0.03, 0, 'sawtooth', 150);
    if (kind === 'crash') { this.#burst('lowpass', 260, 0.8, 0.5, 0.22); this.#tone(300, 0.4, 0.07, 0.1, 'square', 140); }
    if (kind === 'goal') [660, 830, 990, 1320].forEach((f, i) => this.#tone(f, 0.2, 0.06, i * 0.11));
  }

  /** Water in the stairwell, air conditioning in the office, the storm outside. */
  ambience(kind: Ambience) {
    const ctx = this.#ctx;
    if (!ctx) return;
    this.#ambience?.stop();
    const out = ctx.createGain(), nodes: AudioScheduledSourceNode[] = [], timers: ReturnType<typeof setTimeout>[] = [];
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(1, ctx.currentTime + 2);
    out.connect(this.#master!);
    const bed = (type: BiquadFilterType, freq: number, gain: number) => {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = this.#noise!; src.loop = true;
      f.type = type; f.frequency.value = freq; g.gain.value = gain;
      src.connect(f).connect(g).connect(out);
      src.start();
      nodes.push(src);
    };
    const hum = (freq: number, gain: number) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = freq; g.gain.value = gain; o.connect(g).connect(out); o.start(); nodes.push(o); };
    const every = (min: number, max: number, play: () => void) => {
      const next = () => { timers.push(setTimeout(() => { if (ctx.state === 'running') play(); next(); }, (min + Math.random() * (max - min)) * 1000)); };
      next();
    };
    const drip = () => { const f = 1500 + Math.random() * 1400; this.#tone(f, 0.07, 0.035, 0, 'sine', f * 1.5); };
    if (kind === 'flood') { bed('lowpass', 190, 0.16); bed('bandpass', 620, 0.02); hum(50, 0.012); every(0.7, 2.4, drip); every(1.4, 3.4, () => this.splash(0.16)); every(9, 18, () => this.creak()); }
    if (kind === 'office') { bed('lowpass', 260, 0.06); bed('bandpass', 900, 0.005); hum(100, 0.005); hum(150, 0.0025); every(4, 11, drip); }
    if (kind === 'stairs') { bed('lowpass', 150, 0.08); hum(50, 0.012); every(0.9, 3, drip); }
    if (kind === 'lobby') { bed('lowpass', 300, 0.1); hum(50, 0.008); every(0.6, 2, drip); }
    if (kind === 'street') {
      // Rain on metal and water, the burning car, the relay of the beacon and a car alarm far away.
      bed('lowpass', 700, 0.12); bed('highpass', 3800, 0.022); bed('lowpass', 120, 0.08);
      every(0.05, 0.3, () => this.#burst('bandpass', 1400 + Math.random() * 2600, 7, 0.035, 0.05));
      every(0.08, 0.5, () => this.#burst('bandpass', 500 + Math.random() * 900, 3, 0.07, 0.04));
      const relay = setInterval(() => { if (ctx.state === 'running') this.#burst('bandpass', 3000, 8, 0.05, 0.025); }, 1300);
      nodes.push({ stop: () => clearInterval(relay) } as unknown as AudioScheduledSourceNode);
      every(17, 34, () => { for (let i = 0; i < 12; i++) this.#tone(i % 2 ? 620 : 840, 0.24, 0.006, i * 0.3, 'square'); });
    }
    this.#ambience = { stop: () => { out.gain.setTargetAtTime(0, ctx.currentTime, 0.4); for (const n of nodes) n.stop(ctx.currentTime + 2); timers.forEach(clearTimeout); timers.length = 0; } };
  }

  /** Reads a line aloud with the voice of the browser; every line also has a subtitle. */
  speak(text: string, who: 'kate' | 'robot') {
    const { volume, voices } = useSettings.getState();
    if (!('speechSynthesis' in window) || !voices || !volume || !this.#ctx) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[“”]/g, ''));
    u.lang = 'en-US';
    u.volume = volume;
    u.pitch = who === 'robot' ? 0.6 : 1.1;
    u.rate = who === 'robot' ? 0.95 : 1;
    u.voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith('en') && (who === 'kate' ? /zira|aria|jenny|samantha|female/i : /david|guy|mark|daniel|male/i).test(v.name)) ?? null;
    speechSynthesis.speak(u);
  }
}
export const sound = new Sound();
