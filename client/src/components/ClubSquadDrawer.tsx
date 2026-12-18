import { useMemo, useState } from 'react';
import {
  X,
  Users,
  LayoutList,
  Shield,
  Gavel,
  Wifi,
  WifiOff,
  Award,
} from 'lucide-react';
import {
  FORMATIONS,
  PositionGroup,
  PurchasedPlayerDTO,
  RoomParticipantDTO,
  RoomStateDTO,
  evaluateParticipantTeam,
} from '@faa/shared';
import { ClubBadge } from './ClubBadge';
import { MoneyDisplay } from './MoneyDisplay';
import { PlayerAvatar } from './PlayerAvatar';
import { CompactCountdownText } from './AuctionCountdownTimer';
import { PlayerStatsModal } from './PlayerStatsModal';
import { PlayerDTO } from '@faa/shared';

interface ClubSquadDrawerProps {
  room: RoomStateDTO;
  initialParticipantId: string | null;
  myParticipant: RoomParticipantDTO | null;
  serverOffsetMs: number;
  isBiddingOpen: boolean;
  canBidMin: boolean;
  biddingPending: boolean;
  onQuickBidMin: () => void;
  onClose: () => void;
}

const GROUP_META: Record<PositionGroup, { title: string; badgeClass: string }> = {
  GK: { title: 'Goalkeepers (GK)', badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  DEF: { title: 'Defenders (DEF)', badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  MID: { title: 'Midfielders (MID)', badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  FWD: { title: 'Forwards (FWD)', badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
};

export function ClubSquadDrawer({
  room,
  initialParticipantId,
  myParticipant,
  serverOffsetMs,
  isBiddingOpen,
  canBidMin,
  biddingPending,
  onQuickBidMin,
  onClose,
}: ClubSquadDrawerProps) {
  const [selectedId, setSelectedId] = useState<string>(
    initialParticipantId || room.participants[0]?.id || ''
  );
  const [viewMode, setViewMode] = useState<'LIST' | 'PITCH'>('LIST');
  const [statsPlayer, setStatsPlayer] = useState<PlayerDTO | null>(null);

  const clubParticipant =
    room.participants.find((p) => p.id === selectedId) ?? room.participants[0];

  const stats = useMemo(() => {
    if (!clubParticipant) return null;
    const squad = clubParticipant.squad;
    const byGroup: Record<PositionGroup, PurchasedPlayerDTO[]> = {
      GK: [],
      DEF: [],
      MID: [],
      FWD: [],
    };
    let ovrSum = 0;
    let highest: PurchasedPlayerDTO | null = null;
    for (const s of squad) {
      byGroup[s.player.positionGroup].push(s);
      ovrSum += s.player.ovr;
      if (!highest || s.player.ovr > highest.player.ovr) highest = s;
    }
    const avgOvr = squad.length > 0 ? Number((ovrSum / squad.length).toFixed(1)) : 0;
    const evaluated =
      squad.length > 0
        ? evaluateParticipantTeam({
            participantId: clubParticipant.id,
            managerName: clubParticipant.displayName,
            club: clubParticipant.club,
            squad,
            remainingBudgetCents: clubParticipant.remainingBudgetCents,
            totalSpentCents: clubParticipant.totalSpentCents,
            minSquadSize: room.config.minSquadSize,
          })
        : null;

    return { byGroup, avgOvr, highest, evaluated };
  }, [clubParticipant, room.config.minSquadSize]);

  if (!clubParticipant || !stats) return null;

  const lot = room.activeLot;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-label="Club Squads Live Inspector"
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-white/15 bg-[#080D14] shadow-2xl">
        {/* Sticky Live Auction Mini-Bar so users never lose sight of bidding */}
        {lot && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#111827] px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="rounded bg-[#00E676]/15 px-2 py-0.5 font-display text-sm font-extrabold text-[#FFD700] tabular-nums">
                {lot.player.ovr} {lot.player.primaryPosition}
              </span>
              <span className="font-bold text-[#F8FAFC] truncate">{lot.player.displayName}</span>
              <span className="text-[#94A3B8] tabular-nums">
                ·{' '}
                <CompactCountdownText
                  state={room.state}
                  deadlineEpochMs={lot.deadlineEpochMs}
                  remainingMsWhenPaused={lot.remainingMsWhenPaused}
                  totalSec={
                    lot.roundType === 'ACCELERATED'
                      ? room.config.acceleratedTimerSeconds
                      : room.config.timerSeconds
                  }
                  serverOffsetMs={serverOffsetMs}
                />
              </span>
            </div>
            <div className="flex items-center gap-2">
              <MoneyDisplay
                cents={lot.highestBidderId ? lot.currentBidCents : lot.basePriceCents}
                rateOverride={room.exchangeRate.rate}
                inline
                className="font-bold text-[#00E676]"
              />
              {myParticipant && (
                <button
                  type="button"
                  disabled={!canBidMin || biddingPending}
                  onClick={onQuickBidMin}
                  className="flex items-center gap-1 rounded-lg bg-[#00E676] px-3 py-1.5 font-display text-xs font-extrabold uppercase text-[#080D14] disabled:opacity-40 cursor-pointer"
                >
                  <Gavel className="h-3.5 w-3.5" />
                  {biddingPending
                    ? 'Bidding...'
                    : lot.highestBidderId === myParticipant.id
                      ? 'Leading'
                      : 'Quick Bid'}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Club Squads"
                className="rounded-lg border border-white/15 bg-[#17212D] p-1.5 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Drawer Header when no active lot */}
        {!lot && (
          <div className="flex items-center justify-between border-b border-white/10 bg-[#111827] px-4 py-3">
            <div className="flex items-center gap-2 font-display text-xl font-extrabold uppercase text-[#F8FAFC]">
              <Users className="h-5 w-5 text-[#00E676]" />
              <span>Club Squads</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Club Squads"
              className="rounded-lg border border-white/15 bg-[#17212D] p-1.5 text-[#94A3B8] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Participating Clubs Horizontal Strip */}
        <div className="border-b border-white/10 bg-[#111827]/70 px-4 py-2.5">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {room.participants.map((p) => {
              const active = p.id === clubParticipant.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-xs transition cursor-pointer ${
                    active
                      ? 'border-[#00E676] bg-[#00E676]/15 text-[#F8FAFC]'
                      : 'border-white/10 bg-[#17212D] text-[#94A3B8] hover:border-white/25'
                  }`}
                >
                  <ClubBadge club={p.club} size="xs" />
                  <div>
                    <div className="font-bold leading-tight">{p.club.shortCode}</div>
                    <div className="text-[10px] tabular-nums">{p.squadCount}/{room.config.maxSquadSize}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Club Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Club Summary Card */}
          <div className="rounded-2xl border border-white/10 bg-[#111827] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <ClubBadge club={clubParticipant.club} size="md" />
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-2xl font-extrabold uppercase text-[#F8FAFC]">
                      {clubParticipant.club.name}
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#17212D] px-2 py-0.5 text-[10px] font-semibold">
                      {clubParticipant.isConnected ? (
                        <>
                          <Wifi className="h-3 w-3 text-[#00E676]" /> Online
                        </>
                      ) : (
                        <>
                          <WifiOff className="h-3 w-3 text-[#EF4444]" /> Offline
                        </>
                      )}
                    </span>
                  </div>
                  <div className="text-xs text-[#94A3B8]">
                    Manager: <strong className="text-[#F8FAFC]">{clubParticipant.displayName}</strong>{' '}
                    {clubParticipant.id === myParticipant?.id ? '(You)' : '(Read-only View)'}
                  </div>
                </div>
              </div>

              <div className="flex rounded-lg border border-white/10 bg-[#080D14] p-0.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setViewMode('LIST')}
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 cursor-pointer ${
                    viewMode === 'LIST' ? 'bg-[#00E676] text-[#080D14]' : 'text-[#94A3B8]'
                  }`}
                >
                  <LayoutList className="h-3.5 w-3.5" /> List
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('PITCH')}
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 cursor-pointer ${
                    viewMode === 'PITCH' ? 'bg-[#00E676] text-[#080D14]' : 'text-[#94A3B8]'
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" /> Pitch
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-xl bg-[#17212D] p-2.5">
                <div className="text-[10px] uppercase text-[#94A3B8]">Remaining Budget</div>
                <MoneyDisplay
                  cents={clubParticipant.remainingBudgetCents}
                  rateOverride={room.exchangeRate.rate}
                  className="font-display text-lg font-extrabold text-[#00E676]"
                />
              </div>
              <div className="rounded-xl bg-[#17212D] p-2.5">
                <div className="text-[10px] uppercase text-[#94A3B8]">Total Squad Spend</div>
                <MoneyDisplay
                  cents={clubParticipant.totalSpentCents}
                  rateOverride={room.exchangeRate.rate}
                  className="font-display text-lg font-extrabold text-[#FFD700]"
                />
              </div>
              <div className="rounded-xl bg-[#17212D] p-2.5">
                <div className="text-[10px] uppercase text-[#94A3B8]">Squad & Avg OVR</div>
                <div className="font-display text-lg font-extrabold text-[#F8FAFC] tabular-nums">
                  {clubParticipant.squadCount}/{room.config.maxSquadSize} · {stats.avgOvr}
                </div>
              </div>
              <div className="rounded-xl bg-[#17212D] p-2.5">
                <div className="text-[10px] uppercase text-[#94A3B8]">Highest Rated</div>
                <div className="mt-0.5 flex items-center gap-1 font-bold text-[#FFD700] truncate">
                  <Award className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {stats.highest
                      ? `${stats.highest.player.name} (${stats.highest.player.ovr})`
                      : 'None yet'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {clubParticipant.squad.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#111827] py-12 text-center text-sm text-[#94A3B8]">
              {clubParticipant.club.name} has not signed any players yet.
            </div>
          ) : viewMode === 'PITCH' && stats.evaluated ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <span>
                  Best Auto Formation:{' '}
                  <strong className="text-[#00E676]">{stats.evaluated.bestFormation}</strong>
                </span>
                <span>
                  Starting XI: <strong className="text-[#FFD700]">{stats.evaluated.startingXI.length}/11</strong>
                </span>
              </div>
              <div className="pitch-surface relative h-[430px] w-full rounded-2xl border-2 border-white/20 overflow-hidden p-3 select-none">
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
                >
                  <rect x="4" y="4" width="92" height="92" fill="none" stroke="#ffffff" strokeWidth="0.5" />
                  <line x1="4" y1="50" x2="96" y2="50" stroke="#ffffff" strokeWidth="0.4" />
                  <circle cx="50" cy="50" r="10" fill="none" stroke="#ffffff" strokeWidth="0.4" />
                </svg>

                {FORMATIONS[stats.evaluated.bestFormation].map((slot) => {
                  const assigned = stats.evaluated!.startingXI.find(
                    (a) => a.slot.slotId === slot.slotId
                  );
                  return (
                    <div
                      key={slot.slotId}
                      style={{
                        left: `${slot.x}%`,
                        top: `${slot.y}%`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className="absolute z-10 flex flex-col items-center"
                    >
                      <div
                        className={`relative flex h-12 w-12 flex-col items-center justify-center rounded-xl border-2 bg-[#080D14]/90 overflow-hidden ${
                          assigned ? 'border-[#00E676]' : 'border-dashed border-white/30'
                        }`}
                      >
                        {assigned ? (
                          <>
                            <PlayerAvatar
                              player={assigned.player.player}
                              size="xs"
                              rounded="full"
                              className="h-7 w-7 border-white/25"
                            />
                            <span className="mt-0.5 font-display text-[10px] font-extrabold leading-none text-[#FFD700] tabular-nums">
                              {assigned.player.player.ovr} {assigned.player.player.primaryPosition}
                            </span>
                          </>
                        ) : (
                          <span className="text-[9px] font-bold text-white/50">{slot.label}</span>
                        )}
                      </div>
                      <span className="mt-0.5 max-w-[76px] truncate rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-bold text-white">
                        {assigned ? assigned.player.player.name : slot.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Categorized List View: GK, DEF, MID, FWD */
            <div className="space-y-4">
              {(['GK', 'DEF', 'MID', 'FWD'] as PositionGroup[]).map((grp) => {
                const list = stats.byGroup[grp];
                const meta = GROUP_META[grp];
                return (
                  <div
                    key={grp}
                    className="rounded-2xl border border-white/10 bg-[#111827] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`rounded-md border px-2.5 py-0.5 text-xs font-bold uppercase ${meta.badgeClass}`}
                      >
                        {meta.title}
                      </span>
                      <span className="text-xs font-bold text-[#94A3B8] tabular-nums">
                        {list.length} {list.length === 1 ? 'player' : 'players'}
                      </span>
                    </div>

                    {list.length === 0 ? (
                      <div className="text-xs text-[#94A3B8]/70 px-1 py-1">No {grp} signings yet.</div>
                    ) : (
                      <div className="space-y-2">
                        {list.map((s) => (
                          <div
                            key={s.acquisitionId}
                            onClick={() => setStatsPlayer(s.player)}
                            title="View full player attributes"
                            className="flex items-center justify-between gap-3 rounded-xl border border-white/5 hover:border-[#00E676]/40 bg-[#17212D] p-2.5 text-xs transition cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <PlayerAvatar player={s.player} size="sm" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-display text-base font-extrabold text-[#FFD700] tabular-nums">
                                    {s.player.ovr}
                                  </span>
                                  <span className="font-bold text-[#F8FAFC] truncate">
                                    {s.player.displayName}
                                  </span>
                                  <span className="rounded bg-[#080D14] px-1.5 py-0.5 text-[10px] font-semibold text-[#94A3B8]">
                                    {s.player.versionType}
                                  </span>
                                </div>
                                <div className="text-[11px] text-[#94A3B8] truncate">
                                  {s.player.primaryPosition}
                                  {s.player.secondaryPositions.length > 0
                                    ? ` (${s.player.secondaryPositions.slice(0, 2).join(', ')})`
                                    : ''}{' '}
                                  · {s.player.nationality}
                                </div>
                              </div>
                            </div>
                            <MoneyDisplay
                              cents={s.purchasePriceCents}
                              rateOverride={room.exchangeRate.rate}
                              className="font-bold text-[#00E676] text-right shrink-0"
                              secondaryClassName="text-[10px] text-[#94A3B8] text-right"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <PlayerStatsModal
        player={statsPlayer}
        onClose={() => setStatsPlayer(null)}
        fxRate={room.exchangeRate.rate}
      />
    </div>
  );
}
