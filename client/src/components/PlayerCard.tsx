import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { BarChart3 } from 'lucide-react';
import { CardTier, PlayerDTO } from '@faa/shared';
import { useApp } from '../context/AppContext';
import { PlayerAvatar } from './PlayerAvatar';
import { ClubCrestInline } from './ClubBadge';

interface PlayerCardProps {
  player: PlayerDTO;
  size?: 'compact' | 'md' | 'hero';
  interactive?: boolean;
  priority?: boolean;
  onClick?: () => void;
  onInspectStats?: () => void;
}

const TIER_STYLES: Record<
  CardTier,
  {
    bg: string;
    border: string;
    text: string;
    muted: string;
    accent: string;
    label: string;
    badgeBg: string;
  }
> = {
  CLASSIC_ICON: {
    bg: 'bg-gradient-to-b from-[#FAF8F2] via-[#EFEAD8] to-[#DCD2B2]',
    border: 'border-[#D4AF37]',
    text: 'text-[#1E1B14]',
    muted: 'text-[#5C5138]',
    accent: '#B8860B',
    label: 'CLASSIC ICON',
    badgeBg: 'bg-[#1E1B14] text-[#FFD700]',
  },
  PRIME_LEGEND: {
    bg: 'bg-gradient-to-b from-[#171A21] via-[#0F1218] to-[#1D1A12]',
    border: 'border-[#FFD700]',
    text: 'text-[#F8FAFC]',
    muted: 'text-[#D4AF37]',
    accent: '#FFD700',
    label: 'PRIME LEGEND',
    badgeBg: 'bg-[#FFD700] text-[#080D14]',
  },
  ELITE_PLAYER: {
    bg: 'bg-gradient-to-b from-[#2E1049] via-[#1C1132] to-[#140C24]',
    border: 'border-[#C084FC]',
    text: 'text-[#F8FAFC]',
    muted: 'text-[#E9D5FF]',
    accent: '#FFD700',
    label: 'ELITE',
    badgeBg: 'bg-[#FFD700] text-[#1C1132]',
  },
  MODERN_STAR: {
    bg: 'bg-gradient-to-b from-[#42320B] via-[#271F09] to-[#141108]',
    border: 'border-[#EAB308]',
    text: 'text-[#FEF9C3]',
    muted: 'text-[#FDE047]',
    accent: '#FACC15',
    label: 'GOLD STAR',
    badgeBg: 'bg-[#FACC15] text-[#141108]',
  },
  EMERGING_TALENT: {
    bg: 'bg-gradient-to-b from-[#0F294A] via-[#13213C] to-[#0D1628]',
    border: 'border-[#38BDF8]',
    text: 'text-[#F8FAFC]',
    muted: 'text-[#93C5FD]',
    accent: '#38BDF8',
    label: 'WONDERKID',
    badgeBg: 'bg-[#38BDF8] text-[#080D14]',
  },
  STANDARD_PLAYER: {
    bg: 'bg-gradient-to-b from-[#2B3544] via-[#1E2633] to-[#151B24]',
    border: 'border-[#94A3B8]',
    text: 'text-[#F8FAFC]',
    muted: 'text-[#CBD5E1]',
    accent: '#CBD5E1',
    label: 'SILVER',
    badgeBg: 'bg-[#CBD5E1] text-[#0F172A]',
  },
  BUDGET_PLAYER: {
    bg: 'bg-gradient-to-b from-[#3E2719] via-[#2A1B12] to-[#1B120C]',
    border: 'border-[#CD7F32]',
    text: 'text-[#FDE6D4]',
    muted: 'text-[#D6A682]',
    accent: '#CD7F32',
    label: 'BRONZE',
    badgeBg: 'bg-[#CD7F32] text-[#1B120C]',
  },
};

function nationFlagEmoji(code: string): string {
  if (!code || code.length < 2) return '🌍';
  if (code.startsWith('GB-')) return '🇬🇧';
  const cc = code.slice(0, 2).toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return '🌍';
  return String.fromCodePoint(...[...cc].map((c) => 127397 + c.charCodeAt(0)));
}

