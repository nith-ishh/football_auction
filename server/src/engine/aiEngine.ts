import {
  AIDifficulty,
  ActiveLotDTO,
  ALLOWED_BID_INCREMENT_CENTS,
  PlayerDTO,
  PositionGroup,
  RoomConfigDTO,
  RoomParticipantDTO,
  computeSmartBudgetProtection,
} from '@faa/shared';

export interface AIDecision {
  action: 'BID' | 'PASS_PERMANENT' | 'WAIT';
  bidAmountCents?: number;
  delayMs: number;
}

/**
 * Evaluates an AI manager's valuation and decision for the active lot.
 * Strictly obeys the same budget protection, squad capacity, and increment rules as humans.
 * Never reads human private shortlists.
 */
export function evaluateAIBidDecision(params: {
  bot: RoomParticipantDTO;
  lot: ActiveLotDTO;
  config: RoomConfigDTO;
  remainingPoolCount: number;
}): AIDecision {
  const { bot, lot, config, remainingPoolCount } = params;
  const difficulty: AIDifficulty = bot.aiDifficulty ?? config.aiDifficulty ?? 'MEDIUM';
  const player: PlayerDTO = lot.player;

  if (lot.highestBidderId === bot.id || bot.hasPermanentPass) {
    return { action: 'WAIT', delayMs: 1000 };
  }
  if (bot.squadCount >= config.maxSquadSize) {
    return { action: 'PASS_PERMANENT', delayMs: 600 };
  }

  const hasGK = bot.squad.some((s) => s.player.positionGroup === 'GK');
  const protection = computeSmartBudgetProtection({
    remainingBudgetCents: bot.remainingBudgetCents,
    currentSquadSize: bot.squadCount,
    minSquadSize: config.minSquadSize,
    maxSquadSize: config.maxSquadSize,
    minAcquisitionPriceCents: config.minAcquisitionPriceCents,
    enforcePositionMinimums: config.enforcePositionMinimums,
    hasGoalkeeper: hasGK,
    activePlayerGroup: player.positionGroup,
  });

  const requiredMin = lot.nextMinimumBidCents;
  if (requiredMin > protection.maxAllowedBidCents) {
    return { action: 'PASS_PERMANENT', delayMs: 500 };
  }

  // Count positional saturation in bot's current squad
  const posCounts: Record<PositionGroup, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const item of bot.squad) {
    posCounts[item.player.positionGroup]++;
  }

  const targetCounts: Record<PositionGroup, number> = {
    GK: 2,
    DEF: Math.ceil(config.minSquadSize * 0.35),
    MID: Math.ceil(config.minSquadSize * 0.35),
    FWD: Math.ceil(config.minSquadSize * 0.25),
  };

  const posNeedRatio = Math.max(
    0.35,
    (targetCounts[player.positionGroup] - posCounts[player.positionGroup] + 1) /
      Math.max(1, targetCounts[player.positionGroup])
  );

  // Intrinsic valuation scaled by OVR, starting budget, and squad progress
  const slotsLeftToMin = Math.max(1, config.minSquadSize - bot.squadCount);
  const avgBudgetPerSlot = bot.remainingBudgetCents / Math.max(slotsLeftToMin, 1);

  // OVR multiplier: 95+ OVR -> ~2.5x avg slot budget, 85 -> ~1.1x, 78 -> ~0.55x
  const ovrFactor = Math.pow(Math.max(0.3, (player.ovr - 68) / 22), 2.1);

  // Compare against current squad quality at same position
  const sameGroupPlayers = bot.squad
    .filter((s) => s.player.positionGroup === player.positionGroup)
    .map((s) => s.player.ovr);
  const avgSamePosOvr =
    sameGroupPlayers.length > 0
      ? sameGroupPlayers.reduce((a, b) => a + b, 0) / sameGroupPlayers.length
      : 76;
  const upgradeBonus = player.ovr > avgSamePosOvr + 3 ? 1.22 : player.ovr < avgSamePosOvr - 4 ? 0.68 : 1.0;

  let noiseMultiplier = 1.0;
  let maxReactionDelay = 1900;
  if (difficulty === 'EASY') {
    // Easy bots over/under-value noisily and pass earlier
    noiseMultiplier = 0.72 + Math.random() * 0.48;
    maxReactionDelay = 2600;
  } else if (difficulty === 'MEDIUM') {
    noiseMultiplier = 0.88 + Math.random() * 0.28;
    maxReactionDelay = 1800;
  } else {
    // Expert bots value marquee stars efficiently and avoid overpaying late
    const scarcityBoost = remainingPoolCount < 35 && bot.squadCount < config.minSquadSize ? 1.25 : 1.0;
    noiseMultiplier = (0.94 + Math.random() * 0.16) * scarcityBoost;
    maxReactionDelay = 1350;
  }

  // Emergency GK premium if still no GK late in auction
  const gkUrgency = !hasGK && player.positionGroup === 'GK' && bot.squadCount >= config.minSquadSize - 3 ? 1.55 : 1.0;

  const rawMaxWillingCents = Math.round(
    avgBudgetPerSlot * ovrFactor * posNeedRatio * upgradeBonus * noiseMultiplier * gkUrgency
  );
  const cappedWillingCents = Math.min(protection.maxAllowedBidCents, rawMaxWillingCents);

  // Ensure bot never bids below base price or required min, and always uses one of the 5 allowed fixed increments
  if (requiredMin <= cappedWillingCents && requiredMin >= lot.basePriceCents) {
    let chosenBid = requiredMin;
    if (lot.highestBidderId && difficulty === 'EXPERT' && Math.random() < 0.25) {
      const jumpOption = lot.currentBidCents + ALLOWED_BID_INCREMENT_CENTS[3]; // +$1M
      if (jumpOption <= cappedWillingCents) {
        chosenBid = jumpOption;
      }
    }
    return {
      action: 'BID',
      bidAmountCents: chosenBid,
      delayMs: 650 + Math.floor(Math.random() * maxReactionDelay),
    };
  }

  return {
    action: 'PASS_PERMANENT',
    delayMs: 700 + Math.floor(Math.random() * 900),
  };
}
