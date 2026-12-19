import type * as Rapier from '@dimforge/rapier3d-compat';
import * as THREE from 'three/webgpu';
import { cellCentre, COURSE, type Solid } from '@tumblewright/scene';
import type { Course } from '@tumblewright/robot-sim';
import type { Door } from '../engine/world';
import { useSettings } from '../settings';

let RAPIER: typeof Rapier;
const RADIUS = 0.24, HALF = 0.56, FOOT = RADIUS + HALF, EYE = 1.68;
const WALK = 1.4, RUN = 3;

/** First-person body: a kinematic capsule in a world of box colliders. */
export class Player {
  position = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  eye = EYE;
  keys = new Set<string>();
  moving = 0;
  #worlds = new Map<string, { world: Rapier.World; body: Rapier.RigidBody; collider: Rapier.Collider; controller: Rapier.KinematicCharacterController; doors: [Door, Rapier.Collider][] }>();
  #now?: string;
  #velocity = new THREE.Vector3();
  #fall = 0;
  #courseColliders: Rapier.Collider[] = [];
  #robotCollider?: Rapier.Collider;

  /** Loads the physics engine. The prologue swims without it, so it may arrive while the player is in the water. */
  static #engine?: Promise<void>;
  static ready = () => (Player.#engine ??= import('@dimforge/rapier3d-compat').then(async (m) => { RAPIER = (m as unknown as { default?: typeof Rapier }).default ?? m; await RAPIER.init(); }));
  #course?: Course;

  addStage(name: string, solids: Solid[], doors: Door[]) {
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }), add = (s: Solid) => {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(s.pitch ?? 0, s.yaw, 0, 'YXZ'));
      return world.createCollider(RAPIER.ColliderDesc.cuboid(...s.half).setTranslation(...s.center).setRotation(q));
    };
    solids.forEach(add);
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()), collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, RADIUS), body);
    const controller = world.createCharacterController(0.02);
    controller.enableAutostep(0.25, 0.15, false);
    controller.enableSnapToGround(0.3);
    controller.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(48));
    controller.setSlideEnabled(true);
    this.#worlds.set(name, { world, body, collider, controller, doors: doors.map((d) => [d, add(d.solid)]) });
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
    this.moveTo(at);
  }
  moveTo(at: THREE.Vector3) {
    this.position.copy(at);
    const w = this.#worlds.get(this.#now!);
    if (!w) return;
    w.body.setTranslation({ x: at.x, y: at.y + FOOT + 0.02, z: at.z }, true);
    w.world.step();
  }

  look(dx: number, dy: number) {
    const { sensitivity, invertY } = useSettings.getState(), k = 0.0021 * sensitivity;
    this.yaw -= dx * k;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * k * (invertY ? -1 : 1), -1.45, 1.45);
  }

  update(dt: number, canMove: boolean) {
    const w = this.#worlds.get(this.#now!);
    if (!w) return;
    const has = (...codes: string[]) => canMove && codes.some((c) => this.keys.has(c));
    for (const [door, collider] of w.doors) collider.setEnabled(door.target === 0);
    const x = Number(has('KeyD', 'ArrowRight')) - Number(has('KeyA', 'ArrowLeft')), z = Number(has('KeyS', 'ArrowDown')) - Number(has('KeyW', 'ArrowUp'));
    const wish = new THREE.Vector3(x, 0, z);
    if (wish.lengthSq()) wish.normalize().multiplyScalar(has('ShiftLeft', 'ShiftRight') ? RUN : WALK).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    this.#velocity.lerp(wish, 1 - Math.exp(-dt * 11));
    this.#fall = Math.max(-8, this.#fall - 9.81 * dt);
    w.controller.computeColliderMovement(w.collider, { x: this.#velocity.x * dt, y: this.#fall * dt, z: this.#velocity.z * dt });
    const move = w.controller.computedMovement(), p = w.body.translation();
    if (w.controller.computedGrounded()) this.#fall = 0;
    w.body.setNextKinematicTranslation({ x: p.x + move.x, y: p.y + move.y, z: p.z + move.z });
    w.world.timestep = Math.max(dt, 1e-3);
    w.world.step();
    this.moving = Math.hypot(move.x, move.z) / Math.max(dt, 1e-3);
    const n = w.body.translation(), y = n.y - FOOT;
    // The eye follows steps softly; there is no head bob.
    this.position.set(n.x, this.position.y + (y - this.position.y) * Math.min(1, dt * 14), n.z);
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

  placeCamera(camera: THREE.PerspectiveCamera) {
    camera.position.set(this.position.x, this.position.y + this.eye, this.position.z);
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    // The setting is the horizontal feel on a 16:9 screen; three.js expects the vertical angle.
    const h = THREE.MathUtils.degToRad(useSettings.getState().fov + 10);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(h / 2) / (16 / 9)));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
export const EYE_HEIGHT = EYE;
