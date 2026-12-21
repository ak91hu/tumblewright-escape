import * as THREE from 'three/webgpu';
import type { RunResult } from '@tumblewright/robot-sim';
import { PREVIEW, type Course } from '@tumblewright/robot-sim/course';
import { buildingKey, cellCentre, ENTRANCE, FIRE_DOOR, LOBBY_DOOR, LOBBY_LANDING, MEETING, MEETING_DOOR, SUITE, SUITE_DOOR, TARGET, toWorld, WATER_LEVEL, WELL, type Solid, type StageName, type V3 } from '@tumblewright/scene';
import { drawBoard, drawCountdown, drawKeypad, desktopArt, drawRobotBoard, Picture } from '../engine/labels';
import { moving, PLACES, rooms } from '../engine/materials';
import { FLIGHT } from '../engine/papers';
import { part } from '../engine/parts';
import { CourseView, Robot } from '../engine/robot';
import { GRADES, type Post } from '../engine/post';
import { CameraRig, POSES, quadTransform, type Frame, type Pose } from '../engine/view';
import { Door, type World } from '../engine/world';
import { time, type Key } from '../i18n';
import { qa } from '../qa';
import { refresh, send, serverNow, useSession } from '../session';
import { useSettings } from '../settings';
import { sound } from './audio';
import { Footprints } from './footprints';
import { EYE_HEIGHT, Player } from './player';
import { Prologue } from './prologue';
import { useGame, FREE, game, PROLOGUE, say, set, type Mode, type Prompt } from './store';

interface Interaction {
  stage: 'building' | 'street'; at: V3; reach: number; key?: 'E' | 'Q'; label: () => Key; detail?: Key; when?: () => boolean;
  /** Half angle in degrees within which the object counts as looked at. */
  cone?: number; act(): void;
}
export interface ScreenRefs { monitor: HTMLElement | null; note: HTMLElement | null; standup: HTMLElement | null; tv: HTMLElement | null; desk: HTMLElement | null; board: HTMLElement | null }
interface Run { course: Course; result: RunResult; label: string }
export type Chapter = 'prologue' | 'office' | 'meeting' | 'suite' | 'street';

const solved = () => useSession.getState().state!.solved;
const v3 = (p: V3) => new THREE.Vector3(...toWorld(p));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const back = ([x, y, z]: V3): V3 => [x, -z, y];
const DOORS: Record<'meeting' | 'suite' | 'entrance' | 'lobby', V3> = { suite: [SUITE_DOOR.x, SUITE_DOOR.y, 1.1], meeting: [MEETING_DOOR.x, MEETING_DOOR.y, 1.1], entrance: [ENTRANCE.x, ENTRANCE.y, 1.1], lobby: LOBBY_DOOR };
const noGroup = () => new THREE.Group();

/** Connects the 3D world, the player and the server state: interactions, the robot's behaviour and stage changes. */
export class Director {
  world: World;
  post: Post;
  player = new Player();
  robot = new Robot();
  course = new CourseView(this.robot);
  prologue: Prologue;
  screens: ScreenRefs = { monitor: null, note: null, standup: null, tv: null, desk: null, board: null };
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
  #steps = 0;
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
  #cameFrom: Mode = 'walk';
  #prints: Footprints;
  /** Closes the lower flights until the water has run off. */
  #tide: Door;
  physics: Promise<void> = Promise.resolve();
  #stagesReady = new Set<string>(['building']);
  #lampYaw = 0;

