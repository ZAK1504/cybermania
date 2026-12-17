import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameDefinition } from '../../config/games';
import { GameShell } from '../../components/GameShell';
import { useGameLifecycle } from '../../hooks/useGameLifecycle';
import { usePlatform } from '../../context/platform-context';
import { createRng, randomSeed } from '../../lib/prng';
import { sound } from '../../lib/audio';

const ARENA_W = 1000;
const ARENA_H = 620;
const CORE_HIT_R = 4.5;
const GRAZE_R = 26;

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  grazed: boolean;
}

interface Laser {
  x: number;
  y: number;
  angle: number;
  rotSpeed: number;
  length: number;
  width: number;
  telegraph: number;
  active: number;
  color: string;
}

interface Drone {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fireCd: number;
  life: number;
  isBoss?: boolean;
  bossMaxLife?: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
}

function pointToSegmentDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export const LastAliveGame: React.FC<{ game: GameDefinition }> = ({ game }) => {
  const { reducedMotion } = usePlatform();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [hudTime, setHudTime] = useState(0);
  const [hudWave, setHudWave] = useState(1);
  const [hudGraze, setHudGraze] = useState(0);
  const [hudScore, setHudScore] = useState(0);

  const keysRef = useRef<Set<string>>(new Set());

  const stateRef = useRef({
    px: ARENA_W / 2,
    py: ARENA_H * 0.72,
    dashCd: 0,
    dashMaxCd: 2.2,
    dashTime: 0,
    dashVx: 0,
    dashVy: 0,
    trail: [] as { x: number; y: number; alpha: number }[],
    survival: 0,
    wave: 1,
    grazeCount: 0,
    bonusScore: 0,
    bullets: [] as Bullet[],
    lasers: [] as Laser[],
    drones: [] as Drone[],
    sparks: [] as Spark[],
    spiralAngle: 0,
    patternTimer: 0,
    ringTimer: 0,
    laserTimer: 3.5,
    droneTimer: 4.5,
    bossSpawnedAt: 0,
    bossWarning: 0,
    rng: (() => Math.random()) as () => number,
    ended: false,
  });

  const resetGame = useCallback(() => {
    const st = stateRef.current;
    st.px = ARENA_W / 2;
    st.py = ARENA_H * 0.72;
    st.dashCd = 0;
    st.dashTime = 0;
    st.trail = [];
    st.survival = 0;
    st.wave = 1;
    st.grazeCount = 0;
    st.bonusScore = 0;
    st.bullets = [];
    st.lasers = [];
    st.drones = [];
    st.sparks = [];
    st.spiralAngle = 0;
    st.patternTimer = 0.2;
    st.ringTimer = 1.6;
    st.laserTimer = 4.5;
    st.droneTimer = 5.0;
    st.bossSpawnedAt = 0;
    st.bossWarning = 0;
    st.rng = createRng(randomSeed());
    st.ended = false;
    keysRef.current.clear();
    setHudTime(0);
    setHudWave(1);
    setHudGraze(0);
    setHudScore(0);
  }, []);

  const lifecycle = useGameLifecycle({
    game,
    useCountdown: true,
    isTimedEventSensitive: true,
    onStartPlay: () => {},
    onResetState: resetGame,
  });

  // Track keyboard inputs cleanly & clear on blur
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (lifecycle.phase !== 'playing') return;
      const code = e.code;
      keysRef.current.add(code);

      if (code === 'Space') {
        const st = stateRef.current;
        if (st.dashCd <= 0 && st.dashTime <= 0) {
          let dx = 0;
          let dy = 0;
          if (keysRef.current.has('KeyW') || keysRef.current.has('ArrowUp')) dy -= 1;
          if (keysRef.current.has('KeyS') || keysRef.current.has('ArrowDown')) dy += 1;
          if (keysRef.current.has('KeyA') || keysRef.current.has('ArrowLeft')) dx -= 1;
          if (keysRef.current.has('KeyD') || keysRef.current.has('ArrowRight')) dx += 1;
          if (dx === 0 && dy === 0) dy = -1;
          const len = Math.hypot(dx, dy);
          st.dashVx = (dx / len) * 690;
          st.dashVy = (dy / len) * 690;
          st.dashTime = 0.16;
          st.dashCd = st.dashMaxCd;
          sound.dash();
        }
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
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

  // Main bullet hell engine loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();

    const spawnRing = (cx: number, cy: number, count: number, speed: number, color: string, offset = 0) => {
      const st = stateRef.current;
      // Leave an intentional slight arc gap in high-count rings on early waves for clean pathing
      for (let i = 0; i < count; i++) {
        const ang = offset + (Math.PI * 2 * i) / count;
        st.bullets.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          r: 5.5,
          color,
          grazed: false,
        });
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const st = stateRef.current;
      const overclock = lifecycle.selectedModeId === 'overclock' ? 1.28 : 1.0;

      if (lifecycle.phase === 'playing' && !st.ended) {
        st.survival += dt;
        st.wave = Math.floor(st.survival / 12) + 1;
        const intensity = Math.min(2.2, (1 + (st.wave - 1) * 0.16) * overclock);

        // Player Movement
        st.dashCd = Math.max(0, st.dashCd - dt);
        if (st.dashTime > 0) {
          st.dashTime = Math.max(0, st.dashTime - dt);
          st.px += st.dashVx * dt;
          st.py += st.dashVy * dt;
          st.trail.push({ x: st.px, y: st.py, alpha: 0.9 });
        } else {
          let mx = 0;
          let my = 0;
          const k = keysRef.current;
          if (k.has('KeyW') || k.has('ArrowUp')) my -= 1;
          if (k.has('KeyS') || k.has('ArrowDown')) my += 1;
          if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
          if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;

          const focus = k.has('ShiftLeft') || k.has('ShiftRight');
          const moveSpd = focus ? 165 : 300;
          if (mx !== 0 || my !== 0) {
            const len = Math.hypot(mx, my);
            st.px += (mx / len) * moveSpd * dt;
            st.py += (my / len) * moveSpd * dt;
          }
        }
        st.px = Math.max(18, Math.min(ARENA_W - 18, st.px));
        st.py = Math.max(18, Math.min(ARENA_H - 18, st.py));

        for (let i = st.trail.length - 1; i >= 0; i--) {
          st.trail[i].alpha -= dt * 4.5;
          if (st.trail[i].alpha <= 0) st.trail.splice(i, 1);
        }

        // Boss Phase trigger every 26s
        const hasBoss = st.drones.some((d) => d.isBoss);
        if (!hasBoss && st.survival - st.bossSpawnedAt >= 26) {
          st.bossSpawnedAt = st.survival;
          st.bossWarning = 2.0;
          sound.warning();
          st.drones.push({
            x: ARENA_W / 2,
            y: -40,
            vx: 110 * (st.rng() < 0.5 ? 1 : -1),
            vy: 0,
            fireCd: 1.5,
            life: 14,
            isBoss: true,
            bossMaxLife: 14,
          });
        }
        st.bossWarning = Math.max(0, st.bossWarning - dt);

        // Spiral emitter from arena edge or boss
        st.patternTimer -= dt;
        if (st.patternTimer <= 0) {
          st.patternTimer = Math.max(0.08, 0.19 / intensity);
          st.spiralAngle += 0.34;
          const cx = ARENA_W / 2;
          const cy = 90;
          const arms = st.wave >= 3 ? 3 : 2;
          for (let a = 0; a < arms; a++) {
            const ang = st.spiralAngle + (Math.PI * 2 * a) / arms;
            const spd = 165 + st.wave * 14;
            st.bullets.push({
              x: cx,
              y: cy,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              r: 5,
              color: a % 2 === 0 ? '#f43f5e' : '#f59e0b',
              grazed: false,
            });
          }
        }

        // Periodic geometric expanding rings
        st.ringTimer -= dt;
        if (st.ringTimer <= 0) {
          st.ringTimer = Math.max(1.5, 3.2 - st.wave * 0.2);
          const rx = 180 + st.rng() * (ARENA_W - 360);
          const ry = 90 + st.rng() * 140;
          const count = Math.min(24, 12 + st.wave * 2);
          spawnRing(rx, ry, count, 145 + st.wave * 12, '#e879f9', st.rng() * Math.PI);
        }

        // Rotating telegraphed lasers (Wave 2+)
        st.laserTimer -= dt;
        if (st.laserTimer <= 0 && st.wave >= 2) {
          st.laserTimer = Math.max(3.4, 6.2 - st.wave * 0.35);
          const lx = st.rng() < 0.5 ? ARENA_W * 0.25 : ARENA_W * 0.75;
          const ly = ARENA_H * 0.35;
          const ang = Math.atan2(st.py - ly, st.px - lx) - 0.35;
          st.lasers.push({
            x: lx,
            y: ly,
            angle: ang,
            rotSpeed: (st.rng() < 0.5 ? 1 : -1) * (0.45 + st.wave * 0.05),
            length: 1100,
            width: 14,
            telegraph: 1.4,
            active: 2.0,
            color: '#ff3b4e',
          });
          sound.warning();
        }

        // Enemy drone formations
        st.droneTimer -= dt;
        if (st.droneTimer <= 0) {
          st.droneTimer = Math.max(2.6, 5.2 - st.wave * 0.3);
          const fromLeft = st.rng() < 0.5;
          st.drones.push({
            x: fromLeft ? -20 : ARENA_W + 20,
            y: 70 + st.rng() * 160,
            vx: (fromLeft ? 1 : -1) * (120 + st.wave * 10),
            vy: 14,
            fireCd: 0.7,
            life: 8.5,
          });
        }

        // Update Drones & Boss
        for (let i = st.drones.length - 1; i >= 0; i--) {
          const d = st.drones[i];
          d.life -= dt;
          if (d.isBoss) {
            d.y = Math.min(115, d.y + 85 * dt);
            d.x += d.vx * dt;
            if (d.x < 160 || d.x > ARENA_W - 160) d.vx *= -1;
            d.fireCd -= dt;
            if (d.fireCd <= 0) {
              d.fireCd = 0.95;
              const aim = Math.atan2(st.py - d.y, st.px - d.x);
              for (let k = -2; k <= 2; k++) {
                const ang = aim + k * 0.22;
                st.bullets.push({
                  x: d.x,
                  y: d.y + 18,
                  vx: Math.cos(ang) * 235,
                  vy: Math.sin(ang) * 235,
                  r: 6,
                  color: '#38bdf8',
                  grazed: false,
                });
              }
            }
            if (d.life <= 0) {
              st.bonusScore += 500;
              sound.powerup();
              for (let s = 0; s < 20; s++) {
                const ang = (Math.PI * 2 * s) / 20;
                st.sparks.push({ x: d.x, y: d.y, vx: Math.cos(ang) * 240, vy: Math.sin(ang) * 240, color: '#a3ff12', life: 0.5 });
              }
              st.drones.splice(i, 1);
            }
          } else {
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            d.fireCd -= dt;
            if (d.fireCd <= 0) {
              d.fireCd = 1.25;
              const aim = Math.atan2(st.py - d.y, st.px - d.x);
              for (let k = -1; k <= 1; k++) {
                const ang = aim + k * 0.25;
                st.bullets.push({
                  x: d.x,
                  y: d.y,
                  vx: Math.cos(ang) * 195,
                  vy: Math.sin(ang) * 195,
                  r: 5,
                  color: '#fb923c',
                  grazed: false,
                });
              }
            }
            if (d.life <= 0 || d.x < -60 || d.x > ARENA_W + 60) {
              st.drones.splice(i, 1);
            }
          }
        }

        // Update Bullets & Hit/Graze Collision
        let directHit = false;
        const invuln = st.dashTime > 0;
        for (let i = st.bullets.length - 1; i >= 0; i--) {
          const b = st.bullets[i];
          b.x += b.vx * dt;
          b.y += b.vy * dt;

          if (b.x < -30 || b.x > ARENA_W + 30 || b.y < -30 || b.y > ARENA_H + 30) {
            st.bullets.splice(i, 1);
            continue;
          }

          const dist = Math.hypot(b.x - st.px, b.y - st.py);
          if (!invuln && dist < CORE_HIT_R + b.r * 0.65) {
            directHit = true;
            break;
          }
          if (!b.grazed && dist < GRAZE_R + b.r) {
            b.grazed = true;
            st.grazeCount += 1;
            st.bonusScore += 25;
            st.dashCd = Math.max(0, st.dashCd - 0.16);
            sound.crit();
            st.sparks.push({
              x: (st.px + b.x) / 2,
              y: (st.py + b.y) / 2,
              vx: (Math.random() - 0.5) * 140,
              vy: (Math.random() - 0.5) * 140,
              color: '#a3ff12',
              life: 0.25,
            });
          }
        }

        // Update Lasers & Beam Collision
        for (let i = st.lasers.length - 1; i >= 0; i--) {
          const lz = st.lasers[i];
          if (lz.telegraph > 0) {
            lz.telegraph -= dt;
          } else {
            lz.active -= dt;
            lz.angle += lz.rotSpeed * dt;
            const ex = lz.x + Math.cos(lz.angle) * lz.length;
            const ey = lz.y + Math.sin(lz.angle) * lz.length;
            const d = pointToSegmentDist(st.px, st.py, lz.x, lz.y, ex, ey);
            if (!invuln && d < CORE_HIT_R + lz.width * 0.45) {
              directHit = true;
            }
          }
          if (lz.active <= 0) {
            st.lasers.splice(i, 1);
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

        const totalScore = Math.round(st.survival * 100 + st.bonusScore);
        setHudTime(st.survival);
        setHudWave(st.wave);
        setHudGraze(st.grazeCount);
        setHudScore(totalScore);

        if (directHit) {
          st.ended = true;
          sound.explosion();
          for (let s = 0; s < 26; s++) {
            const ang = (Math.PI * 2 * s) / 26;
            st.sparks.push({ x: st.px, y: st.py, vx: Math.cos(ang) * 280, vy: Math.sin(ang) * 280, color: '#ff3b4e', life: 0.65 });
          }
          const survStr = `${st.survival.toFixed(2)}s`;
          lifecycle.recordMatchResult({
            scoreValue: Number(st.survival.toFixed(2)),
            scoreDisplay: survStr,
            meta: `Wave ${st.wave} · ${st.grazeCount} grazes · ${totalScore} pts`,
            headline: 'HULL BREACHED',
            subline: `Survived ${survStr} through Wave ${st.wave}`,
            stats: [
              { label: 'Survival Time', value: survStr, highlight: true },
              { label: 'Wave Reached', value: `Wave ${st.wave}` },
              { label: 'Near Misses', value: `${st.grazeCount}` },
              { label: 'Total Score', value: `${totalScore}` },
              { label: 'Mode', value: lifecycle.selectedModeId.toUpperCase() },
            ],
          });
        }
      }

      // Render Cosmic Arena
      ctx.fillStyle = '#07090e';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // Subtle radial cosmic floor grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
      ctx.lineWidth = 1;
      for (const rad of [110, 220, 330, 440]) {
        ctx.beginPath();
        ctx.arc(ARENA_W / 2, ARENA_H / 2, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Boss Alert
      if (st.bossWarning > 0 && !reducedMotion) {
        ctx.fillStyle = 'rgba(255, 59, 78, 0.14)';
        ctx.fillRect(0, 0, ARENA_W, 44);
        ctx.font = '700 14px "JetBrains Mono", monospace';
        ctx.fillStyle = '#ff3b4e';
        ctx.textAlign = 'center';
        ctx.fillText('WARNING: PRISM WARDEN BOSS APPROACHING', ARENA_W / 2, 27);
      }

      // Lasers (Telegraph & Active)
      for (const lz of st.lasers) {
        const ex = lz.x + Math.cos(lz.angle) * lz.length;
        const ey = lz.y + Math.sin(lz.angle) * lz.length;
        ctx.save();
        if (lz.telegraph > 0) {
          ctx.setLineDash([10, 8]);
          ctx.strokeStyle = 'rgba(255, 59, 78, 0.7)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(lz.x, lz.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(lz.x, lz.y, 12, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(255, 59, 78, 0.35)';
          ctx.lineWidth = lz.width + 8;
          ctx.beginPath();
          ctx.moveTo(lz.x, lz.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = lz.width * 0.45;
          ctx.beginPath();
          ctx.moveTo(lz.x, lz.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Drones & Boss
      for (const d of st.drones) {
        ctx.save();
        ctx.translate(d.x, d.y);
        if (d.isBoss) {
          ctx.fillStyle = '#181c28';
          ctx.strokeStyle = '#ff3b4e';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(0, -24);
          ctx.lineTo(42, 0);
          ctx.lineTo(0, 24);
          ctx.lineTo(-42, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Boss HP/Timer bar
          const pct = Math.max(0, d.life / (d.bossMaxLife ?? 14));
          ctx.fillStyle = 'rgba(255,255,255,0.15)';
          ctx.fillRect(-44, -36, 88, 5);
          ctx.fillStyle = '#ff3b4e';
          ctx.fillRect(-44, -36, 88 * pct, 5);
        } else {
          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.moveTo(0, 12);
          ctx.lineTo(13, -10);
          ctx.lineTo(-13, -10);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Bullets
      for (const b of st.bullets) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = b.color;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }

      // Dash Trail
      for (const tr of st.trail) {
        ctx.globalAlpha = tr.alpha * 0.5;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Player Spacecraft + Visible Core Hitbox
      if (!st.ended) {
        ctx.save();
        ctx.translate(st.px, st.py);

        // Dash cooldown ring around fighter
        const dashReady = st.dashCd <= 0;
        const dashPct = 1 - st.dashCd / st.dashMaxCd;
        ctx.beginPath();
        ctx.arc(0, 0, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * dashPct);
        ctx.strokeStyle = dashReady ? '#a3ff12' : 'rgba(56, 189, 248, 0.4)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Ship hull
        ctx.fillStyle = st.dashTime > 0 ? '#a3ff12' : '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.lineTo(13, 12);
        ctx.lineTo(0, 6);
        ctx.lineTo(-13, 12);
        ctx.closePath();
        ctx.fill();

        // True precision core hitbox indicator
        ctx.beginPath();
        ctx.arc(0, 0, CORE_HIT_R, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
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

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [lifecycle, reducedMotion]);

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
            <span className="text-zinc-400">TIME </span>
            <span className="font-bold text-[#a3ff12]" data-testid="last-alive-time">{hudTime.toFixed(1)}s</span>
          </div>
          <div>
            <span className="text-zinc-400">WAVE </span>
            <span className="font-bold text-white">{hudWave}</span>
          </div>
          <div>
            <span className="text-zinc-400">GRAZE </span>
            <span className="font-bold text-cyan-300">{hudGraze}</span>
          </div>
          <div className="hidden sm:block">
            <span className="text-zinc-400">PTS </span>
            <span className="font-bold text-white">{hudScore}</span>
          </div>
        </div>
      }
    >
      <div className="relative flex w-full max-w-[1000px] items-center justify-center">
        <canvas
          ref={canvasRef}
          width={ARENA_W}
          height={ARENA_H}
          data-testid="last-alive-canvas"
          className="aspect-[1000/620] w-full max-h-[calc(100vh-5.5rem)] rounded-lg border border-white/15 bg-[#07090e] shadow-2xl"
        />
      </div>
    </GameShell>
  );
};

export default LastAliveGame;
