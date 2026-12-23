export type RGB = [number, number, number];
export interface Surface {
  /** Linear colours; the texture varies between them. */
  c: RGB; c2?: RGB;
  rough: number; metal?: number;
  /** Texture: pattern, edge length of the repeating tile in metres, noise cells per tile, bump depth. */
  tex?: { kind: 'noise' | 'tiles' | 'planks' | 'wood' | 'weave' | 'keys' | 'brushed' | 'checker' | 'bricks'; m: number; cells?: number; bump?: number; seam?: RGB; n?: number };
  emit?: RGB; emitPower?: number;
  /** Radiance used by the light baker when it differs from the visible glow. */
  bakePower?: number;
  glass?: number; coat?: number; outdoor?: boolean; doubleSide?: boolean; leaf?: boolean;
  /** Height of the tide mark in metres. */
  wet?: number;
  /** Rain-soaked ground: share of the area under puddles. */
  rain?: number;
}

/** Walls that stood in the flood up to this height stay dark and glossy. */
const WET_WALL = 0.96;
const n = (m: number, cells: number, bump: number): Surface['tex'] => ({ kind: 'noise', m, cells, bump });

/** Patterns that the player sees from close by: Standard and High load them once more in twice the detail. */
export const SHARP: MaterialName[] = ['carpet', 'oak', 'parquet', 'tileDark'];

