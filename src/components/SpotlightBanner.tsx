import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Play, MapPin } from 'lucide-react';
import { GAMES } from '../config/games';
import { usePlatform } from '../context/platform-context';
import { sound } from '../lib/audio';

export const SpotlightBanner: React.FC = () => {
  const { reducedMotion } = usePlatform();
  // Showcase all 10 titles starting with FORTNITE & VALORANT, followed by all 8 browser games
  const featuredList = GAMES;
  const [index, setIndex] = useState(0);
  const [pausedHover, setPausedHover] = useState(false);

  useEffect(() => {
    if (reducedMotion || pausedHover) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % featuredList.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [featuredList.length, pausedHover, reducedMotion]);

  const active = featuredList[index] ?? featuredList[0];
  if (!active) return null;

  return (
    <section
      aria-label="Featured Competition"
      onMouseEnter={() => setPausedHover(true)}
      onMouseLeave={() => setPausedHover(false)}
      className="relative mb-5 overflow-hidden rounded-lg border border-white/10 bg-[#0d0f14]"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px]">
        {/* Main Hero Banner Artwork */}
        <div className="relative flex min-h-[210px] sm:min-h-[236px] items-end overflow-hidden p-5 sm:p-6">
          <img
            key={active.id}
            src={active.bannerImage}
            alt={`${active.title} banner`}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-300"
          />
          {/* Left-weighted text protection gradient keeping right artwork vivid and crisp */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0b0c0f]/95 via-[#0b0c0f]/60 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0b0c0f]/80 to-transparent" />

          <div className="relative z-10 flex w-full flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-md rounded-md bg-black/25 px-0 py-0.5 backdrop-blur-[1px]">
              <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-widest">
                <span className="text-[#a3ff12]">
                  {active.interactive ? 'CYBERMANIA LIVE ARENA' : 'ON-SITE VENUE ROOM'}
                </span>
                <span className="text-zinc-500">/</span>
                <span className="text-zinc-200">{active.genre}</span>
                <span className="text-zinc-500">/</span>
                <span className="text-zinc-200">{active.players}</span>
              </div>
              <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-wide text-white uppercase leading-none drop-shadow">
                {active.title}
              </h1>
              <p className="mt-1.5 text-sm text-zinc-200 line-clamp-2 drop-shadow">
                {active.brief}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              {active.interactive ? (
                <Link
                  to={`/play/${active.slug}`}
                  onClick={() => {
                    sound.unlock();
                    sound.click();
                  }}
                  className="inline-flex items-center gap-2 rounded bg-[#a3ff12] px-5 py-2.5 text-sm font-bold uppercase tracking-wider text-[#0b0c0f] shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Launch Match
                </Link>
              ) : (
                <div className="inline-flex items-center gap-2 rounded border border-white/25 bg-black/75 px-4 py-2 text-xs font-bold uppercase tracking-wider text-zinc-100 backdrop-blur-sm">
                  <MapPin className="h-3.5 w-3.5 text-[#a3ff12]" />
                  Dedicated Gaming Room
                </div>
              )}
            </div>
          </div>
        </div>

        {/* All-10 Compact Spotlight Switcher Grid (Fortnite & Valorant first) */}
        <div className="hidden lg:grid grid-cols-2 gap-1.5 border-l border-white/10 bg-[#0f1116] p-2 content-center">
          {featuredList.map((item, idx) => {
            const selected = idx === index;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  sound.click();
                  setIndex(idx);
                }}
                className={`flex items-center gap-2 rounded px-2 py-1.5 text-left transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#202532] text-white ring-1 ring-[#a3ff12]/60'
                    : 'bg-[#14171f]/60 text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
                }`}
              >
                <img
                  src={item.coverImage}
                  alt={item.title}
                  className="h-8 w-6 shrink-0 rounded-sm object-cover ring-1 ring-white/10"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-heading text-[11px] font-bold tracking-wider uppercase">
                    {item.title}
                  </div>
                  <div className="truncate text-[10px] text-zinc-400">
                    {item.interactive ? item.duration : 'Venue Room'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
