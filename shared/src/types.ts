export type AuctionState =
  | 'LOBBY'
  | 'READY'
  | 'PLAYER_REVEAL'
  | 'BIDDING_OPEN'
  | 'BIDDING_CLOSED'
  | 'SOLD'
  | 'UNSOLD'
  | 'INTERMISSION'
  | 'PAUSED'
  | 'ACCELERATED_ROUND'
  | 'AUCTION_COMPLETED';

export type AuctionMode =
  | 'ALL_TIME_MEGA'
  | 'CURRENT_PLAYERS'
  | 'LEGENDS_ONLY'
  | 'PRIME_PLAYERS'
  | 'DECADE_AUCTION'
  | 'LEAGUE_AUCTION'
  | 'DREAM_XI'
  | 'CUSTOM';

export type IncrementMode = 'DYNAMIC' | 'FIXED';
export type PassMode = 'TEMPORARY' | 'PERMANENT';
export type QueueOrderMode =
  | 'MARQUEE_THEN_POSITION'
  | 'RATING_DESC'
  | 'RANDOM'
  | 'ERA_SETS'
  | 'HOST_SELECTED';

export type CardTier =
  | 'CLASSIC_ICON'
  | 'PRIME_LEGEND'
  | 'ELITE_PLAYER'
  | 'MODERN_STAR'
  | 'EMERGING_TALENT'
  | 'STANDARD_PLAYER'
  | 'BUDGET_PLAYER';

export type PlayerVersionType = 'CURRENT' | 'PRIME' | 'LEGEND';
export type PlayerPriceCategory = 'ICON_LEGEND' | 'STAR' | 'NORMAL';
export type PositionGroup = 'GK' | 'DEF' | 'MID' | 'FWD';
export type CurrencyDisplayMode = 'BOTH' | 'USD' | 'INR';
export type AIDifficulty = 'EASY' | 'MEDIUM' | 'EXPERT';

export type FormationName =
  | '4-3-3'
  | '4-4-2'
  | '4-2-3-1'
  | '3-5-2'
  | '3-4-3'
  | '4-1-2-1-2'
  | '4-3-2-1'
  | '5-3-2'
  | '4-2-2-2'
  | '4-5-1';

export interface OutfieldSubAttributes {
  // Pace
  acceleration: number;
  sprintSpeed: number;
  // Shooting
  finishing: number;
  shotPower: number;
  longShots: number;
  attPositioning: number;
  volleys: number;
  penalties: number;
  // Passing
  vision: number;
  shortPassing: number;
  longPassing: number;
  crossing: number;
  curve: number;
  fkAccuracy: number;
  // Dribbling
  agility: number;
  balance: number;
  reactions: number;
  ballControl: number;
  dribblingStat: number;
  composure: number;
  // Defending
  interceptions: number;
  defAwareness: number;
  standingTackle: number;
  slidingTackle: number;
  headingAccuracy: number;
  // Physicality
  strength: number;
  stamina: number;
  aggression: number;
  jumping: number;
}

export type AttributeStatus = 'VERIFIED' | 'ESTIMATED';

export interface PlayerAttributes {
  pac: number;
  sho: number;
  pas: number;
  dri: number;
  def: number;
  phy: number;
  gkDiving?: number | null;
  gkHandling?: number | null;
  gkKicking?: number | null;
  gkPositioning?: number | null;
  gkReflexes?: number | null;
  gkSpeed?: number | null;
}

export interface PlayerDTO {
  id: string;
  canonicalKey: string;
  name: string;
  displayName: string;
  ovr: number;
  primaryPosition: string;
  secondaryPositions: string[];
  positionGroup: PositionGroup;
  nationality: string;
  nationalityCode: string;
  league: string;
  club: string;
  age: number | null;
  era: string;
  decade: string;
  seasonLabel: string;
  versionType: PlayerVersionType;
  isLegend: boolean;
  isRetired: boolean;
  cardTier: CardTier;
  ratingSource: string;
  sourceDataset: string;
  sourceLicense: string;
  externalUrl: string | null;
  photoUrl: string | null;
  photoSource?: string | null;
  photoAttribution?: string | null;
  priceCategory?: PlayerPriceCategory;
  basePriceCents: number; // integer USD cents
  marketValueCents: number;
  attributes: PlayerAttributes;
  subAttributes?: OutfieldSubAttributes | null;
  attributeStatus?: AttributeStatus;
  attributeMethodology?: string;
  playStyles: string[];
  weakFoot: number | null;
  skillMoves: number | null;
  preferredFoot: string | null;
  heightCm: number | null;
  careerSummary: string;
  auctionBucket: string;
}

export interface ClubPreset {
  id: string;
  name: string;
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  league: string;
  logoUrl?: string;
  logoSource?: string;
  logoLicense?: string;
  isCustom?: boolean;
}

export interface RoomConfigDTO {
  roomName: string;
  mode: AuctionMode;
  maxParticipants: number;
  isPublic: boolean;
  hasPassword: boolean;
  startingBudgetCents: number;
  timerSeconds: number;
  antiSnipingSeconds: number;
  maxExtensions: number | null;
  incrementMode: IncrementMode;
  fixedIncrementCents: number;
  minSquadSize: number;
  maxSquadSize: number;
  minAcquisitionPriceCents: number;
  playerPoolSize: number;
  allowDuplicatePlayers: boolean;
  enforcePositionMinimums: boolean;
  versionFilter: 'PRIME' | 'CURRENT' | 'LEGEND' | 'ALL';
  eras: string[];
  leagues: string[];
  nationalities: string[];
  positions: string[];
  minRating: number;
  maxRating: number;
  queueOrder: QueueOrderMode;
  passMode: PassMode;
  earlyFinalizeOnAllPass: boolean;
  showUpcomingPlayers: boolean;
  acceleratedTimerSeconds: number;
  acceleratedDiscountPct: number;
  intermissionSeconds: number;
  hostGraceSeconds: number;
  enableAIBots: boolean;
  aiDifficulty: AIDifficulty;
  aiBotCount: number;
}

