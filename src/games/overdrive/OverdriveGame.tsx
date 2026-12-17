import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameDefinition } from '../../config/games';
import { GameShell } from '../../components/GameShell';
import { useGameLifecycle } from '../../hooks/useGameLifecycle';
import { usePlatform } from '../../context/platform-context';
import { createRng, randomSeed } from '../../lib/prng';
import { sound } from '../../lib/audio';

const ARENA_W = 1040;
const ARENA_H = 600;
const TARGET_POINTS = 7;
const PADDLE_W = 16;
const BASE_PADDLE_H = 106;
const PADDLE_X_MARGIN = 34;
const PADDLE_SPEED = 520;
const BALL_R = 9;
const BASE_BALL_SPEED = 460;
const MAX_BALL_SPEED = 1120;

type ModType = 'extend' | 'split' | 'heavy' | 'shield' | 'gravity';

interface Paddle {
  id: 1 | 2;
  x: number;
  y: number;
  vy: number;
  h: number;
  energy: number; // 0..100
  surgeTimer: number;
  extendTimer: number;
  shieldActive: boolean;
  color: string;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  heavy: boolean;
  trail: { x: number; y: number }[];
}

interface ArenaOrb {
  x: number;
  y: number;
  type: ModType;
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

const MOD_META: Record<ModType, { label: string; short: string; color: string }> = {
  extend: { label: 'PADDLE EXTEND', short: 'EXT', color: '#38bdf8' },
  split: { label: 'SPLIT MULTIBALL', short: '2X', color: '#a3ff12' },
  heavy: { label: 'HEAVY SHOT', short: 'HVY', color: '#facc15' },
  shield: { label: 'GOAL SHIELD', short: 'SHD', color: '#c084fc' },
  gravity: { label: 'GRAVITY WELL', short: 'GRV', color: '#fb7185' },
};

export const OverdriveGame: React.FC<{ game: GameDefinition }> = ({ game }) => {
  const { altP2Controls, reducedMotion } = usePlatform();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());

  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [speedKmh, setSpeedKmh] = useState(460);
  const [eventBanner, setEventBanner] = useState('RALLY LIVE');

  const stRef = useRef({
    p1: { id: 1, x: PADDLE_X_MARGIN, y: ARENA_H / 2, vy: 0, h: BASE_PADDLE_H, energy: 60, surgeTimer: 0, extendTimer: 0, shieldActive: false, color: '#38bdf8' } as Paddle,
    p2: { id: 2, x: ARENA_W - PADDLE_X_MARGIN - PADDLE_W, y: ARENA_H / 2, vy: 0, h: BASE_PADDLE_H, energy: 60, surgeTimer: 0, extendTimer: 0, shieldActive: false, color: '#ff3b4e' } as Paddle,
    p1Score: 0,
    p2Score: 0,
    balls: [] as Ball[],
    lastHitter: 1 as 1 | 2,
    orb: null as ArenaOrb | null,
    upcomingMod: 'split' as ModType,
    modCountdown: 5.5,
    gravityTimer: 0,
    servePause: 0,
    sparks: [] as Spark[],
    shake: 0,
    flashAlpha: 0,
    flashColor: '#ffffff',
    suddenDeath: false,
    rng: (() => Math.random()) as () => number,
    ended: false,
  });

  const spawnBall = useCallback((serveTo: 1 | 2) => {
    const st = stRef.current;
    const angle = (st.rng() - 0.5) * 0.65;
    const dir = serveTo === 1 ? -1 : 1;
    const spd = st.suddenDeath ? BASE_BALL_SPEED * 1.18 : BASE_BALL_SPEED;
    st.balls = [
      {
        x: ARENA_W / 2,
        y: ARENA_H / 2,
        vx: Math.cos(angle) * spd * dir,
        vy: Math.sin(angle) * spd,
        spin: 0,
        heavy: false,
        trail: [],
      },
    ];
    st.servePause = 0.65;
    setSpeedKmh(Math.round(spd));
  }, []);

