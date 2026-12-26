import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three/webgpu';
import { BELOW, BELT, BOARD, CANTEEN, CONSOLE, CONSOLE_BELOW, DIRECTOR, DISPATCH, FLAPS, MEETING, POSTERS, PRINTER, SORTING, STUDIO, SUITE, TARGET, toWorld, type StageName, type V3 } from '@tumblewright/scene';
import { t } from '../i18n';
import { qa } from '../qa';
import { useSession } from '../session';
import { useSettings, type Quality } from '../settings';
import { handheld } from '../ui/device';
import type { Picture } from './labels';
import { Pace } from './pace';
import { Post, PRESETS } from './post';
import { seeAll } from './models';
import { World } from './world';

/** Camera position, look-at point (Blender axes) and vertical field of view. */
export interface Pose { at: V3; look: V3; fov: number }
/** Vertical field of view of a 36 mm lens at 16:9. */
export const lens = (mm: number) => THREE.MathUtils.radToDeg(2 * Math.atan((18 / mm) * (9 / 16)));
const m = (x: number, y: number, z: number): V3 => [MEETING.x + x, MEETING.y + y, z];
export const POSES = {
  // The cameras of the reference renders (tools/blender/scenes).
  camA: { at: [0.25, -7.6, 1.68], look: [3.9, -1, 1], fov: lens(27) },
  camP1: { at: [-0.65, -16.1, 1.05], look: [0.35, -12.2, 0.95], fov: lens(22) },
  camP2: { at: [0, -13.55, 1.6], look: [0.35, -12.2, 1.05], fov: lens(24) },
  camP3: { at: [0, -13.8, 1.55], look: [0.4, -11.1, 0.5], fov: lens(24) },
  // The flood later on: from the middle of the room, and what is left when it has gone.
  camP4: { at: [0.5, -5.2, 1.55], look: [0.3, -12, 0.55], fov: lens(20) },
  camP5: { at: [-1.5, -4.2, 1.65], look: [0.8, -11.5, 0.2], fov: lens(20) },
  camP6: { at: [0.3, -8.2, 1.65], look: [1.2, -2.2, 0], fov: lens(20) },
  camP7: { at: [0.3, -14.25, 1.5], look: [0.3, -15.7, 7], fov: lens(16) },
  camP9: { at: [1.55, -6.1, 1.6], look: [0.35, -10.6, 0.25], fov: lens(20) },
  camP8: { at: [1.7, -16.75, 3.2], look: [-0.9, -13.2, 0.3], fov: lens(17) },
  kitchen: { at: [-5.9, -13.6, 1.6], look: [-8.4, -15, 1.05], fov: lens(20) },
  sofa: { at: [4.5, -9.95, 1.4], look: [6.25, -8.65, 0.5], fov: lens(24) },
  partition: { at: [-1.9, 6.4, 1.55], look: [0.4, 9, 1.1], fov: lens(22) },
  neighbour: { at: [-4.6, 7, 1.5], look: [-6.3, 9, 1.1], fov: lens(26) },
  entry: { at: [1.8, -19.3, 1.6], look: [-0.4, -21, 1.25], fov: lens(20) },
  innerDoor: { at: [5, 12.7, 1.55], look: [6.2, 15, 1.1], fov: lens(24) },
  camD: { at: [9.4, -25.5, 1.6], look: [8, 15, 6.5], fov: lens(20) },
  desk: { at: [TARGET.x + 0.07, TARGET.y - 0.98, 1.17], look: [TARGET.x + 0.07, TARGET.monitorY, 0.99], fov: lens(30) },
  screen: { at: [TARGET.x + 0.02, TARGET.y - 0.66, 1.1], look: [TARGET.x + 0.02, TARGET.monitorY, 1.035], fov: 33 },
  note: { at: [TARGET.x + 0.235, TARGET.monitorY - 0.205, 1.165], look: [TARGET.x + 0.27, TARGET.monitorY - 0.015, 1.13], fov: 25 },
  overview: { at: m(0.62, 0.62, 2.62), look: m(3.85, 2.55, 0), fov: 64 },
  ceiling: { at: m(4, 3, 2.58), look: m(4, 3.0001, 0), fov: 88 },
  tv: { at: m(4, 4.72, 1.62), look: m(4, 5.95, 1.62), fov: 45 },
  // Room 3: the console, the machine while it runs, and the look from the door.
  sorter: { at: [CONSOLE.x, CONSOLE.y - 0.98, CONSOLE.z + 0.02], look: [CONSOLE.x, CONSOLE.y, CONSOLE.z], fov: 38 },
  line: { at: [4.95, SORTING.y0 + 1.75, 1.98], look: [2.55, BELT.y + 0.1, 0.98], fov: 58 },
  sorting: { at: [6.55, SORTING.y0 + 0.55, 1.7], look: [1.9, SORTING.y0 + 3.7, 0.95], fov: lens(20) },
  belt: { at: [0.1, SORTING.y0 + 2.2, 1.5], look: [3.1, BELT.y + 0.25, 0.95], fov: lens(24) },
  // Room 4: the screen on the desk, the big one on the wall, the look from the corner, and the safe.
  briefing: { at: [DIRECTOR.x + 0.02, DIRECTOR.y - 0.41, 1.1], look: [DIRECTOR.x + 0.02, DIRECTOR.monitorY, 1.055], fov: 33 },
  meeting: { at: [0.75, MEETING.y + 0.75, 1.68], look: [4.7, MEETING.y + 4.2, 0.72], fov: lens(20) },
  board: { at: [BOARD.x, BOARD.y - 2.15, BOARD.z], look: [BOARD.x, BOARD.y, BOARD.z], fov: 44 },
  suite: { at: [6.2, SUITE.y0 + 0.55, 1.72], look: [2.2, SUITE.y0 + 5.2, 0.95], fov: lens(21) },
  // Rooms 5 and 6 below the office: console, the machine at work, the look from the door and from the middle.
  dispatchConsole: { at: [CONSOLE_BELOW.dispatch.x, CONSOLE_BELOW.dispatch.y - 0.98, DISPATCH.z + 1.45], look: [CONSOLE_BELOW.dispatch.x, CONSOLE_BELOW.dispatch.y, DISPATCH.z + 1.43], fov: 38 },
  dispatchRun: { at: [2.7, -9.6, DISPATCH.z + 1.95], look: [4.35, -6.1, DISPATCH.z + 1.6], fov: 64 },
  dispatch: { at: [0.35, -11.35, DISPATCH.z + 1.68], look: [3.35, -7.4, DISPATCH.z + 1.3], fov: lens(20) },
  dispatchDesk: { at: [3.1, -9.75, DISPATCH.z + 1.62], look: [4.75, -7.2, DISPATCH.z + 1.1], fov: lens(24) },
  dispatchBack: { at: [2.9, -7.3, DISPATCH.z + 1.65], look: [1.2, -11.2, DISPATCH.z + 1.3], fov: lens(20) },
  studioConsole: { at: [CONSOLE_BELOW.studio.x, CONSOLE_BELOW.studio.y - 0.98, STUDIO.z + 1.45], look: [CONSOLE_BELOW.studio.x, CONSOLE_BELOW.studio.y, STUDIO.z + 1.43], fov: 38 },
  studioPrint: { at: [1.75, PRINTER.y - 0.35, STUDIO.z + 1.68], look: [0.12, PRINTER.y, STUDIO.z + 0.82], fov: 52 },
  studioPosters: { at: [POSTERS.x[1], BELOW.y1 - 2.35, STUDIO.z + 1.6], look: [POSTERS.x[1], BELOW.y1, STUDIO.z + POSTERS.z - 0.03], fov: 50 },
  studio: { at: [0.35, -11.35, STUDIO.z + 1.68], look: [2.75, -7.3, STUDIO.z + 1.2], fov: lens(20) },
  studioTable: { at: [3.35, -7.15, STUDIO.z + 1.62], look: [5, -9.1, STUDIO.z + 0.95], fov: lens(24) },
  studioBack: { at: [4.6, -6.7, STUDIO.z + 1.65], look: [1.4, -11.2, STUDIO.z + 1.15], fov: lens(20) },
  canteenConsole: { at: [CONSOLE_BELOW.canteen.x, CONSOLE_BELOW.canteen.y - 0.98, CANTEEN.z + 1.45], look: [CONSOLE_BELOW.canteen.x, CONSOLE_BELOW.canteen.y, CANTEEN.z + 1.43], fov: 38 },
  canteenBoard: { at: [FLAPS.x + 0.1, FLAPS.y - 2.9, CANTEEN.z + 1.85], look: [FLAPS.x + 0.1, FLAPS.y, CANTEEN.z + FLAPS.z - 0.12], fov: 46 },
  canteen: { at: [0.35, -11.35, CANTEEN.z + 1.68], look: [3.3, -7.3, CANTEEN.z + 1.3], fov: lens(20) },
  canteenBench: { at: [3.9, -10.9, CANTEEN.z + 1.62], look: [0.1, -8.7, CANTEEN.z + 1.05], fov: lens(22) },
  canteenBack: { at: [1.3, -7.95, CANTEEN.z + 1.65], look: [5.9, -9.9, CANTEEN.z + 0.95], fov: lens(20) },
  canteenBar: { at: [2.4, -8.7, CANTEEN.z + 1.6], look: [3.6, -6.6, CANTEEN.z + 1.15], fov: lens(22) },
  canteenExit: { at: [5.3, -8.6, CANTEEN.z + 1.65], look: [6.2, -6, CANTEEN.z + 1.25], fov: lens(22) },
  /** The landing with its door and the grille over the way down. */
  landing: { at: [1.75, -15.4, DISPATCH.z + 2.25], look: [-0.15, -12.4, DISPATCH.z + 1.05], fov: lens(20) },
  chaos: { at: [-0.35, SUITE.y0 + 0.55, 2.5], look: [3.7, SUITE.y0 + 5.1, 0.85], fov: lens(20) },
} satisfies Record<string, Pose>;
// The photo tool moves the camera to places of its own.
if (qa.on) Object.assign(window, { __poses: POSES });

