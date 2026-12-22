import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { buildDirectorChair, buildFireDoor, buildPushBar, buildTargetChair, ENTRANCE, SAFE, SORTING_DOOR, SUITE_DOOR, FIRE_DOOR, MEETING_DOOR, OFFICE_SUN, PROBES, STORM, toWorld, WELL, type Solid, type StageName, type V3 } from '@tumblewright/scene';
import { fontsReady, Picture } from './labels';
import { loadBurst, loadLightmap, loadPanorama, loadSurfaces, prepareTextures, refineStage, useSmallPictures } from './ktx';
import { closeUp, loadProbes, material, moving, PLACES, prefilter, prepareRooms, rooms, skies, skyTexture, type Place } from './materials';
import { loadModel, SMALL, type Detail } from './models';
import { Papers } from './papers';
import { part, signs } from './parts';
import { GRADES, PRESETS, type Grade, type Post } from './post';
import { Sorter } from './sorter';
import { dust, Storm } from './storm';
import { StairWater, streetWater, Surge } from './water';
import { qa } from '../qa';
import { useSettings, type Quality } from '../settings';

/** Places whose baked light also comes in twice the detail, see tools/assets/lightmap.mjs. */
const FINE: StageName[] = ['office', 'sorting', 'suite'];
type Region = 'office' | 'floor' | 'sorting' | 'suite' | 'street';
export interface LoadedStage { name: StageName; root: THREE.Group; pictures: Map<string, Picture>; anchors: Record<string, V3>; solids: Solid[]; doors: Record<string, Door>; detail: Detail }

