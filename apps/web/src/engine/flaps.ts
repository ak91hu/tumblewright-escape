import * as THREE from 'three/webgpu';
import type { V3 } from '@tumblewright/scene';
import { COLUMNS, drawFlaps, ROWS } from './canteen-art';
import type { Picture } from './labels';
import { lit, rooms } from './materials';
import { light, type Signal } from './sorter';
import { useSettings } from '../settings';

/** Seconds until the first letter stands still, and what every further column and row takes. */
const FIRST = 0.4, COLUMN = 0.035, ROW = 0.3, LETTERS = 'ABCDEFGHIJKLMNOPRSTUVZ0123456789', RATE = 15;

/** The split-flap board over the counter with its three lamps. The letters are drawn on the label "canteenBoard". */
export class Flaps {
  group = new THREE.Group();
  running = false;
  board: Picture;
  #lamps: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardNodeMaterial>[];
  #rows: string[] = [];
  #hit = -1;
  #time = 0;
  #frame = -1;
  #done?: () => void;

  constructor(signal: V3, board: Picture) {
    this.board = board;
    this.#lamps = [0, 1, 2].map((i) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 28).rotateX(Math.PI / 2), lit(new THREE.MeshStandardNodeMaterial({ roughness: 0.25 }), rooms.canteen));
      m.position.set(signal[0], signal[1] + (1 - i) * 0.09, signal[2]);
      this.group.add(m);
      return m;
    });
    this.signal('off');
  }
  signal(s: Signal) { light(this.#lamps, s); }
  /** Shows the rows at once. */
  set(rows: string[], hit = -1) { this.#rows = rows; this.#hit = hit; this.stop(); this.board.redraw((c, w, h) => drawFlaps(c, w, h, rows, hit)); }
  /** Turns the flaps until the rows stand there. Also resolves when somebody stops it. */
  turn(rows: string[], hit: number): Promise<void> {
    this.stop();
    if (useSettings.getState().reduceMotion) { this.set(rows, hit); return Promise.resolve(); }
    this.running = true;
    this.#rows = rows; this.#hit = hit; this.#time = 0; this.#frame = -1;
    return new Promise((done) => { this.#done = done; });
  }
  stop() {
    if (!this.running) return;
    const done = this.#done;
    this.running = false;
    this.#done = undefined;
    this.board.redraw((c, w, h) => drawFlaps(c, w, h, this.#rows, this.#hit));
    done?.();
  }
  /** Which letters stand still after so many seconds. */
  static still = (time: number, row: number, column: number) => time > FIRST + row * ROW + column * COLUMN;
  update(dt: number) {
    if (!this.running) return;
    this.#time += dt;
    if (Flaps.still(this.#time, ROWS - 1, COLUMNS - 1)) { this.stop(); return; }
    const frame = Math.floor(this.#time * RATE);
    if (frame === this.#frame) return;
    this.#frame = frame;
    const mixed = this.#rows.map((r, j) => [...r].map((s, i) => (Flaps.still(this.#time, j, i) ? s : LETTERS[(frame * 7 + i * 11 + j * 5) % LETTERS.length])).join(''));
    this.board.redraw((c, w, h) => drawFlaps(c, w, h, mixed));
  }
}
