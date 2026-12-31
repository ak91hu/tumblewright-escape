import * as THREE from 'three/webgpu';
import type { StageName } from '@tumblewright/scene';
import { rooms } from '../engine/materials';
import { loadPeople, type Gesture, type Person, type Who } from '../engine/people';
import type { Post } from '../engine/post';
import type { World } from '../engine/world';
import { has, type Key } from '../i18n';
import { useSession } from '../session';
import { sound } from './audio';
import type { Player } from './player';
import { STOPS, workplace } from './rounds';
import { say } from './store';

interface Member { person: Person; place?: StageName; /** Seconds until the next walk. */ pause: number; stop: number; /** Seconds that the conversation still takes. */ talk: number; met: boolean; waved: boolean; /** Seconds that the player has been pushing against this person; from one on there is room to pass. */ pushed: number }
const GESTURES: Gesture[] = ['agree', 'point', 'nod'], HEAD = new THREE.Vector3(0, 1.5, 0);

/** The secretary, the cleaner and the guard: where they are, what they do there and what they say. */
export class People {
  members: Member[] = [];
  #world: World;
  #player: Player;
  #view = new THREE.Frustum();
  #matrix = new THREE.Matrix4();
  #sphere = new THREE.Sphere(new THREE.Vector3(), 1.1);

  constructor(world: World, player: Player) {
    this.#world = world;
    this.#player = player;
    sound.whereIs = (who) => { const p = this.members.find((m) => m.person.who === who)!.person.root.position; return [p.x, -p.z, p.y + 1.55]; };
  }
  async load(post: Post) {
    const list = await loadPeople(4), parts: THREE.Object3D[] = [];
    for (const p of list) { this.#world.scene.add(p.root); p.light.copy(rooms.office); p.root.visible = true; p.root.traverse((o) => { o.frustumCulled = false; parts.push(o); }); }
    let compiled: Promise<void>;
    try { compiled = post.compile(); } finally { for (const o of parts) o.frustumCulled = true; for (const p of list) p.root.visible = false; }
    // Two compilations at once can disturb each other. Then the shaders follow with the first picture.
    await compiled.catch(() => {});
    this.members = list.map((person) => ({ person, pause: 0, stop: 0, talk: 0, met: false, waved: false, pushed: 0 }));
  }
  /** Everybody leaves, e.g. when the player starts a chapter; they come back where they are needed. */
  leave() { for (const m of this.members) { m.place = undefined; m.talk = 0; m.person.root.visible = false; } this.#player.setPeople([]); }

  #unseen(x: number, y: number, z: number, place: StageName) { this.#sphere.center.set(x, y + 0.9, z); return !this.#world.stages.get(place)!.root.visible || !this.#view.intersectsSphere(this.#sphere); }
  #send(m: Member, place: StageName | undefined) {
    const { person } = m, at = person.root.position;
    if (m.place && !this.#unseen(at.x, at.y, at.z, m.place)) return;
    if (!place) { m.place = undefined; return; }
    if (!this.#world.stages.has(place)) return;
    const { floor, stops } = STOPS[place]!, list = stops[person.who]!;
    for (const [i, stop] of list.entries()) {
      const spot = this.#player.way(stop, stop, floor)?.at(-1);
      if (!spot || !this.#unseen(spot[0], floor, -spot[1], place) || Math.hypot(spot[0] - this.#player.position.x, -spot[1] - this.#player.position.z) < 1.2) continue;
      m.place = place;
      m.stop = i;
      m.pause = 2 + Math.random() * 5;
      m.waved = false;
      person.place(spot[0], floor, -spot[1], Math.random() * 6);
      person.light.copy(rooms[place]);
      return;
    }
  }

  update(dt: number, camera: THREE.Camera) {
    const { state } = useSession.getState(), { solved, step } = state!, place = solved.prologue ? workplace(step) : undefined, me = this.#player.position;
    this.#view.setFromProjectionMatrix(this.#matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
    for (const m of this.members) {
      const { person } = m, p = person.root.position, want = place && STOPS[place]!.stops[person.who] ? place : undefined;
      if (m.place !== want) this.#send(m, want);
      person.root.visible = Boolean(m.place && this.#world.stages.get(m.place)!.root.visible);
      if (!person.root.visible) continue;
      const near = Math.abs(p.y - me.y) < 1 ? Math.hypot(p.x - me.x, p.z - me.z) : 99, next = person.path[0];
      m.talk -= dt;
      m.pushed = near < 0.55 ? m.pushed + dt : near > 0.9 ? 0 : m.pushed;
      person.facing = m.talk > 0 || near < 2.4 ? me : undefined;
      if (near < 3.4 && !m.waved) { m.waved = true; person.path = []; m.pause = 5; person.facing = me; person.gesture('wave'); }
      const ahead = next && (next[0] - p.x) * (me.x - p.x) + (-next[1] - p.z) * (me.z - p.z) > 0;
      if (!next && m.talk <= 0 && (m.pause -= dt) < 0) {
        const { floor, stops } = STOPS[m.place!]!, list = stops[person.who]!;
        m.stop = (m.stop + 1) % list.length;
        m.pause = 6 + Math.random() * 10;
        person.path = this.#player.way([p.x, -p.z], list[m.stop], floor) ?? [];
      }
      person.update(dt, m.talk > 0 || Boolean(ahead && near < 1.1));
    }
    this.#player.setPeople(this.members.map((m) => (m.person.root.visible && m.pushed < 1 ? m.person.root.position : undefined)));
  }

  /** Head of a person who can be spoken to. */
  head(who: Who): THREE.Vector3 | undefined { const m = this.members.find((x) => x.person.who === who); return m?.person.root.visible ? m.person.root.position.clone().add(HEAD) : undefined; }
  talk(who: Who) {
    const m = this.members.find((x) => x.person.who === who)!, line = (name: string) => `talk.${who}.${name}` as Key, now = line(useSession.getState().state!.step), lines = [...(m.met ? [] : [line('hello')]), ...(has(now) ? [now] : [])];
    m.met = m.waved = true;
    m.person.gesture(GESTURES[Math.floor(Math.random() * GESTURES.length)]);
    m.talk = say(...(lines.length ? lines : [line('hello')]));
  }
}
