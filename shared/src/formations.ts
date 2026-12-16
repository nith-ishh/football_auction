import {
  AssignedSlotDTO,
  FormationName,
  FormationSlotDef,
  PositionGroup,
  PurchasedPlayerDTO,
  TeamEvaluationResult,
  TeamScoreBreakdown,
  ClubPreset,
} from './types.js';

export const FORMATIONS: Record<FormationName, FormationSlotDef[]> = {
  '4-3-3': [
    { slotId: 'gk', label: 'GK', role: 'GK', group: 'GK', x: 50, y: 90 },
    { slotId: 'lb', label: 'LB', role: 'LB', group: 'DEF', x: 16, y: 72 },
    { slotId: 'lcb', label: 'CB', role: 'CB', group: 'DEF', x: 38, y: 74 },
    { slotId: 'rcb', label: 'CB', role: 'CB', group: 'DEF', x: 62, y: 74 },
    { slotId: 'rb', label: 'RB', role: 'RB', group: 'DEF', x: 84, y: 72 },
    { slotId: 'lcm', label: 'CM', role: 'CM', group: 'MID', x: 28, y: 48 },
    { slotId: 'cdm', label: 'CDM', role: 'CDM', group: 'MID', x: 50, y: 55 },
    { slotId: 'rcm', label: 'CM', role: 'CM', group: 'MID', x: 72, y: 48 },
    { slotId: 'lw', label: 'LW', role: 'LW', group: 'FWD', x: 20, y: 22 },
    { slotId: 'st', label: 'ST', role: 'ST', group: 'FWD', x: 50, y: 15 },
    { slotId: 'rw', label: 'RW', role: 'RW', group: 'FWD', x: 80, y: 22 },
  ],
  '4-4-2': [
    { slotId: 'gk', label: 'GK', role: 'GK', group: 'GK', x: 50, y: 90 },
    { slotId: 'lb', label: 'LB', role: 'LB', group: 'DEF', x: 16, y: 72 },
    { slotId: 'lcb', label: 'CB', role: 'CB', group: 'DEF', x: 38, y: 74 },
    { slotId: 'rcb', label: 'CB', role: 'CB', group: 'DEF', x: 62, y: 74 },
    { slotId: 'rb', label: 'RB', role: 'RB', group: 'DEF', x: 84, y: 72 },
    { slotId: 'lm', label: 'LM', role: 'LM', group: 'MID', x: 16, y: 46 },
    { slotId: 'lcm', label: 'CM', role: 'CM', group: 'MID', x: 39, y: 48 },
    { slotId: 'rcm', label: 'CM', role: 'CM', group: 'MID', x: 61, y: 48 },
    { slotId: 'rm', label: 'RM', role: 'RM', group: 'MID', x: 84, y: 46 },
    { slotId: 'lst', label: 'ST', role: 'ST', group: 'FWD', x: 38, y: 18 },
    { slotId: 'rst', label: 'ST', role: 'ST', group: 'FWD', x: 62, y: 18 },
  ],
  '4-2-3-1': [
    { slotId: 'gk', label: 'GK', role: 'GK', group: 'GK', x: 50, y: 90 },
    { slotId: 'lb', label: 'LB', role: 'LB', group: 'DEF', x: 16, y: 72 },
    { slotId: 'lcb', label: 'CB', role: 'CB', group: 'DEF', x: 38, y: 74 },
    { slotId: 'rcb', label: 'CB', role: 'CB', group: 'DEF', x: 62, y: 74 },
    { slotId: 'rb', label: 'RB', role: 'RB', group: 'DEF', x: 84, y: 72 },
    { slotId: 'lcdm', label: 'CDM', role: 'CDM', group: 'MID', x: 37, y: 55 },
    { slotId: 'rcdm', label: 'CDM', role: 'CDM', group: 'MID', x: 63, y: 55 },
    { slotId: 'lam', label: 'LW', role: 'LW', group: 'FWD', x: 22, y: 34 },
    { slotId: 'cam', label: 'CAM', role: 'CAM', group: 'MID', x: 50, y: 35 },
    { slotId: 'ram', label: 'RW', role: 'RW', group: 'FWD', x: 78, y: 34 },
    { slotId: 'st', label: 'ST', role: 'ST', group: 'FWD', x: 50, y: 15 },
  ],
  '3-5-2': [
    { slotId: 'gk', label: 'GK', role: 'GK', group: 'GK', x: 50, y: 90 },
    { slotId: 'lcb', label: 'CB', role: 'CB', group: 'DEF', x: 26, y: 73 },
    { slotId: 'ccb', label: 'CB', role: 'CB', group: 'DEF', x: 50, y: 75 },
    { slotId: 'rcb', label: 'CB', role: 'CB', group: 'DEF', x: 74, y: 73 },
    { slotId: 'lm', label: 'LM', role: 'LM', group: 'MID', x: 14, y: 47 },
    { slotId: 'lcm', label: 'CM', role: 'CM', group: 'MID', x: 35, y: 52 },
    { slotId: 'cam', label: 'CAM', role: 'CAM', group: 'MID', x: 50, y: 36 },
    { slotId: 'rcm', label: 'CM', role: 'CM', group: 'MID', x: 65, y: 52 },
    { slotId: 'rm', label: 'RM', role: 'RM', group: 'MID', x: 86, y: 47 },
    { slotId: 'lst', label: 'ST', role: 'ST', group: 'FWD', x: 37, y: 18 },
    { slotId: 'rst', label: 'ST', role: 'ST', group: 'FWD', x: 63, y: 18 },
  ],
  '3-4-3': [
    { slotId: 'gk', label: 'GK', role: 'GK', group: 'GK', x: 50, y: 90 },
    { slotId: 'lcb', label: 'CB', role: 'CB', group: 'DEF', x: 26, y: 73 },
    { slotId: 'ccb', label: 'CB', role: 'CB', group: 'DEF', x: 50, y: 75 },
    { slotId: 'rcb', label: 'CB', role: 'CB', group: 'DEF', x: 74, y: 73 },
    { slotId: 'lm', label: 'LM', role: 'LM', group: 'MID', x: 15, y: 48 },
    { slotId: 'lcm', label: 'CM', role: 'CM', group: 'MID', x: 38, y: 50 },
    { slotId: 'rcm', label: 'CM', role: 'CM', group: 'MID', x: 62, y: 50 },
    { slotId: 'rm', label: 'RM', role: 'RM', group: 'MID', x: 85, y: 48 },
    { slotId: 'lw', label: 'LW', role: 'LW', group: 'FWD', x: 22, y: 22 },
    { slotId: 'st', label: 'ST', role: 'ST', group: 'FWD', x: 50, y: 16 },
    { slotId: 'rw', label: 'RW', role: 'RW', group: 'FWD', x: 78, y: 22 },
  ],
  '4-1-2-1-2': [
    { slotId: 'gk', label: 'GK', role: 'GK', group: 'GK', x: 50, y: 90 },
    { slotId: 'lb', label: 'LB', role: 'LB', group: 'DEF', x: 16, y: 72 },
    { slotId: 'lcb', label: 'CB', role: 'CB', group: 'DEF', x: 38, y: 74 },
    { slotId: 'rcb', label: 'CB', role: 'CB', group: 'DEF', x: 62, y: 74 },
    { slotId: 'rb', label: 'RB', role: 'RB', group: 'DEF', x: 84, y: 72 },
    { slotId: 'cdm', label: 'CDM', role: 'CDM', group: 'MID', x: 50, y: 58 },
    { slotId: 'lcm', label: 'CM', role: 'CM', group: 'MID', x: 28, y: 45 },
    { slotId: 'rcm', label: 'CM', role: 'CM', group: 'MID', x: 72, y: 45 },
    { slotId: 'cam', label: 'CAM', role: 'CAM', group: 'MID', x: 50, y: 33 },
    { slotId: 'lst', label: 'ST', role: 'ST', group: 'FWD', x: 37, y: 17 },
    { slotId: 'rst', label: 'ST', role: 'ST', group: 'FWD', x: 63, y: 17 },
  ],
  '4-3-2-1': [
    { slotId: 'gk', label: 'GK', role: 'GK', group: 'GK', x: 50, y: 90 },
    { slotId: 'lb', label: 'LB', role: 'LB', group: 'DEF', x: 16, y: 72 },
    { slotId: 'lcb', label: 'CB', role: 'CB', group: 'DEF', x: 38, y: 74 },
    { slotId: 'rcb', label: 'CB', role: 'CB', group: 'DEF', x: 62, y: 74 },
    { slotId: 'rb', label: 'RB', role: 'RB', group: 'DEF', x: 84, y: 72 },
    { slotId: 'lcm', label: 'CM', role: 'CM', group: 'MID', x: 26, y: 52 },
    { slotId: 'cdm', label: 'CDM', role: 'CDM', group: 'MID', x: 50, y: 55 },
    { slotId: 'rcm', label: 'CM', role: 'CM', group: 'MID', x: 74, y: 52 },
    { slotId: 'lcam', label: 'CAM', role: 'CAM', group: 'MID', x: 34, y: 34 },
    { slotId: 'rcam', label: 'CAM', role: 'CAM', group: 'MID', x: 66, y: 34 },
    { slotId: 'st', label: 'ST', role: 'ST', group: 'FWD', x: 50, y: 16 },
  ],
  '5-3-2': [
    { slotId: 'gk', label: 'GK', role: 'GK', group: 'GK', x: 50, y: 90 },
    { slotId: 'lwb', label: 'LWB', role: 'LWB', group: 'DEF', x: 12, y: 65 },
    { slotId: 'lcb', label: 'CB', role: 'CB', group: 'DEF', x: 32, y: 74 },
    { slotId: 'ccb', label: 'CB', role: 'CB', group: 'DEF', x: 50, y: 76 },
    { slotId: 'rcb', label: 'CB', role: 'CB', group: 'DEF', x: 68, y: 74 },
    { slotId: 'rwb', label: 'RWB', role: 'RWB', group: 'DEF', x: 88, y: 65 },
    { slotId: 'lcm', label: 'CM', role: 'CM', group: 'MID', x: 28, y: 46 },
    { slotId: 'cm', label: 'CM', role: 'CM', group: 'MID', x: 50, y: 50 },
    { slotId: 'rcm', label: 'CM', role: 'CM', group: 'MID', x: 72, y: 46 },
    { slotId: 'lst', label: 'ST', role: 'ST', group: 'FWD', x: 38, y: 18 },
    { slotId: 'rst', label: 'ST', role: 'ST', group: 'FWD', x: 62, y: 18 },
  ],
  '4-2-2-2': [
    { slotId: 'gk', label: 'GK', role: 'GK', group: 'GK', x: 50, y: 90 },
    { slotId: 'lb', label: 'LB', role: 'LB', group: 'DEF', x: 16, y: 72 },
    { slotId: 'lcb', label: 'CB', role: 'CB', group: 'DEF', x: 38, y: 74 },
    { slotId: 'rcb', label: 'CB', role: 'CB', group: 'DEF', x: 62, y: 74 },
    { slotId: 'rb', label: 'RB', role: 'RB', group: 'DEF', x: 84, y: 72 },
    { slotId: 'lcdm', label: 'CDM', role: 'CDM', group: 'MID', x: 36, y: 54 },
    { slotId: 'rcdm', label: 'CDM', role: 'CDM', group: 'MID', x: 64, y: 54 },
    { slotId: 'lcam', label: 'CAM', role: 'CAM', group: 'MID', x: 26, y: 35 },
    { slotId: 'rcam', label: 'CAM', role: 'CAM', group: 'MID', x: 74, y: 35 },
    { slotId: 'lst', label: 'ST', role: 'ST', group: 'FWD', x: 37, y: 17 },
    { slotId: 'rst', label: 'ST', role: 'ST', group: 'FWD', x: 63, y: 17 },
  ],
  '4-5-1': [
    { slotId: 'gk', label: 'GK', role: 'GK', group: 'GK', x: 50, y: 90 },
    { slotId: 'lb', label: 'LB', role: 'LB', group: 'DEF', x: 16, y: 72 },
    { slotId: 'lcb', label: 'CB', role: 'CB', group: 'DEF', x: 38, y: 74 },
    { slotId: 'rcb', label: 'CB', role: 'CB', group: 'DEF', x: 62, y: 74 },
    { slotId: 'rb', label: 'RB', role: 'RB', group: 'DEF', x: 84, y: 72 },
    { slotId: 'lm', label: 'LM', role: 'LM', group: 'MID', x: 14, y: 45 },
    { slotId: 'lcm', label: 'CM', role: 'CM', group: 'MID', x: 36, y: 49 },
    { slotId: 'cam', label: 'CAM', role: 'CAM', group: 'MID', x: 50, y: 37 },
    { slotId: 'rcm', label: 'CM', role: 'CM', group: 'MID', x: 64, y: 49 },
    { slotId: 'rm', label: 'RM', role: 'RM', group: 'MID', x: 86, y: 45 },
    { slotId: 'st', label: 'ST', role: 'ST', group: 'FWD', x: 50, y: 16 },
  ],
};

