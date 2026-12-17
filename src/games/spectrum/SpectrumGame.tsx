import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameDefinition } from '../../config/games';
import { GameShell } from '../../components/GameShell';
import { useGameLifecycle } from '../../hooks/useGameLifecycle';
import { createRng, randomSeed } from '../../lib/prng';
import { generateClassicColors, generateExtremeColors } from '../../lib/color';
import { sound } from '../../lib/audio';

interface GridData {
  cols: number;
  rows: number;
  oddIndex: number;
  baseCss: string;
  oddCss: string;
  level: number;
  deltaE: number;
}

const TOTAL_TIME = 30;

function getExtremeDimensions(score: number): { cols: number; rows: number; level: number } {
  if (score < 2) return { cols: 4, rows: 3, level: 1 };
  if (score < 5) return { cols: 5, rows: 4, level: 2 };
  if (score < 8) return { cols: 6, rows: 4, level: 3 };
  if (score < 12) return { cols: 8, rows: 5, level: 4 };
  if (score < 17) return { cols: 10, rows: 5, level: 5 };
  if (score < 23) return { cols: 12, rows: 6, level: 6 };
  return { cols: 14, rows: 7, level: 7 };
}

function getPerformanceTitle(score: number, accuracy: number): string {
  if (score >= 22 && accuracy >= 88) return 'Spectrum Master';
  if (score >= 16 && accuracy >= 80) return 'Eagle Vision';
  if (score >= 10) return 'Sharp Eye';
  if (score >= 5) return 'Chromatic Tracker';
  return 'Calibration Cadet';
}

