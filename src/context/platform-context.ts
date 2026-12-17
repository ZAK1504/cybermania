import { createContext, useContext } from 'react';

export interface PlatformContextValue {
  muted: boolean;
  toggleMute: () => void;
  eventMode: boolean;
  setEventMode: (enabled: boolean) => void;
  eventSeed: number;
  regenerateEventSeed: () => void;
  lastNickname: string;
  setLastNickname: (name: string) => void;
  altP2Controls: boolean;
  toggleAltP2Controls: () => void;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  toggleFullscreen: (targetEl?: HTMLElement | null) => void;
  reducedMotion: boolean;
}

export const PlatformContext = createContext<PlatformContextValue | null>(null);

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}
