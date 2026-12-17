import React from 'react';
import { Link } from 'react-router-dom';
import { Play } from 'lucide-react';
import type { GameDefinition } from '../config/games';
import { sound } from '../lib/audio';

interface GameCardProps {
  game: GameDefinition;
}

export const GameCard: React.FC<GameCardProps> = ({ game }) => {
  // Non-interactive showcase cards for Dedicated Gaming Rooms (Fortnite & Valorant)
  if (!game.interactive) {
    return (
      <article
        className="select-none cursor-default"
        data-game-id={game.id}
        data-interactive="false"
      >
        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-md bg-[#13151b] ring-1 ring-white/10">
          <img
            src={game.coverImage}
            alt={game.title}
            loading="eager"
            draggable={false}
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/65 to-transparent" />
        </div>
        <div className="mt-2.5 px-0.5">
          <h3 className="font-heading text-sm font-bold tracking-wide text-white uppercase">
            {game.title}
          </h3>
          <p className="mt-0.5 text-xs font-medium text-zinc-400">
            Dedicated Gaming Room
          </p>
        </div>
      </article>
    );
  }

  // Interactive playable browser game cards
  return (
    <Link
      to={`/play/${game.slug}`}
      onClick={() => {
        sound.unlock();
        sound.click();
      }}
      data-game-id={game.id}
      data-interactive="true"
      className="group block rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#a3ff12] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0c0f]"
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-md bg-[#13151b] ring-1 ring-white/10 transition-all duration-200 group-hover:-translate-y-1 group-hover:ring-white/30 group-focus-visible:-translate-y-1 group-focus-visible:ring-[#a3ff12]">
        <img
          src={game.coverImage}
          alt={game.title}
          loading="lazy"
          draggable={false}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04] group-focus-visible:scale-[1.04]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-60 transition-opacity duration-200 group-hover:opacity-90" />

        {/* Play indicator revealed on hover / keyboard focus */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between opacity-0 translate-y-1.5 transition-all duration-200 group-hover:opacity-100 group-hover:translate-y-0 group-focus-visible:opacity-100 group-focus-visible:translate-y-0">
          <span className="inline-flex items-center gap-1.5 rounded bg-[#a3ff12] px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-[#0b0c0f] shadow">
            <Play className="h-3 w-3 fill-current" />
            Play
          </span>
          <span className="rounded bg-black/80 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-200">
            {game.players}
          </span>
        </div>
      </div>

      <div className="mt-2.5 px-0.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-heading text-sm font-bold tracking-wide text-white uppercase transition-colors group-hover:text-[#a3ff12]">
            {game.title}
          </h3>
        </div>
        <p className="mt-0.5 text-xs text-zinc-400">
          {game.genre} <span className="mx-1 text-zinc-600">·</span> {game.players}
        </p>
      </div>
    </Link>
  );
};
