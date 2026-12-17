import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameDefinition } from '../../config/games';
import { GameShell } from '../../components/GameShell';
import { useGameLifecycle } from '../../hooks/useGameLifecycle';
import { usePlatform } from '../../context/platform-context';
import { createRng, randomSeed } from '../../lib/prng';
import { sound } from '../../lib/audio';

const ARENA_W = 1040;
const ARENA_H = 600;
const MARGIN_X = 64;
const MARGIN_TOP = 64;
const MARGIN_BOTTOM = 56;
const DURATION_SEC = 45;

interface Target {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  maxR: number;
  kind: 'primary' | 'decoy';
  spawnedAt: number;
  ttl: number;
  hitFlash: number;
}

interface HitEffect {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
}

export const DeadshotGame: React.FC<{ game: GameDefinition }> = ({ game }) => {
  const { reducedMotion } = usePlatform();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hudScore, setHudScore] = useState(0);
  const [hudCombo, setHudCombo] = useState(0);
  const [hudTime, setHudTime] = useState(DURATION_SEC);
  const [hudAcc, setHudAcc] = useState(100);

  const stateRef = useRef({
    score: 0,
    timeLeft: DURATION_SEC,
    hits: 0,
    misses: 0,
    combo: 0,
    maxCombo: 0,
    reactionTimes: [] as number[],
    targets: [] as Target[],
    effects: [] as HitEffect[],
    sparks: [] as Spark[],
    nextId: 1,
    spawnTimer: 0,
    mouseX: ARENA_W / 2,
    mouseY: ARENA_H / 2,
    mouseDown: false,
    crosshairRecoil: 0,
    shake: 0,
    trackingTickAccum: 0,
    rng: (() => Math.random()) as () => number,
    ended: false,
  });

  const spawnTarget = useCallback((modeId: string, forcePrimary = false) => {
    const st = stateRef.current;
    const rng = st.rng;

    const activePrimaries = st.targets.filter((t) => t.kind === 'primary').length;
    const isDecoy =
      !forcePrimary &&
      activePrimaries >= 1 &&
      modeId !== 'precision' &&
      rng() < (modeId === 'flick' ? 0.2 : 0.14);

    const diffRatio = Math.min(1, st.hits / 45);
    let r = 28;
    let ttl = 2.1;
    let vx = 0;
    let vy = 0;

    if (modeId === 'flick') {
      r = Math.max(15, 30 - diffRatio * 13);
      ttl = Math.max(0.95, 2.2 - diffRatio * 1.1);
      if (st.hits >= 6) {
        const spd = 45 + diffRatio * 145;
        const ang = rng() * Math.PI * 2;
        vx = Math.cos(ang) * spd;
        vy = Math.sin(ang) * spd;
      }
    } else if (modeId === 'precision') {
      r = Math.max(10, 15 - diffRatio * 4.5);
      ttl = Math.max(1.3, 2.4 - diffRatio * 0.9);
    } else if (modeId === 'tracking') {
      r = isDecoy ? 20 : Math.max(22, 30 - diffRatio * 7);
      ttl = isDecoy ? 3.5 : 8.0;
      const spd = 140 + diffRatio * 150;
      const ang = rng() * Math.PI * 2;
      vx = Math.cos(ang) * spd;
      vy = Math.sin(ang) * spd;
    }

    // Keep strictly inside playable bounds, avoiding existing targets
    let px = MARGIN_X + r + rng() * (ARENA_W - (MARGIN_X + r) * 2);
    let py = MARGIN_TOP + r + rng() * (ARENA_H - MARGIN_TOP - MARGIN_BOTTOM - r * 2);

    for (let tries = 0; tries < 10; tries++) {
      const tx = MARGIN_X + r + rng() * (ARENA_W - (MARGIN_X + r) * 2);
      const ty = MARGIN_TOP + r + rng() * (ARENA_H - MARGIN_TOP - MARGIN_BOTTOM - r * 2);
      const tooClose = st.targets.some((t) => Math.hypot(t.x - tx, t.y - ty) < t.r + r + 26);
      if (!tooClose) {
        px = tx;
        py = ty;
        break;
      }
    }

    st.targets.push({
      id: st.nextId++,
      x: px,
      y: py,
      vx,
      vy,
      r,
      maxR: r,
      kind: isDecoy ? 'decoy' : 'primary',
      spawnedAt: performance.now(),
      ttl,
      hitFlash: 0,
    });
  }, []);

  const resetGame = useCallback(() => {
    const st = stateRef.current;
    st.score = 0;
    st.timeLeft = DURATION_SEC;
    st.hits = 0;
    st.misses = 0;
    st.combo = 0;
    st.maxCombo = 0;
    st.reactionTimes = [];
    st.targets = [];
    st.effects = [];
    st.sparks = [];
    st.spawnTimer = 0;
    st.crosshairRecoil = 0;
    st.shake = 0;
    st.trackingTickAccum = 0;
    st.mouseDown = false;
    st.rng = createRng(randomSeed());
    st.ended = false;
    setHudScore(0);
    setHudCombo(0);
    setHudTime(DURATION_SEC);
    setHudAcc(100);
  }, []);

  const lifecycle = useGameLifecycle({
    game,
    useCountdown: true,
    isTimedEventSensitive: true,
    onStartPlay: () => {
      const m = selectedModeRef.current;
      spawnTarget(m, true);
      if (m === 'flick') spawnTarget(m, true);
    },
    onResetState: resetGame,
  });

  const selectedModeRef = useRef(lifecycle.selectedModeId);
  selectedModeRef.current = lifecycle.selectedModeId;

  const spawnBurst = useCallback((x: number, y: number, color: string, count = 12) => {
    const st = stateRef.current;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 90 + Math.random() * 210;
      st.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color,
        life: 0.32,
      });
    }
  }, []);

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    stateRef.current.mouseX = ((e.clientX - rect.left) / rect.width) * ARENA_W;
    stateRef.current.mouseY = ((e.clientY - rect.top) / rect.height) * ARENA_H;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (lifecycle.phase !== 'playing') return;
    handleCanvasPointerMove(e);
    const st = stateRef.current;
    st.mouseDown = true;
    st.crosshairRecoil = 8;

    const modeId = lifecycle.selectedModeId;
    if (modeId === 'tracking') {
      // Tracking registers hits while holding down; still penalize clicking directly on decoy
      for (let i = st.targets.length - 1; i >= 0; i--) {
        const t = st.targets[i];
        if (t.kind === 'decoy' && Math.hypot(st.mouseX - t.x, st.mouseY - t.y) <= t.r + 3) {
          st.misses += 1;
          st.combo = 0;
          st.score = Math.max(0, st.score - 60);
          st.targets.splice(i, 1);
          sound.miss();
          st.effects.push({ x: st.mouseX, y: st.mouseY - 10, text: 'DECOY -60', color: '#38bdf8', life: 0.6, maxLife: 0.6 });
          return;
        }
      }
      sound.click();
      return;
    }

    // Flick / Precision instant shot check
    let hitTargetIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < st.targets.length; i++) {
      const t = st.targets[i];
      const d = Math.hypot(st.mouseX - t.x, st.mouseY - t.y);
      if (d <= t.r + 2 && d < bestDist) {
        bestDist = d;
        hitTargetIdx = i;
      }
    }

    if (hitTargetIdx !== -1) {
      const t = st.targets[hitTargetIdx];
      st.targets.splice(hitTargetIdx, 1);

      if (t.kind === 'decoy') {
        st.misses += 1;
        st.combo = 0;
        st.score = Math.max(0, st.score - 80);
        if (!reducedMotion) st.shake = 6;
        sound.miss();
        spawnBurst(t.x, t.y, '#38bdf8', 10);
        st.effects.push({ x: t.x, y: t.y - 12, text: 'DECOY -80', color: '#38bdf8', life: 0.65, maxLife: 0.65 });
      } else {
        const rt = Math.round(performance.now() - t.spawnedAt);
        st.reactionTimes.push(rt);
        st.hits += 1;
        st.combo += 1;
        if (st.combo > st.maxCombo) st.maxCombo = st.combo;

        const centerBonus = bestDist < t.r * 0.35 ? 1.25 : 1;
        const mult = 1 + Math.min(2.5, Math.floor(st.combo / 4) * 0.25);
        const pts = Math.round(100 * centerBonus * mult);
        st.score += pts;

        if (!reducedMotion) st.shake = 3.5;
        if (centerBonus > 1) sound.crit();
        else sound.shoot();

        spawnBurst(t.x, t.y, '#ff3b4e', 14);
        st.effects.push({
          x: t.x,
          y: t.y - 12,
          text: centerBonus > 1 ? `BULLSEYE +${pts}` : `+${pts}`,
          color: centerBonus > 1 ? '#a3ff12' : '#ffffff',
          life: 0.55,
          maxLife: 0.55,
        });

        // Keep arena snappy: immediately maintain active target count
        const desired = modeId === 'flick' ? 2 : 1;
        while (st.targets.filter((x) => x.kind === 'primary').length < desired) {
          spawnTarget(modeId, true);
        }
      }
    } else {
      st.misses += 1;
      st.combo = 0;
      sound.miss();
      st.effects.push({
        x: st.mouseX,
        y: st.mouseY - 10,
        text: 'MISS',
        color: '#9ca3af',
        life: 0.4,
        maxLife: 0.4,
      });
    }
  };

  const handleCanvasPointerUp = () => {
    stateRef.current.mouseDown = false;
  };

  // Main Simulation & Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = stateRef.current;
      const modeId = lifecycle.selectedModeId;

      if (lifecycle.phase === 'playing' && !st.ended) {
        st.timeLeft = Math.max(0, st.timeLeft - dt);
        st.crosshairRecoil = Math.max(0, st.crosshairRecoil - dt * 32);
        st.shake = Math.max(0, st.shake - dt * 24);

        // Update targets
        for (let i = st.targets.length - 1; i >= 0; i--) {
          const t = st.targets[i];
          t.x += t.vx * dt;
          t.y += t.vy * dt;
          t.hitFlash = Math.max(0, t.hitFlash - dt * 6);

          // Bounce cleanly inside safe playable margin
          if (t.x - t.r < MARGIN_X) {
            t.x = MARGIN_X + t.r;
            t.vx = Math.abs(t.vx);
          } else if (t.x + t.r > ARENA_W - MARGIN_X) {
            t.x = ARENA_W - MARGIN_X - t.r;
            t.vx = -Math.abs(t.vx);
          }
          if (t.y - t.r < MARGIN_TOP) {
            t.y = MARGIN_TOP + t.r;
            t.vy = Math.abs(t.vy);
          } else if (t.y + t.r > ARENA_H - MARGIN_BOTTOM) {
            t.y = ARENA_H - MARGIN_BOTTOM - t.r;
            t.vy = -Math.abs(t.vy);
          }

          const age = (now - t.spawnedAt) / 1000;
          if (modeId === 'flick' && t.kind === 'primary') {
            const shrinkPct = Math.max(0.45, 1 - (age / t.ttl) * 0.55);
            t.r = t.maxR * shrinkPct;
          }

          if (age >= t.ttl) {
            st.targets.splice(i, 1);
            if (t.kind === 'primary' && modeId !== 'tracking') {
              st.combo = 0;
            }
          }
        }

        // Tracking continuous laser-lock evaluation
        if (modeId === 'tracking') {
          const activePrimary = st.targets.find((t) => t.kind === 'primary');
          if (!activePrimary) {
            spawnTarget('tracking', true);
          } else if (st.mouseDown) {
            st.trackingTickAccum += dt;
            if (st.trackingTickAccum >= 0.06) {
              st.trackingTickAccum -= 0.06;
              const dist = Math.hypot(st.mouseX - activePrimary.x, st.mouseY - activePrimary.y);
              if (dist <= activePrimary.r + 2) {
                st.hits += 1;
                st.combo += 1;
                if (st.combo > st.maxCombo) st.maxCombo = st.combo;
                const pts = 18 + Math.min(30, Math.floor(st.combo / 5) * 3);
                st.score += pts;
                activePrimary.hitFlash = 1;
                sound.hit();
                if (Math.random() < 0.35) {
                  spawnBurst(st.mouseX, st.mouseY, '#a3ff12', 4);
                }
              } else {
                st.misses += 1;
                st.combo = 0;
              }
            }
          }
        }

        // Maintain target population
        const desiredPrimary = modeId === 'flick' ? 2 : 1;
        const currentPrimary = st.targets.filter((t) => t.kind === 'primary').length;
        if (currentPrimary < desiredPrimary) {
          spawnTarget(modeId, true);
        }

        st.spawnTimer += dt;
        if (st.spawnTimer >= 2.2) {
          st.spawnTimer = 0;
          if (st.targets.length < 4 && modeId !== 'precision') {
            spawnTarget(modeId, false);
          }
        }

        // Update particles & floating text
        for (let i = st.effects.length - 1; i >= 0; i--) {
          const ef = st.effects[i];
          ef.life -= dt;
          ef.y -= 35 * dt;
          if (ef.life <= 0) st.effects.splice(i, 1);
        }
        for (let i = st.sparks.length - 1; i >= 0; i--) {
          const sp = st.sparks[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vx *= 0.92;
          sp.vy *= 0.92;
          sp.life -= dt;
          if (sp.life <= 0) st.sparks.splice(i, 1);
        }

        const totalShots = st.hits + st.misses;
        const acc = totalShots > 0 ? Math.round((st.hits / totalShots) * 100) : 100;
        setHudScore(st.score);
        setHudCombo(st.combo);
        setHudTime(st.timeLeft);
        setHudAcc(acc);

        if (st.timeLeft <= 0) {
          st.ended = true;
          const finalAcc = totalShots > 0 ? (st.hits / totalShots) * 100 : 0;
          const avgRt =
            st.reactionTimes.length > 0
              ? Math.round(st.reactionTimes.reduce((a, b) => a + b, 0) / st.reactionTimes.length)
              : 0;
          sound.victory();
          lifecycle.recordMatchResult({
            scoreValue: st.score,
            scoreDisplay: `${st.score} pts`,
            accuracy: finalAcc,
            meta: `${st.maxCombo}x combo · ${st.hits} hits`,
            headline: 'RANGE COMPLETE',
            subline: `Final Score ${st.score} · Accuracy ${finalAcc.toFixed(1)}%`,
            stats: [
              { label: 'Score', value: `${st.score}`, highlight: true },
              { label: 'Accuracy', value: `${finalAcc.toFixed(1)}%` },
              { label: 'Hits / Misses', value: `${st.hits} / ${st.misses}` },
              { label: 'Max Combo', value: `${st.maxCombo}x` },
              { label: 'Avg Reaction', value: avgRt > 0 ? `${avgRt} ms` : 'Tracking' },
              { label: 'Mode', value: modeId.toUpperCase() },
            ],
          });
        }
      }

      // Render tactical range
      ctx.save();
      if (st.shake > 0.2 && !reducedMotion) {
        ctx.translate((Math.random() - 0.5) * st.shake * 2, (Math.random() - 0.5) * st.shake * 2);
      }

      // Graphite Range Backdrop
      ctx.fillStyle = '#0e1015';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // Subtle tactical grid
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      for (let gx = 40; gx < ARENA_W; gx += 52) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, ARENA_H);
        ctx.stroke();
      }
      for (let gy = 40; gy < ARENA_H; gy += 52) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(ARENA_W, gy);
        ctx.stroke();
      }

      // Playable range frame boundary (ensures targets never overlap HUD)
      ctx.strokeStyle = 'rgba(255, 59, 78, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(
        MARGIN_X - 8,
        MARGIN_TOP - 8,
        ARENA_W - (MARGIN_X - 8) * 2,
        ARENA_H - MARGIN_TOP - MARGIN_BOTTOM + 16,
      );

      // Targets
      for (const t of st.targets) {
        const age = (now - t.spawnedAt) / 1000;
        const lifePct = Math.max(0, 1 - age / t.ttl);

        if (t.kind === 'decoy') {
          // Distinct cyan/slate decoy X-orb
          ctx.beginPath();
          ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#38bdf8';
          ctx.stroke();

          const d = t.r * 0.48;
          ctx.beginPath();
          ctx.moveTo(t.x - d, t.y - d);
          ctx.lineTo(t.x + d, t.y + d);
          ctx.moveTo(t.x + d, t.y - d);
          ctx.lineTo(t.x - d, t.y + d);
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        } else {
          // Tactical Crimson Bullseye Target
          ctx.beginPath();
          ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
          ctx.fillStyle = t.hitFlash > 0.2 ? '#a3ff12' : '#ff3b4e';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(t.x, t.y, t.r * 0.65, 0, Math.PI * 2);
          ctx.fillStyle = '#151821';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(t.x, t.y, t.r * 0.34, 0, Math.PI * 2);
          ctx.fillStyle = t.hitFlash > 0.2 ? '#ffffff' : '#ff3b4e';
          ctx.fill();

          // Expiration ring arc
          ctx.beginPath();
          ctx.arc(t.x, t.y, t.r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lifePct);
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // Sparks
      for (const sp of st.sparks) {
        ctx.globalAlpha = Math.max(0, sp.life / 0.32);
        ctx.fillStyle = sp.color;
        ctx.fillRect(sp.x - 2, sp.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;

      // Floating Score Callouts
      ctx.font = '700 14px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      for (const ef of st.effects) {
        ctx.globalAlpha = Math.max(0, ef.life / ef.maxLife);
        ctx.fillStyle = ef.color;
        ctx.fillText(ef.text, ef.x, ef.y);
      }
      ctx.globalAlpha = 1;

      // Custom Precision FPS Crosshair
      if (lifecycle.phase === 'playing') {
        const cx = st.mouseX;
        const cy = st.mouseY;
        const gap = 5 + st.crosshairRecoil;
        const len = 10;

        ctx.strokeStyle = '#a3ff12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - gap - len, cy);
        ctx.lineTo(cx - gap, cy);
        ctx.moveTo(cx + gap, cy);
        ctx.lineTo(cx + gap + len, cy);
        ctx.moveTo(cx, cy - gap - len);
        ctx.lineTo(cx, cy - gap);
        ctx.moveTo(cx, cy + gap);
        ctx.lineTo(cx, cy + gap + len);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, cy, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [lifecycle, reducedMotion, spawnBurst, spawnTarget]);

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
            <span className="font-bold text-[#a3ff12]" data-testid="deadshot-score">{hudScore}</span>
          </div>
          <div>
            <span className="text-zinc-400">COMBO </span>
            <span className="font-bold text-white">{hudCombo}x</span>
          </div>
          <div className="hidden sm:block">
            <span className="text-zinc-400">ACC </span>
            <span className="font-bold text-white">{hudAcc}%</span>
          </div>
          <div className={`rounded px-2 py-0.5 font-bold ${hudTime <= 7 ? 'bg-rose-500/20 text-rose-400' : 'bg-white/5 text-white'}`}>
            {hudTime.toFixed(1)}s
          </div>
        </div>
      }
    >
      <div className="relative flex w-full max-w-[1040px] items-center justify-center">
        <canvas
          ref={canvasRef}
          width={ARENA_W}
          height={ARENA_H}
          onPointerMove={handleCanvasPointerMove}
          onPointerDown={handleCanvasPointerDown}
          onPointerUp={handleCanvasPointerUp}
          onPointerLeave={handleCanvasPointerUp}
          data-testid="deadshot-canvas"
          className={`aspect-[1040/600] w-full max-h-[calc(100vh-5.5rem)] rounded-lg border border-white/15 bg-[#0e1015] shadow-2xl touch-none ${
            lifecycle.phase === 'playing' ? 'cursor-none' : 'cursor-crosshair'
          }`}
        />
      </div>
    </GameShell>
  );
};

export default DeadshotGame;
