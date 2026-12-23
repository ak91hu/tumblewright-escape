import * as THREE from 'three/webgpu';
import { extent, FIRE_DOOR, GROUPS, LOOSE, lowerAt, SORTING, SUITE, WELL, type Movable, type Solid, type Splinter, type StageName, type Thing, type Tumble, type V3 } from '@tumblewright/scene';
import type { Belongings } from '../engine/loose';
import type { World } from '../engine/world';
import { sound } from './audio';
import type { Player } from './player';

/** How far a hand reaches, in metres. */
const REACH = 1.9;
/** Where the hands hold something: ahead, below the eye. */
const AHEAD = 0.62, BELOW_EYE = 0.34;
/** Bodies that are made in one frame: all at once would be felt as a stutter. */
const MADE = 14;
const Y = new THREE.Vector3(0, 1, 0);

/** Everything in the building that can be pushed, carried, thrown and broken: joins the physics, the pictures and the sounds. */
export class Things {
  held?: Movable;
  /** What the player looks at within reach. */
  target?: Movable;
  #world: World; #player: Player;
  #rooms = new Map<StageName, { belongings: Belongings; index: Map<Movable, number>; shards: Set<Splinter>; filled: boolean; waiting: (() => void)[] }>();
  #turn = 0;
  #rolling = 0;
  #scraping = 0;
  #stuck = 0;
  /** How far the hands have gone down to set something on what is below it. */
  #sunk = 0;
  #crunched = 0;
  constructor(world: World, player: Player) { this.#world = world; this.#player = player; }

  /** What the things of a loaded room can fall on. They get their own bodies when the player walks. */
  room(name: StageName) {
    const { hard, loose } = this.#world.stages.get(name)!;
    if (hard) this.#player.tumble!.hard(hard);
    if (loose) this.#rooms.set(name, { belongings: loose, index: new Map(), shards: new Set(), filled: false, waiting: [] });
  }
  /** The office is as the flood leaves it: what still drifts keeps its speed. */
  #fill(name: StageName) {
    const room = this.#rooms.get(name)!, { belongings: b, index, shards, waiting } = room, tumble = this.#player.tumble!, swept = name === 'office' ? this.#world.swept : undefined, end = swept?.end() ?? [];
    const moved = new Set(end.map((e) => e.index));
    room.filled = true;
    const put = (i: number, { kind, size, paint }: Pick<Thing, 'kind' | 'size' | 'paint'>, at: THREE.Vector3, q: THREE.Quaternion, speed?: THREE.Vector3) => waiting.push(() => {
      const drifts = speed && speed.length() > 0.02, l = tumble.add(kind, at, q, { size, paint, asleep: !drifts });
      if (drifts) l.body.setLinvel(speed, true);
      index.set(l, i);
    });
    b.things.forEach((t, i) => { if (!moved.has(i)) put(i, t, new THREE.Vector3(...t.at), new THREE.Quaternion().setFromAxisAngle(Y, t.yaw)); });
    // The last ones get their bodies first.
    for (const { index: i, fresh, gone, at, turn, speed } of end) if (!gone) put(i, fresh ?? b.things[i], at, turn, speed);
    for (const s of swept?.shards ?? []) { const mine = tumble.splinter(s); b.shards.remove(s); b.shards.place(mine); shards.add(mine); }
  }
  /** A new game: everything stands in its place again. */
  reset() {
    const tumble = this.#player.tumble;
    this.held = this.target = undefined;
    if (!tumble) return;
    for (const l of tumble.things) if (!l.gone) tumble.remove(l);
    tumble.things.length = 0;
    tumble.clear();
    for (const [name, r] of this.#rooms) {
      if (!r.filled) continue;
      r.filled = false;
      r.waiting.length = 0;
      r.index.clear(); r.shards.clear(); r.belongings.reset();
      if (name === 'office') { this.#world.swept?.update(-1, r.belongings); this.#world.swept?.update(99, r.belongings); }
    }
  }

  #roomOf(l: Movable) { for (const [name, r] of this.#rooms) if (r.index.has(l)) return { name, ...r }; return undefined; }
  /** The parts of the floor that belong to one stage. */
  static at({ x, y, z }: THREE.Vector3): StageName { return -z < FIRE_DOOR.y && x > WELL.x0 && x < WELL.x1 && -z > WELL.y0 ? 'stairs' : lowerAt(y + 0.3) ?? (-z > SUITE.y0 ? 'suite' : -z > SORTING.y0 ? 'sorting' : 'office'); }

  /** Large things on the floor, which a planned way leads around. */
  obstacles(): Solid[] {
    return (this.#player.tumble?.things ?? []).filter((l) => !l.gone && !l.held && LOOSE[l.kind].drag && l.at.y - Math.round(l.at.y) < 0.5).map((l) => { const [w, d] = extent(LOOSE[l.kind]), r = (Math.min(w, d) / 2) * l.size * 0.8; return { center: [l.at.x, l.at.y + 0.5, l.at.z] as V3, half: [r, 0.5, r] as V3, yaw: 0 }; });
  }

  /** Looks for something within reach right under the crosshair. */
  look(camera: THREE.Camera) {
    this.target = this.held ?? this.#player.reach(camera, REACH);
  }
  /** Something is still falling, rolling or tumbling. */
  get busy() { const t = this.#player.tumble; return Boolean(t && (t.things.some((l) => l.body && !l.body.isSleeping()) || t.splinters.some((s) => s.body))); }

  /** Takes what the player looks at, or puts down what is held. */
  use() {
    if (this.held) { if (LOOSE[this.held.kind].drag) this.drop(); else this.#sunk ||= 0.01; return; }
    const l = this.target;
    if (!l?.body) return;
    this.held = l;
    l.held = true;
    l.body.wakeUp();
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(l.turn);
    this.#turn = Math.atan2(f.x, f.z) - this.#player.yaw;
    this.#stuck = this.#sunk = 0;
    if (!LOOSE[l.kind].drag) l.body.setGravityScale(0, true);
    this.#mine(l, false);
    sound.grab(LOOSE[l.kind].stuff, [l.at.x, -l.at.z, l.at.y]);
  }
  /** While it is carried it does not push the one who carries it. */
  #mine(l: Movable, on: boolean) { const k = LOOSE[l.kind], big = k.drag || k.mass > 4; for (let i = 0; i < l.body.numColliders(); i++) l.body.collider(i).setCollisionGroups(on ? (big ? GROUPS.big : GROUPS.small) : GROUPS.small); }
  drop(): Movable | undefined {
    const l = this.held;
    this.held = undefined;
    if (!l || l.gone || !l.body) return undefined;
    l.held = false;
    l.body.setGravityScale(1, true);
    this.#mine(l, true);
    // It is set down, not let fall from a run.
    const v = l.body.linvel();
    l.body.setLinvel({ x: v.x * 0.4, y: Math.max(-0.3, Math.min(0, v.y)), z: v.z * 0.4 }, true);
    return l;
  }
  /** Throws what is held; what stands on the floor gets a shove. */
  hurl(camera: THREE.Camera) {
    const l = this.held ?? this.target;
    if (!l?.body) return;
    const { drag, mass, stuff } = LOOSE[l.kind], dir = camera.getWorldDirection(new THREE.Vector3());
    if (this.held) this.drop();
    if (drag) {
      dir.setY(0).normalize();
      // High enough to tip it over, as an angry foot would.
      const high = extent(LOOSE[l.kind])[2] * l.size * 0.72;
      l.body.applyImpulseAtPoint(dir.multiplyScalar(Math.min(26, mass * 1.9)), { x: l.at.x, y: l.at.y + high, z: l.at.z }, true);
      sound.shove(stuff, [l.at.x, -l.at.z, l.at.y + 0.5]);
      return;
    }
    const speed = 13 / (1 + mass * 0.42), v = dir.multiplyScalar(speed).add(new THREE.Vector3(0, 0.9, 0)), r = () => (Math.random() - 0.5) * Math.min(9, 4 / Math.sqrt(mass + 0.2));
    l.body.setLinvel(v, true);
    l.body.setAngvel({ x: r(), y: r(), z: r() }, true);
    sound.hurl([l.at.x, -l.at.z, l.at.y]);
  }

  /** Called for every step of the physics: moves what is held towards the hands. */
  carry(camera: THREE.Camera) {
    const l = this.held;
    if (!l?.body) return;
    const p = this.#player, k = LOOSE[l.kind], dir = camera.getWorldDirection(new THREE.Vector3()), to = new THREE.Vector3(), [w, d, h] = extent(k), v = new THREE.Vector3();
    if (k.drag) {
      to.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)).multiplyScalar(0.5 + (Math.max(w, d) / 2) * l.size).add(p.position);
      v.copy(to).sub(l.at).setY(0).multiplyScalar(7).clampLength(0, 3.6);
      l.body.setLinvel({ x: v.x, y: l.body.linvel().y, z: v.z }, true);
    } else {
      to.copy(dir).multiplyScalar(AHEAD + (Math.max(w, d) / 2) * l.size).add(camera.position).addScaledVector(Y, -BELOW_EYE - (h / 2) * l.size - this.#sunk);
      if (this.#sunk && (this.#sunk += 0.026) > 0.2 && (l.at.y - to.y > 0.14 || this.#sunk > 2.4)) { this.drop(); return; }
      v.copy(to).sub(l.at).multiplyScalar(14).clampLength(0, 7);
      l.body.setLinvel(v, true);
    }
    // It keeps its side towards the player, and stands up again in the hands.
    const wish = new THREE.Quaternion().setFromAxisAngle(Y, p.yaw + this.#turn), off = wish.multiply(l.turn.clone().invert());
    if (off.w < 0) off.set(-off.x, -off.y, -off.z, -off.w);
    l.body.setAngvel(new THREE.Vector3(off.x, off.y, off.z).multiplyScalar(k.drag ? 9 : 16), true);
    if (to.distanceTo(l.at) > 1.3) this.#stuck += 1; else this.#stuck = 0;
  }

  /** Once per frame, after the physics. */
  update(dt: number, camera: THREE.Camera) {
    const tumble = this.#player.tumble;
    if (!tumble) return;
    for (const [name, r] of this.#rooms) if (!r.filled) this.#fill(name);
    let made = 0;
    for (const { waiting } of this.#rooms.values()) while (made < MADE && waiting.length) { waiting.pop()!(); made++; }
    // Something is in between, or the way leads into another room: the hands let go.
    if (this.held && (this.#stuck > 40 || this.held.gone || Things.at(this.held.at) !== this.#roomOf(this.held)?.name || Things.at(this.#player.position) !== this.#roomOf(this.held)?.name)) this.drop();
    let rolling = 0, scraping = 0;
    for (const [name, room] of this.#rooms) {
      const { belongings: b, index, shards } = room;
      for (const [l, i] of index) {
        if (l.gone) { b.hide(i); index.delete(l); continue; }
        if (l.body.isSleeping()) continue;
        b.move(i, l.at, l.turn);
        const { castors, drag } = LOOSE[l.kind], v = l.body.linvel(), speed = Math.hypot(v.x, v.z) / (1 + 0.15 * l.at.distanceTo(camera.position));
        if (drag && speed > 0.15 && Math.abs(v.y) < 0.4) { if (castors && Y.clone().applyQuaternion(l.turn).y > 0.9) rolling = Math.max(rolling, speed); else scraping = Math.max(scraping, speed); }
        // Whatever ends up outside of its room is found at its old place, once nobody looks.
        if (l !== this.held && (Things.at(l.at) !== name || l.at.y < (b.things[0]?.at[1] ?? 0) - 4) && l.at.distanceTo(camera.position) > 3) this.#return(l, i, b);
      }
      for (const s of shards) if (!tumble.splinters.includes(s)) { shards.delete(s); b.shards.remove(s); } else if (s.body || s.still < 1) b.shards.place(s);
    }
    for (const l of tumble.things) if (!l.gone && !this.#roomOf(l)) { const r = this.#rooms.get(Things.at(l.at)); r?.index.set(l, r.belongings.add(l.kind, l.at, l.turn, l.size, l.paint)); }
    for (const s of tumble.splinters) { const r = this.#rooms.get(Things.at(s.at)); if (r && ![...this.#rooms.values()].some((o) => o.shards.has(s))) { r.shards.add(s); r.belongings.shards.place(s); } }
    this.#hear(tumble);
    this.#rolling += (Math.min(1, rolling / 1.6) - this.#rolling) * Math.min(1, dt * 9);
    this.#scraping += (Math.min(1, scraping / 1.4) - this.#scraping) * Math.min(1, dt * 9);
    sound.drag('castors', this.#rolling);
    sound.drag('scrape', this.#scraping);
    this.#crunch(dt, tumble);
  }
  #return(l: Movable, i: number, b: Belongings) {
    const home = b.things[i];
    if (!home) { this.#player.tumble!.remove(l); return; }
    l.at.set(...home.at);
    l.turn.setFromAxisAngle(Y, home.yaw);
    l.body.setTranslation(l.at, true); l.body.setRotation(l.turn, true);
    l.body.setLinvel({ x: 0, y: 0, z: 0 }, true); l.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    b.move(i, l.at, l.turn);
  }
  /** The strongest impacts of the frame; a heap that settles must not hammer. */
  #hear(tumble: Tumble) {
    for (const i of tumble.impacts.splice(0).sort((a, b) => Number(b.broke ?? 0) - Number(a.broke ?? 0) || b.speed - a.speed).slice(0, 5)) sound.impact({ ...i, at: [i.at[0], -i.at[2], i.at[1]] });
  }
  #crunch(dt: number, tumble: Tumble) {
    this.#crunched -= dt;
    if (this.#crunched > 0 || this.#player.moving < 0.5) return;
    const { x, y, z } = this.#player.position, s = tumble.splinters.find((s) => !s.body && Math.abs(s.at.y - y) < 0.15 && Math.hypot(s.at.x - x, s.at.z - z) < 0.2);
    if (s) { this.#crunched = 0.42; sound.play('crunch', { gain: 0.5, rate: 0.9 + Math.random() * 0.25 }); }
  }
}
