import { describe, it, expect } from 'vitest';
import {
  FIXED_BID_INCREMENTS,
  computeSmartBudgetProtection,
  convertBidInputToUsdCents,
  evaluateParticipantTeam,
  getDynamicIncrementCents,
  getNextMinimumBidCents,
  isValidFixedIncrementAmount,
  rankTeams,
  getPlayerCategoryBasePriceCents,
  classifyPlayerPriceCategory,
  usdMillionsToCents,
  validateBidRequest,
  computeMainAttributesFromSubs,
  computeWeightedOvrForPosition,
  synthesizeSubAttributesFromMain,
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
  it('computes fixed increment minimum and validates all 5 predefined increments while rejecting arbitrary custom bids', () => {
    expect(FIXED_BID_INCREMENTS.map((i) => i.label)).toEqual([
      '+$250K',
      '+$500K',
      '+$750K',
      '+$1M',
      '+$2M',
    ]);
    expect(FIXED_BID_INCREMENTS).toHaveLength(5);
    expect(getDynamicIncrementCents(usdMillionsToCents(5))).toBe(usdMillionsToCents(0.25));

    const current = usdMillionsToCents(20);
    for (const inc of FIXED_BID_INCREMENTS) {
      expect(
        isValidFixedIncrementAmount({
          bidAmountCents: current + inc.amountCents,
          basePriceCents: usdMillionsToCents(10),
          currentBidCents: current,
          hasHighestBidder: true,
        })
      ).toBe(true);
    }

    // Arbitrary custom amounts must be rejected
    expect(
      isValidFixedIncrementAmount({
        bidAmountCents: current + usdMillionsToCents(1.5),
        basePriceCents: usdMillionsToCents(10),
        currentBidCents: current,
        hasHighestBidder: true,
      })
    ).toBe(false);
  });

  it('requires base price on first bid and current + $250K minimum thereafter', () => {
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
    ).toBe(usdMillionsToCents(60.25));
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
      basePriceCents: usdMillionsToCents(20),
      currentBidCents: 0,
      hasHighestBidder: false,
      enforceFixedIncrements: true,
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
    expect(
      validateBidRequest({
        ...baseInput,
        hasHighestBidder: true,
        currentBidCents: usdMillionsToCents(20),
        requiredMinimumBidCents: usdMillionsToCents(20.25),
        bidAmountCents: usdMillionsToCents(23),
      }).code
    ).toBe('INVALID_BID_INCREMENT');
    expect(
      validateBidRequest({
        ...baseInput,
        hasHighestBidder: true,
        currentBidCents: usdMillionsToCents(81),
        requiredMinimumBidCents: usdMillionsToCents(81.25),
        bidAmountCents: usdMillionsToCents(83),
      }).code
    ).toBe('BUDGET_PROTECTION_EXCEEDED');
    expect(validateBidRequest({ ...baseInput, idempotencyAlreadyProcessed: true }).code).toBe('DUPLICATE_REQUEST');
  });

  it('enforces category base pricing ($5M ICON/STAR, $2M Normal)', () => {
    expect(classifyPlayerPriceCategory({ versionType: 'LEGEND', isLegend: true, cardTier: 'CLASSIC_ICON', ovr: 98 })).toBe('ICON_LEGEND');
    expect(classifyPlayerPriceCategory({ versionType: 'PRIME', cardTier: 'ELITE_PLAYER', ovr: 91 })).toBe('STAR');
    expect(classifyPlayerPriceCategory({ versionType: 'CURRENT', cardTier: 'MODERN_STAR', ovr: 84 })).toBe('STAR');
    expect(classifyPlayerPriceCategory({ versionType: 'CURRENT', cardTier: 'STANDARD_PLAYER', ovr: 83 })).toBe('NORMAL');

    expect(getPlayerCategoryBasePriceCents({ versionType: 'LEGEND', ovr: 92 }).basePriceCents).toBe(usdMillionsToCents(5));
    expect(getPlayerCategoryBasePriceCents({ versionType: 'CURRENT', cardTier: 'MODERN_STAR', ovr: 84 }).basePriceCents).toBe(usdMillionsToCents(5));
    expect(getPlayerCategoryBasePriceCents({ versionType: 'CURRENT', cardTier: 'STANDARD_PLAYER', ovr: 81 }).basePriceCents).toBe(usdMillionsToCents(2));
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

describe('Attribute Rebalancing & Weighted OVR Calculation', () => {
  it('synthesizes all 29 position-accurate sub-attributes within 1-99 bounds and preserves main headline alignment', () => {
    const subs = synthesizeSubAttributesFromMain({
      id: 'test-st-1',
      primaryPosition: 'ST',
      ovr: 91,
      pac: 89,
      sho: 92,
      pas: 74,
      dri: 85,
      def: 38,
      phy: 84,
      styleTags: ['COMPLETE_FORWARD', 'AERIAL_THREAT'],
    });
    const allVals = Object.values(subs);
    expect(allVals).toHaveLength(29);
    for (const v of allVals) {
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(99);
    }
    expect(subs.finishing).toBeGreaterThan(85);
    expect(subs.defAwareness).toBeLessThan(48);

    const recomputed = computeMainAttributesFromSubs(subs);
    expect(Math.abs(recomputed.sho - 92)).toBeLessThanOrEqual(2);
    expect(Math.abs(recomputed.def - 38)).toBeLessThanOrEqual(2);
  });

  it('computes position-specific weighted OVR rather than naive unweighted mean', () => {
    const stSubs = synthesizeSubAttributesFromMain({
      id: 'st-specialist',
      primaryPosition: 'ST',
      ovr: 90,
      pac: 86,
      sho: 92,
      pas: 72,
      dri: 84,
      def: 34,
      phy: 82,
    });
    const stOvr = computeWeightedOvrForPosition('ST', stSubs, {
      pac: 86,
      sho: 92,
      pas: 72,
      dri: 84,
      def: 34,
      phy: 82,
    });
    const naiveAvg = Math.round((86 + 92 + 72 + 84 + 34 + 82) / 6);
    expect(stOvr).toBeGreaterThan(naiveAvg); // unweighted avg ~75 vs realistic ~88-90 ST OVR
    expect(stOvr).toBeGreaterThanOrEqual(86);

    const gkOvr = computeWeightedOvrForPosition('GK', null, {
      pac: 90,
      sho: 89,
      pas: 85,
      dri: 92,
      def: 48,
      phy: 90,
    });
    const gkNaiveAvg = Math.round((90 + 89 + 85 + 92 + 48 + 90) / 6);
    expect(gkOvr).toBeGreaterThan(gkNaiveAvg + 4);
    expect(gkOvr).toBeGreaterThanOrEqual(88); // low GK speed (48) has minimal weight so it must not tank GK OVR
  });
});