export const PlayerCard = React.memo(function PlayerCard({
  player,
  size = 'md',
  interactive = true,
  priority = false,
  onClick,
  onInspectStats,
}: PlayerCardProps) {
  const { reducedMotion } = useApp();
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const theme = TIER_STYLES[player.cardTier] ?? TIER_STYLES.MODERN_STAR;
  const isGK = player.primaryPosition === 'GK';

  const stats = isGK
    ? [
        { k: 'DIV', v: player.attributes.gkDiving ?? player.attributes.pac },
        { k: 'HAN', v: player.attributes.gkHandling ?? player.attributes.sho },
        { k: 'KIC', v: player.attributes.gkKicking ?? player.attributes.pas },
        { k: 'REF', v: player.attributes.gkReflexes ?? player.attributes.dri },
        { k: 'SPD', v: player.attributes.gkSpeed ?? player.attributes.def },
        { k: 'POS', v: player.attributes.gkPositioning ?? player.attributes.phy },
      ]
    : [
        { k: 'PAC', v: player.attributes.pac },
        { k: 'SHO', v: player.attributes.sho },
        { k: 'PAS', v: player.attributes.pas },
        { k: 'DRI', v: player.attributes.dri },
        { k: 'DEF', v: player.attributes.def },
        { k: 'PHY', v: player.attributes.phy },
      ];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -py * 10, y: px * 10 });
  };

  const resetTilt = () => setTilt({ x: 0, y: 0 });

  const dimensions =
    size === 'hero'
      ? 'w-full max-w-[300px] p-4 rounded-2xl'
      : size === 'compact'
        ? 'w-full p-3 rounded-xl'
        : 'w-full max-w-[240px] p-3.5 rounded-xl';

  const initials = player.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3 }}
      onMouseMove={handleMouseMove}
      onMouseLeave={resetTilt}
      onClick={onClick}
      style={
        interactive && !reducedMotion
          ? {
              transform: `perspective(800px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
              transition: 'transform 150ms ease-out',
            }
          : undefined
      }
      className={`${dimensions} ${theme.bg} ${theme.border} ${theme.text} relative overflow-hidden border-2 shadow-2xl select-none ${
        onClick ? 'cursor-pointer hover:brightness-105' : ''
      }`}
    >
      {/* Subtle holographic sweep */}
      {!reducedMotion && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="card-holo-sweep absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        </div>
      )}

      {/* Top badge bar */}
      <div className="relative z-10 flex items-center justify-between gap-1 mb-2">
        <span className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase ${theme.badgeBg}`}>
          {theme.label}
        </span>
        <div className="flex items-center gap-1 min-w-0">
          <span className={`text-[10px] font-semibold tracking-wide truncate ${theme.muted}`}>
            {player.seasonLabel}
          </span>
          {onInspectStats && (
            <button
              type="button"
              title="Inspect full attributes"
              aria-label={`Inspect detailed stats for ${player.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onInspectStats();
              }}
              className="p-0.5 rounded bg-black/20 hover:bg-black/35 border border-current/20 transition cursor-pointer shrink-0"
            >
              <BarChart3 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Main Rating + Stylized Player Crest */}
      <div className="relative z-10 flex items-center gap-3">
        <div className="flex flex-col items-center shrink-0">
          <span className="font-display text-4xl font-extrabold leading-none tabular-nums">
            {player.ovr}
          </span>
          <span className="font-display text-sm font-bold tracking-wider uppercase mt-0.5">
            {player.primaryPosition}
          </span>
          <span className="text-lg leading-none mt-1" title={player.nationality}>
            {nationFlagEmoji(player.nationalityCode)}
          </span>
          <span className={`text-[9px] font-bold mt-0.5 ${theme.muted}`}>{player.nationalityCode}</span>
        </div>

        {/* Player Photo Emblem */}
        <div className="relative flex-1 flex items-center justify-center">
          <div
            className="w-24 h-24 rounded-full flex items-center justify-center border-2 relative overflow-hidden"
            style={{
              borderColor: theme.accent,
              background: 'radial-gradient(circle at 50% 35%, rgba(255,255,255,0.16), rgba(0,0,0,0.32))',
            }}
          >
            <PlayerAvatar
              player={player}
              size="card"
              rounded="full"
              priority={priority}
              className="border-0 bg-transparent"
            />
          </div>
        </div>
      </div>

      {/* Player Name & Club */}
      <div className="relative z-10 mt-2.5 border-t border-current/15 pt-2 text-center">
        <div className="font-display text-xl font-extrabold uppercase tracking-wide truncate">
          {player.name}
        </div>
        <div className={`mt-0.5 flex items-center justify-center gap-1.5 text-[11px] font-medium truncate ${theme.muted}`}>
          <ClubCrestInline clubName={player.club} size="xs" />
          <span className="truncate">
            {player.club} · {player.league}
          </span>
        </div>
      </div>

      {/* 6 Main Attributes with visual rating bars */}
      <div className="relative z-10 mt-2.5 grid grid-cols-3 gap-x-2 gap-y-1.5 border-t border-current/15 pt-2 text-xs">
        {stats.map((st) => {
          const barColor =
            st.v >= 88
              ? 'bg-emerald-500'
              : st.v >= 78
              ? 'bg-amber-500'
              : st.v >= 65
              ? 'bg-sky-500'
              : 'bg-current/40';
          return (
            <div key={st.k} className="px-1">
              <div className="flex items-center justify-between">
                <span className={`font-semibold text-[10px] ${theme.muted}`}>{st.k}</span>
                <span className="font-display font-extrabold text-sm tabular-nums">{st.v}</span>
              </div>
              <div className="mt-0.5 h-1 rounded-full bg-current/15 overflow-hidden">
                <div
                  className={`h-full rounded-full ${barColor}`}
                  style={{ width: `${Math.min(100, Math.max(4, st.v))}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer attribution & secondary positions */}
      <div className={`relative z-10 mt-2 pt-1.5 border-t border-current/10 flex items-center justify-between gap-1 text-[9px] ${theme.muted}`}>
        <span className="truncate max-w-[52%]">{player.ratingSource}</span>
        <span className="font-semibold shrink-0">
          {player.attributeStatus === 'ESTIMATED' ? 'EST · ' : 'VER · '}
          {player.secondaryPositions.length > 0
            ? player.secondaryPositions.slice(0, 2).join('/')
            : player.era.split(' ')[0]}
        </span>
      </div>
    </motion.div>
  );
});
