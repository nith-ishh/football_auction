import { AuctionState, CardTier, IncrementMode, PlayerPriceCategory, PlayerVersionType, PositionGroup } from './types.js';
import { usdMillionsToCents } from './currency.js';

export const FIXED_BID_INCREMENTS = [
  { label: '+$250K', amountCents: usdMillionsToCents(0.25) },
  { label: '+$500K', amountCents: usdMillionsToCents(0.5) },
  { label: '+$750K', amountCents: usdMillionsToCents(0.75) },
  { label: '+$1M', amountCents: usdMillionsToCents(1) },
  { label: '+$2M', amountCents: usdMillionsToCents(2) },
] as const;

/**
 * Configurable Category Base Pricing Rule:
 * - ICON / Legend players (LEGEND version / CLASSIC_ICON / PRIME_LEGEND): $5 Million
 * - STAR players (PRIME version, ELITE_PLAYER, MODERN_STAR, or OVR >= starMinOvr [default 84]): $5 Million
 * - Normal players (all remaining active/standard/emerging/budget players below starMinOvr): $2 Million
 */
export const DEFAULT_STAR_MIN_OVR = 84;
export const ICON_OR_STAR_BASE_PRICE_CENTS = usdMillionsToCents(5); // 500_000_000
export const NORMAL_BASE_PRICE_CENTS = usdMillionsToCents(2);      // 200_000_000

export function classifyPlayerPriceCategory(
  player: {
    versionType: PlayerVersionType | string;
    isLegend?: boolean;
    cardTier?: CardTier | string;
    ovr: number;
  },
  starMinOvr: number = DEFAULT_STAR_MIN_OVR
): PlayerPriceCategory {
  if (
    player.versionType === 'LEGEND' ||
    player.isLegend ||
    player.cardTier === 'CLASSIC_ICON' ||
    player.cardTier === 'PRIME_LEGEND'
  ) {
    return 'ICON_LEGEND';
  }
  if (
    player.versionType === 'PRIME' ||
    player.cardTier === 'ELITE_PLAYER' ||
    player.cardTier === 'MODERN_STAR' ||
    player.ovr >= starMinOvr
  ) {
    return 'STAR';
  }
  return 'NORMAL';
}

export function getCategoryBasePriceCents(category: PlayerPriceCategory): number {
  return category === 'NORMAL' ? NORMAL_BASE_PRICE_CENTS : ICON_OR_STAR_BASE_PRICE_CENTS;
}

export function getPlayerCategoryBasePriceCents(
  player: {
    versionType: PlayerVersionType | string;
    isLegend?: boolean;
    cardTier?: CardTier | string;
    ovr: number;
  },
  starMinOvr: number = DEFAULT_STAR_MIN_OVR
): { category: PlayerPriceCategory; basePriceCents: number } {
  const category = classifyPlayerPriceCategory(player, starMinOvr);
  return {
    category,
    basePriceCents: getCategoryBasePriceCents(category),
  };
}

export const ALLOWED_BID_INCREMENT_CENTS: number[] = FIXED_BID_INCREMENTS.map(
  (inc) => inc.amountCents
);

export interface IncrementBracket {
  upToCents: number | null; // null means infinity
  incrementCents: number;
}

export const DEFAULT_DYNAMIC_BRACKETS: IncrementBracket[] = [
  { upToCents: usdMillionsToCents(10), incrementCents: usdMillionsToCents(0.25) },
  { upToCents: usdMillionsToCents(50), incrementCents: usdMillionsToCents(0.5) },
  { upToCents: usdMillionsToCents(100), incrementCents: usdMillionsToCents(1) },
  { upToCents: null, incrementCents: usdMillionsToCents(2) },
];

export function getDynamicIncrementCents(
  currentAmountCents: number,
  brackets: IncrementBracket[] = DEFAULT_DYNAMIC_BRACKETS
): number {
  for (const bracket of brackets) {
    if (bracket.upToCents === null || currentAmountCents < bracket.upToCents) {
      return bracket.incrementCents;
    }
  }
  return brackets[brackets.length - 1].incrementCents;
}

export function getApplicableIncrementCents(
  _currentBidCents: number,
  incrementMode: IncrementMode,
  fixedIncrementCents: number,
  _roundType: 'MAIN' | 'ACCELERATED' = 'MAIN'
): number {
  if (incrementMode === 'FIXED' && ALLOWED_BID_INCREMENT_CENTS.includes(fixedIncrementCents)) {
    return fixedIncrementCents;
  }
  return FIXED_BID_INCREMENTS[0].amountCents; // +$250K minimum increment
}