export const ALL_FORMATION_NAMES = Object.keys(FORMATIONS) as FormationName[];

const ROLE_GROUP_MAP: Record<string, PositionGroup> = {
  GK: 'GK',
  CB: 'DEF',
  LB: 'DEF',
  RB: 'DEF',
  LWB: 'DEF',
  RWB: 'DEF',
  CDM: 'MID',
  CM: 'MID',
  CAM: 'MID',
  LM: 'MID',
  RM: 'MID',
  LW: 'FWD',
  RW: 'FWD',
  LF: 'FWD',
  RF: 'FWD',
  CF: 'FWD',
  ST: 'FWD',
};

const RELATED_ROLES: Record<string, string[]> = {
  GK: [],
  CB: ['CDM', 'LB', 'RB'],
  LB: ['LWB', 'LM', 'CB'],
  RB: ['RWB', 'RM', 'CB'],
  LWB: ['LB', 'LM', 'LW'],
  RWB: ['RB', 'RM', 'RW'],
  CDM: ['CM', 'CB'],
  CM: ['CDM', 'CAM', 'LM', 'RM'],
  CAM: ['CM', 'CF', 'LW', 'RW', 'ST'],
  LM: ['LW', 'LWB', 'LB', 'CM'],
  RM: ['RW', 'RWB', 'RB', 'CM'],
  LW: ['LM', 'LF', 'CF', 'ST', 'CAM', 'RW'],
  RW: ['RM', 'RF', 'CF', 'ST', 'CAM', 'LW'],
  CF: ['ST', 'CAM', 'LW', 'RW'],
  ST: ['CF', 'LW', 'RW', 'LF', 'RF'],
};

