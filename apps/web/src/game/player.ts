import type * as Rapier from '@dimforge/rapier3d-compat';
import * as THREE from 'three/webgpu';
import { cellCentre, COURSE, type Solid } from '@tumblewright/scene';
import type { Course } from '@tumblewright/robot-sim';
import type { Door } from '../engine/world';
import { useSettings } from '../settings';
import { route } from './route';

let RAPIER: typeof Rapier;
const UP = new THREE.Vector3(0, 1, 0);
const RADIUS = 0.2, HALF = 0.6, FOOT = RADIUS + HALF, EYE = 1.68;
// Quicker than a real stroll: the office is 36 m long.
const WALK = 2.3, RUN = 4.2;
/** Nobody walks backwards or sideways as fast as ahead. */
const BACK = 0.72, SIDE = 0.86;
/** Metres per second squared: a body needs a moment to start, and less to stop. */
const START = 9.5, BRAKE = 13;
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
/** Vertical angle for a horizontal one on a 16:9 screen. A phone that is held upright sees more of floor and ceiling instead of a slit. */
export const upright = (h: number, aspect: number) => THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(h / 2) / (16 / 9)) * Math.max(1, 1.1 / aspect)));
/** Length of one step at a speed. */
const stride = (speed: number) => 0.5 + speed * 0.2;

/** First-person body: a kinematic capsule in a world of box colliders. */
export class Player {
  position = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  eye = EYE;
  keys = new Set<string>();
  /** The stick of a touchscreen: sideways, back (ahead is negative), 1 at a full walk, and whether it is pushed to its edge. */
  stick = { x: 0, z: 0, run: false };
  moving = 0;
  /** Weight of wet clothes, 0 to 1. */
  soaked = 0;
  /** A foot touches the ground; `force` is 1 at a walk. */
  onStep?: (force: number) => void;
  #worlds = new Map<string, { world: Rapier.World; body: Rapier.RigidBody; collider: Rapier.Collider; controller: Rapier.KinematicCharacterController; doors: [Door, Rapier.Collider][]; solids: Solid[] }>();
  #now?: string;
  #velocity = new THREE.Vector3();
  #fall = 0;
  #ground = false;
  // The body behind the camera. The steps drive it, so what is seen and what is heard belong together.
  /** Counts steps; a foot lands at every whole number. */
  #gait = 0;
  /** How much of the walk shows, 0 at rest and 1 at a walk. */
  #swing = 0;
  #sprint = 0;
  /** Out of breath after running. */
  #effort = 0;
  #time = 0;
  /** Knees that give way when the player lands or stops. */
  #knees = { at: 0, speed: 0 };
  #lean = { roll: 0, pitch: 0 };
  #seen = { yaw: 0, pitch: 0 };
  #glide?: { at: THREE.Vector3; turn: THREE.Quaternion; fov: number; t: number };
  /** Points that the player walks to without keys, and what to look at in the end. */
  #way: [number, number][] = [];
  #look?: THREE.Vector3;
  #stuck = 0;
  #courseColliders: Rapier.Collider[] = [];
  #robotCollider?: Rapier.Collider;

