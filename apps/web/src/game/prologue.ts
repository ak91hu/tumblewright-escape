import * as THREE from 'three/webgpu';
import { FIRE_DOOR, floodLevel, toWorld, WATER_LEVEL, WELL, type V3 } from '@tumblewright/scene';
import { flood } from '../engine/materials';
import type { World } from '../engine/world';
import { useSettings } from '../settings';
import { sound } from './audio';
import { upright, type Player } from './player';
import { game, say, set } from './store';

const BEAT = 1.7, TARGET = 0.8, WINDOW = 0.085, HITS = 6, LANDING = WELL.y1 - 1.8;
const START: V3 = [FIRE_DOOR.x - 0.95, WELL.y1 - 3.9, 0];
const smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;

/** Camera path of the cutscene: seconds, eye, look-at, roll (Blender axes). */
const PATH: [number, V3, V3, number][] = [
  [0, [0, -13.55, 1.6], [0.35, -12.2, 1.05], 0], [0.5, [0, -13.8, 1.55], [0.4, -11.1, 0.5], 0.02], [2.6, [0.04, -13.7, 1.42], [0.4, -11, 0.42], -0.05],
  [3.7, [0.28, -12.2, 1.08], [0.5, -9.5, 0.5], 0.12], [5, [0.4, -10.5, 0.82], [1.4, -7.5, 0.4], -0.14], [6.6, [0.3, -9.2, 0.62], [2.6, -5, 0.5], 0.05], [8.6, [0.25, -8.4, 1.68], [3.4, -2.6, 0.7], 0],
];
const LENGTH = 8.9;

/** Treading water, swimming, the door and the burst. Nothing here can be lost for good. */
export class Prologue {
  world: World;
  player: Player;
  breath = 72;
  bpm = 124;
  /** Position of the beat marker and number of beats that were hit. */
  beat = 0;
  hits = 0;
  push = 0;
  pushing = false;
  skip = 0;
  /** Seconds since the door gave way; negative before. */
  burst = -1;
  #misses = 0;
  #judged = false;
  /** Seconds that a dive has lasted and will last; the game opens under water. */
  #dive = { at: 9, length: 1, waking: false };
  #air = 3;
  #pulse = 0;
  #knocked = 0;
  /** Height of the water at the eye in metres, for the picture and the sound. */
  surface?: number;
  #effort = 1;
  #held = false;
  #toggled = false;
  #kick = 0;
  #told = new Set<string>();
  #velocity = new THREE.Vector2();
  #done: () => void;
  #holdTime = 0;
  #turn = 0;
  position = new THREE.Vector2(START[0], START[1]);

