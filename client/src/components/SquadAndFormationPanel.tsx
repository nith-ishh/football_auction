import React, { useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import {
  Sparkles,
  Download,
  Crown,
  Target,
  Users,
  AlertCircle,
  CheckCircle2,
  Shield,
} from 'lucide-react';
import {
  ALL_FORMATION_NAMES,
  FORMATIONS,
  FormationName,
  PositionGroup,
  PurchasedPlayerDTO,
  RoomParticipantDTO,
  getPositionalSuitability,
  scoreSquadForFormation,
  solveOptimalFormation,
} from '@faa/shared';
import { MoneyDisplay } from './MoneyDisplay';
import { ClubBadge } from './ClubBadge';
import { PlayerAvatar } from './PlayerAvatar';
import { PlayerStatsModal } from './PlayerStatsModal';
import { PlayerDTO } from '@faa/shared';

interface SquadAndFormationPanelProps {
  participant: RoomParticipantDTO;
  minSquadSize: number;
  maxSquadSize: number;
}

export function SquadAndFormationPanel({
  participant,
  minSquadSize,
  maxSquadSize,
}: SquadAndFormationPanelProps) {
  const [subTab, setSubTab] = useState<'SQUAD' | 'FORMATION'>('FORMATION');
  const [posTab, setPosTab] = useState<'ALL' | PositionGroup>('ALL');
  const [formation, setFormation] = useState<FormationName>('4-3-3');
  const [manualSlotMap, setManualSlotMap] = useState<Record<string, string>>({});
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [captainId, setCaptainId] = useState<string | null>(null);
  const [freeKickTakerId, setFreeKickTakerId] = useState<string | null>(null);
  const [statsPlayer, setStatsPlayer] = useState<PlayerDTO | null>(null);
  const [penaltyTakerId, setPenaltyTakerId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const pitchRef = useRef<HTMLDivElement>(null);
  const squad = participant.squad;

  const squadStats = useMemo(() => {
    const counts: Record<PositionGroup, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
    let sumOvr = 0;
    for (const s of squad) {
      counts[s.player.positionGroup]++;
      sumOvr += s.player.ovr;
    }
    const avgOvr = squad.length > 0 ? Number((sumOvr / squad.length).toFixed(1)) : 0;
    const missing: string[] = [];
    if (counts.GK < 1) missing.push('1+ GK');
    if (counts.DEF < 4) missing.push(`${4 - counts.DEF} DEF`);
    if (counts.MID < 3) missing.push(`${3 - counts.MID} MID`);
    if (counts.FWD < 2) missing.push(`${2 - counts.FWD} FWD`);
    return { counts, avgOvr, sumOvr, missing };
  }, [squad]);

  const optimal = useMemo(
    () => solveOptimalFormation(squad, formation),
    [squad, formation]
  );

  // Merge manual assignments with optimal defaults (guaranteeing no duplicates & only owned players)
  const slotAssignments = useMemo(() => {
    const slots = FORMATIONS[formation];
    const ownedMap = new Map(squad.map((s) => [s.player.id, s]));
    const assigned = new Map<string, PurchasedPlayerDTO>();
    const usedPlayers = new Set<string>();

    // Apply valid manual placements first
    for (const slot of slots) {
      const pid = manualSlotMap[slot.slotId];
      if (pid && ownedMap.has(pid) && !usedPlayers.has(pid)) {
        assigned.set(slot.slotId, ownedMap.get(pid)!);
        usedPlayers.add(pid);
      }
    }

    // Fill remaining slots from optimal solution
    for (const opt of optimal.assigned) {
      if (!assigned.has(opt.slot.slotId) && !usedPlayers.has(opt.player.player.id)) {
        assigned.set(opt.slot.slotId, opt.player);
        usedPlayers.add(opt.player.player.id);
      }
    }

    // Fill any leftover empty slots with unused squad players
    for (const slot of slots) {
      if (!assigned.has(slot.slotId)) {
        const nextUnused = squad.find((s) => !usedPlayers.has(s.player.id));
        if (nextUnused) {
          assigned.set(slot.slotId, nextUnused);
          usedPlayers.add(nextUnused.player.id);
        }
      }
    }

    const remaining = squad
      .filter((s) => !usedPlayers.has(s.player.id))
      .sort((a, b) => b.player.ovr - a.player.ovr);

    return {
      slots: slots.map((slot) => {
        const item = assigned.get(slot.slotId) ?? null;
        const suit = item
          ? getPositionalSuitability(
              item.player.primaryPosition,
              item.player.secondaryPositions,
              slot.role
            )
          : 0;
        return {
          slot,
          item,
          suitability: suit,
          effectiveRating: item ? Number((item.player.ovr * suit).toFixed(1)) : 0,
        };
      }),
      bench: remaining.slice(0, 7),
      reserves: remaining.slice(7),
    };
  }, [formation, squad, manualSlotMap, optimal]);

  const teamScore = useMemo(() => {
    return scoreSquadForFormation(squad, formation, minSquadSize);
  }, [squad, formation, minSquadSize]);

  const handleAutoBuildBestXI = () => {
    // Pick best formation across all 10 formations
    let bestF: FormationName = formation;
    let bestScore = -1;
    for (const f of ALL_FORMATION_NAMES) {
      const res = scoreSquadForFormation(squad, f, minSquadSize);
      if (res.breakdown.totalScore > bestScore) {
        bestScore = res.breakdown.totalScore;
        bestF = f;
      }
    }
    setFormation(bestF);
    setManualSlotMap({});
  };

  const assignPlayerToSlot = (slotId: string, playerId: string) => {
    setManualSlotMap((prev) => {
      const next = { ...prev };
      // Remove player from any previous manual slot so no duplicates occur
      for (const [k, v] of Object.entries(next)) {
        if (v === playerId) delete next[k];
      }
      next[slotId] = playerId;
      return next;
    });
    setSelectedSlotId(null);
  };

  const handleExportPng = async () => {
    if (!pitchRef.current) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(pitchRef.current, {
        cacheBust: true,
        backgroundColor: '#080D14',
        pixelRatio: 2,
      });
      const link = document.createElement('a');
      link.download = `${participant.club.shortCode}-${formation}-squad.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setExporting(false);
    }
  };

  const filteredSquad =
    posTab === 'ALL' ? squad : squad.filter((s) => s.player.positionGroup === posTab);

  return (
    <div className="space-y-5">
      {/* Top KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-xl border border-white/10 bg-[#17212D] p-3">
          <div className="text-[11px] uppercase text-[#94A3B8]">Squad Size</div>
          <div className="font-display text-2xl font-extrabold text-[#F8FAFC] tabular-nums">
            {squad.length} / {maxSquadSize}
          </div>
          <div className="text-[11px] text-[#94A3B8]">Min required: {minSquadSize}</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#17212D] p-3">
          <div className="text-[11px] uppercase text-[#94A3B8]">Avg / Total OVR</div>
          <div className="font-display text-2xl font-extrabold text-[#FFD700] tabular-nums">
            {squadStats.avgOvr} <span className="text-sm text-[#94A3B8]">({squadStats.sumOvr})</span>
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#17212D] p-3">
          <div className="text-[11px] uppercase text-[#94A3B8]">Remaining Budget</div>
          <MoneyDisplay
            cents={participant.remainingBudgetCents}
            className="font-display text-xl font-extrabold text-[#00E676]"
          />
        </div>
        <div className="rounded-xl border border-white/10 bg-[#17212D] p-3">
          <div className="text-[11px] uppercase text-[#94A3B8]">Total Spent</div>
          <MoneyDisplay
            cents={participant.totalSpentCents}
            className="font-display text-xl font-extrabold text-[#F8FAFC]"
          />
        </div>
        <div className="rounded-xl border border-white/10 bg-[#17212D] p-3">
          <div className="text-[11px] uppercase text-[#94A3B8]">Custom Team Score</div>
          <div className="font-display text-2xl font-extrabold text-[#00E676] tabular-nums">
            {teamScore.breakdown.totalScore}
          </div>
          <div className="text-[10px] text-[#94A3B8]">Custom Game Model</div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('FORMATION')}
            className={`rounded-lg px-4 py-2 text-xs font-bold uppercase cursor-pointer ${
              subTab === 'FORMATION'
                ? 'bg-[#00E676] text-[#080D14]'
                : 'bg-[#17212D] text-[#94A3B8] border border-white/10'
            }`}
          >
            Interactive Formation Builder
          </button>
          <button
            type="button"
            onClick={() => setSubTab('SQUAD')}
            className={`rounded-lg px-4 py-2 text-xs font-bold uppercase cursor-pointer ${
              subTab === 'SQUAD'
                ? 'bg-[#00E676] text-[#080D14]'
                : 'bg-[#17212D] text-[#94A3B8] border border-white/10'
            }`}
          >
            Squad Depth & Analytics
          </button>
        </div>

        {subTab === 'FORMATION' && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select Formation"
              value={formation}
              onChange={(e) => setFormation(e.target.value as FormationName)}
              className="rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-xs font-bold text-[#F8FAFC]"
            >
              {ALL_FORMATION_NAMES.map((f) => (
                <option key={f} value={f}>
                  Formation: {f}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAutoBuildBestXI}
              className="flex items-center gap-1.5 rounded-lg bg-[#FFD700] px-3.5 py-2 text-xs font-extrabold uppercase text-[#080D14] cursor-pointer hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Auto Build Best XI
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportPng}
              className="flex items-center gap-1.5 rounded-lg border border-[#00E676]/40 bg-[#00E676]/15 px-3.5 py-2 text-xs font-bold text-[#00E676] cursor-pointer hover:bg-[#00E676]/25"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? 'Exporting...' : 'Export PNG'}
            </button>
          </div>
        )}
      </div>

      {subTab === 'FORMATION' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Pitch */}
          <div className="lg:col-span-8">
            <div
              ref={pitchRef}
              className="pitch-surface relative h-[560px] w-full rounded-2xl border-2 border-white/25 overflow-hidden p-4 select-none"
            >
              {/* Pitch Header */}
              <div className="relative z-10 flex items-center justify-between text-xs text-white/90 mb-1">
                <div className="flex items-center gap-2">
                  <ClubBadge club={participant.club} size="xs" />
                  <span className="font-display text-base font-extrabold uppercase">
                    {participant.club.name} · {formation}
                  </span>
                </div>
                <span className="rounded bg-black/45 px-2.5 py-0.5 font-display font-bold text-[#00E676] tabular-nums">
                  XI: {teamScore.breakdown.startingXIRating} · Fit: {teamScore.breakdown.positionalSuitability}%
                </span>
              </div>

              {/* SVG Pitch Markings */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
              >
                <rect x="4" y="4" width="92" height="92" fill="none" stroke="#ffffff" strokeWidth="0.5" />
                <line x1="4" y1="50" x2="96" y2="50" stroke="#ffffff" strokeWidth="0.4" />
                <circle cx="50" cy="50" r="10" fill="none" stroke="#ffffff" strokeWidth="0.4" />
                <rect x="28" y="4" width="44" height="14" fill="none" stroke="#ffffff" strokeWidth="0.4" />
                <rect x="28" y="82" width="44" height="14" fill="none" stroke="#ffffff" strokeWidth="0.4" />
              </svg>

              {/* 11 Formation Slots */}
              {slotAssignments.slots.map(({ slot, item, suitability }) => {
                const isSelected = selectedSlotId === slot.slotId;
                const suitColor =
                  suitability >= 0.9
                    ? 'border-[#00E676]'
                    : suitability >= 0.75
                      ? 'border-[#FFD700]'
                      : 'border-[#EF4444]';
                const isCaptain = item && captainId === item.player.id;
                const isFK = item && freeKickTakerId === item.player.id;
                const isPK = item && penaltyTakerId === item.player.id;

                return (
                  <div
                    key={slot.slotId}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const pid = e.dataTransfer.getData('text/plain');
                      if (pid) assignPlayerToSlot(slot.slotId, pid);
                    }}
                    style={{
                      left: `${slot.x}%`,
                      top: `${slot.y}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className="absolute z-20"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedSlotId(isSelected ? null : slot.slotId)}
                      aria-label={`Formation slot ${slot.label}: ${item ? item.player.name : 'Empty'}`}
                      className={`group flex flex-col items-center cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#00E676] rounded-xl p-1 ${
                        isSelected ? 'ring-2 ring-[#FFD700] bg-black/50' : ''
                      }`}
                    >
                      <div
                        className={`relative flex h-14 w-14 sm:h-16 sm:w-16 flex-col items-center justify-center rounded-xl border-2 bg-[#080D14]/90 shadow-lg transition group-hover:scale-105 overflow-hidden ${
                          item ? suitColor : 'border-dashed border-white/40'
                        }`}
                      >
                        {item ? (
                          <>
                            <PlayerAvatar
                              player={item.player}
                              size="xs"
                              rounded="full"
                              className="h-8 w-8 border-white/30"
                            />
                            <span className="mt-0.5 font-display text-[11px] font-extrabold leading-none text-[#FFD700] tabular-nums">
                              {item.player.ovr} {item.player.primaryPosition}
                            </span>
                            {isCaptain && (
                              <span
                                title="Captain"
                                className="absolute -top-2 -right-2 rounded-full bg-[#FFD700] px-1 text-[9px] font-black text-[#080D14]"
                              >
                                C
                              </span>
                            )}
                            {(isFK || isPK) && (
                              <span className="absolute -bottom-1.5 -right-2 rounded bg-[#00E676] px-1 text-[8px] font-black text-[#080D14]">
                                {isFK && isPK ? 'FK/PK' : isFK ? 'FK' : 'PK'}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-[10px] font-bold text-white/60">{slot.label}</span>
                        )}
                      </div>
                      <span className="mt-1 max-w-[84px] truncate rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {item ? item.player.name : `Empty (${slot.label})`}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Bench, Reserves, Keyboard/Click Slot Picker, Captain & Set Pieces */}
          <div className="lg:col-span-4 space-y-4">
            {/* Slot selector for keyboard & accessible assignment */}
            <div className="rounded-xl border border-white/10 bg-[#17212D] p-4 space-y-2.5">
              <div className="text-xs font-bold uppercase text-[#00E676]">
                {selectedSlotId
                  ? `Assign Player to ${FORMATIONS[formation].find((s) => s.slotId === selectedSlotId)?.label} Slot`
                  : 'Click a pitch slot or drag any player onto the pitch'}
              </div>
              {selectedSlotId && (
                <select
                  aria-label="Choose owned player for selected slot"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) assignPlayerToSlot(selectedSlotId, e.target.value);
                  }}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-xs text-[#F8FAFC]"
                >
                  <option value="">-- Select purchased player --</option>
                  {squad.map((s) => (
                    <option key={s.player.id} value={s.player.id}>
                      {s.player.ovr} {s.player.primaryPosition} · {s.player.displayName}
                    </option>
                  ))}
                </select>
              )}

              {/* Captain & Set Piece Takers */}
              <div className="grid grid-cols-1 gap-2 pt-2 border-t border-white/10">
                <label className="flex items-center justify-between text-xs text-[#94A3B8]">
                  <span className="flex items-center gap-1"><Crown className="h-3.5 w-3.5 text-[#FFD700]" /> Captain</span>
                  <select
                    value={captainId || ''}
                    onChange={(e) => setCaptainId(e.target.value || null)}
                    className="w-44 rounded border border-white/15 bg-[#080D14] px-2 py-1 text-xs text-white"
                  >
                    <option value="">Auto</option>
                    {squad.map((s) => (
                      <option key={s.player.id} value={s.player.id}>
                        {s.player.name} ({s.player.ovr})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center justify-between text-xs text-[#94A3B8]">
                  <span className="flex items-center gap-1"><Target className="h-3.5 w-3.5 text-[#00E676]" /> Free Kicks</span>
                  <select
                    value={freeKickTakerId || ''}
                    onChange={(e) => setFreeKickTakerId(e.target.value || null)}
                    className="w-44 rounded border border-white/15 bg-[#080D14] px-2 py-1 text-xs text-white"
                  >
                    <option value="">Auto</option>
                    {squad.map((s) => (
                      <option key={s.player.id} value={s.player.id}>
                        {s.player.name} ({s.player.ovr})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center justify-between text-xs text-[#94A3B8]">
                  <span className="flex items-center gap-1"><Shield className="h-3.5 w-3.5 text-[#38BDF8]" /> Penalties</span>
                  <select
                    value={penaltyTakerId || ''}
                    onChange={(e) => setPenaltyTakerId(e.target.value || null)}
                    className="w-44 rounded border border-white/15 bg-[#080D14] px-2 py-1 text-xs text-white"
                  >
                    <option value="">Auto</option>
                    {squad.map((s) => (
                      <option key={s.player.id} value={s.player.id}>
                        {s.player.name} ({s.player.ovr})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {/* Bench & Reserves */}
            <div className="rounded-xl border border-white/10 bg-[#17212D] p-4 space-y-3">
              <div className="font-display text-base font-bold uppercase text-[#F8FAFC]">
                Substitute Bench ({slotAssignments.bench.length}/7)
              </div>
              {slotAssignments.bench.length === 0 ? (
                <div className="text-xs text-[#94A3B8]">Buy more than 11 players to populate your bench.</div>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {slotAssignments.bench.map((s) => (
                    <div
                      key={s.player.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', s.player.id)}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-[#080D14] px-2.5 py-1.5 text-xs cursor-grab active:cursor-grabbing"
                    >
                      <span className="flex items-center gap-2 font-semibold text-[#F8FAFC] truncate">
                        <PlayerAvatar player={s.player} size="xs" />
                        <span className="truncate">{s.player.displayName}</span>
                      </span>
                      <span className="font-display font-extrabold text-[#FFD700] tabular-nums">
                        {s.player.ovr} {s.player.primaryPosition}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {slotAssignments.reserves.length > 0 && (
                <>
                  <div className="font-display text-sm font-bold uppercase text-[#94A3B8] pt-2 border-t border-white/10">
                    Reserves ({slotAssignments.reserves.length})
                  </div>
                  <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                    {slotAssignments.reserves.map((s) => (
                      <div
                        key={s.player.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData('text/plain', s.player.id)}
                        className="flex items-center justify-between rounded bg-[#080D14]/60 px-2 py-1 text-[11px] text-[#94A3B8] cursor-grab"
                      >
                        <span className="truncate">{s.player.displayName}</span>
                        <span className="tabular-nums font-bold">
                          {s.player.ovr} {s.player.primaryPosition}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* SQUAD MANAGEMENT & ANALYTICS */
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Positional Coverage Chart */}
            <div className="rounded-xl border border-white/10 bg-[#17212D] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-bold uppercase text-[#F8FAFC]">
                  Position Coverage & Depth
                </span>
                {squadStats.missing.length === 0 ? (
                  <span className="flex items-center gap-1 text-xs font-semibold text-[#00E676]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Balanced
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-xs font-semibold text-[#FFD700]">
                    <AlertCircle className="h-3.5 w-3.5" /> Need: {squadStats.missing.join(', ')}
                  </span>
                )}
              </div>
              {(['GK', 'DEF', 'MID', 'FWD'] as PositionGroup[]).map((grp) => {
                const count = squadStats.counts[grp];
                const target = grp === 'GK' ? 2 : grp === 'FWD' ? 4 : 5;
                const pct = Math.min(100, Math.round((count / target) * 100));
                return (
                  <div key={grp} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-bold text-[#F8FAFC]">{grp}</span>
                      <span className="text-[#94A3B8] tabular-nums">
                        {count} / {target} ideal
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#080D14] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#00E676] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Custom Team Score Breakdown */}
            <div className="rounded-xl border border-white/10 bg-[#17212D] p-4 space-y-3">
              <div className="font-display text-lg font-bold uppercase text-[#F8FAFC]">
                Team Strength Breakdown (Custom Model)
              </div>
              {[
                { label: 'Starting XI Rating (60%)', val: teamScore.breakdown.startingXIRating, color: '#00E676' },
                { label: 'Positional Suitability (15%)', val: teamScore.breakdown.positionalSuitability, color: '#FFD700' },
                { label: 'Bench Quality (15%)', val: teamScore.breakdown.benchQuality, color: '#38BDF8' },
                { label: 'Squad Balance (10%)', val: teamScore.breakdown.squadBalance, color: '#A855F7' },
              ].map((row) => (
                <div key={row.label} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#94A3B8]">{row.label}</span>
                    <span className="font-bold text-[#F8FAFC] tabular-nums">{row.val} / 100</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#080D14] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${row.val}%`, backgroundColor: row.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Position Tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['ALL', 'All Players'],
                ['GK', 'Goalkeepers'],
                ['DEF', 'Defenders'],
                ['MID', 'Midfielders'],
                ['FWD', 'Forwards'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPosTab(k)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  posTab === k
                    ? 'bg-[#00E676] text-[#080D14]'
                    : 'bg-[#17212D] text-[#94A3B8] border border-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Purchased Players Table */}
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#17212D]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 bg-[#111827] text-[#94A3B8] uppercase">
                <tr>
                  <th className="px-3 py-2.5">OVR</th>
                  <th className="px-3 py-2.5">Player</th>
                  <th className="px-3 py-2.5">Pos</th>
                  <th className="px-3 py-2.5">Season / Era</th>
                  <th className="px-3 py-2.5">Purchase Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredSquad.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#94A3B8]">
                      <Users className="mx-auto h-6 w-6 mb-1 opacity-50" />
                      No players signed in this category yet.
                    </td>
                  </tr>
                ) : (
                  filteredSquad.map((s) => (
                    <tr
                      key={s.acquisitionId}
                      onClick={() => setStatsPlayer(s.player)}
                      title="Inspect full player statistics"
                      className="hover:bg-white/5 cursor-pointer transition"
                    >
                      <td className="px-3 py-2 font-display text-base font-extrabold text-[#FFD700] tabular-nums">
                        {s.player.ovr}
                      </td>
                      <td className="px-3 py-2 font-semibold text-[#F8FAFC]">
                        <div className="flex items-center gap-2">
                          <PlayerAvatar player={s.player} size="xs" />
                          <span>{s.player.displayName}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2">{s.player.primaryPosition}</td>
                      <td className="px-3 py-2 text-[#94A3B8]">{s.player.seasonLabel}</td>
                      <td className="px-3 py-2">
                        <MoneyDisplay cents={s.purchasePriceCents} inline className="font-bold text-[#00E676]" />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PlayerStatsModal player={statsPlayer} onClose={() => setStatsPlayer(null)} />
    </div>
  );
}
