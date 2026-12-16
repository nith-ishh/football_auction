import { ClubPreset } from '@faa/shared';

interface ClubBadgeProps {
  club: ClubPreset;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[9px]',
  sm: 'w-8 h-8 text-[10px]',
  md: 'w-11 h-11 text-xs',
  lg: 'w-14 h-14 text-sm',
};

export function ClubBadge({ club, size = 'md' }: ClubBadgeProps) {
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
}
