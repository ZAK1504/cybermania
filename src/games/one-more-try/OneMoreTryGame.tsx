import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameDefinition } from '../../config/games';
import { GameShell } from '../../components/GameShell';
import { useGameLifecycle } from '../../hooks/useGameLifecycle';
import { usePlatform } from '../../context/platform-context';
import { sound } from '../../lib/audio';
import { PLATFORMER_LEVELS, STAGE_H, STAGE_W, type LevelDef } from './levels';

const PW = 20;
const PH = 28;
const GRAVITY = 1650;
const MOVE_ACCEL = 2300;
const MAX_RUN_SPD = 285;
const JUMP_VY = -560;
const WALL_JUMP_VX = 300;
const WALL_JUMP_VY = -530;
const COYOTE_TIME = 0.115;
const JUMP_BUFFER = 0.125;

interface PlatformRuntime {
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  w: number;
  h: number;
  kind: 'solid' | 'moving' | 'crumble';
  moveDx: number;
  moveDy: number;
  speed: number;
  crumbleState: 'idle' | 'shaking' | 'fallen';
  crumbleTimer: number;
}

interface SpikeRuntime {
  x: number;
  y: number;
  w: number;
  h: number;
  dir: 'up' | 'down' | 'left' | 'right';
  ambush: boolean;
  ambushTimer: number; // < 0 unprimed, > 0 warning, >= 0.32 popped!
  period: number;
  activeRatio: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
}

