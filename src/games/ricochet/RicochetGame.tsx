import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameDefinition } from '../../config/games';
import { GameShell } from '../../components/GameShell';
import { useGameLifecycle } from '../../hooks/useGameLifecycle';
import { usePlatform } from '../../context/platform-context';
import { createRng, randomSeed } from '../../lib/prng';
import { sound } from '../../lib/audio';
import { ARENA_H, ARENA_W, TANK_MAPS, type TankMap, type WallRect } from './maps';

const TARGET_ROUNDS = 5;
const TANK_R = 17;
const TANK_SPEED = 175;
const TANK_ROT_SPEED = 3.2;
const MAX_ACTIVE_SHELLS = 4;
const SHELL_SPEED = 365;
const SHELL_R = 4.5;
const SHELL_MAX_BOUNCES = 5;
const SHELL_TTL = 7.5;

type TankPowerupType = 'triple' | 'laser' | 'hyper' | 'armor';

interface Tank {
  id: 1 | 2;
  x: number;
  y: number;
  angle: number;
  color: string;
  fireCd: number;
  powerup: TankPowerupType | null;
  powerupTimer: number;
  hasArmor: boolean;
  alive: boolean;
}

interface Shell {
  ownerId: 1 | 2;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bounces: number;
  age: number;
  color: string;
  trail: { x: number; y: number }[];
}

interface TankPowerupOrb {
  x: number;
  y: number;
  type: TankPowerupType;
  r: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
}

const POWERUP_LABELS: Record<TankPowerupType, { short: string; color: string }> = {
  triple: { short: '3X', color: '#facc15' },
  laser: { short: 'AIM', color: '#a3ff12' },
  hyper: { short: 'FAST', color: '#f97316' },
  armor: { short: 'ARM', color: '#38bdf8' },
};

function resolveCircleRect(cx: number, cy: number, r: number, rect: WallRect): { x: number; y: number; hitAxis: 'x' | 'y' | null } {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= r * r) return { x: cx, y: cy, hitAxis: null };

  if (distSq === 0) {
    // Center inside wall; push out nearest edge
    const left = cx - rect.x;
    const right = rect.x + rect.w - cx;
    const top = cy - rect.y;
    const bottom = rect.y + rect.h - cy;
    const m = Math.min(left, right, top, bottom);
    if (m === left) return { x: rect.x - r, y: cy, hitAxis: 'x' };
    if (m === right) return { x: rect.x + rect.w + r, y: cy, hitAxis: 'x' };
    if (m === top) return { x: cx, y: rect.y - r, hitAxis: 'y' };
    return { x: cx, y: rect.y + rect.h + r, hitAxis: 'y' };
  }

  const dist = Math.sqrt(distSq);
  const overlap = r - dist;
  const nx = dx / dist;
  const ny = dy / dist;
  return {
    x: cx + nx * overlap,
    y: cy + ny * overlap,
    hitAxis: Math.abs(nx) >= Math.abs(ny) ? 'x' : 'y',
  };
}

function pointInWalls(x: number, y: number, r: number, walls: WallRect[]): boolean {
  return walls.some((w) => {
    const cx = Math.max(w.x, Math.min(x, w.x + w.w));
    const cy = Math.max(w.y, Math.min(y, w.y + w.h));
    const dx = x - cx;
    const dy = y - cy;
    return dx * dx + dy * dy < r * r;
  });
}

