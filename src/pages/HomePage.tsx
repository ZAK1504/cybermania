import React, { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { GAMES, type GameCategory } from '../config/games';
import { BRANDING } from '../config/branding';
import { Header } from '../components/Header';
import { SpotlightBanner } from '../components/SpotlightBanner';
import { GameCard } from '../components/GameCard';
import { sound } from '../lib/audio';

type FilterValue = 'all' | GameCategory;

const FILTERS: { id: FilterValue; label: string }[] = [
  { id: 'all', label: 'All Games' },
  { id: 'solo', label: 'Single Player' },
  { id: 'multiplayer', label: 'Local Multiplayer' },
  { id: 'room', label: 'Dedicated Gaming Rooms' },
];

export const HomePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawCategory = searchParams.get('category');
  const activeFilter: FilterValue =
    rawCategory === 'solo' || rawCategory === 'multiplayer' || rawCategory === 'room'
      ? rawCategory
      : 'all';

  const filteredGames = useMemo(() => {
    if (activeFilter === 'all') return GAMES;
    return GAMES.filter((g) => g.category === activeFilter);
  }, [activeFilter]);

  const setFilter = (val: FilterValue) => {
    sound.click();
    if (val === 'all') {
      setSearchParams({});
    } else {
      setSearchParams({ category: val });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0b0c0f]">
      <Header />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8">
        <SpotlightBanner />

        {/* Catalog Toolbar & Category Filters */}
        <section aria-label="Game Catalog">
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-baseline gap-3">
              <h2 className="font-display text-2xl font-bold tracking-wider text-white uppercase">
                Arena Lineup
              </h2>
              <span className="font-mono-tech text-xs text-zinc-400">
                {filteredGames.length} {filteredGames.length === 1 ? 'Title' : 'Titles'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Game category filters">
              {FILTERS.map((f) => {
                const active = activeFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(f.id)}
                    className={`rounded px-3 py-1.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-[#0b0c0f]'
                        : 'bg-[#141720] text-zinc-300 ring-1 ring-white/10 hover:bg-[#1c202c] hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5-column desktop Epic-style storefront grid (10 items = 2 clean full rows on 1366/1920) */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {filteredGames.map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </div>
        </section>
      </main>

      <footer className="mt-10 border-t border-white/10 bg-[#0d0f14] py-4">
        <div className="mx-auto flex max-w-[1440px] flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 text-xs text-zinc-500">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 items-center justify-center rounded-sm bg-white px-1 py-0.5">
              <img
                src={BRANDING.logoPath}
                alt={BRANDING.logoAlt}
                className="h-6 w-auto object-contain"
              />
            </div>
            <span>
              <strong className="font-heading text-zinc-300">{BRANDING.platformName}</strong> · Organized by{' '}
              <strong className="text-zinc-300">{BRANDING.organizerName}</strong> · {BRANDING.eventDate}
            </span>
          </div>
          <span>Local competitive arcade platform · All browser games launch directly without accounts</span>
        </div>
      </footer>
    </div>
  );
};
