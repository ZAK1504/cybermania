import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import type { GameDefinition } from '../config/games';
import { usePlatform } from '../context/platform-context';
import { addRecord, getPersonalBest, loadRecords } from '../lib/records';
import { sound } from '../lib/audio';
import type { GamePhase, ResultStat } from '../components/GameShell';

interface UseGameLifecycleOptions {
  game: GameDefinition;
  useCountdown?: boolean;
  isTimedEventSensitive?: boolean;
  onStartPlay: () => void;
  onResetState: () => void;
}

export function useGameLifecycle({
  game,
  useCountdown = true,
  isTimedEventSensitive = true,
  onStartPlay,
  onResetState,
}: UseGameLifecycleOptions) {
  const { eventMode, lastNickname, setLastNickname } = usePlatform();

  const [selectedModeId, setSelectedModeId] = useState<string>(
    () => game.modes[0]?.id ?? 'default',
  );

  const [phase, setPhase] = useState<GamePhase>('start');
  const [countdownValue, setCountdownValue] = useState(3);
  const [nickname, setNicknameState] = useState(lastNickname);
  const [isNewBest, setIsNewBest] = useState(false);
  const [resultHeadline, setResultHeadline] = useState('MATCH COMPLETE');
  const [resultSubline, setResultSubline] = useState<string | undefined>(undefined);
  const [resultStats, setResultStats] = useState<ResultStat[]>([]);
  const [bestVersion, setBestVersion] = useState(0);

  const countdownTimerRef = useRef<number | null>(null);
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;

  const setNickname = useCallback(
    (name: string) => {
      setNicknameState(name);
      setLastNickname(name);
    },
    [setLastNickname],
  );

  const clearCountdown = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  const beginCountdownOrPlay = useCallback(() => {
    clearCountdown();
    onResetState();
    setIsNewBest(false);

    if (!useCountdown) {
      setPhase('playing');
      onStartPlay();
      return;
    }

    setCountdownValue(3);
    setPhase('countdown');
    sound.countdown(false);

    let val = 3;
    countdownTimerRef.current = window.setInterval(() => {
      val -= 1;
      if (val > 0) {
        setCountdownValue(val);
        sound.countdown(false);
      } else {
        clearCountdown();
        setCountdownValue(0);
        sound.countdown(true);
        setPhase('playing');
        onStartPlay();
      }
    }, 650);
  }, [clearCountdown, onResetState, onStartPlay, useCountdown]);

  const handleRestart = useCallback(() => {
    sound.click();
    beginCountdownOrPlay();
  }, [beginCountdownOrPlay]);

  const handlePauseToggle = useCallback(() => {
    if (phaseRef.current === 'playing') {
      sound.click();
      setPhase('paused');
    } else if (phaseRef.current === 'paused') {
      sound.click();
      setPhase('playing');
    }
  }, []);

  const handleNextParticipant = useCallback(() => {
    clearCountdown();
    onResetState();
    setNicknameState('');
    setLastNickname('');
    setIsNewBest(false);
    setPhase('start');
  }, [clearCountdown, onResetState, setLastNickname]);

  const recordMatchResult = useCallback(
    (params: {
      scoreValue: number;
      scoreDisplay: string;
      accuracy?: number;
      meta?: string;
      headline: string;
      subline?: string;
      stats: ResultStat[];
      saveToRecords?: boolean;
    }) => {
      const modeLabel =
        game.modes.find((m) => m.id === selectedModeId)?.label ?? game.subtitle;

      let newBest = false;
      if (params.saveToRecords !== false) {
        const res = addRecord({
          gameId: game.id,
          gameTitle: game.title,
          modeId: selectedModeId,
          modeLabel,
          nickname: nickname.trim() || 'Player',
          scoreValue: params.scoreValue,
          scoreDisplay: params.scoreDisplay,
          scoreKind: game.scoreKind,
          accuracy: params.accuracy,
          meta: params.meta,
          eventMode,
        });
        newBest = res.isNewBest;
        setBestVersion((v) => v + 1);
      }

      setIsNewBest(newBest);
      setResultHeadline(params.headline);
      setResultSubline(params.subline);
      setResultStats(params.stats);
      setPhase('gameover');
    },
    [eventMode, game, nickname, selectedModeId],
  );

  // Auto-pause or invalidate on tab hidden (prevents switching tabs mid-timed run)
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && (phaseRef.current === 'playing' || phaseRef.current === 'countdown')) {
        clearCountdown();
        if (isTimedEventSensitive) {
          setPhase('interrupted');
        } else {
          setPhase('paused');
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [clearCountdown, isTimedEventSensitive]);

  useEffect(() => () => clearCountdown(), [clearCountdown]);

  const personalBest = useMemo(() => {
    void bestVersion;
    const records = loadRecords();
    return getPersonalBest(records, game.id, selectedModeId, game.scoreKind);
  }, [bestVersion, game.id, game.scoreKind, selectedModeId]);

  return {
    phase,
    setPhase,
    phaseRef,
    countdownValue,
    selectedModeId,
    setSelectedModeId,
    nickname,
    setNickname,
    isNewBest,
    resultHeadline,
    resultSubline,
    resultStats,
    personalBestDisplay: personalBest?.scoreDisplay ?? null,
    beginCountdownOrPlay,
    handleRestart,
    handlePauseToggle,
    handleNextParticipant,
    recordMatchResult,
  };
}