export const RicochetGame: React.FC<{ game: GameDefinition }> = ({ game }) => {
  const { altP2Controls, reducedMotion } = usePlatform();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());

  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [roundNum, setRoundNum] = useState(1);
  const [mapName, setMapName] = useState(TANK_MAPS[0].name);

  const stRef = useRef({
    map: TANK_MAPS[0] as TankMap,
    p1: { id: 1, x: 110, y: 300, angle: 0, color: '#2b8cff', fireCd: 0, powerup: null, powerupTimer: 0, hasArmor: false, alive: true } as Tank,
    p2: { id: 2, x: 930, y: 300, angle: Math.PI, color: '#ff3b4e', fireCd: 0, powerup: null, powerupTimer: 0, hasArmor: false, alive: true } as Tank,
    p1Wins: 0,
    p2Wins: 0,
    round: 1,
    shells: [] as Shell[],
    powerups: [] as TankPowerupOrb[],
    powerupTimer: 4.0,
    sparks: [] as Spark[],
    shake: 0,
    betweenRoundTimer: 0,
    bannerText: '',
    bannerSub: '',
    rng: (() => Math.random()) as () => number,
    ended: false,
  });

  const setupRound = useCallback((roundNumber: number) => {
    const st = stRef.current;
    const map = TANK_MAPS[(roundNumber - 1) % TANK_MAPS.length];
    st.map = map;
    st.round = roundNumber;
    st.p1 = {
      id: 1,
      x: map.p1Spawn.x,
      y: map.p1Spawn.y,
      angle: map.p1Spawn.angle,
      color: '#2b8cff',
      fireCd: 0.25,
      powerup: null,
      powerupTimer: 0,
      hasArmor: false,
      alive: true,
    };
    st.p2 = {
      id: 2,
      x: map.p2Spawn.x,
      y: map.p2Spawn.y,
      angle: map.p2Spawn.angle,
      color: '#ff3b4e',
      fireCd: 0.25,
      powerup: null,
      powerupTimer: 0,
      hasArmor: false,
      alive: true,
    };
    st.shells = [];
    st.powerups = [];
    st.powerupTimer = 4.0;
    st.sparks = [];
    st.betweenRoundTimer = 1.2;
    st.bannerText = `ROUND ${roundNumber}`;
    st.bannerSub = map.name;
    setRoundNum(roundNumber);
    setMapName(map.name);
  }, []);

  const resetMatch = useCallback(() => {
    const st = stRef.current;
    st.rng = createRng(randomSeed());
    st.p1Wins = 0;
    st.p2Wins = 0;
    st.ended = false;
    setScores([0, 0]);
    keysRef.current.clear();
    setupRound(1);
  }, [setupRound]);

  const lifecycle = useGameLifecycle({
    game,
    useCountdown: true,
    isTimedEventSensitive: false,
    onStartPlay: () => {
      stRef.current.betweenRoundTimer = 0.45;
    },
    onResetState: resetMatch,
  });

  const fireTank = useCallback((tank: Tank) => {
    const st = stRef.current;
    if (!tank.alive || tank.fireCd > 0) return;

    const activeCount = st.shells.filter((s) => s.ownerId === tank.id).length;
    if (activeCount >= MAX_ACTIVE_SHELLS) return;

    const spd = tank.powerup === 'hyper' ? SHELL_SPEED * 1.48 : SHELL_SPEED;
    const angles = tank.powerup === 'triple' ? [tank.angle - 0.17, tank.angle, tank.angle + 0.17] : [tank.angle];
    if (tank.powerup === 'triple') {
      tank.powerup = null;
    }

    for (const ang of angles) {
      const muzzleDist = TANK_R + 7;
      const sx = tank.x + Math.cos(ang) * muzzleDist;
      const sy = tank.y + Math.sin(ang) * muzzleDist;
      // Ensure shell doesn't spawn buried inside a wall
      if (!pointInWalls(sx, sy, SHELL_R, st.map.walls)) {
        st.shells.push({
          ownerId: tank.id,
          x: sx,
          y: sy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          bounces: 0,
          age: 0,
          color: tank.id === 1 ? '#60a5fa' : '#fb7185',
          trail: [],
        });
      }
    }

    tank.fireCd = 0.28;
    sound.shoot();
  }, []);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (lifecycle.phase !== 'playing') return;
      const st = stRef.current;
      keysRef.current.add(e.code);
      if (st.betweenRoundTimer > 0 || st.ended) return;

      if (e.code === 'KeyF') {
        fireTank(st.p1);
      }
      if (e.code === 'ShiftRight' || (altP2Controls && e.code === 'Slash')) {
        fireTank(st.p2);
      }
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
  }, [altP2Controls, fireTank, lifecycle.phase]);

  // Simulation & Rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();

    const addBurst = (x: number, y: number, color: string, count = 16) => {
      const st = stRef.current;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const spd = 80 + Math.random() * 230;
        st.sparks.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, color, life: 0.4 });
      }
    };

    const frame = (now: number) => {
      const rawDt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const st = stRef.current;

      if (lifecycle.phase === 'playing' && !st.ended) {
        st.shake = Math.max(0, st.shake - rawDt * 30);

        if (st.betweenRoundTimer > 0) {
          st.betweenRoundTimer = Math.max(0, st.betweenRoundTimer - rawDt);
          if (st.betweenRoundTimer <= 0) {
            st.bannerText = '';
            st.bannerSub = '';
          }
        } else {
          const dt = rawDt;

          // Power-up spawning
          st.powerupTimer -= dt;
          if (st.powerupTimer <= 0 && st.powerups.length < 2 && st.map.powerupSpots.length > 0) {
            st.powerupTimer = 7.0;
            const spot = st.map.powerupSpots[Math.floor(st.rng() * st.map.powerupSpots.length)];
            const types: TankPowerupType[] = ['triple', 'laser', 'hyper', 'armor'];
            const type = types[Math.floor(st.rng() * types.length)];
            if (!st.powerups.some((p) => Math.hypot(p.x - spot.x, p.y - spot.y) < 30)) {
              st.powerups.push({ x: spot.x, y: spot.y, type, r: 14 });
            }
          }

          // Update Tanks
          const updateTank = (t: Tank, fwd: string, back: string, left: string, right: string) => {
            if (!t.alive) return;
            t.fireCd = Math.max(0, t.fireCd - dt);
            if (t.powerup) {
              t.powerupTimer -= dt;
              if (t.powerupTimer <= 0) t.powerup = null;
            }

            if (keysRef.current.has(left)) t.angle -= TANK_ROT_SPEED * dt;
            if (keysRef.current.has(right)) t.angle += TANK_ROT_SPEED * dt;

            let move = 0;
            if (keysRef.current.has(fwd)) move += 1;
            if (keysRef.current.has(back)) move -= 0.72;

            t.x += Math.cos(t.angle) * move * TANK_SPEED * dt;
            t.y += Math.sin(t.angle) * move * TANK_SPEED * dt;

            for (const w of st.map.walls) {
              const res = resolveCircleRect(t.x, t.y, TANK_R, w);
              t.x = res.x;
              t.y = res.y;
            }

            for (let i = st.powerups.length - 1; i >= 0; i--) {
              const pu = st.powerups[i];
              if (Math.hypot(t.x - pu.x, t.y - pu.y) <= TANK_R + pu.r) {
                if (pu.type === 'armor') {
                  t.hasArmor = true;
                } else {
                  t.powerup = pu.type;
                  t.powerupTimer = 9.0;
                }
                sound.powerup();
                addBurst(pu.x, pu.y, POWERUP_LABELS[pu.type].color, 12);
                st.powerups.splice(i, 1);
              }
            }
          };

          updateTank(st.p1, 'KeyW', 'KeyS', 'KeyA', 'KeyD');
          updateTank(
            st.p2,
            altP2Controls ? 'KeyI' : 'ArrowUp',
            altP2Controls ? 'KeyK' : 'ArrowDown',
            altP2Controls ? 'KeyJ' : 'ArrowLeft',
            altP2Controls ? 'KeyL' : 'ArrowRight',
          );

          // Tank vs Tank separation
          if (st.p1.alive && st.p2.alive) {
            const dx = st.p2.x - st.p1.x;
            const dy = st.p2.y - st.p1.y;
            const dist = Math.hypot(dx, dy);
            if (dist < TANK_R * 2 && dist > 0.001) {
              const overlap = (TANK_R * 2 - dist) * 0.5;
              const nx = dx / dist;
              const ny = dy / dist;
              st.p1.x -= nx * overlap;
              st.p1.y -= ny * overlap;
              st.p2.x += nx * overlap;
              st.p2.y += ny * overlap;
            }
          }

          // Update Shells with 4 substeps per frame for reliable wall reflection
          const substeps = 4;
          const subDt = dt / substeps;

          for (let i = st.shells.length - 1; i >= 0; i--) {
            const sh = st.shells[i];
            sh.age += dt;
            sh.trail.push({ x: sh.x, y: sh.y });
            if (sh.trail.length > 8) sh.trail.shift();

            let destroyed = false;

            for (let step = 0; step < substeps; step++) {
              sh.x += sh.vx * subDt;
              sh.y += sh.vy * subDt;

              // Wall reflection check (X and Y axis independently for clean corner handling)
              for (const w of st.map.walls) {
                const res = resolveCircleRect(sh.x, sh.y, SHELL_R, w);
                if (res.hitAxis) {
                  sh.x = res.x;
                  sh.y = res.y;
                  if (res.hitAxis === 'x') sh.vx = -sh.vx;
                  else sh.vy = -sh.vy;
                  sh.bounces += 1;
                  sound.bounce(1 + sh.bounces * 0.08);
                  addBurst(sh.x, sh.y, '#fb923c', 5);
                  if (sh.bounces > SHELL_MAX_BOUNCES) {
                    destroyed = true;
                  }
                  break;
                }
              }
              if (destroyed) break;

              // Check Tank Hits (self-hit armed after bounces >= 1 and age >= 0.14s)
              for (const t of [st.p1, st.p2]) {
                if (!t.alive) continue;
                const isOwn = t.id === sh.ownerId;
                if (isOwn && (sh.bounces === 0 || sh.age < 0.14)) continue;

                if (Math.hypot(sh.x - t.x, sh.y - t.y) <= TANK_R + SHELL_R - 1.5) {
                  destroyed = true;
                  if (t.hasArmor) {
                    t.hasArmor = false;
                    sound.impact();
                    addBurst(t.x, t.y, '#38bdf8', 18);
                  } else {
                    t.alive = false;
                    sound.explosion();
                    if (!reducedMotion) st.shake = 12;
                    addBurst(t.x, t.y, t.color, 30);
                  }
                  break;
                }
              }
              if (destroyed) break;
            }

            if (destroyed || sh.age >= SHELL_TTL) {
              st.shells.splice(i, 1);
            }
          }

          // Check Round Outcome
          if (!st.p1.alive || !st.p2.alive) {
            if (!st.p1.alive && !st.p2.alive) {
              setupRound(st.round + 1);
              st.bannerText = 'MUTUAL DESTRUCTION';
              st.bannerSub = 'NO POINT AWARDED';
            } else {
              if (!st.p1.alive) st.p2Wins += 1;
              else st.p1Wins += 1;
              setScores([st.p1Wins, st.p2Wins]);

              if (st.p1Wins >= TARGET_ROUNDS || st.p2Wins >= TARGET_ROUNDS) {
                st.ended = true;
                const p1Champ = st.p1Wins > st.p2Wins;
                sound.victory();
                lifecycle.recordMatchResult({
                  scoreValue: Math.max(st.p1Wins, st.p2Wins),
                  scoreDisplay: `P1 ${st.p1Wins} – ${st.p2Wins} P2`,
                  meta: p1Champ ? 'P1 Blue Wins' : 'P2 Red Wins',
                  headline: p1Champ ? 'PLAYER 1 (BLUE) WINS' : 'PLAYER 2 (RED) WINS',
                  subline: `Tactical Tank Victory ${st.p1Wins} – ${st.p2Wins}`,
                  stats: [
                    { label: 'Champion', value: p1Champ ? 'P1 Blue' : 'P2 Red', highlight: true },
                    { label: 'Final Score', value: `${st.p1Wins} – ${st.p2Wins}` },
                    { label: 'Rounds Played', value: `${st.round}` },
                  ],
                });
              } else {
                const winner = st.p1.alive ? 'PLAYER 1' : 'PLAYER 2';
                setupRound(st.round + 1);
                st.bannerText = `${winner} SCORES`;
              }
            }
          }
        }

        // Update Sparks
        for (let i = st.sparks.length - 1; i >= 0; i--) {
          const sp = st.sparks[i];
          sp.x += sp.vx * rawDt;
          sp.y += sp.vy * rawDt;
          sp.vx *= 0.9;
          sp.vy *= 0.9;
          sp.life -= rawDt;
          if (sp.life <= 0) st.sparks.splice(i, 1);
        }
      }

      // Render Tactical Tank Battlefield
      ctx.save();
      if (st.shake > 0.2 && !reducedMotion) {
        ctx.translate((Math.random() - 0.5) * st.shake * 2, (Math.random() - 0.5) * st.shake * 2);
      }

      ctx.fillStyle = '#0c0f14';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // Subtle tactical blueprint grid
      ctx.strokeStyle = 'rgba(255,255,255,0.03)';
      ctx.lineWidth = 1;
      for (let gx = 40; gx < ARENA_W; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, ARENA_H);
        ctx.stroke();
      }
      for (let gy = 40; gy < ARENA_H; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(ARENA_W, gy);
        ctx.stroke();
      }

      // Metallic Maze Walls
      for (const w of st.map.walls) {
        ctx.fillStyle = '#242936';
        ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.strokeStyle = '#3f475c';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
      }

      // Powerups
      for (const pu of st.powerups) {
        const meta = POWERUP_LABELS[pu.type];
        ctx.beginPath();
        ctx.arc(pu.x, pu.y, pu.r, 0, Math.PI * 2);
        ctx.fillStyle = '#11151d';
        ctx.fill();
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.fillStyle = meta.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.short, pu.x, pu.y + 0.5);
      }

      // Tanks
      for (const t of [st.p1, st.p2]) {
        if (!t.alive) continue;

        // Optional Laser Sight Trajectory Preview (1 bounce!)
        if (t.powerup === 'laser') {
          let lx = t.x + Math.cos(t.angle) * (TANK_R + 6);
          let ly = t.y + Math.sin(t.angle) * (TANK_R + 6);
          let vx = Math.cos(t.angle);
          let vy = Math.sin(t.angle);
          ctx.save();
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = 'rgba(163, 255, 18, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          let bounces = 0;
          for (let s = 0; s < 140; s++) {
            lx += vx * 6;
            ly += vy * 6;
            for (const w of st.map.walls) {
              const res = resolveCircleRect(lx, ly, 3, w);
              if (res.hitAxis) {
                ctx.lineTo(lx, ly);
                if (res.hitAxis === 'x') vx = -vx;
                else vy = -vy;
                bounces += 1;
                break;
              }
            }
            if (bounces >= 2) break;
          }
          ctx.lineTo(lx, ly);
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(t.angle);

        // Armor ring
        if (t.hasArmor) {
          ctx.beginPath();
          ctx.arc(0, 0, TANK_R + 6, 0, Math.PI * 2);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }

        // Tank Treads
        ctx.fillStyle = '#111318';
        ctx.fillRect(-15, -15, 30, 6);
        ctx.fillRect(-15, 9, 30, 6);

        // Tank Chassis
        ctx.fillStyle = t.color;
        ctx.fillRect(-13, -11, 26, 22);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-13, -11, 26, 22);

        // Cannon Barrel
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(4, -3.5, 19, 7);

        // Turret Hatch
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#0f131a';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        ctx.restore();
      }

      // Shells & Trails
      for (const sh of st.shells) {
        if (sh.trail.length > 1) {
          ctx.beginPath();
          ctx.moveTo(sh.trail[0].x, sh.trail[0].y);
          for (const pt of sh.trail) ctx.lineTo(pt.x, pt.y);
          ctx.strokeStyle = sh.bounces >= 1 ? '#fb923c' : sh.color;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, SHELL_R, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = sh.bounces >= 1 ? '#f97316' : sh.color;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Sparks
      for (const sp of st.sparks) {
        ctx.globalAlpha = Math.max(0, sp.life / 0.4);
        ctx.fillStyle = sp.color;
        ctx.fillRect(sp.x - 2, sp.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;

      // Round Banner
      if (st.bannerText) {
        ctx.fillStyle = 'rgba(11, 12, 15, 0.8)';
        ctx.fillRect(0, ARENA_H / 2 - 46, ARENA_W, 92);
        ctx.textAlign = 'center';
        ctx.font = '700 34px "Barlow Condensed", sans-serif';
        ctx.fillStyle = '#a3ff12';
        ctx.fillText(st.bannerText, ARENA_W / 2, ARENA_H / 2 - 4);
        ctx.font = '600 14px "JetBrains Mono", monospace';
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(st.bannerSub, ARENA_W / 2, ARENA_H / 2 + 24);
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [altP2Controls, lifecycle, reducedMotion, setupRound]);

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
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#2b8cff]" />
            <span className="text-zinc-300">P1</span>
            <span className="font-bold text-white" data-testid="ricochet-p1-score">{scores[0]}</span>
          </div>
          <span className="text-zinc-600">FIRST TO 5</span>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-white" data-testid="ricochet-p2-score">{scores[1]}</span>
            <span className="text-zinc-300">P2</span>
            <span className="h-2.5 w-2.5 rounded-sm bg-[#ff3b4e]" />
          </div>
          <div className="hidden sm:block text-zinc-400">
            RD {roundNum} · {mapName}
          </div>
        </div>
      }
    >
      <div className="relative flex w-full max-w-[1040px] items-center justify-center">
        <canvas
          ref={canvasRef}
          width={ARENA_W}
          height={ARENA_H}
          data-testid="ricochet-canvas"
          className="aspect-[1040/600] w-full max-h-[calc(100vh-5.5rem)] rounded-lg border border-white/15 bg-[#0c0f14] shadow-2xl"
        />
      </div>
    </GameShell>
  );
};

export default RicochetGame;