  private constructor(world: World, post: Post) {
    this.world = world;
    this.post = post;
    this.#prints = new Footprints(world.scene);
    const gate: Solid = { center: toWorld([(WELL.x0 + FIRE_DOOR.x) / 2, WELL.y1 - 2.75, -0.2]), half: [1.1, 1.6, 0.1], yaw: 0 };
    this.#tide = new Door(noGroup(), gate, () => {});
    this.prologue = new Prologue(world, this.player, () => void this.#arrived());
  }

  static async create(world: World, post: Post) {
    const d = new Director(world, post);
    d.#setup();
    return d;
  }

  #setup() {
    const office = this.world.stages.get('office')!, stairs = this.world.stages.get('stairs')!, { root, anchors, pictures } = office;
    this.physics = Player.ready().then(() => this.player.addStage('building', [...office.solids, ...stairs.solids], [...Object.values(office.doors), ...Object.values(stairs.doors), this.#tide]));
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
    try { await this.#suite(); } catch { /* The robot asks for it again. */ }
    report(0.93);
    try { await this.#ensure('street'); } catch { /* Travel retries a failed download. */ }
    report(1);
    // Its shaders follow when the player sits at a screen, where a dropped frame goes unnoticed.
    const idle = () => ['seat', 'tv', 'desk'].includes(game().mode);
    if (!idle()) await new Promise<void>((done) => { const stop = useGame.subscribe(() => { if (idle()) { stop(); done(); } }); });
    qa.mark('warm');
    await this.world.warm(this.post);
    qa.mark('warm-done');
  }
  #suiteReady?: Promise<void>;
  /** Room 3 is part of the building; it arrives while the player is still in the office. */
  #suite(): Promise<void> {
    this.#suiteReady ??= (async () => {
      await this.physics;
      const s = await this.world.load('suite');
      this.player.extend('building', s.solids);
      this.#safeKey = part(buildingKey, PLACES.suite);
      this.#safeKey.position.set(...s.anchors.safeKey);
      this.#safeKey.rotation.x = Math.PI / 2;
      this.#safeKey.scale.setScalar(1.5);
      s.root.add(this.#safeKey);
      this.#interactSuite(s.anchors);
      this.#syncSuite();
      await this.world.prepare('suite', this.post);
    })();
    this.#suiteReady.catch(() => { this.#suiteReady = undefined; });
    return this.#suiteReady;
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
  static chapter(): Chapter { const s = solved(); return !s.prologue ? 'prologue' : s.robot ? 'suite' : s.door ? 'meeting' : 'office'; }

  /** Places the player at the beginning of a chapter. */
  async spawn(chapter: Chapter = Director.chapter()) {
    const s = solved(), put = (at: V3, yaw: number) => this.player.enter('building', v3(at), yaw);
    this.player.eye = EYE_HEIGHT;
    this.#streetTime = -1;
    set({ mode: 'walk', subtitle: undefined, hasKey: false, unlockedEntrance: false, place: 'office', soaked: 0, voicemail: -1, prompts: [] });
    if (chapter === 'street') {
      await this.#travel('street', [LOBBY_DOOR[0] + 0.7, LOBBY_DOOR[1], 0.02], -Math.PI / 2);
      this.#enterLobby();
      return;
    }
    if (this.world.current!.name === 'street') this.world.activate('office');
    const { meeting, suite } = this.world.stages.get('office')!.doors;
    meeting.set(s.door, true);
    suite.set(s.robot, true);
    this.#tide.set(s.key, true);
    sound.ring(false);
    if (chapter === 'prologue') { this.player.enter('building', v3([0, -13.5, 0]), 0); this.prologue = new Prologue(this.world, this.player, () => void this.#arrived()); this.onPrologue?.(); this.prologue.start(); return; }
    await this.physics;
    Prologue.after(this.world, s.key);
    sound.ambience('office');
    if (s.robot && chapter === 'suite') {
      set({ fade: 1 });
      await this.#suite();
      this.#handOverStarted = true;
      this.#welcome = s.report;
      put([SUITE_DOOR.x - 0.05, SUITE.y0 + 0.55, 0], 0.62);
      this.player.pitch = -0.1;
      set({ hasKey: s.key, place: 'suite', fade: 0 });
      sound.ambience('suite');
      this.course.setCourse({ id: 'empty', obstacles: [] }, true);
      this.robot.place(5.1, SUITE.y0 + 1.5, 0, 0.5);
      this.#syncSuite();
      if (s.key) void this.#escort(); else this.robot.show('happy', 'Good luck');
    } else if (s.door) put([MEETING.x + 0.7, MEETING.y + 0.9, 0], -0.9);
    else if (s.unlock) put([3.4, -3.7, 0], -0.5);
    else { put([0.25, -9.2, 0], -0.52); set({ soaked: 120 }); }
    if (!s.voicemail && !s.unlock) this.#ring();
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
  /** Papers, screens and safe of room 3, as the server knows them. */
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
    this.world.stages.get('office')!.pictures.get('whiteboardRobot')!.redraw((c, w, h) => drawRobotBoard(c, w, h, this.#boardHint()));
    // At the display the runs are shown first; leaving it leads on as well.
    if (solved().robot && game().started && !['tv', 'watch'].includes(game().mode)) void this.#handOver();
  }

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
    add({ at: back(a.notebook), reach: 1.8, label: () => 'act.notebook', act: () => { sound.paper(); say('say.notebook'); } });
    add({ at: back(a.locker), reach: 1.8, key: 'Q', label: () => 'act.locker', act: () => { sound.latch(back(a.locker)); const p = back(a.locker); this.#zoom({ at: [p[0] + 0.42, p[1], p[2] + 0.02], look: [p[0], p[1], p[2] + 0.02], fov: 46 }); } });
    add({ at: back(a.printer), reach: 1.9, label: () => (this.#lastPass ? 'act.pass' : 'act.printer'), act: () => void this.#printer() });
    for (const [id, eye] of [['sofa', 1.15], ['stool', 1.45]] as const) add({ at: back(a[id]), reach: 1.7, label: () => 'act.sit', act: () => this.#sitDown(back(a[id]), eye) });
    add({ at: back(a.keypad), reach: 1.6, cone: 26, label: () => 'act.keypad', when: () => !solved().door, act: () => this.setMode('keypad') });
    add({ at: back(a.tv), reach: 3.6, cone: 22, label: () => 'act.tv', when: () => solved().door && !solved().robot, act: () => this.setMode('tv') });
    add({ at: back(a.whiteboard), reach: 3, key: 'Q', cone: 26, label: () => 'act.inspect', detail: 'act.whiteboard', act: () => { const p = back(a.whiteboard); this.#zoom({ at: [p[0] + 1.35, p[1], p[2]], look: p, fov: 52 }); } });
    add({ at: [0, 0, 0], reach: 1.7, cone: 34, label: () => 'act.robot', when: () => !this.course.running, act: () => this.#robotUse() });
    add({ at: back(a.suiteDoor), reach: 1.7, label: () => 'act.entranceLocked', when: () => !solved().robot, act: () => { sound.locked(DOORS.suite); say('say.suiteLocked'); } });
    add({ at: [(WELL.x0 + FIRE_DOOR.x) / 2, WELL.y1 - 2.9, -0.2], reach: 2, cone: 40, label: () => 'act.water', when: () => this.#tide.target === 0, act: () => { sound.splash(0.4); say('say.water'); } });
    add({ at: [LOBBY_LANDING[0], LOBBY_LANDING[1], LOBBY_LANDING[2] + 1.1], reach: 1.9, label: () => 'act.lobby', act: () => void this.#lobby() });
    add({ stage: 'street', at: [ENTRANCE.x, ENTRANCE.y, 1.2], reach: 2.2, cone: 35, label: () => 'act.unlockDoor', when: () => !game().unlockedEntrance, act: () => void this.#leave() });
  }
  #interactSuite(a: Record<string, V3>) {
    const add = (i: Omit<Interaction, 'stage'>) => this.#interactions.push({ stage: 'building', ...i }), inside = () => game().place === 'suite';
    add({ at: back(a.briefing), reach: 2.1, cone: 30, label: () => 'act.desk', detail: 'act.deskDetail', when: inside, act: () => this.setMode('desk') });
    add({ at: back(a.board), reach: 4.2, cone: 20, label: () => 'act.board', when: () => inside() && solved().report, act: () => this.setMode('board') });
    add({ at: back(a.safe), reach: 2, cone: 26, label: () => (solved().report && !game().hasKey ? 'act.key' : 'act.safe'), when: () => inside() && !game().hasKey, act: () => { if (solved().report) void this.#pickupKey(); else { sound.locked(back(a.safe)); say('say.safe'); } } });
    const papers: Key[] = ['say.paper1', 'say.paper2', 'say.paper3'];
    for (const at of [[4.6, 17.2, 0.1], [1.1, 19.2, 0.1], [5.62, 20.2, 0.75]] as V3[]) add({ at, reach: 2, key: 'Q', cone: 26, label: () => 'act.papers', when: () => inside() && !solved().report, act: () => { sound.paper(); say(papers[this.#papersRead++ % papers.length]); } });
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
      const label = i.label();
      if (label === 'act.robot') to.copy(this.robot.root.position).setY(this.robot.root.position.y + 0.5); else to.copy(v3(i.at));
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
    if (JSON.stringify(prompts) !== JSON.stringify(game().prompts)) set({ prompts });
  }

  use(key: 'E' | 'Q') {
    const { mode } = game();
    if (mode === 'rest' && key === 'E') this.#standUp();
    else if (['seat', 'desk', 'board'].includes(mode) && key === 'E') this.setMode('walk');
    else if (mode === 'zoom' || mode === 'note') { if (this.#cameFrom === 'seat') this.setMode('seat'); else this.setMode('walk'); }
    else if (mode === 'walk') (key === 'E' ? this.#target : this.#targetQ)?.act();
  }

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
    if (before === 'walk' && mode !== 'walk') this.#rig.start(this.camera!);
    set({ mode, prompts: [], inspected: mode === 'note' ? 'note' : mode === 'zoom' ? game().inspected : undefined });
    if (mode !== 'walk' && mode !== 'rest' && document.pointerLockElement) document.exitPointerLock();
    if (mode === 'walk' && before === 'tv' && solved().robot) void this.#handOver();
  }
  sit() { this.setMode('seat'); }
  #zoom(pose: Pose, what: 'decoy' | 'object' = 'object') { this.#zoomPose = pose; set({ inspected: what }); this.setMode('zoom'); }
  wheel(delta: number) { this.#zoomWheel = THREE.MathUtils.clamp(this.#zoomWheel + delta * 0.0008, 0.6, 1.5); }
  /** Looks around the inspected object within narrow limits. */
  drag(dx: number, dy: number) { this.#drag.x = THREE.MathUtils.clamp(this.#drag.x - dx * 0.0016, -0.5, 0.5); this.#drag.y = THREE.MathUtils.clamp(this.#drag.y + dy * 0.0016, -0.4, 0.4); }

  #sitDown(at: V3, eye: number) {
    this.#rest = { from: this.player.position.clone() };
    this.player.position.copy(v3([at[0], at[1], 0]));
    this.player.eye = eye;
    this.player.stop();
    sound.chair();
    set({ mode: 'rest' });
    if (eye < 1.3) say('say.sofa');
  }
  #standUp() { sound.chair(); this.player.eye = EYE_HEIGHT; this.player.moveTo(this.#rest!.from); set({ mode: 'walk' }); }

  onItem?: (item: 'pass' | 'key' | 'pin') => void;
  async #printer() {
    if (!this.#lastPass) { say('say.printerEmpty'); return; }
    sound.paper();
    await send('/badge/pickup');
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
    if (kind === 'submission' && solved().robot) { void this.#handOver(); return; }
    this.course.setCourse(PREVIEW);
    this.course.home();
    this.robot.show('wait', 'Waiting');
    if (game().mode === 'watch') this.setMode('tv');
  }
  skip() { this.#runsStopped = true; this.course.stop(); }

  /** The furniture makes room, and the robot opens the door to room 3. */
  async #handOver() {
    if (this.#handOverStarted) return;
    this.#handOverStarted = true;
    this.#runsStopped = true;
    this.course.stop();
    const suite = this.#suite().catch(() => {});
    this.course.setCourse({ id: 'empty', obstacles: [] });
    this.robot.show('happy', 'This way');
    // Continue in the middle of the room, with a free view of the robot and the door.
    this.player.enter('building', v3([3.4, MEETING.y + 2.1, 0]), -0.62);
    this.player.pitch = -0.08;
    this.setMode('walk');
    await this.#drive([cellCentre(9, 5), [SUITE_DOOR.x, 14.1, 0]], 1.3);
    sound.robot('goal', this.#robotAt());
    await suite;
    sound.unlock(DOORS.suite);
    await wait(500);
    this.world.shade('floor');
    this.world.stages.get('office')!.doors.suite.set(true);
    sound.door('heavy', DOORS.suite);
    say('say.robotDoor');
    await wait(1500);
    await this.#drive([[SUITE_DOOR.x, SUITE.y0 + 0.9, 0], [5.1, SUITE.y0 + 1.5, 0]], 0.9);
    this.robot.show('wait', 'After you');
  }

  #robotUse() {
    const s = solved();
    if (s.robot && !this.#handOverStarted) void this.#handOver();
    else say(game().hasKey ? 'say.robotFollow' : s.report ? 'say.robotSafe' : s.robot ? 'say.robotPaper' : 'say.robotWait');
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
    } catch {
      this.#safeKey!.visible = true;
      sound.bad();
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
    this.robot.show('run', 'Follow me');
    this.world.stages.get('office')!.doors.meeting.set(true);
    const y = -this.robot.root.position.z;
    await this.#drive([...(y > SUITE.y0 ? [[SUITE_DOOR.x, SUITE.y0 + 0.9, 0], [SUITE_DOOR.x, 14.2, 0]] as V3[] : []), ...(y > 9.1 ? [[6.3, 9.75, 0], [0.02, 9.8, 0], [0.02, 8.3, 0]] as V3[] : []), [-0.4, 6.4, 0], [-0.4, -9.6, 0], [0.95, -10.9, 0]], 2);
    this.#escorting = false;
    this.robot.show('wait', 'Service lift');
    sound.lift(this.#robotAt());
    if (this.world.current!.name === 'office') say('say.robotLift');
  }

  #moveRobot(dt: number) {
    const next = this.#path[0];
    if (!next) return;
    const p = this.robot.root.position, to = v3(next).setY(p.y).sub(p), distance = to.length();
    // The escort waits when the player falls behind.
    if (this.#escorting && p.distanceTo(this.player.position) > 4.6) { this.robot.show('wait', 'Waiting for you'); return; }
    if (this.#escorting) this.robot.show('run', 'Follow me');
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

  // ---------------------------------------------------------------- room 3: the papers sort themselves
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
    if (at(done + 1.3)) { suite.doors.safe.set(true); sound.play('safe', { at: back(suite.anchors.safe), gain: 2.2 }); say('say.board'); }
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
    if (b && !s.report && left > 0 && left < 60 && game().place === 'suite') sound.play('tick', { at: back(suite.anchors.board), gain: 1.6 });
  }

  // ---------------------------------------------------------------- stage changes
  async #travel(name: StageName, at: V3, yaw: number) {
    set({ fade: 1 });
    qa.mark('travel');
    try { await Promise.all([this.#ensure(name), wait(320)]); }
    catch (e) { set({ fade: 0, error: (e as Error).message }); return; }
    if (name === 'street') await this.world.warm(this.post);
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
    sound.door('heavy');
    await this.#travel('street', [LOBBY_DOOR[0] + 0.7, LOBBY_DOOR[1], 0.02], -Math.PI / 2);
    this.#enterLobby();
  }
  #enterLobby() {
    this.#path = [];
    this.#escorting = false;
    this.robot.place(-2.4, -2.4, 0.01, 0.8);
    this.robot.show('happy', 'Hello again');
    this.course.changed = true;
    set({ place: 'lobby', hasKey: true });
    say('say.robotLobby');
    const storm = this.world.storm!;
    storm.gentle = useSettings.getState().reduceMotion;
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
    this.robot.show('run', 'After me');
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
    if (before < 31 && this.#streetTime >= 31) void this.#finale();
  }
  async #finale() {
    if (document.pointerLockElement) document.exitPointerLock();
    set({ fade: 1, prompts: [], subtitle: undefined });
    await wait(700);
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
    if (!g.started || (qa.on && qa.shot)) { this.#idle(camera, dt); this.#look(camera); return; }
    const { mode } = g, street = world.current!.name === 'street';
    if (playing) {
      if (PROLOGUE.includes(mode) || mode === 'cutscene') { this.prologue.update(dt, camera); this.#look(camera); sound.listen(camera); sound.submerge(this.post.eyes.set(camera, this.prologue.surface, dt)); return; }
      sound.submerge(this.post.eyes.set(camera, undefined, dt));
      this.prologue.settle(dt);
      if (mode === 'walk') {
        this.player.setRobot(this.robot.root.position);
        this.player.update(dt, true);
        this.#footsteps(dt);
        this.#whistle(dt);
        this.#zones();
      }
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
      this.#tick();
      // What moves between the rooms takes the light of the room it is in.
      const far = this.robot.root.position.z < -SUITE.y0 && world.stages.has('suite');
      if (far !== this.#inSuite) { this.#inSuite = far; moving.copy(rooms[far ? 'suite' : 'office']); }
    }
    if (this.course.changed) { world.updateShadows(); this.course.changed = false; }

    if (g.menu === 'end') this.#rig.update(camera, { ...POSES.camD, at: [9.4 + Math.sin(world.time * 0.07) * 0.25, -25.5, 1.6] }, dt, undefined, 1);
    else if (mode === 'walk' || mode === 'rest') {
      this.player.placeCamera(camera);
      if (mode === 'walk') this.#pick(camera); else if (g.prompts[0]?.label !== 'act.stand') set({ prompts: [{ key: 'E', label: 'act.stand' }] });
    } else if (!PROLOGUE.includes(mode) && mode !== 'cutscene') this.#rig.update(camera, this.#pose(mode), dt, undefined, mode === 'watch' ? 3 : mode === 'reveal' ? 1.7 : 5.5);
    this.#look(camera);
    sound.listen(camera);

    const { pictures } = world.stages.get('office')!, fit = (el: HTMLElement | null, id: string, w: number, h: number) => { if (el) el.style.transform = quadTransform(pictures.get(id)!, camera, width, height, w, h); };
    if (mode === 'seat') { fit(this.screens.monitor, 'lockscreen', 1440, 812); fit(this.screens.note, 'note', 160, 160); fit(this.screens.standup, 'standup', 160, 126); }
    if (mode === 'tv') fit(this.screens.tv, 'tv', 1440, 811);
    const suite = world.stages.get('suite')?.pictures, lay = (el: HTMLElement | null, id: string) => { if (el && suite) el.style.transform = quadTransform(suite.get(id)!, camera, width, height, 1440, 812); };
    if (mode === 'desk') lay(this.screens.desk, 'briefing');
    if (mode === 'board') lay(this.screens.board, 'board');
  }

  /** Grade and visibility follow the camera; only what can be seen is drawn. */
  #look(camera: THREE.PerspectiveCamera) {
    const { world } = this, [x, y, z] = [camera.position.x, -camera.position.z, camera.position.y], street = world.current!.name === 'street';
    // The eye adapts to the dark lobby and back again on the way through the entrance.
    if (street) { this.post.set(world.renderer, GRADES.street, 1 + 2.2 * THREE.MathUtils.smoothstep(-x, -0.8, 1.2)); moving.gain.value = rooms.street.gain.value; return; }
    const inside = y < FIRE_DOOR.y && x > WELL.x0 && x < WELL.x1 && y > WELL.y0;
    const suite = world.stages.get('suite'), within = y > SUITE.y0;
    this.post.set(world.renderer, inside ? GRADES.stairs : within ? GRADES.suite : GRADES.office, 1);
    if (suite) {
      const { open } = world.stages.get('office')!.doors.suite;
      suite.root.visible = within || (open > 0 && y > 7);
      world.shade(within ? 'suite' : open > 0 ? 'floor' : 'office');
    }
    world.stages.get('stairs')!.root.visible = inside || (y > FIRE_DOOR.y && y < -2.5 && Math.abs(x) < 9);
    world.stages.get('office')!.root.visible = !inside || z > -1.4;
    // In the stairwell the sun lamp only matters for the view through the door.
    world.lamp.intensity = 15;
    world.glow.intensity = 0.32;
  }
  #inSuite = false;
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
    if (mode === 'desk') return POSES.briefing;
    if (mode === 'board') return POSES.board;
    if (mode === 'reveal') return this.#show < 0.4 ? POSES.briefing : this.#show < 2.2 ? { at: [3.2, 16.3, 1.95], look: [3.2, 20.6, 1.3], fov: 62 } : this.#show < FLIGHT - 1 ? { at: [0.35 + this.#show * 0.12, 16.2, 2.35], look: [3.5, 20.1, 1.05], fov: 60 } : { ...POSES.board, at: [3.3, 18.35, 1.8], fov: 52 };
    if (mode === 'watch') return POSES.overview;
    if (mode === 'keypad') { const [x, y, z] = this.world.stages.get('office')!.anchors.keypad; return { at: [x - 0.1, -z - 0.62, y + 0.06], look: [x + 0.1, -z, y], fov: 46 }; }
    return turn(this.#zoomPose!, 0.2);
  }

  /** Behind the menu the camera floats in the stairwell; the photo tool uses fixed cameras. */
  #idle(camera: THREE.PerspectiveCamera, dt: number) {
    const t = this.world.time, shot = qa.on && qa.shot ? (POSES as Record<string, Pose>)[qa.shot] : undefined;
    this.robot.update(dt, t);
    if (shot) { this.#rig.cut(); this.#rig.update(camera, shot, 1); if (qa.shot!.startsWith('camP')) this.#photo(camera, qa.shot!); return; }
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
    if (id === 'camP3') { this.prologue.burst = 1.15; this.world.surge!.update(1.15); water.level = 0.82; water.update(1.15, v3([0, -13.8, 0]), 0.3, 1); this.world.stages.get('stairs')!.doors.fire.set(true, true); this.world.stages.get('stairs')!.doors.fire.group.rotation.y = 1.08; return; }
    this.world.stages.get('stairs')!.doors.fire.set(false, true);
    water.level = WATER_LEVEL.high;
    water.update(4, v3([p.at[0] + 0.2, p.at[1] + 0.55, 0]), 0.9, 0);
    if (id === 'camP1') { camera.rotateZ(-0.087); camera.updateMatrixWorld(); }
  }

  #zones() {
    const g = game();
    if (this.world.current!.name === 'street') return;
    const { x, z } = this.player.position, y = -z, inside = y > MEETING.y + 0.1 && x > MEETING.x, well = y < FIRE_DOOR.y - 0.1 && x > WELL.x0 && x < WELL.x1 && y > WELL.y0, place = well ? 'stairs' : y > SUITE.y0 ? 'suite' : inside ? 'meeting' : 'office';
    if (place !== g.place) { set({ place }); if (place === 'stairs' || place === 'suite') sound.ambience(place); else if (g.place === 'stairs' || g.place === 'suite') sound.ambience('office'); }
    if (place === 'suite' && !this.#welcome) { this.#welcome = true; say('say.suite', 'say.memo1', 'say.memo2'); }
    if (place === 'meeting' && !this.#greeted && !solved().robot) {
      this.#greeted = true;
      sound.robot('hello', this.#robotAt());
      this.robot.wave(2);
      say('say.robotHello');
    }
  }
  #footsteps(dt: number) {
    this.#steps += this.player.moving * dt;
    if (game().place === 'suite' && this.world.papers!.stir(this.player.position, this.player.moving, dt)) sound.rustle();
    // The stride grows with the speed.
    if (this.#steps < 0.5 + this.player.moving * 0.2) return;
    this.#steps = 0;
    const { place, soaked } = game(), wet = soaked > 0;
    sound.step(place === 'street' ? 'wet' : place === 'suite' ? 'wood' : place === 'stairs' ? 'stone' : place === 'lobby' ? 'tile' : 'carpet', wet ? 1.3 : 0.9, wet);
    if (wet && (place === 'office' || place === 'meeting')) this.#prints.step(this.player.position, this.player.yaw, soaked / 120);
  }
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
  c.font = `700 ${h * 0.2}px 'Inter Variable', sans-serif`; c.fillText('GUEST', w * 0.06, h * 0.4);
  c.font = `500 ${h * 0.11}px 'Inter Variable', sans-serif`; c.fillText('Kate Horvath', w * 0.06, h * 0.6); c.fillText('Meeting 2 · until 6:30 PM', w * 0.06, h * 0.76);
  for (let i = 0, x = w * 0.66; x < w * 0.94; i++) { const b = 2 + ((i * 7) % 5); if (i % 2) c.fillRect(x, h * 0.3, b, h * 0.34); x += b; }
  // Fine raster of the card printer.
  c.globalAlpha = 0.05; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1); c.globalAlpha = 1;
}