  /** Loads the physics engine. The prologue swims without it, so it may arrive while the player is in the water. */
  static #engine?: Promise<void>;
  static ready = () => (Player.#engine ??= import('@dimforge/rapier3d-compat').then(async (m) => { RAPIER = (m as unknown as { default?: typeof Rapier }).default ?? m; await RAPIER.init(); }));
  #course?: Course;

  #collider(world: Rapier.World, s: Solid) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(s.pitch ?? 0, s.yaw, 0, 'YXZ'));
    // Round and slim: the player slides past an office chair instead of getting caught at its corners.
    const chair = s.half[0] === 0.25 && s.half[2] === 0.25, shape = chair ? RAPIER.ColliderDesc.cylinder(s.half[1], 0.19) : RAPIER.ColliderDesc.cuboid(...s.half);
    return world.createCollider(shape.setTranslation(...s.center).setRotation(q));
  }
  /** Adds a room that arrives later to a place that the player may be in already. */
  extend(name: string, solids: Solid[], doors: Door[]) {
    const w = this.#worlds.get(name)!;
    for (const s of solids) this.#collider(w.world, s);
    w.doors.push(...doors.map((d): [Door, Rapier.Collider] => [d, this.#collider(w.world, d.solid)]));
    w.solids.push(...solids);
  }
  addStage(name: string, solids: Solid[], doors: Door[]) {
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }), add = (s: Solid) => this.#collider(world, s);
    solids.forEach(add);
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()), collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, RADIUS), body);
    const controller = world.createCharacterController(0.02);
    controller.enableAutostep(0.25, 0.15, false);
    controller.enableSnapToGround(0.3);
    controller.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(48));
    controller.setSlideEnabled(true);
    this.#worlds.set(name, { world, body, collider, controller, doors: doors.map((d) => [d, add(d.solid)]), solids });
    if (name === 'building') this.#robotCollider = world.createCollider(RAPIER.ColliderDesc.cylinder(0.36, 0.23));
    world.step();
    if (name === 'building' && this.#course) this.setCourse(this.#course);
  }

  setCourse(course: Course) {
    this.#course = course;
    const w = this.#worlds.get('building');
    if (!w) return;
    for (const collider of this.#courseColliders) w.world.removeCollider(collider, true);
    this.#courseColliders = course.obstacles.map(({ x, y }) => {
      const [cx, cy] = cellCentre(x, y), half = COURSE.cell / 2;
      return w.world.createCollider(RAPIER.ColliderDesc.cuboid(half, 0.9, half).setTranslation(cx, 0.9, -cy));
    });
  }

  setRobot(position: THREE.Vector3) {
    this.#robotCollider?.setTranslation({ x: position.x, y: position.y + 0.36, z: position.z });
  }

  /** Puts the player on the floor at a three.js position. */
  enter(stage: string, at: THREE.Vector3, yaw: number) {
    this.#now = stage;
    this.yaw = yaw;
    this.pitch = 0;
    this.#velocity.set(0, 0, 0);
    this.#gait = this.#swing = this.#sprint = this.#fall = 0;
    this.#knees = { at: 0, speed: 0 };
    this.#lean = { roll: 0, pitch: 0 };
    this.#glide = undefined;
    this.stop();
    this.moveTo(at);
  }
  moveTo(at: THREE.Vector3) {
    this.position.copy(at);
    this.#ground = false;
    const w = this.#worlds.get(this.#now!);
    if (!w) return;
    w.body.setTranslation({ x: at.x, y: at.y + FOOT + 0.02, z: at.z }, true);
    w.world.step();
  }

  /** Walks to a place by itself and turns to it; any movement key takes over. Places are three.js positions. */
  walkTo(to: THREE.Vector3): boolean {
    const w = this.#worlds.get(this.#now!);
    if (!w) return false;
    const cell = COURSE.cell / 2, course: Solid[] = (this.#course?.obstacles ?? []).map(({ x, y }) => { const [cx, cy] = cellCentre(x, y); return { center: [cx, 0.9, -cy], half: [cell, 0.9, cell], yaw: 0 }; });
    const way = route([...w.solids, ...w.doors.filter(([d]) => d.target === 0).map(([d]) => d.solid), ...course], [this.position.x, -this.position.z], [to.x, -to.z], this.position.y);
    if (!way) return false;
    this.#way = way;
    this.#look = to.clone();
    this.#stuck = 0;
    return true;
  }
  /** Walks along points that somebody else has chosen. */
  follow(way: [number, number][], look: THREE.Vector3) { this.#way = way; this.#look = look.clone(); this.#stuck = 0; }
  get tired() { return this.#effort; }
  get walking() { return this.#way.length > 0 || Boolean(this.#look); }
  stop() { this.#way = []; this.#look = undefined; }
  #turn(to: THREE.Vector3, dt: number, pitch: number) {
    const yaw = Math.atan2(this.position.x - to.x, this.position.z - to.z), k = 1 - Math.exp(-dt * 5), d = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw += d * k;
    this.pitch += (pitch - this.pitch) * k;
    return Math.abs(d);
  }

  look(dx: number, dy: number) {
    // Browsers sometimes report one huge jump while the pointer is locked.
    if (Math.abs(dx) > 350 || Math.abs(dy) > 350) return;
    const { sensitivity, invertY } = useSettings.getState(), k = 0.0021 * sensitivity;
    this.yaw -= dx * k;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * k * (invertY ? -1 : 1), -1.45, 1.45);
  }

  update(dt: number, canMove: boolean) {
    const w = this.#worlds.get(this.#now!);
    if (!w) return;
    const has = (...codes: string[]) => canMove && codes.some((c) => this.keys.has(c));
    for (const [door, collider] of w.doors) collider.setEnabled(door.target === 0);
    const x = Number(has('KeyD', 'ArrowRight')) - Number(has('KeyA', 'ArrowLeft')) + this.stick.x, z = Number(has('KeyS', 'ArrowDown')) - Number(has('KeyW', 'ArrowUp')) + this.stick.z;
    const wish = new THREE.Vector3(x, 0, z), way = this.#way[0];
    if (wish.lengthSq()) this.stop();
    else if (way) {
      const to = new THREE.Vector3(way[0], this.position.y, -way[1]), gap = to.distanceTo(this.position), off = this.#turn(to, dt, -0.12);
      if (gap < 0.22) this.#way.shift();
      // Something stands in the way that the plan does not know, such as the robot.
      this.#stuck = this.moving < 0.2 ? this.#stuck + dt : 0;
      if (this.#stuck > 1.2) this.stop();
      wish.copy(to).sub(this.position).setY(0).normalize().multiplyScalar(Math.min(RUN * 0.85, Math.max(0.6, gap * 4)) * Math.max(0.15, Math.cos(Math.min(off, 1.5))));
    } else if (this.#look) {
      const to = this.#look, pitch = Math.atan2(to.y - this.position.y - this.eye, Math.hypot(to.x - this.position.x, to.z - this.position.z));
      if (this.#turn(to, dt, pitch) < 0.02 && Math.abs(pitch - this.pitch) < 0.02) this.stop();
    }
    // Running builds up over the first steps, and only ahead.
    const run = z < 0 && (has('ShiftLeft', 'ShiftRight') || this.stick.run) && this.moving > 0.8;
    this.#sprint = THREE.MathUtils.clamp(this.#sprint + (run ? dt / 0.55 : -dt / 0.3), 0, 1);
    this.#effort = THREE.MathUtils.clamp(this.#effort + (run ? dt / 9 : -dt / 7), 0, 1);
    if (x || z) {
      const speed = THREE.MathUtils.lerp(WALK, RUN, THREE.MathUtils.smoothstep(this.#sprint, 0, 1)) * (1 - 0.1 * this.soaked) * Math.min(1, wish.length());
      wish.normalize();
      wish.set(wish.x * SIDE, 0, wish.z * (z > 0 ? BACK : 1)).multiplyScalar(speed).applyAxisAngle(UP, this.yaw);
    }
    const change = wish.clone().sub(this.#velocity), limit = (wish.lengthSq() > 0.01 ? START : BRAKE) * dt, before = this.#velocity.clone();
    // The last bit is softer than the rest, so nothing snaps.
    this.#velocity.addScaledVector(change, Math.min(ease(13, dt), limit / Math.max(change.length(), 1e-4)));
    const falling = this.#fall;
    // On the floor nothing pulls: the controller keeps the feet on it, and a pull into it would hold the body for a frame now and then.
    this.#fall = this.#ground ? 0 : Math.max(-8, this.#fall - 9.81 * dt);
    w.controller.computeColliderMovement(w.collider, { x: this.#velocity.x * dt, y: this.#fall * dt, z: this.#velocity.z * dt });
    const move = w.controller.computedMovement(), p = w.body.translation();
    this.#ground = w.controller.computedGrounded();
    if (this.#ground) {
      this.#fall = 0;
      if (falling < -1.4) { this.#knees.speed += falling * 0.22; this.onStep?.(1.5); }
    }
    // What runs into a wall does not pile up speed against it.
    for (let i = 0; i < w.controller.numComputedCollisions(); i++) {
      const n = w.controller.computedCollision(i)?.normal1;
      if (!n || Math.abs(n.y) > 0.35) continue;
      const wall = new THREE.Vector3(n.x, 0, n.z).normalize();
      this.#velocity.addScaledVector(wall, -this.#velocity.dot(wall));
    }
    w.body.setNextKinematicTranslation({ x: p.x + move.x, y: p.y + move.y, z: p.z + move.z });
    w.world.timestep = Math.max(dt, 1e-3);
    w.world.step();
    this.moving = Math.hypot(move.x, move.z) / Math.max(dt, 1e-3);
    const n = w.body.translation(), y = n.y - FOOT;
    // The eye follows stairs softly.
    this.position.set(n.x, this.position.y + (y - this.position.y) * ease(13, dt), n.z);
    this.#body(dt, before);
  }

  /** Steps, weight and balance: small movements that follow from how the body moves, never the other way round. */
  #body(dt: number, before: THREE.Vector3) {
    const v = this.moving, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), push = this.#velocity.clone().sub(before).divideScalar(Math.max(dt, 1e-3));
    this.#time += dt * (1 + this.#effort * 0.9);
    if (v > 0.25) {
      const last = this.#gait;
      // The first step comes after half a stride.
      this.#gait = (last || 0.5) + (v * dt) / stride(v);
      if (Math.floor(this.#gait) > Math.floor(last || 0.5)) this.onStep?.(0.55 + 0.45 * (v / WALK));
    } else if (this.#gait) {
      // The other foot comes to stand beside the first one.
      if (this.#gait % 1 > 0.3 && this.#swing > 0.35) { this.onStep?.(0.4); this.#knees.speed -= 0.03; }
      this.#gait = 0;
    }
    this.#swing += (Math.min(1.7, v / WALK) - this.#swing) * ease(v > 0.25 ? 6 : 9, dt);
    // A damped spring in small steps, so a slow frame cannot throw it off.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120), k = this.#knees; k.speed += (-150 * k.at - 19 * k.speed) * h; k.at += k.speed * h; }
    // The body leans into a sidestep, and a little against a start or a stop.
    const side = this.#velocity.x * cos - this.#velocity.z * sin, ahead = -push.x * sin - push.z * cos;
    this.#lean.roll += (-side * 0.0042 - this.#lean.roll) * ease(6, dt);
    this.#lean.pitch += (THREE.MathUtils.clamp(-ahead * 0.0007, -0.008, 0.008) - this.#lean.pitch) * ease(8, dt);
  }

  /** From here the camera glides to the eyes of the player instead of jumping there. */
  glideFrom(camera: THREE.PerspectiveCamera) {
    this.#glide = useSettings.getState().reduceMotion || camera.position.distanceTo(new THREE.Vector3(this.position.x, this.position.y + this.eye, this.position.z)) > 3.5 ? undefined : { at: camera.position.clone(), turn: camera.quaternion.clone(), fov: camera.fov, t: 0 };
  }

  /** Floor point under the crosshair, for click-to-move. */
  floorTarget(camera: THREE.Camera): THREE.Vector3 | undefined {
    const w = this.#worlds.get(this.#now!);
    if (!w) return undefined;
    const d = camera.getWorldDirection(new THREE.Vector3()), o = camera.position;
    const hit = w.world.castRayAndGetNormal(new RAPIER.Ray(o, d), 9, true, undefined, undefined, w.collider);
    if (!hit || hit.normal.y < 0.8) return undefined;
    const p = o.clone().addScaledVector(d, hit.timeOfImpact).addScaledVector(new THREE.Vector3(d.x, 0, d.z).normalize(), -0.1);
    const shape = new RAPIER.Capsule(HALF, RADIUS);
    const blocked = w.world.intersectionWithShape({ x: p.x, y: p.y + FOOT + 0.05, z: p.z }, { x: 0, y: 0, z: 0, w: 1 }, shape, undefined, undefined, w.collider);
    return blocked ? undefined : p;
  }

  placeCamera(camera: THREE.PerspectiveCamera, dt = 0) {
    const { sway, reduceMotion, fov } = useSettings.getState(), k = reduceMotion ? 0 : sway, step = Math.PI * this.#gait, seen = this.#seen;
    // The head follows the hand within a few hundredths of a second; without a frame time, or after a jump, at once.
    const turn = Math.atan2(Math.sin(this.yaw - seen.yaw), Math.cos(this.yaw - seen.yaw)), follow = k && dt && Math.abs(turn) < 0.6 ? ease(48, dt) : 1;
    seen.yaw += turn * follow;
    seen.pitch += (this.pitch - seen.pitch) * follow;
    // Lowest when a foot lands, highest above the standing leg, and always a little towards that leg.
    const breath = Math.sin(this.#time * 1.55), rest = 1 - Math.min(1, this.#swing), s = this.#swing * k;
    const up = s * -0.0105 * Math.cos(2 * step) + k * (this.#knees.at + breath * (0.0028 * rest + 0.004 * this.#effort)), across = s * 0.0085 * Math.sin(step);
    camera.position.set(this.position.x + across * Math.cos(seen.yaw), this.position.y + this.eye + up, this.position.z - across * Math.sin(seen.yaw));
    camera.rotation.set(seen.pitch + s * 0.0013 * Math.sin(2 * step) + k * (this.#lean.pitch + breath * 0.0011 * rest), seen.yaw + s * 0.0011 * Math.sin(step), k * this.#lean.roll - s * 0.0022 * Math.sin(step), 'YXZ');
    // The setting is the horizontal feel on a 16:9 screen; three.js expects the vertical angle.
    const h = THREE.MathUtils.degToRad(fov + 10 + k * 5 * THREE.MathUtils.smoothstep(this.#sprint, 0, 1));
    camera.fov = upright(h, camera.aspect);
    const g = this.#glide;
    if (g) {
      g.t = Math.min(1, g.t + dt / 0.55);
      const near = 1 - THREE.MathUtils.smootherstep(g.t, 0, 1);
      camera.position.lerp(g.at, near);
      camera.quaternion.slerp(g.turn, near);
      camera.fov += (g.fov - camera.fov) * near;
      if (g.t === 1 || !dt) this.#glide = undefined;
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
export const EYE_HEIGHT = EYE;
