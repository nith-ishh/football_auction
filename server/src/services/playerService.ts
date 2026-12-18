import { Player, Prisma, PrismaClient } from '@prisma/client';
import {
  AttributeStatus,
  CardTier,
  OutfieldSubAttributes,
  PlayerDTO,
  PlayerPriceCategory,
  PlayerVersionType,
  PositionGroup,
  RoomConfigDTO,
  classifyPlayerPriceCategory,
  getPositionGroup,
} from '@faa/shared';

function safeParseSubAttributes(jsonStr: string | undefined): OutfieldSubAttributes | null {
  if (!jsonStr || jsonStr === '{}') return null;
  try {
    const parsed = JSON.parse(jsonStr);
    return parsed && typeof parsed.finishing === 'number' ? (parsed as OutfieldSubAttributes) : null;
  } catch {
    return null;
  }
}

function safeParseArray(jsonStr: string): string[] {
  try {
    const parsed = JSON.parse(jsonStr);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function toPlayerDTO(row: Player): PlayerDTO {
  return {
    id: row.id,
    canonicalKey: row.canonicalKey,
    name: row.name,
    displayName: row.displayName,
    ovr: row.ovr,
    primaryPosition: row.primaryPosition,
    secondaryPositions: safeParseArray(row.secondaryPositions),
    positionGroup: row.positionGroup as PositionGroup,
    nationality: row.nationality,
    nationalityCode: row.nationalityCode,
    league: row.league,
    club: row.club,
    age: row.age,
    era: row.era,
    decade: row.decade,
    seasonLabel: row.seasonLabel,
    versionType: row.versionType as PlayerVersionType,
    isLegend: row.isLegend,
    isRetired: row.isRetired,
    cardTier: row.cardTier as CardTier,
    ratingSource: row.ratingSource,
    sourceDataset: row.sourceDataset,
    sourceLicense: row.sourceLicense,
    externalUrl: row.externalUrl,
    photoUrl: row.photoUrl,
    photoSource: (row as any).photoSource ?? null,
    photoAttribution: (row as any).photoAttribution ?? null,
    priceCategory: ((row as any).priceCategory as PlayerPriceCategory) || classifyPlayerPriceCategory(row),
    basePriceCents: Number(row.basePriceCents),
    marketValueCents: Number(row.marketValueCents),
    attributes: {
      pac: row.pac,
      sho: row.sho,
      pas: row.pas,
      dri: row.dri,
      def: row.def,
      phy: row.phy,
      gkDiving: row.gkDiving,
      gkHandling: row.gkHandling,
      gkKicking: row.gkKicking,
      gkPositioning: row.gkPositioning,
      gkReflexes: row.gkReflexes,
      gkSpeed: row.gkSpeed,
    },
    subAttributes: safeParseSubAttributes((row as any).subAttributesJson),
    attributeStatus: ((row as any).attributeStatus as AttributeStatus) || 'VERIFIED',
    attributeMethodology: (row as any).attributeMethodology || row.ratingSource,
    playStyles: safeParseArray(row.playStyles),
    weakFoot: row.weakFoot,
    skillMoves: row.skillMoves,
    preferredFoot: row.preferredFoot,
    heightCm: row.heightCm,
    careerSummary: row.careerSummary,
    auctionBucket: row.auctionBucket,
  };
}

export interface PlayerQueryFilters {
  search?: string;
  versionType?: string; // CURRENT | PRIME | LEGEND | ALL
  isLegend?: boolean;
  isRetired?: boolean;
  decade?: string;
  league?: string;
  club?: string;
  nationality?: string;
  position?: string;
  positionGroup?: string;
  minRating?: number;
  maxRating?: number;
  minAge?: number;
  maxAge?: number;
  minBasePriceCents?: number;
  maxBasePriceCents?: number;
  minMarketValueCents?: number;
  maxMarketValueCents?: number;
  sortBy?: 'ovr' | 'basePrice' | 'marketValue' | 'name' | 'age';
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export async function queryPlayersPaginated(prisma: PrismaClient, filters: PlayerQueryFilters) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 24));

  const where: Prisma.PlayerWhereInput = {};
  if (filters.search?.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { displayName: { contains: q, mode: 'insensitive' } },
      { club: { contains: q, mode: 'insensitive' } },
      { nationality: { contains: q, mode: 'insensitive' } },
      { league: { contains: q, mode: 'insensitive' } },
    ];
  }
  if (filters.versionType && filters.versionType !== 'ALL') {
    where.versionType = filters.versionType;
  }
  if (filters.isLegend !== undefined) {
    where.isLegend = filters.isLegend;
  }
  if (filters.isRetired !== undefined) {
    where.isRetired = filters.isRetired;
  }
  if (filters.decade && filters.decade !== 'ALL') {
    where.decade = filters.decade;
  }
  if (filters.league && filters.league !== 'ALL') {
    where.league = filters.league;
  }
  if (filters.club && filters.club !== 'ALL') {
    where.club = { contains: filters.club, mode: 'insensitive' };
  }
  if (filters.nationality && filters.nationality !== 'ALL') {
    where.nationality = filters.nationality;
  }
  if (filters.position && filters.position !== 'ALL') {
    where.primaryPosition = filters.position;
  }
  if (filters.positionGroup && filters.positionGroup !== 'ALL') {
    where.positionGroup = filters.positionGroup;
  }
  if (filters.minRating !== undefined || filters.maxRating !== undefined) {
    where.ovr = {
      gte: filters.minRating ?? 0,
      lte: filters.maxRating ?? 99,
    };
  }
  if (filters.minAge !== undefined || filters.maxAge !== undefined) {
    const minA = filters.minAge ?? 15;
    const maxA = filters.maxAge ?? 50;
    if (minA > 15 || maxA < 45) {
      where.age = { gte: minA, lte: maxA };
    }
  }
  if (filters.minBasePriceCents !== undefined || filters.maxBasePriceCents !== undefined) {
    where.basePriceCents = {
      gte: filters.minBasePriceCents !== undefined ? BigInt(filters.minBasePriceCents) : undefined,
      lte: filters.maxBasePriceCents !== undefined ? BigInt(filters.maxBasePriceCents) : undefined,
    };
  }
  if (filters.minMarketValueCents !== undefined || filters.maxMarketValueCents !== undefined) {
    where.marketValueCents = {
      gte: filters.minMarketValueCents !== undefined ? BigInt(filters.minMarketValueCents) : undefined,
      lte: filters.maxMarketValueCents !== undefined ? BigInt(filters.maxMarketValueCents) : undefined,
    };
  }

  const sortDir = filters.sortDir === 'asc' ? 'asc' : 'desc';
  let orderBy: Prisma.PlayerOrderByWithRelationInput[] = [{ ovr: sortDir }, { name: 'asc' }];
  switch (filters.sortBy) {
    case 'basePrice':
      orderBy = [{ basePriceCents: sortDir }, { ovr: 'desc' }];
      break;
    case 'marketValue':
      orderBy = [{ marketValueCents: sortDir }, { ovr: 'desc' }];
      break;
    case 'name':
      orderBy = [{ name: sortDir }];
      break;
    case 'age':
      orderBy = [{ age: sortDir }, { ovr: 'desc' }];
      break;
    default:
      orderBy = [{ ovr: sortDir }, { name: 'asc' }];
  }

  const [total, items] = await Promise.all([
    prisma.player.count({ where }),
    prisma.player.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    items: items.map(toPlayerDTO),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export interface PositionCategorizable {
  id: string;
  primaryPosition?: string;
  positionGroup?: string;
}

/**
 * Categorizes players into GK, DEF, MID, FWD, shuffles each group independently,
 * randomizes the starting category, and interleaves proportionally so:
 * - No two consecutive players share a position group whenever >= 2 groups remain.
 * - No single position category is exhausted early before others.
 * - Empty position categories are skipped automatically.
 */
export function interleaveByPosition<T extends PositionCategorizable>(
  players: T[],
  rng: () => number = Math.random
): T[] {
  const buckets: Record<PositionGroup, T[]> = {
    GK: [],
    DEF: [],
    MID: [],
    FWD: [],
  };

  for (const p of players) {
    const grp: PositionGroup = p.primaryPosition
      ? getPositionGroup(p.primaryPosition)
      : ((p.positionGroup as PositionGroup) || 'MID');
    buckets[grp].push(p);
  }

  const queues: Record<PositionGroup, T[]> = {
    GK: shuffleWithRng(buckets.GK, rng),
    DEF: shuffleWithRng(buckets.DEF, rng),
    MID: shuffleWithRng(buckets.MID, rng),
    FWD: shuffleWithRng(buckets.FWD, rng),
  };

  const initialCounts: Record<PositionGroup, number> = {
    GK: queues.GK.length,
    DEF: queues.DEF.length,
    MID: queues.MID.length,
    FWD: queues.FWD.length,
  };

  const randomizedOrder: PositionGroup[] = shuffleWithRng<PositionGroup>(['GK', 'DEF', 'MID', 'FWD'], rng);
  const result: T[] = [];
  let lastGroup: PositionGroup | null = null;

  while (result.length < players.length) {
    const nonEmpty: PositionGroup[] = randomizedOrder.filter((g) => queues[g].length > 0);
    if (nonEmpty.length === 0) break;

    const eligible: PositionGroup[] =
      nonEmpty.length > 1 && lastGroup
        ? nonEmpty.filter((g) => g !== lastGroup)
        : nonEmpty;

    // Pick category with highest remaining / initial ratio so categories finish evenly
    let bestGroup: PositionGroup = eligible[0];
    let bestRatio = -1;
    for (const g of eligible) {
      const ratio = queues[g].length / Math.max(1, initialCounts[g]);
      if (ratio > bestRatio + 1e-9) {
        bestRatio = ratio;
        bestGroup = g;
      }
    }

    const nextPlayer = queues[bestGroup].shift();
    if (nextPlayer) {
      result.push(nextPlayer);
      lastGroup = bestGroup;
    }
  }

  return result;
}

function seededRandom(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function buildEligiblePoolAndQueue(
  prisma: PrismaClient,
  config: RoomConfigDTO,
  randomSeed: string,
  hostSelectedIds?: string[]
): Promise<{
  eligibleCount: number;
  selectedQueueIds: string[];
  positionCounts: Record<PositionGroup, number>;
  validationError: string | null;
}> {
  const where: Prisma.PlayerWhereInput = {
    ovr: {
      gte: config.minRating,
      lte: config.maxRating,
    },
  };

  if (config.mode === 'LEGENDS_ONLY') {
    where.versionType = 'LEGEND';
  } else if (config.mode === 'CURRENT_PLAYERS') {
    where.versionType = 'CURRENT';
  } else if (config.mode === 'PRIME_PLAYERS') {
    where.versionType = { in: ['PRIME', 'LEGEND'] };
  } else if (config.versionFilter !== 'ALL') {
    if (config.versionFilter === 'PRIME') {
      // Prime mode prioritizes Prime + Legend + Current stars
      where.versionType = { in: ['PRIME', 'LEGEND', 'CURRENT'] };
    } else {
      where.versionType = config.versionFilter;
    }
  }

  if (config.eras.length > 0 && !config.eras.includes('ALL')) {
    where.decade = { in: config.eras };
  }
  if (config.leagues.length > 0 && !config.leagues.includes('ALL')) {
    where.league = { in: config.leagues };
  }
  if (config.nationalities.length > 0 && !config.nationalities.includes('ALL')) {
    where.nationality = { in: config.nationalities };
  }
  if (config.positions.length > 0 && !config.positions.includes('ALL')) {
    where.OR = [
      { primaryPosition: { in: config.positions } },
      { positionGroup: { in: config.positions } },
    ];
  }

  type CandidateRow = {
    id: string;
    canonicalKey: string;
    name: string;
    ovr: number;
    positionGroup: string;
    versionType: string;
    auctionBucket: string;
  };

  const rawCandidates: CandidateRow[] = await prisma.player.findMany({
    where,
    select: {
      id: true,
      canonicalKey: true,
      name: true,
      ovr: true,
      positionGroup: true,
      versionType: true,
      auctionBucket: true,
    },
    orderBy: [{ ovr: 'desc' }, { name: 'asc' }],
  });

  // Deduplicate by canonicalKey unless fantasy duplicates are allowed
  let candidates: CandidateRow[] = rawCandidates;
  if (!config.allowDuplicatePlayers) {
    const versionPriority: Record<string, number> =
      config.versionFilter === 'CURRENT'
        ? { CURRENT: 3, PRIME: 2, LEGEND: 1 }
        : config.versionFilter === 'LEGEND'
          ? { LEGEND: 3, PRIME: 2, CURRENT: 1 }
          : { LEGEND: 3, PRIME: 2, CURRENT: 1 };

    const bestByCanonical = new Map<string, CandidateRow>();
    for (const p of rawCandidates) {
      const existing = bestByCanonical.get(p.canonicalKey);
      if (!existing) {
        bestByCanonical.set(p.canonicalKey, p);
      } else {
        const curPri = versionPriority[p.versionType] ?? 0;
        const exPri = versionPriority[existing.versionType] ?? 0;
        if (curPri > exPri || (curPri === exPri && p.ovr > existing.ovr)) {
          bestByCanonical.set(p.canonicalKey, p);
        }
      }
    }
    candidates = Array.from(bestByCanonical.values());
  }

  const minRequiredTotal = config.maxParticipants * config.minSquadSize;
  const targetPoolSize = Math.min(config.playerPoolSize, candidates.length);

  let validationError: string | null = null;
  if (candidates.length < minRequiredTotal) {
    validationError = `Pool only has ${candidates.length} unique players, but ${config.maxParticipants} teams × ${config.minSquadSize} minimum squad requires at least ${minRequiredTotal} players.`;
  }

  const rng = seededRandom(randomSeed);

  // Ensure positional diversity in selected pool (at least ~12% GK, ~32% DEF, ~32% MID, ~24% FWD)
  const byGroup: Record<PositionGroup, CandidateRow[]> = {
    GK: [],
    DEF: [],
    MID: [],
    FWD: [],
  };
  for (const c of candidates) {
    const grp = (c.positionGroup as PositionGroup) || 'MID';
    byGroup[grp].push(c);
  }

  const selected: CandidateRow[] = [];
  const selectedIdSet = new Set<string>();

  if (config.queueOrder === 'HOST_SELECTED' && hostSelectedIds && hostSelectedIds.length > 0) {
    const byId = new Map(candidates.map((c) => [c.id, c]));
    for (const id of hostSelectedIds) {
      const p = byId.get(id);
      if (p && !selectedIdSet.has(p.id)) {
        selected.push(p);
        selectedIdSet.add(p.id);
      }
    }
  }

  // Reserve minimum representation per position group
  const quotas: Record<PositionGroup, number> = {
    GK: Math.max(Math.ceil(config.maxParticipants * 2), Math.floor(targetPoolSize * 0.11)),
    DEF: Math.floor(targetPoolSize * 0.32),
    MID: Math.floor(targetPoolSize * 0.32),
    FWD: Math.floor(targetPoolSize * 0.25),
  };

  for (const grp of ['GK', 'DEF', 'MID', 'FWD'] as PositionGroup[]) {
    const groupTop = byGroup[grp].slice(0, Math.min(byGroup[grp].length, Math.max(quotas[grp] * 2, 20)));
    const picked = shuffleWithRng(groupTop, rng).slice(0, quotas[grp]);
    // Always keep top marquee stars first before shuffling lower tiers
    const marqueeInGroup = byGroup[grp].slice(0, Math.min(8, quotas[grp]));
    for (const p of [...marqueeInGroup, ...picked]) {
      if (selected.length >= targetPoolSize) break;
      if (!selectedIdSet.has(p.id)) {
        selected.push(p);
        selectedIdSet.add(p.id);
      }
    }
  }

  // Fill remainder with highest rated / diverse candidates
  for (const c of candidates) {
    if (selected.length >= targetPoolSize) break;
    if (!selectedIdSet.has(c.id)) {
      selected.push(c);
      selectedIdSet.add(c.id);
    }
  }

  // Apply requested queue ordering
  let ordered: CandidateRow[] = selected;
  if (config.queueOrder === 'RATING_DESC') {
    ordered = [...selected].sort((a, b) => b.ovr - a.ovr || a.name.localeCompare(b.name));
  } else if (config.queueOrder === 'RANDOM') {
    ordered = interleaveByPosition(selected, rng);
  } else if (config.queueOrder === 'ERA_SETS') {
    const legends = interleaveByPosition(selected.filter((p) => p.versionType === 'LEGEND'), rng);
    const primes = interleaveByPosition(selected.filter((p) => p.versionType === 'PRIME'), rng);
    const current = interleaveByPosition(selected.filter((p) => p.versionType === 'CURRENT'), rng);
    ordered = [...legends, ...primes, ...current];
  } else if (config.queueOrder === 'MARQUEE_THEN_POSITION') {
    const marquee = interleaveByPosition(selected.filter((p) => p.ovr >= 90), rng);
    const marqueeIds = new Set(marquee.map((m) => m.id));
    const rest = selected.filter((p) => !marqueeIds.has(p.id));
    ordered = [...marquee, ...interleaveByPosition(rest, rng)];
  }

  const positionCounts: Record<PositionGroup, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const p of ordered) {
    positionCounts[(p.positionGroup as PositionGroup) || 'MID']++;
  }

  return {
    eligibleCount: candidates.length,
    selectedQueueIds: ordered.map((p) => p.id),
    positionCounts,
    validationError,
  };
}
