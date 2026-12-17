import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Keyboard,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameDefinition } from '../config/games';
import { usePlatform } from '../context/platform-context';
import { sound } from '../lib/audio';

export type GamePhase = 'start' | 'countdown' | 'playing' | 'paused' | 'interrupted' | 'gameover';

export interface ResultStat {
  label: string;
  value: string;
  highlight?: boolean;
}

interface GameShellProps {
  game: GameDefinition;
  phase: GamePhase;
  countdownValue: number;
  selectedModeId: string;
  onSelectMode: (modeId: string) => void;
  nickname: string;
  onNicknameChange: (name: string) => void;
  onStart: () => void;
  onRestart: () => void;
  onPauseToggle: () => void;
  onNextParticipant?: () => void;
  personalBestDisplay: string | null;
  isNewBest?: boolean;
  resultHeadline?: string;
  resultSubline?: string;
  resultStats?: ResultStat[];
  hudContent?: React.ReactNode;
  children: React.ReactNode;
  allowCountdown?: boolean;
}

export const GameShell: React.FC<GameShellProps> = ({
  game,
  phase,
  countdownValue,
  selectedModeId,
  onSelectMode,
  nickname,
  onNicknameChange,
  onStart,
  onRestart,
  onPauseToggle,
  onNextParticipant,
  personalBestDisplay,
  isNewBest = false,
  resultHeadline = 'MATCH COMPLETE',
  resultSubline,
  resultStats = [],
  hudContent,
  children,
}) => {
  const {
    muted,
    toggleMute,
    altP2Controls,
    toggleAltP2Controls,
    isFullscreen,
    fullscreenSupported,
    toggleFullscreen,
  } = usePlatform();

  const shellRef = useRef<HTMLDivElement | null>(null);

  // Prevent arrow keys & spacebar from scrolling the browser during active gameplay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (isInput) return;

      if (
        phase === 'playing' ||
        phase === 'countdown' ||
        phase === 'paused'
      ) {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ' '].includes(e.key)) {
          e.preventDefault();
        }
      }

      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (phase === 'playing' || phase === 'paused') {
          e.preventDefault();
          onPauseToggle();
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (phase === 'playing' || phase === 'paused' || phase === 'gameover' || phase === 'interrupted') {
          e.preventDefault();
          onRestart();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, onPauseToggle, onRestart]);

  return (
    <div
      ref={shellRef}
      className="flex min-h-screen flex-col bg-[#0b0c0f] text-[#f5f7fa]"
    >
      {/* Compact Top Game Bar */}
      <header className="z-30 flex h-13 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#101218] px-3 sm:px-5">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/"
            onClick={() => sound.click()}
            className="inline-flex items-center gap-1.5 rounded border border-white/10 bg-[#181b24] px-2.5 py-1 text-xs font-semibold text-zinc-200 transition-colors hover:border-white/25 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">CYBERMANIA</span>
          </Link>

          <div className="flex items-baseline gap-2 truncate">
            <h1 className="font-display text-xl font-bold tracking-wider text-white uppercase">
              {game.title}
            </h1>
            <span className="hidden md:inline text-xs font-medium text-zinc-400">
              {game.modes.find((m) => m.id === selectedModeId)?.label ?? game.subtitle}
            </span>
          </div>
        </div>

        {/* Dynamic Live HUD Slot */}
        <div className="flex items-center gap-3 overflow-x-auto">{hudContent}</div>

        {/* Quick Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {personalBestDisplay && (
            <div className="hidden xl:flex items-center gap-1.5 rounded border border-white/10 bg-[#151821] px-2.5 py-1 text-xs">
              <Trophy className="h-3.5 w-3.5 text-[#a3ff12]" />
              <span className="text-zinc-400">Best:</span>
              <span className="font-mono-tech font-semibold text-white">{personalBestDisplay}</span>
            </div>
          )}

          {(phase === 'playing' || phase === 'paused') && (
            <button
              type="button"
              onClick={onPauseToggle}
              title={phase === 'paused' ? 'Resume (P)' : 'Pause (P)'}
              className="flex h-8 w-8 items-center justify-center rounded border border-white/10 bg-[#181b24] text-zinc-200 hover:border-white/25 hover:text-white cursor-pointer"
            >
              {phase === 'paused' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
          )}

          {phase !== 'start' && (
            <button
              type="button"
              onClick={onRestart}
              title="Instant Restart (R)"
              className="flex h-8 w-8 items-center justify-center rounded border border-white/10 bg-[#181b24] text-zinc-200 hover:border-white/25 hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
            title={muted ? 'Unmute' : 'Mute'}
            className="flex h-8 w-8 items-center justify-center rounded border border-white/10 bg-[#181b24] text-zinc-200 hover:border-white/25 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          {fullscreenSupported && (
            <button
              type="button"
              onClick={() => void toggleFullscreen(shellRef.current)}
              aria-label="Toggle Fullscreen"
              title="Fullscreen"
              className="flex h-8 w-8 items-center justify-center rounded border border-white/10 bg-[#181b24] text-zinc-200 hover:border-white/25 hover:text-white cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      </header>

      {/* Main Arena Viewport */}
      <main className="relative flex flex-1 items-center justify-center overflow-hidden p-2 sm:p-4">
        {children}

        {/* Start Screen Overlay */}
        {phase === 'start' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0b0c0f]/88 backdrop-blur-sm p-4">
            <div className="w-full max-w-2xl rounded-lg border border-white/15 bg-[#12141b] p-6 sm:p-7 shadow-2xl">
              <div className="flex flex-col sm:flex-row gap-5">
                <img
                  src={game.coverImage}
                  alt={game.title}
                  className="hidden sm:block h-44 w-33 shrink-0 rounded object-cover ring-1 ring-white/15"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-widest text-[#a3ff12]">
                      {game.genre} · {game.players} · {game.duration}
                    </span>
                  </div>

                  <h2 className="mt-1 font-display text-4xl font-bold tracking-wide text-white uppercase leading-none">
                    {game.title}
                  </h2>
                  <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
                    {game.brief}
                  </p>

                  {/* Mode Selector */}
                  {game.modes.length > 0 && (
                    <div className="mt-4">
                      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        Select Mode
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {game.modes.map((m) => {
                          const active = m.id === selectedModeId;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                sound.click();
                                onSelectMode(m.id);
                              }}
                              className={`rounded border px-3 py-1.5 text-left transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#a3ff12] bg-[#a3ff12]/15 text-white'
                                  : 'border-white/10 bg-[#181b24] text-zinc-300 hover:border-white/30'
                              }`}
                            >
                              <div className="text-xs font-bold uppercase tracking-wide">{m.label}</div>
                              <div className="text-[11px] text-zinc-400">{m.description}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Controls Grid */}
              <div className="mt-5 rounded border border-white/10 bg-[#0d0f14] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    <Keyboard className="h-3.5 w-3.5 text-[#a3ff12]" />
                    Controls
                  </span>
                  {game.hasAltControls && (
                    <button
                      type="button"
                      onClick={toggleAltP2Controls}
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold border cursor-pointer transition-colors ${
                        altP2Controls
                          ? 'border-[#a3ff12]/60 bg-[#a3ff12]/15 text-[#a3ff12]'
                          : 'border-white/10 bg-[#181b24] text-zinc-300 hover:text-white'
                      }`}
                    >
                      P2 Keys: {altP2Controls ? 'IJKL + / (Alt)' : 'Arrows + RShift'}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {game.controls.map((c) => (
                    <div key={c.label} className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-zinc-400">{c.label}</span>
                      <div className="flex flex-wrap gap-1">
                        {c.keys.map((k) => (
                          <kbd
                            key={k}
                            className="rounded border border-white/15 bg-[#1a1d26] px-1.5 py-0.5 font-mono-tech text-[11px] font-semibold text-zinc-100"
                          >
                            {k}
                          </kbd>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Optional Nickname & Start Action */}
              <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex flex-1 items-center gap-2">
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => onNicknameChange(e.target.value)}
                    placeholder={game.category === 'multiplayer' ? 'Match / Team tag (optional)' : 'Player nickname (optional)'}
                    maxLength={24}
                    aria-label="Player nickname"
                    className="w-full rounded border border-white/15 bg-[#0b0c0f] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-[#a3ff12] focus:outline-none"
                  />
                  {personalBestDisplay && (
                    <div className="shrink-0 rounded border border-white/10 bg-[#171a22] px-3 py-2 text-xs">
                      <span className="text-zinc-400">Best </span>
                      <span className="font-mono-tech font-bold text-[#a3ff12]">{personalBestDisplay}</span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    sound.unlock();
                    sound.click();
                    onStart();
                  }}
                  data-testid="start-game-btn"
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded bg-[#a3ff12] px-6 py-2.5 text-sm font-bold uppercase tracking-wider text-[#0b0c0f] transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Start Match
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 3-Second Countdown Overlay */}
        {phase === 'countdown' && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/45 backdrop-blur-[2px]">
            <div className="text-center">
              <div className="font-mono-tech text-xs font-semibold uppercase tracking-[0.3em] text-zinc-300">
                Get Ready
              </div>
              <div className="mt-1 font-display text-8xl font-bold text-[#a3ff12] drop-shadow-lg">
                {countdownValue > 0 ? countdownValue : 'GO!'}
              </div>
            </div>
          </div>
        )}

        {/* Pause Overlay */}
        {phase === 'paused' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-lg border border-white/15 bg-[#12141b] p-6 text-center shadow-2xl">
              <h2 className="font-display text-3xl font-bold tracking-wider text-white uppercase">
                Paused
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Press <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono-tech">P</kbd> or <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono-tech">Esc</kbd> to resume
              </p>
              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={onPauseToggle}
                  className="inline-flex items-center justify-center gap-2 rounded bg-[#a3ff12] px-4 py-2.5 text-sm font-bold uppercase tracking-wider text-[#0b0c0f] cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Resume
                </button>
                <button
                  type="button"
                  onClick={onRestart}
                  className="inline-flex items-center justify-center gap-2 rounded border border-white/15 bg-[#1a1e28] px-4 py-2.5 text-sm font-semibold text-white hover:border-white/30 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  Restart (R)
                </button>
                <Link
                  to="/"
                  className="inline-flex items-center justify-center gap-2 rounded border border-white/10 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:text-white"
                >
                  Return to CYBERMANIA
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Interrupted Official Event Run Overlay */}
        {phase === 'interrupted' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/82 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-lg border border-amber-500/40 bg-[#12141b] p-6 text-center shadow-2xl">
              <ShieldAlert className="mx-auto h-10 w-10 text-amber-400" />
              <h2 className="mt-3 font-display text-3xl font-bold tracking-wide text-white uppercase">
                Run Interrupted
              </h2>
              <p className="mt-2 text-sm text-zinc-300">
                Official Event Mode timed runs cannot be paused or backgrounded. Start a clean attempt to record an official result.
              </p>
              <div className="mt-5 flex flex-col sm:flex-row gap-2.5 justify-center">
                <button
                  type="button"
                  onClick={onRestart}
                  className="inline-flex items-center justify-center gap-2 rounded bg-[#a3ff12] px-5 py-2.5 text-sm font-bold uppercase tracking-wider text-[#0b0c0f] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  Restart Clean Run
                </button>
                <Link
                  to="/"
                  className="inline-flex items-center justify-center rounded border border-white/15 bg-[#181b24] px-4 py-2.5 text-sm font-semibold text-zinc-200 hover:text-white"
                >
                  Exit
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Game Over / Victory Overlay */}
        {phase === 'gameover' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div
              className="w-full max-w-xl rounded-lg border border-white/15 bg-[#12141b] p-6 shadow-2xl"
              data-testid="gameover-overlay"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono-tech text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
                    {game.title} · {game.modes.find((m) => m.id === selectedModeId)?.label}
                  </div>
                  <h2 className="mt-1 font-display text-4xl font-bold tracking-wide text-white uppercase leading-none">
                    {resultHeadline}
                  </h2>
                  {resultSubline && (
                    <p className="mt-1.5 text-sm font-medium text-[#a3ff12]">{resultSubline}</p>
                  )}
                </div>
                {isNewBest && (
                  <span className="inline-flex items-center gap-1 rounded bg-[#a3ff12] px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#0b0c0f]">
                    <Trophy className="h-3.5 w-3.5" />
                    New Best
                  </span>
                )}
              </div>

              {resultStats.length > 0 && (
                <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {resultStats.map((s) => (
                    <div
                      key={s.label}
                      className={`rounded border p-3 ${
                        s.highlight
                          ? 'border-[#a3ff12]/40 bg-[#a3ff12]/10'
                          : 'border-white/10 bg-[#0d0f14]'
                      }`}
                    >
                      <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                        {s.label}
                      </div>
                      <div className="mt-0.5 font-mono-tech text-lg font-bold text-white">
                        {s.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {personalBestDisplay && (
                <div className="mt-4 flex items-center justify-between rounded border border-white/10 bg-[#0d0f14] px-3.5 py-2 text-xs">
                  <span className="text-zinc-400">Station Personal Best</span>
                  <span className="font-mono-tech font-bold text-white">{personalBestDisplay}</span>
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onRestart}
                  data-testid="play-again-btn"
                  className="inline-flex flex-1 whitespace-nowrap items-center justify-center gap-2 rounded bg-[#a3ff12] px-4 py-2.5 text-sm font-bold uppercase tracking-wider text-[#0b0c0f] transition-transform hover:scale-[1.01] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" />
                  Play Again (R)
                </button>

                {onNextParticipant && (
                  <button
                    type="button"
                    onClick={onNextParticipant}
                    className="inline-flex whitespace-nowrap items-center justify-center gap-1.5 rounded border border-white/20 bg-[#1a1d26] px-4 py-2.5 text-sm font-semibold text-white hover:border-white/35 cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4 shrink-0 text-[#a3ff12]" />
                    Next Player
                  </button>
                )}

                <Link
                  to="/"
                  className="inline-flex whitespace-nowrap items-center justify-center rounded border border-white/10 bg-[#151820] px-4 py-2.5 text-sm font-semibold text-zinc-300 hover:text-white"
                >
                  Return to CYBERMANIA
                </Link>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