export function getNextMinimumBidCents(params: {
  basePriceCents: number;
  currentBidCents: number;
  hasHighestBidder: boolean;
  incrementMode: IncrementMode;
  fixedIncrementCents: number;
  roundType?: 'MAIN' | 'ACCELERATED';
}): number {
  if (!params.hasHighestBidder) {
    return params.basePriceCents;
  }
  const inc = getApplicableIncrementCents(
    params.currentBidCents,
    params.incrementMode,
    params.fixedIncrementCents,
    params.roundType ?? 'MAIN'
  );
  return params.currentBidCents + inc;
}

export function isValidFixedIncrementAmount(params: {
  bidAmountCents: number;
  basePriceCents: number;
  currentBidCents: number;
  hasHighestBidder: boolean;
}): boolean {
  if (!Number.isInteger(params.bidAmountCents) || params.bidAmountCents <= 0) {
    return false;
  }
  if (!params.hasHighestBidder) {
    return params.bidAmountCents === params.basePriceCents;
  }
  return ALLOWED_BID_INCREMENT_CENTS.some(
    (inc) => params.bidAmountCents === params.currentBidCents + inc
  );
}

export interface BudgetProtectionResult {
  remainingRequiredPlayers: number;
  reservedBudgetCents: number;
  maxAllowedBidCents: number;
  canAffordSlot: boolean;
}

/**
 * Smart Budget Protection:
 * Remaining required players = max(0, minSquadSize - currentSquadSize - 1)
 * Reserved budget = remainingRequiredPlayers * minAcquisitionPriceCents
 */
export function computeSmartBudgetProtection(params: {
  remainingBudgetCents: number;
  currentSquadSize: number;
  minSquadSize: number;
  maxSquadSize: number;
  minAcquisitionPriceCents: number;
  enforcePositionMinimums?: boolean;
  hasGoalkeeper?: boolean;
  activePlayerGroup?: PositionGroup;
}): BudgetProtectionResult {
  if (params.currentSquadSize >= params.maxSquadSize) {
    return {
      remainingRequiredPlayers: 0,
      reservedBudgetCents: params.remainingBudgetCents,
      maxAllowedBidCents: 0,
      canAffordSlot: false,
    };
  }

  let remainingRequiredPlayers = Math.max(
    0,
    params.minSquadSize - params.currentSquadSize - 1
  );

  if (
    params.enforcePositionMinimums &&
    params.hasGoalkeeper === false &&
    params.activePlayerGroup &&
    params.activePlayerGroup !== 'GK' &&
    remainingRequiredPlayers === 0 &&
    params.currentSquadSize + 1 < params.maxSquadSize
  ) {
    remainingRequiredPlayers = 1;
  }

  const reservedBudgetCents =
    remainingRequiredPlayers * Math.max(0, params.minAcquisitionPriceCents);
  const maxAllowedBidCents = Math.max(
    0,
    params.remainingBudgetCents - reservedBudgetCents
  );

  return {
    remainingRequiredPlayers,
    reservedBudgetCents,
    maxAllowedBidCents,
    canAffordSlot: maxAllowedBidCents > 0,
  };
}

export interface BidValidationInput {
  participantExistsInRoom: boolean;
  participantAuthorized: boolean;
  auctionState: AuctionState;
  activePlayerId: string | null;
  bidPlayerId: string;
  bidAmountCents: number;
  requiredMinimumBidCents: number;
  basePriceCents?: number;
  currentBidCents?: number;
  hasHighestBidder?: boolean;
  enforceFixedIncrements?: boolean;
  remainingBudgetCents: number;
  currentSquadSize: number;
  minSquadSize: number;
  maxSquadSize: number;
  minAcquisitionPriceCents: number;
  enforcePositionMinimums: boolean;
  hasGoalkeeper: boolean;
  activePlayerGroup: PositionGroup;
  playerAlreadySold: boolean;
  participantPermanentlyPassed: boolean;
  idempotencyAlreadyProcessed: boolean;
  isCurrentHighestBidder: boolean;
}

export interface BidValidationResult {
  valid: boolean;
  code?: string;
  reason?: string;
  maxAllowedBidCents: number;
}

/**
 * Verifies all authoritative bid checks including fixed increment enforcement.
 */
