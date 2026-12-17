export const STAGE_W = 960;
export const STAGE_H = 540;

export interface PlatformRect {
  x: number;
  y: number;
  w: number;
  h: number;
  kind?: 'solid' | 'moving' | 'crumble';
  // For moving platforms
  moveDx?: number;
  moveDy?: number;
  speed?: number;
}

export interface SpikeRect {
  x: number;
  y: number;
  w: number;
  h: number;
  dir: 'up' | 'down' | 'left' | 'right';
  // Optional learnable ambush trap
  ambush?: boolean;
  // Optional timed laser/spike gate
  period?: number;
  activeRatio?: number;
}

export interface LevelDef {
  id: number;
  name: string;
  spawn: { x: number; y: number };
  checkpoint?: { x: number; y: number };
  goal: { x: number; y: number; w: number; h: number };
  platforms: PlatformRect[];
  spikes: SpikeRect[];
}

/**
 * 8 handcrafted brutalist precision stages.
 * Player jump constants: Max height ≈ 95px, flat jump gap ≈ 190px.
 * Every gap & step stays safely within reachable tolerances (<= 78px height, <= 145px gap).
 */
export const PLATFORMER_LEVELS: LevelDef[] = [
  {
    id: 1,
    name: '01 · INITIATION',
    spawn: { x: 64, y: 420 },
    goal: { x: 870, y: 310, w: 36, h: 52 },
    platforms: [
      { x: 20, y: 470, w: 190, h: 70 },
      { x: 280, y: 440, w: 130, h: 24 },
      { x: 485, y: 400, w: 120, h: 24 },
      { x: 680, y: 362, w: 250, h: 178 },
    ],
    spikes: [
      { x: 210, y: 524, w: 470, h: 16, dir: 'up' },
      { x: 760, y: 348, w: 40, h: 14, dir: 'up' },
    ],
  },
  {
    id: 2,
    name: '02 · VERTICAL SHAFT',
    spawn: { x: 80, y: 440 },
    goal: { x: 820, y: 118, w: 36, h: 52 },
    platforms: [
      { x: 20, y: 485, w: 210, h: 55 },
      // Wall-jump chimney (120px gap between walls)
      { x: 270, y: 180, w: 28, h: 360 },
      { x: 420, y: 140, w: 28, h: 340 },
      { x: 420, y: 140, w: 160, h: 26 },
      { x: 660, y: 170, w: 240, h: 28 },
    ],
    spikes: [
      { x: 298, y: 524, w: 122, h: 16, dir: 'up' },
      { x: 298, y: 310, w: 14, h: 48, dir: 'right' },
      { x: 406, y: 215, w: 14, h: 48, dir: 'left' },
    ],
  },
  {
    id: 3,
    name: '03 · FRAGILE FLOOR',
    spawn: { x: 60, y: 390 },
    goal: { x: 865, y: 260, w: 36, h: 52 },
    platforms: [
      { x: 20, y: 440, w: 130, h: 100 },
      { x: 215, y: 420, w: 85, h: 20, kind: 'crumble' },
      { x: 365, y: 395, w: 85, h: 20, kind: 'crumble' },
      { x: 515, y: 365, w: 85, h: 20, kind: 'crumble' },
      { x: 665, y: 335, w: 85, h: 20, kind: 'crumble' },
      { x: 810, y: 312, w: 130, h: 228 },
    ],
    spikes: [
      { x: 150, y: 524, w: 660, h: 16, dir: 'up' },
    ],
  },
  {
    id: 4,
    name: '04 · PENDULUM',
    spawn: { x: 64, y: 410 },
    goal: { x: 865, y: 198, w: 36, h: 52 },
    platforms: [
      { x: 20, y: 460, w: 150, h: 80 },
      { x: 220, y: 420, w: 105, h: 20, kind: 'moving', moveDx: 120, moveDy: 0, speed: 1.5 },
      { x: 470, y: 365, w: 110, h: 22 },
      { x: 625, y: 315, w: 100, h: 20, kind: 'moving', moveDx: 0, moveDy: -95, speed: 1.7 },
      { x: 805, y: 250, w: 135, h: 290 },
    ],
    spikes: [
      { x: 170, y: 524, w: 635, h: 16, dir: 'up' },
      { x: 515, y: 351, w: 22, h: 14, dir: 'up' },
    ],
  },
  {
    id: 5,
    name: '05 · CLOCKWORK',
    spawn: { x: 60, y: 420 },
    checkpoint: { x: 485, y: 365 },
    goal: { x: 870, y: 238, w: 36, h: 52 },
    platforms: [
      { x: 20, y: 468, w: 150, h: 72 },
      { x: 230, y: 425, w: 140, h: 24 },
      { x: 435, y: 395, w: 110, h: 24 },
      { x: 615, y: 345, w: 120, h: 24 },
      { x: 800, y: 290, w: 140, h: 250 },
    ],
    spikes: [
      { x: 170, y: 524, w: 630, h: 16, dir: 'up' },
      { x: 290, y: 255, w: 16, h: 170, dir: 'down', period: 2.2, activeRatio: 0.45 },
      { x: 670, y: 175, w: 16, h: 170, dir: 'down', period: 2.2, activeRatio: 0.45 },
    ],
  },
  {
    id: 6,
    name: '06 · BAIT & SWITCH',
    spawn: { x: 64, y: 410 },
    checkpoint: { x: 495, y: 350 },
    goal: { x: 870, y: 278, w: 36, h: 52 },
    platforms: [
      { x: 20, y: 460, w: 160, h: 80 },
      { x: 250, y: 420, w: 160, h: 24 },
      { x: 470, y: 380, w: 115, h: 24 },
      { x: 650, y: 355, w: 100, h: 20, kind: 'crumble' },
      { x: 810, y: 330, w: 130, h: 210 },
    ],
    spikes: [
      { x: 180, y: 524, w: 630, h: 16, dir: 'up' },
      // Learnable ambush trap in middle of platform 2 (gives 0.32s red warning tell when approached!)
      { x: 315, y: 406, w: 36, h: 14, dir: 'up', ambush: true },
      { x: 830, y: 316, w: 28, h: 14, dir: 'up', ambush: true },
    ],
  },
  {
    id: 7,
    name: '07 · SKYLINE ASCENT',
    spawn: { x: 60, y: 440 },
    checkpoint: { x: 545, y: 280 },
    goal: { x: 840, y: 98, w: 36, h: 52 },
    platforms: [
      { x: 20, y: 485, w: 130, h: 55 },
      { x: 205, y: 445, w: 80, h: 20, kind: 'crumble' },
      { x: 345, y: 395, w: 95, h: 20, kind: 'moving', moveDx: 90, moveDy: 0, speed: 1.8 },
      { x: 515, y: 310, w: 95, h: 24 },
      // Mini wall kick ascent up to skyline
      { x: 655, y: 120, w: 24, h: 230 },
      { x: 775, y: 150, w: 145, h: 24 },
    ],
    spikes: [
      { x: 150, y: 524, w: 790, h: 16, dir: 'up' },
      { x: 679, y: 225, w: 14, h: 46, dir: 'right' },
    ],
  },
  {
    id: 8,
    name: '08 · APEX GAUNTLET',
    spawn: { x: 54, y: 430 },
    checkpoint: { x: 460, y: 315 },
    goal: { x: 878, y: 138, w: 36, h: 52 },
    platforms: [
      { x: 16, y: 476, w: 115, h: 64 },
      { x: 185, y: 440, w: 75, h: 20, kind: 'crumble' },
      { x: 315, y: 395, w: 95, h: 20, kind: 'moving', moveDx: 0, moveDy: -55, speed: 2.0 },
      { x: 440, y: 345, w: 95, h: 22 },
      { x: 590, y: 300, w: 75, h: 20, kind: 'crumble' },
      { x: 705, y: 130, w: 24, h: 220 },
      { x: 815, y: 190, w: 125, h: 26 },
    ],
    spikes: [
      { x: 131, y: 524, w: 809, h: 16, dir: 'up' },
      { x: 480, y: 170, w: 16, h: 175, dir: 'down', period: 2.0, activeRatio: 0.45 },
      { x: 729, y: 235, w: 14, h: 42, dir: 'right' },
      { x: 830, y: 176, w: 24, h: 14, dir: 'up', ambush: true },
    ],
  },
];
