import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  Trash2,
  Trophy,
  AlertTriangle,
  Monitor,
  Play,
} from 'lucide-react';
import { Header } from '../components/Header';
import { PLAYABLE_GAMES } from '../config/games';
import {
  clearAllRecords,
  exportRecordsCsv,
  loadRecords,
  sortRecords,
  type GameRecord,
} from '../lib/records';
import { sound } from '../lib/audio';

export const RecordsPage: React.FC = () => {
  const [records, setRecords] = useState<GameRecord[]>(() => loadRecords());
  const [selectedGameId, setSelectedGameId] = useState<string>(PLAYABLE_GAMES[0]?.id ?? 'spectrum');
  const [selectedModeId, setSelectedModeId] = useState<string>('all');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const selectedGame = useMemo(
    () => PLAYABLE_GAMES.find((g) => g.id === selectedGameId) ?? PLAYABLE_GAMES[0],
    [selectedGameId],
  );

  const filteredRecords = useMemo(() => {
    if (!selectedGame) return [];
    const list = records.filter((r) => {
      if (r.gameId !== selectedGame.id) return false;
      if (selectedModeId !== 'all' && r.modeId !== selectedModeId) return false;
      return true;
    });
    return sortRecords(list, selectedGame.scoreKind);
  }, [records, selectedGame, selectedModeId]);

  const handleSelectGame = (gameId: string) => {
    sound.click();
    setSelectedGameId(gameId);
    setSelectedModeId('all');
  };

  const handleExportCsv = () => {
    sound.click();
    const csv = exportRecordsCsv(records);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cybermania-records-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmReset = () => {
    sound.explosion();
    clearAllRecords();
    setRecords([]);
    setConfirmResetOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0b0c0f]">
      <Header />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {/* Local Station Notice + Organizer Controls */}
        <div className="mb-6 grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-4 rounded-lg border border-white/10 bg-[#12141b] p-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#a3ff12]">
              <Monitor className="h-4 w-4" />
              Local Station Records
            </div>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-wide text-white uppercase">
              Station Leaderboard & Organizer Tools
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Results below are stored locally on this laptop only — not synced to an online network leaderboard.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={records.length === 0}
              className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#181b24] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-white/30 disabled:opacity-40 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#a3ff12]" />
              Export CSV ({records.length})
            </button>

            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              disabled={records.length === 0}
              className="inline-flex items-center gap-1.5 rounded border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-rose-300 hover:bg-rose-500/20 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>

        {/* Game Selector Tabs */}
        <div className="mb-4 flex flex-wrap gap-1.5">
          {PLAYABLE_GAMES.map((g) => {
            const active = g.id === selectedGame?.id;
            const count = records.filter((r) => r.gameId === g.id).length;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => handleSelectGame(g.id)}
                className={`inline-flex items-center gap-2 rounded px-3 py-2 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#a3ff12] text-[#0b0c0f]'
                    : 'bg-[#141720] text-zinc-300 ring-1 ring-white/10 hover:bg-[#1c202b] hover:text-white'
                }`}
              >
                <span>{g.title}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono-tech text-[10px] ${
                    active ? 'bg-black/20 text-[#0b0c0f]' : 'bg-white/10 text-zinc-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Mode Filters */}
        {selectedGame && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded border border-white/10 bg-[#101218] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Mode:
              </span>
              <button
                type="button"
                onClick={() => setSelectedModeId('all')}
                className={`rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  selectedModeId === 'all'
                    ? 'bg-white text-[#0b0c0f]'
                    : 'bg-[#191d27] text-zinc-300 hover:text-white'
                }`}
              >
                All Modes
              </button>
              {selectedGame.modes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedModeId(m.id)}
                  className={`rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    selectedModeId === m.id
                      ? 'bg-white text-[#0b0c0f]'
                      : 'bg-[#191d27] text-zinc-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <Link
              to={`/play/${selectedGame.slug}`}
              className="inline-flex items-center gap-1.5 rounded bg-[#a3ff12] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#0b0c0f]"
            >
              <Play className="h-3 w-3 fill-current" />
              Play {selectedGame.title}
            </Link>
          </div>
        )}

        {/* Table of Real Local Runs */}
        <div className="overflow-hidden rounded-lg border border-white/10 bg-[#12141b]">
          {filteredRecords.length === 0 ? (
            <div className="py-16 text-center px-4">
              <Trophy className="mx-auto h-10 w-10 text-zinc-600" />
              <h2 className="mt-3 font-heading text-lg font-bold text-white">
                No local runs recorded yet for {selectedGame?.title}
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                Complete a match on this station to record the first real entry.
              </p>
              {selectedGame && (
                <Link
                  to={`/play/${selectedGame.slug}`}
                  className="mt-4 inline-flex items-center gap-2 rounded bg-[#a3ff12] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#0b0c0f]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Start {selectedGame.title}
                </Link>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 bg-[#0d0f14] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">Rank</th>
                    <th className="px-4 py-3">Player</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3">Result</th>
                    <th className="px-4 py-3">Accuracy / Detail</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredRecords.map((r, idx) => (
                    <tr key={r.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-mono-tech font-bold text-zinc-300">
                        {idx === 0 ? (
                          <span className="text-[#a3ff12]">#1</span>
                        ) : (
                          `#${idx + 1}`
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-white">{r.nickname}</td>
                      <td className="px-4 py-3 text-zinc-300">{r.modeLabel}</td>
                      <td className="px-4 py-3 font-mono-tech font-bold text-[#a3ff12]">
                        {r.scoreDisplay}
                      </td>
                      <td className="px-4 py-3 font-mono-tech text-xs text-zinc-400">
                        {r.accuracy !== undefined ? `${r.accuracy.toFixed(1)}%` : ''}
                        {r.accuracy !== undefined && r.meta ? ' · ' : ''}
                        {r.meta ?? (r.accuracy === undefined ? '—' : '')}
                      </td>
                      <td className="px-4 py-3 font-mono-tech text-xs text-zinc-400">
                        {new Date(r.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Explicit Reset Confirmation Dialog */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-lg border border-rose-500/40 bg-[#12141b] p-6 shadow-2xl">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h2 className="font-display text-2xl font-bold uppercase text-white">
                Reset All Station Records?
              </h2>
            </div>
            <p className="mt-2 text-sm text-zinc-300">
              This will permanently erase all {records.length} recorded local scores on this device. Consider exporting a CSV backup first.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="rounded border border-white/15 bg-[#181b24] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="rounded bg-rose-600 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-rose-500 cursor-pointer"
              >
                Confirm Erase
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
