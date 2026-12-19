import * as THREE from 'three/webgpu';
import { Builder, buildingKey, cellCentre, robotBody, robotHead, robotLed, toWorld, obstacle, COURSE } from '@tumblewright/scene';
import type { Course, RunResult, Step } from '@tumblewright/robot-sim';
import { drawFace, type Face } from './labels';
import { lit, moving, PLACES } from './materials';
import { SMALL } from './models';
import { meshes, part } from './parts';

const LED: Record<Face, number> = { wait: 0x3a8dff, run: 0x2ee57a, error: 0xff3324, happy: 0xffc23a, off: 0x000000 };

export class Robot {
  root = new THREE.Group();
  head = new THREE.Group();
  key = part(buildingKey);
  face: Face = 'wait';
  text = '';
  #screen; #led: THREE.MeshStandardNodeMaterial;
  #tilt = 0;
  #wave = 0;

  constructor() {
    const b = new Builder();
    robotHead(b);
    const { group, pictures } = meshes(b, PLACES.moving);
    this.head.add(group);
    this.head.position.y = 0.58;
    this.#screen = pictures.get('robotFace')!;
    const ring = part(robotLed);
    this.#led = lit(new THREE.MeshStandardNodeMaterial({ color: 0x050505, emissiveIntensity: 5 }), moving);
    ring.traverse((o) => { if (o instanceof THREE.Mesh) o.material = this.#led; });
    this.key.position.set(0, 0.437, -0.17);
    this.key.visible = false;
    this.root.add(part(robotBody), this.head, ring, this.key);
    this.show('wait', 'Waiting');
  }
  show(face: Face, text: string) {
    if (face === this.face && text === this.text) return;
    this.face = face; this.text = text;
    this.#led.emissive.setHex(LED[face]);
    this.#screen.redraw((c, w, h) => drawFace(c, w, h, face, text));
  }
  /** Friendly nod-and-turn; the robot has no arms. */
  wave(seconds = 3) { this.#wave = seconds; }
  update(dt: number, t: number) {
    this.#wave = Math.max(0, this.#wave - dt);
    const w = Math.min(1, this.#wave * 2);
    this.#tilt = Math.sin(t * 9) * 0.28 * w;
    this.head.rotation.set(Math.sin(t * 1.3) * 0.015, Math.sin(t * 0.7) * 0.06 * (1 - w), this.#tilt);
    this.#led.emissiveIntensity = this.face === 'wait' ? 4 + Math.sin(t * 2.4) * 1.5 : 5;
  }
  place(x: number, y: number, z: number, yaw: number) { this.root.position.set(...toWorld([x, y, z])); this.root.rotation.y = yaw; }
}

const YAW = { N: 0, W: Math.PI / 2, S: Math.PI, E: -Math.PI / 2 };

/** Furniture on the taped floor and the playback of simulated runs. */
export class CourseView {
  root = new THREE.Group();
  robot: Robot;
  onCourse?: (course: Course) => void;
  speed = 1;
  paused = false;
  #items: { group: THREE.Group; born: number }[] = [];
  #leaving: THREE.Group[] = [];
  #clock = 0;
  #course?: string;
  #run?: { steps: Step[]; index: number; progress: number; resolve: (completed: boolean) => void; result: RunResult; from: THREE.Vector3; yaw: number };
  changed = true;

  constructor(robot: Robot) { this.robot = robot; }

  setCourse(course: Course, now = false) {
    const id = JSON.stringify(course);
    if (id === this.#course) return;
    this.#course = id;
    this.#leaving.push(...this.#items.map((i) => i.group));
    this.#items = course.obstacles.map((o, i) => {
      const group = part((b) => obstacle(b, o.kind), PLACES.office, o.x * 31 + o.y * 7 + 3);
      group.position.set(...toWorld(cellCentre(o.x, o.y)));
      group.traverse((m) => m.layers.set(SMALL));
      this.root.add(group);
      return { group, born: now ? -9 : this.#clock + 0.35 + i * 0.015 };
    });
    if (now) { for (const g of this.#leaving) this.#drop(g); this.#leaving = []; }
    for (const i of this.#items) i.group.scale.setScalar(now ? 1 : 0.001);
    this.onCourse?.(course);
    this.changed = true;
  }
  #drop(g: THREE.Group) { this.root.remove(g); g.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }

  home() {
    this.stop();
    const [x, y] = cellCentre(0, 0);
    this.robot.place(x, y, 0, 0);
    this.changed = true;
  }
  stop() { const r = this.#run; this.#run = undefined; r?.resolve(false); }
  get running() { return Boolean(this.#run); }
  /** Cells the robot has moved in the current run. */
  moves = 0;
  /** The step that is being played. */
  get current(): Step | undefined { return this.#run && this.#run.progress >= 0 ? this.#run.steps[this.#run.index] : undefined; }

  async play(course: Course, result: RunResult, label: string): Promise<boolean> {
    this.home();
    this.setCourse(course);
    this.moves = 0;
    return new Promise<boolean>((resolve) => {
      this.robot.show('run', label);
      this.#run = { steps: result.steps, index: 0, progress: -1.2, resolve, result, from: this.robot.root.position.clone(), yaw: 0 };
    });
  }

  update(dt: number) {
    this.#clock += dt;
    let animating = false;
    for (const i of this.#items) {
      const t = THREE.MathUtils.clamp((this.#clock - i.born) / 0.35, 0.001, 1);
      if (i.group.scale.x !== t) { i.group.scale.setScalar(t < 1 ? Math.max(0.001, 1 - (1 - t) ** 3) : 1); animating = true; }
    }
    this.#leaving = this.#leaving.filter((g) => {
      g.scale.setScalar(Math.max(0.001, g.scale.x - dt * 4));
      animating = true;
      if (g.scale.x > 0.01) return true;
      this.#drop(g);
      return false;
    });
    const r = this.#run;
    if (r && !this.paused) {
      animating = true;
      let remaining = dt * this.speed;
      while (this.#run === r && remaining > 0) {
        const { root } = this.robot, step = r.steps[r.index];
        if (!step) { this.#finish(); break; }
        const duration = r.progress < 0 ? 1 : { forward: 0.5, left: 0.32, right: 0.32, log: 0.01, collision: 0.4 }[step.op];
        const used = Math.min(remaining, (1 - r.progress) * duration);
        r.progress += used / duration;
        remaining -= used;
        const p = THREE.MathUtils.smoothstep(r.progress, 0, 1);
        if (step.op === 'forward') root.position.lerpVectors(r.from, new THREE.Vector3(...toWorld(cellCentre(step.x, step.y))), p);
        else if (step.op === 'left' || step.op === 'right') root.rotation.y = r.yaw + (step.op === 'left' ? 1 : -1) * p * (Math.PI / 2);
        else if (step.op === 'collision') {
          // The robot brakes at the edge of the cell; it never enters the furniture.
          const to = new THREE.Vector3(...toWorld(cellCentre(step.x, step.y)));
          root.position.lerpVectors(r.from, to, Math.sin(Math.min(1, Math.max(0, r.progress)) * Math.PI) * 0.09);
        }
        if (r.progress >= 1) {
          if (step.op === 'log') this.robot.show('run', step.msg.slice(0, 40));
          if (step.op === 'left' || step.op === 'right') r.yaw = root.rotation.y = YAW[step.heading];
          if (step.op === 'forward') this.moves++;
          r.from.copy(root.position);
          r.index++; r.progress = 0;
        }
      }
    }
    if (animating) this.changed = true;
  }
  #finish() {
    const r = this.#run!;
    this.#run = undefined;
    if (r.result.outcome === 'goal') this.robot.show('happy', 'Goal reached');
    else this.robot.show('error', r.result.outcome === 'collision' ? 'Collision' : 'Stopped');
    r.resolve(true);
  }
}
export const COURSE_CENTRE = toWorld([COURSE.x + 2.5, COURSE.y + 1.75, 0]);

/** Door of the key cabinet, hinged on its left edge. */
export const cabinetDoor = () => part((b) => {
  b.box('anthracite', [0.163, 0, 0], [0.32, 0.012, 0.43], { bevel: 0.003 });
  b.box('plastic', [0.24, -0.009, 0.08], [0.08, 0.006, 0.1], { bevel: 0.002 });
  b.box('led', [0.24, -0.013, 0.115], [0.012, 0.003, 0.012], { bevel: 0 });
}, PLACES.office);