export const OneMoreTryGame: React.FC<{ game: GameDefinition }> = ({ game }) => {
  const { reducedMotion } = usePlatform();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());

  const [hudStage, setHudStage] = useState(1);
  const [hudDeaths, setHudDeaths] = useState(0);
  const [hudTime, setHudTime] = useState(0);
  const [deathlessBest, setDeathlessBest] = useState<string | null>(() => {
    try {
      return localStorage.getItem('cybermania_v1_omt_deathless');
    } catch {
      return null;
    }
  });

  const stRef = useRef({
    levelIdx: 0,
    level: PLATFORMER_LEVELS[0] as LevelDef,
    px: 64,
    py: 420,
    vx: 0,
    vy: 0,
    onGround: false,
    onWall: 0 as -1 | 0 | 1,
    coyote: 0,
    jumpBuffer: 0,
    checkpointReached: false,
    platforms: [] as PlatformRuntime[],
    spikes: [] as SpikeRuntime[],
    sparks: [] as Spark[],
    totalTime: 0,
    levelClock: 0,
    deaths: 0,
    respawnFreeze: 0,
    shake: 0,
    ended: false,
  });

  const loadLevel = useCallback((idx: number, resetCheckpoint = true) => {
    const st = stRef.current;
    const def = PLATFORMER_LEVELS[idx];
    st.levelIdx = idx;
    st.level = def;
    if (resetCheckpoint) st.checkpointReached = false;

    const spawnPt = st.checkpointReached && def.checkpoint ? def.checkpoint : def.spawn;
    st.px = spawnPt.x;
    st.py = spawnPt.y;
    st.vx = 0;
    st.vy = 0;
    st.onGround = false;
    st.onWall = 0;
    st.coyote = 0;
    st.jumpBuffer = 0;
    st.levelClock = 0;

    st.platforms = def.platforms.map((p) => ({
      baseX: p.x,
      baseY: p.y,
      x: p.x,
      y: p.y,
      prevX: p.x,
      prevY: p.y,
      w: p.w,
      h: p.h,
      kind: p.kind ?? 'solid',
      moveDx: p.moveDx ?? 0,
      moveDy: p.moveDy ?? 0,
      speed: p.speed ?? 1.5,
      crumbleState: 'idle',
      crumbleTimer: 0,
    }));

    st.spikes = def.spikes.map((s) => ({
      x: s.x,
      y: s.y,
      w: s.w,
      h: s.h,
      dir: s.dir,
      ambush: Boolean(s.ambush),
      ambushTimer: s.ambush ? -1 : 1,
      period: s.period ?? 0,
      activeRatio: s.activeRatio ?? 0.5,
    }));

    setHudStage(idx + 1);
  }, []);

  const resetRun = useCallback(() => {
    const st = stRef.current;
    st.totalTime = 0;
    st.deaths = 0;
    st.respawnFreeze = 0;
    st.sparks = [];
    st.ended = false;
    keysRef.current.clear();
    loadLevel(0, true);
    setHudStage(1);
    setHudDeaths(0);
    setHudTime(0);
  }, [loadLevel]);

  const lifecycle = useGameLifecycle({
    game,
    useCountdown: false, // Instant rage-platformer launch!
    isTimedEventSensitive: true,
    onStartPlay: () => {},
    onResetState: resetRun,
  });

  useEffect(() => {
    const isJumpKey = (code: string) => code === 'Space' || code === 'KeyW' || code === 'ArrowUp';

    const onDown = (e: KeyboardEvent) => {
      if (lifecycle.phase !== 'playing') return;
      if (!keysRef.current.has(e.code) && isJumpKey(e.code)) {
        stRef.current.jumpBuffer = JUMP_BUFFER;
      }
      keysRef.current.add(e.code);
    };

    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      if (lifecycle.phase !== 'playing') return;
      // Variable-height jump: releasing jump early trims upward velocity cleanly
      if (isJumpKey(e.code) && stRef.current.vy < -180) {
        stRef.current.vy *= 0.48;
      }
    };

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

  // Physics & Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();

    const triggerDeath = () => {
      const st = stRef.current;
      st.deaths += 1;
      setHudDeaths(st.deaths);
      sound.miss();
      if (!reducedMotion) st.shake = 7;

      for (let i = 0; i < 16; i++) {
        const ang = (Math.PI * 2 * i) / 16;
        st.sparks.push({
          x: st.px + PW / 2,
          y: st.py + PH / 2,
          vx: Math.cos(ang) * 220,
          vy: Math.sin(ang) * 220,
          color: '#ff3b4e',
          life: 0.28,
        });
      }
      st.respawnFreeze = 0.14; // < 150ms instant reset!
    };

    const frame = (now: number) => {
      const dt = Math.min(0.035, (now - last) / 1000);
      last = now;
      const st = stRef.current;

      if (lifecycle.phase === 'playing' && !st.ended) {
        st.totalTime += dt;
        st.levelClock += dt;
        st.shake = Math.max(0, st.shake - dt * 35);
        setHudTime(st.totalTime);

        if (st.respawnFreeze > 0) {
          st.respawnFreeze -= dt;
          if (st.respawnFreeze <= 0) {
            loadLevel(st.levelIdx, false);
          }
        } else {
          // Update moving & crumbling platforms
          for (const p of st.platforms) {
            p.prevX = p.x;
            p.prevY = p.y;
            if (p.kind === 'moving') {
              const s = (Math.sin(st.levelClock * p.speed) + 1) * 0.5;
              p.x = p.baseX + p.moveDx * s;
              p.y = p.baseY + p.moveDy * s;
            } else if (p.kind === 'crumble') {
              if (p.crumbleState === 'shaking') {
                p.crumbleTimer -= dt;
                if (p.crumbleTimer <= 0) {
                  p.crumbleState = 'fallen';
                  p.crumbleTimer = 2.0;
                }
              } else if (p.crumbleState === 'fallen') {
                p.crumbleTimer -= dt;
                if (p.crumbleTimer <= 0) {
                  p.crumbleState = 'idle';
                }
              }
            }
          }

          // Horizontal Control
          let moveInput = 0;
          if (keysRef.current.has('KeyA') || keysRef.current.has('ArrowLeft')) moveInput -= 1;
          if (keysRef.current.has('KeyD') || keysRef.current.has('ArrowRight')) moveInput += 1;

          const accel = st.onGround ? MOVE_ACCEL : MOVE_ACCEL * 0.72;
          if (moveInput !== 0) {
            st.vx += moveInput * accel * dt;
            st.vx = Math.max(-MAX_RUN_SPD, Math.min(MAX_RUN_SPD, st.vx));
          } else {
            const decel = st.onGround ? 2400 : 1200;
            if (Math.abs(st.vx) <= decel * dt) st.vx = 0;
            else st.vx -= Math.sign(st.vx) * decel * dt;
          }

          // Timers for Coyote Time & Jump Buffering
          st.coyote = st.onGround ? COYOTE_TIME : Math.max(0, st.coyote - dt);
          st.jumpBuffer = Math.max(0, st.jumpBuffer - dt);

          // Execute Jump (ground/coyote OR wall kick)
          if (st.jumpBuffer > 0) {
            if (st.coyote > 0) {
              st.vy = JUMP_VY;
              st.onGround = false;
              st.coyote = 0;
              st.jumpBuffer = 0;
              sound.jump();
            } else if (st.onWall !== 0) {
              st.vx = -st.onWall * WALL_JUMP_VX;
              st.vy = WALL_JUMP_VY;
              st.onWall = 0;
              st.jumpBuffer = 0;
              sound.jump();
            }
          }

          // Gravity & Wall Slide Cap
          st.vy += GRAVITY * dt;
          if (st.onWall !== 0 && st.vy > 115) {
            st.vy = 115;
          }

          // Horizontal Move & Resolve
          st.px += st.vx * dt;
          st.onWall = 0;
          if (st.px < 0) st.px = 0;
          if (st.px + PW > STAGE_W) st.px = STAGE_W - PW;

          for (const p of st.platforms) {
            if (p.kind === 'crumble' && p.crumbleState === 'fallen') continue;
            if (st.px < p.x + p.w && st.px + PW > p.x && st.py < p.y + p.h && st.py + PH > p.y) {
              if (st.vx > 0) {
                st.px = p.x - PW;
                st.vx = 0;
                st.onWall = 1;
              } else if (st.vx < 0) {
                st.px = p.x + p.w;
                st.vx = 0;
                st.onWall = -1;
              }
            }
          }

          // Also detect wall touch when pressing into wall mid-air
          if (!st.onGround && st.onWall === 0) {
            for (const p of st.platforms) {
              if (p.kind === 'crumble' && p.crumbleState === 'fallen') continue;
              const overlapY = st.py + 2 < p.y + p.h && st.py + PH - 2 > p.y;
              if (overlapY) {
                if (Math.abs(st.px + PW - p.x) <= 2.5) st.onWall = 1;
                else if (Math.abs(st.px - (p.x + p.w)) <= 2.5) st.onWall = -1;
              }
            }
          }

          // Vertical Move & Resolve
          st.py += st.vy * dt;
          st.onGround = false;

          for (const p of st.platforms) {
            if (p.kind === 'crumble' && p.crumbleState === 'fallen') continue;
            if (st.px < p.x + p.w && st.px + PW > p.x && st.py < p.y + p.h && st.py + PH > p.y) {
              if (st.vy >= 0) {
                st.py = p.y - PH;
                st.vy = 0;
                st.onGround = true;

                // Moving platform carry
                if (p.kind === 'moving') {
                  st.px += p.x - p.prevX;
                  st.py += p.y - p.prevY;
                }
                // Crumble trigger
                if (p.kind === 'crumble' && p.crumbleState === 'idle') {
                  p.crumbleState = 'shaking';
                  p.crumbleTimer = 0.36;
                }
              } else if (st.vy < 0) {
                st.py = p.y + p.h;
                st.vy = 0;
              }
            }
          }

          // Pit Fall
          if (st.py > STAGE_H + 20) {
            triggerDeath();
          }

          // Checkpoint Flag
          const cp = st.level.checkpoint;
          if (cp && !st.checkpointReached) {
            if (Math.hypot(st.px + PW / 2 - cp.x, st.py + PH / 2 - cp.y) < 32) {
              st.checkpointReached = true;
              sound.powerup();
            }
          }

          // Spikes & Traps
          for (const sp of st.spikes) {
            if (sp.ambush) {
              const dist = Math.hypot(st.px + PW / 2 - (sp.x + sp.w / 2), st.py + PH / 2 - (sp.y + sp.h / 2));
              if (sp.ambushTimer < 0 && dist < 85) {
                sp.ambushTimer = 0.001;
                sound.warning();
              } else if (sp.ambushTimer > 0 && sp.ambushTimer < 0.32) {
                sp.ambushTimer += dt;
              }
              if (sp.ambushTimer < 0.32) continue;
            }

            if (sp.period > 0) {
              const cyc = (st.levelClock % sp.period) / sp.period;
              if (cyc > sp.activeRatio) continue;
            }

            // Forgiving hitbox inset by 3px so edge grazes feel fair
            if (
              st.px + 3 < sp.x + sp.w &&
              st.px + PW - 3 > sp.x &&
              st.py + 3 < sp.y + sp.h &&
              st.py + PH - 2 > sp.y
            ) {
              triggerDeath();
              break;
            }
          }

          // Goal Portal
          const g = st.level.goal;
          if (st.px < g.x + g.w && st.px + PW > g.x && st.py < g.y + g.h && st.py + PH > g.y) {
            if (st.levelIdx + 1 < PLATFORMER_LEVELS.length) {
              sound.crit();
              loadLevel(st.levelIdx + 1, true);
            } else {
              st.ended = true;
              sound.victory();
              const finalSec = Number(st.totalTime.toFixed(2));
              const timeStr = `${finalSec.toFixed(2)}s`;
              let updatedDeathless = deathlessBest;

              if (st.deaths === 0) {
                const prev = deathlessBest ? parseFloat(deathlessBest) : Infinity;
                if (finalSec < prev) {
                  updatedDeathless = timeStr;
                  setDeathlessBest(timeStr);
                  try {
                    localStorage.setItem('cybermania_v1_omt_deathless', timeStr);
                  } catch {
                    // Ignore
                  }
                }
              }

              lifecycle.recordMatchResult({
                scoreValue: finalSec,
                scoreDisplay: timeStr,
                meta: `${st.deaths} deaths · 8/8 stages`,
                headline: st.deaths === 0 ? 'DEATHLESS CLEAR!' : 'GAUNTLET CLEARED',
                subline: `All 8 stages completed in ${timeStr}`,
                stats: [
                  { label: 'Run Time', value: timeStr, highlight: true },
                  { label: 'Total Deaths', value: `${st.deaths}` },
                  { label: 'Stages', value: '8 / 8' },
                  { label: 'Deathless Best', value: updatedDeathless ?? 'None Yet' },
                ],
              });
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
      }

      // Render Minimalist Brutalist Platformer
      ctx.save();
      if (st.shake > 0.2 && !reducedMotion) {
        ctx.translate((Math.random() - 0.5) * st.shake * 2, (Math.random() - 0.5) * st.shake * 2);
      }

      ctx.fillStyle = '#0d0f13';
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);

      // Subtle architectural vertical beams
      ctx.fillStyle = 'rgba(255,255,255,0.02)';
      for (let bx = 80; bx < STAGE_W; bx += 160) {
        ctx.fillRect(bx, 0, 44, STAGE_H);
      }

      // Stage Title Watermark
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.textAlign = 'left';
      ctx.fillText(st.level.name, 22, 28);

      // Platforms
      for (const p of st.platforms) {
        if (p.kind === 'crumble' && p.crumbleState === 'fallen') {
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.setLineDash([4, 4]);
          ctx.strokeRect(p.x, p.y, p.w, p.h);
          ctx.setLineDash([]);
          continue;
        }
        const ox = p.kind === 'crumble' && p.crumbleState === 'shaking' ? (Math.random() - 0.5) * 4 : 0;
        ctx.fillStyle =
          p.kind === 'crumble' ? '#3b322c' : p.kind === 'moving' ? '#25313d' : '#1f242e';
        ctx.fillRect(p.x + ox, p.y, p.w, p.h);
        ctx.strokeStyle =
          p.kind === 'crumble' ? '#f59e0b' : p.kind === 'moving' ? '#38bdf8' : '#64748b';
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x + ox, p.y, p.w, p.h);
      }

      // Checkpoint Flag
      if (st.level.checkpoint) {
        const cp = st.level.checkpoint;
        ctx.fillStyle = '#64748b';
        ctx.fillRect(cp.x - 2, cp.y - 26, 3, 28);
        ctx.fillStyle = st.checkpointReached ? '#a3ff12' : '#475569';
        ctx.beginPath();
        ctx.moveTo(cp.x + 1, cp.y - 26);
        ctx.lineTo(cp.x + 19, cp.y - 19);
        ctx.lineTo(cp.x + 1, cp.y - 12);
        ctx.closePath();
        ctx.fill();
      }

      // Goal Portal
      const g = st.level.goal;
      ctx.fillStyle = 'rgba(163, 255, 18, 0.16)';
      ctx.fillRect(g.x, g.y, g.w, g.h);
      ctx.strokeStyle = '#a3ff12';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(g.x, g.y, g.w, g.h);
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#a3ff12';
      ctx.textAlign = 'center';
      ctx.fillText('EXIT', g.x + g.w / 2, g.y - 6);

      // Spikes / Timed Laser Gates
      for (const sp of st.spikes) {
        if (sp.ambush) {
          if (sp.ambushTimer < 0) {
            // Subtle floor seam hint so traps are learnable
            ctx.fillStyle = 'rgba(255, 59, 78, 0.25)';
            ctx.fillRect(sp.x, sp.y + sp.h - 2, sp.w, 2);
            continue;
          }
          if (sp.ambushTimer < 0.32) {
            ctx.fillStyle = '#facc15';
            ctx.fillRect(sp.x, sp.y + sp.h - 4, sp.w, 4);
            continue;
          }
        }
        if (sp.period > 0) {
          const cyc = (st.levelClock % sp.period) / sp.period;
          const active = cyc <= sp.activeRatio;
          ctx.fillStyle = active ? '#ff3b4e' : 'rgba(255, 59, 78, 0.15)';
          ctx.fillRect(sp.x, sp.y, sp.w, sp.h);
          continue;
        }
        ctx.fillStyle = '#ff3b4e';
        ctx.fillRect(sp.x, sp.y, sp.w, sp.h);
      }

      // Player Character (Distinctive stark white + lime scarf/visor silhouette)
      if (st.respawnFreeze <= 0 && !st.ended) {
        ctx.fillStyle = '#f5f7fa';
        ctx.fillRect(st.px, st.py, PW, PH);
        ctx.fillStyle = '#a3ff12';
        ctx.fillRect(st.px + 3, st.py + 5, PW - 6, 6);
        ctx.strokeStyle = '#0b0c0f';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(st.px, st.py, PW, PH);
      }

      // Sparks
      for (const sp of st.sparks) {
        ctx.globalAlpha = Math.max(0, sp.life / 0.28);
        ctx.fillStyle = sp.color;
        ctx.fillRect(sp.x - 2, sp.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;

      ctx.restore();
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [deathlessBest, lifecycle, loadLevel, reducedMotion]);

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
            <span className="text-zinc-400">STAGE </span>
            <span className="font-bold text-[#a3ff12]" data-testid="omt-stage">{hudStage}/8</span>
          </div>
          <div>
            <span className="text-zinc-400">DEATHS </span>
            <span className="font-bold text-rose-400">{hudDeaths}</span>
          </div>
          <div>
            <span className="text-zinc-400">TIME </span>
            <span className="font-bold text-white">{hudTime.toFixed(2)}s</span>
          </div>
        </div>
      }
    >
      <div className="relative flex w-full max-w-[960px] items-center justify-center">
        <canvas
          ref={canvasRef}
          width={STAGE_W}
          height={STAGE_H}
          data-testid="omt-canvas"
          className="aspect-[960/540] w-full max-h-[calc(100vh-5.5rem)] rounded-lg border border-white/15 bg-[#0d0f13] shadow-2xl"
        />
      </div>
    </GameShell>
  );
};

export default OneMoreTryGame;
