import * as THREE from 'three/webgpu';
import { train, type Model } from '@tumblewright/classifier';
import type { RunResult } from '@tumblewright/robot-sim';
import { PREVIEW, type Course } from '@tumblewright/robot-sim/course';
import { buildingKey, CANTEEN, FINDS, MODELS, cellCentre, DISPATCH, ENTRANCE, FIRE_DOOR, GATES, LOBBY_DOOR, LOBBY_EXIT, LOOSE, lowerAt, type Lower, MEETING, MEETING_DOOR, SORTING, SORTING_DOOR, STUDIO, SUITE, SUITE_DOOR, TARGET, toWorld, WATER_LEVEL, WELL, type Solid, type StageName, type V3, floodLevel } from '@tumblewright/scene';
import { drawBoard, drawCountdown, drawKeypad, desktopArt, drawRobotBoard, Picture } from '../engine/labels';
import { moving, PLACES, rooms } from '../engine/materials';
import { drawTill, guessRows, restRows } from '../engine/canteen-art';
import { drawCounter, drawLane, drawNightDesk } from '../engine/dispatch-art';
import { drawConsole, drawEye, drawInterlock, drawPhotos } from '../engine/parcel-art';
import { loadLoose } from '../engine/loose';
import { FLIGHT } from '../engine/papers';
import { part } from '../engine/parts';
import { drawBlank, drawPoster, drawStudio } from '../engine/poster-art';
import { CourseView, Robot } from '../engine/robot';
import { GRADES, type Post } from '../engine/post';
import { CameraRig, POSES, quadTransform, type Frame, type Pose } from '../engine/view';
import { Door } from '../engine/door';
import { WHO } from '../engine/people';
import type { World } from '../engine/world';
import type { Guess } from '../../../api/src/canteen.ts';
import { parts, t, time, type Key } from '../i18n';
import { qa } from '../qa';
import { refresh, send, serverNow, useSession } from '../session';
import { useSettings } from '../settings';
import { sound } from './audio';
import { Footprints } from './footprints';
import { EYE_HEIGHT, Player } from './player';
import { Prologue } from './prologue';
import { flights } from './route';
import { keep } from './found';
import { People } from './people';
import { Things } from './things';
import { PAGES } from './touch';
import { useGame, FREE, game, PROLOGUE, say, set, type Mode, type Prompt } from './store';

interface Interaction {
  stage: 'building' | 'street'; at: V3; reach: number; key?: 'E' | 'Q'; label: () => Key; detail?: Key; when?: () => boolean;
  /** Half angle in degrees within which the object counts as looked at. */
  cone?: number; act(): void;
  /** Where it is now, for what moves; three.js axes. */
  now?: () => THREE.Vector3 | undefined;
}
export interface ScreenRefs { monitor: HTMLElement | null; note: HTMLElement | null; standup: HTMLElement | null; tv: HTMLElement | null; sorter: HTMLElement | null; desk: HTMLElement | null; board: HTMLElement | null; dispatch: HTMLElement | null; studio: HTMLElement | null; canteen: HTMLElement | null }
interface Run { course: Course; result: RunResult; label: string }
export type Chapter = 'prologue' | 'office' | 'meeting' | 'sorting' | 'suite' | Lower | 'street';

const solved = () => useSession.getState().state!.solved;
const v3 = (p: V3) => new THREE.Vector3(...toWorld(p));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const back = ([x, y, z]: V3): V3 => [x, -z, y];
const DOORS: Record<'meeting' | 'sorting' | 'suite' | 'entrance' | 'lobby', V3> = { sorting: [SORTING_DOOR.x, SORTING_DOOR.y, 1.1], suite: [SUITE_DOOR.x, SUITE_DOOR.y, 1.1], meeting: [MEETING_DOOR.x, MEETING_DOOR.y, 1.1], entrance: [ENTRANCE.x, ENTRANCE.y, 1.1], lobby: LOBBY_DOOR };
/** Where the robot waits in rooms 3 and 4, out of the way. */
const WAITS: Record<'sorting' | 'suite', V3> = { sorting: [4.75, SORTING.y0 + 1.1, 0], suite: [5.1, SUITE.y0 + 1.5, 0] };
/** The rooms behind the landings of the stairwell: floor and entrance. */
const BELOW: Record<Lower, typeof DISPATCH> = { dispatch: DISPATCH, studio: STUDIO, canteen: CANTEEN }, LOWER: Lower[] = ['dispatch', 'studio', 'canteen'];
const doorOf = (name: Lower): V3 => [FIRE_DOOR.x, FIRE_DOOR.y, BELOW[name].z + 1.1], gateOf = (name: keyof typeof GATES): V3 => [GATES[name].x, GATES[name].y, GATES[name].z + 1.2];
const noGroup = () => new THREE.Group();

/** Connects the 3D world, the player and the server state: interactions, the robot's behaviour and stage changes. */
export class Director {
  world: World;
  post: Post;
  player = new Player();
  robot = new Robot();
  course = new CourseView(this.robot);
  prologue: Prologue;
  screens: ScreenRefs = { monitor: null, note: null, standup: null, tv: null, sorter: null, desk: null, board: null, dispatch: null, studio: null, canteen: null };
  /** Where the next objective is, for the marker or the compass; Blender axes. */
  camera?: THREE.PerspectiveCamera;
  width = 1;
  height = 1;
  #rig = new CameraRig();
  #interactions: Interaction[] = [];
  #target?: Interaction;
  #targetQ?: Interaction;
  /** Hangs in the safe until the report is filed and the player takes it. */
  #safeKey?: THREE.Group;
  /** Seconds since the report was filed: the papers rise, the big screen shows the page, the safe opens. */
  #show = -1;
  #countdown = '';
  #welcome = false;
  #papersRead = 0;
  #pass?: Picture;
  #path: V3[] = [];
  #escorting = false;
  #arrive?: () => void;
  /** Seconds that the hero has walked about without anything happening. */
  #calm = 0;
  #zoomPose?: Pose;
  #zoomWheel = 1;
  #drag = { x: 0, y: 0 };
  #rest?: { from: THREE.Vector3 };
  #streetTime = -1;
  #lastPass = false;
  #lastUnlock = false;
  #greeted = false;
  #runsStopped = false;
  #handOverStarted = false;
  /** The interlock of the sorting line has let go of the door to room 4. */
  #released = false;
  #lineStopped = false;
  #sortingSeen = false;
  /** Doors and grilles of the stairwell that have been opened. */
  opened = new Set<string>();
  #entered = new Set<Lower>();
  #cameFrom: Mode = 'walk';
  #prints: Footprints;
  /** Closes the lower flights until the water has run off. */
  #tide: Door;
  physics: Promise<void> = Promise.resolve();
  /** Chairs, mugs and everything else that is not screwed down. */
  things: Things;
  people: People;
  #stagesReady = new Set<string>(['building']);
  #lampYaw = 0;

