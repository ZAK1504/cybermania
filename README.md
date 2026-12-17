# CYBERMANIA — CyberBlitz Competitive Gaming Platform

Built for **CyberBlitz**'s live college gaming event on **December 18, 2026**.  
A desktop-first, zero-login browser arcade launcher featuring dedicated showcase cards for on-site Fortnite & Valorant rooms alongside 8 immediately playable single-player and two-player local competitive games.

---

## Quick Start

```bash
npm install
npm run dev
```

Production build & local static preview (recommended offline fallback on event day):

```bash
npm run build
npm run preview
```

Typecheck, lint, and automated tests:

```bash
npx tsc --noEmit
npm run lint
npm test
```

---

## Branding & Replaceable Logo Asset

The original CyberBlitz logo is served unmodified from:

```
public/assets/cyberblitz-logo.jpeg
```

Referenced in `src/config/branding.ts`. To swap the logo asset without touching application code, replace `public/assets/cyberblitz-logo.jpeg` (keeping a crisp square/horizontal aspect ratio).

---

## Lineup & Controls

### Dedicated Physical Gaming Rooms (Non-interactive Storefront Showcase)
1. **FORTNITE** — Dedicated Gaming Room (Battle Royale)
2. **VALORANT** — Dedicated Gaming Room (Tactical FPS)

### Browser Competitions
3. **SPECTRUM** (`/play/spectrum`) — *Single Player · 30s*  
   Spot the odd perceptual tile. Includes **Classic (12×6)** mode inspired by [sphereXPLORER](https://github.com/ZAK1504/sphereXPLORER/blob/main/frontend/src/pages/workspaces/TrainingGameWorkspace.tsx) and **Extreme (OKLCH)** mode.  
   - **Controls:** Mouse Click / Tap (`-2s` time penalty on miss).
4. **DEADSHOT** (`/play/deadshot`) — *Single Player · 45s*  
   Tactical aim trainer with **Flick**, **Tracking**, and **Precision** modes + decoy targets.  
   - **Controls:** Mouse Aim + Left Click (Hold Left Click in Tracking mode).
5. **LAST ALIVE** (`/play/last-alive`) — *Single Player · Survival*  
   Bullet-hell survival with grazing, phase dash i-frames, telegraphed lasers, and boss phases.  
   - **Controls:** `WASD` or `Arrow Keys` to pilot · `Shift` focus slow · `Space` phase dash.
6. **BRAINLAG** (`/play/brainlag`) — *Single Player · Endless*  
   Collect energy cores while directional controls flip and rotate every few seconds after a 1.8s warning.  
   - **Controls:** `WASD` or `Arrow Keys` (follow live HUD matrix).
7. **ONE MORE TRY** (`/play/one-more-try`) — *Single Player · 8 Stages*  
   Brutalist precision platformer with coyote time, jump buffering, wall jumps, crumbling ledges, and instant respawn.  
   - **Controls:** `A/D` or `Left/Right` move · `W` / `Up` / `Space` jump & wall-kick · `R` instant retry.
8. **SUMO RUSH** (`/play/sumo-rush`) — *2 Players · Best of 5*  
   Physics knockout brawler across rotating arena layouts with shrinking rings, ice, power-ups, and Sudden Death.  
   - **P1 (Blue):** `WASD` + `F` Dash  
   - **P2 (Red):** `Arrow Keys` + `Right Shift` Dash *(Alt non-ghosting: `IJKL` + `/`)*
9. **RICOCHET** (`/play/ricochet`) — *2 Players · First to 5*  
   Top-down tactical tank maze combat where shells ricochet up to 5 times and can self-eliminate after bouncing.  
   - **P1 (Blue):** `W/S` Drive · `A/D` Turn · `F` Fire  
   - **P2 (Red):** `Up/Down` Drive · `Left/Right` Turn · `Right Shift` Fire *(Alt: `I/K`, `J/L`, `/`)*
10. **OVERDRIVE** (`/play/overdrive`) — *2 Players · First to 7*  
    High-velocity arcade battle with swept collision, curve spin, chargeable Overdrive surges, multiball, and 6–6 Sudden Death.  
    - **P1 (Cyan):** `W/S` Move · `F` Surge  
    - **P2 (Crimson):** `Up/Down` Move · `Right Shift` Surge *(Alt: `I/K` + `/`)*

Global shortcuts during gameplay: `P` / `Esc` Pause · `R` Instant Restart.

---

## Event-Day Operating Instructions (Dec 18, 2026)

1. **Fair Fresh Runs:** Every attempt generates a fresh randomized sequence so spectators watching in line cannot memorize upcoming spawns or patterns, while tab-switching during timed solo runs interrupts the attempt cleanly.
2. **Station Records & Organizer Tools (`/records`):**  
   - Records are stored locally on each laptop (`localStorage` key `cybermania_v1_records`).  
   - Export all station results via **Export CSV**, or **Reset** records with confirmation.
   - Click **Next Player** on any game-over screen to rapidly clear the previous participant's nickname and hand the seat to the next challenger.
3. **Keyboard Ghosting Tip:** If a laptop keyboard drops simultaneous `Arrow + Right Shift` inputs in 2-player games, toggle **P2 Keys: IJKL + /** right on the game start screen.
4. **Offline Venue Fallback:** If venue Wi-Fi drops, run `npm run build && npm run preview` locally on the tournament laptop (`http://localhost:4173`). All fonts, cover WebPs, SFX, and game engines are bundled with zero external network dependencies.

---

## Vercel Deployment

`vercel.json` is preconfigured with SPA route rewrites (`/(.*) -> /index.html`) and immutable asset cache headers:

```bash
npx vercel --prod
```

Or connect the Git repository in the Vercel dashboard (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`).
