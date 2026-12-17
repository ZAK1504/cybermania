import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameDefinition } from '../../config/games';
import { GameShell } from '../../components/GameShell';
import { useGameLifecycle } from '../../hooks/useGameLifecycle';
import { usePlatform } from '../../context/platform-context';
import { createRng, randomSeed } from '../../lib/prng';
import { sound } from '../../lib/audio';

const ARENA_W = 1040;
const ARENA_H = 600;
const BORDER = 24;
const PLAYER_R = 13;

interface ControlMapping {
  id: string;
  label: string;
  // Transforms raw input (rx, ry) where rx in [-1,1], ry in [-1,1] into world movement (vx, vy)
  transform: (rx: number, ry: number) => [number, number];
  // Visual arrows showing what W, A, S, D currently do
  arrows: { w: string; a: string; s: string; d: string };
}

const MAPPINGS: ControlMapping[] = [
  {
    id: 'normal',
    label: 'NORMAL',
    transform: (rx, ry) => [rx, ry],
    arrows: { w: '↑', a: '←', s: '↓', d: '→' },
  },
  {
    id: 'flip-x',
    label: 'MIRROR X (A↔D)',
    transform: (rx, ry) => [-rx, ry],
    arrows: { w: '↑', a: '→', s: '↓', d: '←' },
  },
  {
    id: 'flip-y',
    label: 'INVERT Y (W↔S)',
    transform: (rx, ry) => [rx, -ry],
    arrows: { w: '↓', a: '←', s: '↑', d: '→' },
  },
  {
    id: 'rot-cw',
    label: 'ROTATE 90° CW',
    transform: (rx, ry) => [-ry, rx],
    arrows: { w: '→', a: '↑', s: '←', d: '↓' },
  },
  {
    id: 'rot-ccw',
    label: 'ROTATE 90° CCW',
    transform: (rx, ry) => [ry, -rx],
    arrows: { w: '←', a: '↓', s: '→', d: '↑' },
  },
  {
    id: 'inv-180',
    label: 'FULL INVERSE 180°',
    transform: (rx, ry) => [-rx, -ry],
    arrows: { w: '↓', a: '→', s: '↑', d: '←' },
  },
];

interface HazardBar {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  kind: 'wall' | 'laser';
  phaseOffset: number;
  period: number;
}

interface Checkpoint {
  x: number;
  y: number;
  r: number;
  pulse: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
}

