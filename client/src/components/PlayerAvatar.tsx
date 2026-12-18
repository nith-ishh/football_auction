import React, { useEffect, useState } from 'react';
import { PlayerDTO } from '@faa/shared';

interface PlayerAvatarProps {
  player: Pick<PlayerDTO, 'name' | 'photoUrl' | 'photoAttribution' | 'photoSource'>;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'card';
  priority?: boolean;
  rounded?: 'full' | 'xl' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PlayerAvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-16 w-16 text-base',
  card: 'w-24 h-24 text-lg',
};

const ROUNDED_CLASSES: Record<NonNullable<PlayerAvatarProps['rounded']>, string> = {
  full: 'rounded-full',
  xl: 'rounded-xl',
  lg: 'rounded-lg',
};

export const PlayerAvatar = React.memo(function PlayerAvatar({
  player,
  size = 'sm',
  priority = false,
  rounded = 'lg',
  className = '',
}: PlayerAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [player.photoUrl]);

  const initials = player.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();

  const title = player.photoAttribution
    ? `${player.name} — ${player.photoAttribution}`
    : player.name;

  if (player.photoUrl && !failed) {
    return (
      <img
        src={player.photoUrl}
        alt={player.name}
        title={title}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} ${ROUNDED_CLASSES[rounded]} shrink-0 object-cover object-top border border-white/15 bg-[#0B121C] ${className}`}
      />
    );
  }

  return (
    <div
      title={player.name}
      className={`${SIZE_CLASSES[size]} ${ROUNDED_CLASSES[rounded]} relative shrink-0 flex flex-col items-center justify-center overflow-hidden border border-white/15 bg-[#080D14] text-[#CBD5E1] select-none ${className}`}
    >
      <svg viewBox="0 0 64 64" className="w-3/4 h-3/4 opacity-40">
        <circle cx="32" cy="20" r="11" fill="currentColor" />
        <path d="M12 56 C12 40 20 34 32 34 C44 34 52 40 52 56 Z" fill="currentColor" />
      </svg>
      {size !== 'xs' && (
        <span className="absolute bottom-0.5 font-display font-extrabold tracking-widest opacity-85 text-[9px]">
          {initials}
        </span>
      )}
    </div>
  );
});