export function validateBidRequest(input: BidValidationInput): BidValidationResult {
  const budgetInfo = computeSmartBudgetProtection({
    remainingBudgetCents: input.remainingBudgetCents,
    currentSquadSize: input.currentSquadSize,
    minSquadSize: input.minSquadSize,
    maxSquadSize: input.maxSquadSize,
    minAcquisitionPriceCents: input.minAcquisitionPriceCents,
    enforcePositionMinimums: input.enforcePositionMinimums,
    hasGoalkeeper: input.hasGoalkeeper,
    activePlayerGroup: input.activePlayerGroup,
  });

  if (!input.participantExistsInRoom) {
    return {
      valid: false,
      code: 'NOT_IN_ROOM',
      reason: 'Participant does not belong to this auction room.',
      maxAllowedBidCents: budgetInfo.maxAllowedBidCents,
    };
  }
  if (!input.participantAuthorized) {
    return {
      valid: false,
      code: 'UNAUTHORIZED',
      reason: 'Participant is not authorized to place bids.',
      maxAllowedBidCents: budgetInfo.maxAllowedBidCents,
    };
  }
  if (input.auctionState !== 'BIDDING_OPEN') {
    return {
      valid: false,
      code: 'AUCTION_NOT_OPEN',
      reason: `Bidding is currently closed (state: ${input.auctionState}).`,
      maxAllowedBidCents: budgetInfo.maxAllowedBidCents,
    };
  }
  if (!input.activePlayerId || input.activePlayerId !== input.bidPlayerId) {
    return {
      valid: false,
      code: 'PLAYER_MISMATCH',
      reason: 'The submitted bid does not match the active player on the block.',
      maxAllowedBidCents: budgetInfo.maxAllowedBidCents,
    };
  }
  if (input.playerAlreadySold) {
    return {
      valid: false,
      code: 'ALREADY_SOLD',
      reason: 'This player has already been finalized.',
      maxAllowedBidCents: budgetInfo.maxAllowedBidCents,
    };
  }
  if (input.idempotencyAlreadyProcessed) {
    return {
      valid: false,
      code: 'DUPLICATE_REQUEST',
      reason: 'This bid request was already processed.',
      maxAllowedBidCents: budgetInfo.maxAllowedBidCents,
    };
  }
  if (input.participantPermanentlyPassed) {
    return {
      valid: false,
      code: 'PERMANENTLY_PASSED',
      reason: 'You have permanently passed on this player.',
      maxAllowedBidCents: budgetInfo.maxAllowedBidCents,
    };
  }
  if (input.isCurrentHighestBidder) {
    return {
      valid: false,
      code: 'ALREADY_HIGHEST_BIDDER',
      reason: 'You already hold the highest bid for this player.',
      maxAllowedBidCents: budgetInfo.maxAllowedBidCents,
    };
  }
  if (input.currentSquadSize >= input.maxSquadSize) {
    return {
      valid: false,
      code: 'SQUAD_FULL',
      reason: `Your squad has reached the maximum capacity of ${input.maxSquadSize} players.`,
      maxAllowedBidCents: 0,
    };
  }
  if (!Number.isInteger(input.bidAmountCents) || input.bidAmountCents < input.requiredMinimumBidCents) {
    return {
      valid: false,
      code: 'BID_TOO_LOW',
      reason: 'Bid does not meet the required minimum bid amount.',
      maxAllowedBidCents: budgetInfo.maxAllowedBidCents,
    };
  }
  if (input.enforceFixedIncrements !== false && input.basePriceCents !== undefined) {
    const allowed = isValidFixedIncrementAmount({
      bidAmountCents: input.bidAmountCents,
      basePriceCents: input.basePriceCents,
      currentBidCents: input.currentBidCents ?? 0,
      hasHighestBidder: input.hasHighestBidder ?? false,
    });
    if (!allowed) {
      return {
        valid: false,
        code: 'INVALID_BID_INCREMENT',
        reason: 'Arbitrary custom bids are disabled. Choose one of the 5 allowed increments (+$250K, +$500K, +$750K, +$1M, +$2M).',
        maxAllowedBidCents: budgetInfo.maxAllowedBidCents,
      };
    }
  }
  if (input.bidAmountCents > input.remainingBudgetCents) {
    return {
      valid: false,
      code: 'INSUFFICIENT_BUDGET',
      reason: 'Bid exceeds your club remaining budget.',
      maxAllowedBidCents: budgetInfo.maxAllowedBidCents,
    };
  }
  if (input.bidAmountCents > budgetInfo.maxAllowedBidCents) {
    return {
      valid: false,
      code: 'BUDGET_PROTECTION_EXCEEDED',
      reason: `Bid exceeds maximum affordable bid after reserving funds for ${budgetInfo.remainingRequiredPlayers} mandatory squad slot(s).`,
      maxAllowedBidCents: budgetInfo.maxAllowedBidCents,
    };
  }

  return {
    valid: true,
    maxAllowedBidCents: budgetInfo.maxAllowedBidCents,
  };
}
