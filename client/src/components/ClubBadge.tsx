import React, { useEffect, useState } from 'react';
import { ClubPreset, resolveClubCrestUrl } from '@faa/shared';

interface ClubBadgeProps {
  club: ClubPreset;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[9px] p-0.5 rounded-md',
  sm: 'w-8 h-8 text-[10px] p-1 rounded-lg',
  md: 'w-11 h-11 text-xs p-1.5 rounded-xl',
  lg: 'w-14 h-14 text-sm p-2 rounded-2xl',
};

const INLINE_SIZE_MAP = {
  xs: 'w-4 h-4 p-[1px] rounded',
  sm: 'w-5 h-5 p-0.5 rounded',
  md: 'w-6 h-6 p-0.5 rounded-md',
};

export const ClubBadge = React.memo(function ClubBadge({ club, size = 'md' }: ClubBadgeProps) {
  const crestUrl = resolveClubCrestUrl(club.name, club);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [crestUrl]);

  if (crestUrl && !failed) {
    return (
      <div
        className={`${SIZE_MAP[size]} relative inline-flex shrink-0 items-center justify-center bg-[#F8FAFC]/95 ring-1 ring-white/25 shadow-sm select-none overflow-hidden`}
        title={club.logoSource ? `${club.name} — ${club.logoSource}` : club.name}
      >
        <img
          src={crestUrl}
          alt={club.name}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${SIZE_MAP[size]} relative inline-flex shrink-0 items-center justify-center select-none`}
      title={club.name}
    >
      <svg viewBox="0 0 48 54" className="w-full h-full drop-shadow">
        <path
          d="M24 2 L44 10 V26 C44 38 35 47 24 52 C13 47 4 38 4 26 V10 Z"
          fill={club.secondaryColor}
          stroke={club.accentColor}
          strokeWidth="2.5"
        />
        <path
          d="M24 6 L40 12.5 V25.5 C40 35.5 32.5 43 24 47.5 Z"
          fill={club.primaryColor}
          fillOpacity="0.22"
        />
      </svg>
      <span
        className="absolute font-display font-extrabold tracking-tight"
        style={{ color: club.primaryColor === '#111827' ? '#F8FAFC' : club.primaryColor }}
      >
        {club.shortCode}
      </span>
    </div>
  );
});

export const ClubCrestInline = React.memo(function ClubCrestInline({
  clubName,
  size = 'xs',
}: {
  clubName: string;
  size?: 'xs' | 'sm' | 'md';
}) {
  const crestUrl = resolveClubCrestUrl(clubName);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [crestUrl]);

  if (!crestUrl || failed) {
    return null;
  }

  return (
    <span
      className={`${INLINE_SIZE_MAP[size]} inline-flex shrink-0 items-center justify-center bg-[#F8FAFC]/95 ring-1 ring-white/20 overflow-hidden`}
      title={clubName}
    >
      <img
        src={crestUrl}
        alt={clubName}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="h-full w-full object-contain"
      />
    </span>
  );
});