  private constructor(world: World, post: Post) {
    this.world = world;
    this.post = post;
    this.#prints = new Footprints(world.scene);
    const gate: Solid = { center: toWorld([(WELL.x0 + FIRE_DOOR.x) / 2, WELL.y1 - 2.75, -0.2]), half: [1.1, 1.6, 0.1], yaw: 0 };
    this.#tide = new Door(noGroup(), gate, () => {});
    this.prologue = new Prologue(world, this.player, () => void this.#arrived());
    this.things = new Things(world, this.player);
    this.people = new People(world, this.player);
    this.player.onForce = () => this.things.carry(this.camera!);
    this.player.around = () => this.things.obstacles();
  }

  static async create(world: World, post: Post) {
    const d = new Director(world, post);
    d.#setup();
    d.player.onStep = (force) => d.#step(force);
    return d;
  }

  #setup() {
    const office = this.world.stages.get('office')!, stairs = this.world.stages.get('stairs')!, { root, anchors, pictures } = office;
    this.physics = Promise.all([loadLoose(), Player.ready()]).then(([{ table }]) => {
      this.player.addStage('building', [...office.solids, ...stairs.solids], [...Object.values(office.doors), ...Object.values(stairs.doors), this.#tide]);
      this.player.arm(table);
      this.things.room('office');
      this.things.room('stairs');
    });
    this.course.onCourse = (course) => this.player.setCourse(course);
    root.add(this.course.root);
    this.world.scene.add(this.robot.root);
    this.course.setCourse(PREVIEW, true);
    this.course.home();
    // The printed guest pass on the output tray.
    this.#pass = new Picture({ id: 'pass', position: [anchors.printer[0], anchors.printer[1] + 0.004, anchors.printer[2]], quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0.2)).toArray() as [number, number, number, number], size: [0.086, 0.054] }, { ppm: 5000, rough: 0.35, draw: drawPass });
    this.#pass.castShadow = true;
    root.add(this.#pass);
    this.#interact();
    this.#sync(true);
    pictures.get('whiteboardRobot')!.redraw((c, w, h) => drawRobotBoard(c, w, h, this.#boardHint()));
    Prologue.after(this.world, false);
  }
  get passCanvas() { return this.#pass!.canvas; }

  /** The street loads while the player is busy upstairs. */
  async background(report: (share: number) => void) {
    void sound.load('rooms').catch(() => {});
    await wait(6000);
    // The building works without them.
    await Promise.all([this.people.load(this.post), sound.loadPeople()]).catch(() => {});
    for (const [name, share] of [['sorting', 0.9], ['suite', 0.93], ['dispatch', 0.94], ['studio', 0.96], ['canteen', 0.98]] as const) { try { await this.#room(name); } catch { /* The door asks for it again. */ } report(share); }
    try { await this.#ensure('street'); } catch { /* Travel retries a failed download. */ }
    report(1);
    void this.world.refine().catch(() => {});
    // Its shaders follow when the player sits at a screen, where a dropped frame goes unnoticed.
    const idle = () => ['seat', 'tv', 'sorter', 'desk', ...LOWER].includes(game().mode);
    if (!idle()) await new Promise<void>((done) => { const stop = useGame.subscribe(() => { if (idle()) { stop(); done(); } }); });
    qa.mark('warm');
    if (!this.world.stages.has('street')) return;
    await this.world.warm(this.post);
    qa.mark('warm-done');
  }
  #rooms: Partial<Record<'sorting' | 'suite' | Lower, Promise<void>>> = {};
  /** Rooms 3 to 7 are part of the building; they arrive while the player is still in the office. */
  #room(name: 'sorting' | 'suite' | Lower): Promise<void> {
    const ready = (this.#rooms[name] ??= name === 'sorting' ? this.#loadSorting() : name === 'suite' ? this.#loadSuite() : this.#loadBelow(name));
    ready.catch(() => { if (this.#rooms[name] === ready) delete this.#rooms[name]; });
    return ready;
  }
  async #loadSorting() {
    await this.physics;
    const s = await this.world.load('sorting'), sorter = this.world.sorter!, eye = back(s.anchors.eye);
    this.player.extend('building', s.solids, [s.doors.suite]);
    this.things.room('sorting');
    this.#interactSorting(s.anchors);
    sorter.onSeen = (parcel, verdict, n) => { sound.play('beep', { at: eye }); this.#eye({ model: this.#lineModel!, parcel, words: [t(verdict.said === 'fragile' ? 'so.fragile' : 'so.sturdy'), t(verdict.right ? 'so.right' : 'so.wrong'), `${n} / ${useSession.getState().state!.sorting!.last!.run.length}`] }); };
    sorter.onPush = () => sound.play('pusher', { at: eye, rate: 0.95 + Math.random() * 0.1 });
    // A wrong parcel turns the lamp red for a moment; parcels land more than half a second apart.
    sorter.onLand = (at, right) => { sound.play('parcel', { at, rate: 0.92 + Math.random() * 0.16 }); if (right) return; sorter.signal('bad'); sound.bad(); setTimeout(() => { if (sorter.running) sorter.signal('run'); }, 700); };
    this.#syncSorting();
    await this.world.prepare('sorting', this.post);
  }
  async #loadSuite() {
    await this.#room('sorting');
    const s = await this.world.load('suite');
    this.player.extend('building', s.solids, []);
    this.things.room('suite');
    this.#safeKey = part(buildingKey, PLACES.suite);
    this.#safeKey.position.set(...s.anchors.safeKey);
    this.#safeKey.rotation.x = Math.PI / 2;
    this.#safeKey.scale.setScalar(1.5);
    s.root.add(this.#safeKey);
    this.#interactSuite(s.anchors);
    this.#syncSuite();
    await this.world.prepare('suite', this.post);
  }
  async #loadBelow(name: Lower) {
    await this.physics;
    const s = await this.world.load(name);
    this.player.extend('building', s.solids, []);
    this.things.room(name);
    this.#interactBelow(name, s.anchors);
    if (name === 'dispatch') {
      const tubes = this.world.tubes!, desk = back(s.anchors.console), stations = back(s.anchors.stations);
      tubes.onSend = () => sound.play('tubeRush', { at: desk, rate: 0.95 + Math.random() * 0.2 });
      tubes.onArrive = (i, ok) => {
        const { sent } = useSession.getState().state!.dispatch!.last!;
        this.#minutes += sent[i].saved;
        this.#counter(this.#minutes);
        sound.play(ok ? 'deskBell' : 'pusher', { at: stations, rate: 0.95 + Math.random() * 0.1 });
      };
    } else if (name === 'studio') { const at = back(s.anchors.printer); this.world.press!.onPass = () => sound.play('pusher', { at, gain: 0.5, rate: 1.25 + Math.random() * 0.1 }); }
    this.#syncBelow();
    await this.world.prepare(name, this.post);
  }
  async #ensure(name: StageName) {
    const s = await this.world.load(name);
    await Player.ready();
    if (!this.#stagesReady.has(name)) {
      this.player.addStage(name, s.solids, Object.values(s.doors));
      this.#stagesReady.add(name);
    }
    return s;
  }

  #boardHint() { const s = useSession.getState().state!; return s.hints.robot.texts.length >= 2 || Boolean(s.submission?.fixedSequence && !s.submission.passed); }

  /** The chapter that matches the progress on the server. */
  static chapter(): Chapter { const s = solved(); return !s.prologue ? 'prologue' : s.key ? (s.studio ? 'canteen' : s.dispatch ? 'studio' : 'dispatch') : s.sorting ? 'suite' : s.robot ? 'sorting' : s.door ? 'meeting' : 'office'; }

  /** Places the player at the beginning of a chapter. */
  async spawn(chapter: Chapter = Director.chapter()) {
    const s = solved(), put = (at: V3, yaw: number) => this.player.enter('building', v3(at), yaw);
    this.player.eye = EYE_HEIGHT;
    this.#streetTime = -1;
    this.#over = false;
    this.#handOverStarted = s.robot;
    this.#released = s.sorting;
    this.#welcome = s.report;
    this.opened.clear();
    this.#entered.clear();
    this.things.reset();
    this.people.leave();
    this.#robotFloor = undefined;
    set({ mode: 'walk', subtitle: undefined, hasKey: false, unlockedEntrance: false, place: 'office', soaked: 0, voicemail: -1, prompts: [] });
    if (chapter === 'street') {
      try { await this.#travel('street', [LOBBY_DOOR[0] + 0.7, LOBBY_DOOR[1], 0.02], -Math.PI / 2); } catch (e) { this.#toTitle(e as Error); return; }
      this.#enterLobby();
      return;
    }
    if (this.world.current!.name === 'street') this.world.activate('office');
    const { meeting, sorting } = this.world.stages.get('office')!.doors;
    // A door that stands open needs its room behind it.
    if (s.robot) {
      set({ fade: 1 });
      try { await this.#room(s.sorting ? 'suite' : 'sorting'); } catch (e) { this.#toTitle(e as Error); return; }
      set({ fade: 0 });
    }
    for (const id of ['dispatch', 'dispatchGate', 'studio', 'studioGate', 'canteen']) this.world.stages.get('stairs')!.doors[id].set(false, true);
    if (s.key) { set({ fade: 1 }); try { await this.#openBelow(true); } catch (e) { this.#toTitle(e as Error); return; } set({ fade: 0 }); }
    meeting.set(s.door, true);
    sorting.set(s.robot, true);
    this.world.stages.get('sorting')?.doors.suite.set(s.sorting, true);
    this.#tide.set(s.key, true);
    sound.ring(false);
    if (chapter === 'prologue') { this.player.enter('building', v3([0, -13.5, 0]), 0); this.prologue = new Prologue(this.world, this.player, () => void this.#arrived()); this.onPrologue?.(); this.prologue.start(); return; }
    await this.physics;
    Prologue.after(this.world, s.key);
    sound.ambience('office');
    if (s.robot) {
      this.course.setCourse({ id: 'empty', obstacles: [] }, true);
      this.robot.place(...WAITS[s.sorting ? 'suite' : 'sorting'], 0.5);
      this.robot.show('happy', t('face.luck'));
      this.#syncSorting();
      this.#syncSuite();
      set({ hasKey: s.key });
      if (s.key && !LOWER.includes(chapter as Lower)) void this.#escort();
    }
    if (s.key && (chapter === 'dispatch' || (chapter === 'studio' && s.dispatch) || (chapter === 'canteen' && s.studio))) {
      put([FIRE_DOOR.x, FIRE_DOOR.y + 0.8, BELOW[chapter].z], -0.62);
      this.player.pitch = -0.06;
      set({ place: chapter });
      sound.ambience(chapter);
      this.#robotTo(chapter);
      this.#enterBelow(chapter);
    } else if (s.sorting && chapter === 'suite') {
      put([SUITE_DOOR.x - 0.05, SUITE.y0 + 0.55, 0], 0.62);
      this.player.pitch = -0.1;
      set({ place: 'suite' });
      sound.ambience('suite');
    } else if (s.robot && chapter === 'sorting') {
      put([SORTING_DOOR.x - 0.05, SORTING.y0 + 0.5, 0], 0.72);
      this.player.pitch = -0.08;
      set({ place: 'sorting' });
      sound.ambience('sorting');
      this.#enterSorting();
    } else if (s.door) put([MEETING.x + 0.7, MEETING.y + 0.9, 0], -0.9);
    else if (s.unlock) put([3.4, -3.7, 0], -0.5);
    else { put([0.25, -9.2, 0], -0.52); set({ soaked: 120 }); }
    if (!s.voicemail && !s.unlock) this.#ring();
  }
  /** A room did not arrive: the title tells why, and Continue tries again. */
  #toTitle({ message }: Error) {
    if (document.pointerLockElement) document.exitPointerLock();
    set({ fade: 0, started: false, menu: 'title', error: message });
  }
  #ring() { sound.ring(true, back(this.world.stages.get('office')!.anchors.phone)); }
  onPrologue?: () => void;

  /** The flood has washed the player into the office. */
  async #arrived() {
    await this.physics;
    this.player.enter('building', v3([0.25, -8.4, 0]), -0.49);
    this.player.pitch = -0.09;
    set({ mode: 'walk', place: 'office', soaked: 120, subtitle: undefined });
    sound.ambience('office');
    void send('/prologue').catch(() => {});
    this.#lead();
    setTimeout(() => { if (solved().voicemail) return; this.#ring(); if (game().mode === 'walk') say('say.washed', 'say.phoneRings'); }, 1600);
  }

  // ---------------------------------------------------------------- server state -> world
  #sync(first = false) {
    const { solved: s } = useSession.getState().state!, office = this.world.stages.get('office')!;
    if (s.unlock !== this.#lastUnlock) { this.#lastUnlock = s.unlock; office.pictures.get('lockscreen')!.redraw(s.unlock ? desktopArt : undefined); }
    const printed = s.badge && !s.badgePicked;
    if (printed && !this.#lastPass && !first) { sound.printer(back(office.anchors.printer)); setTimeout(() => { if (FREE.includes(game().mode)) say('say.printing'); }, 500); }
    this.#lastPass = printed;
    this.#pass!.visible = printed;
  }
  /** Photos, console and interlock of room 3. */
  #syncSorting() {
    const s = this.world.stages.get('sorting'), { solved: { sorting: open }, sorting } = useSession.getState().state!;
    if (!s) return;
    s.pictures.get('photos')!.redraw((c, w, h) => drawPhotos(c, w, h, sorting?.photos ?? []));
    s.pictures.get('sorter')!.redraw((c, w, h) => drawConsole(c, w, h, sorting?.photos));
    s.pictures.get('interlock')!.redraw((c, w, h) => drawInterlock(c, w, h, open ? [t('so.open'), t('so.openLine')] : [t('so.locked'), t('so.lockedLine')], open));
    if (!this.world.sorter!.running) this.world.sorter!.signal(open ? 'ok' : 'off');
  }
  #lineModel?: Model;
  #eye(now?: Parameters<typeof drawEye>[3]) { this.world.stages.get('sorting')!.pictures.get('eye')!.redraw((c, w, h) => drawEye(c, w, h, now)); }
  /** Papers, screens and safe of room 4, as the server knows them. */
  #syncSuite() {
    const suite = this.world.stages.get('suite'), { solved: s, briefing } = useSession.getState().state!;
    if (!suite || this.#show >= 0) return;
    if (this.world.papers!.sorted !== s.report) this.world.papers!.settle(s.report);
    suite.pictures.get('board')!.redraw((c, w, h) => drawBoard(c, w, h, briefing));
    suite.doors.safe.set(s.report, true);
    this.#safeKey!.visible = !s.key;
    this.world.updateShadows();
  }
  stateChanged() {
    this.#sync();
    this.#syncSuite();
    if (!['tubes', 'press', 'flap'].includes(game().mode)) this.#syncBelow();
    this.world.stages.get('office')!.pictures.get('whiteboardRobot')!.redraw((c, w, h) => drawRobotBoard(c, w, h, this.#boardHint()));
    // At the display and at the console the runs are shown first; leaving them leads on as well.
    const { started, mode } = game();
    if (!started) return;
    // The code may have been typed on another device.
    if (solved().door) this.world.stages.get('office')!.doors.meeting.set(true);
    if (!['sorter', 'line'].includes(mode)) this.#syncSorting();
    if (!['tv', 'watch', 'sorter', 'line', 'cutscene', ...PROLOGUE].includes(mode)) this.#lead();
    // At a console the result is shown first; stepping back opens the way.
    if (!['dispatch', 'tubes', 'studio', 'press', 'canteen', 'flap', 'cutscene', ...PROLOGUE].includes(mode)) void this.#openBelow().catch(() => {});
  }
  /** Goes on to the last room that the server has opened. */
  #lead() { if (solved().sorting) void this.#release(); else if (solved().robot) void this.#handOver(); }

  // ---------------------------------------------------------------- interactions
  #interact() {
    const a = this.world.stages.get('office')!.anchors, add = (i: Omit<Interaction, 'stage'> & { stage?: 'street' }) => this.#interactions.push({ stage: 'building', ...i });
    add({ at: back(a.phone), reach: 2, label: () => 'act.voicemail', act: () => this.playVoicemail() });
    add({ at: back(a.entranceDoor), reach: 1.7, label: () => 'act.entranceLocked', act: () => { sound.locked(back(a.entranceDoor)); say('say.locked'); } });
    add({ at: [TARGET.x, TARGET.monitorY, 1.06], reach: 1.9, cone: 30, label: () => 'act.sit', detail: 'act.sitDetail', act: () => this.sit() });
    add({ at: back(a.note), reach: 2, key: 'Q', cone: 24, label: () => 'act.inspect', detail: 'act.note', act: () => { sound.paper(); this.setMode('note'); } });
    for (const [id, from] of [['decoy0', -6], ['decoy1', -1.5], ['decoy2', 3]] as const) {
      const p = back(a[id]), south = p[1] < from;
      add({ at: p, reach: 2, key: 'Q', label: () => 'act.inspect', detail: 'act.note', act: () => this.#zoom({ at: [p[0], p[1] + (south ? -0.24 : 0.24), p[2] + 0.02], look: p, fov: 28 }, 'decoy') });
    }
    add({ at: back(a.coffee), reach: 1.7, label: () => 'act.coffee', act: () => { sound.coffee(back(a.coffee)); say('say.coffee'); } });
    add({ at: back(a.notebook), reach: 1.8, label: () => 'act.notebook', act: () => { sound.paper(); keep('notebook'); say('say.notebook'); } });
    add({ at: back(a.locker), reach: 1.8, key: 'Q', label: () => 'act.locker', act: () => { sound.latch(back(a.locker)); keep('locker'); const p = back(a.locker); this.#zoom({ at: [p[0] + 0.42, p[1], p[2] + 0.02], look: [p[0], p[1], p[2] + 0.02], fov: 46 }); } });
    add({ at: back(a.printer), reach: 1.9, label: () => (this.#lastPass ? 'act.pass' : 'act.printer'), act: () => void this.#printer() });
    for (const [id, eye] of [['sofa', 1.15], ['stool', 1.45]] as const) add({ at: back(a[id]), reach: 1.7, label: () => 'act.sit', act: () => this.#sitDown(back(a[id]), eye) });
    add({ at: back(a.keypad), reach: 1.6, cone: 26, label: () => 'act.keypad', when: () => !solved().door, act: () => this.setMode('keypad') });
    add({ at: back(a.tv), reach: 3.6, cone: 22, label: () => 'act.tv', when: () => solved().door && !solved().robot, act: () => this.setMode('tv') });
    add({ at: back(a.whiteboard), reach: 3, key: 'Q', cone: 26, label: () => 'act.inspect', detail: 'act.whiteboard', act: () => { const p = back(a.whiteboard); this.#zoom({ at: [p[0] + 1.35, p[1], p[2]], look: p, fov: 52 }); } });
    add({ at: [0, 0, 0], reach: 1.7, cone: 34, label: () => 'act.robot', now: () => this.robot.root.position.clone().setY(this.robot.root.position.y + 0.5), when: () => !this.course.running, act: () => this.#robotUse() });
    for (const who of WHO) add({ at: [0, 0, 0], reach: 2.6, cone: 22, label: () => 'act.talk', detail: `who.${who}`, now: () => this.people.head(who), act: () => this.people.talk(who) });
    for (const { id, model, stage, at: [x, y, z] } of FINDS) if (id) {
      const [w, h, d] = MODELS[model], at: V3 = [x, y, z + h / 2], far = Math.max(w, h, d) * 1.5 + 0.22;
      add({ at, reach: 2.1, key: 'Q', cone: 17, label: () => 'act.read', detail: `found.${id}` as Key, when: () => Boolean(this.world.stages.get(stage)?.finds), act: () => {
        const eye = this.camera!.position, away = new THREE.Vector2(eye.x - x, -eye.z - y).normalize().multiplyScalar(far * 0.72);
        sound.paper();
        if (keep(id)) sound.item();
        set({ reading: id });
        this.#zoom({ at: [x + away.x, y + away.y, at[2] + far * 0.7], look: at, fov: 40 }, 'found');
      } });
    }
    add({ at: back(a.sortingDoor), reach: 1.7, label: () => 'act.entranceLocked', when: () => !this.#handOverStarted, act: () => { if (solved().robot) { this.#lead(); return; } sound.locked(DOORS.sorting); say('say.sortingLocked'); } });
    add({ at: [(WELL.x0 + FIRE_DOOR.x) / 2, WELL.y1 - 2.9, -0.2], reach: 2, cone: 40, label: () => 'act.water', when: () => this.#tide.target === 0, act: () => { sound.splash(0.4); say('say.water'); } });
    for (const name of LOWER) {
      const shut = (id: string) => () => solved().key && !this.opened.has(id);
      if (name !== 'canteen') add({ at: gateOf(name), reach: 1.9, cone: 40, label: () => 'act.gate', when: shut(`${name}Gate`), act: () => { void this.#openBelow().catch(() => this.#failed()); if (!solved()[name]) { sound.locked(gateOf(name)); say(name === 'dispatch' ? 'say.gate5' : 'say.gate6'); } } });
      add({ at: doorOf(name), reach: 1.7, label: () => 'act.entranceLocked', when: shut(name), act: () => { sound.locked(doorOf(name)); void this.#openBelow().catch(() => this.#failed()); } });
    }
    add({ stage: 'street', at: [ENTRANCE.x, ENTRANCE.y, 1.2], reach: 2.2, cone: 35, label: () => 'act.unlockDoor', when: () => !game().unlockedEntrance, act: () => void this.#leave() });
  }
  #interactSorting(a: Record<string, V3>) {
    const add = (i: Omit<Interaction, 'stage'>) => this.#interactions.push({ stage: 'building', ...i }), inside = () => game().place === 'sorting', photos = back(a.photos), posters = back(a.posters);
    add({ at: back(a.sorter), reach: 2.2, cone: 30, label: () => 'act.sorter', detail: 'act.sorterDetail', when: inside, act: () => this.setMode('sorter') });
    add({ at: photos, reach: 3, key: 'Q', cone: 26, label: () => 'act.inspect', detail: 'act.photos', when: inside, act: () => this.#zoom({ at: [photos[0] + 1.75, photos[1], photos[2]], look: photos, fov: 50 }) });
    add({ at: posters, reach: 3, key: 'Q', cone: 24, label: () => 'act.inspect', detail: 'act.posters', when: inside, act: () => this.#zoom({ at: [posters[0], posters[1] - 1.5, posters[2]], look: posters, fov: 48 }) });
    add({ at: back(a.suiteDoor), reach: 1.7, label: () => 'act.entranceLocked', when: () => inside() && !this.#released, act: () => { if (solved().sorting) { this.#lead(); return; } sound.locked(DOORS.suite); say('say.suiteLocked'); } });
  }
  #interactSuite(a: Record<string, V3>) {
    const add = (i: Omit<Interaction, 'stage'>) => this.#interactions.push({ stage: 'building', ...i }), inside = () => game().place === 'suite';
    add({ at: back(a.briefing), reach: 2.1, cone: 30, label: () => 'act.desk', detail: 'act.deskDetail', when: inside, act: () => this.setMode('desk') });
    add({ at: back(a.board), reach: 4.2, cone: 20, label: () => 'act.board', when: () => inside() && solved().report, act: () => this.setMode('board') });
    add({ at: back(a.safe), reach: 2, cone: 26, label: () => (solved().report && !game().hasKey ? 'act.key' : 'act.safe'), when: () => inside() && !game().hasKey, act: () => { if (solved().report) void this.#pickupKey(); else { sound.locked(back(a.safe)); say('say.safe'); } } });
    const papers: Key[] = ['say.paper1', 'say.paper2', 'say.paper3'];
    for (const at of [[4.6, SUITE.y0 + 2, 0.1], [1.1, SUITE.y0 + 4, 0.1], [5.62, SUITE.y0 + 5, 0.75]] as V3[]) add({ at, reach: 2, key: 'Q', cone: 26, label: () => 'act.papers', when: () => inside() && !solved().report, act: () => { sound.paper(); say(papers[this.#papersRead++ % papers.length]); } });
  }
  #interactBelow(name: Lower, a: Record<string, V3>) {
    const add = (i: Omit<Interaction, 'stage'>) => this.#interactions.push({ stage: 'building', ...i }), inside = () => game().place === name;
    add({ at: back(a.console), reach: 2.2, cone: 30, label: () => `act.${name}`, detail: `act.${name}Detail`, when: inside, act: () => this.setMode(name) });
    if (name === 'dispatch') { const at = back(a.stations); add({ at, reach: 3.6, key: 'Q', cone: 24, label: () => 'act.inspect', detail: 'act.stations', when: inside, act: () => this.#zoom({ at: [at[0], at[1] - 2.3, at[2] + 0.35], look: [at[0], at[1], at[2] + 0.1], fov: 58 }) }); }
    else if (name === 'canteen') {
      const at = back(a.menu), exit: V3 = [LOBBY_EXIT.x, LOBBY_EXIT.y, CANTEEN.z + 1.1];
      add({ at, reach: 3.4, key: 'Q', cone: 26, label: () => 'act.inspect', detail: 'act.menu', when: inside, act: () => this.#zoom({ at: [at[0] + 0.72, at[1], at[2]], look: at, fov: 72 }) });
      add({ at: exit, reach: 1.9, cone: 34, label: () => (solved().canteen ? 'act.lobby' : 'act.entranceLocked'), when: inside, act: () => { if (solved().canteen) void this.#lobby(); else { sound.locked(exit); say('say.lobbyLocked'); } } });
    } else { const at = back(a.posters); add({ at, reach: 3.8, key: 'Q', cone: 26, label: () => (useSession.getState().state!.studio?.commissions[0].done ? 'act.wall' : 'act.frames'), when: inside, act: () => this.#zoom({ at: [at[0], at[1] - 2.35, at[2]], look: at, fov: 54 }) }); }
  }
  playVoicemail() {
    if (game().voicemail >= 0) return;
    sound.ring(false);
    sound.handset();
    set({ voicemail: 0 });
    setTimeout(() => say('say.voicemail1', 'say.voicemail2'), 900);
    if (!solved().voicemail) void send('/voicemail').catch(() => {});
  }

  #pick(camera: THREE.Camera) {
    const dir = camera.getWorldDirection(new THREE.Vector3()), stage = this.world.current!.name === 'street' ? 'street' : 'building', to = new THREE.Vector3();
    const best: Record<'E' | 'Q', [Interaction, number] | undefined> = { E: undefined, Q: undefined };
    for (const i of this.#interactions) {
      if (i.stage !== stage || (i.when && !i.when())) continue;
      const now = i.now ? i.now() : v3(i.at);
      if (!now) continue;
      to.copy(now);
      to.sub(camera.position);
      const distance = to.length(), angle = THREE.MathUtils.radToDeg(dir.angleTo(to));
      if (distance > i.reach || angle > (i.cone ?? 20)) continue;
      const score = angle + distance * 4, key = i.key ?? 'E';
      if (!best[key] || score < best[key]![1]) best[key] = [i, score];
    }
    this.#target = best.E?.[0];
    this.#targetQ = best.Q?.[0];
    const prompts: Prompt[] = [];
    for (const [key, b] of Object.entries(best) as ['E' | 'Q', [Interaction, number] | undefined][]) if (b) prompts.push({ key, label: b[0].label(), detail: b[0].detail });
    this.things.look(camera);
    const { held, target } = this.things, large = target && LOOSE[target.kind].drag;
    if (held) prompts.push({ key: 'G', label: large ? 'act.letGo' : 'act.putDown' }, { key: 'R', label: large ? 'act.shove' : 'act.throw' });
    else if (target) { prompts.push({ key: 'G', label: large ? 'act.grab' : 'act.pickUp' }); if (large && prompts.length < 2) prompts.push({ key: 'R', label: 'act.shove' }); }
    if (JSON.stringify(prompts) !== JSON.stringify(game().prompts)) set({ prompts });
  }

  /** Walks to the current goal. Returns false when there is no way. */
  guide(at: V3): boolean {
    const p = this.player.position;
    if (game().place !== 'stairs' || at[2] > 0) return this.player.walkTo(v3(at));
    const down = flights([p.x, -p.z, p.y], at[2] - 1.7);
    this.player.follow([...down, [at[0], at[1]]], v3(at));
    return true;
  }
  use(key: 'E' | 'Q') {
    const { mode } = game();
    if (mode === 'rest' && key === 'E') this.#standUp();
    else if (PAGES.includes(mode) && key === 'E') this.setMode('walk');
    else if (mode === 'zoom' || mode === 'note') { if (this.#cameFrom === 'seat') this.setMode('seat'); else this.setMode('walk'); }
    else if (mode === 'walk') (key === 'E' ? this.#target : this.#targetQ)?.act();
  }

  /** Picks up or puts down what is not screwed down; `hard` throws it, or gives it a shove. */
  handle(hard: boolean) { if (game().mode === 'walk') { if (hard) this.things.hurl(this.camera!); else this.things.use(); } }

  setMode(mode: Mode) {
    const before = game().mode;
    if (mode === 'note' || mode === 'zoom') this.#cameFrom = before;
    this.#zoomWheel = 1;
    this.#drag = { x: 0, y: 0 };
    this.player.keys.clear();
    this.player.stop();
    if ((mode === 'seat' || mode === 'desk') && before === 'walk') sound.chair();
    const { directorChair } = this.world, atDesk = mode === 'desk' || mode === 'reveal' || mode === 'board';
    if (directorChair && directorChair.visible === atDesk) { directorChair.visible = !atDesk; this.world.updateShadows(); }
    const chair = this.world.targetChair!, seated = mode === 'seat' || (mode === 'note' && before === 'seat');
    if (chair.visible === seated) { chair.visible = !seated; this.world.updateShadows(); }
    if (before === 'walk' && mode !== 'walk') { this.things.drop(); this.#rig.start(this.camera!); }
    if (mode === 'walk' && before !== 'walk') this.player.glideFrom(this.camera!);
    set({ mode, prompts: [], inspected: mode === 'note' ? 'note' : mode === 'zoom' ? game().inspected : undefined });
    if (mode !== 'walk' && mode !== 'rest' && document.pointerLockElement) document.exitPointerLock();
    if (mode === 'walk' && ['tv', 'sorter'].includes(before)) this.#lead();
    if (mode === 'walk' && LOWER.includes(before as Lower)) { this.#syncBelow(); void this.#openBelow().catch(() => this.#failed()); }
  }
  sit() { this.setMode('seat'); }
  #zoom(pose: Pose, what: 'decoy' | 'object' | 'found' = 'object') { this.#zoomPose = pose; set({ inspected: what }); this.setMode('zoom'); }
  wheel(delta: number) { this.#zoomWheel = THREE.MathUtils.clamp(this.#zoomWheel + delta * 0.0008, 0.6, 1.5); }
  /** Looks around the inspected object within narrow limits. */
  drag(dx: number, dy: number) { this.#drag.x = THREE.MathUtils.clamp(this.#drag.x - dx * 0.0016, -0.5, 0.5); this.#drag.y = THREE.MathUtils.clamp(this.#drag.y + dy * 0.0016, -0.4, 0.4); }

  #sitDown(at: V3, eye: number) {
    this.things.drop();
    this.#rest = { from: this.player.position.clone() };
    this.player.glideFrom(this.camera!);
    this.player.position.copy(v3([at[0], at[1], 0]));
    this.player.eye = eye;
    this.player.stop();
    sound.chair();
    set({ mode: 'rest' });
    if (eye < 1.3) say('say.sofa');
  }
  #standUp() { sound.chair(); this.player.eye = EYE_HEIGHT; this.player.moveTo(this.#rest!.from); this.player.glideFrom(this.camera!); set({ mode: 'walk' }); }

  onItem?: (item: 'pass' | 'key' | 'pin') => void;
  /** Something could not be fetched or saved: the player hears it, reads why, and can do the same thing again. */
  #failed() { sound.bad(); say('say.offline'); }
  /** A room that is still on its way is announced, so that a closed door does not look like a fault. */
  async #patient(room: Promise<void>) {
    const id = setTimeout(() => set({ watching: t('hud.opening') }), 1200);
    try { await room; } finally { clearTimeout(id); if (game().watching === t('hud.opening')) set({ watching: '' }); }
  }
  async #printer() {
    if (!this.#lastPass) { say('say.printerEmpty'); return; }
    sound.paper();
    try { await send('/badge/pickup'); } catch { this.#failed(); return; }
    this.onItem?.('pass');
    say('say.pass');
  }

  /** Result of the keypad; the server decides. */
  async enterPin(pin: string): Promise<boolean> {
    const pad = this.world.stages.get('office')!.pictures.get('keypad')!, light = (l: 'ok' | 'bad' | 'idle', text?: string) => pad.redraw((c, w, h) => drawKeypad(c, w, h, l, text)), known = solved().pin;
    const r = await send<{ pinOk: boolean; badgeOk: boolean; locked: boolean }>('/door', { pin });
    if (r.pinOk && !known) this.onItem?.('pin');
    if (!r.pinOk) { sound.bad(); light('bad', r.locked ? 'WAIT 30 S' : 'WRONG PIN'); setTimeout(() => light('idle'), 1800); say(r.locked ? 'say.doorWait' : 'say.badPin'); return false; }
    if (!r.badgeOk) { sound.ok(); light('idle', 'HOLD PASS'); setTimeout(() => sound.bad(), 600); say('say.needPass'); this.setMode('walk'); return true; }
    sound.ok();
    sound.latch(DOORS.meeting);
    light('ok', 'OPEN');
    say('say.doorOpen');
    this.setMode('walk');
    this.world.stages.get('office')!.doors.meeting.set(true);
    sound.door('glass', DOORS.meeting);
    return true;
  }

  /** Click-to-move for players who get motion sick. */
  teleport() {
    const to = this.player.floorTarget(this.camera!);
    if (!to) return;
    set({ fade: 0.85 });
    setTimeout(() => { this.player.moveTo(to); set({ fade: 0 }); }, 130);
  }

  // ---------------------------------------------------------------- robot runs
  async playRuns(payload: string, kind: 'test' | 'submission') {
    let runs: Run[];
    try { runs = JSON.parse(payload); } catch { return; }
    if (!Array.isArray(runs) || !runs.length || runs.length > 4) return;
    this.#runsStopped = false;
    this.setMode('watch');
    for (const { course, result, label } of runs) {
      if (this.#runsStopped) break;
      set({ watching: label });
      this.course.speed = kind === 'submission' ? 3 : 1.6;
      if (!(await this.course.play(course, result, label)) || this.#runsStopped) break;
      sound.robot(result.outcome === 'goal' ? 'goal' : 'crash');
      await wait(result.outcome === 'goal' ? 900 : 1700);
    }
    set({ watching: '' });
    await refresh();
    if (kind === 'submission' && solved().robot) { this.#lead(); return; }
    this.course.setCourse(PREVIEW);
    this.course.home();
    this.robot.show('wait', t('face.wait'));
    if (game().mode === 'watch') this.setMode('tv');
  }
  skip() { this.#runsStopped = true; this.course.stop(); }

  /** The exam as the player sees it: a few of its parcels run through the machine. */
  async playLine() {
    await refresh();
    const { sorting } = useSession.getState().state!, sorter = this.world.sorter!, run = sorting?.last?.run;
    if (!run || game().mode !== 'sorter') return;
    this.#lineModel = train(sorting.photos);
    this.#lineStopped = false;
    this.setMode('line');
    set({ watching: t('so.watching') });
    const motor = sound.loop('belt', { at: back(this.world.stages.get('sorting')!.anchors.eye) }, 0.6);
    await wait(700);
    sorter.speed = 1.5;
    if (!this.#lineStopped) await sorter.play(run, this.#lineModel);
    motor.stop(0.8);
    const passed = solved().sorting;
    sorter.signal(passed ? 'ok' : 'bad');
    if (!this.#lineStopped) await wait(900);
    set({ watching: '' });
    this.#eye();
    this.#syncSorting();
    if (passed) void this.#release(); else this.setMode('sorter');
  }
  skipLine() { this.#lineStopped = true; this.world.sorter!.stop(); }

  #enterSorting() {
    if (this.#sortingSeen || solved().sorting) return;
    this.#sortingSeen = true;
    if (!useSession.getState().state!.sorting) void send('/sorting/start').catch(() => {});
    say('say.sorting', 'say.robotSorting');
  }
  /** The machine sorts without a mistake: the interlock opens the door of the director. */
  async #release() {
    if (this.#released) return;
    this.#released = true;
    const suite = this.#room('suite');
    try { await this.#patient(this.#room('sorting')); } catch { this.#released = false; this.#failed(); return; }
    // Solved on another device: the robot may still stand in Meeting 2, or be on its way to the door.
    if (-this.robot.root.position.z < SORTING.y0) {
      this.#handOverStarted = this.#runsStopped = true;
      this.course.stop();
      this.course.setCourse({ id: 'empty', obstacles: [] }, true);
      this.robot.place(...WAITS.sorting, 0.5);
    }
    this.world.stages.get('office')!.doors.sorting.set(true);
    this.#syncSorting();
    // From here the green lamp and the door are in view.
    this.player.enter('building', v3([4.95, SORTING.y0 + 1.9, 0]), -0.5);
    this.player.pitch = -0.04;
    this.setMode('walk');
    sound.ok();
    try { await this.#patient(suite); } catch { this.#released = false; this.#failed(); return; }
    await wait(500);
    sound.unlock(DOORS.suite);
    this.world.stages.get('sorting')!.doors.suite.set(true);
    sound.door('wood', DOORS.suite);
    say('say.robotSuite');
    await wait(900);
    this.robot.show('happy', t('face.way'));
    await this.#drive([[SORTING_DOOR.x, SORTING.y0 + 1.6, 0], [SUITE_DOOR.x, SUITE.y0 + 0.9, 0], WAITS.suite], 1.2);
    this.robot.show('wait', t('face.you'));
  }

  /** The furniture makes room, and the robot opens the door to room 3. */
  async #handOver() {
    if (this.#handOverStarted) return;
    this.#handOverStarted = true;
    this.#runsStopped = true;
    this.course.stop();
    const room = this.#room('sorting');
    this.course.setCourse({ id: 'empty', obstacles: [] });
    this.robot.show('happy', t('face.way'));
    // Continue in the middle of the room, with a free view of the robot and the door.
    this.player.enter('building', v3([3.4, MEETING.y + 2.1, 0]), -0.62);
    this.player.pitch = -0.08;
    this.setMode('walk');
    await this.#drive([cellCentre(9, 5), [SORTING_DOOR.x, 14.1, 0]], 1.3);
    sound.robot('goal', this.#robotAt());
    try { await this.#patient(room); } catch { this.#handOverStarted = false; this.#failed(); return; }
    if (this.#released) return;
    sound.unlock(DOORS.sorting);
    await wait(500);
    this.world.shade('floor');
    this.world.stages.get('office')!.doors.sorting.set(true);
    sound.door('wood', DOORS.sorting);
    say('say.robotDoor');
    await wait(1500);
    if (this.#released) return;
    await this.#drive([[SORTING_DOOR.x, SORTING.y0 + 0.9, 0], WAITS.sorting], 0.9);
    this.robot.show('wait', t('face.you'));
  }

  // ---------------------------------------------------------------- rooms 5 to 7: down the stairwell
  #minutes = 0;
  #counter(minutes?: number) { const { dispatch: d } = useSession.getState().state!; this.world.stages.get('dispatch')!.pictures.get('dispatchCounter')!.redraw((c, w, h) => drawCounter(c, w, h, minutes ?? d?.last?.saved ?? 0, d?.last && minutes === undefined ? d.last.needed : d?.needed ?? 0)); }
  /** Screens, signs, lamps and posters below, as the server knows them. */
  #syncBelow() {
    const { solved: s, dispatch: d, studio: b, canteen: k } = useSession.getState().state!, night = this.world.stages.get('dispatch'), print = this.world.stages.get('studio'), bar = this.world.stages.get('canteen');
    if (night && !this.world.tubes!.running) {
      night.pictures.get('dispatchConsole')!.redraw((c, w, h) => drawNightDesk(c, w, h, t('dp.title'), [t('dp.lane0'), t('dp.lane1'), t('dp.lane2')]));
      ([['station1', 'dp.lane0'], ['station2', 'dp.lane1'], ['station3', 'dp.lane2']] as const).forEach(([id, name], lane) => night.pictures.get(id)!.redraw((c, w, h) => drawLane(c, w, h, lane as 0 | 1 | 2, t(name))));
      night.pictures.get('dispatchLock')!.redraw((c, w, h) => drawInterlock(c, w, h, s.dispatch ? [t('dp.free'), t('dp.freeLine')] : [t('dp.locked'), t('dp.lockedLine')], s.dispatch));
      this.#counter();
      this.world.tubes!.signal(s.dispatch ? 'ok' : d?.last ? 'bad' : 'off');
    }
    if (print && !this.world.press!.running) {
      print.pictures.get('studioConsole')!.redraw((c, w, h) => drawStudio(c, w, h, t('st.title'), b?.commissions.at(-1)?.target));
      print.pictures.get('studioLock')!.redraw((c, w, h) => drawInterlock(c, w, h, s.studio ? [t('st.free'), t('st.freeLine')] : [t('st.locked'), t('st.lockedLine')], s.studio));
      for (const i of [0, 1, 2]) { const c = b?.commissions[i]; print.pictures.get(`poster${i + 1}`)!.redraw((x, w, h) => (c?.done ? drawPoster(x, w, h, c.target) : drawBlank(x, w, h))); }
      this.world.press!.signal(s.studio ? 'ok' : 'off');
    }
    if (bar && !this.world.flaps!.running) {
      const at = k?.cards.at(-1), last = !s.canteen && at?.last;
      bar.pictures.get('canteenConsole')!.redraw((c, w, h) => drawTill(c, w, h, t('ct.title'), Array.from({ length: 4 }, (_, i) => Boolean(k?.cards[i]?.done))));
      bar.pictures.get('canteenLock')!.redraw((c, w, h) => drawInterlock(c, w, h, s.canteen ? [t('ct.free'), t('ct.freeLine')] : [t('ct.locked'), t('ct.lockedLine')], s.canteen));
      if (last) this.world.flaps!.set(guessRows(t('ct.board'), last.guesses)); else this.world.flaps!.set(restRows(parts(s.canteen ? 'ct.full' : 'ct.idle')));
      this.world.flaps!.signal(s.canteen ? 'ok' : 'off');
    }
  }
  /** Opens what the player has earned on the way down. A door that stands open needs its room behind it. */
  async #openBelow(instant = false) {
    const { doors } = this.world.stages.get('stairs')!, open = (id: string, at: V3) => {
      if (this.opened.has(id)) return false;
      this.opened.add(id);
      doors[id].set(true, instant);
      if (!instant) { sound.unlock(at); if (id.endsWith('Gate')) sound.grille(at); else sound.door('heavy', at); }
      return true;
    };
    if (!solved().key) return;
    await this.#room('dispatch');
    open('dispatch', doorOf('dispatch'));
    if (!solved().dispatch) return;
    if (open('dispatchGate', gateOf('dispatch')) && !instant && game().place === 'dispatch') { sound.robot('goal', this.#robotAt()); say('say.dispatchDone'); }
    await this.#room('studio');
    open('studio', doorOf('studio'));
    if (!solved().studio) return;
    if (open('studioGate', gateOf('studio')) && !instant && game().place === 'studio') { sound.robot('goal', this.#robotAt()); say('say.studioDone'); }
    await this.#room('canteen');
    open('canteen', doorOf('canteen'));
    if (!solved().canteen || this.opened.has('lobby')) return;
    this.opened.add('lobby');
    if (!instant && game().place === 'canteen') { sound.unlock([LOBBY_EXIT.x, LOBBY_EXIT.y, CANTEEN.z + 1.1]); sound.robot('goal', this.#robotAt()); say('say.canteenDone'); }
  }
  #robotFloor?: Lower;
  /** The robot has come with the lift. */
  #robotTo(name: Lower) {
    const s = this.world.stages.get(name);
    if (!s || this.#robotFloor === name) return;
    this.#robotFloor = name;
    this.#path = [];
    this.#escorting = false;
    const [x, y, z] = back(s.anchors.robot);
    this.robot.place(x, y, z, Math.atan2(-(FIRE_DOOR.x - x), FIRE_DOOR.y - y));
    this.robot.show('happy', t('face.again'));
    this.course.changed = true;
  }
  #enterBelow(name: Lower) {
    if (this.#entered.has(name) || solved()[name]) return;
    this.#entered.add(name);
    if (!useSession.getState().state![name]) void send(`/${name}/start`).catch(() => {});
    if (name === 'canteen') this.robot.show('happy', t('face.ears'));
    if (name === 'dispatch') say('say.dispatch', 'say.robotDispatch'); else if (name === 'studio') say('say.studio', 'say.robotStudio'); else say('say.canteen', 'say.robotCanteen');
  }
  /** The night as the player sees it: twelve carriers fly through the tubes, and the counter adds up the minutes. */
  async playTubes() {
    await refresh();
    const last = useSession.getState().state!.dispatch?.last, tubes = this.world.tubes!;
    if (!last || game().mode !== 'dispatch') return;
    this.#minutes = 0;
    this.setMode('tubes');
    set({ watching: t('dp.watching') });
    this.#counter(0);
    tubes.signal('run');
    await wait(500);
    if (game().mode === 'tubes') await tubes.play(last.sent.map(({ lane, ok }) => ({ lane, ok })));
    tubes.signal(solved().dispatch ? 'ok' : 'bad');
    if (solved().dispatch) sound.ok(); else sound.bad();
    this.#syncBelow();
    await wait(700);
    set({ watching: '' });
    if (game().mode === 'tubes') this.setMode('dispatch');
  }
  /** The press prints what the request has become. */
  async playPress(payload: string) {
    let poster: Parameters<typeof drawPoster>[3];
    try { poster = JSON.parse(payload); } catch { return; }
    if (!poster || game().mode !== 'studio') return;
    const press = this.world.press!, { anchors, pictures } = this.world.stages.get('studio')!;
    this.setMode('press');
    set({ watching: t('st.watching') });
    pictures.get('studioSheet')!.redraw((c, w, h) => drawPoster(c, w, h, poster));
    const motor = sound.loop('press', { at: back(anchors.printer) }, 0.3);
    await press.print();
    motor.stop(0.4);
    press.finished();
    await refresh();
    this.#syncBelow();
    await wait(600);
    set({ watching: '' });
    if (game().mode === 'press') this.setMode('studio');
  }

  /** The guesses of the robot rattle across the board over the counter. */
  async playFlaps(payload: string) {
    let said: { guesses: Guess[]; hit: number };
    try { said = JSON.parse(payload); } catch { return; }
    if (!said?.guesses || game().mode !== 'canteen') return;
    const flaps = this.world.flaps!, at = back(this.world.stages.get('canteen')!.anchors.board);
    this.setMode('flap');
    set({ watching: t('ct.watching') });
    flaps.signal('run');
    const rattle = sound.loop('flaps', { at }, 0.05);
    await flaps.turn(guessRows(t('ct.board'), said.guesses), said.hit < 0 ? -1 : said.hit + 1);
    rattle.stop(0.12);
    flaps.signal(said.hit < 0 ? 'bad' : 'ok');
    if (said.hit < 0) this.robot.show('wait', t('face.ears')); else { sound.play('deskBell', { at }); this.robot.show('happy', t('face.ears')); this.robot.wave(2); }
    await wait(1100);
    await refresh();
    set({ watching: '' });
    if (game().mode === 'flap') this.setMode('canteen');
  }

  #robotUse() {
    const s = solved(), { place } = game();
    if (place === 'canteen') { say(s.canteen ? 'say.robotDoor7' : 'say.robotTill'); return; }
    if (place === 'dispatch' || place === 'studio') { say(s[place] ? 'say.robotDown' : place === 'dispatch' ? 'say.robotDesk' : 'say.robotPress'); return; }
    if (s.sorting ? !this.#released : s.robot && !this.#handOverStarted) this.#lead();
    else say(game().hasKey ? 'say.robotFollow' : s.report ? 'say.robotSafe' : s.sorting ? 'say.robotPaper' : s.robot ? 'say.robotSorting' : 'say.robotWait');
  }
  async #pickupKey() {
    this.#safeKey!.visible = false;
    try {
      await send('/key/pickup');
      sound.keys();
      set({ hasKey: true });
      this.onItem?.('key');
      say('say.robotFollow');
      void this.#escort();
      void this.#openBelow().catch(() => {});
    } catch {
      this.#safeKey!.visible = true;
      this.#failed();
    }
  }

  #speed = 1;
  #drive(path: V3[], speed = 1.1): Promise<void> {
    this.#path = path;
    this.#speed = speed;
    return new Promise((r) => { this.#arrive = r; });
  }
  /** The robot leads the way to the stairwell; the water has run off by now. */
  async #escort() {
    this.#escorting = true;
    this.#tide.set(true, true);
    this.robot.show('run', t('face.follow'));
    this.world.stages.get('office')!.doors.meeting.set(true);
    const y = -this.robot.root.position.z;
    await this.#drive([...(y > SUITE.y0 ? [[SUITE_DOOR.x, SUITE.y0 + 0.9, 0]] as V3[] : []), ...(y > SORTING.y0 ? [[SUITE_DOOR.x, SORTING.y1 - 0.8, 0], [SORTING_DOOR.x, 14.2, 0]] as V3[] : []), ...(y > 9.1 ? [[6.3, 9.75, 0], [0.02, 9.8, 0], [0.02, 8.3, 0]] as V3[] : []), [-0.4, 6.4, 0], [-0.4, -9.6, 0], [0.95, -10.9, 0]], 2);
    this.#escorting = false;
    this.robot.show('wait', t('face.lift'));
    sound.lift(this.#robotAt());
    if (this.world.current!.name === 'office' && !this.#robotFloor) say('say.robotLift');
  }

  #moveRobot(dt: number) {
    const next = this.#path[0];
    if (!next) return;
    const p = this.robot.root.position, to = v3(next).setY(p.y).sub(p), distance = to.length();
    // The escort waits when the player falls behind.
    if (this.#escorting && p.distanceTo(this.player.position) > 4.6) { this.robot.show('wait', t('face.waiting')); return; }
    if (this.#escorting) this.robot.show('run', t('face.follow'));
    const yaw = Math.atan2(-to.x, -to.z), turn = Math.atan2(Math.sin(yaw - this.robot.root.rotation.y), Math.cos(yaw - this.robot.root.rotation.y));
    this.robot.root.rotation.y += THREE.MathUtils.clamp(turn, -dt * 2.6, dt * 2.6);
    this.course.changed = true;
    if (Math.abs(turn) > 0.25) return;
    p.addScaledVector(to.normalize(), Math.min(distance, dt * this.#speed));
    if (distance < 0.04) {
      this.#path.shift();
      if (!this.#path.length) { const done = this.#arrive; this.#arrive = undefined; done?.(); }
    }
  }

  // ---------------------------------------------------------------- room 4: the papers sort themselves
  /** The summary is filed. Everything that lay about rises, circles over the desk and lands in order. */
  async reveal() {
    if (this.#show >= 0 || this.world.papers!.sorted) return;
    this.#show = 0;
    this.setMode('reveal');
    await refresh();
  }
  /** Jumps to the end of the scene. */
  skipReveal() { if (this.#show >= 0 && this.#show < 0.5 + FLIGHT) this.#show = 0.5 + FLIGHT; }
  #scene(dt: number) {
    const before = this.#show, at = (t: number) => before < t && this.#show >= t, papers = this.world.papers!, suite = this.world.stages.get('suite')!, { briefing } = useSession.getState().state!;
    this.#show += dt;
    if (useSettings.getState().reduceMotion && before === 0) { this.skipReveal(); this.#show += 0.01; }
    if (at(0.5) && this.#show < 0.5 + FLIGHT) { papers.rise(); sound.play('whirl', { echo: 0.4 }); say('say.reveal'); }
    const done = 0.5 + FLIGHT;
    if (this.#show >= done && !papers.sorted) { papers.settle(true); this.world.updateShadows(); }
    if (this.#show > done - 1.6 && this.#show < done + 1.2) suite.pictures.get('board')!.redraw((c, w, h) => drawBoard(c, w, h, briefing, THREE.MathUtils.smootherstep(this.#show, done - 1.4, done + 0.6)));
    if (at(done - 1.2)) sound.play('reveal', { echo: 0.5 });
    if (at(done + 1.3)) { suite.doors.safe.set(true); sound.play('safe', { at: back(suite.anchors.safe) }); say('say.board'); }
    if (at(done + 2.4)) { this.#show = -1; this.#syncSuite(); this.setMode('board'); }
  }
  /** Seconds until the board calls, on the small display over the big screen. */
  #tick() {
    const suite = this.world.stages.get('suite'), { briefing: b, solved: s } = useSession.getState().state!;
    if (!suite?.root.visible) return;
    const left = b ? (b.deadline - serverNow()) / 1000 : 600, text = s.report ? '' : left < 0 ? '+5:00' : time(left, true);
    if (text === this.#countdown && text) return;
    if (text === '' && this.#countdown === 'done') return;
    this.#countdown = text || 'done';
    suite.pictures.get('countdown')!.redraw((c, w, h) => drawCountdown(c, w, h, text, s.report ? 'done' : left < 0 ? 'late' : 'idle'));
    if (b && !s.report && left > 0 && left < 60 && game().place === 'suite') sound.play('tick', { at: back(suite.anchors.board) });
  }

  // ---------------------------------------------------------------- stage changes
  async #travel(name: StageName, at: V3, yaw: number) {
    set({ fade: 1 });
    qa.mark('travel');
    await Promise.all([this.#ensure(name), wait(320)]);
    // Without it the first look outside is only less smooth.
    if (name === 'street') await this.world.warm(this.post).catch(() => {});
    this.world.activate(name);
    qa.mark('travel-loaded');
    this.player.enter(name === 'street' ? 'street' : 'building', v3(at), yaw);
    sound.ambience(name === 'street' ? 'lobby' : 'office');
    if (this.camera) { this.player.placeCamera(this.camera); await this.post.compile(); }
    await wait(120);
    qa.mark('travel-done');
    set({ fade: 0 });
  }
  async #lobby() {
    if (!solved().canteen) return;
    sound.door('heavy');
    try { await this.#travel('street', [LOBBY_DOOR[0] + 0.7, LOBBY_DOOR[1], 0.02], -Math.PI / 2); } catch { set({ fade: 0 }); this.#failed(); return; }
    this.#enterLobby();
  }
  #enterLobby() {
    this.people.leave();
    this.#path = [];
    this.#escorting = false;
    this.robot.place(-2.4, -2.4, 0.01, 0.8);
    this.robot.show('happy', t('face.again'));
    this.course.changed = true;
    set({ place: 'lobby', hasKey: true });
    say('say.robotLobby');
    const storm = this.world.storm!;
    storm.onThunder = (delay, strength) => sound.thunder(delay, strength);
  }
  async #leave() {
    sound.keys();
    sound.unlock(DOORS.entrance);
    set({ unlockedEntrance: true });
    say('say.robotOut');
    await wait(700);
    this.world.current!.doors.entrance.set(true);
    sound.door('heavy', DOORS.entrance);
    this.robot.show('run', t('face.me'));
    await wait(900);
    await this.#drive([[-2.2, ENTRANCE.y, 0.01], [0.5, ENTRANCE.y, 0], [5.6, -6.4, 0], [8, -10.4, 0], [11.4, -12.6, 0]], 1.5);
    this.robot.show('wait', '');
  }
  #outside(dt: number) {
    if (game().place === 'lobby' && this.player.position.x > 0.1) {
      set({ place: 'street' });
      this.#streetTime = 0;
      sound.ambience('street');
      // The first strike: a white flash that fades within 1.5 s, the thunder follows after two seconds.
      this.world.storm!.strike(1.15);
      say('say.outside');
      void send('/finish').catch(() => {});
    }
    // The robot sweeps the square with its lamp.
    const { lamp } = this.world, p = this.robot.root.position, out = this.#streetTime >= 0;
    this.#lampYaw = this.robot.root.rotation.y + (out && !this.#path.length ? Math.sin(this.world.time * 0.45) * 1.1 : 0);
    lamp.color.setHex(0xcfe6ff);
    lamp.intensity = 46;
    lamp.position.set(p.x - Math.sin(this.#lampYaw) * 0.2, p.y + 0.72, p.z - Math.cos(this.#lampYaw) * 0.2);
    lamp.target.position.set(p.x - Math.sin(this.#lampYaw) * 6, 0.35, p.z - Math.cos(this.#lampYaw) * 6);
    this.robot.head.rotation.y += this.#lampYaw - this.robot.root.rotation.y;
    if (!out) return;
    const before = this.#streetTime;
    this.#streetTime += dt;
    this.post.flash.value = useSettings.getState().reduceMotion ? 0 : 0.85 * Math.max(0, 1 - this.#streetTime / 1.5) ** 2;
    if (before < 24 && this.#streetTime >= 24) { sound.robot('hello', this.#robotAt()); say('say.robotBye'); }
    // Whoever still looks around may do so; the end comes when the player stands still.
    this.#still = this.player.moving > 0.1 ? 0 : this.#still + dt;
    if (!this.#over && (this.#streetTime >= 31 && this.#still > 3 || this.#streetTime >= 90)) { this.#over = true; void this.#finale(); }
  }
  #still = 0;
  #over = false;
  async #finale() {
    if (document.pointerLockElement) document.exitPointerLock();
    set({ fade: 1, prompts: [], subtitle: undefined });
    await wait(700);
    // Without it the clock would go on although the player is out.
    for (let i = 0; i < 3 && !solved().finished; i++) try { await send('/finish'); } catch { await wait(1500); }
    await refresh();
    this.#path = [];
    this.robot.place(11.2, -19.6, 0, THREE.MathUtils.degToRad(-62));
    this.#rig.cut();
    set({ menu: 'end', fade: 0 });
  }

  // ---------------------------------------------------------------- frame
  frame({ camera, width, height, dt, world }: Frame) {
    this.camera = camera;
    this.width = width;
    this.height = height;
    const g = game(), playing = g.started && !g.menu;
    if (!g.started || (qa.on && qa.shot)) { this.#idle(camera, dt); this.#look(camera, dt); return; }
    const { mode } = g, street = world.current!.name === 'street';
    if (playing) {
      if (PROLOGUE.includes(mode) || mode === 'cutscene') { this.prologue.update(dt, camera); this.#look(camera, dt); sound.listen(camera); sound.submerge(this.post.eyes.set(camera, this.prologue.surface, dt)); return; }
      sound.submerge(this.post.eyes.set(camera, undefined, dt));
      this.prologue.settle(dt);
      if (mode === 'walk') {
        this.player.setRobot(this.robot.root.position);
        this.player.soaked = Math.min(1, g.soaked / 90);
        this.player.update(dt, true);
        if (g.place === 'office') this.#kick(dt);
        if (g.place === 'suite' && world.papers!.stir(this.player.position, this.player.moving, dt)) sound.rustle();
        if (this.player.tired > 0.5 && (this.#puff -= dt) < 0) { this.#puff = 2.4 - this.player.tired; sound.pant(this.player.tired * 0.6 - 0.1); }
        this.#whistle(dt);
        this.#zones();
      } else if (!street && this.things.busy) this.player.settle(dt);
      if (!street) { this.things.update(dt, camera); this.people.update(dt, camera); }
      if (g.soaked > 0) set({ soaked: Math.max(0, g.soaked - dt) });
      if (g.voicemail >= 0) set({ voicemail: g.voicemail + dt > VOICEMAIL ? -1 : g.voicemail + dt });
      this.#drain(dt);
      this.#moveRobot(dt);
      this.course.update(dt);
      this.#sounds();
    }
    this.robot.update(dt, world.time);
    if (playing && street) this.#outside(dt);
    if (playing && !street) {
      if (this.#show >= 0) this.#scene(dt);
      if (world.papers?.update(dt)) world.updateShadows();
      if (world.sorter?.update(dt)) world.updateShadows();
      this.#tick();
      // What moves between the rooms takes the light of the room it is in.
      const { y, z } = this.robot.root.position, room = lowerAt(y + 1) ?? (z < -SUITE.y0 ? 'suite' : z < -SORTING.y0 ? 'sorting' : 'office');
      if (room !== this.#robotIn && world.stages.has(room)) { this.#robotIn = room; moving.copy(rooms[room]); }
    }
    if (this.course.changed) { world.updateShadows(); this.course.changed = false; }

    if (g.menu === 'end') this.#rig.update(camera, { ...POSES.camD, at: [9.4 + Math.sin(world.time * 0.07) * 0.25, -25.5, 1.6] }, dt, undefined, 1);
    else if (mode === 'walk' || mode === 'rest') {
      this.player.placeCamera(camera, dt);
      if (mode === 'walk') this.#pick(camera); else if (g.prompts[0]?.label !== 'act.stand') set({ prompts: [{ key: 'E', label: 'act.stand' }] });
    } else if (!PROLOGUE.includes(mode) && mode !== 'cutscene') this.#rig.update(camera, this.#pose(mode), dt, undefined, mode === 'flap' ? 4.5 : ['watch', 'line', 'tubes', 'press'].includes(mode) ? 3 : mode === 'reveal' ? 1.7 : 5.5);
    this.#look(camera, dt);
    sound.listen(camera);

    const { pictures } = world.stages.get('office')!, fit = (el: HTMLElement | null, id: string, w: number, h: number) => { if (el) el.style.transform = quadTransform(pictures.get(id)!, camera, width, height, w, h); };
    if (mode === 'seat') { fit(this.screens.monitor, 'lockscreen', 1440, 812); fit(this.screens.note, 'note', 160, 160); fit(this.screens.standup, 'standup', 160, 126); }
    if (mode === 'tv') fit(this.screens.tv, 'tv', 1440, 811);
    const lay = (el: HTMLElement | null, stage: 'sorting' | 'suite' | Lower, id: string) => { const picture = world.stages.get(stage)?.pictures.get(id); if (el && picture) el.style.transform = quadTransform(picture, camera, width, height, 1440, 812); };
    if (mode === 'sorter') lay(this.screens.sorter, 'sorting', 'sorter');
    if (mode === 'desk') lay(this.screens.desk, 'suite', 'briefing');
    if (mode === 'dispatch') lay(this.screens.dispatch, 'dispatch', 'dispatchConsole');
    if (mode === 'studio') lay(this.screens.studio, 'studio', 'studioConsole');
    if (mode === 'canteen') lay(this.screens.canteen, 'canteen', 'canteenConsole');
    if (mode === 'board') lay(this.screens.board, 'suite', 'board');
  }

  /** How far the daylight still blinds an eye that comes out of the dark stairwell. */
  #dazzle = 0;
  /** Grade and visibility follow the camera; only what can be seen is drawn. */
  #look(camera: THREE.PerspectiveCamera, dt: number) {
    const { world } = this, [x, y, z] = [camera.position.x, -camera.position.z, camera.position.y], street = world.current!.name === 'street';
    // The eye adapts to the dark lobby and back again on the way through the entrance.
    if (street) { this.post.set(world.renderer, GRADES.street, 1 + 2.2 * THREE.MathUtils.smoothstep(-x, -0.8, 1.2), dt); moving.gain.value = rooms.street.gain.value; return; }
    const inside = y < FIRE_DOOR.y && x > WELL.x0 && x < WELL.x1 && y > WELL.y0;
    const sorting = world.stages.get('sorting'), suite = world.stages.get('suite'), room = lowerAt(z) ?? (y > SUITE.y0 ? 'suite' : y > SORTING.y0 ? 'sorting' : 'office');
    this.#dazzle = inside ? 0.55 : this.#dazzle * Math.exp(-dt * 1.1);
    this.post.set(world.renderer, inside ? GRADES.stairs : GRADES[room], inside || qa.on ? 1 : 1 + this.#dazzle, dt, inside ? 0 : 0.005);
    if (sorting) {
      const near = world.stages.get('office')!.doors.sorting.open > 0, far = sorting.doors.suite.open > 0, seen = near && y > 7;
      sorting.root.visible = room === 'sorting' || (room === 'suite' ? far : seen);
      if (suite) suite.root.visible = room === 'suite' || (far && (room === 'sorting' || seen));
      world.shade(room === 'suite' ? 'suite' : room === 'sorting' ? (far ? 'floor' : 'sorting') : near ? 'floor' : 'office');
    }
    world.stages.get('stairs')!.root.visible = inside || (y > FIRE_DOOR.y && y < -2.5 && Math.abs(x) < 9);
    world.stages.get('office')!.root.visible = !inside || z > -1.4;
    // In the stairwell the sun lamp only matters for the view through the door.
    world.lamp.intensity = 15;
    world.glow.intensity = 0.32;
  }
  #robotIn: 'office' | 'sorting' | 'suite' | Lower = 'office';
  #drain(dt: number) {
    const water = this.world.water;
    if (!water || this.#tide.target === 0 || water.level <= WATER_LEVEL.drained) return;
    water.level = Math.max(WATER_LEVEL.drained, water.level - dt * 2.2);
    water.update(this.world.time, new THREE.Vector3(), 0, 0);
  }

  #pose(mode: Mode): Pose {
    if (mode === 'seat') return solved().unlock ? POSES.screen : POSES.desk;
    const wide = this.#zoomWheel, turn = (p: Pose, k: number): Pose => ({ ...p, at: [p.at[0] + this.#drag.x * k, p.at[1], p.at[2] + this.#drag.y * k], fov: p.fov * wide });
    if (mode === 'note') return turn(POSES.note, 0.14);
    if (mode === 'tv') return POSES.tv;
    if (mode === 'sorter') return POSES.sorter;
    if (mode === 'line') return POSES.line;
    if (mode === 'desk') return POSES.briefing;
    if (mode === 'board') return POSES.board;
    if (mode === 'dispatch') return POSES.dispatchConsole;
    if (mode === 'tubes') return POSES.dispatchRun;
    if (mode === 'studio') return POSES.studioConsole;
    if (mode === 'press') return POSES.studioPrint;
    if (mode === 'canteen') return POSES.canteenConsole;
    if (mode === 'flap') return POSES.canteenBoard;
    if (mode === 'reveal') return this.#show < 0.4 ? POSES.briefing : this.#show < 2.2 ? { at: [3.2, SUITE.y0 + 1.1, 1.95], look: [3.2, SUITE.y0 + 5.4, 1.3], fov: 62 } : this.#show < FLIGHT - 1 ? { at: [0.35 + this.#show * 0.12, SUITE.y0 + 1, 2.35], look: [3.5, SUITE.y0 + 4.9, 1.05], fov: 60 } : { ...POSES.board, at: [3.3, SUITE.y0 + 3.15, 1.8], fov: 52 };
    if (mode === 'watch') return POSES.overview;
    if (mode === 'keypad') { const [x, y, z] = this.world.stages.get('office')!.anchors.keypad; return { at: [x - 0.1, -z - 0.62, y + 0.06], look: [x + 0.1, -z, y], fov: 46 }; }
    return turn(this.#zoomPose!, 0.2);
  }

  /** Behind the menu the camera floats in the stairwell; the photo tool uses fixed cameras. */
  #idle(camera: THREE.PerspectiveCamera, dt: number) {
    const t = this.world.time, shot = qa.on && qa.shot ? (POSES as Record<string, Pose>)[qa.shot] : undefined;
    this.robot.update(dt, t);
    if (shot) { this.#rig.cut(); this.#rig.update(camera, shot, 1); if (qa.shot!.startsWith('camP')) this.#photo(camera, qa.shot!); camera.translateX(qa.moved += qa.drift); camera.updateMatrixWorld(); return; }
    const p = POSES.camP1, water = this.world.water!;
    water.level = WATER_LEVEL.high;
    this.world.stages.get('stairs')!.doors.fire.set(false, true);
    water.update(t, v3([p.at[0] + 0.2, p.at[1] + 0.6, 0]), 0.55, 0);
    const calm = useSettings.getState().reduceMotion ? 0 : 1;
    this.#rig.cut();
    this.#rig.update(camera, { ...p, at: [p.at[0], p.at[1], p.at[2] + calm * Math.sin(t * 0.9) * 0.016] }, dt);
    camera.rotateZ(-0.087 + calm * Math.sin(t * 0.5) * 0.01);
    camera.updateMatrixWorld();
  }
  #photo(camera: THREE.PerspectiveCamera, id: string) {
    const water = this.world.water!, p = (POSES as Record<string, Pose>)[id];
    const burst = ({ camP3: 1.15, camP4: 2.4, camP5: 5, camP6: 20, camP9: 20 } as Record<string, number>)[id];
    if (burst) {
      this.prologue.burst = burst;
      water.level = floodLevel(burst);
      water.update(burst, v3([0, -13.8, 0]), 0.3, burst < 9 ? 1 : 0);
      this.world.surge!.update(burst, water.edge);
      this.world.swept?.update(burst, this.world.stages.get('office')!.loose!);
      this.world.stages.get('stairs')!.doors.fire.set(true, true);
      this.world.stages.get('stairs')!.doors.fire.group.rotation.y = 1.08;
      return;
    }
    this.world.stages.get('stairs')!.doors.fire.set(false, true);
    water.level = WATER_LEVEL.high;
    water.update(4, v3([p.at[0] + 0.2, p.at[1] + 0.55, 0]), 0.9, 0);
    if (id === 'camP1') { camera.rotateZ(-0.087); camera.updateMatrixWorld(); }
  }

  #zones() {
    const g = game();
    if (this.world.current!.name === 'street') return;
    const { x, y: feet, z } = this.player.position, y = -z, inside = y > MEETING.y + 0.1 && x > MEETING.x, well = y < FIRE_DOOR.y - 0.1 && x > WELL.x0 && x < WELL.x1 && y > WELL.y0, place = well ? 'stairs' : lowerAt(feet + 1) ?? (y > SUITE.y0 ? 'suite' : y > SORTING.y0 ? 'sorting' : inside ? 'meeting' : 'office');
    if (place !== g.place) { set({ place }); sound.ambience(place); }
    if (place === 'sorting') this.#enterSorting();
    // Out of sight the robot changes floors: it waits where the next work is.
    if (well && feet < -1 && solved().key) this.#robotTo(!solved().dispatch || feet > DISPATCH.z - 1 ? 'dispatch' : !solved().studio || feet > STUDIO.z - 1 ? 'studio' : 'canteen');
    if (LOWER.includes(place as Lower)) this.#enterBelow(place as Lower);
    if (place === 'suite' && !this.#welcome) { this.#welcome = true; say('say.suite', 'say.memo1', 'say.memo2'); }
    if (place === 'meeting' && !this.#greeted && !solved().robot) {
      this.#greeted = true;
      sound.robot('hello', this.#robotAt());
      this.robot.wave(2);
      say('say.robotHello');
    }
  }
  #kicked = 0;
  /** Things that the flood left on the floor give way to the feet. */
  #kick(dt: number) {
    const { x, z } = this.player.position, hit = this.world.surge?.nudge(x, -z);
    this.#kicked -= dt;
    if (!hit) return;
    this.world.updateShadows();
    if (this.#kicked > 0) return;
    this.#kicked = 0.35;
    const soft = ['paper', 'page', 'sheaf', 'folder'].includes(hit);
    sound.play(soft ? 'paper' : 'parcel', { at: [x, -z, 0], gain: soft ? 0.5 : 0.35, rate: 0.9 + Math.random() * 0.4, echo: 0.3 });
  }
  /** A foot lands: the floor decides how it sounds, the body how hard it comes down. */
  #step(force: number) {
    const { place, soaked } = game(), wet = soaked > 0;
    sound.step(place === 'street' ? 'wet' : place === 'suite' || place === 'canteen' ? 'wood' : ['stairs', 'sorting', ...LOWER].includes(place) ? 'stone' : place === 'lobby' ? 'tile' : 'carpet', force * (wet ? 1.3 : 0.9), wet);
    if (wet && (place === 'office' || place === 'meeting')) this.#prints.step(this.player.position, this.player.yaw, soaked / 120);
  }
  /** Seconds until the next breath after running. */
  #puff = 0;
  /** A tune to keep the courage up, after a while of walking through the empty office. */
  #whistle(dt: number) {
    const { place, subtitle, voicemail, soaked } = game();
    if (place !== 'office' || this.player.moving < 0.5 || subtitle || voicemail >= 0 || soaked > 60 || sound.ringing) return;
    if ((this.#calm += dt) < 22) return;
    this.#calm = -20;
    if (sound.whistle()) say('say.whistle');
  }
  #robotAt(): V3 { const p = this.robot.root.position; return [p.x, -p.z, p.y + 0.4]; }
  #lastStep?: object;
  #sounds() {
    const step = this.course.current;
    if (step && step !== this.#lastStep) { if (step.op === 'forward') sound.robot('move', this.#robotAt()); else if (step.op === 'left' || step.op === 'right') sound.robot('turn', this.#robotAt()); }
    this.#lastStep = step;
  }
}
/** Length of Kate's message in seconds. */
export const VOICEMAIL = 21;

export function drawPass(c: CanvasRenderingContext2D, w: number, h: number) {
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#fbfbfa'); g.addColorStop(1, '#e6e8eb');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#e2b04a'; c.fillRect(0, 0, w, h * 0.2);
  c.fillStyle = '#1b1e22'; c.textBaseline = 'middle';
  c.font = `600 ${h * 0.1}px 'Barlow Condensed', sans-serif`; c.fillText('TUMBLEWRIGHT', w * 0.06, h * 0.105);
  c.font = `700 ${h * 0.2}px 'Inter Variable', sans-serif`; c.fillText(t('sign.guest'), w * 0.06, h * 0.4);
  c.font = `500 ${h * 0.11}px 'Inter Variable', sans-serif`; c.fillText(t('sign.name'), w * 0.06, h * 0.6); c.fillText(t('sign.pass'), w * 0.06, h * 0.76);
  for (let i = 0, x = w * 0.66; x < w * 0.94; i++) { const b = 2 + ((i * 7) % 5); if (i % 2) c.fillRect(x, h * 0.3, b, h * 0.34); x += b; }
  // Fine raster of the card printer.
  c.globalAlpha = 0.05; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1); c.globalAlpha = 1;
}
