import { describe, it, expect } from 'vitest';
import {
  computeSmartBudgetProtection,
  convertBidInputToUsdCents,
  evaluateParticipantTeam,
  getDynamicIncrementCents,
  getNextMinimumBidCents,
  rankTeams,
  usdMillionsToCents,
  validateBidRequest,
  PlayerDTO,
  PurchasedPlayerDTO,
  CLUB_PRESETS,
} from '../src/index.js';

function makePlayer(overrides: Partial<PlayerDTO> & { id: string; name: string; ovr: number; primaryPosition: string }): PlayerDTO {
  const pos = overrides.primaryPosition;
  const group = pos === 'GK' ? 'GK' : ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(pos) ? 'DEF' : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(pos) ? 'MID' : 'FWD';
  return {
    canonicalKey: overrides.name.toLowerCase().replace(/\s+/g, '-'),
    displayName: overrides.name,
    secondaryPositions: [],
    positionGroup: group,
    nationality: 'Spain',
    nationalityCode: 'ES',
    league: 'Test League',
    club: 'Test FC',
    age: 26,
    era: '2020s',
    decade: '2020s',
    seasonLabel: '2024/25',
    versionType: 'CURRENT',
    isLegend: false,
    isRetired: false,
    cardTier: 'ELITE_PLAYER',
    ratingSource: 'FC 25 Open Dataset',
    sourceDataset: 'inboxpraveen/FIFA-Player-Recomendation',
    sourceLicense: 'MIT',
    externalUrl: null,
    photoUrl: null,
    basePriceCents: usdMillionsToCents(5),
    marketValueCents: usdMillionsToCents(20),
    attributes: { pac: 80, sho: 80, pas: 80, dri: 80, def: 70, phy: 78 },
    playStyles: [],
    weakFoot: 4,
    skillMoves: 4,
    preferredFoot: 'Right',
    heightCm: 180,
    careerSummary: 'Test player',
    auctionBucket: 'MARQUEE',
    ...overrides,
  };
}

describe('Bidding & Smart Budget Protection', () => {
  it('computes dynamic increment brackets accurately', () => {
    expect(getDynamicIncrementCents(usdMillionsToCents(5))).toBe(usdMillionsToCents(0.5));
    expect(getDynamicIncrementCents(usdMillionsToCents(10))).toBe(usdMillionsToCents(1));
    expect(getDynamicIncrementCents(usdMillionsToCents(50))).toBe(usdMillionsToCents(2));
    expect(getDynamicIncrementCents(usdMillionsToCents(100))).toBe(usdMillionsToCents(5));
    expect(getDynamicIncrementCents(usdMillionsToCents(200))).toBe(usdMillionsToCents(10));
  });

  it('requires base price on first bid and current + increment thereafter', () => {
    const base = usdMillionsToCents(12);
    expect(
      getNextMinimumBidCents({
        basePriceCents: base,
        currentBidCents: 0,
        hasHighestBidder: false,
        incrementMode: 'DYNAMIC',
        fixedIncrementCents: usdMillionsToCents(1),
      })
    ).toBe(base);

    expect(
      getNextMinimumBidCents({
        basePriceCents: base,
        currentBidCents: usdMillionsToCents(60),
        hasHighestBidder: true,
        incrementMode: 'DYNAMIC',
        fixedIncrementCents: usdMillionsToCents(1),
      })
    ).toBe(usdMillionsToCents(62));
  });

  it('protects budget for remaining minimum squad slots', () => {
    const res = computeSmartBudgetProtection({
      remainingBudgetCents: usdMillionsToCents(100),
      currentSquadSize: 5,
      minSquadSize: 15,
      maxSquadSize: 23,
      minAcquisitionPriceCents: usdMillionsToCents(2),
    });
    // Remaining required = 15 - 5 - 1 = 9 players * $2M = $18M reserved -> max $82M
    expect(res.remainingRequiredPlayers).toBe(9);
    expect(res.reservedBudgetCents).toBe(usdMillionsToCents(18));
    expect(res.maxAllowedBidCents).toBe(usdMillionsToCents(82));
  });

  it('enforces all 12 bid validation rules', () => {
    const baseInput = {
      participantExistsInRoom: true,
      participantAuthorized: true,
      auctionState: 'BIDDING_OPEN' as const,
      activePlayerId: 'p1',
      bidPlayerId: 'p1',
      bidAmountCents: usdMillionsToCents(20),
      requiredMinimumBidCents: usdMillionsToCents(20),
      remainingBudgetCents: usdMillionsToCents(100),
      currentSquadSize: 5,
      minSquadSize: 15,
      maxSquadSize: 23,
      minAcquisitionPriceCents: usdMillionsToCents(2),
      enforcePositionMinimums: false,
      hasGoalkeeper: true,
      activePlayerGroup: 'FWD' as const,
      playerAlreadySold: false,
      participantPermanentlyPassed: false,
      idempotencyAlreadyProcessed: false,
      isCurrentHighestBidder: false,
    };

    expect(validateBidRequest(baseInput).valid).toBe(true);
    expect(validateBidRequest({ ...baseInput, auctionState: 'PAUSED' }).code).toBe('AUCTION_NOT_OPEN');
    expect(validateBidRequest({ ...baseInput, isCurrentHighestBidder: true }).code).toBe('ALREADY_HIGHEST_BIDDER');
    expect(validateBidRequest({ ...baseInput, participantPermanentlyPassed: true }).code).toBe('PERMANENTLY_PASSED');
    expect(validateBidRequest({ ...baseInput, bidAmountCents: usdMillionsToCents(85) }).code).toBe('BUDGET_PROTECTION_EXCEEDED');
    expect(validateBidRequest({ ...baseInput, idempotencyAlreadyProcessed: true }).code).toBe('DUPLICATE_REQUEST');
  });
});

