import React, { createContext, useContext, useEffect, useState } from 'react';
import { CurrencyDisplayMode, DEFAULT_USD_TO_INR_RATE, ExchangeRateInfo } from '@faa/shared';
import { apiFetch } from '../lib/api';

interface RoomSession {
  roomCode: string;
  sessionToken: string;
  participantId: string;
  displayName: string;
}

interface AppContextValue {
  currencyMode: CurrencyDisplayMode;
  setCurrencyMode: (mode: CurrencyDisplayMode) => void;
  exchangeRate: ExchangeRateInfo;
  eurToUsdRate: { rate: number; date: string; source: string; isFallback: boolean };
  refreshRates: () => Promise<void>;
  isMuted: boolean;
  setIsMuted: (v: boolean) => void;
  reducedMotion: boolean;
  setReducedMotion: (v: boolean) => void;
  getRoomSession: (code: string) => RoomSession | null;
  saveRoomSession: (session: RoomSession) => void;
  clearRoomSession: (code: string) => void;
  globalShortlistIds: string[];
  toggleGlobalShortlist: (playerId: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [currencyMode, setCurrencyModeState] = useState<CurrencyDisplayMode>(() => {
    return (localStorage.getItem('faa_currency_mode') as CurrencyDisplayMode) || 'BOTH';
  });
  const [isMuted, setIsMutedState] = useState<boolean>(() => {
    return localStorage.getItem('faa_muted') === 'true';
  });
  const [reducedMotion, setReducedMotionState] = useState<boolean>(() => {
    const saved = localStorage.getItem('faa_reduced_motion');
    if (saved !== null) return saved === 'true';
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });
  const [globalShortlistIds, setGlobalShortlistIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('faa_shortlist') || '[]');
    } catch {
      return [];
    }
  });

  const [exchangeRate, setExchangeRate] = useState<ExchangeRateInfo>({
    base: 'USD',
    quote: 'INR',
    rate: DEFAULT_USD_TO_INR_RATE,
    rateDate: new Date().toISOString().slice(0, 10),
    source: 'Initial Loading',
    isFallback: false,
    lockedAtStart: false,
  });

  const [eurToUsdRate, setEurToUsdRate] = useState({
    rate: 1.08,
    date: new Date().toISOString().slice(0, 10),
    source: 'Frankfurter API v2',
    isFallback: false,
  });

  const refreshRates = async () => {
    try {
      const data = await apiFetch<{ usdInr: ExchangeRateInfo; eurUsd: typeof eurToUsdRate }>('/api/currency');
      if (data.usdInr) setExchangeRate(data.usdInr);
      if (data.eurUsd) setEurToUsdRate(data.eurUsd);
    } catch {
      // Keep current fallback rate
    }
  };

  useEffect(() => {
    void refreshRates();
  }, []);

  const setCurrencyMode = (mode: CurrencyDisplayMode) => {
    setCurrencyModeState(mode);
    localStorage.setItem('faa_currency_mode', mode);
  };

  const setIsMuted = (v: boolean) => {
    setIsMutedState(v);
    localStorage.setItem('faa_muted', String(v));
  };

  const setReducedMotion = (v: boolean) => {
    setReducedMotionState(v);
    localStorage.setItem('faa_reduced_motion', String(v));
  };

  const getRoomSession = (code: string): RoomSession | null => {
    try {
      const raw = localStorage.getItem(`faa_session_${code.toUpperCase()}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const saveRoomSession = (session: RoomSession) => {
    localStorage.setItem(`faa_session_${session.roomCode.toUpperCase()}`, JSON.stringify(session));
  };

  const clearRoomSession = (code: string) => {
    localStorage.removeItem(`faa_session_${code.toUpperCase()}`);
  };

  const toggleGlobalShortlist = (playerId: string) => {
    setGlobalShortlistIds((prev) => {
      const next = prev.includes(playerId) ? prev.filter((id) => id !== playerId) : [...prev, playerId];
      localStorage.setItem('faa_shortlist', JSON.stringify(next));
      return next;
    });
  };

  return (
    <AppContext.Provider
      value={{
        currencyMode,
        setCurrencyMode,
        exchangeRate,
        eurToUsdRate,
        refreshRates,
        isMuted,
        setIsMuted,
        reducedMotion,
        setReducedMotion,
        getRoomSession,
        saveRoomSession,
        clearRoomSession,
        globalShortlistIds,
        toggleGlobalShortlist,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