export function getPositionGroup(pos: string): PositionGroup {
  return ROLE_GROUP_MAP[pos.toUpperCase()] ?? 'MID';
}

export function getPositionalSuitability(
  primaryPosition: string,
  secondaryPositions: string[],
  slotRole: string
): number {
  const prim = primaryPosition.toUpperCase();
  const target = slotRole.toUpperCase();
  const secs = secondaryPositions.map((s) => s.toUpperCase());

  if (prim === target) return 1.0;
  if (secs.includes(target)) return 0.92;

  // GK mismatch penalty is strict
  if (prim === 'GK' || target === 'GK') return 0.2;

  if (RELATED_ROLES[prim]?.includes(target) || RELATED_ROLES[target]?.includes(prim)) {
    return 0.82;
  }

  const primGroup = getPositionGroup(prim);
  const targetGroup = getPositionGroup(target);
  if (primGroup === targetGroup) return 0.78;

  // Adjacent tactical lines (DEF<->MID or MID<->FWD)
  if (
    (primGroup === 'DEF' && targetGroup === 'MID') ||
    (primGroup === 'MID' && targetGroup === 'DEF') ||
    (primGroup === 'MID' && targetGroup === 'FWD') ||
    (primGroup === 'FWD' && targetGroup === 'MID')
  ) {
    return 0.58;
  }

  return 0.35;
}