/** Hinged or sliding leaf with a collider that follows its state. */
export class Door {
  group: THREE.Group;
  open = 0;
  target = 0;
  solid: Solid;
  seconds: number;
  #apply: (open: number) => void;
  constructor(group: THREE.Group, solid: Solid, apply: (open: number) => void, seconds = 1.1) { this.group = group; this.solid = solid; this.seconds = seconds; this.#apply = apply; apply(0); }
  set(open: boolean, now = false) { this.target = open ? 1 : 0; if (now) { this.open = this.target; this.#apply(this.open); } }
  update(dt: number) {
    if (this.open === this.target) return false;
    this.open = THREE.MathUtils.clamp(this.open + (Math.sign(this.target - this.open) * dt) / this.seconds, 0, 1);
    this.#apply(THREE.MathUtils.smootherstep(this.open, 0, 1));
    return true;
  }
}

/** One object for the whole game: the compiled shaders of the street belong to it. */
const STORM_FOG = new THREE.FogExp2(0x15181b, 0.0052);
export class World {
  renderer: THREE.WebGPURenderer;
  scene: THREE.Scene;
  stages = new Map<StageName, LoadedStage>();
  /** The stage whose sky, sun and grade are in use. */
  current?: LoadedStage;
  sun = new THREE.DirectionalLight();
  /** Lamp over the fire door and glow of its exit sign. The robot carries the lamp outside. Each light costs every pixel, see #lamps. */
  lamp = new THREE.SpotLight(0xffd6a0, 0, 9, 1.05, 0.9, 1.6);
  glow = new THREE.PointLight(0x34ff84, 0, 3.4, 1.8);
  targetChair?: THREE.Group;
  directorChair?: THREE.Group;
  papers?: Papers;
  sorter?: Sorter;
  water?: StairWater;
  surge?: Surge;
  storm?: Storm;
  pushBar?: THREE.Group;
  time = 0;
  quality: Quality;
  /** The page that shows the world. The pages of the two puzzles stay at one place and load a lighter office, see tools/assets/models.mjs. */
  page: 'game' | 'desk' | 'robot' = 'game';
  #loading = new Map<StageName, Promise<LoadedStage>>();
  #password: string;
  #anisotropy: number;

  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, password: string, quality: Quality) {
    this.renderer = renderer;
    this.scene = scene;
    this.quality = quality;
    this.#password = password;
    closeUp(quality !== 'lite');
    prepareTextures(renderer);
    prepareRooms(renderer);
    this.#anisotropy = quality === 'lite' ? 4 : 8;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sun.castShadow = this.#roof.castShadow = true;
    this.scene.add(this.#roof);
    if (quality === 'high') this.scene.add((this.#dust = dust(1000, this.#drift)));
    this.sun.shadow.autoUpdate = false;
    this.lamp.position.set(...toWorld([FIRE_DOOR.x - 1.05, WELL.y1 - 0.16, 2.43]));
    this.lamp.target.position.set(...toWorld([FIRE_DOOR.x - 0.85, WELL.y1 - 1.1, 0]));
    this.glow.position.set(...toWorld([FIRE_DOOR.x, WELL.y1 - 0.25, 2.38]));
    scene.add(this.sun, this.sun.target, this.lamp, this.lamp.target, this.glow);
  }

  load(name: StageName): Promise<LoadedStage> {
    let p = this.#loading.get(name);
    if (!p) {
      p = this.#build(name);
      this.#loading.set(name, p);
      void p.catch(() => { if (this.#loading.get(name) === p) this.#loading.delete(name); });
    }
    return p;
  }

  async #build(name: StageName): Promise<LoadedStage> {
    const place = PLACES[name], room = rooms[name], file = name === 'office' && this.page !== 'game' ? this.page : name;
    if (this.page !== 'game') useSmallPictures();
    const light = Promise.all([loadProbes(name), loadPanorama(name, file === 'desk'), file === 'desk' ? undefined : loadLightmap(name), loadSurfaces(name, this.#anisotropy), fontsReady()]);
    const model = await loadModel(name, place, this.quality === 'lite' ? 1 : 0, file, light.then(([probes, panorama, lightmap]) => {
      room.setProbes(name, probes);
      room.lightmap = lightmap;
      room.environment = prefilter(this.renderer, panorama);
      panorama.dispose();
      const { at, lo, hi } = PROBES[name];
      room.setBox(at, lo, hi);
    })), root = model.group;
    const pictures = signs(model.labels, root, place, this.#anisotropy, this.#password), loaded: LoadedStage = { name, root, pictures, anchors: model.anchors, solids: model.solids, doors: {}, detail: model.detail };
    if (name === 'office') for (const o of root.children) if (o instanceof Picture) o.layers.set(SMALL);
    if (name === 'office') {
      this.targetChair = part(buildTargetChair, place);
      root.add(this.targetChair);
      // Only the game shows the flood.
      if (this.page === 'game') {
        this.surge = new Surge(...(await loadBurst()));
        this.surge.update(99);
        root.add(this.surge.mesh, this.surge.spray, this.surge.mist, this.surge.cargo);
      }
      loaded.doors = { meeting: meetingDoor(place), sorting: innerDoor(SORTING_DOOR, place) };
    }
    if (name === 'sorting') {
      this.sorter = new Sorter(model.anchors.signal);
      root.add(this.sorter.group);
      loaded.doors = { suite: innerDoor(SUITE_DOOR, place) };
    }
    if (name === 'suite') {
      this.directorChair = part(buildDirectorChair, place);
      this.papers = new Papers();
      root.add(this.directorChair, this.papers.group);
      loaded.doors = { safe: safeDoor(place) };
    }
    if (name === 'stairs') {
      this.water = new StairWater(PRESETS[this.quality].mirror);
      root.add(this.water.group);
      const { door, bar } = fireDoor(place);
      this.pushBar = bar;
      loaded.doors = { fire: door };
    }
    if (name === 'street') {
      loaded.doors = { entrance: entranceDoor(place) };
      this.storm = new Storm(this.sun, PRESETS[this.quality].effects, material('beacon', place) as THREE.MeshStandardNodeMaterial);
      root.add(streetWater(), this.storm.group, this.storm.fire);
      // On Lite the beacon only shines; a light of its own would cost every pixel of the street.
      if (this.quality !== 'lite') root.add(this.storm.beacon);
    }
    for (const d of Object.values(loaded.doors)) root.add(d.group);
    if (qa.on && this.quality !== 'lite' && this.page === 'game' && FINE.includes(name)) await refineStage(name, room.lightmap!);
    root.visible = false;
    root.updateMatrixWorld(true);
    this.scene.add(root);
    this.stages.set(name, loaded);
    return loaded;
  }

  /** Every place can be played with the small pictures; the fine ones follow when everything else is there. */
  async refine() {
    if (this.quality === 'lite' || qa.on) return;
    for (const name of FINE) if (this.stages.has(name)) await refineStage(name, rooms[name].lightmap!);
  }

  /** Shows stages together; the stairwell and the office are seen through the fire door. */
  show(...names: StageName[]) { for (const [name, s] of this.stages) s.root.visible = names.includes(name); this.#roof.visible = !names.includes('street'); if (this.#dust) this.#dust.visible = this.#roof.visible; }
  #dust?: THREE.InstancedMesh;
  #drift = uniform(20);

  /** Lies on the ceilings and is never drawn. The ceilings alone touch the walls, and the bias of the sun map would let a line of sun through there. */
  #roof = new THREE.Mesh(new THREE.BoxGeometry(15.67, 0.1, 53.1).translate(-0.565, 3.12, -2.05), new THREE.MeshBasicNodeMaterial({ colorWrite: false, depthWrite: false }));

  /** Switches sky, sun and reflections to the place of a stage. */
  activate(name: StageName) {
    const stage = this.stages.get(name)!, outside = name === 'street', sun = outside ? STORM : OFFICE_SUN, sky = skyTexture(sun);
    this.current = stage;
    this.show(...(outside ? ['street' as const] : ['office' as const, 'stairs' as const]));
    this.scene.background = sky;
    this.scene.fog = outside ? STORM_FOG : null;
    this.#reflectSky(outside);
    this.sun.color.setRGB(...sun.color, THREE.LinearSRGBColorSpace);
    this.sun.intensity = sun.energy;
    this.lamp.intensity = outside ? 0 : 15;
    this.#lamps(outside);
    this.#fitShadow(outside ? 'street' : 'office');
    moving.copy(rooms[name]);
    this.sun.shadow.needsUpdate = true;
  }

  /** Only the lights that a place needs take part in its shaders; on Lite the lamp of the robot just shines. */
  #lamps(outside: boolean) {
    this.glow.visible = !outside;
    this.lamp.visible = !outside || this.quality !== 'lite';
  }

  #skies = new Set<boolean>();
  #reflectSky(outside: boolean) {
    if (this.#skies.has(outside)) return;
    this.#skies.add(outside);
    (outside ? skies.storm : skies.day).environment = prefilter(this.renderer, skyTexture(outside ? STORM : OFFICE_SUN));
  }

  #region?: Region;
  /** Which part of the floor the sun map covers: the office, all of it once room 3 is open, or only one of the rooms behind it, which is then sharper. */
  shade(region: Region) { if (region !== this.#region) { this.#fitShadow(region); this.sun.shadow.needsUpdate = true; } }
  #fitShadow(name: Region) {
    this.#region = name;
    const outside = name === 'street', dir = new THREE.Vector3(...toWorld((outside ? STORM : OFFICE_SUN).dir)).normalize(), size = PRESETS[this.quality].shadow;
    const box = outside ? new THREE.Box3(new THREE.Vector3(-3, 0, -20), new THREE.Vector3(26, 9, 32)) : new THREE.Box3(new THREE.Vector3(name === 'suite' || name === 'sorting' ? -1 : -8.4, 0, { office: -15.2, sorting: -22.4, suite: -28.6, floor: -28.6 }[name as Exclude<Region, 'street'>]), new THREE.Vector3(7.3, 3, name === 'suite' ? -15 : name === 'sorting' ? -8.8 : 21.5));
    const centre = box.getCenter(new THREE.Vector3()), shadow = this.sun.shadow, cam = shadow.camera;
    this.sun.position.copy(centre).addScaledVector(dir, -90);
    this.sun.target.position.copy(centre);
    this.sun.target.updateMatrixWorld();
    const view = new THREE.Matrix4().lookAt(this.sun.position, centre, new THREE.Vector3(0, 1, 0)).setPosition(this.sun.position).invert(), bounds = new THREE.Box3();
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) bounds.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(view));
    Object.assign(cam, { left: bounds.min.x, right: bounds.max.x, bottom: bounds.min.y, top: bounds.max.y, near: outside ? 5 : 40, far: -bounds.min.z + 5 });
    cam.updateProjectionMatrix();
    if (shadow.mapSize.x !== size) shadow.mapSize.set(size, size);
    shadow.bias = outside ? -0.0004 : -0.00012;
    shadow.normalBias = outside ? 0.04 : 0.02;
    // The coarse map of Lite shows its texels along slanted edges of light; a wider filter hides them.
    shadow.radius = size < 4096 ? 2.8 : 2.2;
  }

  /** Compiles what a stage inside the building needs while it is still out of sight. */
  async prepare(name: StageName, post: Post) {
    const { root, detail } = this.stages.get(name)!, before = root.visible, culled: THREE.Object3D[] = [];
    let compiled: Promise<void>;
    root.visible = true;
    detail.all();
    root.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    try { compiled = post.compile(); } finally { for (const o of culled) o.frustumCulled = true; root.visible = before; detail.look(this.#eye, true); this.renderer.setRenderTarget(null); this.renderer.setMRT(null); }
    await compiled;
  }

  #warm?: Promise<void>;
  /**
   * Compiles the street while the player is still inside. A scene of its own lends the compiler the lights and the fog
   * of the street, so the visible scene keeps its state and the finished shaders are found again at the door.
   */
  warm(post: Post): Promise<void> { return (this.#warm ??= this.#compileStreet(post).catch((e) => { this.#warm = undefined; throw e; })); }
  async #compileStreet(post: Post) {
    const { renderer } = this, root = this.stages.get('street')!.root, inside = (['office', 'stairs', 'sorting', 'suite'] as const).map((n) => this.stages.get(n)?.root);
    const scene = new THREE.Scene();
    // The objects stay children of the real scene; this one only lists them, in the same order.
    scene.children = this.scene.children.filter((o) => o !== this.#dust && !inside.includes(o as THREE.Group));
    scene.fog = STORM_FOG;
    scene.background = skyTexture(STORM);
    // The compiler merges textures that are the same object. The sky must differ from the empty reflection of the street
    // by now, or wet ground would show the sky for ever.
    this.#reflectSky(true);
    // The call collects its work before the first pause, so visibility and culling change only for that moment.
    const before = root.visible, culled: THREE.Object3D[] = [];
    let compiled: Promise<void>;
    root.visible = true;
    this.stages.get('street')!.detail.all();
    this.#lamps(true);
    scene.traverseVisible((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    try { compiled = post.compile(scene); }
    finally {
      for (const o of culled) o.frustumCulled = true;
      root.visible = before;
      this.stages.get('street')!.detail.look(this.#eye, true);
      this.#lamps(this.current?.name === 'street');
      renderer.setRenderTarget(null);
      renderer.setMRT(null);
    }
    await compiled;
  }

  /** Whether the closed fire door separates the eye from the office. */
  shut(eye: THREE.Vector3): boolean {
    const [x, y, door] = [eye.x, -eye.z, this.stages.get('stairs')?.doors.fire];
    return Boolean(door && door.open === 0 && door.target === 0 && y < FIRE_DOOR.y && x > WELL.x0 && x < WELL.x1 && y > WELL.y0);
  }

  grade(where: StageName): Grade { return GRADES[where]; }

  #dirty = false;
  #skipped = 0;
  /** Something moved. The shadow map holds the whole scene, so slow machines redraw it only in every fourth frame. */
  updateShadows() { this.#dirty = true; }

  /** Where the last picture was taken from. */
  #eye = new THREE.Vector3();

  update(dt: number, camera: THREE.Camera, shut = false) {
    this.time += dt;
    if (!useSettings.getState().reduceMotion) this.#drift.value += dt;
    const eye = this.#eye.copy(camera.position);
    if (camera.layers.isEnabled(SMALL) === shut) { if (shut) camera.layers.disable(SMALL); else camera.layers.enable(SMALL); this.updateShadows(); }
    for (const s of this.stages.values()) if (s.root.visible && s.detail.look(eye)) this.updateShadows();
    if (this.#dirty && (dt < 1 / 40 || ++this.#skipped >= 4)) { this.sun.shadow.needsUpdate = true; this.#dirty = false; this.#skipped = 0; }
    for (const s of this.stages.values()) for (const d of Object.values(s.doors)) if (d.update(dt)) this.updateShadows();
    if (this.current?.name === 'street') this.storm?.update(dt, this.time, eye.x < 0.2);
  }
}

// ------------------------------------------------------------------ moving parts
const solidAt = (centre: V3, size: V3): Solid => ({ center: toWorld(centre), half: [size[0] / 2, size[2] / 2, size[1] / 2], yaw: 0 });

function meetingDoor(place: Place) {
  const { x, y, w } = MEETING_DOOR, group = part((b) => {
    b.box('glass', [w / 2, 0, 1.06], [w - 0.02, 0.012, 2.08], { bevel: 0 });
    b.box('frost', [w / 2, -0.009, 1.35], [w - 0.02, 0.004, 0.32], { bevel: 0 });
    for (const z of [0.04, 2.08]) b.box('alu', [w / 2, 0, z], [w - 0.02, 0.03, 0.05]);
    for (const s of [-1, 1]) { b.box('alu', [w - 0.1, s * 0.04, 1.05], [0.02, 0.03, 0.4]); b.cyl('alu', [0.012, s * 0.014, s * 0.85 + 1.06], 0.012, 0.11, { segs: 14 }); }
    b.box('anthracite', [w - 0.06, 0, 1], [0.07, 0.034, 0.14]);
  }, place);
  group.position.set(...toWorld([x - w / 2, y, 0]));
  return new Door(group, solidAt([x, y, 1], [w, 0.1, 2.1]), (o) => { group.rotation.y = o * 1.75; });
}
/** The oak doors of rooms 3 and 4. */
function innerDoor({ x, y, w, h }: typeof SUITE_DOOR, place: Place) {
  const group = part((b) => {
    b.box('oak', [-w / 2, 0, h / 2 + 0.008], [w - 0.012, 0.045, h - 0.018], { bevel: 0.003 });
    for (const s of [-1, 1]) { b.box('alu', [0.09 - w, s * 0.03, 1.02], [0.045, 0.014, 0.17], { bevel: 0.003 }); b.cyl('alu', [0.09 - w, s * 0.05, 1.05], 0.009, 0.04, { segs: 12, rot: [Math.PI / 2, 0, 0] }); b.box('alu', [0.15 - w, s * 0.068, 1.05], [0.14, 0.014, 0.02], { bevel: 0.004 }); }
  }, place);
  group.position.set(...toWorld([x + w / 2, y, 0]));
  // It swings into the room behind it, towards the window, and leaves the view free.
  return new Door(group, solidAt([x, y, 1], [w, 0.1, h]), (o) => { group.rotation.y = -o * 1.6; }, 1.5);
}
function safeDoor(place: Place) {
  const { x, y, z, w, h } = SAFE, group = part((b) => {
    b.box('anthracite', [w / 2, 0, 0], [w + 0.03, 0.034, h + 0.03], { bevel: 0.005 });
    b.box('steel', [w / 2, -0.02, 0], [w - 0.05, 0.008, h - 0.05], { bevel: 0.003 });
    b.cyl('chrome', [w / 2, -0.036, 0.02], 0.055, 0.026, { segs: 36, rot: [Math.PI / 2, 0, 0] });
    for (let k = 0; k < 3; k++) b.cyl('chrome', [w / 2, -0.052, 0.02], 0.007, 0.17, { segs: 12, rot: [0, k * 1.0472, 0] });
    b.box('plastic', [w - 0.1, -0.026, 0.13], [0.1, 0.006, 0.05], { bevel: 0.002 });
    b.box('led', [w - 0.125, -0.03, 0.13], [0.018, 0.003, 0.018], { bevel: 0 });
  }, place);
  group.position.set(...toWorld([x - w / 2, y - 0.02, z]));
  return new Door(group, solidAt([x, y, z], [w, 0.04, h]), (o) => { group.rotation.y = -o * 1.9; }, 1.8);
}
function fireDoor(place: Place) {
  const { x, y, w } = FIRE_DOOR, group = part(buildFireDoor, place), bar = part(buildPushBar, place);
  group.add(bar);
  group.position.set(...toWorld([x - w / 2 + 0.01, y - 0.04, 0]));
  return { bar, door: new Door(group, solidAt([x, y - 0.06, 1], [w, 0.12, 2.1]), (o) => { group.rotation.y = o * 1.68; }, 0.75) };
}
function entranceDoor(place: Place) {
  const { x, y, w, h } = ENTRANCE, group = new THREE.Group(), leaves = [-1, 1].map((s) => {
    const leaf = part((b) => {
      b.box('glass', [0, 0, h / 2], [0.012, w / 2 - 0.08, h - 0.1], { bevel: 0 });
      for (let k = 0; k < 4; k++) b.box('plywood', [-0.03, 0, 0.4 + k * 0.56], [0.02, w / 2 - 0.04, 0.44], { bevel: 0.002, rot: [(k % 2 ? 1 : -1) * 0.03, 0, 0] });
      for (const z of [0.06, h - 0.05]) b.box('anthracite', [0, 0, z], [0.04, w / 2 - 0.05, 0.08]);
      for (const e of [-1, 1]) b.box('anthracite', [0, e * (w / 4 - 0.045), h / 2], [0.04, 0.04, h - 0.08]);
      b.box('chrome', [-0.07, -s * (w / 4 - 0.1), 1.1], [0.025, 0.025, 0.7]);
    }, place);
    group.add(leaf);
    return { leaf, s };
  });
  return new Door(group, solidAt([x, y, 1.2], [0.14, w, 2.4]), (o) => { for (const { leaf, s } of leaves) leaf.position.set(...toWorld([x, y + s * (w / 4 - 0.02 + o * (w / 2 - 0.12)), 0])); }, 1.6);
}
