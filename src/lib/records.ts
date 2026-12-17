import type { ScoreKind } from '../config/games';

export const RECORDS_STORAGE_KEY = 'cybermania_v1_records';
export const CONFIG_STORAGE_KEY = 'cybermania_v1_config';

export interface GameRecord {
  id: string;
  gameId: string;
  gameTitle: string;
  modeId: string;
  modeLabel: string;
  nickname: string;
  scoreValue: number;
  scoreDisplay: string;
  scoreKind: ScoreKind;
  accuracy?: number;
  meta?: string;
  eventMode: boolean;
  createdAt: string;
}

export interface PlatformConfig {
  muted: boolean;
  eventMode: boolean;
  eventSeed: number;
  lastNickname: string;
  altP2Controls: boolean;
}

const DEFAULT_CONFIG: PlatformConfig = {
  muted: false,
  eventMode: true,
  eventSeed: 20261218,
  lastNickname: '',
  altP2Controls: false,
};

export function loadConfig(): PlatformConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<PlatformConfig>;
    return {
      muted: Boolean(parsed.muted),
      eventMode: Boolean(parsed.eventMode),
      eventSeed: typeof parsed.eventSeed === 'number' && Number.isFinite(parsed.eventSeed)
        ? parsed.eventSeed
        : DEFAULT_CONFIG.eventSeed,
      lastNickname: typeof parsed.lastNickname === 'string' ? parsed.lastNickname.slice(0, 24) : '',
      altP2Controls: Boolean(parsed.altP2Controls),
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(cfg: PlatformConfig): void {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Storage unavailable or full
  }
}

export function loadRecords(): GameRecord[] {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is GameRecord =>
        typeof r === 'object' &&
        r !== null &&
        typeof r.id === 'string' &&
        typeof r.gameId === 'string' &&
        typeof r.modeId === 'string' &&
        typeof r.scoreValue === 'number',
    );
  } catch {
    return [];
  }
}

export function saveRecords(records: GameRecord[]): void {
  try {
    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Storage full or disabled
  }
}

export function addRecord(entry: Omit<GameRecord, 'id' | 'createdAt'>): {
  record: GameRecord;
  isNewBest: boolean;
  previousBest: GameRecord | null;
} {
  const existing = loadRecords();
  const prevBest = getPersonalBest(existing, entry.gameId, entry.modeId, entry.scoreKind, entry.eventMode);

  const record: GameRecord = {
    ...entry,
    nickname: entry.nickname.trim().slice(0, 24) || 'Player',
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };

  let isNewBest = false;
  if (!prevBest) {
    isNewBest = true;
  } else if (entry.scoreKind === 'time-asc') {
    isNewBest = entry.scoreValue < prevBest.scoreValue;
  } else {
    isNewBest = entry.scoreValue > prevBest.scoreValue;
  }

  const updated = [record, ...existing].slice(0, 500);
  saveRecords(updated);
  return { record, isNewBest, previousBest: prevBest };
}

export function getPersonalBest(
  records: GameRecord[],
  gameId: string,
  modeId: string,
  scoreKind: ScoreKind,
  eventMode?: boolean,
): GameRecord | null {
  const matching = records.filter(
    (r) =>
      r.gameId === gameId &&
      r.modeId === modeId &&
      (eventMode === undefined || r.eventMode === eventMode),
  );
  if (matching.length === 0) return null;
  return sortRecords(matching, scoreKind)[0];
}

export function sortRecords(records: GameRecord[], scoreKind: ScoreKind): GameRecord[] {
  return [...records].sort((a, b) => {
    if (scoreKind === 'time-asc') {
      return a.scoreValue - b.scoreValue;
    }
    return b.scoreValue - a.scoreValue;
  });
}

export function clearAllRecords(): void {
  try {
    localStorage.removeItem(RECORDS_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function exportRecordsCsv(records: GameRecord[]): string {
  const header = ['Game', 'Mode', 'EventMode', 'Nickname', 'Result', 'NumericValue', 'AccuracyPct', 'Details', 'Date'];
  const esc = (v: string | number | boolean | undefined) => {
    const s = v === undefined ? '' : String(v);
    return `"${s.replace(/"/g, '""')}"`;
  };
  const rows = records.map((r) =>
    [
      esc(r.gameTitle),
      esc(r.modeLabel),
      esc(r.eventMode ? 'Official Event' : 'Casual'),
      esc(r.nickname),
      esc(r.scoreDisplay),
      esc(r.scoreValue),
      esc(r.accuracy !== undefined ? r.accuracy.toFixed(1) : ''),
      esc(r.meta ?? ''),
      esc(r.createdAt),
    ].join(','),
  );
  return [header.join(','), ...rows].join('\r\n');
}
