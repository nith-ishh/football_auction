import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { toPng } from 'html-to-image';
import { Trophy, Award, Download, Shield, Swords, Sparkles } from 'lucide-react';
import { RoomStateDTO, TeamEvaluationResult } from '@faa/shared';
import { ClubBadge } from './ClubBadge';
import { MoneyDisplay } from './MoneyDisplay';
import { SquadAndFormationPanel } from './SquadAndFormationPanel';

interface FinalResultsDashboardProps {
  room: RoomStateDTO;
  myParticipantId: string | null;
}

export function FinalResultsDashboard({ room, myParticipantId }: FinalResultsDashboardProps) {
  const standings: TeamEvaluationResult[] = room.finalStandings ?? [];
  const winner = standings[0];
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    myParticipantId || winner?.participantId || ''
  );
  const summaryRef = useRef<HTMLDivElement>(null);

  if (!winner) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center text-[#94A3B8]">
        Auction completed. No final standings available.
      </div>
    );
  }

  const bestAttack = [...standings].sort((a, b) => b.awards.attackRating - a.awards.attackRating)[0];
  const bestMidfield = [...standings].sort((a, b) => b.awards.midfieldRating - a.awards.midfieldRating)[0];
  const bestDefence = [...standings].sort((a, b) => b.awards.defenceRating - a.awards.defenceRating)[0];
  const bestGK = [...standings].sort((a, b) => b.awards.gkRating - a.awards.gkRating)[0];
  const strongestBench = [...standings].sort((a, b) => b.breakdown.benchQuality - a.breakdown.benchQuality)[0];

  const allMostExpensive = standings
    .map((s) => ({ club: s.club, ...s.awards.mostExpensivePlayer }))
    .filter((x) => x.name)
    .sort((a, b) => (b.priceCents ?? 0) - (a.priceCents ?? 0))[0];

  const allBestValue = standings
    .map((s) => ({ club: s.club, ...s.awards.bestValueSigning }))
    .filter((x) => x.name)
    .sort((a, b) => (b.valueRatio ?? 0) - (a.valueRatio ?? 0))[0];

  const inspectedParticipant =
    room.participants.find((p) => p.id === selectedTeamId) ?? room.participants[0];

  const handleDownloadJson = () => {
    const payload = {
      roomCode: room.code,
      roomName: room.config.roomName,
      scoringNote:
        'Custom Game Model: 60% Starting XI Rating + 15% Positional Suitability + 15% Bench Quality + 10% Squad Balance. Not an official EA rating.',
      standings,
      recentSales: room.recentSales,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auction-results-${room.code}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadImage = async () => {
    if (!summaryRef.current) return;
    const dataUrl = await toPng(summaryRef.current, { backgroundColor: '#080D14', pixelRatio: 2 });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `auction-podium-${room.code}.png`;
    a.click();
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 space-y-8">
      {/* Cinematic Winner Banner */}
      <motion.div
        ref={summaryRef}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl border border-[#FFD700]/40 bg-gradient-to-br from-[#17212D] via-[#111827] to-[#080D14] p-6 sm:p-10"
      >
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-3 text-center md:text-left">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#FFD700]/15 border border-[#FFD700]/40 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#FFD700]">
              <Trophy className="h-4 w-4" />
              Auction Champions Crowned
            </div>
            <h1 className="font-display text-4xl sm:text-6xl font-extrabold uppercase text-[#F8FAFC]">
              {winner.club.name}
            </h1>
            <p className="text-sm text-[#94A3B8]">
              Managed by <span className="text-[#F8FAFC] font-bold">{winner.managerName}</span> · Optimal
              Formation <span className="text-[#00E676] font-bold">{winner.bestFormation}</span>
            </p>
            <div className="flex flex-wrap justify-center md:justify-start gap-3 pt-2">
              <div className="rounded-xl bg-[#080D14]/80 border border-white/10 px-4 py-2">
                <div className="text-[10px] uppercase text-[#94A3B8]">Custom Team Score</div>
                <div className="font-display text-3xl font-extrabold text-[#00E676] tabular-nums">
                  {winner.breakdown.totalScore} / 100
                </div>
              </div>
              <div className="rounded-xl bg-[#080D14]/80 border border-white/10 px-4 py-2">
                <div className="text-[10px] uppercase text-[#94A3B8]">Total Expenditure</div>
                <MoneyDisplay
                  cents={winner.totalSpentCents}
                  className="font-display text-2xl font-extrabold text-[#FFD700]"
                />
              </div>
              <div className="rounded-xl bg-[#080D14]/80 border border-white/10 px-4 py-2">
                <div className="text-[10px] uppercase text-[#94A3B8]">Remaining Budget</div>
                <MoneyDisplay
                  cents={winner.remainingBudgetCents}
                  className="font-display text-2xl font-extrabold text-[#F8FAFC]"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center gap-3">
            <ClubBadge club={winner.club} size="lg" />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleDownloadImage}
                className="flex items-center gap-1.5 rounded-lg bg-[#00E676] px-3.5 py-2 text-xs font-bold text-[#080D14] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Export Podium PNG
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#17212D] px-3.5 py-2 text-xs font-bold text-[#F8FAFC] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Summary JSON
              </button>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Awards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { title: 'Best Attack', club: bestAttack.club, stat: `${bestAttack.awards.attackRating} Avg`, icon: Swords },
          { title: 'Best Midfield', club: bestMidfield.club, stat: `${bestMidfield.awards.midfieldRating} Avg`, icon: Sparkles },
          { title: 'Best Defence', club: bestDefence.club, stat: `${bestDefence.awards.defenceRating} Avg`, icon: Shield },
          { title: 'Best Goalkeeper', club: bestGK.club, stat: `${bestGK.awards.gkRating} Avg`, icon: Award },
        ].map((aw) => {
          const Icon = aw.icon;
          return (
            <div key={aw.title} className="rounded-xl border border-white/10 bg-[#111827] p-4 flex items-center gap-3">
              <ClubBadge club={aw.club} size="sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-[11px] uppercase text-[#94A3B8]">
                  <Icon className="h-3.5 w-3.5 text-[#FFD700]" />
                  <span>{aw.title}</span>
                </div>
                <div className="font-display text-lg font-bold text-[#F8FAFC] truncate">{aw.club.name}</div>
                <div className="text-xs font-bold text-[#00E676] tabular-nums">{aw.stat}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Special Signing Awards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="rounded-xl border border-white/10 bg-[#111827] p-4">
          <div className="text-[#94A3B8] uppercase">Strongest Bench</div>
          <div className="mt-1 font-display text-xl font-bold text-[#F8FAFC]">
            {strongestBench.club.name} ({strongestBench.breakdown.benchQuality} / 100)
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#111827] p-4">
          <div className="text-[#94A3B8] uppercase">Most Expensive Signing</div>
          {allMostExpensive ? (
            <div className="mt-1 flex items-center justify-between">
              <span className="font-display text-lg font-bold text-[#FFD700]">
                {allMostExpensive.name} ({allMostExpensive.club.shortCode})
              </span>
              <MoneyDisplay cents={allMostExpensive.priceCents || 0} inline className="font-bold text-[#00E676]" />
            </div>
          ) : (
            <div className="mt-1 text-[#94A3B8]">None</div>
          )}
        </div>
        <div className="rounded-xl border border-white/10 bg-[#111827] p-4">
          <div className="text-[#94A3B8] uppercase">Best Value Signing</div>
          {allBestValue ? (
            <div className="mt-1 flex items-center justify-between">
              <span className="font-display text-lg font-bold text-[#00E676]">
                {allBestValue.name} ({allBestValue.club.shortCode})
              </span>
              <span className="font-bold text-[#FFD700] tabular-nums">{allBestValue.ovr} OVR</span>
            </div>
          ) : (
            <div className="mt-1 text-[#94A3B8]">None</div>
          )}
        </div>
      </div>

      {/* Complete Leaderboard */}
      <div className="rounded-2xl border border-white/10 bg-[#111827] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#F8FAFC]">
            Final Club Standings
          </h2>
          <span className="text-[11px] text-[#94A3B8]">
            Custom Game Score: 60% Starting XI + 15% Suitability + 15% Bench + 10% Balance (Tie-breakers: Fit → XI → Budget)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-[#94A3B8] uppercase">
              <tr>
                <th className="px-3 py-2.5">Rank</th>
                <th className="px-3 py-2.5">Club / Manager</th>
                <th className="px-3 py-2.5">Best XI</th>
                <th className="px-3 py-2.5">Score</th>
                <th className="px-3 py-2.5">XI / Fit / Bench / Bal</th>
                <th className="px-3 py-2.5">Squad</th>
                <th className="px-3 py-2.5">Spent</th>
                <th className="px-3 py-2.5">Remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {standings.map((team, i) => (
                <tr
                  key={team.participantId}
                  onClick={() => setSelectedTeamId(team.participantId)}
                  className={`cursor-pointer hover:bg-white/5 ${
                    selectedTeamId === team.participantId ? 'bg-[#00E676]/10' : ''
                  }`}
                >
                  <td className="px-3 py-3 font-display text-lg font-extrabold text-[#FFD700] tabular-nums">
                    #{i + 1}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2.5">
                      <ClubBadge club={team.club} size="xs" />
                      <div>
                        <div className="font-bold text-[#F8FAFC]">{team.club.name}</div>
                        <div className="text-[11px] text-[#94A3B8]">{team.managerName}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 font-bold text-[#00E676]">{team.bestFormation}</td>
                  <td className="px-3 py-3 font-display text-lg font-extrabold text-[#00E676] tabular-nums">
                    {team.breakdown.totalScore}
                  </td>
                  <td className="px-3 py-3 tabular-nums text-[#94A3B8]">
                    {team.breakdown.startingXIRating} / {team.breakdown.positionalSuitability}% /{' '}
                    {team.breakdown.benchQuality} / {team.breakdown.squadBalance}
                  </td>
                  <td className="px-3 py-3 tabular-nums">{team.squadCount}</td>
                  <td className="px-3 py-3">
                    <MoneyDisplay cents={team.totalSpentCents} inline />
                  </td>
                  <td className="px-3 py-3">
                    <MoneyDisplay cents={team.remainingBudgetCents} inline />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inspect Any Club's Squad & Best XI Formation */}
      {inspectedParticipant && (
        <div className="rounded-2xl border border-white/10 bg-[#111827] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-extrabold uppercase text-[#F8FAFC]">
              Inspect Starting XI & Squad — {inspectedParticipant.club.name}
            </h2>
            <select
              value={inspectedParticipant.id}
              onChange={(e) => setSelectedTeamId(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-xs font-bold text-[#F8FAFC]"
            >
              {room.participants.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.club.name} ({p.displayName})
                </option>
              ))}
            </select>
          </div>
          <SquadAndFormationPanel
            participant={inspectedParticipant}
            minSquadSize={room.config.minSquadSize}
            maxSquadSize={room.config.maxSquadSize}
          />
        </div>
      )}
    </div>
  );
}
