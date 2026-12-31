import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { BELOW, CLOSER, closerArm, glassLeaf, LEVER, oakLeaf, oakLever, buildDirectorChair, buildFireDoor, buildGate, buildPushBar, buildTargetChair, CANTEEN, DISPATCH, ENTRANCE, GATES, STUDIO, SAFE, SORTING_DOOR, SUITE_DOOR, FIRE_DOOR, inTheWay, MEETING_DOOR, OFFICE_SUN, OFFICE_VIEW, PROBES, STORM, toWorld, WATER_LEVEL, WELL, type Hard, type Lower, type Solid, type StageName, type V3 } from '@tumblewright/scene';
import { fontsReady, Picture } from './labels';
import { loadBurst, loadLightmap, loadPanorama, loadSurfaces, prepareTextures, refineStage, useSmallPictures } from './ktx';
import { closeUp, loadProbes, material, moving, PLACES, prefilter, prepareRooms, rooms, skies, skyTexture, type Place } from './materials';
import { Door, lever } from './door';
import { Belongings, loadLoose, Swept } from './loose';
import { loadModel, SHADE, SMALL, UNMIRRORED, type Detail } from './models';
import { Papers } from './papers';
import { part, signs } from './parts';
import { GRADES, PRESETS, type Grade, type Post } from './post';
import { finds } from './finds';
import { Flaps } from './flaps';
import { Press } from './press';
import { Sorter } from './sorter';
import { dust, Storm } from './storm';
import { Tubes } from './tubes';
import { StairWater, streetWater, Surge } from './water';
import { qa } from '../qa';
import { useSettings, type Quality } from '../settings';

