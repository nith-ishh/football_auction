import React, { useEffect } from 'react';
import {
  Activity,
  CheckCircle2,
  Info,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CurrencyDisplayMode,
  OutfieldSubAttributes,
  PlayerDTO,
  synthesizeSubAttributesFromMain,
} from '@faa/shared';
import { PlayerAvatar } from './PlayerAvatar';
import { MoneyDisplay } from './MoneyDisplay';

interface PlayerStatsModalProps {
  player: PlayerDTO | null;
  onClose: () => void;
  fxRate?: number;
  currencyMode?: CurrencyDisplayMode;
}

function getBarColor(val: number): string {
  if (val >= 90) return 'bg-emerald-400';
  if (val >= 82) return 'bg-[#00E676]';
  if (val >= 74) return 'bg-[#FFD700]';
  if (val >= 60) return 'bg-sky-400';
  return 'bg-slate-500';
}

function getNumColor(val: number): string {
  if (val >= 90) return 'text-emerald-300';
  if (val >= 82) return 'text-[#00E676]';
  if (val >= 74) return 'text-[#FFD700]';
  if (val >= 60) return 'text-slate-200';
  return 'text-slate-400';
}

const POSITION_PRIORITY: Record<string, string[]> = {
  GK: ['REF', 'DIV', 'POS', 'HAN', 'KIC', 'SPD'],
  CB: ['DEF', 'PHY', 'PAS'],
  LB: ['PAC', 'DEF', 'PAS'],
  RB: ['PAC', 'DEF', 'PAS'],
  LWB: ['PAC', 'DEF', 'PAS'],
  RWB: ['PAC', 'DEF', 'PAS'],
  CDM: ['DEF', 'PHY', 'PAS'],
  CM: ['PAS', 'DRI', 'PHY'],
  CAM: ['PAS', 'DRI', 'SHO'],
  LM: ['PAC', 'DRI', 'PAS'],
  RM: ['PAC', 'DRI', 'PAS'],
  LW: ['PAC', 'DRI', 'SHO'],
  RW: ['PAC', 'DRI', 'SHO'],
  CF: ['SHO', 'DRI', 'PAS'],
  ST: ['SHO', 'PAC', 'PHY'],
};