/** Colours and roughness come from the reference Blender scripts of the specification. */
export const PALETTE = {
  carpet: { c: [0.155, 0.165, 0.18], c2: [0.11, 0.12, 0.135], rough: 0.95, tex: { kind: 'tiles', m: 1, n: 2, cells: 512, bump: 0.3, seam: [0.09, 0.096, 0.108] } },
  wall: { c: [0.82, 0.81, 0.78], c2: [0.79, 0.78, 0.75], rough: 0.85, tex: n(1.5, 600, 0.1) },
  accent: { c: [0.165, 0.234, 0.224], c2: [0.15, 0.213, 0.203], rough: 0.9, tex: n(1.5, 600, 0.12) },
  ceiling: { c: [0.86, 0.86, 0.85], c2: [0.8, 0.8, 0.79], rough: 0.9, tex: { kind: 'tiles', m: 1.2, n: 2, cells: 200, bump: 0.15, seam: [0.45, 0.45, 0.45] } },
  laminate: { c: [0.86, 0.85, 0.82], c2: [0.84, 0.83, 0.8], rough: 0.36, tex: n(0.8, 900, 0.025) },
  oak: { c: [0.55, 0.38, 0.22], c2: [0.4, 0.25, 0.13], rough: 0.45, coat: 0.2, tex: { kind: 'wood', m: 1.2, bump: 0.1 } },
  parquet: { c: [0.4, 0.25, 0.14], c2: [0.22, 0.125, 0.065], rough: 0.4, coat: 0.25, tex: { kind: 'planks', m: 1.92, n: 12, bump: 0.12, seam: [0.06, 0.035, 0.02] } },
  alu: { c: [0.62, 0.63, 0.65], rough: 0.35, metal: 1 },
  anthracite: { c: [0.045, 0.047, 0.05], c2: [0.05, 0.052, 0.055], rough: 0.46, metal: 0.6, tex: n(0.5, 560, 0.06) },
  chrome: { c: [0.9, 0.9, 0.9], rough: 0.12, metal: 1 },
  plastic: { c: [0.018, 0.018, 0.02], c2: [0.026, 0.026, 0.028], rough: 0.42, tex: n(0.15, 120, 0.06) },
  fabric: { c: [0.035, 0.037, 0.042], c2: [0.06, 0.062, 0.068], rough: 0.95, tex: { kind: 'weave', m: 0.12, n: 48, bump: 0.6 } },
  fabricBlue: { c: [0.05, 0.06, 0.075], c2: [0.08, 0.09, 0.11], rough: 0.95, tex: { kind: 'weave', m: 0.12, n: 48, bump: 0.6 } },
  felt: { c: [0.2, 0.25, 0.23], c2: [0.15, 0.19, 0.17], rough: 1, tex: n(0.11, 128, 0.35) },
  felt2: { c: [0.3, 0.31, 0.33], c2: [0.24, 0.25, 0.27], rough: 1, tex: n(0.11, 128, 0.35) },
  screenOff: { c: [0.004, 0.004, 0.005], rough: 0.07 },
  ceramic: { c: [0.88, 0.88, 0.86], rough: 0.1, coat: 0.5 },
  ceramicBlue: { c: [0.12, 0.25, 0.42], rough: 0.12, coat: 0.5 },
  coffee: { c: [0.035, 0.016, 0.007], rough: 0.08 },
  steel: { c: [0.55, 0.6, 0.62], rough: 0.25, metal: 0.9 },
  paper: { c: [0.9, 0.9, 0.88], c2: [0.86, 0.86, 0.84], rough: 0.8, tex: n(0.3, 500, 0.05) },
  postitPink: { c: [0.97, 0.6, 0.66], rough: 0.8 },
  noteYellow: { c: [0.95, 0.82, 0.22], rough: 0.8 }, noteRed: { c: [0.98, 0.55, 0.62], rough: 0.8 },
  noteBlue: { c: [0.45, 0.8, 0.95], rough: 0.8 }, noteGreen: { c: [0.6, 0.9, 0.45], rough: 0.8 },
  soil: { c: [0.06, 0.045, 0.035], c2: [0.02, 0.016, 0.012], rough: 1, tex: n(0.3, 40, 1) },
  pot: { c: [0.8, 0.79, 0.76], c2: [0.75, 0.74, 0.71], rough: 0.5, tex: n(0.4, 40, 0.06) },
  keys: { c: [0.05, 0.05, 0.055], c2: [0.06, 0.06, 0.065], rough: 0.5, tex: { kind: 'keys', m: 0.152, n: 8, bump: 1, seam: [0.008, 0.008, 0.008] } },
  cork: { c: [0.55, 0.4, 0.25], c2: [0.36, 0.24, 0.13], rough: 0.95, tex: n(0.4, 90, 0.6) },
  whiteboard: { c: [0.9, 0.9, 0.9], rough: 0.1, coat: 0.6 },
  frost: { c: [0.92, 0.93, 0.94], rough: 0.5, glass: 0.72 },
  glass: { c: [0.75, 0.82, 0.8], rough: 0.03, glass: 0.1 },
  threadPale: { c: [0.5, 0.47, 0.4], rough: 0.8 },
  /** The cut edge of a thick pane collects the light of the whole sheet. */
  glassEdge: { c: [0.1, 0.34, 0.27], rough: 0.12, emit: [0.05, 0.2, 0.15], emitPower: 0.35, bakePower: 0 },
  wireGlass: { c: [0.75, 0.82, 0.8], rough: 0.03, glass: 0.1 },
  door: { c: [0.36, 0.38, 0.4], c2: [0.33, 0.35, 0.37], rough: 0.5, tex: n(0.8, 800, 0.05) },
  notebook: { c: [0.05, 0.09, 0.17], rough: 0.6 },
  cardboard: { c: [0.465, 0.32, 0.183], c2: [0.42, 0.283, 0.158], rough: 0.88, tex: n(0.5, 420, 0.07) },
  boxTape: { c: [0.55, 0.42, 0.25], rough: 0.3 },
  tape: { c: [0.86, 0.86, 0.82], c2: [0.76, 0.76, 0.72], rough: 0.6, tex: n(0.2, 80, 0.1) },
  tapeGoal: { c: [0.85, 0.5, 0.05], rough: 0.6 },
  shell: { c: [0.69, 0.7, 0.71], c2: [0.665, 0.675, 0.685], rough: 0.34, coat: 0.3, tex: n(0.4, 420, 0.03) },
  robotDark: { c: [0.03, 0.03, 0.035], rough: 0.35 },
  rubber: { c: [0.02, 0.02, 0.02], c2: [0.035, 0.035, 0.035], rough: 0.85, tex: n(0.1, 40, 0.3) },
  drumRed: { c: [0.55, 0.06, 0.04], rough: 0.5 },
  cable: { c: [0.08, 0.08, 0.09], rough: 0.6 },
  binMetal: { c: [0.25, 0.27, 0.3], rough: 0.5, metal: 0.8 },
  brass: { c: [0.83, 0.62, 0.28], rough: 0.25, metal: 1 },
  concrete: { c: [0.52, 0.51, 0.49], c2: [0.42, 0.41, 0.39], rough: 0.85, tex: n(2, 260, 0.3) },
  tileDark: { c: [0.24, 0.24, 0.25], c2: [0.19, 0.19, 0.2], rough: 0.4, tex: { kind: 'tiles', m: 1.2, n: 2, cells: 120, bump: 0.2, seam: [0.1, 0.1, 0.1] } },
  bookA: { c: [0.3, 0.07, 0.05], rough: 0.7 }, bookB: { c: [0.06, 0.15, 0.22], rough: 0.7 }, bookC: { c: [0.55, 0.5, 0.4], rough: 0.7 },
  exitGreen: { c: [0.01, 0.2, 0.06], rough: 0.5, emit: [0.03, 0.75, 0.22], emitPower: 1.1 },
  panel: { c: [1, 1, 1], rough: 0.5, emit: [1, 0.95, 0.88], emitPower: 2.2, bakePower: 5.5 },
  /** A ceiling light without power: the diffuser has yellowed. */
  panelOff: { c: [0.7, 0.69, 0.64], rough: 0.42 },
  downlight: { c: [1, 1, 1], rough: 0.5, emit: [1, 0.95, 0.88], emitPower: 6, bakePower: 0 },
  led: { c: [0, 0, 0], rough: 0.4, emit: [0.2, 0.55, 1], emitPower: 3 },

  // Sorting room
  epoxy: { c: [0.3, 0.325, 0.335], c2: [0.25, 0.27, 0.28], rough: 0.34, coat: 0.35, tex: n(2.4, 40, 0.03) },
  guardYellow: { c: [0.8, 0.5, 0.045], c2: [0.7, 0.43, 0.04], rough: 0.42, coat: 0.3, tex: n(0.8, 800, 0.05) },
  foam: { c: [0.09, 0.1, 0.12], c2: [0.06, 0.066, 0.08], rough: 1, tex: n(0.12, 60, 0.8) },
  tapeRed: { c: [0.5, 0.02, 0.015], rough: 0.32 }, tapeBlue: { c: [0.012, 0.075, 0.42], rough: 0.32 },
  boxWhite: { c: [0.68, 0.67, 0.62], c2: [0.6, 0.59, 0.55], rough: 0.82, tex: n(0.5, 420, 0.05) },

  // Dispatch
  checker: { c: [0.56, 0.5, 0.4], c2: [0.03, 0.062, 0.048], rough: 0.32, coat: 0.25, tex: { kind: 'checker', m: 0.8, n: 4, cells: 160, bump: 0.12, seam: [0.05, 0.05, 0.042] } },
  plasterWarm: { c: [0.76, 0.64, 0.46], c2: [0.7, 0.575, 0.4], rough: 0.9, tex: n(1.6, 420, 0.16) },
  panelGreen: { c: [0.042, 0.122, 0.09], c2: [0.034, 0.102, 0.075], rough: 0.38, coat: 0.3, tex: n(0.7, 520, 0.05) },
  enamelGreen: { c: [0.035, 0.36, 0.13], rough: 0.24, coat: 0.6 }, enamelAmber: { c: [0.82, 0.36, 0.025], rough: 0.24, coat: 0.6 }, enamelBlue: { c: [0.035, 0.16, 0.55], rough: 0.24, coat: 0.6 },
  leather: { c: [0.15, 0.062, 0.028], c2: [0.1, 0.04, 0.02], rough: 0.5, tex: n(0.16, 90, 0.35) },
  lampGreen: { c: [0.01, 0.16, 0.07], rough: 0.12, coat: 0.7, emit: [0.05, 0.7, 0.25], emitPower: 0.35 },
  lampWhite: { c: [0.85, 0.8, 0.7], rough: 0.4, emit: [1, 0.72, 0.42], emitPower: 1.3, bakePower: 0 },
  bulbWarm: { c: [1, 0.9, 0.7], rough: 0.3, emit: [1, 0.72, 0.4], emitPower: 9, bakePower: 0 },
  bakeLamp: { c: [0, 0, 0], rough: 1, emit: [1, 0.72, 0.44], bakePower: 34 },
  tubeGlass: { c: [0.6, 0.72, 0.68], rough: 0.05, glass: 0.15 },

  // Print studio
  brickWhite: { c: [0.8, 0.79, 0.76], c2: [0.7, 0.69, 0.66], rough: 0.7, tex: { kind: 'bricks', m: 0.96, n: 4, cells: 220, bump: 0.6, seam: [0.64, 0.63, 0.6] } },
  paleFloor: { c: [0.56, 0.55, 0.52], c2: [0.47, 0.46, 0.44], rough: 0.36, coat: 0.3, tex: n(2.4, 60, 0.03) },
  coral: { c: [0.78, 0.2, 0.12], c2: [0.72, 0.175, 0.105], rough: 0.55, tex: n(1.2, 600, 0.06) },
  matTeal: { c: [0.02, 0.17, 0.16], c2: [0.017, 0.15, 0.142], rough: 0.7, tex: n(0.3, 400, 0.06) },
  inkCyan: { c: [0.02, 0.36, 0.6], rough: 0.3, coat: 0.3 }, inkMagenta: { c: [0.62, 0.03, 0.22], rough: 0.3, coat: 0.3 }, inkYellow: { c: [0.88, 0.6, 0.03], rough: 0.3, coat: 0.3 },
  bakeSpot: { c: [0, 0, 0], rough: 1, emit: [1, 0.93, 0.84], bakePower: 26 },

  // Stairwell (flood.py)
  stairPaint: { c: [0.48, 0.5, 0.47], c2: [0.43, 0.45, 0.42], rough: 0.84, wet: WET_WALL, tex: n(2.4, 800, 0.09) },
  stairConcrete: { c: [0.42, 0.42, 0.41], c2: [0.32, 0.32, 0.31], rough: 0.85, tex: n(1.2, 60, 0.3) },
  stairSteel: { c: [0.08, 0.085, 0.09], rough: 0.45, metal: 0.7 },
  safetyYellow: { c: [0.75, 0.53, 0.13], c2: [0.6, 0.42, 0.11], rough: 0.58, wet: WET_WALL, tex: n(0.8, 700, 0.05) },
  fireDoor: { c: [0.11, 0.15, 0.17], c2: [0.14, 0.18, 0.2], rough: 0.46, metal: 0.3, wet: WET_WALL, tex: n(0.9, 800, 0.05) },
  brushed: { c: [0.66, 0.67, 0.68], c2: [0.6, 0.61, 0.62], rough: 0.32, metal: 1, tex: { kind: 'brushed', m: 0.4, bump: 0.03 } },
  pipeRed: { c: [0.45, 0.03, 0.02], rough: 0.4, metal: 0.2 },
  plasticWhite: { c: [0.82, 0.82, 0.8], c2: [0.76, 0.76, 0.73], rough: 0.45, tex: n(0.3, 360, 0.03) },
  cabinetGrey: { c: [0.5, 0.52, 0.53], c2: [0.475, 0.495, 0.505], rough: 0.48, metal: 0.2, tex: n(0.6, 640, 0.07) },
  signPlate: { c: [0.05, 0.055, 0.06], rough: 0.4 },
  lensDead: { c: [0.45, 0.45, 0.42], rough: 0.25 },
  bulkheadLit: { c: [1, 1, 1], rough: 0.4, emit: [1, 0.86, 0.66], emitPower: 6, bakePower: 0 },
  duskGlass: { c: [0.2, 0.24, 0.3], rough: 0.3, emit: [0.42, 0.56, 0.82], emitPower: 0.55, bakePower: 0 },
  bakeWarm: { c: [0, 0, 0], rough: 1, emit: [1, 0.9, 0.78], bakePower: 8 },
  bakeGreen: { c: [0, 0, 0], rough: 1, emit: [0.1, 1, 0.4], bakePower: 1.1 },
  bakeDusk: { c: [0, 0, 0], rough: 1, emit: [0.5, 0.64, 0.95], bakePower: 1.3 },
  ceilingTile: { c: [0.7, 0.7, 0.67], c2: [0.58, 0.58, 0.55], rough: 0.8, tex: n(0.6, 120, 0.3) },
  wetPaper: { c: [0.5, 0.5, 0.46], c2: [0.4, 0.4, 0.37], rough: 0.35, tex: n(0.2, 60, 0.15) },
  wetCard: { c: [0.3, 0.2, 0.11], c2: [0.2, 0.13, 0.07], rough: 0.72, tex: n(0.5, 60, 0.25) },
  bottlePlastic: { c: [0.35, 0.5, 0.62], rough: 0.08, glass: 0.45 },
  capBlue: { c: [0.05, 0.25, 0.65], rough: 0.4 },

  // Outdoors
  leaves: { c: [0.1, 0.17, 0.04], c2: [0.3, 0.32, 0.08], rough: 0.6, leaf: true, outdoor: true, doubleSide: true },
  blades: { c: [0.07, 0.13, 0.05], rough: 0.4, doubleSide: true },
  bark: { c: [0.1, 0.085, 0.07], c2: [0.04, 0.035, 0.03], rough: 0.95, outdoor: true, tex: n(0.8, 24, 1) },
  grass: { c: [0.1, 0.16, 0.05], c2: [0.2, 0.24, 0.08], rough: 1, outdoor: true, tex: n(6, 128, 0.6) },
  farBuilding: { c: [0.2, 0.21, 0.22], c2: [0.13, 0.135, 0.14], rough: 0.6, outdoor: true, tex: n(8, 30, 0.1) },
  paving: { c: [0.3, 0.29, 0.27], c2: [0.25, 0.245, 0.23], rough: 0.75, rain: 0.5, tex: { kind: 'tiles', m: 1.6, n: 2, cells: 160, bump: 0.5, seam: [0.07, 0.08, 0.05] } },
  sidewalk: { c: [0.36, 0.35, 0.34], c2: [0.31, 0.3, 0.29], rough: 0.85, rain: 0.45, tex: { kind: 'tiles', m: 1.2, n: 4, cells: 160, bump: 0.5, seam: [0.07, 0.08, 0.05] } },
  asphalt: { c: [0.075, 0.075, 0.08], c2: [0.12, 0.115, 0.11], rough: 0.88, rain: 0.55, tex: n(2, 460, 0.8) },
  curb: { c: [0.55, 0.54, 0.52], c2: [0.42, 0.41, 0.39], rough: 0.7, rain: 0.2, tex: n(1, 190, 0.35) },
  railSteel: { c: [0.55, 0.55, 0.56], rough: 0.25, metal: 1, outdoor: true },
  rust: { c: [0.25, 0.14, 0.08], c2: [0.15, 0.09, 0.06], rough: 0.9, outdoor: true, tex: n(0.5, 110, 0.5) },
  benchWood: { c: [0.3, 0.2, 0.12], c2: [0.2, 0.13, 0.08], rough: 0.42, tex: { kind: 'wood', m: 1, bump: 0.3 } },
  facadeGlass: { c: [0.03, 0.04, 0.045], rough: 0.04, metal: 0.4, outdoor: true },
  spandrel: { c: [0.11, 0.115, 0.12], c2: [0.07, 0.072, 0.075], rough: 0.45, metal: 0.7, outdoor: true, tex: n(2, 30, 0.06) },
  lobbyWall: { c: [0.3, 0.27, 0.23], c2: [0.18, 0.16, 0.14], rough: 0.7, tex: n(2, 700, 0.1) },
  lobbyFloor: { c: [0.38, 0.36, 0.33], c2: [0.3, 0.28, 0.26], rough: 0.3, rain: 0.8, tex: { kind: 'tiles', m: 2, n: 2, cells: 60, bump: 0.05, seam: [0.2, 0.19, 0.17] } },
  lobbyCeiling: { c: [0.32, 0.3, 0.27], c2: [0.24, 0.22, 0.2], rough: 0.7, tex: n(2, 30, 0.1) },
  carBlue: { c: [0.08, 0.12, 0.16], c2: [0.12, 0.14, 0.15], rough: 0.45, metal: 0.3, coat: 0.6, outdoor: true, tex: n(1.4, 20, 0.04) },
  carWhite: { c: [0.52, 0.52, 0.5], c2: [0.36, 0.35, 0.32], rough: 0.5, coat: 0.5, outdoor: true, tex: n(1.4, 20, 0.04) },
  carGlass: { c: [0.012, 0.014, 0.016], rough: 0.06, outdoor: true },
  gutted: { c: [0.05, 0.05, 0.048], c2: [0.1, 0.095, 0.09], rough: 0.9, outdoor: true, tex: n(2, 24, 0.4) },
  crackedGlass: { c: [0.02, 0.025, 0.028], rough: 0.04, outdoor: true },
  ember: { c: [0.02, 0.015, 0.012], rough: 1, outdoor: true, emit: [1, 0.36, 0.08], emitPower: 5, bakePower: 14 },
  plywood: { c: [0.22, 0.17, 0.11], c2: [0.15, 0.11, 0.07], rough: 0.7, tex: { kind: 'wood', m: 1.2, bump: 0.12 } },
  glassShard: { c: [0.6, 0.65, 0.65], rough: 0.05, glass: 0.5, doubleSide: true },
  lanePaint: { c: [0.5, 0.5, 0.47], c2: [0.3, 0.3, 0.28], rough: 0.7, outdoor: true, tex: n(0.8, 40, 0.2) },
  mud: { c: [0.07, 0.06, 0.045], c2: [0.11, 0.095, 0.07], rough: 0.9, rain: 0.7, tex: n(3, 40, 0.8) },
  jersey: { c: [0.5, 0.49, 0.46], c2: [0.34, 0.33, 0.31], rough: 0.85, tex: n(1.2, 220, 0.3) },
  rubble: { c: [0.33, 0.32, 0.3], c2: [0.21, 0.205, 0.19], rough: 0.88, rain: 0.12, tex: n(0.9, 130, 0.7) },
  stripeRed: { c: [0.4, 0.03, 0.02], rough: 0.6 },
  sandbag: { c: [0.28, 0.25, 0.18], c2: [0.18, 0.16, 0.12], rough: 0.95, tex: { kind: 'weave', m: 0.14, n: 24, bump: 0.5 } },
  beacon: { c: [0.3, 0.12, 0], rough: 0.2, emit: [1, 0.45, 0.05], emitPower: 8, bakePower: 0 },
  olive: { c: [0.11, 0.12, 0.07], c2: [0.08, 0.085, 0.05], rough: 0.6, outdoor: true, tex: n(1.6, 24, 0.06) },
  tarp: { c: [0.14, 0.15, 0.09], c2: [0.09, 0.095, 0.06], rough: 0.95, outdoor: true, tex: { kind: 'weave', m: 0.2, n: 24, bump: 0.5 } },
  tramPaint: { c: [0.55, 0.42, 0.07], c2: [0.36, 0.28, 0.07], rough: 0.55, coat: 0.3, outdoor: true, tex: n(3, 20, 0.05) },
  tramGrey: { c: [0.16, 0.165, 0.17], c2: [0.1, 0.1, 0.105], rough: 0.55, outdoor: true, tex: n(1.4, 30, 0.05) },
  burnt: { c: [0.05, 0.045, 0.042], c2: [0.24, 0.13, 0.075], rough: 0.9, outdoor: true, tex: n(0.9, 120, 0.5) },
  hole: { c: [0.004, 0.004, 0.004], rough: 1, outdoor: true },
  lensRed: { c: [0.35, 0.02, 0.02], rough: 0.1, outdoor: true },
  farWindow: { c: [0.02, 0.025, 0.03], rough: 0.08, metal: 0.3, outdoor: true },
  fireWindow: { c: [0, 0, 0], rough: 1, emit: [1, 0.42, 0.1], emitPower: 3, outdoor: true },
  weeds: { c: [0.16, 0.18, 0.06], rough: 0.8, doubleSide: true },
} satisfies Record<string, Surface>;

export type MaterialName = keyof typeof PALETTE;
export const surface = (name: MaterialName): Surface => PALETTE[name];