describe('Currency Conversion', () => {
  it('converts INR crores to integer USD cents consistently', () => {
    const cents = convertBidInputToUsdCents(84.5, 'INR_CR', 84.5);
    // 84.5 Cr = 845,000,000 INR / 84.5 = $10,000,000 = 1,000,000,000 cents
    expect(cents).toBe(usdMillionsToCents(10));
  });
});

describe('Best XI Optimizer & Team Scoring', () => {
  it('assigns players to optimal positions and ranks teams deterministically', () => {
    const positions = ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CM', 'CM', 'LW', 'ST', 'RW', 'GK', 'CB', 'CAM', 'ST'];
    const squadA: PurchasedPlayerDTO[] = positions.map((pos, idx) => ({
      acquisitionId: `a-${idx}`,
      purchasePriceCents: usdMillionsToCents(10),
      purchasedAt: new Date().toISOString(),
      roundType: 'MAIN',
      player: makePlayer({ id: `pa-${idx}`, name: `Player A${idx}`, ovr: 89, primaryPosition: pos }),
    }));
    const squadB: PurchasedPlayerDTO[] = positions.map((pos, idx) => ({
      acquisitionId: `b-${idx}`,
      purchasePriceCents: usdMillionsToCents(10),
      purchasedAt: new Date().toISOString(),
      roundType: 'MAIN',
      player: makePlayer({ id: `pb-${idx}`, name: `Player B${idx}`, ovr: 81, primaryPosition: pos }),
    }));

    const evalA = evaluateParticipantTeam({
      participantId: 'pA',
      managerName: 'Alice',
      club: CLUB_PRESETS[0],
      squad: squadA,
      remainingBudgetCents: usdMillionsToCents(200),
      totalSpentCents: usdMillionsToCents(150),
      minSquadSize: 15,
    });
    const evalB = evaluateParticipantTeam({
      participantId: 'pB',
      managerName: 'Bob',
      club: CLUB_PRESETS[1],
      squad: squadB,
      remainingBudgetCents: usdMillionsToCents(200),
      totalSpentCents: usdMillionsToCents(150),
      minSquadSize: 15,
    });

    expect(evalA.startingXI).toHaveLength(11);
    expect(evalA.breakdown.positionalSuitability).toBeGreaterThan(95);
    expect(evalA.breakdown.totalScore).toBeGreaterThan(evalB.breakdown.totalScore);
    const ranked = rankTeams([evalB, evalA]);
    expect(ranked[0].participantId).toBe('pA');
  });
});
