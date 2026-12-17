export type GameCategory = 'solo' | 'multiplayer' | 'room';

export type ScoreKind = 'points' | 'time-asc' | 'time-desc' | 'wins';

export interface GameControlHint {
  label: string;
  keys: string[];
}

export interface GameDefinition {
  id: string;
  slug: string;
  order: number;
  title: string;
  subtitle: string;
  category: GameCategory;
  genre: string;
  players: string;
  duration: string;
  coverImage: string;
  bannerImage: string;
  interactive: boolean;
  accentColor: string;
  scoreKind: ScoreKind;
  scoreLabel: string;
  modes: { id: string; label: string; description: string }[];
  defaultEventModeId?: string;
  brief: string;
  controls: GameControlHint[];
  hasAltControls?: boolean;
}

/**
 * Centralized CyberMania Catalog Registry.
 * Order is strictly enforced:
 *  1. FORTNITE (Dedicated Gaming Room, non-interactive showcase)
 *  2. VALORANT (Dedicated Gaming Room, non-interactive showcase)
 *  3-10. All 8 playable browser competitions in exact specified order.
 */
export const GAMES: GameDefinition[] = [
  {
    id: 'fortnite',
    slug: 'fortnite',
    order: 1,
    title: 'FORTNITE',
    subtitle: 'Dedicated Gaming Room',
    category: 'room',
    genre: 'Battle Royale',
    players: 'Dedicated Room',
    duration: 'On-Site Booth',
    coverImage: '/covers/fortnite.webp',
    bannerImage: '/banners/fortnite.webp',
    interactive: false,
    accentColor: '#2B8CFF',
    scoreKind: 'points',
    scoreLabel: 'Score',
    modes: [],
    brief: 'Dedicated physical gaming room at the venue.',
    controls: [],
  },
  {
    id: 'valorant',
    slug: 'valorant',
    order: 2,
    title: 'VALORANT',
    subtitle: 'Dedicated Gaming Room',
    category: 'room',
    genre: 'Tactical FPS',
    players: 'Dedicated Room',
    duration: 'On-Site Booth',
    coverImage: '/covers/valorant.webp',
    bannerImage: '/banners/valorant.webp',
    interactive: false,
    accentColor: '#FF3B4E',
    scoreKind: 'points',
    scoreLabel: 'Score',
    modes: [],
    brief: 'Dedicated physical gaming room at the venue.',
    controls: [],
  },
  {
    id: 'spectrum',
    slug: 'spectrum',
    order: 3,
    title: 'SPECTRUM',
    subtitle: 'Extreme Vision Challenge',
    category: 'solo',
    genre: 'Visual Perception',
    players: '1 Player',
    duration: '30 sec',
    coverImage: '/covers/spectrum.webp',
    bannerImage: '/banners/spectrum.webp',
    interactive: true,
    accentColor: '#A3FF12',
    scoreKind: 'points',
    scoreLabel: 'Points',
    modes: [
      { id: 'classic', label: 'Classic (12×6)', description: 'Faithful 12×6 star grid, 30s clock, −2s miss penalty.' },
      { id: 'extreme', label: 'Extreme (OKLCH)', description: 'Adaptive grid scaling with perceptual lightness, chroma & hue shifts.' },
    ],
    defaultEventModeId: 'extreme',
    brief: 'Spot the single anomalous tile across the grid before the 30-second clock expires. Wrong picks cost 2 seconds.',
    controls: [
      { label: 'Select Odd Tile', keys: ['Mouse Click', 'Tap'] },
      { label: 'Restart / Pause', keys: ['R', 'P / Esc'] },
    ],
  },
  {
    id: 'deadshot',
    slug: 'deadshot',
    order: 4,
    title: 'DEADSHOT',
    subtitle: 'Competitive Aim Trainer',
    category: 'solo',
    genre: 'FPS Precision',
    players: '1 Player',
    duration: '45 sec',
    coverImage: '/covers/deadshot.webp',
    bannerImage: '/banners/deadshot.webp',
    interactive: true,
    accentColor: '#FF3B4E',
    scoreKind: 'points',
    scoreLabel: 'Score',
    modes: [
      { id: 'flick', label: 'Flick', description: 'Rapidly spawning shrinking targets + decoy orbs.' },
      { id: 'tracking', label: 'Tracking', description: 'Hold fire on evasive moving cores for sustained DPS.' },
      { id: 'precision', label: 'Precision', description: 'Micro-targets with strict miss penalty and combo focus.' },
    ],
    defaultEventModeId: 'flick',
    brief: 'Eliminate red tactical targets inside the live range. Avoid decoy orbs and missed shots to protect your combo multiplier.',
    controls: [
      { label: 'Aim & Fire', keys: ['Mouse Move', 'Left Click'] },
      { label: 'Tracking Mode', keys: ['Hold Left Click'] },
      { label: 'Restart / Pause', keys: ['R', 'P / Esc'] },
    ],
  },
  {
    id: 'last-alive',
    slug: 'last-alive',
    order: 5,
    title: 'LAST ALIVE',
    subtitle: 'Bullet Hell Survival',
    category: 'solo',
    genre: 'Bullet Hell',
    players: '1 Player',
    duration: 'Endless',
    coverImage: '/covers/last-alive.webp',
    bannerImage: '/banners/last-alive.webp',
    interactive: true,
    accentColor: '#38BDF8',
    scoreKind: 'time-desc',
    scoreLabel: 'Survival',
    modes: [
      { id: 'standard', label: 'Standard', description: 'Escalating waves, rotating lasers & boss phases.' },
      { id: 'overclock', label: 'Overclock', description: 'Faster projectile density and aggressive boss patterns from wave 1.' },
    ],
    defaultEventModeId: 'standard',
    brief: 'Thread your core hitbox through bullet spirals, telegraphed lasers, and boss barrages. Graze near shots for dash charge & bonus score.',
    controls: [
      { label: 'Pilot Craft', keys: ['WASD', 'Arrow Keys'] },
      { label: 'Focus Slow', keys: ['Shift'] },
      { label: 'Phase Dash (i-frames)', keys: ['Space'] },
    ],
  },
  {
    id: 'brainlag',
    slug: 'brainlag',
    order: 6,
    title: 'BRAINLAG',
    subtitle: 'Psychological Reflex Maze',
    category: 'solo',
    genre: 'Reflex Distortion',
    players: '1 Player',
    duration: 'Endless',
    coverImage: '/covers/brainlag.webp',
    bannerImage: '/banners/brainlag.webp',
    interactive: true,
    accentColor: '#A3FF12',
    scoreKind: 'points',
    scoreLabel: 'Score',
    modes: [
      { id: 'standard', label: 'Standard', description: 'Periodic control flips & 90° rotations with 1.8s pre-warning.' },
      { id: 'chaos', label: 'Chaos', description: 'Faster sector speed and more frequent axis mutations.' },
    ],
    defaultEventModeId: 'standard',
    brief: 'Collect lime energy checkpoints through industrial hazards while your directional controls invert and rotate every few seconds.',
    controls: [
      { label: 'Navigate (Dynamic!)', keys: ['WASD', 'Arrow Keys'] },
      { label: 'Check HUD Matrix', keys: ['Watch Remap Warning'] },
      { label: 'Restart / Pause', keys: ['R', 'P / Esc'] },
    ],
  },
  {
    id: 'one-more-try',
    slug: 'one-more-try',
    order: 7,
    title: 'ONE MORE TRY',
    subtitle: 'Precision Rage Platformer',
    category: 'solo',
    genre: 'Rage Platformer',
    players: '1 Player',
    duration: '8 Stages',
    coverImage: '/covers/one-more-try.webp',
    bannerImage: '/banners/one-more-try.webp',
    interactive: true,
    accentColor: '#F5F7FA',
    scoreKind: 'time-asc',
    scoreLabel: 'Run Time',
    modes: [
      { id: 'speedrun', label: '8-Stage Run', description: 'Clear all 8 handcrafted stages as fast as possible.' },
    ],
    defaultEventModeId: 'speedrun',
    brief: 'Conquer 8 brutalist precision stages with variable jumps, wall kicks, crumbling ledges, and instant respawn on death.',
    controls: [
      { label: 'Move', keys: ['A / D', 'Left / Right'] },
      { label: 'Jump / Wall Jump', keys: ['W', 'Up', 'Space'] },
      { label: 'Instant Stage Retry', keys: ['R'] },
    ],
  },
  {
    id: 'sumo-rush',
    slug: 'sumo-rush',
    order: 8,
    title: 'SUMO RUSH',
    subtitle: 'Physics Arena Combat',
    category: 'multiplayer',
    genre: '2P Arena Brawler',
    players: '2 Players',
    duration: 'Best of 5',
    coverImage: '/covers/sumo-rush.webp',
    bannerImage: '/banners/sumo-rush.webp',
    interactive: true,
    accentColor: '#2B8CFF',
    scoreKind: 'wins',
    scoreLabel: 'Match',
    modes: [
      { id: 'bo5', label: 'Tournament (Bo5)', description: 'Rotating arena layouts, shrinking ring, ice & power-ups.' },
      { id: 'chaos-arena', label: 'Bumper Mayhem', description: 'High-knockback arenas with rapid power-up drops.' },
    ],
    defaultEventModeId: 'bo5',
    brief: 'Knock your rival off the shrinking industrial ring. Watch out for slick ice, kinetic bumpers, and Sudden Death.',
    hasAltControls: true,
    controls: [
      { label: 'P1 (Blue)', keys: ['W A S D', 'F Dash'] },
      { label: 'P2 (Red)', keys: ['Arrows', 'Right Shift Dash'] },
      { label: 'P2 Alt (No Ghosting)', keys: ['I J K L', 'Slash /'] },
    ],
  },
  {
    id: 'ricochet',
    slug: 'ricochet',
    order: 9,
    title: 'RICOCHET',
    subtitle: 'Tactical Tank Combat',
    category: 'multiplayer',
    genre: '2P Tank Tactics',
    players: '2 Players',
    duration: 'First to 5',
    coverImage: '/covers/ricochet.webp',
    bannerImage: '/banners/ricochet.webp',
    interactive: true,
    accentColor: '#FF7A1A',
    scoreKind: 'wins',
    scoreLabel: 'Match',
    modes: [
      { id: 'first5', label: 'Tactical (First to 5)', description: 'Rotating maze layouts, 4-bounce shells, armor & laser sights.' },
    ],
    defaultEventModeId: 'first5',
    brief: 'Bank bouncing shells around metallic corridors to eliminate your rival. Beware: your own ricochets can destroy your tank.',
    hasAltControls: true,
    controls: [
      { label: 'P1 (Blue)', keys: ['W/S Drive', 'A/D Turn', 'F Fire'] },
      { label: 'P2 (Red)', keys: ['Up/Down Drive', 'Left/Right Turn', 'Right Shift Fire'] },
      { label: 'P2 Alt (No Ghosting)', keys: ['I/K Drive', 'J/L Turn', 'Slash / Fire'] },
    ],
  },
  {
    id: 'overdrive',
    slug: 'overdrive',
    order: 10,
    title: 'OVERDRIVE',
    subtitle: 'Extreme Arcade Battle',
    category: 'multiplayer',
    genre: '2P Arcade Sports',
    players: '2 Players',
    duration: 'First to 7',
    coverImage: '/covers/overdrive.webp',
    bannerImage: '/banners/overdrive.webp',
    interactive: true,
    accentColor: '#A3FF12',
    scoreKind: 'wins',
    scoreLabel: 'Match',
    modes: [
      { id: 'first7', label: 'Championship (First to 7)', description: 'Swept rallies, curve spin, power surges & multiball events.' },
    ],
    defaultEventModeId: 'first7',
    brief: 'High-velocity cyber-court duel. Whip curved rallies, charge Overdrive surges, and capitalize on mid-court modifiers. Tied at 6–6 triggers Sudden Death.',
    hasAltControls: true,
    controls: [
      { label: 'P1 (Cyan)', keys: ['W / S Move', 'F Overdrive Surge'] },
      { label: 'P2 (Crimson)', keys: ['Up / Down Move', 'Right Shift Surge'] },
      { label: 'P2 Alt (No Ghosting)', keys: ['I / K Move', 'Slash / Surge'] },
    ],
  },
];

export const PLAYABLE_GAMES = GAMES.filter((g) => g.interactive);

export function getGameBySlug(slug: string | undefined): GameDefinition | undefined {
  if (!slug) return undefined;
  return GAMES.find((g) => g.slug === slug && g.interactive);
}
