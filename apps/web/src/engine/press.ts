import * as THREE from 'three/webgpu';
import { PRINTER, SHEET, STUDIO, toWorld, type V3 } from '@tumblewright/scene';
import type { Picture } from './labels';
import { lit, PLACES, rooms } from './materials';
import { part } from './parts';
import { light, type Signal } from './sorter';
import { useSettings } from '../settings';

/** Seconds that a print takes, and the passes of the head in that time. */
const TIME = 4.6, PASSES = 9, CALM = 3;

/** The moving parts of the printer: its head, the sheet and the signal lamps. The picture on the sheet is the label "studioSheet". */
export class Press {
  group = new THREE.Group();
  running = false;
  speed = 1;
  /** The head turns round at the end of a pass. */
  onPass?: (n: number) => void;
  sheet: Picture;
  #head: THREE.Group;
  #lamps: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardNodeMaterial>[];
  #time = 0;
  #pass = 0;
  #done?: () => void;

  constructor(signal: V3, sheet: Picture) {
    this.sheet = sheet;
    this.group.position.y = STUDIO.z;
    this.#head = part((b) => {
      b.box('anthracite', [0, 0, 0], [0.12, 0.15, 0.075], { round: 0.008 });
      b.box('coral', [0, 0, 0.041], [0.105, 0.135, 0.012], { bevel: 0.003 });
      (['inkCyan', 'inkMagenta', 'inkYellow', 'plastic'] as const).forEach((m, k) => b.box(m, [0.042 - k * 0.028, 0, 0.05], [0.02, 0.1, 0.014], { bevel: 0.002 }));
      b.box('led', [0.0605, -0.05, 0.02], [0.002, 0.016, 0.006], { bevel: 0 });
      b.cyl('chrome', [0, 0.03, -0.07], 0.018, 0.13, { segs: 18, rot: [Math.PI / 2, 0, 0] });
    }, PLACES.studio);
    this.group.add(this.#head);
    this.#lamps = [0, 1, 2].map((i) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 28), lit(new THREE.MeshStandardNodeMaterial({ roughness: 0.25 }), rooms.studio));
      m.position.set(signal[0], signal[1] - STUDIO.z + (2 - i) * 0.055, signal[2]);
      this.group.add(m);
      return m;
    });
    this.signal('off');
    this.clear();
    this.#travel(0);
  }

  signal(s: Signal) { light(this.#lamps, s); }
  /** Prints what has been drawn on `sheet`. Also resolves when somebody stops it. */
  print(): Promise<void> {
    this.stop();
    this.clear();
    this.#time = this.#pass = 0;
    this.running = true;
    this.signal('run');
    return new Promise((done) => { this.#done = done; });
  }
  /** Ends the print at once; the sheet stays as far as it has come. */
  stop() { if (this.running) this.#finish(); }
  /** Takes the sheet away. */
  clear() { this.stop(); this.#slide(0); }
  /** Shows the finished sheet without printing it, e.g. after loading a game. */
  finished() { this.stop(); this.#slide(1); }
  #finish() { const done = this.#done; this.#done = undefined; this.running = false; done?.(); }

  /** Returns whether anything moves. The world calls it in every frame. */
  update(dt: number): boolean {
    if (!this.running) return false;
    this.#time = Math.min(TIME, this.#time + dt * this.speed);
    const t = this.#time / TIME, passes = useSettings.getState().reduceMotion ? CALM : PASSES, at = t * passes, n = Math.floor(at);
    if (n > this.#pass && n < passes) this.onPass?.(n);
    this.#pass = n;
    // There and back, slower at the turns; the sheet moves on at every turn.
    this.#travel(t === 1 ? 0 : 0.5 - 0.5 * Math.cos(at * Math.PI));
    const step = at - n;
    this.#slide(t === 1 ? 1 : Math.min(1, (n + THREE.MathUtils.smoothstep(step, 0.1, 0.9)) / passes));
    if (t === 1) this.#finish();
    return true;
  }
  #travel(share: number) {
    const { head, y } = PRINTER;
    this.#head.position.set(...toWorld([head.x, y - head.half + share * 2 * head.half, head.z]));
  }
  /** The sheet comes out with its lower edge first. */
  #slide(share: number) {
    const { position: p, uv } = this.sheet.geometry.attributes, half = SHEET.h / 2;
    for (const i of [2, 3]) p.setY(i, half - share * SHEET.h);
    for (const i of [0, 1]) uv.setY(i, share);
    p.needsUpdate = uv.needsUpdate = true;
    this.sheet.visible = share > 0.001;
  }
}
