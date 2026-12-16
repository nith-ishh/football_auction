import { AuctionState, IncrementMode, PositionGroup } from './types.js';
import { usdMillionsToCents } from './currency.js';

export interface IncrementBracket {
  upToCents: number | null; // null means infinity
  incrementCents: number;
}

export const DEFAULT_DYNAMIC_BRACKETS: IncrementBracket[] = [
  { upToCents: usdMillionsToCents(10), incrementCents: usdMillionsToCents(0.5) }, // < $10M -> $500K
  { upToCents: usdMillionsToCents(50), incrementCents: usdMillionsToCents(1) }, // $10-50M -> $1M
  { upToCents: usdMillionsToCents(100), incrementCents: usdMillionsToCents(2) }, // $50-100M -> $2M
  { upToCents: usdMillionsToCents(200), incrementCents: usdMillionsToCents(5) }, // $100-200M -> $5M
  { upToCents: null, incrementCents: usdMillionsToCents(10) }, // >= $200M -> $10M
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
  currentBidCents: number,
  incrementMode: IncrementMode,
  fixedIncrementCents: number,
  roundType: 'MAIN' | 'ACCELERATED' = 'MAIN'
): number {
  const base =
    incrementMode === 'FIXED'
      ? Math.max(usdMillionsToCents(0.1), fixedIncrementCents)
      : getDynamicIncrementCents(currentBidCents);
  if (roundType === 'ACCELERATED') {
    return Math.max(usdMillionsToCents(0.5), Math.floor(base / 2));
  }
  return base;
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

export interface BudgetProtectionResult {
  remainingRequiredPlayers: number;
  reservedBudgetCents: number;
  maxAllowedBidCents: number;
  canAffordSlot: boolean;
}

/**
 * Smart Budget Protection (Section 16):
 * Remaining required players = max(0, minSquadSize - currentSquadSize - 1)
 * Reserved budget = remainingRequiredPlayers * minAcquisitionPriceCents
 * Plus optional mandatory position reserve (e.g. if team has 0 GK and active player is not GK, reserve 1 slot).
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

  // If position minimums are enforced and team lacks a GK while buying a non-GK,
  // ensure at least 1 post-purchase slot remains reserved for a GK if squad isn't already above min.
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
 * Verifies all 12 authoritative bid checks from Section 15.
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
