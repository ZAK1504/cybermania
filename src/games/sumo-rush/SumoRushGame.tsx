import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameDefinition } from '../../config/games';
import { GameShell } from '../../components/GameShell';
import { useGameLifecycle } from '../../hooks/useGameLifecycle';
import { usePlatform } from '../../context/platform-context';
import { createRng, randomSeed } from '../../lib/prng';
import { sound } from '../../lib/audio';

const ARENA_W = 1040;
const ARENA_H = 620;
const CX = ARENA_W / 2;
const CY = ARENA_H / 2 + 12;
const INITIAL_RING_R = 258;
const MIN_RING_R = 115;
const TARGET_WINS = 3; // Best of 5 rounds

type PowerupType = 'super-dash' | 'shield' | 'heavy' | 'speed';

interface Fighter {
  id: 1 | 2;
  name: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  mass: number;
  dashCd: number;
  dashTime: number;
  dashDirX: number;
  dashDirY: number;
  facingX: number;
  facingY: number;
  activePowerup: PowerupType | null;
  powerupTimer: number;
  hitFlash: number;
  trail: { x: number; y: number; alpha: number }[];
}

interface Bumper {
  x: number;
  y: number;
  r: number;
}

interface ArenaLayout {
  name: string;
  bumpers: Bumper[];
  centerIceRadius: number;
}

interface PowerupOrb {
  x: number;
  y: number;
  type: PowerupType;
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

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
}

const LAYOUTS: ArenaLayout[] = [
  { name: 'STEEL FOUNDRY', bumpers: [], centerIceRadius: 0 },
  {
    name: 'KINETIC PILLARS',
    bumpers: [
      { x: CX, y: CY - 105, r: 24 },
      { x: CX, y: CY + 105, r: 24 },
    ],
    centerIceRadius: 0,
  },
  { name: 'CRYO CORE', bumpers: [], centerIceRadius: 130 },
  {
    name: 'GAUNTLET RING',
    bumpers: [
      { x: CX - 115, y: CY - 85, r: 20 },
      { x: CX + 115, y: CY - 85, r: 20 },
      { x: CX - 115, y: CY + 85, r: 20 },
      { x: CX + 115, y: CY + 85, r: 20 },
    ],
    centerIceRadius: 75,
  },
];

const POWERUP_META: Record<PowerupType, { label: string; short: string; color: string }> = {
  'super-dash': { label: 'SUPER DASH', short: 'SD', color: '#facc15' },
  shield: { label: 'SHIELD', short: 'SH', color: '#38bdf8' },
  heavy: { label: 'HEAVYWEIGHT', short: 'HV', color: '#c084fc' },
  speed: { label: 'SPEED BOOST', short: 'SP', color: '#a3ff12' },
};

function createFighter(id: 1 | 2): Fighter {
  return {
    id,
    name: id === 1 ? 'P1 BLUE' : 'P2 RED',
    color: id === 1 ? '#2b8cff' : '#ff3b4e',
    x: id === 1 ? CX - 135 : CX + 135,
    y: CY,
    vx: 0,
    vy: 0,
    r: 24,
    mass: 1,
    dashCd: 0,
    dashTime: 0,
    dashDirX: id === 1 ? 1 : -1,
    dashDirY: 0,
    facingX: id === 1 ? 1 : -1,
    facingY: 0,
    activePowerup: null,
    powerupTimer: 0,
    hitFlash: 0,
    trail: [],
  };
}