  const resetMatch = useCallback(() => {
    const st = stRef.current;
    st.rng = createRng(randomSeed());
    st.p1 = { id: 1, x: PADDLE_X_MARGIN, y: ARENA_H / 2, vy: 0, h: BASE_PADDLE_H, energy: 65, surgeTimer: 0, extendTimer: 0, shieldActive: false, color: '#38bdf8' };
    st.p2 = { id: 2, x: ARENA_W - PADDLE_X_MARGIN - PADDLE_W, y: ARENA_H / 2, vy: 0, h: BASE_PADDLE_H, energy: 65, surgeTimer: 0, extendTimer: 0, shieldActive: false, color: '#ff3b4e' };
    st.p1Score = 0;
    st.p2Score = 0;
    st.orb = null;
    st.upcomingMod = 'extend';
    st.modCountdown = 5.0;
    st.gravityTimer = 0;
    st.sparks = [];
    st.shake = 0;
    st.flashAlpha = 0;
    st.suddenDeath = false;
    st.ended = false;
    keysRef.current.clear();
    setScores([0, 0]);
    setEventBanner('RALLY LIVE');
    spawnBall(st.rng() < 0.5 ? 1 : 2);
  }, [spawnBall]);

  const lifecycle = useGameLifecycle({
    game,
    useCountdown: true,
    isTimedEventSensitive: false,
    onStartPlay: () => {
      stRef.current.servePause = 0.35;
    },
    onResetState: resetMatch,
  });

  const triggerSurge = useCallback((p: Paddle) => {
    if (p.energy < 40 || p.surgeTimer > 0) return;
    p.energy -= 40;
    p.surgeTimer = 0.45;
    sound.dash();
  }, []);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (lifecycle.phase !== 'playing') return;
      const st = stRef.current;
      keysRef.current.add(e.code);