  constructor(world: World, player: Player, done: () => void) { this.world = world; this.player = player; this.#done = done; }

  get low() { return this.breath < 30; }
  get active() { return this.burst < 0; }

  start() {
    const look = [FIRE_DOOR.x + 0.05, WELL.y1, 0.95];
    this.player.yaw = -Math.atan2(look[0] - START[0], look[1] - START[1]);
    this.player.pitch = -0.02;
    this.world.water!.level = WATER_LEVEL.high;
    this.world.water!.reset();
    this.world.water!.onKnock = (at, strength) => { if (this.world.time - this.#knocked > 0.4 && this.burst < 0) { this.#knocked = this.world.time; sound.knock(at, strength); } };
    this.#dive = { at: 0, length: 3.2, waking: true };
    flood.reach.value = 0;
    this.world.swept?.update(-1, this.world.stages.get('office')!.loose!);
    this.world.stages.get('stairs')!.doors.fire.set(false, true);
    set({ mode: 'float', place: 'prologue', fade: 1, soaked: 0 });
    sound.ambience('flood');
    setTimeout(() => set({ fade: 0 }), 900);
    setTimeout(() => { if (game().mode === 'float') say('say.wake'); }, 4200);
  }

  key(code: string, down: boolean) {
    const { mode } = game(), { rhythmHold, holdMode } = useSettings.getState();
    if (mode === 'cutscene') { if (code === 'Space') this.#held = holdMode === 'toggle' ? down || this.#held : down; return; }
    if (code === 'Space' && mode === 'float') { if (rhythmHold) this.#held = holdMode === 'toggle' ? (down ? !this.#held : this.#held) : down; else if (down) this.#tap(); }
    if (code === 'Space' && mode === 'push' && down && this.#kick <= 0) { this.#kick = 2.4; this.breath = Math.min(60, this.breath + 13); sound.splash(0.5); }
    if (code === 'KeyE' && mode === 'push') { if (holdMode === 'toggle') { if (down) this.#toggled = !this.#toggled; this.pushing = this.#toggled; } else this.pushing = down; }
  }

  #tap() {
    if (this.#judged || this.diving) return;
    this.#judged = true;
    if (Math.abs(this.beat - TARGET) <= WINDOW) this.#hit(); else this.#miss();
  }
  feedback?: (kind: 'hit' | 'miss') => void;
  #hit() { this.hits++; this.breath = Math.min(100, this.breath + 5); this.#effort = 1.3; sound.splash(0.35); this.feedback?.('hit'); }
  #miss() {
    this.#misses++;
    this.#dive = { at: 0, length: 2.3, waking: false };
    this.breath = Math.max(14, this.breath - 13);
    this.feedback?.('miss');
    if (this.#misses >= 3 && !this.#told.has('rail')) { this.#told.add('rail'); say('say.rail'); this.hits = HITS; }
  }

  /** Advances one frame and places the camera. */
  update(dt: number, camera: THREE.PerspectiveCamera) {
    const { mode } = game(), calm = useSettings.getState().reduceMotion;
    this.#dive.at += dt;
    this.#kick -= dt;
    this.#effort += ((mode === 'float' ? 1 : this.#velocity.length() * 0.9 + 0.25) - this.#effort) * Math.min(1, dt * 2);
    if (mode === 'float') this.#float(dt);
    else if (mode === 'swim') this.#swim(dt);
    else if (mode === 'push') this.#push(dt);
    const strain = this.low ? 152 : mode === 'float' ? 136 : 118 + this.#velocity.length() * 24;
    this.bpm += (strain - this.bpm) * dt * 0.5;
    if (mode === 'cutscene') {
      this.#cutscene(dt, camera);
      // The flood rolls over the head twice on the way through the door.
      const b = this.burst, roll = Math.max(smooth(b, 2.6, 3) * (1 - smooth(b, 3.6, 4)), smooth(b, 4.9, 5.15) * (1 - smooth(b, 5.6, 5.9)));
      this.surface = b > 0 && b < 6.8 ? camera.position.y - 0.45 + roll * 0.75 : undefined;
      return;
    }
    if (!this.diving && (this.#air -= dt) < 0) { this.#air = 60 / this.bpm * (4 + Math.random() * 2); sound.pant(this.low ? 0.5 : 0.1); }
    if (this.low && (this.#pulse -= dt) < 0) { this.#pulse = 60 / this.bpm * 2; sound.heart(1.2 - this.breath / 40); }
    const t = this.world.time, { x, y } = this.position, water = this.world.water!;
    water.update(t, new THREE.Vector3(x, 0, -y), this.#effort, 0);
    const standing = smooth(y, LANDING - 0.1, LANDING + 0.7), surface = water.height(x, y, t);
    // Out of his depth the swimmer floats a hand's breadth above the surface; on the landing the feet find the floor.
    const bob = calm ? 0 : Math.sin(t * 2.1) * 0.022 + Math.sin(t * 1.27) * 0.016, eye = lerp(surface + 0.14 + bob, 1.6 + bob * 0.3, standing) - this.#depth() * (1 - standing);
    this.surface = surface;
    camera.position.set(...toWorld([x, y, eye]));
    const roll = calm ? 0 : (Math.sin(t * 0.83) * 0.035 - 0.075 * (1 - standing)) * (1 - standing * 0.8);
    camera.rotation.set(this.player.pitch + (calm ? 0 : Math.sin(t * 1.1) * 0.012), this.player.yaw, roll, 'YXZ');
    const h = THREE.MathUtils.degToRad(useSettings.getState().fov + 9);
    camera.fov = upright(h, camera.aspect);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  get diving() { return this.#dive.at < this.#dive.length * 0.9; }
  /** How far the head has sunk: at once when a stroke fails, slowly up again. */
  #depth() {
    const { at, length, waking } = this.#dive, u = Math.min(1, at / length);
    return waking ? 0.95 * (1 - smooth(u, 0.3, 1)) : 0.66 * smooth(u, 0, 0.24) * (1 - smooth(u, 0.5, 0.95));
  }

  #float(dt: number) {
    if (useSettings.getState().rhythmHold) {
      if (this.#held) this.#holdTime += dt;
      this.beat = Math.min(1, this.#holdTime / 4);
      this.hits = Math.floor(this.beat * HITS);
    } else {
      this.beat += dt / BEAT;
      if (this.diving) { this.beat = 0; this.#judged = false; }
      if (this.beat > TARGET + WINDOW && !this.#judged) { this.#judged = true; if (this.world.time > 5) this.#miss(); }
      if (this.beat >= 1) { this.beat -= 1; this.#judged = false; }
    }
    this.breath = Math.max(14, this.breath - dt * 0.7);
    if (this.hits >= HITS) { this.#held = false; set({ mode: 'swim' }); if (!this.#told.has('rail')) say('say.swim'); }
  }

  #swim(dt: number) {
    const { keys: k, stick } = this.player, has = (...c: string[]) => Number(c.some((x) => k.has(x)));
    const side = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft') + stick.x, ahead = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') - stick.z, hard = has('ShiftLeft', 'ShiftRight') || Number(stick.run);
    const yaw = this.player.yaw, wish = new THREE.Vector2(side * Math.cos(yaw) - ahead * Math.sin(yaw), side * Math.sin(yaw) + ahead * Math.cos(yaw));
    if (wish.lengthSq()) { const push = Math.min(1, wish.length()); wish.normalize().multiplyScalar((hard ? 1.25 : 0.72) * push); }
    this.#velocity.lerp(wish, 1 - Math.exp(-dt * 2.2));
    const moving = wish.lengthSq() > 0;
    this.breath = THREE.MathUtils.clamp(this.breath + dt * (hard && moving ? -7 : moving ? -0.9 : 2.2), 12, 100);
    if (moving && Math.random() < dt * (hard ? 2.2 : 1.1)) sound.stroke(Boolean(hard));
    const p = this.position, before = p.x;
    p.addScaledVector(this.#velocity, dt);
    p.x = THREE.MathUtils.clamp(p.x, WELL.x0 + 0.3, WELL.x1 - 0.35);
    p.y = THREE.MathUtils.clamp(p.y, WELL.y0 + 0.35, WELL.y1 - 0.42);
    // The railings between the flights, and the steps that rise out of the water on the right.
    if (p.y < LANDING + 0.1) { const left = before < FIRE_DOOR.x; p.x = left ? Math.min(p.x, FIRE_DOOR.x - 0.32) : Math.max(p.x, FIRE_DOOR.x + 0.32); if (!left) p.y = Math.max(p.y, LANDING - 0.75); }
    if (Math.hypot(p.x - FIRE_DOOR.x, p.y - WELL.y1) < 1.35) { set({ mode: 'push' }); this.breath = Math.min(this.breath, 46); say('say.stuck'); }
  }

  #push(dt: number) {
    const p = this.position, to = new THREE.Vector2(FIRE_DOOR.x - 0.3, WELL.y1 - 1.3);
    p.lerp(to, 1 - Math.exp(-dt * 1.8));
    // The first second turns the head towards the bar; after that the view is free.
    if ((this.#turn += dt) < 1.1) { const k = 1 - Math.exp(-dt * 4); this.player.pitch += (-0.36 - this.player.pitch) * k; this.player.yaw += Math.atan2(Math.sin(-0.2 - this.player.yaw), Math.cos(-0.2 - this.player.yaw)) * k; }
    const before = this.push;
    this.push = THREE.MathUtils.clamp(this.push + dt * (this.pushing ? 0.125 * (1 - 0.35 * this.push) : -0.06), 0, 1);
    this.breath = Math.max(9, this.breath - dt * (this.pushing ? 3.4 : 1.2));
    if (this.pushing && Math.floor(before * 12) !== Math.floor(this.push * 12)) sound.groan();
    const bar = this.world.pushBar!, press = this.pushing ? 1 : 0;
    bar.position.z += (press * -0.03 - bar.position.z) * Math.min(1, dt * 9);
    if (this.push >= 1) this.#give();
  }

  #give() {
    this.pushing = this.#toggled = this.#held = false;
    this.burst = 0;
    set({ mode: 'cutscene', prompts: [] });
    say('say.burst');
    sound.burst();
    this.world.stages.get('stairs')!.doors.fire.set(true);
  }

  #cutscene(dt: number, camera: THREE.PerspectiveCamera) {
    const { reduceMotion, holdMode } = useSettings.getState();
    this.burst += dt;
    this.skip = THREE.MathUtils.clamp(this.skip + (this.#held ? dt / (holdMode === 'toggle' ? 0.35 : 0.9) : -dt * 2), 0, 1);
    if (this.skip >= 1) this.burst = Math.max(this.burst, LENGTH);
    const b = this.burst, water = this.world.water!, i = Math.max(1, PATH.findIndex(([t]) => t > b)), z = PATH[i === 0 ? PATH.length - 1 : i] ?? PATH.at(-1)!, a = PATH[PATH.indexOf(z) - 1], k = smooth(b, a[0], z[0]);
    this.#flow(b);
    this.world.updateShadows();
    water.update(this.world.time, new THREE.Vector3(...toWorld([a[1][0], a[1][1], 0])), 0.8, smooth(b, 0, 0.5) * (1 - smooth(b, 8, 11)));
    const mix = (u: V3, v: V3) => new THREE.Vector3(...toWorld([lerp(u[0], v[0], k), lerp(u[1], v[1], k), lerp(u[2], v[2], k)]));
    camera.position.copy(mix(a[1], z[1]));
    if (!reduceMotion && b > 0.1 && b < 6.4) camera.position.add(new THREE.Vector3(Math.sin(b * 31) * 0.006, Math.sin(b * 27) * 0.008, 0));
    camera.up.set(0, 1, 0);
    camera.lookAt(mix(a[2], z[2]));
    if (!reduceMotion) camera.rotateZ(lerp(a[3], z[3], k));
    camera.fov = 45.8;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (b >= LENGTH && !this.#finished) this.finish();
  }
  /** Surge, soaked carpet and the falling water; continues after the cutscene. */
  #flow(b: number) {
    flood.reach.value = smooth(b, 0.6, 7);
    this.world.water!.level = floodLevel(b);
    this.world.surge!.update(b, this.world.water!.edge);
    const { swept, stages } = this.world, from = this.#heard;
    if (!swept || swept.handed) return;
    swept.update(b, stages.get('office')!.loose!);
    this.#heard = b;
    // The three loudest blows since the last picture.
    for (const [, x, y, z, speed, kind, stuff, against, mass, broke] of swept.impacts.filter(([t]) => t > from && t <= b && b - from < 0.5).sort((p, q) => q[4] - p[4]).slice(0, 3)) sound.impact({ at: [x, -z, y], speed, kind, stuff, against, mass, broke: Boolean(broke) });
  }
  /** Until when the blows of the flood have been played. */
  #heard = 0;
  /** Lets the last water run off while the player already walks. */
  settle(dt: number) {
    if (this.burst < 0 || this.burst > 18) return;
    this.burst += dt;
    this.#flow(this.burst);
    this.world.water!.update(this.world.time, new THREE.Vector3(0, 0, 99), 0, 1 - smooth(this.burst, 8, 11));
    this.world.updateShadows();
  }
  #finished = false;
  finish() {
    this.#finished = true;
    this.surface = undefined;
    this.burst = Math.max(this.burst, LENGTH);
    this.#flow(this.burst);
    this.world.stages.get('stairs')!.doors.fire.set(true, true);
    this.#done();
  }
  /** State of the rooms when the prologue is over or was played before. */
  static after(world: World, drained: boolean) {
    world.water!.level = drained ? WATER_LEVEL.drained : WATER_LEVEL.low;
    world.water!.update(0, new THREE.Vector3(), 0, 0);
    world.surge!.update(99);
    world.swept?.update(99, world.stages.get('office')!.loose!);
    flood.reach.value = 1;
    world.stages.get('stairs')!.doors.fire.set(true, true);
  }
}
