import { describe, expect, it, beforeEach } from 'vitest';
import { createRng } from '../prng';
import { generateClassicColors, generateExtremeColors } from '../color';
import { GAMES, PLAYABLE_GAMES } from '../../config/games';
import { TANK_MAPS } from '../../games/ricochet/maps';
import { PLATFORMER_LEVELS } from '../../games/one-more-try/levels';
import {
  RECORDS_STORAGE_KEY,
  addRecord,
  clearAllRecords,
  exportRecordsCsv,
  getPersonalBest,
  loadRecords,
} from '../records';

describe('CYBERMANIA Catalog & Maps', () => {
  it('places Fortnite and Valorant first as non-interactive Dedicated Gaming Rooms', () => {
    expect(GAMES[0].id).toBe('fortnite');
    expect(GAMES[0].interactive).toBe(false);
    expect(GAMES[1].id).toBe('valorant');
    expect(GAMES[1].interactive).toBe(false);
    expect(PLAYABLE_GAMES.map((g) => g.slug)).toEqual([
      'spectrum',
      'deadshot',
      'last-alive',
      'brainlag',
      'one-more-try',
      'sumo-rush',
      'ricochet',
      'overdrive',
    ]);
  });

  it('spawns Ricochet tanks strictly outside all maze walls', () => {
    const tankRadius = 17;
    for (const map of TANK_MAPS) {
      for (const spawn of [map.p1Spawn, map.p2Spawn]) {
        for (const w of map.walls) {
          const cx = Math.max(w.x, Math.min(spawn.x, w.x + w.w));
          const cy = Math.max(w.y, Math.min(spawn.y, w.y + w.h));
          const dist = Math.hypot(spawn.x - cx, spawn.y - cy);
          expect(dist).toBeGreaterThanOrEqual(tankRadius);
        }
      }
    }
  });

  it('defines 8 valid One More Try stages with reachable goals outside spikes', () => {
    expect(PLATFORMER_LEVELS).toHaveLength(8);
    for (const lvl of PLATFORMER_LEVELS) {
      expect(lvl.platforms.length).toBeGreaterThan(2);
      for (const sp of lvl.spikes) {
        const overlapsGoal =
          lvl.goal.x < sp.x + sp.w &&
          lvl.goal.x + lvl.goal.w > sp.x &&
          lvl.goal.y < sp.y + sp.h &&
          lvl.goal.y + lvl.goal.h > sp.y;
        expect(overlapsGoal).toBe(false);
      }
    }
  });
});

describe('SPECTRUM Perceptual Color Generation', () => {
  it('never generates visually identical RGB tiles in Classic or Extreme mode', () => {
    const rng = createRng(20261218);
    for (let score = 0; score <= 45; score++) {
      const classic = generateClassicColors(score, rng);
      expect(classic.baseCss).not.toBe(classic.oddCss);
      expect(classic.channelSpread).toBeGreaterThanOrEqual(2);

      const extreme = generateExtremeColors(score, rng);
      expect(extreme.baseCss).not.toBe(extreme.oddCss);
      expect(extreme.channelSpread).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('Local Records Engine', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
      configurable: true,
    });
  });

  it('separates personal bests by game, mode, and eventMode and handles corrupt JSON safely', () => {
    localStorage.setItem(RECORDS_STORAGE_KEY, '{broken-json');
    expect(loadRecords()).toEqual([]);

    const r1 = addRecord({
      gameId: 'spectrum',
      gameTitle: 'SPECTRUM',
      modeId: 'classic',
      modeLabel: 'Classic (12×6)',
      nickname: 'Alex',
      scoreValue: 14,
      scoreDisplay: '14 pts',
      scoreKind: 'points',
      accuracy: 93.3,
      eventMode: false,
    });
    expect(r1.isNewBest).toBe(true);

    const r2 = addRecord({
      gameId: 'spectrum',
      gameTitle: 'SPECTRUM',
      modeId: 'extreme',
      modeLabel: 'Extreme (OKLCH)',
      nickname: 'Alex',
      scoreValue: 11,
      scoreDisplay: '11 pts',
      scoreKind: 'points',
      eventMode: true,
    });
    expect(r2.isNewBest).toBe(true);

    const bestClassic = getPersonalBest(loadRecords(), 'spectrum', 'classic', 'points', false);
    expect(bestClassic?.scoreValue).toBe(14);

    const csv = exportRecordsCsv(loadRecords());
    expect(csv).toContain('SPECTRUM');
    expect(csv).toContain('Official Event');

    clearAllRecords();
    expect(loadRecords()).toEqual([]);
  });
});