      if (e.code === 'KeyF') triggerSurge(st.p1);
      if (e.code === 'ShiftRight' || (altP2Controls && e.code === 'Slash')) triggerSurge(st.p2);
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
  }, [altP2Controls, lifecycle.phase, triggerSurge]);

  // Sub-stepped swept collision & render loop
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
        const spd = 90 + Math.random() * 260;
        st.sparks.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, color, life: 0.38 });
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.035, (now - last) / 1000);
      last = now;
      const st = stRef.current;

      if (lifecycle.phase === 'playing' && !st.ended) {
        st.shake = Math.max(0, st.shake - dt * 36);
        st.flashAlpha = Math.max(0, st.flashAlpha - dt * 2.5);
        st.gravityTimer = Math.max(0, st.gravityTimer - dt);

        // Update paddles
        const updatePaddle = (p: Paddle, up: string, dn: string) => {
          p.surgeTimer = Math.max(0, p.surgeTimer - dt);
          p.extendTimer = Math.max(0, p.extendTimer - dt);
          p.h = p.extendTimer > 0 ? BASE_PADDLE_H * 1.48 : BASE_PADDLE_H;
          p.energy = Math.min(100, p.energy + dt * 9.5);

          let dir = 0;
          if (keysRef.current.has(up)) dir -= 1;
          if (keysRef.current.has(dn)) dir += 1;
          const spd = p.surgeTimer > 0 ? PADDLE_SPEED * 1.38 : PADDLE_SPEED;
          p.vy = dir * spd;
          p.y += p.vy * dt;
          p.y = Math.max(p.h / 2 + 12, Math.min(ARENA_H - p.h / 2 - 12, p.y));
        };

        updatePaddle(st.p1, 'KeyW', 'KeyS');
        updatePaddle(st.p2, altP2Controls ? 'KeyI' : 'ArrowUp', altP2Controls ? 'KeyK' : 'ArrowDown');

        // Predictable Modifiers & Orb Events
        if (!st.orb && st.servePause <= 0) {
          st.modCountdown -= dt;
          if (st.modCountdown <= 2.8) {
            setEventBanner(`INCOMING IN ${Math.ceil(st.modCountdown)}s: ${MOD_META[st.upcomingMod].label}`);
          }
          if (st.modCountdown <= 0) {
            const oy = 120 + st.rng() * (ARENA_H - 240);
            st.orb = { x: ARENA_W / 2, y: oy, type: st.upcomingMod, r: 18 };
            const allMods: ModType[] = ['extend', 'split', 'heavy', 'shield', 'gravity'];
            st.upcomingMod = allMods[Math.floor(st.rng() * allMods.length)];
            st.modCountdown = 7.5;
            setEventBanner(`EVENT ACTIVE: ${MOD_META[st.orb.type].label}`);
          }
        }

        if (st.servePause > 0) {
          st.servePause -= dt;
        } else {
          // 14 substeps per frame guarantees fast balls never tunnel through paddles
          const substeps = 14;
          const subDt = dt / substeps;

          for (let bi = st.balls.length - 1; bi >= 0; bi--) {
            const b = st.balls[bi];
            b.trail.push({ x: b.x, y: b.y });
            if (b.trail.length > 14) b.trail.shift();

            let scored = false;

            for (let s = 0; s < substeps; s++) {
              // Curve spin acceleration + optional mid-court gravity well
              b.vy += b.spin * 185 * subDt;
              if (st.gravityTimer > 0) {
                const gx = ARENA_W / 2 - b.x;
                const gy = ARENA_H / 2 - b.y;
                const dist = Math.max(60, Math.hypot(gx, gy));
                if (dist < 220) {
                  b.vy += (gy / dist) * 420 * subDt;
                }
              }

              b.x += b.vx * subDt;
              b.y += b.vy * subDt;

              // Top/Bottom court wall bounces
              if (b.y - BALL_R < 10) {
                b.y = 10 + BALL_R;
                b.vy = Math.abs(b.vy);
                b.spin *= -0.7;
                sound.bounce(0.95);
              } else if (b.y + BALL_R > ARENA_H - 10) {
                b.y = ARENA_H - 10 - BALL_R;
                b.vy = -Math.abs(b.vy);
                b.spin *= -0.7;
                sound.bounce(0.95);
              }

              // Swept Paddle Collisions
              for (const p of [st.p1, st.p2]) {
                const pTop = p.y - p.h / 2;
                const pBot = p.y + p.h / 2;
                const hitX =
                  p.id === 1
                    ? b.vx < 0 && b.x - BALL_R <= p.x + PADDLE_W && b.x + BALL_R >= p.x
                    : b.vx > 0 && b.x + BALL_R >= p.x && b.x - BALL_R <= p.x + PADDLE_W;

                if (hitX && b.y + BALL_R >= pTop && b.y - BALL_R <= pBot) {
                  b.x = p.id === 1 ? p.x + PADDLE_W + BALL_R : p.x - BALL_R;
                  const relY = Math.max(-1, Math.min(1, (b.y - p.y) / (p.h / 2)));
                  const maxBounceAng = Math.PI * 0.34;
                  const outAngle = relY * maxBounceAng;

                  const currentSpd = Math.hypot(b.vx, b.vy);
                  const surgeMult = p.surgeTimer > 0 ? 1.24 : 1.055;
                  const nextSpd = Math.min(MAX_BALL_SPEED, currentSpd * surgeMult);

                  const dir = p.id === 1 ? 1 : -1;
                  b.vx = Math.cos(outAngle) * nextSpd * dir;
                  b.vy = Math.sin(outAngle) * nextSpd + p.vy * 0.22;
                  b.spin = Math.max(-2.2, Math.min(2.2, p.vy / 240));
                  b.heavy = p.surgeTimer > 0;
                  st.lastHitter = p.id;
                  p.energy = Math.min(100, p.energy + 14);
                  setSpeedKmh(Math.round(Math.hypot(b.vx, b.vy)));

                  if (p.surgeTimer > 0) {
                    sound.impact();
                    if (!reducedMotion) st.shake = 7;
                    addBurst(b.x, b.y, '#facc15', 16);
                  } else {
                    sound.bounce(1.15);
                    if (!reducedMotion) st.shake = 2.5;
                    addBurst(b.x, b.y, p.color, 9);
                  }
                  break;
                }
              }

              // Mid-court Mod Orb Capture
              if (st.orb && Math.hypot(b.x - st.orb.x, b.y - st.orb.y) <= BALL_R + st.orb.r) {
                const mod = st.orb.type;
                const benefactor = st.lastHitter === 1 ? st.p1 : st.p2;
                if (mod === 'extend') benefactor.extendTimer = 8.5;
                else if (mod === 'shield') benefactor.shieldActive = true;
                else if (mod === 'heavy') b.heavy = true;
                else if (mod === 'gravity') st.gravityTimer = 7.0;
                else if (mod === 'split' && st.balls.length < 3) {
                  st.balls.push({
                    x: b.x,
                    y: b.y,
                    vx: b.vx,
                    vy: -b.vy * 0.95 - 120,
                    spin: -b.spin,
                    heavy: false,
                    trail: [],
                  });
                }
                sound.powerup();
                addBurst(st.orb.x, st.orb.y, MOD_META[mod].color, 18);
                st.orb = null;
              }

              // Goal Shields & Goal Lines
              if (b.x - BALL_R < 0) {
                if (st.p1.shieldActive) {
                  st.p1.shieldActive = false;
                  b.x = BALL_R + 4;
                  b.vx = Math.abs(b.vx);
                  sound.impact();
                  addBurst(12, b.y, '#c084fc', 16);
                } else {
                  st.p2Score += 1;
                  scored = true;
                  st.flashColor = '#ff3b4e';
                  st.flashAlpha = 0.25;
                  break;
                }
              } else if (b.x + BALL_R > ARENA_W) {
                if (st.p2.shieldActive) {
                  st.p2.shieldActive = false;
                  b.x = ARENA_W - BALL_R - 4;
                  b.vx = -Math.abs(b.vx);
                  sound.impact();
                  addBurst(ARENA_W - 12, b.y, '#c084fc', 16);
                } else {
                  st.p1Score += 1;
                  scored = true;
                  st.flashColor = '#38bdf8';
                  st.flashAlpha = 0.25;
                  break;
                }
              }
            }

            if (scored) {
              sound.explosion();
              if (!reducedMotion) st.shake = 11;
              setScores([st.p1Score, st.p2Score]);

              if (st.p1Score === TARGET_POINTS - 1 && st.p2Score === TARGET_POINTS - 1) {
                st.suddenDeath = true;
                setEventBanner('SUDDEN DEATH · MATCH POINT (6–6)');
                sound.warning();
              }

              if (st.p1Score >= TARGET_POINTS || st.p2Score >= TARGET_POINTS) {
                st.ended = true;
                const p1Win = st.p1Score > st.p2Score;
                sound.victory();
                lifecycle.recordMatchResult({
                  scoreValue: Math.max(st.p1Score, st.p2Score),
                  scoreDisplay: `P1 ${st.p1Score} – ${st.p2Score} P2`,
                  meta: p1Win ? 'P1 Cyan Wins' : 'P2 Crimson Wins',
                  headline: p1Win ? 'PLAYER 1 (CYAN) WINS' : 'PLAYER 2 (CRIMSON) WINS',
                  subline: `Overdrive Court Final ${st.p1Score} – ${st.p2Score}`,
                  stats: [
                    { label: 'Champion', value: p1Win ? 'P1 Cyan' : 'P2 Crimson', highlight: true },
                    { label: 'Final Score', value: `${st.p1Score} – ${st.p2Score}` },
                    { label: 'Peak Speed', value: `${speedKmh} KM/H` },
                  ],
                });
                break;
              }

              if (st.balls.length > 1) {
                st.balls.splice(bi, 1);
              } else {
                spawnBall(st.p1Score > st.p2Score ? 2 : 1);
              }
            }
          }
        }

        // Update Sparks
        for (let i = st.sparks.length - 1; i >= 0; i--) {
          const sp = st.sparks[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vx *= 0.91;
          sp.vy *= 0.91;
          sp.life -= dt;
          if (sp.life <= 0) st.sparks.splice(i, 1);
        }
      }

      // Render Futuristic Cyber-Court
      ctx.save();
      if (st.shake > 0.2 && !reducedMotion) {
        ctx.translate((Math.random() - 0.5) * st.shake * 2, (Math.random() - 0.5) * st.shake * 2);
      }

      ctx.fillStyle = '#080a10';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      if (st.flashAlpha > 0.01 && !reducedMotion) {
        ctx.fillStyle = st.flashColor;
        ctx.globalAlpha = st.flashAlpha;
        ctx.fillRect(0, 0, ARENA_W, ARENA_H);
        ctx.globalAlpha = 1;
      }

      // Center court circle & line
      ctx.strokeStyle = st.suddenDeath ? 'rgba(255, 59, 78, 0.35)' : 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.moveTo(ARENA_W / 2, 12);
      ctx.lineTo(ARENA_W / 2, ARENA_H - 12);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(ARENA_W / 2, ARENA_H / 2, 85, 0, Math.PI * 2);
      ctx.stroke();

      // Top & Bottom Arena Rails
      ctx.fillStyle = '#242936';
      ctx.fillRect(0, 0, ARENA_W, 10);
      ctx.fillRect(0, ARENA_H - 10, ARENA_W, 10);

      // Scoreboard Watermark on Court
      ctx.font = '700 84px "Barlow Condensed", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.textAlign = 'center';
      ctx.fillText(String(st.p1Score), ARENA_W * 0.28, ARENA_H / 2 + 28);
      ctx.fillText(String(st.p2Score), ARENA_W * 0.72, ARENA_H / 2 + 28);

      // Gravity Well Effect
      if (st.gravityTimer > 0) {
        ctx.beginPath();
        ctx.arc(ARENA_W / 2, ARENA_H / 2, 54, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // Goal Shields
      if (st.p1.shieldActive) {
        ctx.fillStyle = 'rgba(192, 132, 252, 0.5)';
        ctx.fillRect(4, 14, 6, ARENA_H - 28);
      }
      if (st.p2.shieldActive) {
        ctx.fillStyle = 'rgba(192, 132, 252, 0.5)';
        ctx.fillRect(ARENA_W - 10, 14, 6, ARENA_H - 28);
      }

      // Mod Orb
      if (st.orb) {
        const meta = MOD_META[st.orb.type];
        ctx.beginPath();
        ctx.arc(st.orb.x, st.orb.y, st.orb.r, 0, Math.PI * 2);
        ctx.fillStyle = '#0f131b';
        ctx.fill();
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = meta.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.short, st.orb.x, st.orb.y + 1);
      }

      // Paddles & Overdrive Charge Bars
      for (const p of [st.p1, st.p2]) {
        ctx.fillStyle = p.surgeTimer > 0 ? '#facc15' : p.color;
        ctx.fillRect(p.x, p.y - p.h / 2, PADDLE_W, p.h);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(p.x, p.y - p.h / 2, PADDLE_W, p.h);

        // Energy bar beside goal edge
        const barX = p.id === 1 ? 14 : ARENA_W - 20;
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(barX, ARENA_H / 2 - 70, 6, 140);
        ctx.fillStyle = p.energy >= 40 ? '#a3ff12' : '#64748b';
        const fillH = (p.energy / 100) * 140;
        ctx.fillRect(barX, ARENA_H / 2 + 70 - fillH, 6, fillH);
      }

      // Balls & Luminous Trails
      for (const b of st.balls) {
        for (let t = 0; t < b.trail.length; t++) {
          const pt = b.trail[t];
          const frac = (t + 1) / b.trail.length;
          ctx.globalAlpha = frac * 0.45;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, BALL_R * frac, 0, Math.PI * 2);
          ctx.fillStyle = b.heavy ? '#facc15' : '#a3ff12';
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        ctx.beginPath();
        ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = b.heavy ? '#facc15' : '#a3ff12';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // Sparks
      for (const sp of st.sparks) {
        ctx.globalAlpha = Math.max(0, sp.life / 0.38);
        ctx.fillStyle = sp.color;
        ctx.fillRect(sp.x - 2, sp.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;

      ctx.restore();
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [altP2Controls, lifecycle, reducedMotion, spawnBall, speedKmh]);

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
            <span className="h-2.5 w-2.5 rounded-sm bg-[#38bdf8]" />
            <span className="text-zinc-300">P1</span>
            <span className="font-bold text-white" data-testid="overdrive-p1-score">{scores[0]}</span>
          </div>
          <span className="text-zinc-600">FIRST TO 7</span>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-white" data-testid="overdrive-p2-score">{scores[1]}</span>
            <span className="text-zinc-300">P2</span>
            <span className="h-2.5 w-2.5 rounded-sm bg-[#ff3b4e]" />
          </div>
          <div className="hidden sm:block text-[#a3ff12]">{speedKmh} KM/H</div>
          <div className="hidden lg:block text-zinc-400">{eventBanner}</div>
        </div>
      }
    >
      <div className="relative flex w-full max-w-[1040px] items-center justify-center">
        <canvas
          ref={canvasRef}
          width={ARENA_W}
          height={ARENA_H}
          data-testid="overdrive-canvas"
          className="aspect-[1040/600] w-full max-h-[calc(100vh-5.5rem)] rounded-lg border border-white/15 bg-[#080a10] shadow-2xl"
        />
      </div>
    </GameShell>
  );
};

export default OverdriveGame;