export class CameraRig {
  #position = new THREE.Vector3();
  #look = new THREE.Vector3();
  #fov = 50;
  #started = false;
  /** Continues from the current view of the player. */
  start(camera: THREE.PerspectiveCamera) {
    this.#position.copy(camera.position);
    this.#look.copy(camera.position).add(camera.getWorldDirection(new THREE.Vector3()));
    this.#fov = camera.fov;
    this.#started = true;
  }
  cut() { this.#started = false; }
  /** Moves smoothly towards the pose; narrow windows get a wider view, so nothing important is cut off. */
  update(camera: THREE.PerspectiveCamera, pose: Pose, dt: number, parallax?: { x: number; y: number }, speed = 5) {
    const k = this.#started ? 1 - Math.exp(-dt * speed) : 1, p = new THREE.Vector3(...toWorld(pose.at)), l = new THREE.Vector3(...toWorld(pose.look));
    if (parallax) p.add(new THREE.Vector3(parallax.x * 0.035, parallax.y * -0.018, 0));
    this.#started = true;
    this.#position.lerp(p, k);
    this.#look.lerp(l, k);
    this.#fov += (pose.fov - this.#fov) * k;
    const fit = Math.max(1, 1.6 / camera.aspect);
    camera.position.copy(this.#position);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.#look);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(this.#fov / 2)) * fit));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}

/** CSS matrix3d that maps a w x h element onto the projected quad of a picture. */
export function quadTransform(picture: Picture, camera: THREE.Camera, width: number, height: number, w: number, h: number): string {
  const { width: pw, height: ph } = picture.geometry.parameters;
  picture.updateWorldMatrix(true, false);
  const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => {
    const v = new THREE.Vector3((x * pw) / 2, (y * ph) / 2, 0).applyMatrix4(picture.matrixWorld).project(camera);
    return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height];
  });
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners;
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det, k = (dx1 * sy - sx * dy1) / det;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, d = y1 - y0 + g * y1, e = y3 - y0 + k * y3;
  // Firefox cuts pieces off the letters wherever the divisor of the perspective is above 1. Only ratios count, so the largest one becomes 1.
  const top = Math.max(1, 1 + g, 1 + k, 1 + g + k);
  return `matrix3d(${[a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, top, 0, x0, y0, 0, 1].map((v) => (v / top).toFixed(8)).join(',')})`;
}

export interface Frame { world: World; post: Post; camera: THREE.PerspectiveCamera; width: number; height: number; dt: number }
interface Props { stages: StageName[]; /** Decides how much of the office is loaded. */ page?: World['page']; onReady(f: Frame): Promise<void> | void; onFrame(f: Frame): void; onError(e: Error): void; /** Frames are drawn only while this is true. */ running?: boolean; /** Something lies over the whole view: the world goes on, but nothing is drawn. */ covered?: boolean }

let preset: Quality | undefined;
/** The preset of this page. Materials and textures belong to one renderer, so a new preset waits for the reload that the menu does. */
const pageQuality = () => (preset ??= useSettings.getState().quality);

function Scene({ stages, page = 'game', onReady, onFrame, onError, running = true, covered = false }: Props) {
  const { gl, scene, camera, size } = useThree(), setDpr = useThree((s) => s.setDpr), [made, setMade] = useState<{ world: World; post: Post }>(), quality = pageQuality(), started = useRef(false);
  const pace = useRef(new Pace(PRESETS[quality].minScale, PRESETS[quality].scale, handheld)), renderer = gl as unknown as THREE.WebGPURenderer;
  const frame = (w: World, post: Post, dt: number): Frame => ({ world: w, post, camera: camera as THREE.PerspectiveCamera, width: size.width, height: size.height, dt });
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const w = new World(renderer, scene as never, useSession.getState().state!.note, quality);
      w.page = page;
      qa.mark('renderer');
      for (const s of stages) { await w.load(s); qa.mark(s); }
      w.activate(stages[0]);
      qa.mark('activate');
      Object.assign(camera, { near: 0.04, far: 1200 });
      seeAll(camera);
      w.water?.simplifyMirror(camera as never);
      const post = new Post(renderer, scene as never, camera as never, quality, w.sun);
      await onReady(frame(w, post, 0));
      setMade({ world: w, post });
      qa.mark('shown');
    })().catch(onError);
  }, []);
  // A priority above zero hands the drawing to the pipeline.
  useFrame((_, dt) => {
    if (!made || !running) return;
    const { world, post } = made, step = qa.on ? 1 / 60 : Math.min(dt, 0.1);
    world.update(step, camera, world.shut(camera.position));
    onFrame(frame(world, post, step));
    if (covered) return;
    world.below(camera);
    // Shaders may be compiling for another target right now; that work leaves its target behind whenever it pauses.
    renderer.setRenderTarget(null);
    post.render();
    qa.frame(renderer, dt);
    const scale = qa.on && !qa.pace ? undefined : pace.current.add(dt);
    qa.scale = pace.current.scale;
    if (scale) setDpr(Math.min(2, devicePixelRatio) * scale);
  }, 1);
  return null;
}

/** The system may take the graphics away, above all from a page in the background. The page starts again at its checkpoint; if that does not help, it says so. */
function lost(fail: (e: Error) => void) {
  const again = () => {
    const last = Number(sessionStorage.getItem('tw-lost'));
    sessionStorage.setItem('tw-lost', String(Date.now()));
    if (Date.now() - last < 60_000) fail(new Error(t('phone.lost'))); else location.reload();
  };
  if (document.hidden) document.addEventListener('visibilitychange', again, { once: true }); else again();
}

export function View3D(props: Props) {
  const quality = pageQuality();
  return (
    <Canvas dpr={Math.min(2, devicePixelRatio) * PRESETS[quality].scale} style={{ position: 'absolute', inset: 0 }}
      gl={async (p) => {
        const renderer = new THREE.WebGPURenderer({ canvas: p.canvas as HTMLCanvasElement, antialias: false, powerPreference: 'high-performance', forceWebGL: qa.webgl });
        await renderer.init();
        const report = renderer.onDeviceLost.bind(renderer);
        renderer.onDeviceLost = (info) => { report(info); lost(props.onError); };
        return renderer as never;
      }}>
      <Scene {...props} />
    </Canvas>
  );
}
