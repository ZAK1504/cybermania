export interface WallRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TankSpawn {
  x: number;
  y: number;
  angle: number;
}

export interface TankMap {
  name: string;
  walls: WallRect[];
  p1Spawn: TankSpawn;
  p2Spawn: TankSpawn;
  powerupSpots: { x: number; y: number }[];
}

export const ARENA_W = 1040;
export const ARENA_H = 600;
const B = 18; // Outer border thickness

const OUTER_WALLS: WallRect[] = [
  { x: 0, y: 0, w: ARENA_W, h: B },
  { x: 0, y: ARENA_H - B, w: ARENA_W, h: B },
  { x: 0, y: 0, w: B, h: ARENA_H },
  { x: ARENA_W - B, y: 0, w: B, h: ARENA_H },
];

export const TANK_MAPS: TankMap[] = [
  {
    name: 'BUNKER GRID',
    walls: [
      ...OUTER_WALLS,
      // Spawn cover shields blocking t=0 sniping
      { x: 210, y: 180, w: 24, h: 240 },
      { x: 806, y: 180, w: 24, h: 240 },
      // Center tactical cross
      { x: 420, y: 140, w: 200, h: 24 },
      { x: 420, y: 436, w: 200, h: 24 },
      { x: 508, y: 240, w: 24, h: 120 },
    ],
    p1Spawn: { x: 110, y: 300, angle: -Math.PI / 2 },
    p2Spawn: { x: 930, y: 300, angle: Math.PI / 2 },
    powerupSpots: [
      { x: 520, y: 80 },
      { x: 520, y: 520 },
      { x: 330, y: 300 },
      { x: 710, y: 300 },
    ],
  },
  {
    name: 'MIRROR HALL',
    walls: [
      ...OUTER_WALLS,
      { x: 220, y: 110, w: 140, h: 22 },
      { x: 220, y: 468, w: 140, h: 22 },
      { x: 680, y: 110, w: 140, h: 22 },
      { x: 680, y: 468, w: 140, h: 22 },
      { x: 410, y: 225, w: 22, h: 150 },
      { x: 608, y: 225, w: 22, h: 150 },
      { x: 485, y: 288, w: 70, h: 24 },
    ],
    p1Spawn: { x: 115, y: 140, angle: Math.PI / 2 },
    p2Spawn: { x: 925, y: 460, angle: -Math.PI / 2 },
    powerupSpots: [
      { x: 520, y: 165 },
      { x: 520, y: 435 },
      { x: 315, y: 300 },
      { x: 725, y: 300 },
    ],
  },
  {
    name: 'TWIN BASTION',
    walls: [
      ...OUTER_WALLS,
      { x: 260, y: 150, w: 100, h: 100 },
      { x: 260, y: 350, w: 100, h: 100 },
      { x: 680, y: 150, w: 100, h: 100 },
      { x: 680, y: 350, w: 100, h: 100 },
      { x: 506, y: 115, w: 28, h: 120 },
      { x: 506, y: 365, w: 28, h: 120 },
    ],
    p1Spawn: { x: 110, y: 300, angle: -Math.PI / 2 },
    p2Spawn: { x: 930, y: 300, angle: Math.PI / 2 },
    powerupSpots: [
      { x: 520, y: 300 },
      { x: 430, y: 100 },
      { x: 610, y: 500 },
    ],
  },
  {
    name: 'FOUNDRY MAZE',
    walls: [
      ...OUTER_WALLS,
      { x: 185, y: 130, w: 22, h: 200 },
      { x: 185, y: 410, w: 170, h: 22 },
      { x: 833, y: 270, w: 22, h: 200 },
      { x: 685, y: 168, w: 170, h: 22 },
      { x: 410, y: 120, w: 22, h: 190 },
      { x: 608, y: 290, w: 22, h: 190 },
      { x: 432, y: 288, w: 176, h: 24 },
    ],
    p1Spawn: { x: 105, y: 495, angle: -Math.PI / 2 },
    p2Spawn: { x: 935, y: 105, angle: Math.PI / 2 },
    powerupSpots: [
      { x: 520, y: 160 },
      { x: 520, y: 440 },
      { x: 310, y: 230 },
      { x: 730, y: 370 },
    ],
  },
];