export const BrainlagGame: React.FC<{ game: GameDefinition }> = ({ game }) => {
  const { reducedMotion } = usePlatform();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());

  const [hudScore, setHudScore] = useState(0);
  const [hudCheckpoints, setHudCheckpoints] = useState(0);
  const [hudLevel, setHudLevel] = useState(1);
  const [hudTime, setHudTime] = useState(0);
  const [mappingHud, setMappingHud] = useState<ControlMapping>(MAPPINGS[0]);

  const stRef = useRef({
    px: ARENA_W * 0.2,
    py: ARENA_H / 2,
    survival: 0,
    distance: 0,
    checkpointsCollected: 0,
    level: 1,
    mapping: MAPPINGS[0],
    pendingMapping: null as ControlMapping | null,
    remapCooldown: 6.0,
    warnTimer: 0,
    graceShieldTimer: 0,
    checkpoint: { x: ARENA_W * 0.78, y: ARENA_H / 2, r: 16, pulse: 0 } as Checkpoint,
    hazards: [] as HazardBar[],
    sparks: [] as Spark[],
    rng: (() => Math.random()) as () => number,
    ended: false,
  });

  const buildHazardsForLevel = useCallback((lvl: number, px: number, py: number) => {
    const st = stRef.current;
    const rng = st.rng;
    const count = Math.min(9, 2 + lvl);
    const list: HazardBar[] = [];

    for (let i = 0; i < count; i++) {
      const vertical = i % 2 === 0;
      const isLaser = i >= 2 && i % 3 === 0;
      const w = vertical ? (isLaser ? 12 : 22) : 130 + rng() * 90;
      const h = vertical ? 130 + rng() * 90 : (isLaser ? 12 : 22);
      let hx = BORDER + 70 + rng() * (ARENA_W - BORDER * 2 - 140 - w);
      const hy = BORDER + 60 + rng() * (ARENA_H - BORDER * 2 - 120 - h);

      // Guarantee fair clearance from player's current position
      if (Math.hypot(hx + w / 2 - px, hy + h / 2 - py) < 130) {
        hx = px < ARENA_W / 2 ? ARENA_W * 0.65 : ARENA_W * 0.25;
      }

      const spd = (75 + lvl * 18) * (rng() < 0.5 ? 1 : -1);
      list.push({
        x: hx,
        y: hy,
        w,
        h,
        vx: vertical ? spd : 0,
        vy: vertical ? 0 : spd,
        kind: isLaser ? 'laser' : 'wall',
        phaseOffset: rng() * 3,
        period: 2.6,
      });
    }
    st.hazards = list;
  }, []);

  const spawnNextCheckpoint = useCallback(() => {
    const st = stRef.current;
    const rng = st.rng;
    let cx = BORDER + 50 + rng() * (ARENA_W - BORDER * 2 - 100);
    let cy = BORDER + 50 + rng() * (ARENA_H - BORDER * 2 - 100);
    for (let tries = 0; tries < 14; tries++) {
      const tx = BORDER + 50 + rng() * (ARENA_W - BORDER * 2 - 100);
      const ty = BORDER + 50 + rng() * (ARENA_H - BORDER * 2 - 100);
      const farFromPlayer = Math.hypot(tx - st.px, ty - st.py) > 220;
      const safeFromHazard = !st.hazards.some(
        (hz) => tx > hz.x - 24 && tx < hz.x + hz.w + 24 && ty > hz.y - 24 && ty < hz.y + hz.h + 24,
      );
      if (farFromPlayer && safeFromHazard) {
        cx = tx;
        cy = ty;
        break;
      }
    }
    st.checkpoint = { x: cx, y: cy, r: 16, pulse: 0 };
  }, []);

  const resetGame = useCallback(() => {
    const st = stRef.current;
    st.rng = createRng(randomSeed());
    st.px = ARENA_W * 0.16;
    st.py = ARENA_H / 2;
    st.survival = 0;
    st.distance = 0;
    st.checkpointsCollected = 0;
    st.level = 1;
    st.mapping = MAPPINGS[0];
    st.pendingMapping = null;
    st.remapCooldown = 5.5;
    st.warnTimer = 0;
    st.graceShieldTimer = 1.0;
    st.sparks = [];
    st.ended = false;
    keysRef.current.clear();
    buildHazardsForLevel(1, st.px, st.py);
    spawnNextCheckpoint();
    setHudScore(0);
    setHudCheckpoints(0);
    setHudLevel(1);
    setHudTime(0);
    setMappingHud(MAPPINGS[0]);
  }, [buildHazardsForLevel, spawnNextCheckpoint]);

  const lifecycle = useGameLifecycle({
    game,
    useCountdown: true,
    isTimedEventSensitive: true,
    onStartPlay: () => {},
    onResetState: resetGame,
  });

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (lifecycle.phase === 'playing') keysRef.current.add(e.code);
    };
    const onUp = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    const onBlur = () => keysRef.current.clear();

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [lifecycle.phase]);

  // Simulation & Rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const st = stRef.current;
      const isChaos = lifecycle.selectedModeId === 'chaos';

      if (lifecycle.phase === 'playing' && !st.ended) {
        st.survival += dt;
        st.checkpoint.pulse += dt * 4;
        st.graceShieldTimer = Math.max(0, st.graceShieldTimer - dt);

        // Control Remap Cycle with 1.8s fair warning + 0.65s grace shield on swap
        if (st.warnTimer > 0) {
          st.warnTimer -= dt;
          if (st.warnTimer <= 0 && st.pendingMapping) {
            st.mapping = st.pendingMapping;
            st.pendingMapping = null;
            st.graceShieldTimer = 0.65;
            st.remapCooldown = isChaos ? 5.0 : 7.0;
            setMappingHud(st.mapping);
            sound.hit();
          }
        } else {
          st.remapCooldown -= dt;
          if (st.remapCooldown <= 0) {
            const choices = MAPPINGS.filter((m) => m.id !== st.mapping.id);
            st.pendingMapping = choices[Math.floor(st.rng() * choices.length)];
            st.warnTimer = 1.8;
            sound.warning();
          }
        }

        // Player Movement via Active Control Matrix
        let rx = 0;
        let ry = 0;
        const k = keysRef.current;
        if (k.has('KeyW') || k.has('ArrowUp')) ry -= 1;
        if (k.has('KeyS') || k.has('ArrowDown')) ry += 1;
        if (k.has('KeyA') || k.has('ArrowLeft')) rx -= 1;
        if (k.has('KeyD') || k.has('ArrowRight')) rx += 1;

        const [wx, wy] = st.mapping.transform(rx, ry);
        const speed = (245 + Math.min(130, (st.level - 1) * 18)) * (isChaos ? 1.12 : 1.0);
        if (wx !== 0 || wy !== 0) {
          const len = Math.hypot(wx, wy);
          const dx = (wx / len) * speed * dt;
          const dy = (wy / len) * speed * dt;
          st.px += dx;
          st.py += dy;
          st.distance += Math.hypot(dx, dy) * 0.05;
        }

        // Wall containment
        st.px = Math.max(BORDER + PLAYER_R, Math.min(ARENA_W - BORDER - PLAYER_R, st.px));
        st.py = Math.max(BORDER + PLAYER_R, Math.min(ARENA_H - BORDER - PLAYER_R, st.py));

        // Checkpoint collection
        if (Math.hypot(st.px - st.checkpoint.x, st.py - st.checkpoint.y) <= PLAYER_R + st.checkpoint.r) {
          st.checkpointsCollected += 1;
          sound.crit();
          for (let s = 0; s < 14; s++) {
            const ang = (Math.PI * 2 * s) / 14;
            st.sparks.push({ x: st.checkpoint.x, y: st.checkpoint.y, vx: Math.cos(ang) * 180, vy: Math.sin(ang) * 180, color: '#a3ff12', life: 0.38 });
          }

          const newLvl = Math.floor(st.checkpointsCollected / 3) + 1;
          if (newLvl > st.level) {
            st.level = newLvl;
            st.graceShieldTimer = 1.0;
            buildHazardsForLevel(newLvl, st.px, st.py);
            sound.powerup();
          }
          spawnNextCheckpoint();
        }

        // Move hazards & check collisions (slowed during grace shield so control change is always fair)
        const hazardTimeScale = st.graceShieldTimer > 0 ? 0.3 : 1.0;
        let hitHazard = false;

        for (const hz of st.hazards) {
          hz.x += hz.vx * dt * hazardTimeScale;
          hz.y += hz.vy * dt * hazardTimeScale;

          if (hz.x < BORDER + 10) {
            hz.x = BORDER + 10;
            hz.vx = Math.abs(hz.vx);
          } else if (hz.x + hz.w > ARENA_W - BORDER - 10) {
            hz.x = ARENA_W - BORDER - 10 - hz.w;
            hz.vx = -Math.abs(hz.vx);
          }
          if (hz.y < BORDER + 10) {
            hz.y = BORDER + 10;
            hz.vy = Math.abs(hz.vy);
          } else if (hz.y + hz.h > ARENA_H - BORDER - 10) {
            hz.y = ARENA_H - BORDER - 10 - hz.h;
            hz.vy = -Math.abs(hz.vy);
          }

          const laserCycle = ((st.survival + hz.phaseOffset) % hz.period) / hz.period;
          const laserActive = hz.kind === 'wall' || laserCycle < 0.62;

          if (laserActive && st.graceShieldTimer <= 0) {
            const cx = Math.max(hz.x, Math.min(st.px, hz.x + hz.w));
            const cy = Math.max(hz.y, Math.min(st.py, hz.y + hz.h));
            if (Math.hypot(st.px - cx, st.py - cy) < PLAYER_R - 1.5) {
              hitHazard = true;
            }
          }
        }

        // Sparks
        for (let i = st.sparks.length - 1; i >= 0; i--) {
          const sp = st.sparks[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.life -= dt;
          if (sp.life <= 0) st.sparks.splice(i, 1);
        }

        const totalScore = Math.round(st.checkpointsCollected * 150 + st.distance * 2 + st.survival * 10);
        setHudScore(totalScore);
        setHudCheckpoints(st.checkpointsCollected);
        setHudLevel(st.level);
        setHudTime(st.survival);

        if (hitHazard) {
          st.ended = true;
          sound.explosion();
          for (let s = 0; s < 22; s++) {
            const ang = (Math.PI * 2 * s) / 22;
            st.sparks.push({ x: st.px, y: st.py, vx: Math.cos(ang) * 240, vy: Math.sin(ang) * 240, color: '#ff3b4e', life: 0.55 });
          }
          lifecycle.recordMatchResult({
            scoreValue: totalScore,
            scoreDisplay: `${totalScore} pts`,
            meta: `${st.checkpointsCollected} checkpoints · Lv ${st.level} · ${st.survival.toFixed(1)}s`,
            headline: 'NEURAL OVERLOAD',
            subline: `Collected ${st.checkpointsCollected} checkpoints across Sector ${st.level}`,
            stats: [
              { label: 'Final Score', value: `${totalScore}`, highlight: true },
              { label: 'Checkpoints', value: `${st.checkpointsCollected}` },
              { label: 'Distance', value: `${Math.round(st.distance)} m` },
              { label: 'Survival', value: `${st.survival.toFixed(1)}s` },
              { label: 'Max Sector', value: `Level ${st.level}` },
            ],
          });
        }
      }

      // Render Industrial Distorted Maze
      ctx.fillStyle = '#090b0e';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // Floor industrial grid
      ctx.strokeStyle = 'rgba(163, 255, 18, 0.045)';
      ctx.lineWidth = 1;
      for (let gx = BORDER; gx < ARENA_W - BORDER; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, BORDER);
        ctx.lineTo(gx, ARENA_H - BORDER);
        ctx.stroke();
      }
      for (let gy = BORDER; gy < ARENA_H - BORDER; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(BORDER, gy);
        ctx.lineTo(ARENA_W - BORDER, gy);
        ctx.stroke();
      }

      // Arena Steel Border
      ctx.strokeStyle = st.warnTimer > 0 && !reducedMotion ? '#facc15' : '#2f3545';
      ctx.lineWidth = 4;
      ctx.strokeRect(BORDER, BORDER, ARENA_W - BORDER * 2, ARENA_H - BORDER * 2);

      // Hazards
      for (const hz of st.hazards) {
        if (hz.kind === 'wall') {
          ctx.fillStyle = '#1f2430';
          ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
          ctx.strokeStyle = '#ff3b4e';
          ctx.lineWidth = 2;
          ctx.strokeRect(hz.x, hz.y, hz.w, hz.h);
        } else {
          const laserCycle = ((st.survival + hz.phaseOffset) % hz.period) / hz.period;
          const active = laserCycle < 0.62;
          ctx.fillStyle = active ? '#ff3b4e' : 'rgba(255, 59, 78, 0.16)';
          ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
          if (!active) {
            ctx.strokeStyle = 'rgba(255, 59, 78, 0.45)';
            ctx.setLineDash([4, 4]);
            ctx.strokeRect(hz.x, hz.y, hz.w, hz.h);
            ctx.setLineDash([]);
          }
        }
      }

      // Checkpoint Energy Core
      const cp = st.checkpoint;
      const cpR = cp.r + Math.sin(cp.pulse) * 2.5;
      ctx.beginPath();
      ctx.arc(cp.x, cp.y, cpR + 6, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(163, 255, 18, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cp.x, cp.y, cpR, 0, Math.PI * 2);
      ctx.fillStyle = '#a3ff12';
      ctx.fill();

      // Player Node
      if (!st.ended) {
        ctx.save();
        ctx.translate(st.px, st.py);
        if (st.graceShieldTimer > 0) {
          ctx.beginPath();
          ctx.arc(0, 0, PLAYER_R + 7, 0, Math.PI * 2);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, PLAYER_R, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#a3ff12';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }

      // Sparks
      for (const sp of st.sparks) {
        ctx.globalAlpha = Math.max(0, sp.life / 0.5);
        ctx.fillStyle = sp.color;
        ctx.fillRect(sp.x - 2, sp.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;

      // Incoming Control Swap Pre-Warning Banner
      if (st.warnTimer > 0 && st.pendingMapping) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
        ctx.fillRect(ARENA_W / 2 - 220, BORDER + 12, 440, 42);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(ARENA_W / 2 - 220, BORDER + 12, 440, 42);
        ctx.font = '700 15px "JetBrains Mono", monospace';
        ctx.fillStyle = '#fef08a';
        ctx.textAlign = 'center';
        ctx.fillText(
          `REMAP IN ${st.warnTimer.toFixed(1)}s → ${st.pendingMapping.label}`,
          ARENA_W / 2,
          BORDER + 38,
        );
      }

      // Compact Active Mapping Widget inside Arena Top-Left
      ctx.fillStyle = 'rgba(13, 15, 20, 0.85)';
      ctx.fillRect(BORDER + 10, BORDER + 10, 175, 58);
      ctx.strokeStyle = st.mapping.id === 'normal' ? 'rgba(255,255,255,0.2)' : '#a3ff12';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(BORDER + 10, BORDER + 10, 175, 58);
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = st.mapping.id === 'normal' ? '#9ca3af' : '#a3ff12';
      ctx.textAlign = 'left';
      ctx.fillText(st.mapping.label, BORDER + 18, BORDER + 28);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(
        `W:${st.mapping.arrows.w} A:${st.mapping.arrows.a} S:${st.mapping.arrows.s} D:${st.mapping.arrows.d}`,
        BORDER + 18,
        BORDER + 52,
      );

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [buildHazardsForLevel, lifecycle, reducedMotion, spawnNextCheckpoint]);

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
            <span className="font-bold text-[#a3ff12]" data-testid="brainlag-score">{hudScore}</span>
          </div>
          <div>
            <span className="text-zinc-400">CORES </span>
            <span className="font-bold text-white">{hudCheckpoints}</span>
          </div>
          <div className="hidden sm:block">
            <span className="text-zinc-400">SECTOR </span>
            <span className="font-bold text-white">{hudLevel}</span>
          </div>
          <div className="hidden md:block rounded bg-white/5 px-2 py-0.5 text-xs text-zinc-200">
            {mappingHud.label}
          </div>
          <div>
            <span className="text-zinc-400">TIME </span>
            <span className="font-bold text-white">{hudTime.toFixed(1)}s</span>
          </div>
        </div>
      }
    >
      <div className="relative flex w-full max-w-[1040px] items-center justify-center">
        <canvas
          ref={canvasRef}
          width={ARENA_W}
          height={ARENA_H}
          data-testid="brainlag-canvas"
          className="aspect-[1040/600] w-full max-h-[calc(100vh-5.5rem)] rounded-lg border border-white/15 bg-[#090b0e] shadow-2xl"
        />
      </div>
    </GameShell>
  );
};

export default BrainlagGame;