export const PlayerStatsModal: React.FC<PlayerStatsModalProps> = ({
  player,
  onClose,
  fxRate = 87,
  currencyMode = 'BOTH',
}) => {
  useEffect(() => {
    if (!player) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [player, onClose]);

  if (!player) return null;

  const isGK = player.primaryPosition === 'GK';
  const priorities = POSITION_PRIORITY[player.primaryPosition] || [];
  const isVerified = player.attributeStatus !== 'ESTIMATED';

  const resolvedSubs: OutfieldSubAttributes | null = isGK
    ? null
    : player.subAttributes ??
      synthesizeSubAttributesFromMain({
        id: player.id,
        primaryPosition: player.primaryPosition,
        ovr: player.ovr,
        pac: player.attributes.pac,
        sho: player.attributes.sho,
        pas: player.attributes.pas,
        dri: player.attributes.dri,
        def: player.attributes.def,
        phy: player.attributes.phy,
      });

  const outfieldGroups: Array<{
    title: string;
    mainCode: string;
    mainValue: number;
    items: Array<{ label: string; value: number }>;
  }> = resolvedSubs
    ? [
        {
          title: 'Pace',
          mainCode: 'PAC',
          mainValue: player.attributes.pac,
          items: [
            { label: 'Acceleration', value: resolvedSubs.acceleration },
            { label: 'Sprint Speed', value: resolvedSubs.sprintSpeed },
          ],
        },
        {
          title: 'Shooting',
          mainCode: 'SHO',
          mainValue: player.attributes.sho,
          items: [
            { label: 'Att. Positioning', value: resolvedSubs.attPositioning },
            { label: 'Finishing', value: resolvedSubs.finishing },
            { label: 'Shot Power', value: resolvedSubs.shotPower },
            { label: 'Long Shots', value: resolvedSubs.longShots },
            { label: 'Volleys', value: resolvedSubs.volleys },
            { label: 'Penalties', value: resolvedSubs.penalties },
          ],
        },
        {
          title: 'Passing',
          mainCode: 'PAS',
          mainValue: player.attributes.pas,
          items: [
            { label: 'Vision', value: resolvedSubs.vision },
            { label: 'Crossing', value: resolvedSubs.crossing },
            { label: 'FK Accuracy', value: resolvedSubs.fkAccuracy },
            { label: 'Short Passing', value: resolvedSubs.shortPassing },
            { label: 'Long Passing', value: resolvedSubs.longPassing },
            { label: 'Curve', value: resolvedSubs.curve },
          ],
        },
        {
          title: 'Dribbling',
          mainCode: 'DRI',
          mainValue: player.attributes.dri,
          items: [
            { label: 'Agility', value: resolvedSubs.agility },
            { label: 'Balance', value: resolvedSubs.balance },
            { label: 'Reactions', value: resolvedSubs.reactions },
            { label: 'Ball Control', value: resolvedSubs.ballControl },
            { label: 'Dribbling', value: resolvedSubs.dribblingStat },
            { label: 'Composure', value: resolvedSubs.composure },
          ],
        },
        {
          title: 'Defending',
          mainCode: 'DEF',
          mainValue: player.attributes.def,
          items: [
            { label: 'Interceptions', value: resolvedSubs.interceptions },
            { label: 'Heading Accuracy', value: resolvedSubs.headingAccuracy },
            { label: 'Def. Awareness', value: resolvedSubs.defAwareness },
            { label: 'Standing Tackle', value: resolvedSubs.standingTackle },
            { label: 'Sliding Tackle', value: resolvedSubs.slidingTackle },
          ],
        },
        {
          title: 'Physicality',
          mainCode: 'PHY',
          mainValue: player.attributes.phy,
          items: [
            { label: 'Jumping', value: resolvedSubs.jumping },
            { label: 'Stamina', value: resolvedSubs.stamina },
            { label: 'Strength', value: resolvedSubs.strength },
            { label: 'Aggression', value: resolvedSubs.aggression },
          ],
        },
      ]
    : [];

  const gkStats = [
    { code: 'DIV', label: 'Diving', value: player.attributes.gkDiving ?? player.attributes.pac },
    { code: 'HAN', label: 'Handling', value: player.attributes.gkHandling ?? player.attributes.sho },
    { code: 'KIC', label: 'Kicking', value: player.attributes.gkKicking ?? player.attributes.pas },
    { code: 'REF', label: 'Reflexes', value: player.attributes.gkReflexes ?? player.attributes.dri },
    { code: 'SPD', label: 'Speed', value: player.attributes.gkSpeed ?? 48 },
    { code: 'POS', label: 'Positioning', value: player.attributes.gkPositioning ?? player.attributes.phy },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${player.displayName} detailed attributes`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0D141F] border border-white/15 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-5 py-4 bg-[#111827]/95 backdrop-blur border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <PlayerAvatar
              player={player}
              size="lg"
              rounded="xl"
              className="shrink-0 border border-white/15 bg-[#080D14]"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-display text-xl sm:text-2xl font-bold text-white uppercase tracking-wide truncate">
                  {player.displayName}
                </span>
                <span className="px-2 py-0.5 rounded bg-[#00E676]/15 border border-[#00E676]/40 text-[#00E676] font-mono text-xs font-bold">
                  {player.ovr} OVR · {player.primaryPosition}
                </span>
                {player.secondaryPositions.length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-white/5 text-xs text-slate-300 font-mono">
                    Alt: {player.secondaryPositions.slice(0, 3).join(', ')}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 mt-1">
                <span>{player.nationality}</span>
                <span>·</span>
                <span>{player.club}</span>
                <span>·</span>
                <span>{player.seasonLabel}</span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${
                    isVerified
                      ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-300'
                      : 'bg-amber-500/10 border-amber-400/30 text-amber-300'
                  }`}
                >
                  {isVerified ? <CheckCircle2 className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
                  {isVerified ? 'Verified Attribute Profile' : 'Estimated Game Rating'}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close detailed statistics"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Quick bio + value row */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="rounded-xl bg-[#17212D] border border-white/10 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Base Price</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-[#FFD700]">
                <MoneyDisplay cents={player.basePriceCents} rateOverride={fxRate} modeOverride={currencyMode} inline />
              </div>
            </div>
            <div className="rounded-xl bg-[#17212D] border border-white/10 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Weak Foot</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-white">
                {player.weakFoot ?? 4} ★
              </div>
            </div>
            <div className="rounded-xl bg-[#17212D] border border-white/10 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Skill Moves</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-white">
                {player.skillMoves ?? 3} ★
              </div>
            </div>
            <div className="rounded-xl bg-[#17212D] border border-white/10 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Preferred Foot</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-white">
                {player.preferredFoot || 'Right'}
              </div>
            </div>
            <div className="rounded-xl bg-[#17212D] border border-white/10 p-3 col-span-2 sm:col-span-1">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Height</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-white">
                {player.heightCm ? `${player.heightCm} cm` : '—'}
              </div>
            </div>
          </div>

          {/* Playstyles & Career Summary */}
          {(player.playStyles.length > 0 || player.careerSummary) && (
            <div className="rounded-xl bg-[#111827] border border-white/10 p-3.5 space-y-2">
              {player.careerSummary && (
                <p className="text-xs text-slate-300 leading-relaxed">{player.careerSummary}</p>
              )}
              {player.playStyles.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {player.playStyles.map((style) => (
                    <span
                      key={style}
                      className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[11px] text-slate-200"
                    >
                      {style}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Attributes Grid */}
          {isGK ? (
            <div className="rounded-xl bg-[#17212D] border border-white/10 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-white mb-3">
                <ShieldCheck className="w-4 h-4 text-[#00E676]" />
                Goalkeeper Attribute Profile
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {gkStats.map((g) => {
                  const key = priorities.includes(g.code);
                  return (
                    <div
                      key={g.code}
                      className={`p-3 rounded-lg bg-[#0B111A] border ${
                        key ? 'border-[#00E676]/40' : 'border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs text-slate-300 font-medium">
                          {g.label} <span className="text-slate-500 font-mono">({g.code})</span>
                        </span>
                        <span className={`font-mono text-sm font-bold tabular-nums ${getNumColor(g.value)}`}>
                          {g.value}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${getBarColor(g.value)}`}
                          style={{ width: `${Math.min(100, Math.max(2, g.value))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {outfieldGroups.map((grp) => {
                const isPriority = priorities.includes(grp.mainCode);
                return (
                  <div
                    key={grp.title}
                    className={`rounded-xl p-3.5 bg-[#17212D] border ${
                      isPriority ? 'border-[#00E676]/45' : 'border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-white/10">
                      <div className="flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-[#00E676]" />
                        <span className="text-xs font-bold uppercase tracking-wider text-white">
                          {grp.title}
                        </span>
                        {isPriority && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#00E676]/15 text-[#00E676] font-semibold">
                            KEY
                          </span>
                        )}
                      </div>
                      <span className={`font-mono text-base font-extrabold tabular-nums ${getNumColor(grp.mainValue)}`}>
                        {grp.mainValue}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {grp.items.map((item) => (
                        <div key={item.label}>
                          <div className="flex items-center justify-between text-[11px] mb-0.5">
                            <span className="text-slate-300">{item.label}</span>
                            <span className={`font-mono font-bold tabular-nums ${getNumColor(item.value)}`}>
                              {item.value}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${getBarColor(item.value)}`}
                              style={{ width: `${Math.min(100, Math.max(2, item.value))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Methodology & Source Attribution Footer */}
          <div className="rounded-xl bg-[#111827] border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-400">
            <div className="flex items-start sm:items-center gap-2">
              <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                <strong className="text-slate-200">Methodology:</strong>{' '}
                {player.attributeMethodology || player.ratingSource} · Status:{' '}
                <strong className="text-slate-200">{player.attributeStatus || 'VERIFIED'}</strong>
              </span>
            </div>
            {player.photoAttribution && (
              <span className="text-[10px] text-slate-500">Photo: {player.photoAttribution}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
