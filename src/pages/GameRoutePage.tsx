import React, { Suspense, lazy } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getGameBySlug } from '../config/games';
import { Header } from '../components/Header';

const SpectrumGame = lazy(() => import('../games/spectrum/SpectrumGame'));
const DeadshotGame = lazy(() => import('../games/deadshot/DeadshotGame'));
const LastAliveGame = lazy(() => import('../games/last-alive/LastAliveGame'));
const BrainlagGame = lazy(() => import('../games/brainlag/BrainlagGame'));
const OneMoreTryGame = lazy(() => import('../games/one-more-try/OneMoreTryGame'));
const SumoRushGame = lazy(() => import('../games/sumo-rush/SumoRushGame'));
const RicochetGame = lazy(() => import('../games/ricochet/RicochetGame'));
const OverdriveGame = lazy(() => import('../games/overdrive/OverdriveGame'));

const LoadingFallback: React.FC<{ title: string }> = ({ title }) => (
  <div className="flex min-h-screen flex-col items-center justify-center bg-[#0b0c0f] text-white">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#a3ff12] border-t-transparent" />
    <div className="mt-3 font-display text-xl tracking-widest uppercase text-zinc-300">
      Loading {title}…
    </div>
  </div>
);

export const GameRoutePage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const game = getGameBySlug(slug);

  if (!game) {
    return (
      <div className="min-h-screen flex flex-col bg-[#0b0c0f]">
        <Header />
        <main className="flex flex-1 flex-col items-center justify-center p-6 text-center">
          <h1 className="font-display text-5xl font-bold uppercase text-white">Game Not Found</h1>
          <p className="mt-2 text-sm text-zinc-400">
            The requested arena does not exist or is an on-site gaming room only.
          </p>
          <Link
            to="/"
            className="mt-5 rounded bg-[#a3ff12] px-5 py-2.5 text-sm font-bold uppercase tracking-wider text-[#0b0c0f]"
          >
            Return to CYBERMANIA
          </Link>
        </main>
      </div>
    );
  }

  return (
    <Suspense fallback={<LoadingFallback title={game.title} />}>
      {game.slug === 'spectrum' && <SpectrumGame game={game} />}
      {game.slug === 'deadshot' && <DeadshotGame game={game} />}
      {game.slug === 'last-alive' && <LastAliveGame game={game} />}
      {game.slug === 'brainlag' && <BrainlagGame game={game} />}
      {game.slug === 'one-more-try' && <OneMoreTryGame game={game} />}
      {game.slug === 'sumo-rush' && <SumoRushGame game={game} />}
      {game.slug === 'ricochet' && <RicochetGame game={game} />}
      {game.slug === 'overdrive' && <OverdriveGame game={game} />}
    </Suspense>
  );
};