/**
 * Hungarian algorithm (rectangular max-weight assignment) for assigning
 * `squad.length` unique players to `11` formation slots.
 * Runs in O(S^2 * P) with S = 11, taking < 1ms.
 */
export function solveOptimalFormation(
  squad: PurchasedPlayerDTO[],
  formation: FormationName
): { assigned: AssignedSlotDTO[]; bench: PurchasedPlayerDTO[]; reserves: PurchasedPlayerDTO[] } {
  const slots = FORMATIONS[formation];
  const nSlots = slots.length;
  const nPlayers = squad.length;

  if (nPlayers === 0) {
    return { assigned: [], bench: [], reserves: [] };
  }

  // Edge weight = effectiveRating * 1000 + suitability * 100
  // Using padded square matrix size = max(nSlots, nPlayers) with dummy 0 weights when nPlayers < nSlots
  const dim = Math.max(nSlots, nPlayers);
  const effectiveSlots = Math.min(nSlots, nPlayers);

  // Build cost matrix for Hungarian minimization: cost = MAX_SCORE - score
  const MAX_SCORE = 200_000;
  const cost: number[][] = Array.from({ length: dim }, () => Array(dim).fill(MAX_SCORE));
  const scores: number[][] = Array.from({ length: nSlots }, () => Array(nPlayers).fill(0));
  const suitMatrix: number[][] = Array.from({ length: nSlots }, () => Array(nPlayers).fill(0));
  const effMatrix: number[][] = Array.from({ length: nSlots }, () => Array(nPlayers).fill(0));

  for (let i = 0; i < nSlots; i++) {
    const slot = slots[i];
    for (let j = 0; j < nPlayers; j++) {
      const p = squad[j].player;
      const suit = getPositionalSuitability(p.primaryPosition, p.secondaryPositions, slot.role);
      const eff = Number((p.ovr * suit).toFixed(2));
      const score = Math.round(eff * 1000 + suit * 100);
      scores[i][j] = score;
      suitMatrix[i][j] = suit;
      effMatrix[i][j] = eff;
      cost[i][j] = MAX_SCORE - score;
    }
  }

  // Standard O(dim^3) Hungarian algorithm (1-indexed arrays)
  const u = new Array(dim + 1).fill(0);
  const v = new Array(dim + 1).fill(0);
  const pMatch = new Array(dim + 1).fill(0);
  const way = new Array(dim + 1).fill(0);

  for (let i = 1; i <= dim; i++) {
    pMatch[0] = i;
    let j0 = 0;
    const minv = new Array(dim + 1).fill(Infinity);
    const used = new Array(dim + 1).fill(false);

    do {
      used[j0] = true;
      const i0 = pMatch[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= dim; j++) {
        if (!used[j]) {
          const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) {
            minv[j] = cur;
            way[j] = j0;
          }
          if (minv[j] < delta) {
            delta = minv[j];
            j1 = j;
          }
        }
      }
      for (let j = 0; j <= dim; j++) {
        if (used[j]) {
          u[pMatch[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (pMatch[j0] !== 0);

    do {
      const j1 = way[j0];
      pMatch[j0] = pMatch[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const slotToPlayerIdx = new Array(nSlots).fill(-1);
  for (let j = 1; j <= dim; j++) {
    const i = pMatch[j];
    if (i >= 1 && i <= nSlots && j >= 1 && j <= nPlayers) {
      slotToPlayerIdx[i - 1] = j - 1;
    }
  }

  const usedPlayerIndices = new Set<number>();
  const assigned: AssignedSlotDTO[] = [];

  for (let i = 0; i < nSlots; i++) {
    const pIdx = slotToPlayerIdx[i];
    if (pIdx !== -1 && assigned.length < effectiveSlots) {
      usedPlayerIndices.add(pIdx);
      assigned.push({
        slot: slots[i],
        player: squad[pIdx],
        suitability: suitMatrix[i][pIdx],
        effectiveRating: effMatrix[i][pIdx],
      });
    }
  }

  const remaining = squad
    .filter((_, idx) => !usedPlayerIndices.has(idx))
    .sort((a, b) => b.player.ovr - a.player.ovr);

  const bench = remaining.slice(0, 7);
  const reserves = remaining.slice(7);

  return { assigned, bench, reserves };
}

export function scoreSquadForFormation(
  squad: PurchasedPlayerDTO[],
  formation: FormationName,
  minSquadSize = 15
): {
  assigned: AssignedSlotDTO[];
  bench: PurchasedPlayerDTO[];
  reserves: PurchasedPlayerDTO[];
  breakdown: TeamScoreBreakdown;
} {
  const { assigned, bench, reserves } = solveOptimalFormation(squad, formation);

  // Starting XI rating (0..100, normalized by 11 slots so incomplete XIs are penalized fairly)
  const totalEffective = assigned.reduce((acc, a) => acc + a.effectiveRating, 0);
  const startingXIRating = Number(Math.min(100, totalEffective / 11).toFixed(2));

  // Positional suitability (0..100)
  const totalSuitability = assigned.reduce((acc, a) => acc + a.suitability * 100, 0);
  const positionalSuitability = Number(Math.min(100, totalSuitability / 11).toFixed(2));

  // Bench quality (top 7 bench players normalized to 0..100)
  const benchSum = bench.reduce((acc, b) => acc + b.player.ovr, 0);
  const benchQuality = Number(Math.min(100, benchSum / 7).toFixed(2));

  // Squad balance (0..100): GK>=1 (25 pts), DEF>=4 (25 pts), MID>=4 (25 pts), FWD>=3 (25 pts), scaled by minSquadSize completion
  const counts = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const item of squad) {
    counts[item.player.positionGroup]++;
  }
  const gkScore = counts.GK >= 2 ? 25 : counts.GK === 1 ? 20 : 0;
  const defScore = Math.min(25, (counts.DEF / 5) * 25);
  const midScore = Math.min(25, (counts.MID / 5) * 25);
  const fwdScore = Math.min(25, (counts.FWD / 4) * 25);
  const completionRatio = Math.min(1, squad.length / Math.max(1, minSquadSize));
  const squadBalance = Number(((gkScore + defScore + midScore + fwdScore) * completionRatio).toFixed(2));

  const totalScore = Number(
    (
      startingXIRating * 0.6 +
      positionalSuitability * 0.15 +
      benchQuality * 0.15 +
      squadBalance * 0.1
    ).toFixed(2)
  );

  return {
    assigned,
    bench,
    reserves,
    breakdown: {
      startingXIRating,
      positionalSuitability,
      benchQuality,
      squadBalance,
      totalScore,
    },
  };
}

export function evaluateParticipantTeam(params: {
  participantId: string;
  managerName: string;
  club: ClubPreset;
  squad: PurchasedPlayerDTO[];
  remainingBudgetCents: number;
  totalSpentCents: number;
  minSquadSize: number;
}): TeamEvaluationResult {
  let bestFormation: FormationName = '4-3-3';
  let bestResult = scoreSquadForFormation(params.squad, '4-3-3', params.minSquadSize);

  for (const formation of ALL_FORMATION_NAMES) {
    const candidate = scoreSquadForFormation(params.squad, formation, params.minSquadSize);
    if (
      candidate.breakdown.totalScore > bestResult.breakdown.totalScore ||
      (candidate.breakdown.totalScore === bestResult.breakdown.totalScore &&
        candidate.breakdown.positionalSuitability > bestResult.breakdown.positionalSuitability)
    ) {
      bestFormation = formation;
      bestResult = candidate;
    }
  }

  let mostExpensivePlayer: { name: string; priceCents: number; ovr: number } | null = null;
  let bestValueSigning: { name: string; priceCents: number; ovr: number; valueRatio: number } | null = null;

  for (const item of params.squad) {
    if (!mostExpensivePlayer || item.purchasePriceCents > mostExpensivePlayer.priceCents) {
      mostExpensivePlayer = {
        name: item.player.displayName,
        priceCents: item.purchasePriceCents,
        ovr: item.player.ovr,
      };
    }
    const priceM = Math.max(0.5, item.purchasePriceCents / 100_000_000);
    const ratio = Number((item.player.ovr / priceM).toFixed(2));
    if (!bestValueSigning || ratio > bestValueSigning.valueRatio) {
      bestValueSigning = {
        name: item.player.displayName,
        priceCents: item.purchasePriceCents,
        ovr: item.player.ovr,
        valueRatio: ratio,
      };
    }
  }

  const avgGroup = (grp: PositionGroup) => {
    const list = bestResult.assigned.filter((a) => a.slot.group === grp);
    if (list.length === 0) return 0;
    return Number((list.reduce((s, a) => s + a.effectiveRating, 0) / list.length).toFixed(1));
  };

  return {
    participantId: params.participantId,
    managerName: params.managerName,
    club: params.club,
    bestFormation,
    startingXI: bestResult.assigned,
    bench: bestResult.bench,
    reserves: bestResult.reserves,
    breakdown: bestResult.breakdown,
    remainingBudgetCents: params.remainingBudgetCents,
    totalSpentCents: params.totalSpentCents,
    squadCount: params.squad.length,
    meetsMinimumSquad: params.squad.length >= params.minSquadSize,
    awards: {
      mostExpensivePlayer,
      bestValueSigning,
      attackRating: avgGroup('FWD'),
      midfieldRating: avgGroup('MID'),
      defenceRating: avgGroup('DEF'),
      gkRating: avgGroup('GK'),
    },
  };
}

export function rankTeams(results: TeamEvaluationResult[]): TeamEvaluationResult[] {
  return [...results].sort((a, b) => {
    if (a.meetsMinimumSquad !== b.meetsMinimumSquad) {
      return a.meetsMinimumSquad ? -1 : 1;
    }
    if (b.breakdown.totalScore !== a.breakdown.totalScore) {
      return b.breakdown.totalScore - a.breakdown.totalScore;
    }
    if (b.breakdown.positionalSuitability !== a.breakdown.positionalSuitability) {
      return b.breakdown.positionalSuitability - a.breakdown.positionalSuitability;
    }
    if (b.breakdown.startingXIRating !== a.breakdown.startingXIRating) {
      return b.breakdown.startingXIRating - a.breakdown.startingXIRating;
    }
    return b.remainingBudgetCents - a.remainingBudgetCents;
  });
}
