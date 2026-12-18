import React, { useEffect, useRef, useState } from 'react';
import { AuctionState } from '@faa/shared';
import { soundManager } from '../utils/sound';

interface AuctionCountdownTimerProps {
  state: AuctionState;
  deadlineEpochMs: number | null;
  remainingMsWhenPaused: number | null;
  totalSec: number;
  extensionsUsed: number;
  serverOffsetMs: number;
  isMuted: boolean;
}

function computeRemaining(
  state: AuctionState,
  deadlineEpochMs: number | null,
  remainingMsWhenPaused: number | null,
  totalSec: number,
  nowMs: number,
  serverOffsetMs: number
) {
  if (state === 'PAUSED' && remainingMsWhenPaused !== null) {
    const rem = Math.max(0, remainingMsWhenPaused / 1000);
    return { remainingSec: rem, pct: Math.min(100, (rem / Math.max(1, totalSec)) * 100) };
  }
  if (!deadlineEpochMs || state !== 'BIDDING_OPEN') {
    return { remainingSec: totalSec, pct: 100 };
  }
  const remMs = Math.max(0, deadlineEpochMs - (nowMs + serverOffsetMs));
  const remSec = remMs / 1000;
  return { remainingSec: remSec, pct: Math.min(100, (remSec / Math.max(1, totalSec)) * 100) };
}

/**
 * Isolated countdown ring + tick sound controller so high-frequency timer updates
 * do not trigger full-page RoomPage re-renders.
 */
export const AuctionCountdownTimer = React.memo(function AuctionCountdownTimer({
  state,
  deadlineEpochMs,
  remainingMsWhenPaused,
  totalSec,
  extensionsUsed,
  serverOffsetMs,
  isMuted,
}: AuctionCountdownTimerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const lastTickSecRef = useRef<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    if (state !== 'BIDDING_OPEN') return;
    const t = setInterval(() => setNowMs(Date.now()), 80);
    return () => clearInterval(t);
  }, [state, deadlineEpochMs]);

  const { remainingSec, pct } = computeRemaining(
    state,
    deadlineEpochMs,
    remainingMsWhenPaused,
    totalSec,
    nowMs,
    serverOffsetMs
  );
  const isFinal5 = state === 'BIDDING_OPEN' && remainingSec <= 5;

  useEffect(() => {
    if (state !== 'BIDDING_OPEN') {
      lastTickSecRef.current = null;
      return;
    }
    const whole = Math.ceil(remainingSec);
    if (whole > 0 && whole <= 5 && lastTickSecRef.current !== whole) {
      lastTickSecRef.current = whole;
      soundManager.playTick(isMuted);
    }
  }, [remainingSec, state, isMuted]);

  return (
    <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
      <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
        <circle
          cx="40"
          cy="40"
          r="34"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="6"
          fill="none"
        />
        <circle
          cx="40"
          cy="40"
          r="34"
          stroke={isFinal5 ? '#EF4444' : '#00E676'}
          strokeWidth="6"
          strokeLinecap="round"
          fill="none"
          strokeDasharray={2 * Math.PI * 34}
          strokeDashoffset={2 * Math.PI * 34 * (1 - Math.max(0, Math.min(1, pct / 100)))}
          className="transition-all duration-100"
        />
      </svg>
      <div className="absolute text-center">
        <div
          className={`font-display text-2xl font-extrabold tabular-nums leading-none ${
            isFinal5 ? 'text-[#EF4444]' : 'text-[#F8FAFC]'
          }`}
        >
          {state === 'PLAYER_REVEAL'
            ? 'WAIT'
            : state === 'PAUSED'
              ? 'PAUSE'
              : `${Math.ceil(remainingSec)}s`}
        </div>
        {extensionsUsed > 0 && (
          <div className="text-[9px] font-bold text-[#FFD700]">+{extensionsUsed} EXT</div>
        )}
      </div>
    </div>
  );
});

export const CompactCountdownText = React.memo(function CompactCountdownText({
  state,
  deadlineEpochMs,
  remainingMsWhenPaused,
  totalSec,
  serverOffsetMs,
}: Omit<AuctionCountdownTimerProps, 'extensionsUsed' | 'isMuted'>) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    setNowMs(Date.now());
    if (state !== 'BIDDING_OPEN') return;
    const t = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(t);
  }, [state, deadlineEpochMs]);

  const { remainingSec } = computeRemaining(
    state,
    deadlineEpochMs,
    remainingMsWhenPaused,
    totalSec,
    nowMs,
    serverOffsetMs
  );
  const isFinal5 = state === 'BIDDING_OPEN' && remainingSec <= 5;

  return (
    <span className={isFinal5 ? 'text-[#EF4444] font-bold tabular-nums' : 'text-[#00E676] font-bold tabular-nums'}>
      {state === 'BIDDING_OPEN' ? `${Math.ceil(remainingSec)}s` : state}
    </span>
  );
});