export const SumoRushGame: React.FC<{ game: GameDefinition }> = ({ game }) => {
  const { altP2Controls, reducedMotion } = usePlatform();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());

  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [roundNum, setRoundNum] = useState(1);
  const [layoutName, setLayoutName] = useState(LAYOUTS[0].name);

  const stRef = useRef({
    p1: createFighter(1),
    p2: createFighter(2),
    p1Wins: 0,
    p2Wins: 0,
    round: 1,
    roundTimer: 0,
    ringRadius: INITIAL_RING_R,
    iceLevel: 0,
    suddenDeath: false,
    layout: LAYOUTS[0],
    powerups: [] as PowerupOrb[],
    powerupSpawnCd: 4.5,
    sparks: [] as Spark[],
    shockwaves: [] as Shockwave[],
    hitStop: 0,
    shake: 0,
    betweenRoundTimer: 0,
    bannerText: '',
    bannerSub: '',
    rng: (() => Math.random()) as () => number,
    ended: false,
  });

  const setupRound = useCallback((roundNumber: number, isTieBreaker = false) => {
    const st = stRef.current;
    st.p1 = createFighter(1);
    st.p2 = createFighter(2);
    st.round = roundNumber;
    st.roundTimer = 0;
    st.ringRadius = INITIAL_RING_R;
    st.iceLevel = 0;
    st.suddenDeath = isTieBreaker;
    st.layout = LAYOUTS[(roundNumber - 1) % LAYOUTS.length];
    st.powerups = [];
    st.powerupSpawnCd = 4.0;
    st.sparks = [];
    st.shockwaves = [];
    st.hitStop = 0;
    st.betweenRoundTimer = 1.35;
    st.bannerText = isTieBreaker ? `FINAL ROUND ${roundNumber} — SUDDEN DEATH` : `ROUND ${roundNumber}`;
    st.bannerSub = st.layout.name;
    setRoundNum(roundNumber);
    setLayoutName(st.layout.name);
  }, []);

  const resetMatch = useCallback(() => {
    const st = stRef.current;
    st.rng = createRng(randomSeed());
    st.p1Wins = 0;
    st.p2Wins = 0;
    st.ended = false;
    setScores([0, 0]);
    keysRef.current.clear();
    setupRound(1, false);
  }, [setupRound]);

  const lifecycle = useGameLifecycle({
    game,
    useCountdown: true,
    isTimedEventSensitive: false,
    onStartPlay: () => {
      stRef.current.betweenRoundTimer = 0.6;
    },
    onResetState: resetMatch,
  });

  // Trigger dash cleanly
  const triggerDash = useCallback((f: Fighter, dx: number, dy: number) => {
    const isSuper = f.activePowerup === 'super-dash';
    if (f.dashTime > 0 || (f.dashCd > 0 && !isSuper)) return;

    const len = Math.hypot(dx, dy);
    const nx = len > 0.01 ? dx / len : f.facingX;
    const ny = len > 0.01 ? dy / len : f.facingY;

    f.dashDirX = nx;
    f.dashDirY = ny;
    f.dashTime = 0.17;
    f.dashCd = isSuper ? 0.35 : 1.25;
    const dashSpeed = isSuper ? 780 : 620;
    f.vx = nx * dashSpeed;
    f.vy = ny * dashSpeed;
    sound.dash();
  }, []);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (lifecycle.phase !== 'playing') return;
      const st = stRef.current;
      keysRef.current.add(e.code);
      if (st.betweenRoundTimer > 0 || st.ended) return;

      // P1 Dash: F
      if (e.code === 'KeyF') {
        let dx = 0;
        let dy = 0;
        if (keysRef.current.has('KeyW')) dy -= 1;
        if (keysRef.current.has('KeyS')) dy += 1;
        if (keysRef.current.has('KeyA')) dx -= 1;
        if (keysRef.current.has('KeyD')) dx += 1;
        triggerDash(st.p1, dx, dy);
      }

      // P2 Dash: Right Shift or Slash (Alt)
      if (e.code === 'ShiftRight' || (altP2Controls && e.code === 'Slash')) {
        let dx = 0;
        let dy = 0;
        const up = altP2Controls ? 'KeyI' : 'ArrowUp';
        const dn = altP2Controls ? 'KeyK' : 'ArrowDown';
        const lf = altP2Controls ? 'KeyJ' : 'ArrowLeft';
        const rt = altP2Controls ? 'KeyL' : 'ArrowRight';
        if (keysRef.current.has(up)) dy -= 1;
        if (keysRef.current.has(dn)) dy += 1;
        if (keysRef.current.has(lf)) dx -= 1;
        if (keysRef.current.has(rt)) dx += 1;
        triggerDash(st.p2, dx, dy);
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
  }, [altP2Controls, lifecycle.phase, triggerDash]);

  // Physics & Render Loop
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
        const spd = 120 + Math.random() * 280;
        st.sparks.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, color, life: 0.42 });
      }
    };

    const frame = (now: number) => {
      const rawDt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const st = stRef.current;
      const chaosScale = lifecycle.selectedModeId === 'chaos-arena' ? 1.25 : 1.0;

      if (lifecycle.phase === 'playing' && !st.ended) {
        st.shake = Math.max(0, st.shake - rawDt * 35);

        if (st.hitStop > 0) {
          st.hitStop = Math.max(0, st.hitStop - rawDt);
        } else if (st.betweenRoundTimer > 0) {
          st.betweenRoundTimer = Math.max(0, st.betweenRoundTimer - rawDt);
          if (st.betweenRoundTimer <= 0) {
            st.bannerText = '';
            st.bannerSub = '';
          }
        } else {
          const dt = rawDt;
          st.roundTimer += dt;

          // Progressive ice & ring shrink
          if (st.roundTimer > 7) {
            st.iceLevel = Math.min(0.85, (st.roundTimer - 7) / 22);
          }
          if (st.roundTimer > 9) {
            const shrinkRate = st.suddenDeath ? 10.5 : 5.8;
            st.ringRadius = Math.max(MIN_RING_R, st.ringRadius - shrinkRate * dt);
          }
          if (!st.suddenDeath && st.roundTimer >= 28) {
            st.suddenDeath = true;
            sound.warning();
            st.bannerText = 'SUDDEN DEATH';
            st.bannerSub = '2× KNOCKBACK · RAPID SHRINK';
          }

          // Power-up spawning
          st.powerupSpawnCd -= dt * chaosScale;
          if (st.powerupSpawnCd <= 0 && st.powerups.length < 2) {
            st.powerupSpawnCd = 6.5;
            const types: PowerupType[] = ['super-dash', 'shield', 'heavy', 'speed'];
            const type = types[Math.floor(st.rng() * types.length)];
            const ang = st.rng() * Math.PI * 2;
            const rad = st.rng() * (st.ringRadius * 0.58);
            st.powerups.push({
              x: CX + Math.cos(ang) * rad,
              y: CY + Math.sin(ang) * rad,
              type,
              r: 16,
              pulse: 0,
            });
          }

          // Update Fighters
          const updateFighter = (f: Fighter, up: string, dn: string, lf: string, rt: string) => {
            f.dashCd = Math.max(0, f.dashCd - dt);
            f.hitFlash = Math.max(0, f.hitFlash - dt * 5);
            if (f.activePowerup) {
              f.powerupTimer -= dt;
              if (f.powerupTimer <= 0) {
                f.activePowerup = null;
                f.r = 24;
                f.mass = 1;
              }
            }

            if (f.dashTime > 0) {
              f.dashTime = Math.max(0, f.dashTime - dt);
              f.trail.push({ x: f.x, y: f.y, alpha: 0.75 });
            } else {
              let mx = 0;
              let my = 0;
              if (keysRef.current.has(up)) my -= 1;
              if (keysRef.current.has(dn)) my += 1;
              if (keysRef.current.has(lf)) mx -= 1;
              if (keysRef.current.has(rt)) mx += 1;
              if (mx !== 0 || my !== 0) {
                const len = Math.hypot(mx, my);
                mx /= len;
                my /= len;
                f.facingX = mx;
                f.facingY = my;
              }

              const onCenterIce = Math.hypot(f.x - CX, f.y - CY) < st.layout.centerIceRadius;
              const slipFactor = Math.max(st.iceLevel, onCenterIce ? 0.8 : 0);
              const accelBase = f.activePowerup === 'speed' ? 1650 : 1220;
              const accel = accelBase * (1 - slipFactor * 0.35);

              f.vx += mx * accel * dt;
              f.vy += my * accel * dt;

              // Friction damping (lower friction on ice = longer slide!)
              const dampPerSec = 5.4 * (1 - slipFactor * 0.72);
              const damp = Math.exp(-dampPerSec * dt);
              f.vx *= damp;
              f.vy *= damp;
            }

            f.x += f.vx * dt;
            f.y += f.vy * dt;

            for (let i = f.trail.length - 1; i >= 0; i--) {
              f.trail[i].alpha -= dt * 4;
              if (f.trail[i].alpha <= 0) f.trail.splice(i, 1);
            }

            // Pick up powerups
            for (let i = st.powerups.length - 1; i >= 0; i--) {
              const pu = st.powerups[i];
              if (Math.hypot(f.x - pu.x, f.y - pu.y) <= f.r + pu.r) {
                f.activePowerup = pu.type;
                f.powerupTimer = 6.5;
                f.r = pu.type === 'heavy' ? 32 : 24;
                f.mass = pu.type === 'heavy' ? 1.85 : 1;
                sound.powerup();
                addBurst(pu.x, pu.y, POWERUP_META[pu.type].color, 14);
                st.powerups.splice(i, 1);
              }
            }

            // Bumper collisions
            for (const b of st.layout.bumpers) {
              const dx = f.x - b.x;
              const dy = f.y - b.y;
              const dist = Math.hypot(dx, dy);
              const minD = f.r + b.r;
              if (dist < minD && dist > 0.001) {
                const nx = dx / dist;
                const ny = dy / dist;
                f.x = b.x + nx * minD;
                f.y = b.y + ny * minD;
                const vn = f.vx * nx + f.vy * ny;
                if (vn < 0) {
                  f.vx -= 1.85 * vn * nx;
                  f.vy -= 1.85 * vn * ny;
                  f.vx += nx * 160;
                  f.vy += ny * 160;
                  sound.bounce(1.2);
                }
              }
            }
          };

          updateFighter(st.p1, 'KeyW', 'KeyS', 'KeyA', 'KeyD');
          updateFighter(
            st.p2,
            altP2Controls ? 'KeyI' : 'ArrowUp',
            altP2Controls ? 'KeyK' : 'ArrowDown',
            altP2Controls ? 'KeyJ' : 'ArrowLeft',
            altP2Controls ? 'KeyL' : 'ArrowRight',
          );

          // Fighter vs Fighter Momentum Knockback Collision
          const dx = st.p2.x - st.p1.x;
          const dy = st.p2.y - st.p1.y;
          const dist = Math.hypot(dx, dy);
          const minDist = st.p1.r + st.p2.r;
          if (dist < minDist && dist > 0.001) {
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;
            const totalMass = st.p1.mass + st.p2.mass;
            st.p1.x -= nx * overlap * (st.p2.mass / totalMass);
            st.p1.y -= ny * overlap * (st.p2.mass / totalMass);
            st.p2.x += nx * overlap * (st.p1.mass / totalMass);
            st.p2.y += ny * overlap * (st.p1.mass / totalMass);

            const rvx = st.p2.vx - st.p1.vx;
            const rvy = st.p2.vy - st.p1.vy;
            const velAlongNormal = rvx * nx + rvy * ny;

            if (velAlongNormal < 0) {
              const sdMult = st.suddenDeath ? 1.5 : 1.0;
              const p1DashBonus = st.p1.dashTime > 0 ? 1.65 : 1.0;
              const p2DashBonus = st.p2.dashTime > 0 ? 1.65 : 1.0;
              const p1ShieldMult = st.p1.activePowerup === 'shield' ? 0.45 : 1.0;
              const p2ShieldMult = st.p2.activePowerup === 'shield' ? 0.45 : 1.0;

              const restitution = 1.25 * chaosScale;
              const j = (-(1 + restitution) * velAlongNormal) / (1 / st.p1.mass + 1 / st.p2.mass);
              const impulse = Math.max(240, Math.abs(j)) * sdMult;

              st.p1.vx -= (impulse / st.p1.mass) * nx * p2DashBonus * p1ShieldMult;
              st.p1.vy -= (impulse / st.p1.mass) * ny * p2DashBonus * p1ShieldMult;
              st.p2.vx += (impulse / st.p2.mass) * nx * p1DashBonus * p2ShieldMult;
              st.p2.vy += (impulse / st.p2.mass) * ny * p1DashBonus * p2ShieldMult;

              st.p1.hitFlash = 1;
              st.p2.hitFlash = 1;
              const mx = (st.p1.x + st.p2.x) / 2;
              const my = (st.p1.y + st.p2.y) / 2;
              addBurst(mx, my, '#facc15', 18);
              st.shockwaves.push({ x: mx, y: my, r: 10, maxR: 85, color: '#ffffff', life: 0.25 });
              sound.impact();

              if (p1DashBonus > 1 || p2DashBonus > 1) {
                st.hitStop = 0.04;
                if (!reducedMotion) st.shake = 10;
              } else {
                if (!reducedMotion) st.shake = 5;
              }
            }
          }

          // Ring-Out Check
          const p1Out = Math.hypot(st.p1.x - CX, st.p1.y - CY) > st.ringRadius + st.p1.r * 0.25;
          const p2Out = Math.hypot(st.p2.x - CX, st.p2.y - CY) > st.ringRadius + st.p2.r * 0.25;

          if (p1Out || p2Out) {
            sound.explosion();
            if (!reducedMotion) st.shake = 14;
            if (p1Out) addBurst(st.p1.x, st.p1.y, st.p1.color, 28);
            if (p2Out) addBurst(st.p2.x, st.p2.y, st.p2.color, 28);

            if (p1Out && p2Out) {
              st.bannerText = 'DOUBLE RING-OUT';
              st.bannerSub = 'ROUND DRAW — REPLAY';
              setupRound(st.round, st.p1Wins === TARGET_WINS - 1 && st.p2Wins === TARGET_WINS - 1);
            } else {
              if (p1Out) st.p2Wins += 1;
              else st.p1Wins += 1;
              setScores([st.p1Wins, st.p2Wins]);

              if (st.p1Wins >= TARGET_WINS || st.p2Wins >= TARGET_WINS) {
                st.ended = true;
                const p1Champion = st.p1Wins > st.p2Wins;
                sound.victory();
                lifecycle.recordMatchResult({
                  scoreValue: Math.max(st.p1Wins, st.p2Wins),
                  scoreDisplay: `P1 ${st.p1Wins} – ${st.p2Wins} P2`,
                  meta: p1Champion ? 'P1 Blue Wins' : 'P2 Red Wins',
                  headline: p1Champion ? 'PLAYER 1 (BLUE) WINS' : 'PLAYER 2 (RED) WINS',
                  subline: `Final Match Score ${st.p1Wins} – ${st.p2Wins}`,
                  stats: [
                    { label: 'Champion', value: p1Champion ? 'P1 Blue' : 'P2 Red', highlight: true },
                    { label: 'Match Score', value: `${st.p1Wins} – ${st.p2Wins}` },
                    { label: 'Rounds Played', value: `${st.round}` },
                  ],
                });
              } else {
                const tieBreak = st.p1Wins === TARGET_WINS - 1 && st.p2Wins === TARGET_WINS - 1;
                setupRound(st.round + 1, tieBreak);
                st.bannerText = p1Out ? 'KNOCKOUT! P2 SCORES' : 'KNOCKOUT! P1 SCORES';
              }
            }
          }
        }

        // Update particles & shockwaves
        for (const pu of st.powerups) pu.pulse += rawDt * 4;
        for (let i = st.sparks.length - 1; i >= 0; i--) {
          const sp = st.sparks[i];
          sp.x += sp.vx * rawDt;
          sp.y += sp.vy * rawDt;
          sp.vx *= 0.91;
          sp.vy *= 0.91;
          sp.life -= rawDt;
          if (sp.life <= 0) st.sparks.splice(i, 1);
        }
        for (let i = st.shockwaves.length - 1; i >= 0; i--) {
          const sw = st.shockwaves[i];
          sw.life -= rawDt;
          sw.r += (sw.maxR - sw.r) * 12 * rawDt;
          if (sw.life <= 0) st.shockwaves.splice(i, 1);
        }
      }

      // Render Industrial Sumo Arena
      ctx.save();
      if (st.shake > 0.2 && !reducedMotion) {
        ctx.translate((Math.random() - 0.5) * st.shake * 2, (Math.random() - 0.5) * st.shake * 2);
      }

      ctx.fillStyle = '#07080c';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // Abyss radial hazard glow
      const abyssGrad = ctx.createRadialGradient(CX, CY, st.ringRadius * 0.7, CX, CY, st.ringRadius + 75);
      abyssGrad.addColorStop(0, 'rgba(245, 158, 11, 0.08)');
      abyssGrad.addColorStop(1, 'rgba(7, 8, 12, 0)');
      ctx.fillStyle = abyssGrad;
      ctx.beginPath();
      ctx.arc(CX, CY, st.ringRadius + 75, 0, Math.PI * 2);
      ctx.fill();

      // Main Steel Platform Ring
      ctx.beginPath();
      ctx.arc(CX, CY, st.ringRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#181c26';
      ctx.fill();

      // Center Cryo/Ice Overlay
      if (st.iceLevel > 0.05 || st.layout.centerIceRadius > 0) {
        const iceR = Math.max(st.layout.centerIceRadius, st.ringRadius * st.iceLevel);
        ctx.beginPath();
        ctx.arc(CX, CY, Math.min(st.ringRadius, iceR), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(56, 189, 248, ${0.08 + st.iceLevel * 0.14})`;
        ctx.fill();
      }

      // Inner Ring Markings
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(CX, CY, st.ringRadius * 0.55, 0, Math.PI * 2);
      ctx.stroke();

      // Outer Hazard Ring Border
      ctx.beginPath();
      ctx.arc(CX, CY, st.ringRadius, 0, Math.PI * 2);
      ctx.strokeStyle = st.suddenDeath ? '#ff3b4e' : '#f59e0b';
      ctx.lineWidth = 5;
      ctx.stroke();

      // Kinetic Bumpers
      for (const b of st.layout.bumpers) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = '#262b38';
        ctx.fill();
        ctx.strokeStyle = '#a3ff12';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Powerups
      for (const pu of st.powerups) {
        const meta = POWERUP_META[pu.type];
        const s = 1 + Math.sin(pu.pulse) * 0.1;
        ctx.save();
        ctx.translate(pu.x, pu.y);
        ctx.scale(s, s);
        ctx.beginPath();
        ctx.arc(0, 0, pu.r, 0, Math.PI * 2);
        ctx.fillStyle = '#0f1218';
        ctx.fill();
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = meta.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.short, 0, 1);
        ctx.restore();
      }

      // Fighters
      for (const f of [st.p1, st.p2]) {
        for (const tr of f.trail) {
          ctx.globalAlpha = tr.alpha * 0.45;
          ctx.beginPath();
          ctx.arc(tr.x, tr.y, f.r * 0.9, 0, Math.PI * 2);
          ctx.fillStyle = f.color;
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        ctx.save();
        ctx.translate(f.x, f.y);

        // Shield aura
        if (f.activePowerup === 'shield') {
          ctx.beginPath();
          ctx.arc(0, 0, f.r + 7, 0, Math.PI * 2);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 3;
          ctx.stroke();
        }

        // Dash recharge arc
        const dashReady = f.dashCd <= 0 || f.activePowerup === 'super-dash';
        const dashPct = dashReady ? 1 : 1 - f.dashCd / 1.25;
        ctx.beginPath();
        ctx.arc(0, 0, f.r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * dashPct);
        ctx.strokeStyle = dashReady ? '#a3ff12' : 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Main Fighter Disc
        ctx.beginPath();
        ctx.arc(0, 0, f.r, 0, Math.PI * 2);
        ctx.fillStyle = f.hitFlash > 0.2 ? '#ffffff' : f.color;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Directional Visor / Facing Indicator
        ctx.beginPath();
        ctx.arc(f.facingX * (f.r * 0.48), f.facingY * (f.r * 0.48), 5.5, 0, Math.PI * 2);
        ctx.fillStyle = '#0b0c0f';
        ctx.fill();

        // Player Label
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(`P${f.id}`, 0, -f.r - 9);
        if (f.activePowerup) {
          ctx.fillStyle = POWERUP_META[f.activePowerup].color;
          ctx.fillText(POWERUP_META[f.activePowerup].label, 0, f.r + 16);
        }

        ctx.restore();
      }

      // Shockwaves & Sparks
      for (const sw of st.shockwaves) {
        ctx.globalAlpha = Math.max(0, sw.life / 0.25);
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      for (const sp of st.sparks) {
        ctx.globalAlpha = Math.max(0, sp.life / 0.42);
        ctx.fillStyle = sp.color;
        ctx.fillRect(sp.x - 2.5, sp.y - 2.5, 5, 5);
      }
      ctx.globalAlpha = 1;

      // Round Banner
      if (st.bannerText) {
        ctx.fillStyle = 'rgba(11, 12, 15, 0.78)';
        ctx.fillRect(0, CY - 46, ARENA_W, 92);
        ctx.textAlign = 'center';
        ctx.font = '700 34px "Barlow Condensed", sans-serif';
        ctx.fillStyle = '#a3ff12';
        ctx.fillText(st.bannerText, CX, CY - 4);
        ctx.font = '600 14px "JetBrains Mono", monospace';
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(st.bannerSub, CX, CY + 24);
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
            <span className="h-2.5 w-2.5 rounded-full bg-[#2b8cff]" />
            <span className="text-zinc-300">P1</span>
            <span className="font-bold text-white" data-testid="sumo-p1-score">{scores[0]}</span>
          </div>
          <span className="text-zinc-600">VS</span>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-white" data-testid="sumo-p2-score">{scores[1]}</span>
            <span className="text-zinc-300">P2</span>
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff3b4e]" />
          </div>
          <div className="hidden sm:block text-zinc-400">
            RD {roundNum} · {layoutName}
          </div>
        </div>
      }
    >
      <div className="relative flex w-full max-w-[1040px] items-center justify-center">
        <canvas
          ref={canvasRef}
          width={ARENA_W}
          height={ARENA_H}
          data-testid="sumo-rush-canvas"
          className="aspect-[1040/620] w-full max-h-[calc(100vh-5.5rem)] rounded-lg border border-white/15 bg-[#07080c] shadow-2xl"
        />
      </div>
    </GameShell>
  );
};

export default SumoRushGame;
