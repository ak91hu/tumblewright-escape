import * as THREE from 'three/webgpu';
import type { Solid, Stuff } from '@tumblewright/scene';

/** Hinged or sliding leaf with a collider that follows its state. */
export class Door {
  group: THREE.Group;
  open = 0;
  target = 0;
  solid: Solid;
  seconds: number;
  /** What the leaf is made of, when it turns on hinges: it is in the way while it moves, and where it ends up. */
  hinged?: Stuff;
  #apply: (open: number, t: number) => void;
  constructor(group: THREE.Group, solid: Solid, apply: (open: number, t: number) => void, seconds = 1.1, hinged?: Stuff) { this.group = group; this.solid = solid; this.seconds = seconds; this.#apply = apply; this.hinged = hinged; this.#move(); }
  set(open: boolean, now = false) { this.target = open ? 1 : 0; if (now) { this.open = this.target; this.#move(); } }
  #move() { this.#apply(this.hinged ? swing(this.open) : THREE.MathUtils.smootherstep(this.open, 0, 1), this.open); }
  /** The leaf as an obstacle, wherever it stands now. */
  get leaf(): Solid {
    const { center: [x, y, z], half } = this.solid, { position: p, rotation } = this.group, v = new THREE.Vector3(x - p.x, 0, z - p.z).applyAxisAngle(this.group.up, rotation.y);
    return { center: [p.x + v.x, y, p.z + v.z], half, yaw: rotation.y };
  }
  update(dt: number) {
    if (this.open === this.target) return false;
    this.open = THREE.MathUtils.clamp(this.open + (Math.sign(this.target - this.open) * dt) / this.seconds, 0, 1);
    this.#move();
    return true;
  }
}
/** Share of its time at which a leaf leaves the frame, and at which it meets its stop. The sounds in tools/audio/sounds.py keep to it. */
const AJAR = 0.12, STOP = 0.84;
/** A hand pulls, the weight carries on, the closer brakes, and the stop gives the leaf back a little. */
function swing(t: number) {
  const s = (t - AJAR) / (STOP - AJAR), u = (t - STOP) / (1 - STOP);
  return s <= 0 ? 0 : s < 1 ? 1 - (1 - s) ** 2.2 * (1 + 2.2 * s) : 1 - 0.018 * Math.sin(Math.PI * u) * (1 - u);
}
/** A lever goes down before the leaf moves, and springs up again when the hand lets go. */
export const lever = (t: number) => { const { smoothstep } = THREE.MathUtils, up = (t - 0.3) / 0.12; return smoothstep(t, 0, 0.08) - (up <= 0 ? 0 : 1 - Math.exp(-5 * up) * Math.cos(7 * up)); };