export const SpectrumGame: React.FC<{ game: GameDefinition }> = ({ game }) => {
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TOTAL_TIME);
  const [round, setRound] = useState(0);
  const [streak, setStreak] = useState(0);
  const [clicksTotal, setClicksTotal] = useState(0);
  const [clicksCorrect, setClicksCorrect] = useState(0);
  const [highestLevel, setHighestLevel] = useState(1);
  const [missIndex, setMissIndex] = useState<number | null>(null);
  const [hitIndex, setHitIndex] = useState<number | null>(null);
  const [penaltyFlash, setPenaltyFlash] = useState(false);
  const [grid, setGrid] = useState<GridData>(() => ({
    cols: 12,
    rows: 6,
    oddIndex: 0,
    baseCss: 'rgb(80, 180, 220)',
    oddCss: 'rgb(160, 120, 220)',
    level: 1,
    deltaE: 0.12,
  }));

  const rngRef = useRef<() => number>(() => Math.random());
  const roundStartRef = useRef<number>(performance.now());
  const reactionTimesRef = useRef<number[]>([]);
  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const bestStreakRef = useRef(0);
  const clicksTotalRef = useRef(0);
  const clicksCorrectRef = useRef(0);
  const highestLevelRef = useRef(1);
  const missTimerRef = useRef<number | null>(null);
  const hitTimerRef = useRef<number | null>(null);

  const selectedModeRef = useRef<string>('classic');

  const buildNextGrid = useCallback((nextScore: number, modeId: string) => {
    const isClassic = modeId === 'classic';
    const dims = isClassic
      ? { cols: 12, rows: 6, level: Math.min(12, Math.floor(nextScore / 3) + 1) }
      : getExtremeDimensions(nextScore);

    const total = dims.cols * dims.rows;
    const rng = rngRef.current;
    const oddIndex = Math.floor(rng() * total);
    const colors = isClassic
      ? generateClassicColors(nextScore, rng)
      : generateExtremeColors(nextScore, rng);

    if (dims.level > highestLevelRef.current) {
      highestLevelRef.current = dims.level;
      setHighestLevel(dims.level);
    }

    setGrid({
      cols: dims.cols,
      rows: dims.rows,
      oddIndex,
      baseCss: colors.baseCss,
      oddCss: colors.oddCss,
      level: dims.level,
      deltaE: colors.deltaE,
    });
    setRound((r) => r + 1);
    roundStartRef.current = performance.now();
  }, []);

  const resetAll = useCallback(() => {
    rngRef.current = createRng(randomSeed());
    scoreRef.current = 0;
    streakRef.current = 0;
    bestStreakRef.current = 0;
    clicksTotalRef.current = 0;
    clicksCorrectRef.current = 0;
    highestLevelRef.current = 1;
    reactionTimesRef.current = [];
    setScore(0);
    setTimeLeft(TOTAL_TIME);
    setStreak(0);
    setClicksTotal(0);
    setClicksCorrect(0);
    setHighestLevel(1);
    setMissIndex(null);
    setHitIndex(null);
    setPenaltyFlash(false);
    buildNextGrid(0, selectedModeRef.current);
  }, [buildNextGrid]);

  const startPlay = useCallback(() => {
    roundStartRef.current = performance.now();
  }, []);

  const lifecycle = useGameLifecycle({
    game,
    useCountdown: true,
    isTimedEventSensitive: true,
    onStartPlay: startPlay,
    onResetState: resetAll,
  });

  selectedModeRef.current = lifecycle.selectedModeId;

  // Initialize preview grid once on mount/mode change
  useEffect(() => {
    if (lifecycle.phase === 'start') {
      buildNextGrid(0, lifecycle.selectedModeId);
    }
  }, [buildNextGrid, lifecycle.phase, lifecycle.selectedModeId]);

  // High-resolution timer loop while playing
  useEffect(() => {
    if (lifecycle.phase !== 'playing') return;
    let last = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setTimeLeft((prev) => {
        const next = Math.max(0, prev - dt);
        if (next <= 0) {
          return 0;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [lifecycle.phase]);

  // Handle time expiration cleanly
  const finishedRef = useRef(false);
  useEffect(() => {
    if (lifecycle.phase === 'playing') {
      finishedRef.current = false;
    }
  }, [lifecycle.phase]);

  useEffect(() => {
    if (lifecycle.phase === 'playing' && timeLeft <= 0 && !finishedRef.current) {
      finishedRef.current = true;
      const finalScore = scoreRef.current;
      const total = clicksTotalRef.current;
      const correct = clicksCorrectRef.current;
      const accuracy = total > 0 ? (correct / total) * 100 : 0;
      const rts = reactionTimesRef.current;
      const avgRt = rts.length > 0 ? Math.round(rts.reduce((a, b) => a + b, 0) / rts.length) : 0;
      const title = getPerformanceTitle(finalScore, accuracy);

      if (finalScore >= 10) {
        sound.victory();
      } else {
        sound.countdown(true);
      }

      lifecycle.recordMatchResult({
        scoreValue: finalScore,
        scoreDisplay: `${finalScore} pts`,
        accuracy,
        meta: `${title} · Lv ${highestLevelRef.current}`,
        headline: title.toUpperCase(),
        subline: `Flagged ${finalScore} anomalies in 30 seconds (Entertainment perception challenge)`,
        stats: [
          { label: 'Final Score', value: `${finalScore}`, highlight: true },
          { label: 'Accuracy', value: `${accuracy.toFixed(1)}%` },
          { label: 'Avg Reaction', value: avgRt > 0 ? `${avgRt} ms` : '—' },
          { label: 'Best Streak', value: `${bestStreakRef.current}x` },
          { label: 'Max Difficulty', value: `Level ${highestLevelRef.current}` },
          { label: 'Mode', value: lifecycle.selectedModeId === 'classic' ? 'Classic 12×6' : 'Extreme OKLCH' },
        ],
      });
    }
  }, [lifecycle, timeLeft]);

  useEffect(() => {
    return () => {
      if (missTimerRef.current) window.clearTimeout(missTimerRef.current);
      if (hitTimerRef.current) window.clearTimeout(hitTimerRef.current);
    };
  }, []);

  const handleTileClick = (index: number) => {
    if (lifecycle.phase !== 'playing') return;

    clicksTotalRef.current += 1;
    setClicksTotal(clicksTotalRef.current);

    if (index === grid.oddIndex) {
      const rt = Math.max(80, Math.round(performance.now() - roundStartRef.current));
      reactionTimesRef.current.push(rt);
      clicksCorrectRef.current += 1;
      setClicksCorrect(clicksCorrectRef.current);

      scoreRef.current += 1;
      setScore(scoreRef.current);

      streakRef.current += 1;
      setStreak(streakRef.current);
      if (streakRef.current > bestStreakRef.current) {
        bestStreakRef.current = streakRef.current;
      }

      sound.crit();
      setHitIndex(index);
      if (hitTimerRef.current) window.clearTimeout(hitTimerRef.current);
      hitTimerRef.current = window.setTimeout(() => setHitIndex(null), 180);

      buildNextGrid(scoreRef.current, lifecycle.selectedModeId);
    } else {
      streakRef.current = 0;
      setStreak(0);
      sound.miss();
      setMissIndex(index);
      setPenaltyFlash(true);
      if (missTimerRef.current) window.clearTimeout(missTimerRef.current);
      missTimerRef.current = window.setTimeout(() => {
        setMissIndex(null);
        setPenaltyFlash(false);
      }, 280);

      setTimeLeft((prev) => Math.max(0, prev - 2));
    }
  };

  const accuracyLive = clicksTotal > 0 ? Math.round((clicksCorrect / clicksTotal) * 100) : 100;
  const isClassic = lifecycle.selectedModeId === 'classic';

  return (
    <GameShell
      game={game}
      phase={lifecycle.phase}
      countdownValue={lifecycle.countdownValue}
      selectedModeId={lifecycle.selectedModeId}
      onSelectMode={lifecycle.setSelectedModeId}
      nickname={lifecycle.nickname}
      onNicknameChange={lifecycle.setNickname}
      onStart={lifecycle.beginCountdownOrPlay}
      onRestart={lifecycle.handleRestart}
      onPauseToggle={lifecycle.handlePauseToggle}
      onNextParticipant={lifecycle.handleNextParticipant}
      personalBestDisplay={lifecycle.personalBestDisplay}
      isNewBest={lifecycle.isNewBest}
      resultHeadline={lifecycle.resultHeadline}
      resultSubline={lifecycle.resultSubline}
      resultStats={lifecycle.resultStats}
      hudContent={
        <div className="flex items-center gap-3 sm:gap-5 font-mono-tech text-xs sm:text-sm">
          <div>
            <span className="text-zinc-400">SCORE </span>
            <span className="font-bold text-[#a3ff12]" data-testid="spectrum-score">{score}</span>
          </div>
          <div>
            <span className="text-zinc-400">STREAK </span>
            <span className="font-bold text-white">{streak}x</span>
          </div>
          <div className="hidden sm:block">
            <span className="text-zinc-400">ACC </span>
            <span className="font-bold text-white">{accuracyLive}%</span>
          </div>
          <div className="hidden md:block">
            <span className="text-zinc-400">LV </span>
            <span className="font-bold text-cyan-300">{highestLevel}</span>
          </div>
          <div className={`rounded px-2 py-0.5 font-bold ${timeLeft <= 6 ? 'bg-rose-500/20 text-rose-400' : 'bg-white/5 text-white'}`}>
            {timeLeft.toFixed(1)}s
          </div>
        </div>
      }
    >
      <div className="flex w-full max-w-5xl flex-col items-center justify-center">
        <div
          className={`relative w-full rounded-lg border bg-[#06070a] p-4 sm:p-6 shadow-2xl transition-colors ${
            penaltyFlash ? 'border-rose-500/70' : 'border-white/10'
          }`}
        >
          {/* Header status inside optical chamber */}
          <div className="mb-4 flex items-center justify-between text-xs font-mono-tech text-zinc-400">
            <span>
              {isClassic ? 'CLASSIC 12×6 DETECTOR' : `EXTREME OKLCH · ${grid.cols}×${grid.rows} MATRIX`}
            </span>
            <span className="text-zinc-500">
              {penaltyFlash ? (
                <span className="font-bold text-rose-400">MISS PENALTY −2.0s</span>
              ) : (
                `ROUND ${round + 1} · Δ ${(grid.deltaE * 100).toFixed(1)}`
              )}
            </span>
          </div>

          {/* Luminous Optical Grid */}
          <div
            data-testid="spectrum-grid"
            className={`mx-auto grid w-full items-center justify-items-center gap-1.5 sm:gap-2.5 ${
              lifecycle.phase !== 'playing' ? 'opacity-25 pointer-events-none' : ''
            }`}
            style={{
              gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))`,
              maxWidth: grid.cols >= 12 ? '900px' : grid.cols >= 8 ? '720px' : '560px',
            }}
          >
            {Array.from({ length: grid.cols * grid.rows }, (_, i) => {
              const isOdd = i === grid.oddIndex;
              const tileColor = isOdd ? grid.oddCss : grid.baseCss;
              const isMiss = missIndex === i;
              const isHit = hitIndex === i;

              return (
                <button
                  key={`${round}-${i}`}
                  type="button"
                  onClick={() => handleTileClick(i)}
                  data-odd={isOdd ? 'true' : 'false'}
                  aria-label={isOdd ? 'Target anomaly tile' : `Spectral tile ${i + 1}`}
                  className={`group relative aspect-square w-full cursor-pointer transition-transform duration-100 hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    isClassic ? 'rounded-full' : 'rounded-lg'
                  } ${isMiss ? 'ring-2 ring-rose-500 scale-90' : ''} ${
                    isHit ? 'ring-2 ring-[#a3ff12] scale-115' : ''
                  }`}
                  style={
                    isClassic
                      ? {
                          background: `radial-gradient(circle, ${tileColor} 0%, ${tileColor} 38%, transparent 74%)`,
                        }
                      : {
                          backgroundColor: tileColor,
                          boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)',
                        }
                  }
                />
              );
            })}
          </div>
        </div>
      </div>
    </GameShell>
  );
};

export default SpectrumGame;
