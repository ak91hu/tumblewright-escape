import * as THREE from 'three/webgpu';
import { buildFireDoor, buildPushBar, buildTargetChair, ENTRANCE, FIRE_DOOR, MEETING_DOOR, OFFICE_SUN, STORM, toWorld, WELL, type Solid, type StageName, type V3 } from '@tumblewright/scene';
import { fontsReady, Picture } from './labels';
import { CUBE, loadProbes, material, moving, PLACES, prefilter, prepareRooms, rooms, setAnisotropy, skies, skyTexture, type Place } from './materials';
import { loadModel, seeAll, SMALL, type Detail } from './models';
import { part, signs } from './parts';
import { GRADES, PRESETS, type Grade, type Post } from './post';
import { Storm } from './storm';
import { StairWater, streetWater, Surge } from './water';
import type { Quality } from '../settings';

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
/** Capture point and walls of the reflection of each stage, Blender axes. */
const PROBES: Record<StageName, { at: V3; lo: V3; hi: V3 }> = {
  office: { at: [0.2, -5.2, 1.35], lo: [-8.2, -12, 0], hi: [7.2, 9, 3] },
  stairs: { at: [WELL.x0 + 1.3, WELL.y1 - 1.6, 1.5], lo: [WELL.x0, WELL.y0, -9.9], hi: [WELL.x1, WELL.y1, 3] },
  street: { at: [9, -14, 1.9], lo: [-0.3, -90, 0], hi: [60, 80, 60] },
};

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
  water?: StairWater;
  surge?: Surge;
  storm?: Storm;
  pushBar?: THREE.Group;
  time = 0;
  quality: Quality;
  /** The workstation page stays at one desk and loads a lighter office, see tools/assets/models.mjs. */
  officeFile: 'office' | 'desk' = 'office';
  #loading = new Map<StageName, Promise<LoadedStage>>();
  #password: string;
  #captured = new Set<StageName>();

  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, password: string, quality: Quality) {
    this.renderer = renderer;
    this.scene = scene;
    this.quality = quality;
    this.#password = password;
    prepareRooms(renderer);
    setAnisotropy(quality === 'lite' ? 4 : 8);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sun.castShadow = true;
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
    const place = PLACES[name], lite = this.quality === 'lite', [probes, model] = await Promise.all([loadProbes(name), loadModel(name, place, lite ? 1 : 0, name === 'office' ? this.officeFile : name), fontsReady()]), root = model.group;
    rooms[name].setProbes(name, probes);
    const pictures = signs(model.labels, root, place, lite ? 4 : 8, this.#password), loaded: LoadedStage = { name, root, pictures, anchors: model.anchors, solids: model.solids, doors: {}, detail: model.detail };
    if (name === 'office') for (const o of root.children) if (o instanceof Picture) o.layers.set(SMALL);
    if (name === 'office') {
      this.targetChair = part(buildTargetChair, place);
      this.surge = new Surge();
      this.surge.update(99);
      root.add(this.targetChair, this.surge.mesh, this.surge.spray);
      loaded.doors = { meeting: meetingDoor(place) };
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
    root.visible = false;
    root.updateMatrixWorld(true);
    this.scene.add(root);
    this.stages.set(name, loaded);
    return loaded;
  }

  /** Shows stages together; the stairwell and the office are seen through the fire door. */
  show(...names: StageName[]) { for (const [name, s] of this.stages) s.root.visible = names.includes(name); }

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
    this.#fitShadow(name);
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

  #lighting: Promise<void> = Promise.resolve();
  /** Captures the reflections of the active stages once. Its shaders compile in parallel instead of one by one. */
  light(): Promise<void> { return (this.#lighting = this.#lighting.then(() => this.#light())); }
  async #light() {
    for (const s of this.current!.name === 'street' ? ['street' as const] : ['stairs' as const, 'office' as const]) {
      if (!this.stages.has(s) || this.#captured.has(s)) continue;
      this.#captured.add(s);
      await this.#capture(s);
    }
    moving.copy(rooms[this.current!.name]);
  }


  #fitShadow(name: StageName) {
    const outside = name === 'street', dir = new THREE.Vector3(...toWorld((outside ? STORM : OFFICE_SUN).dir)).normalize(), size = PRESETS[this.quality].shadow;
    const box = outside ? new THREE.Box3(new THREE.Vector3(-3, 0, -20), new THREE.Vector3(26, 9, 32)) : new THREE.Box3(new THREE.Vector3(-8.4, 0, -15.2), new THREE.Vector3(7.3, 3, 21.5));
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
    shadow.normalBias = outside ? 0.04 : 0.014;
    shadow.radius = 1.6;
  }

  /** The room as seen from its middle. */
  async #capture(name: StageName) {
    const { at, lo, hi } = PROBES[name], room = rooms[name], target = new (THREE as any).CubeRenderTarget(CUBE, { type: THREE.HalfFloatType }), camera = new THREE.CubeCamera(0.1, 1000, target);
    seeAll(camera);
    camera.position.set(...toWorld(at));
    camera.updateMatrixWorld(true);
    room.setBox(at, lo, hi);
    const { renderer, scene } = this, hidden = () => [this.water?.group, this.surge?.mesh, this.storm?.group].filter((o) => o?.visible) as THREE.Object3D[];
    // The renderer reads its state when the call starts. Everything is put back before the first await, because the
    // game goes on drawing while the shaders compile.
    const away = hidden(), culled: THREE.Object3D[] = [];
    for (const o of away) o.visible = false;
    scene.traverseVisible((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    renderer.setRenderTarget(target as never, 0);
    const compiled = renderer.compileAsync(scene, camera.children[0] as THREE.Camera);
    renderer.setRenderTarget(null);
    for (const o of culled) o.frustumCulled = true;
    for (const o of away) o.visible = true;
    await compiled;
    renderer.setRenderTarget(null);
    const now = hidden(), shown = [...this.stages.values()].map((s) => [s.root, s.root.visible] as const);
    for (const o of now) o.visible = false;
    for (const [root] of shown) root.visible = (root === this.stages.get('street')?.root) === (name === 'street');
    for (const s of this.stages.values()) s.detail.look(camera.position, true);
    camera.update(renderer as never, scene);
    room.environment = prefilter(renderer, target.texture);
    for (const o of now) o.visible = true;
    for (const [root, on] of shown) root.visible = on;
    target.dispose();
  }

  #warm?: Promise<void>;
  /**
   * Compiles the street while the player is still inside. A scene of its own lends the compiler the lights and the fog
   * of the street, so the visible scene keeps its state and the finished shaders are found again at the door.
   */
  warm(post: Post): Promise<void> { return (this.#warm ??= this.#lighting.then(() => this.#compileStreet(post))); }
  async #compileStreet(post: Post) {
    const { renderer } = this, root = this.stages.get('street')!.root, inside = [this.stages.get('office')?.root, this.stages.get('stairs')?.root];
    const scene = new THREE.Scene(), target = new (THREE as any).CubeRenderTarget(CUBE, { type: THREE.HalfFloatType }), cube = new THREE.CubeCamera(0.1, 1000, target);
    // The objects stay children of the real scene; this one only lists them, in the same order.
    scene.children = this.scene.children.filter((o) => !inside.includes(o as THREE.Group));
    scene.fog = STORM_FOG;
    scene.background = skyTexture(STORM);
    seeAll(cube);
    cube.updateMatrixWorld(true);
    // The compiler merges textures that are the same object. The sky must differ from the empty reflection of the street
    // by now, or wet ground would show the sky for ever.
    this.#reflectSky(true);
    /** Both calls collect their work before the first pause, so visibility and culling change only for that moment. */
    const collect = (start: () => Promise<void>) => {
      const before = root.visible, culled: THREE.Object3D[] = [];
      root.visible = true;
      this.stages.get('street')!.detail.all();
      this.#lamps(true);
      scene.traverseVisible((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
      try { return start(); }
      finally {
        for (const o of culled) o.frustumCulled = true;
        root.visible = before;
        this.#lamps(this.current?.name === 'street');
        renderer.setRenderTarget(null);
        renderer.setMRT(null);
      }
    };
    await collect(() => post.compile(scene));
    await collect(() => { renderer.setRenderTarget(target as never, 0); return renderer.compileAsync(scene, cube.children[0] as THREE.Camera); });
    target.dispose();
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

  update(dt: number, camera: THREE.Camera, shut = false) {
    this.time += dt;
    const eye = camera.position;
    if (camera.layers.isEnabled(SMALL) === shut) { if (shut) camera.layers.disable(SMALL); else camera.layers.enable(SMALL); this.updateShadows(); }
    for (const s of this.stages.values()) if (s.root.visible && s.detail.look(eye)) this.updateShadows();
    if (this.#dirty && (dt < 1 / 40 || ++this.#skipped >= 4)) { this.sun.shadow.needsUpdate = true; this.#dirty = false; this.#skipped = 0; }
    for (const s of this.stages.values()) for (const d of Object.values(s.doors)) if (d.update(dt)) this.updateShadows();
    if (this.current?.name === 'street') this.storm?.update(dt, this.time);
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
