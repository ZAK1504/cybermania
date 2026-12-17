import React, { useEffect, useState, useCallback } from 'react';
import { sound } from '../lib/audio';
import { loadConfig, saveConfig, type PlatformConfig } from '../lib/records';
import { randomSeed } from '../lib/prng';
import { PlatformContext } from './platform-context';

export const PlatformProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<PlatformConfig>(() => {
    const loaded = loadConfig();
    sound.setMuted(loaded.muted);
    return loaded;
  });

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  const fullscreenSupported =
    typeof document !== 'undefined' && Boolean(document.fullscreenEnabled);

  useEffect(() => {
    saveConfig(config);
    sound.setMuted(config.muted);
  }, [config]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const toggleMute = useCallback(() => {
    setConfig((prev) => {
      const next = !prev.muted;
      sound.setMuted(next);
      if (!next) {
        sound.unlock();
        sound.click();
      }
      return { ...prev, muted: next };
    });
  }, []);

  const setEventMode = useCallback((enabled: boolean) => {
    sound.unlock();
    sound.click();
    setConfig((prev) => ({ ...prev, eventMode: enabled }));
  }, []);

  const regenerateEventSeed = useCallback(() => {
    sound.click();
    setConfig((prev) => ({ ...prev, eventSeed: randomSeed() }));
  }, []);

  const setLastNickname = useCallback((name: string) => {
    setConfig((prev) => ({ ...prev, lastNickname: name.slice(0, 24) }));
  }, []);

  const toggleAltP2Controls = useCallback(() => {
    sound.click();
    setConfig((prev) => ({ ...prev, altP2Controls: !prev.altP2Controls }));
  }, []);

  const toggleFullscreen = useCallback(async (targetEl?: HTMLElement | null) => {
    try {
      if (!document.fullscreenEnabled) return;
      if (!document.fullscreenElement) {
        const el = targetEl ?? document.documentElement;
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in headless/sandboxed environments
    }
  }, []);

  return (
    <PlatformContext.Provider
      value={{
        muted: config.muted,
        toggleMute,
        eventMode: config.eventMode,
        setEventMode,
        eventSeed: config.eventSeed,
        regenerateEventSeed,
        lastNickname: config.lastNickname,
        setLastNickname,
        altP2Controls: config.altP2Controls,
        toggleAltP2Controls,
        isFullscreen,
        fullscreenSupported,
        toggleFullscreen,
        reducedMotion,
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
};
