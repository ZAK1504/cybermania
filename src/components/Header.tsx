import React from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Maximize2, Minimize2, Trophy, Volume2, VolumeX } from 'lucide-react';
import { BRANDING } from '../config/branding';
import { usePlatform } from '../context/platform-context';
import { CybermaniaLogo } from './CybermaniaLogo';
import { sound } from '../lib/audio';

export const Header: React.FC = () => {
  const {
    muted,
    toggleMute,
    isFullscreen,
    fullscreenSupported,
    toggleFullscreen,
  } = usePlatform();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const activeFilter = searchParams.get('category') || 'all';
  const isHome = location.pathname === '/';
  const isRecords = location.pathname === '/records';

  const navLinkClass = (active: boolean) =>
    `px-3 py-1.5 text-sm font-medium tracking-wide transition-colors rounded ${
      active
        ? 'text-white bg-white/10'
        : 'text-zinc-400 hover:text-white hover:bg-white/5'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b0c0f]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Primary Platform Brand Identity (CYBERMANIA Logo + Wordmark) */}
        <div className="flex items-center gap-4">
          <Link
            to="/"
            onClick={() => sound.click()}
            className="flex items-center gap-2.5 group"
            aria-label="CYBERMANIA Home"
          >
            <CybermaniaLogo className="h-10 w-10 shrink-0 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3" />
            <div className="flex flex-col leading-none">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold tracking-[0.06em] text-white">
                  CYBER<span className="text-[#a3ff12]">MANIA</span>
                </span>
                <span className="hidden sm:inline-block font-mono-tech text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                  {BRANDING.eventDate}
                </span>
              </div>
              <span className="text-[11px] font-medium tracking-wider text-zinc-400 uppercase">
                Live Competitive Arcade
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1 ml-3 pl-4 border-l border-white/10" aria-label="Main Navigation">
            <Link to="/" onClick={() => sound.click()} className={navLinkClass(isHome && activeFilter === 'all')}>
              Discover
            </Link>
            <Link
              to="/?category=solo"
              onClick={() => sound.click()}
              className={navLinkClass(isHome && activeFilter === 'solo')}
            >
              Solo Games
            </Link>
            <Link
              to="/?category=multiplayer"
              onClick={() => sound.click()}
              className={navLinkClass(isHome && activeFilter === 'multiplayer')}
            >
              Multiplayer
            </Link>
            <Link
              to="/records"
              onClick={() => sound.click()}
              className={`${navLinkClass(isRecords)} inline-flex items-center gap-1.5`}
            >
              <Trophy className="h-3.5 w-3.5 text-[#a3ff12]" />
              Records
            </Link>
          </nav>
        </div>

        {/* Right Side: Relocated CyberBlitz Organizer Badge + Controls */}
        <div className="flex items-center gap-2.5">
          {/* CyberBlitz Organizer Logo relocated to right-side host badge */}
          <div
            className="hidden sm:flex items-center gap-2 rounded border border-white/10 bg-[#141720] px-2.5 py-1"
            title={`Organized by ${BRANDING.organizerName}`}
          >
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Hosted by
            </span>
            <div className="flex h-7 items-center justify-center rounded-sm bg-white px-1 py-0.5">
              <img
                src={BRANDING.logoPath}
                alt={BRANDING.logoAlt}
                className="h-6 w-auto object-contain"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
            title={muted ? 'Unmute Sound' : 'Mute Sound'}
            className="flex h-9 w-9 items-center justify-center rounded border border-white/10 bg-[#151820] text-zinc-300 transition-colors hover:border-white/25 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {fullscreenSupported && (
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              className="flex h-9 w-9 items-center justify-center rounded border border-white/10 bg-[#151820] text-zinc-300 transition-colors hover:border-white/25 hover:text-white cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile/small-laptop secondary nav */}
      <div className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-white/5 px-4 py-1.5">
        <Link to="/" className={navLinkClass(isHome && activeFilter === 'all')}>
          Discover
        </Link>
        <Link to="/?category=solo" className={navLinkClass(isHome && activeFilter === 'solo')}>
          Solo Games
        </Link>
        <Link to="/?category=multiplayer" className={navLinkClass(isHome && activeFilter === 'multiplayer')}>
          Multiplayer
        </Link>
        <Link to="/records" className={navLinkClass(isRecords)}>
          Records
        </Link>
      </div>
    </header>
  );
};