export interface PurchasedPlayerDTO {
  acquisitionId: string;
  player: PlayerDTO;
  purchasePriceCents: number;
  purchasedAt: string;
  roundType: 'MAIN' | 'ACCELERATED';
}

export interface RoomParticipantDTO {
  id: string;
  displayName: string;
  avatarColor: string;
  isHost: boolean;
  isReady: boolean;
  isConnected: boolean;
  isAI: boolean;
  aiDifficulty: AIDifficulty | null;
  club: ClubPreset;
  remainingBudgetCents: number;
  totalSpentCents: number;
  squadCount: number;
  squad: PurchasedPlayerDTO[];
  hasTemporaryPass: boolean;
  hasPermanentPass: boolean;
  maxAllowedBidCents: number;
  reservedBudgetCents: number;
  lastSeenAt: string;
}

export interface BidDTO {
  id: string;
  sequenceNumber: number;
  participantId: string;
  participantName: string;
  clubName: string;
  clubShortCode: string;
  clubColor: string;
  playerId: string;
  amountCents: number;
  createdAt: string;
}

export interface ChatMessageDTO {
  id: string;
  participantId: string | null;
  senderName: string;
  clubShortCode: string | null;
  message: string;
  isSystem: boolean;
  createdAt: string;
}

export interface AuditLogDTO {
  id: string;
  actorName: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface ExchangeRateInfo {
  base: 'USD';
  quote: 'INR';
  rate: number;
  rateDate: string;
  source: string;
  isFallback: boolean;
  lockedAtStart: boolean;
}

export interface ActiveLotDTO {
  lotIndex: number;
  totalLots: number;
  roundType: 'MAIN' | 'ACCELERATED';
  player: PlayerDTO;
  basePriceCents: number;
  currentBidCents: number;
  highestBidderId: string | null;
  highestBidderName: string | null;
  highestBidderClub: string | null;
  highestBidderClubCode: string | null;
  highestBidderColor: string | null;
  nextMinimumBidCents: number;
  deadlineEpochMs: number | null;
  remainingMsWhenPaused: number | null;
  extensionsUsed: number;
  sequenceNumber: number;
  recentBids: BidDTO[];
}

export interface BidAcceptedDeltaDTO {
  roomId: string;
  stateVersion: number;
  lotIndex: number;
  playerId: string;
  bid: BidDTO;
  currentBidCents: number;
  highestBidderId: string;
  highestBidderName: string;
  highestBidderClub: string;
  highestBidderClubCode: string;
  highestBidderColor: string;
  nextMinimumBidCents: number;
  deadlineEpochMs: number;
  extensionsUsed: number;
  sequenceNumber: number;
  clearedTemporaryPassParticipantId?: string;
  serverTimeEpochMs: number;
}

export interface RoomStateDTO {
  id: string;
  code: string;
  stateVersion?: number;
  state: AuctionState;
  previousStateBeforePause: AuctionState | null;
  config: RoomConfigDTO;
  hostParticipantId: string;
  exchangeRate: ExchangeRateInfo;
  serverTimeEpochMs: number;
  participants: RoomParticipantDTO[];
  activeLot: ActiveLotDTO | null;
  upcomingPlayers: PlayerDTO[];
  unsoldCount: number;
  soldCount: number;
  recentSales: Array<{
    playerId: string;
    playerName: string;
    ovr: number;
    position: string;
    buyerParticipantId: string;
    buyerName: string;
    buyerClub: string;
    priceCents: number;
    status: 'SOLD' | 'UNSOLD';
    roundType: 'MAIN' | 'ACCELERATED';
    soldAt: string;
  }>;
  chat: ChatMessageDTO[];
  auditLogs: AuditLogDTO[];
  finalStandings: TeamEvaluationResult[] | null;
}

export interface FormationSlotDef {
  slotId: string;
  label: string;
  role: string;
  group: PositionGroup;
  x: number; // 0..100 pitch width%
  y: number; // 0..100 pitch height% (0=top attack, 100=bottom GK)
}

export interface AssignedSlotDTO {
  slot: FormationSlotDef;
  player: PurchasedPlayerDTO;
  suitability: number; // 0..1
  effectiveRating: number;
}

export interface TeamScoreBreakdown {
  startingXIRating: number; // 0..100 (weight 60%)
  positionalSuitability: number; // 0..100 (weight 15%)
  benchQuality: number; // 0..100 (weight 15%)
  squadBalance: number; // 0..100 (weight 10%)
  totalScore: number; // 0..100 weighted custom score
}

export interface TeamEvaluationResult {
  participantId: string;
  managerName: string;
  club: ClubPreset;
  bestFormation: FormationName;
  startingXI: AssignedSlotDTO[];
  bench: PurchasedPlayerDTO[];
  reserves: PurchasedPlayerDTO[];
  breakdown: TeamScoreBreakdown;
  remainingBudgetCents: number;
  totalSpentCents: number;
  squadCount: number;
  meetsMinimumSquad: boolean;
  awards: {
    mostExpensivePlayer: { name: string; priceCents: number; ovr: number } | null;
    bestValueSigning: { name: string; priceCents: number; ovr: number; valueRatio: number } | null;
    attackRating: number;
    midfieldRating: number;
    defenceRating: number;
    gkRating: number;
  };
}