/** Places whose baked light also comes in twice the detail, see tools/assets/lightmap.mjs. */
const FINE: StageName[] = ['office', 'sorting', 'suite', 'dispatch', 'studio', 'canteen'];
/** The three rooms below the office, behind the landings of the stairwell. */
const LOWER = { dispatch: DISPATCH, studio: STUDIO, canteen: CANTEEN }, LOWERS = Object.keys(LOWER) as Lower[];
type Region = 'office' | 'floor' | 'sorting' | 'suite' | Lower | 'street';
export interface LoadedStage { name: StageName; root: THREE.Group; pictures: Map<string, Picture>; anchors: Record<string, V3>; solids: Solid[]; doors: Record<string, Door>; detail: Detail; hard?: Hard[]; /** What can be moved. */ loose?: Belongings; /** The things to read are there. */ finds?: boolean }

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
  tubes?: Tubes;
  press?: Press;
  flaps?: Flaps;
  /** Trees, lawn and far houses. They came with the office, but the rooms below it see them too. */
  outside?: THREE.Group;
  water?: StairWater;
  surge?: Surge;
  /** What the flood does to the office. */
  swept?: Swept;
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
    this.sun.castShadow = true;
    for (const [y0, y1, z, x0] of [[-24.5, 28.6, 3.12, -8.4], ...Object.values(LOWER).map((r) => [r.y0 - 0.1, r.y1 + 0.2, r.z + r.h + 0.12, r.x0 - 0.2])]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(BELOW.x1 + 0.07 - x0, 0.1, y1 - y0), new THREE.MeshBasicNodeMaterial({ colorWrite: false, depthWrite: false }));
      slab.position.set(...toWorld([(x0 + BELOW.x1 + 0.07) / 2, (y0 + y1) / 2, z]));
      slab.castShadow = true;
      this.#roof.add(slab);
    }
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
    const pictures = signs(model.labels, root, place, this.#anisotropy, this.#password), loaded: LoadedStage = { name, root, pictures, anchors: model.anchors, solids: model.solids, doors: {}, detail: model.detail, hard: model.hard };
    if (model.things?.length && this.page === 'game') {
      loaded.loose = new Belongings(await loadLoose(), model.things, place, this.quality === 'lite' ? 1 : 0, name === 'office' ? (small) => (small ? SMALL : UNMIRRORED) : undefined);
      root.add(loaded.loose.group);
    }
    if (name === 'office') for (const o of root.children) if (o instanceof Picture) o.layers.set(SMALL);
    if (this.page === 'game') {
      loaded.solids = [...loaded.solids, ...inTheWay(name)];
      // Nobody waits for them.
      void finds(name, room, this.#anisotropy).then((group) => { root.add(group); loaded.finds = true; this.updateShadows(); }, () => {});
    }
    if (name === 'office') {
      this.targetChair = part(buildTargetChair, place);
      root.add(this.targetChair);
      // Only the game shows the flood.
      if (this.page === 'game') {
        this.surge = new Surge(...(await loadBurst()));
        this.surge.update(99);
        root.add(this.surge.mesh, this.surge.spray, this.surge.mist, this.surge.cargo);
        this.swept = await Swept.load();
        this.swept.update(99, loaded.loose!);
      }
      loaded.doors = { meeting: meetingDoor(place), sorting: innerDoor(SORTING_DOOR, place) };
    }
    if (name === 'sorting') {
      this.sorter = new Sorter(model.anchors.signal);
      root.add(this.sorter.group);
      loaded.doors = { suite: innerDoor(SUITE_DOOR, place) };
    }
    if (name === 'dispatch') root.add((this.tubes = new Tubes(model.anchors.signal)).group);
    if (name === 'studio') root.add((this.press = new Press(model.anchors.signal, pictures.get('studioSheet')!)).group);
    if (name === 'canteen') root.add((this.flaps = new Flaps(model.anchors.signal, pictures.get('canteenBoard')!)).group);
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
      loaded.doors = { fire: door, dispatch: lowerDoor(DISPATCH.z, place), studio: lowerDoor(STUDIO.z, place), canteen: lowerDoor(CANTEEN.z, place), dispatchGate: gate(GATES.dispatch, place), studioGate: gate(GATES.studio, place) };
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
    if (model.outside) { this.outside = model.outside; this.outside.visible = false; this.#remember(this.outside); this.scene.add(this.outside); }
    this.#remember(root);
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
  show(...names: StageName[]) { for (const [name, s] of this.stages) s.root.visible = names.includes(name); this.#roof.visible = !names.includes('street'); if (this.#dust) this.#dust.visible = this.#roof.visible; if (this.outside) this.outside.visible = names.includes('office'); }
  #dust?: THREE.InstancedMesh;
  #drift = uniform(20);

  /** Lies on the ceilings and is never drawn. The ceilings alone touch the walls, and the bias of the sun map would let a line of sun through there. */
  #roof = new THREE.Group();

  /** Switches sky, sun and reflections to the place of a stage. */
  activate(name: StageName) {
    const stage = this.stages.get(name)!, outside = name === 'street', sun = outside ? STORM : OFFICE_SUN;
    this.current = stage;
    this.show(...(outside ? ['street' as const] : ['office' as const, 'stairs' as const]));
    this.scene.background = skyTexture(outside ? STORM : OFFICE_VIEW);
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
  shade(region: Region) { region = this.#seen ?? region; if (region !== this.#region) { this.#fitShadow(region); this.sun.shadow.needsUpdate = true; } }
  #fitShadow(name: Region) {
    this.#region = name;
    const outside = name === 'street', dir = new THREE.Vector3(...toWorld((outside ? STORM : OFFICE_SUN).dir)).normalize(), size = PRESETS[this.quality].shadow;
    const lower = LOWERS.includes(name as Lower) ? LOWER[name as Lower] : undefined;
    const box = lower ? new THREE.Box3(new THREE.Vector3(lower.x0 - 0.2, lower.z, -lower.y1 - 0.1), new THREE.Vector3(lower.x1 + 0.1, lower.z + lower.h + 0.05, -lower.y0 + 0.2)) : outside ? new THREE.Box3(new THREE.Vector3(-3, 0, -20), new THREE.Vector3(26, 9, 32)) : new THREE.Box3(new THREE.Vector3(name === 'suite' || name === 'sorting' ? -1 : -8.4, 0, { office: -15.2, sorting: -22.4, suite: -28.6, floor: -28.6 }[name as Exclude<Region, 'street' | Lower>]), new THREE.Vector3(7.3, 3, name === 'suite' ? -15 : name === 'sorting' ? -8.8 : 21.5));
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
    const { root, detail, loose } = this.stages.get(name)!, before = root.visible, culled: THREE.Object3D[] = [];
    let compiled: Promise<void>;
    root.visible = true;
    detail.all();
    loose?.all();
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
    const { renderer } = this, root = this.stages.get('street')!.root, inside: (THREE.Object3D | undefined)[] = [this.#roof, this.outside, ...[...this.stages.values()].filter((s) => s.name !== 'street').map((s) => s.root)];
    const scene = new THREE.Scene();
    // The objects stay children of the real scene; this one only lists them, in the same order.
    scene.children = this.scene.children.filter((o) => o !== this.#dust && !inside.includes(o));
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

  #seen?: Lower;
  #frustum = new THREE.Frustum();
  #matrix = new THREE.Matrix4();
  #doorway = new THREE.Box3();
  #corner = new THREE.Vector4();
  /** What the camera sees through the doorway on the landing at height `z`; nothing when the doorway is not in the picture. */
  #through(z: number): THREE.Frustum | undefined {
    const { x, y, w, h } = FIRE_DOOR, { min, max } = this.#doorway, m = this.#matrix.elements, c = this.#corner, lo = [1, 1], hi = [-1, -1];
    min.set(x - w / 2 - 0.1, z, -y - 0.1);
    max.set(x + w / 2 + 0.1, z + h + 0.1, 0.35 - y);
    if (!this.#frustum.intersectsBox(this.#doorway)) return undefined;
    for (let k = 0; k < 8; k++) {
      c.set(k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z, 1).applyMatrix4(this.#matrix);
      if (c.w < 0.05) return this.#frustum;
      for (const i of [0, 1]) { const v = c.getComponent(i) / c.w; lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); }
    }
    const row = (i: number) => new THREE.Vector4(m[i], m[4 + i], m[8 + i], m[12 + i]), ahead = row(3);
    const side = (i: number, sign: number, at: number) => { const p = row(i).addScaledVector(ahead, -at).multiplyScalar(sign); return new THREE.Plane().setComponents(p.x, p.y, p.z, p.w).normalize(); };
    const front = new THREE.Plane().setComponents(ahead.x, ahead.y, ahead.z, ahead.w).normalize();
    return new THREE.Frustum(side(0, 1, Math.max(lo[0], -1)), side(0, -1, Math.min(hi[0], 1)), side(1, 1, Math.max(lo[1], -1)), side(1, -1, Math.min(hi[1], 1)), front, front);
  }

  /** Still parts of the places with their bounds and the layers they belong to. */
  #still = new Map<THREE.Object3D, { mesh: THREE.Mesh; box: THREE.Box3; layers: number }[]>();
  #remember(group: THREE.Object3D) {
    group.updateMatrixWorld(true);
    this.#still.set(group, (group.children as THREE.Mesh[]).filter((o) => o.isMesh && !o.matrixAutoUpdate && !(o as THREE.InstancedMesh).isInstancedMesh).map((mesh) => {
      mesh.geometry.computeBoundingBox();
      return { mesh, box: mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld).expandByScalar(0.1), layers: mesh.layers.mask };
    }));
  }
  #cropped = new Set<THREE.Object3D>();
  /** Leaves out what lies beside the doorways, and with `low` the small things on the desks. `wet` keeps what the water may mirror. Without doorways everything is there again. */
  #crop(group: THREE.Object3D | undefined, views?: THREE.Frustum[], low = false, wet = false) {
    if (!group || (!views && !this.#cropped.has(group))) return;
    for (const { mesh, box, layers } of this.#still.get(group) ?? []) mesh.layers.mask = !views || (wet && layers === 1) || (!(low && layers === 1 << SMALL) && views.some((f) => f.intersectsBox(box))) ? layers : 1 << SHADE;
    if (views) this.#cropped.add(group); else this.#cropped.delete(group);
  }

  /**
   * Called once per frame, after the game has decided what else is drawn. Rooms, stairwell and office see each other only
   * through the doorways of the landings, so only what lies behind a doorway in the picture is drawn. The sun shines in the
   * room below that the eye is in or can look into. What lies beside the doorways still
   * shades the place when the map of the sun is drawn again. Returns the room that the eye is in.
   */
  below(camera: THREE.Camera): Lower | undefined {
    const eye = camera.position, [x, y, z] = [eye.x, -eye.z, eye.y], stairs = this.stages.get('stairs'), office = this.stages.get('office');
    const well = y <= FIRE_DOOR.y - 0.1 && x > WELL.x0 && x < WELL.x1 && y > WELL.y0;
    let here: Lower | undefined;
    const open: Lower[] = [];
    for (const name of LOWERS) {
      const room = LOWER[name], level = z - room.z;
      if (!this.stages.has(name)) continue;
      if (level > 0 && level < room.h && x > room.x0 && x < room.x1 && y > room.y0 - 0.1 && y < room.y1) here = name;
      else if (well && stairs!.doors[name].open > 0 && level > -0.4 && level < 4.2) open.push(name);
    }
    camera.updateMatrixWorld();
    this.#frustum.setFromProjectionMatrix(this.#matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
    // On the flight between the two open rooms the sun shines in the one that the picture shows.
    this.#seen = here ?? open.find((name) => this.#through(LOWER[name].z)) ?? open[0];
    if (this.#seen) this.shade(this.#seen);
    this.sun.shadow.camera.layers.mask = camera.layers.mask | (1 << SHADE);
    const all = this.sun.shadow.needsUpdate, outward: THREE.Frustum[] = [];
    const place = (stage: LoadedStage | undefined, visible: boolean, door?: number) => {
      if (!stage) return;
      const view = visible && door !== undefined ? this.#through(door) : undefined, shown = visible && (door === undefined || all || Boolean(view));
      if (shown && !stage.root.visible) stage.detail.look(eye);
      stage.root.visible = shown;
      // From the flights below the office the eye is lower than its desks.
      this.#crop(stage.root, shown && door !== undefined ? (view ? [view] : []) : undefined, stage === office && z < 0.7);
      if (view && stage !== stairs) outward.push(view);
    };
    for (const name of LOWERS) place(this.stages.get(name), name === here || open.includes(name), name === here ? undefined : LOWER[name].z);
    if (here) {
      for (const s of ['office', 'sorting', 'suite'] as const) place(this.stages.get(s), false);
      place(stairs, true, LOWER[here].z);
    } else {
      this.#crop(stairs?.root);
      // High water mirrors what the picture itself does not show.
      const wet = Boolean(this.water && this.water.level > WATER_LEVEL.low - 0.1);
      if (well && wet && office?.root.visible) {
        const view = this.#through(0);
        if (view) outward.push(view);
        this.#crop(office.root, outward, false, true);
      } else place(office, Boolean(office?.root.visible), well && !wet ? 0 : undefined);
    }
    if (this.outside) {
      this.outside.visible = Boolean(office?.root.visible || here || open.some((name) => this.stages.get(name)!.root.visible));
      this.#crop(this.outside, well ? outward : undefined);
    }
    return here;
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
    for (const s of this.stages.values()) if (s.root.visible && s.loose?.update(eye)) this.updateShadows();
    for (const s of this.stages.values()) if ((s.root.visible || (s.name === 'office' && this.outside?.visible)) && s.detail.look(eye)) this.updateShadows();
    if (this.#dirty && (dt < 1 / 40 || ++this.#skipped >= 4)) { this.sun.shadow.needsUpdate = true; this.#dirty = false; this.#skipped = 0; }
    for (const s of this.stages.values()) for (const d of Object.values(s.doors)) if (d.update(dt)) this.updateShadows();
    this.flaps?.update(dt);
    if (this.tubes?.update(dt) || this.press?.update(dt)) this.updateShadows();
    if (this.current?.name === 'street') this.storm?.update(dt, this.time, eye.x < 0.2);
  }
}

// ------------------------------------------------------------------ moving parts
const solidAt = (centre: V3, size: V3): Solid => ({ center: toWorld(centre), half: [size[0] / 2, size[2] / 2, size[1] / 2], yaw: 0 });

function meetingDoor(place: Place) {
  const { x, y, w } = MEETING_DOOR, group = part((b) => glassLeaf(b, w, 2.105), place);
  group.position.set(...toWorld([x - w / 2, y, 0]));
  return new Door(group, solidAt([x, y, 1], [w, 0.05, 2.1]), (o) => { group.rotation.y = o * 1.75; }, 1.9, 'glass');
}
/**
 * The folding arm of a door closer: two links between the closer on the leaf and a shoe on the frame. Places are
 * [x, y] in Blender axes, seen from the hinge of the closed leaf; `side` is the direction in which the leaf lies.
 */
function closer(group: THREE.Group, z: number, from: [number, number], shoe: [number, number], side: number, place: Place) {
  const main = part((b) => closerArm(b, 'main'), place), fore = part((b) => closerArm(b, 'fore'), place), { main: m, fore: f } = CLOSER;
  group.add(main, fore);
  return () => {
    const a = group.rotation.y, bx = shoe[0] * Math.cos(a) + shoe[1] * Math.sin(a), by = shoe[1] * Math.cos(a) - shoe[0] * Math.sin(a), dx = bx - from[0], dy = by - from[1], d = Math.min(Math.hypot(dx, dy), m + f - 1e-4);
    // The elbow always points away from the wall.
    const to = Math.atan2(dy, dx), bend = Math.acos(THREE.MathUtils.clamp((m * m + d * d - f * f) / (2 * m * d), -1, 1)) * side, ex = from[0] + m * Math.cos(to + bend), ey = from[1] + m * Math.sin(to + bend);
    main.position.set(...toWorld([...from, z]));
    main.rotation.y = to + bend;
    fore.position.set(...toWorld([ex, ey, z]));
    fore.rotation.y = Math.atan2(by - ey, bx - ex);
  };
}
/** The oak doors of rooms 3 and 4. */
function innerDoor({ x, y, w, h }: typeof SUITE_DOOR, place: Place) {
  const group = part((b) => oakLeaf(b, w, h), place), handle = part(oakLever, place), arm = closer(group, h - 0.034, [-0.17, 0.047], [-0.43, 0.13], -1, place);
  group.position.set(...toWorld([x + w / 2, y, 0]));
  handle.position.set(...toWorld([LEVER.x - w, 0, LEVER.z]));
  group.add(handle);
  // It swings into the room behind it, towards the window, and leaves the view free.
  return new Door(group, solidAt([x, y, 1], [w, 0.05, h]), (o, t) => { group.rotation.y = -o * 1.6; handle.rotation.z = -0.62 * lever(t); arm(); }, 2, 'wood');
}
function safeDoor(place: Place) {
  const { x, y, z, w, h } = SAFE, group = part((b) => {
    b.box('anthracite', [w / 2, 0, 0], [w + 0.03, 0.034, h + 0.03], { bevel: 0.005 });
    b.box('steel', [w / 2, -0.02, 0], [w - 0.05, 0.008, h - 0.05], { bevel: 0.003 });
    b.box('plastic', [w - 0.1, -0.026, 0.13], [0.1, 0.006, 0.05], { bevel: 0.002 });
    b.box('led', [w - 0.125, -0.03, 0.13], [0.018, 0.003, 0.018], { bevel: 0 });
  }, place);
  const wheel = part((b) => {
    b.cyl('chrome', [0, 0, 0], 0.055, 0.026, { segs: 36, rot: [Math.PI / 2, 0, 0] });
    for (let k = 0; k < 3; k++) { b.cyl('chrome', [0, -0.016, 0], 0.007, 0.17, { segs: 12, rot: [0, k * 1.0472, 0] }); for (const s of [-1, 1]) b.sphere('chrome', [s * 0.085 * Math.sin(k * 1.0472), -0.016, s * 0.085 * Math.cos(k * 1.0472)], 0.0115, [1, 1, 1], 14); }
  }, place);
  wheel.position.set(...toWorld([w / 2, -0.036, 0.02]));
  group.add(wheel);
  group.position.set(...toWorld([x - w / 2, y - 0.02, z]));
  // The wheel turns before the bolts let go.
  return new Door(group, solidAt([x, y, z], [w, 0.04, h]), (o, t) => { group.rotation.y = -Math.max(0, (o - 0.25) / 0.75) * 1.9; wheel.rotation.z = -2.6 * THREE.MathUtils.smootherstep(t, 0, 0.5); }, 2.3);
}
function fireDoor(place: Place) {
  const { x, y, w } = FIRE_DOOR, group = part(buildFireDoor, place), bar = part(buildPushBar, place), arm = closer(group, 2.074, [0.13, 0.05], [0.4, 0.15], 1, place);
  group.add(bar);
  group.position.set(...toWorld([x - w / 2 + 0.01, y - 0.04, 0]));
  return { bar, door: new Door(group, solidAt([x, y - 0.06, 1], [w, 0.12, 2.1]), (o) => { group.rotation.y = o * 1.68; arm(); }, 0.9, 'metal') };
}
/** The doors of the rooms below: like the fire door, without a pane. They swing into the room. */
function lowerDoor(z: number, place: Place) {
  const { x, y, w } = FIRE_DOOR, group = part((b) => buildFireDoor(b, false), place), bar = part(buildPushBar, place), arm = closer(group, 2.074, [0.13, 0.05], [0.4, 0.15], 1, place);
  group.add(bar);
  group.position.set(...toWorld([x - w / 2 + 0.01, y - 0.04, z]));
  return new Door(group, solidAt([x, y - 0.06, z + 1], [w, 0.12, 2.1]), (o, t) => { group.rotation.y = o * 1.6; bar.position.z = -0.03 * lever(t); arm(); }, 2.2, 'metal');
}
/** The grille disappears in its box: the tubes come closer together on the way up. */
function gate({ x, y, z, w, h }: typeof GATES.dispatch, place: Place) {
  const group = part((b) => buildGate(b, w, h), place);
  group.position.set(...toWorld([x, y, z + 2.55]));
  return new Door(group, solidAt([x, y, z + h / 2], [w, 0.08, h]), (o) => { group.scale.y = Math.max(0.01, 1 - o); group.visible = o < 0.995; }, 2.6);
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
