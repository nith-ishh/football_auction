import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { Server as SocketIOServer } from 'socket.io';
import {
  AIDifficulty,
  ActiveLotDTO,
  AuctionMode,
  AuctionState,
  BidAcceptedDeltaDTO,
  BidDTO,
  CLUB_PRESETS,
  ClubPreset,
  PlayerDTO,
  PurchasedPlayerDTO,
  RoomConfigDTO,
  RoomParticipantDTO,
  RoomStateDTO,
  computeSmartBudgetProtection,
  evaluateParticipantTeam,
  getNextMinimumBidCents,
  rankTeams,
  usdMillionsToCents,
  validateBidRequest,
} from '@faa/shared';
import { currencyService } from '../services/currencyService.js';
import { buildEligiblePoolAndQueue, toPlayerDTO } from '../services/playerService.js';
import { evaluateAIBidDecision } from './aiEngine.js';

const VALID_TRANSITIONS: Record<AuctionState, AuctionState[]> = {
  LOBBY: ['READY', 'PLAYER_REVEAL', 'AUCTION_COMPLETED'],
  READY: ['PLAYER_REVEAL', 'PAUSED', 'AUCTION_COMPLETED'],
  PLAYER_REVEAL: ['BIDDING_OPEN', 'UNSOLD', 'PAUSED', 'AUCTION_COMPLETED'],
  BIDDING_OPEN: ['BIDDING_CLOSED', 'PAUSED', 'AUCTION_COMPLETED'],
  BIDDING_CLOSED: ['SOLD', 'UNSOLD', 'PAUSED', 'AUCTION_COMPLETED'],
  SOLD: ['INTERMISSION', 'PLAYER_REVEAL', 'ACCELERATED_ROUND', 'AUCTION_COMPLETED'],
  UNSOLD: ['INTERMISSION', 'PLAYER_REVEAL', 'ACCELERATED_ROUND', 'AUCTION_COMPLETED'],
  INTERMISSION: ['PLAYER_REVEAL', 'ACCELERATED_ROUND', 'PAUSED', 'AUCTION_COMPLETED'],
  PAUSED: ['READY', 'PLAYER_REVEAL', 'BIDDING_OPEN', 'INTERMISSION', 'ACCELERATED_ROUND', 'AUCTION_COMPLETED'],
  ACCELERATED_ROUND: ['PLAYER_REVEAL', 'AUCTION_COMPLETED', 'PAUSED'],
  AUCTION_COMPLETED: [],
};

const AVATAR_COLORS = [
  '#00E676',
  '#38BDF8',
  '#FFD700',
  '#A855F7',
  '#F97316',
  '#EC4899',
  '#14B8A6',
  '#EF4444',
];

export function hashPassword(password: string, salt = process.env.SESSION_SECRET || 'faa-salt-v1'): string {
  return crypto.createHash('sha256').update(`${salt}:${password}`).digest('hex');
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

export function getDefaultRoomConfig(mode: AuctionMode = 'ALL_TIME_MEGA'): RoomConfigDTO {
  const base: RoomConfigDTO = {
    roomName: 'Champions Mega Auction',
    mode,
    maxParticipants: 8,
    isPublic: true,
    hasPassword: false,
    startingBudgetCents: usdMillionsToCents(1000), // $1 Billion
    timerSeconds: 15,
    antiSnipingSeconds: 5,
    maxExtensions: 10,
    incrementMode: 'DYNAMIC',
    fixedIncrementCents: usdMillionsToCents(1),
    minSquadSize: 15,
    maxSquadSize: 23,
    minAcquisitionPriceCents: usdMillionsToCents(2),
    playerPoolSize: 400,
    allowDuplicatePlayers: false,
    enforcePositionMinimums: true,
    versionFilter: 'PRIME',
    eras: ['ALL'],
    leagues: ['ALL'],
    nationalities: ['ALL'],
    positions: ['ALL'],
    minRating: 75,
    maxRating: 99,
    queueOrder: 'MARQUEE_THEN_POSITION',
    passMode: 'TEMPORARY',
    earlyFinalizeOnAllPass: true,
    showUpcomingPlayers: true,
    acceleratedTimerSeconds: 10,
    acceleratedDiscountPct: 30,
    intermissionSeconds: 3,
    hostGraceSeconds: 45,
    enableAIBots: false,
    aiDifficulty: 'MEDIUM',
    aiBotCount: 0,
  };

  if (mode === 'CURRENT_PLAYERS') {
    base.versionFilter = 'CURRENT';
    base.roomName = 'Current Stars Auction';
  } else if (mode === 'LEGENDS_ONLY') {
    base.versionFilter = 'LEGEND';
    base.roomName = 'Football Legends Cup';
    base.playerPoolSize = 90;
    base.minSquadSize = 11;
    base.maxSquadSize = 16;
    base.maxParticipants = 4;
  } else if (mode === 'DREAM_XI') {
    base.minSquadSize = 11;
    base.maxSquadSize = 15;
    base.playerPoolSize = 200;
    base.roomName = 'Dream XI Blitz';
  }
  return base;
}

export class AuctionEngine {
  private roomLocks = new Map<string, Promise<unknown>>();
  private activeTimers = new Map<string, NodeJS.Timeout>();
  private revealTimers = new Map<string, NodeJS.Timeout>();
  private aiTimers = new Map<string, NodeJS.Timeout>();
  private hostGraceTimers = new Map<string, NodeJS.Timeout>();
  private roomCache = new Map<string, RoomStateDTO>();
  private roomCodeToId = new Map<string, string>();
  private tokenToAuthCache = new Map<string, { roomId: string; participantId: string }>();
  private roomPlayersCache = new Map<string, Map<string, PlayerDTO>>();
  private roomQueueIdsCache = new Map<string, string[]>();
  private roomStateVersions = new Map<string, number>();
  private processedIdempKeys = new Map<string, Set<string>>();
  private io: SocketIOServer | null = null;
  private isShuttingDown = false;

  constructor(private prisma: PrismaClient) {}

  private getStateVersion(roomId: string): number {
    return this.roomStateVersions.get(roomId) ?? 1;
  }

  private bumpStateVersion(roomId: string): number {
    const next = (this.roomStateVersions.get(roomId) ?? 1) + 1;
    this.roomStateVersions.set(roomId, next);
    return next;
  }

  private buildBidDelta(roomId: string, stateVersion: number, lot: ActiveLotDTO, bidDto: BidDTO, clearedTemporaryPassParticipantId?: string): BidAcceptedDeltaDTO {
    return {
      roomId,
      stateVersion,
      lotIndex: lot.lotIndex,
      playerId: lot.player.id,
      bid: bidDto,
      currentBidCents: lot.currentBidCents,
      highestBidderId: bidDto.participantId,
      highestBidderName: bidDto.participantName,
      highestBidderClub: bidDto.clubName,
      highestBidderClubCode: bidDto.clubShortCode,
      highestBidderColor: bidDto.clubColor,
      nextMinimumBidCents: lot.nextMinimumBidCents,
      deadlineEpochMs: lot.deadlineEpochMs ?? Date.now(),
      extensionsUsed: lot.extensionsUsed,
      sequenceNumber: lot.sequenceNumber,
      ...(clearedTemporaryPassParticipantId ? { clearedTemporaryPassParticipantId } : {}),
      serverTimeEpochMs: Date.now(),
    };
  }

  attachSocketServer(io: SocketIOServer): void {
    this.io = io;
  }

  async shutdown(): Promise<void> {
    this.isShuttingDown = true;
    for (const roomId of this.activeTimers.keys()) this.clearTimersForRoom(roomId);
    for (const roomId of this.revealTimers.keys()) this.clearTimersForRoom(roomId);
    for (const roomId of this.aiTimers.keys()) this.clearTimersForRoom(roomId);
    for (const t of this.hostGraceTimers.values()) clearTimeout(t);
    this.hostGraceTimers.clear();
    await Promise.allSettled(Array.from(this.roomLocks.values()));
  }

  /**
   * Executes background timer callbacks safely, reconnecting and retrying once
   * if a remote PostgreSQL pooler (e.g. Supabase) closed an idle connection (P1017).
   */
  private async runSafeTimer(label: string, fn: () => Promise<void>): Promise<void> {
    if (this.isShuttingDown) return;
    try {
      await fn();
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (err?.code === 'P1017' || err?.code === 'P1001' || msg.includes('closed the connection')) {
        console.warn(`[AuctionEngine:${label}] Transient DB connection drop (${err?.code || 'closed'}), reconnecting and retrying...`);
        await this.prisma.$connect().catch(() => undefined);
        await new Promise((r) => setTimeout(r, 250));
        try {
          await fn();
          return;
        } catch (retryErr) {
          console.error(`[AuctionEngine:${label}] Retry failed:`, retryErr);
          return;
        }
      }
      console.error(`[AuctionEngine:${label}] Timer error:`, err);
    }
  }

  /**
   * Serializes state-mutating operations per room so simultaneous bids/timers never race.
   */
  private withRoomLock<T>(roomId: string, task: () => Promise<T>): Promise<T> {
    const prev = this.roomLocks.get(roomId) ?? Promise.resolve();
    const next = prev.then(task, task);
    this.roomLocks.set(
      roomId,
      next.catch(() => undefined)
    );
    return next;
  }

  private clearTimersForRoom(roomId: string): void {
    const t = this.activeTimers.get(roomId);
    if (t) {
      clearTimeout(t);
      this.activeTimers.delete(roomId);
    }
    const r = this.revealTimers.get(roomId);
    if (r) {
      clearTimeout(r);
      this.revealTimers.delete(roomId);
    }
    const ai = this.aiTimers.get(roomId);
    if (ai) {
      clearTimeout(ai);
      this.aiTimers.delete(roomId);
    }
  }

  private assertValidTransition(from: AuctionState, to: AuctionState): void {
    if (from === to) return;
    if (!VALID_TRANSITIONS[from]?.includes(to)) {
      throw new Error(`Invalid auction state transition: ${from} -> ${to}`);
    }
  }

  async recoverActiveRooms(): Promise<void> {
    const rooms = await this.prisma.auctionRoom.findMany({
      where: {
        state: {
          in: ['PLAYER_REVEAL', 'BIDDING_OPEN', 'BIDDING_CLOSED', 'SOLD', 'UNSOLD', 'INTERMISSION'],
        },
      },
    });
    for (const room of rooms) {
      if (room.state === 'BIDDING_OPEN' && room.deadlineEpochMs) {
        const remaining = Number(room.deadlineEpochMs) - Date.now();
        if (remaining <= 0) {
          void this.finalizeActiveLot(room.id);
        } else {
          this.scheduleLotTimer(room.id, remaining);
          this.scheduleAITurn(room.id);
        }
      } else if (room.state === 'PLAYER_REVEAL') {
        this.scheduleRevealToOpen(room.id, 1500);
      } else if (room.state === 'SOLD' || room.state === 'UNSOLD' || room.state === 'INTERMISSION') {
        this.scheduleNextLot(room.id, 1500);
      }
    }
  }

  async createRoom(input: {
    hostName: string;
    hostClub: ClubPreset;
    config: Partial<RoomConfigDTO>;
    password?: string;
    hostSelectedPlayerIds?: string[];
  }): Promise<{ room: RoomStateDTO; sessionToken: string; participantId: string }> {
    const defaults = getDefaultRoomConfig(input.config.mode ?? 'ALL_TIME_MEGA');
    const config: RoomConfigDTO = {
      ...defaults,
      ...input.config,
      hasPassword: Boolean(input.password?.trim()),
    };

    const randomSeed = crypto.randomUUID();
    const poolResult = await buildEligiblePoolAndQueue(
      this.prisma,
      config,
      randomSeed,
      input.hostSelectedPlayerIds
    );

    if (poolResult.validationError) {
      throw new Error(poolResult.validationError);
    }

    const rateInfo = await currencyService.getUsdToInrRate(this.prisma);

    let code = generateRoomCode();
    while (await this.prisma.auctionRoom.findUnique({ where: { code } })) {
      code = generateRoomCode();
    }

    const hostParticipantId = crypto.randomUUID();
    const hostSessionToken = crypto.randomBytes(24).toString('hex');

    const created = await this.prisma.$transaction(async (tx) => {
      const room = await tx.auctionRoom.create({
        data: {
          code,
          roomName: config.roomName,
          mode: config.mode,
          state: 'LOBBY',
          isPublic: config.isPublic,
          passwordHash: input.password?.trim() ? hashPassword(input.password.trim()) : null,
          configJson: JSON.stringify(config),
          hostParticipantId,
          exchangeRateUsdInr: rateInfo.rate,
          exchangeRateDate: rateInfo.rateDate,
          exchangeRateSource: rateInfo.source,
          exchangeRateFallback: rateInfo.isFallback,
          exchangeRateLocked: false,
          playerQueueJson: JSON.stringify(poolResult.selectedQueueIds),
          unsoldPoolJson: '[]',
          activeLotIndex: 0,
          activeRoundType: 'MAIN',
          randomSeed,
        },
      });

      await tx.roomParticipant.create({
        data: {
          id: hostParticipantId,
          roomId: room.id,
          sessionToken: hostSessionToken,
          displayName: input.hostName.trim() || 'Manager 1',
          avatarColor: AVATAR_COLORS[0],
          isHost: true,
          isReady: true,
          isConnected: true,
          isAI: false,
          clubId: input.hostClub.id,
          clubJson: JSON.stringify(input.hostClub),
          remainingBudgetCents: BigInt(config.startingBudgetCents),
          totalSpentCents: BigInt(0),
        },
      });

      // Spawn AI bots if requested
      if (config.enableAIBots && config.aiBotCount > 0) {
        const usedClubs = new Set<string>([input.hostClub.id]);
        const availableClubs = CLUB_PRESETS.filter((c) => !usedClubs.has(c.id));
        const maxBots = Math.min(config.aiBotCount, config.maxParticipants - 1, availableClubs.length);

        for (let i = 0; i < maxBots; i++) {
          const club = availableClubs[i];
          await tx.roomParticipant.create({
            data: {
              id: crypto.randomUUID(),
              roomId: room.id,
              sessionToken: crypto.randomBytes(24).toString('hex'),
              displayName: `${club.shortCode} Bot (${config.aiDifficulty})`,
              avatarColor: AVATAR_COLORS[(i + 1) % AVATAR_COLORS.length],
              isHost: false,
              isReady: true,
              isConnected: true,
              isAI: true,
              aiDifficulty: config.aiDifficulty,
              clubId: club.id,
              clubJson: JSON.stringify(club),
              remainingBudgetCents: BigInt(config.startingBudgetCents),
              totalSpentCents: BigInt(0),
            },
          });
        }
      }

      await tx.roomChatMessage.create({
        data: {
          roomId: room.id,
          senderName: 'Arena System',
          message: `Room ${code} created by ${input.hostName}. Eligible pool: ${poolResult.selectedQueueIds.length} players.`,
          isSystem: true,
        },
      });

      return room;
    });

    const state = await this.getRoomStateById(created.id);
    return {
      room: state,
      sessionToken: hostSessionToken,
      participantId: hostParticipantId,
    };
  }

  async joinRoom(input: {
    code: string;
    displayName: string;
    club: ClubPreset;
    password?: string;
    sessionToken?: string;
  }): Promise<{ room: RoomStateDTO; sessionToken: string; participantId: string }> {
    const code = input.code.trim().toUpperCase();
    const room = await this.prisma.auctionRoom.findUnique({ where: { code } });
    if (!room) throw new Error(`Room ${code} not found.`);

    return this.withRoomLock(room.id, async () => {
      const freshRoom = await this.prisma.auctionRoom.findUniqueOrThrow({
        where: { id: room.id },
        include: { participants: { where: { isRemoved: false } } },
      });

      // Reconnect via existing sessionToken
      if (input.sessionToken) {
        const existing = freshRoom.participants.find((p) => p.sessionToken === input.sessionToken);
        if (existing) {
          await this.prisma.roomParticipant.update({
            where: { id: existing.id },
            data: { isConnected: true, lastSeenAt: new Date() },
          });
          const state = await this.getRoomStateById(freshRoom.id);
          await this.broadcastRoomState(freshRoom.id);
          return { room: state, sessionToken: existing.sessionToken, participantId: existing.id };
        }
      }

      if (freshRoom.state !== 'LOBBY') {
        throw new Error('This auction has already started. Only existing managers can reconnect.');
      }

      if (freshRoom.passwordHash) {
        if (!input.password || hashPassword(input.password.trim()) !== freshRoom.passwordHash) {
          throw new Error('Incorrect room password.');
        }
      }

      const config = JSON.parse(freshRoom.configJson) as RoomConfigDTO;
      if (freshRoom.participants.length >= config.maxParticipants) {
        throw new Error('Room is full.');
      }

      const duplicateClub = freshRoom.participants.find((p) => p.clubId === input.club.id);
      if (duplicateClub) {
        throw new Error(`Club ${input.club.name} is already taken. Choose another club or create a custom club.`);
      }

      const newId = crypto.randomUUID();
      const newToken = crypto.randomBytes(24).toString('hex');

      await this.prisma.roomParticipant.create({
        data: {
          id: newId,
          roomId: freshRoom.id,
          sessionToken: newToken,
          displayName: input.displayName.trim() || `Manager ${freshRoom.participants.length + 1}`,
          avatarColor: AVATAR_COLORS[freshRoom.participants.length % AVATAR_COLORS.length],
          isHost: false,
          isReady: false,
          isConnected: true,
          isAI: false,
          clubId: input.club.id,
          clubJson: JSON.stringify(input.club),
          remainingBudgetCents: BigInt(config.startingBudgetCents),
          totalSpentCents: BigInt(0),
        },
      });

      await this.prisma.roomChatMessage.create({
        data: {
          roomId: freshRoom.id,
          senderName: 'Arena System',
          message: `${input.displayName.trim()} joined with ${input.club.name}.`,
          isSystem: true,
        },
      });

      this.bumpStateVersion(freshRoom.id);
      const state = await this.getRoomStateById(freshRoom.id);
      this.io?.to(freshRoom.id).emit('room:state', state);
      return { room: state, sessionToken: newToken, participantId: newId };
    });
  }

  async authenticateParticipant(roomCodeOrId: string, sessionToken: string) {
    const cachedAuth = this.tokenToAuthCache.get(sessionToken);
    if (cachedAuth) {
      const targetId = this.roomCodeToId.get(roomCodeOrId.toUpperCase()) ?? roomCodeOrId;
      if (cachedAuth.roomId === targetId) {
        const cachedRoom = this.roomCache.get(cachedAuth.roomId);
        const participant = cachedRoom?.participants.find((p) => p.id === cachedAuth.participantId);
        if (participant) {
          return { ...participant, roomId: cachedAuth.roomId, shortlistJson: '[]' };
        }
      }
    }
    const participant = await this.prisma.roomParticipant.findUnique({
      where: { sessionToken },
      include: { room: true },
    });
    if (!participant || participant.isRemoved) return null;
    if (
      participant.room.id !== roomCodeOrId &&
      participant.room.code !== roomCodeOrId.toUpperCase()
    ) {
      return null;
    }
    this.tokenToAuthCache.set(sessionToken, { roomId: participant.room.id, participantId: participant.id });
    this.roomCodeToId.set(participant.room.code, participant.room.id);
    return participant;
  }

  /**
   * High-speed Socket.IO auth: serves from warm memory cache in 0-1 DB queries
   * instead of re-fetching full squads on every client handshake.
   */
  async authenticateAndJoinSocket(
    roomCode: string,
    sessionToken?: string
  ): Promise<{ room: RoomStateDTO; participantId: string | null }> {
    const upperCode = roomCode.trim().toUpperCase();
    let roomId = this.roomCodeToId.get(upperCode);
    let roomState = roomId ? this.roomCache.get(roomId) : undefined;

    if (!roomState) {
      roomState = await this.getRoomStateByCode(upperCode);
    }
    const resolvedRoomId = roomState.id;

    let participantId: string | null = null;
    if (sessionToken) {
      const cachedAuth = this.tokenToAuthCache.get(sessionToken);
      if (cachedAuth && cachedAuth.roomId === resolvedRoomId) {
        participantId = cachedAuth.participantId;
      } else {
        const row = await this.prisma.roomParticipant.findUnique({
          where: { sessionToken },
          select: { id: true, roomId: true, isRemoved: true },
        });
        if (row && !row.isRemoved && row.roomId === resolvedRoomId) {
          participantId = row.id;
          this.tokenToAuthCache.set(sessionToken, { roomId: resolvedRoomId, participantId: row.id });
        }
      }

      if (participantId) {
        await this.setParticipantConnection(resolvedRoomId, participantId, true);
        roomState = this.roomCache.get(resolvedRoomId) ?? roomState;
      }
    }

    return {
      room: { ...roomState, serverTimeEpochMs: Date.now() },
      participantId,
    };
  }

  async setParticipantConnection(roomId: string, participantId: string, connected: boolean): Promise<void> {
    if (this.isShuttingDown) return;
    await this.withRoomLock(roomId, async () => {
      if (this.isShuttingDown) return;
      const warm = this.roomCache.get(roomId);
      const cachedParticipant = warm?.participants.find((p) => p.id === participantId);

      // Persist connection flag silently (single lightweight SQL update)
      await this.prisma.roomParticipant.update({
        where: { id: participantId },
        data: { isConnected: connected, lastSeenAt: new Date() },
      }).catch(() => undefined);

      const isHost = cachedParticipant?.isHost ?? false;
      if (isHost) {
        if (connected) {
          const existingGrace = this.hostGraceTimers.get(roomId);
          if (existingGrace) {
            clearTimeout(existingGrace);
            this.hostGraceTimers.delete(roomId);
          }
        } else {
          const config = warm?.config ?? JSON.parse((await this.prisma.auctionRoom.findUniqueOrThrow({ where: { id: roomId } })).configJson);
          const existingGrace = this.hostGraceTimers.get(roomId);
          if (existingGrace) clearTimeout(existingGrace);
          const timer = setTimeout(() => {
            void this.runSafeTimer('hostGrace', () => this.handleHostGraceExpired(roomId));
          }, (config.hostGraceSeconds || 45) * 1000);
          this.hostGraceTimers.set(roomId, timer);
        }
      }

      if (warm && cachedParticipant) {
        const nextVer = this.bumpStateVersion(roomId);
        const updated: RoomStateDTO = {
          ...warm,
          stateVersion: nextVer,
          serverTimeEpochMs: Date.now(),
          participants: warm.participants.map((p) =>
            p.id === participantId
              ? { ...p, isConnected: connected, lastSeenAt: new Date().toISOString() }
              : p
          ),
        };
        this.roomCache.set(roomId, updated);
        this.io?.to(roomId).emit('room:participant_status', {
          roomId,
          stateVersion: nextVer,
          participantId,
          isConnected: connected,
        });
      } else {
        await this.broadcastRoomState(roomId);
      }
    });
  }

  private async handleHostGraceExpired(roomId: string): Promise<void> {
    await this.withRoomLock(roomId, async () => {
      const room = await this.prisma.auctionRoom.findUnique({
        where: { id: roomId },
        include: { participants: { where: { isRemoved: false } } },
      });
      if (!room) return;
      const host = room.participants.find((p) => p.id === room.hostParticipantId);
      if (host && host.isConnected) return;

      const candidate = room.participants.find((p) => !p.isAI && p.isConnected && p.id !== room.hostParticipantId);
      if (candidate) {
        await this.prisma.$transaction(async (tx) => {
          if (host) {
            await tx.roomParticipant.update({ where: { id: host.id }, data: { isHost: false } });
          }
          await tx.roomParticipant.update({ where: { id: candidate.id }, data: { isHost: true } });
          await tx.auctionRoom.update({
            where: { id: roomId },
            data: { hostParticipantId: candidate.id },
          });
          await tx.hostAuditLog.create({
            data: {
              roomId,
              actorName: 'Arena System',
              action: 'AUTO_HOST_TRANSFER',
              details: `Host disconnected past grace period; transferred host role to ${candidate.displayName}.`,
            },
          });
        });
        await this.broadcastRoomState(roomId);
      } else if (room.state === 'BIDDING_OPEN') {
        await this.pauseAuctionInternal(roomId, 'Arena System (Host Offline)');
      }
    });
  }

  async updateLobbyChoice(
    roomId: string,
    participantId: string,
    updates: { isReady?: boolean; club?: ClubPreset }
  ): Promise<RoomStateDTO> {
    return this.withRoomLock(roomId, async () => {
      const room = await this.prisma.auctionRoom.findUniqueOrThrow({
        where: { id: roomId },
        include: { participants: { where: { isRemoved: false } } },
      });
      if (room.state !== 'LOBBY') {
        throw new Error('Club and ready status can only be changed in the lobby.');
      }
      if (updates.club) {
        const taken = room.participants.find(
          (p) => p.clubId === updates.club!.id && p.id !== participantId
        );
        if (taken) {
          throw new Error(`Club ${updates.club.name} is already claimed by ${taken.displayName}.`);
        }
      }
      await this.prisma.roomParticipant.update({
        where: { id: participantId },
        data: {
          ...(updates.isReady !== undefined ? { isReady: updates.isReady } : {}),
          ...(updates.club ? { clubId: updates.club.id, clubJson: JSON.stringify(updates.club) } : {}),
        },
      });
      await this.broadcastRoomState(roomId);
      return this.getRoomStateById(roomId);
    });
  }

  async startAuction(roomId: string, actorParticipantId: string): Promise<RoomStateDTO> {
    return this.withRoomLock(roomId, async () => {
      const room = await this.prisma.auctionRoom.findUniqueOrThrow({
        where: { id: roomId },
        include: { participants: { where: { isRemoved: false } } },
      });
      if (room.hostParticipantId !== actorParticipantId) {
        throw new Error('Only the room host can start the auction.');
      }
      if (room.state !== 'LOBBY' && room.state !== 'READY') {
        throw new Error(`Auction cannot be started from state ${room.state}.`);
      }
      if (room.participants.length < 2) {
        throw new Error('At least 2 clubs (or 1 human + 1 AI bot) are required to start.');
      }

      const queue: string[] = JSON.parse(room.playerQueueJson);
      if (queue.length === 0) {
        throw new Error('No players available in the auction queue.');
      }

      // Lock exchange rate at auction start
      const rateInfo = await currencyService.getUsdToInrRate(this.prisma);
      const firstPlayerId = queue[0];
      const queueRows = await this.prisma.player.findMany({ where: { id: { in: queue } } });
      const playerMap = new Map<string, PlayerDTO>(queueRows.map((r) => [r.id, toPlayerDTO(r)]));
      this.roomPlayersCache.set(roomId, playerMap);
      this.roomQueueIdsCache.set(roomId, queue);

      const firstPlayer = playerMap.get(firstPlayerId)
        ? queueRows.find((r) => r.id === firstPlayerId)!
        : await this.prisma.player.findUniqueOrThrow({ where: { id: firstPlayerId } });
      const host = room.participants.find((p) => p.id === actorParticipantId)!;

      this.assertValidTransition(room.state as AuctionState, 'PLAYER_REVEAL');

      await this.prisma.$transaction(async (tx) => {
        await tx.auctionRoom.update({
          where: { id: roomId },
          data: {
            state: 'PLAYER_REVEAL',
            exchangeRateUsdInr: rateInfo.rate,
            exchangeRateDate: rateInfo.rateDate,
            exchangeRateSource: rateInfo.source,
            exchangeRateFallback: rateInfo.isFallback,
            exchangeRateLocked: true,
            activeLotIndex: 0,
            activeRoundType: 'MAIN',
            activePlayerId: firstPlayer.id,
            currentBidCents: BigInt(0),
            highestBidderId: null,
            deadlineEpochMs: null,
            extensionsUsed: 0,
            sequenceNumber: 0,
          },
        });
        await tx.roomParticipant.updateMany({
          where: { roomId },
          data: { hasTemporaryPass: false, hasPermanentPass: false },
        });
        await tx.hostAuditLog.create({
          data: {
            roomId,
            actorName: host.displayName,
            action: 'START_AUCTION',
            details: `Locked USD/INR at ${rateInfo.rate} (${rateInfo.rateDate}) and started auction with ${queue.length} players.`,
          },
        });
      });

      this.bumpStateVersion(roomId);
      const state = await this.getRoomStateById(roomId);
      this.io?.to(roomId).emit('room:state', state);
      this.scheduleRevealToOpen(roomId, 1800);
      return state;
    });
  }

  private scheduleRevealToOpen(roomId: string, delayMs: number): void {
    const existing = this.revealTimers.get(roomId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      void this.runSafeTimer('openBidding', () => this.openBiddingForCurrentLot(roomId));
    }, delayMs);
    this.revealTimers.set(roomId, timer);
  }

  private async openBiddingForCurrentLot(roomId: string): Promise<void> {
    await this.withRoomLock(roomId, async () => {
      const warm = this.roomCache.get(roomId);
      if (warm && warm.state === 'PLAYER_REVEAL' && warm.activeLot) {
        const durationSec =
          warm.activeLot.roundType === 'ACCELERATED'
            ? warm.config.acceleratedTimerSeconds || 10
            : warm.config.timerSeconds || 15;
        const deadlineEpochMs = Date.now() + durationSec * 1000;

        this.assertValidTransition('PLAYER_REVEAL', 'BIDDING_OPEN');

        await this.prisma.auctionRoom.update({
          where: { id: roomId },
          data: {
            state: 'BIDDING_OPEN',
            deadlineEpochMs: BigInt(deadlineEpochMs),
            remainingMsWhenPaused: null,
          },
        });

        const nextVer = this.bumpStateVersion(roomId);
        const updated: RoomStateDTO = {
          ...warm,
          stateVersion: nextVer,
          state: 'BIDDING_OPEN',
          serverTimeEpochMs: Date.now(),
          activeLot: {
            ...warm.activeLot,
            deadlineEpochMs,
            remainingMsWhenPaused: null,
          },
        };
        this.roomCache.set(roomId, updated);
        this.io?.to(roomId).emit('room:state', updated);
        this.scheduleLotTimer(roomId, durationSec * 1000);
        this.scheduleAITurn(roomId);
        return;
      }

      const room = await this.prisma.auctionRoom.findUnique({ where: { id: roomId } });
      if (!room || room.state !== 'PLAYER_REVEAL' || !room.activePlayerId) return;

      const config = JSON.parse(room.configJson) as RoomConfigDTO;
      const durationSec =
        room.activeRoundType === 'ACCELERATED'
          ? config.acceleratedTimerSeconds || 10
          : config.timerSeconds || 15;
      const deadlineEpochMs = Date.now() + durationSec * 1000;

      this.assertValidTransition('PLAYER_REVEAL', 'BIDDING_OPEN');

      await this.prisma.auctionRoom.update({
        where: { id: roomId },
        data: {
          state: 'BIDDING_OPEN',
          deadlineEpochMs: BigInt(deadlineEpochMs),
          remainingMsWhenPaused: null,
        },
      });

      this.bumpStateVersion(roomId);
      await this.broadcastRoomState(roomId);
      this.scheduleLotTimer(roomId, durationSec * 1000);
      this.scheduleAITurn(roomId);
    });
  }

  private scheduleLotTimer(roomId: string, delayMs: number): void {
    const existing = this.activeTimers.get(roomId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      void this.runSafeTimer('finalizeLot', () => this.finalizeActiveLot(roomId));
    }, Math.max(50, delayMs));
    this.activeTimers.set(roomId, timer);
  }

  private scheduleAITurn(roomId: string): void {
    const existing = this.aiTimers.get(roomId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      void this.runSafeTimer('aiStep', () => this.runSingleAIStep(roomId));
    }, 650 + Math.floor(Math.random() * 700));
    this.aiTimers.set(roomId, timer);
  }

  private async runSingleAIStep(roomId: string): Promise<void> {
    const state = this.roomCache.get(roomId) ?? (await this.getRoomStateById(roomId).catch(() => null));
    if (!state || state.state !== 'BIDDING_OPEN' || !state.activeLot) return;

    const bots = state.participants.filter(
      (p) =>
        p.isAI &&
        p.id !== state.activeLot!.highestBidderId &&
        !p.hasPermanentPass &&
        p.squadCount < state.config.maxSquadSize
    );
    if (bots.length === 0) return;

    const shuffled = [...bots].sort(() => Math.random() - 0.5);
    const queueIds =
      this.roomQueueIdsCache.get(roomId) ??
      JSON.parse((await this.prisma.auctionRoom.findUnique({ where: { id: roomId } }))?.playerQueueJson ?? '[]');
    const remainingPool = Math.max(0, queueIds.length - state.activeLot.lotIndex);

    for (const bot of shuffled) {
      const decision = evaluateAIBidDecision({
        bot,
        lot: state.activeLot,
        config: state.config,
        remainingPoolCount: remainingPool,
      });

      if (decision.action === 'BID' && decision.bidAmountCents) {
        try {
          await this.placeBid({
            roomId,
            participantId: bot.id,
            playerId: state.activeLot.player.id,
            amountCents: decision.bidAmountCents,
            idempotencyKey: `ai-${bot.id}-${state.activeLot.player.id}-${state.activeLot.sequenceNumber}`,
          });
          return;
        } catch {
          // Another bid won the race; reschedule next AI check
          this.scheduleAITurn(roomId);
          return;
        }
      } else if (decision.action === 'PASS_PERMANENT') {
        await this.passOnLot({
          roomId,
          participantId: bot.id,
          playerId: state.activeLot.player.id,
          mode: 'PERMANENT',
        }).catch(() => undefined);
      }
    }
  }

  async placeBid(input: {
    roomId: string;
    participantId: string;
    playerId: string;
    amountCents: number;
    idempotencyKey: string;
    expectedVersion?: number;
  }): Promise<{
    bid: BidDTO;
    delta: BidAcceptedDeltaDTO;
    stateVersion: number;
    room: RoomStateDTO;
    timing: { serverMs: number; dbMs: number };
  }> {
    return this.withRoomLock(input.roomId, async () => {
      const tStart = performance.now();
      const now = Date.now();
      let warmRoom = this.roomCache.get(input.roomId);

      // Ensure warm cache is populated if cold (1 load, then 0 DB reads on all subsequent bids)
      if (!warmRoom) {
        warmRoom = await this.getRoomStateById(input.roomId);
      }

      if (warmRoom && warmRoom.activeLot && warmRoom.state === 'BIDDING_OPEN') {
        const config = warmRoom.config;
        const lot = warmRoom.activeLot;
        const currentVer = this.getStateVersion(input.roomId);
        const participant = warmRoom.participants.find((p) => p.id === input.participantId);

        if (lot.deadlineEpochMs && now > lot.deadlineEpochMs) {
          throw Object.assign(new Error('Bid arrived after the authoritative server deadline.'), {
            code: 'DEADLINE_EXPIRED',
            stateVersion: currentVer,
          });
        }

        // Reject stale bids when another manager bid first (preserve manager's intent rather than auto-jumping)
        if (typeof input.expectedVersion === 'number' && input.expectedVersion !== currentVer) {
          const err: any = new Error(
            lot.highestBidderName
              ? `Outbid! ${lot.highestBidderClubCode || lot.highestBidderName} placed a bid first.`
              : 'Auction state updated concurrently. Syncing latest lot state.'
          );
          err.code = 'STALE_BID';
          err.stateVersion = currentVer;
          if (lot.highestBidderId && lot.recentBids[0]) {
            err.latestDelta = this.buildBidDelta(input.roomId, currentVer, lot, lot.recentBids[0]);
          }
          throw err;
        }

        const roomKeys = this.processedIdempKeys.get(input.roomId) ?? new Set<string>();
        const alreadyProcessed = roomKeys.has(input.idempotencyKey);
        const alreadySold =
          warmRoom.recentSales.some(
            (s) =>
              s.playerId === lot.player.id ||
              (!config.allowDuplicatePlayers &&
                warmRoom.participants.some((p) =>
                  p.squad.some((sq) => sq.player.canonicalKey === lot.player.canonicalKey)
                ))
          );

        const requiredMin = getNextMinimumBidCents({
          basePriceCents: lot.basePriceCents,
          currentBidCents: lot.currentBidCents,
          hasHighestBidder: Boolean(lot.highestBidderId),
          incrementMode: config.incrementMode,
          fixedIncrementCents: config.fixedIncrementCents,
          roundType: lot.roundType,
        });

        const hasGK = participant
          ? participant.squad.some((s) => s.player.positionGroup === 'GK')
          : false;

        const validation = validateBidRequest({
          participantExistsInRoom: Boolean(participant),
          participantAuthorized: Boolean(participant),
          auctionState: warmRoom.state,
          activePlayerId: lot.player.id,
          bidPlayerId: input.playerId,
          bidAmountCents: input.amountCents,
          requiredMinimumBidCents: requiredMin,
          basePriceCents: lot.basePriceCents,
          currentBidCents: lot.currentBidCents,
          hasHighestBidder: Boolean(lot.highestBidderId),
          enforceFixedIncrements: true,
          remainingBudgetCents: participant ? participant.remainingBudgetCents : 0,
          currentSquadSize: participant ? participant.squadCount : 0,
          minSquadSize: config.minSquadSize,
          maxSquadSize: config.maxSquadSize,
          minAcquisitionPriceCents: config.minAcquisitionPriceCents,
          enforcePositionMinimums: config.enforcePositionMinimums,
          hasGoalkeeper: hasGK,
          activePlayerGroup: lot.player.positionGroup,
          playerAlreadySold: alreadySold,
          participantPermanentlyPassed: participant?.hasPermanentPass ?? false,
          idempotencyAlreadyProcessed: alreadyProcessed,
          isCurrentHighestBidder: lot.highestBidderId === participant?.id,
        });

        if (!validation.valid) {
          const err: any = new Error(validation.reason || 'Bid rejected.');
          err.code = validation.code || 'BID_REJECTED';
          err.stateVersion = currentVer;
          if (lot.highestBidderId && lot.recentBids[0]) {
            err.latestDelta = this.buildBidDelta(input.roomId, currentVer, lot, lot.recentBids[0]);
          }
          throw err;
        }

        const nextSeq = lot.sequenceNumber + 1;
        const writeNow = Date.now();
        const refreshDurationSec =
          lot.roundType === 'ACCELERATED'
            ? config.acceleratedTimerSeconds || 10
            : config.timerSeconds || 15;
        const oldDeadline = lot.deadlineEpochMs ?? writeNow + refreshDurationSec * 1000;
        const antiMs = (config.antiSnipingSeconds || 5) * 1000;
        const remainingMs = oldDeadline - writeNow;
        const newDeadline = writeNow + refreshDurationSec * 1000;
        const newExtensions = lot.extensionsUsed + (remainingMs <= antiMs ? 1 : 0);
        const bidId = crypto.randomUUID();
        const createdAt = new Date(writeNow);
        const hadTempPass = Boolean(participant!.hasTemporaryPass);

        // 1 Single atomic PostgreSQL CTE write (0 prior reads; guaranteed durable before ack)
        const tDbStart = performance.now();
        const updatedRows = await this.prisma.$queryRaw<Array<{ id: string }>>`
          WITH upd AS (
            UPDATE "AuctionRoom"
            SET
              "currentBidCents" = ${BigInt(input.amountCents)},
              "highestBidderId" = ${participant!.id},
              "sequenceNumber" = ${nextSeq},
              "deadlineEpochMs" = ${BigInt(newDeadline)},
              "extensionsUsed" = ${newExtensions},
              "updatedAt" = ${createdAt}
            WHERE "id" = ${input.roomId}
              AND "state" = 'BIDDING_OPEN'
              AND "activePlayerId" = ${lot.player.id}
              AND "sequenceNumber" = ${lot.sequenceNumber}
            RETURNING "id"
          ),
          ins AS (
            INSERT INTO "Bid" ("id", "roomId", "participantId", "playerId", "amountCents", "sequenceNumber", "idempotencyKey", "createdAt")
            SELECT ${bidId}, "id", ${participant!.id}, ${lot.player.id}, ${BigInt(input.amountCents)}, ${nextSeq}, ${input.idempotencyKey}, ${createdAt}
            FROM upd
            RETURNING "id"
          ),
          pass_reset AS (
            UPDATE "RoomParticipant"
            SET "hasTemporaryPass" = false
            WHERE "id" = ${participant!.id} AND "hasTemporaryPass" = true AND EXISTS (SELECT 1 FROM upd)
          )
          SELECT "id" FROM ins
        `;
        const dbMs = Number((performance.now() - tDbStart).toFixed(2));

        if (updatedRows.length === 0) {
          this.roomCache.delete(input.roomId);
          throw new Error('Auction state changed concurrently; please retry bid.');
        }

        roomKeys.add(input.idempotencyKey);
        this.processedIdempKeys.set(input.roomId, roomKeys);

        const bidDto: BidDTO = {
          id: bidId,
          sequenceNumber: nextSeq,
          participantId: participant!.id,
          participantName: participant!.displayName,
          clubName: participant!.club.name,
          clubShortCode: participant!.club.shortCode,
          clubColor: participant!.club.primaryColor,
          playerId: lot.player.id,
          amountCents: input.amountCents,
          createdAt: createdAt.toISOString(),
        };

        const nextMinBidCents = getNextMinimumBidCents({
          basePriceCents: lot.basePriceCents,
          currentBidCents: input.amountCents,
          hasHighestBidder: true,
          incrementMode: config.incrementMode,
          fixedIncrementCents: config.fixedIncrementCents,
          roundType: lot.roundType,
        });

        this.scheduleLotTimer(input.roomId, newDeadline - Date.now());
        this.scheduleAITurn(input.roomId);

        const nextVer = this.bumpStateVersion(input.roomId);
        const updatedLot: ActiveLotDTO = {
          ...lot,
          currentBidCents: input.amountCents,
          highestBidderId: participant!.id,
          highestBidderName: participant!.displayName,
          highestBidderClub: participant!.club.name,
          highestBidderClubCode: participant!.club.shortCode,
          highestBidderColor: participant!.club.primaryColor,
          nextMinimumBidCents: nextMinBidCents,
          deadlineEpochMs: newDeadline,
          extensionsUsed: newExtensions,
          sequenceNumber: nextSeq,
          recentBids: [bidDto, ...lot.recentBids].slice(0, 12),
        };

        const roomState: RoomStateDTO = {
          ...warmRoom,
          stateVersion: nextVer,
          serverTimeEpochMs: Date.now(),
          participants: hadTempPass
            ? warmRoom.participants.map((p) =>
                p.id === participant!.id ? { ...p, hasTemporaryPass: false } : p
              )
            : warmRoom.participants,
          activeLot: updatedLot,
        };
        this.roomCache.set(input.roomId, roomState);

        const delta = this.buildBidDelta(
          input.roomId,
          nextVer,
          updatedLot,
          bidDto,
          hadTempPass ? participant!.id : undefined
        );

        if (this.io) {
          this.io.to(input.roomId).emit('auction:bid_accepted', delta);
        }
        const serverMs = Number((performance.now() - tStart).toFixed(2));
        return { bid: bidDto, delta, stateVersion: nextVer, room: roomState, timing: { serverMs, dbMs } };
      }

      const tDbStart = performance.now();

      const result = await this.prisma.$transaction(async (tx) => {
        const [room, participant, existingIdemp] = await Promise.all([
          tx.auctionRoom.findUniqueOrThrow({
            where: { id: input.roomId },
            select: {
              id: true,
              state: true,
              configJson: true,
              activeRoundType: true,
              activePlayerId: true,
              currentBidCents: true,
              highestBidderId: true,
              deadlineEpochMs: true,
              extensionsUsed: true,
              sequenceNumber: true,
            },
          }),
          tx.roomParticipant.findFirst({
            where: { id: input.participantId, roomId: input.roomId, isRemoved: false },
            select: {
              id: true,
              displayName: true,
              clubJson: true,
              remainingBudgetCents: true,
              hasTemporaryPass: true,
              hasPermanentPass: true,
              isRemoved: true,
              acquisitions: {
                select: {
                  player: { select: { positionGroup: true } },
                },
              },
            },
          }),
          tx.bid.findUnique({
            where: {
              roomId_idempotencyKey: {
                roomId: input.roomId,
                idempotencyKey: input.idempotencyKey,
              },
            },
            select: { id: true },
          }),
        ]);

        const config = JSON.parse(room.configJson) as RoomConfigDTO;

        // Check timer expiration authoritatively on server
        if (room.state === 'BIDDING_OPEN' && room.deadlineEpochMs && now > Number(room.deadlineEpochMs)) {
          throw new Error('Bid arrived after the authoritative server deadline.');
        }

        const activePlayer = room.activePlayerId
          ? await tx.player.findUnique({
              where: { id: room.activePlayerId },
              select: { id: true, canonicalKey: true, positionGroup: true, basePriceCents: true },
            })
          : null;

        const alreadySold = activePlayer
          ? Boolean(
              await tx.roomAcquisition.findFirst({
                where: config.allowDuplicatePlayers
                  ? { roomId: room.id, playerId: activePlayer.id }
                  : {
                      roomId: room.id,
                      OR: [{ playerId: activePlayer.id }, { canonicalKey: activePlayer.canonicalKey }],
                    },
                select: { id: true },
              })
            )
          : false;

        const basePriceCents = activePlayer
          ? this.getEffectiveBasePriceCents(Number(activePlayer.basePriceCents), room.activeRoundType as 'MAIN' | 'ACCELERATED', config)
          : 0;

        const requiredMin = getNextMinimumBidCents({
          basePriceCents,
          currentBidCents: Number(room.currentBidCents),
          hasHighestBidder: Boolean(room.highestBidderId),
          incrementMode: config.incrementMode,
          fixedIncrementCents: config.fixedIncrementCents,
          roundType: room.activeRoundType as 'MAIN' | 'ACCELERATED',
        });

        const hasGK = participant
          ? participant.acquisitions.some((a) => a.player.positionGroup === 'GK')
          : false;

        const validation = validateBidRequest({
          participantExistsInRoom: Boolean(participant),
          participantAuthorized: Boolean(participant && !participant.isRemoved),
          auctionState: room.state as AuctionState,
          activePlayerId: room.activePlayerId,
          bidPlayerId: input.playerId,
          bidAmountCents: input.amountCents,
          requiredMinimumBidCents: requiredMin,
          basePriceCents,
          currentBidCents: Number(room.currentBidCents),
          hasHighestBidder: Boolean(room.highestBidderId),
          enforceFixedIncrements: true,
          remainingBudgetCents: participant ? Number(participant.remainingBudgetCents) : 0,
          currentSquadSize: participant ? participant.acquisitions.length : 0,
          minSquadSize: config.minSquadSize,
          maxSquadSize: config.maxSquadSize,
          minAcquisitionPriceCents: config.minAcquisitionPriceCents,
          enforcePositionMinimums: config.enforcePositionMinimums,
          hasGoalkeeper: hasGK,
          activePlayerGroup: (activePlayer?.positionGroup as any) ?? 'MID',
          playerAlreadySold: alreadySold,
          participantPermanentlyPassed: participant?.hasPermanentPass ?? false,
          idempotencyAlreadyProcessed: Boolean(existingIdemp),
          isCurrentHighestBidder: room.highestBidderId === participant?.id,
        });

        if (!validation.valid) {
          throw new Error(validation.reason || 'Bid rejected.');
        }

        const nextSeq = room.sequenceNumber + 1;
        const writeNow = Date.now();
        const refreshDurationSec =
          room.activeRoundType === 'ACCELERATED'
            ? config.acceleratedTimerSeconds || 10
            : config.timerSeconds || 15;
        const oldDeadline = Number(room.deadlineEpochMs ?? writeNow + refreshDurationSec * 1000);
        const antiMs = (config.antiSnipingSeconds || 5) * 1000;
        const remainingMs = oldDeadline - writeNow;
        // Refresh the countdown timer on every valid bid
        const newDeadline = writeNow + refreshDurationSec * 1000;
        const newExtensions = room.extensionsUsed + (remainingMs <= antiMs ? 1 : 0);

        const writes: Array<Promise<unknown>> = [
          tx.bid.create({
            data: {
              roomId: room.id,
              participantId: participant!.id,
              playerId: activePlayer!.id,
              amountCents: BigInt(input.amountCents),
              sequenceNumber: nextSeq,
              idempotencyKey: input.idempotencyKey,
            },
          }),
          tx.auctionRoom.update({
            where: { id: room.id },
            data: {
              currentBidCents: BigInt(input.amountCents),
              highestBidderId: participant!.id,
              sequenceNumber: nextSeq,
              deadlineEpochMs: BigInt(newDeadline),
              extensionsUsed: newExtensions,
            },
          }),
        ];

        if (participant!.hasTemporaryPass) {
          writes.push(
            tx.roomParticipant.update({
              where: { id: participant!.id },
              data: { hasTemporaryPass: false },
            })
          );
        }

        const [createdBid] = (await Promise.all(writes)) as [any, ...unknown[]];

        const club: ClubPreset = JSON.parse(participant!.clubJson);
        const bidDto: BidDTO = {
          id: createdBid.id,
          sequenceNumber: createdBid.sequenceNumber,
          participantId: participant!.id,
          participantName: participant!.displayName,
          clubName: club.name,
          clubShortCode: club.shortCode,
          clubColor: club.primaryColor,
          playerId: activePlayer!.id,
          amountCents: Number(createdBid.amountCents),
          createdAt: createdBid.createdAt.toISOString(),
        };

        const nextMinBidCents = getNextMinimumBidCents({
          basePriceCents,
          currentBidCents: input.amountCents,
          hasHighestBidder: true,
          incrementMode: config.incrementMode,
          fixedIncrementCents: config.fixedIncrementCents,
          roundType: room.activeRoundType as 'MAIN' | 'ACCELERATED',
        });

        return {
          bidDto,
          newDeadline,
          newExtensions,
          nextSeq,
          nextMinBidCents,
          club,
          participantName: participant!.displayName,
          participantId: participant!.id,
        };
      }, { maxWait: 10000, timeout: 15000 });

      const dbMs = Number((performance.now() - tDbStart).toFixed(2));
      this.scheduleLotTimer(input.roomId, result.newDeadline - Date.now());
      this.scheduleAITurn(input.roomId);

      const nextVer = this.bumpStateVersion(input.roomId);
      let roomState: RoomStateDTO;
      const cached = this.roomCache.get(input.roomId);
      if (cached && cached.activeLot && cached.activeLot.player.id === input.playerId) {
        const updatedLot: ActiveLotDTO = {
          ...cached.activeLot,
          currentBidCents: input.amountCents,
          highestBidderId: result.participantId,
          highestBidderName: result.participantName,
          highestBidderClub: result.club.name,
          highestBidderClubCode: result.club.shortCode,
          highestBidderColor: result.club.primaryColor,
          nextMinimumBidCents: result.nextMinBidCents,
          deadlineEpochMs: result.newDeadline,
          extensionsUsed: result.newExtensions,
          sequenceNumber: result.nextSeq,
          recentBids: [result.bidDto, ...cached.activeLot.recentBids].slice(0, 12),
        };
        roomState = {
          ...cached,
          stateVersion: nextVer,
          serverTimeEpochMs: Date.now(),
          participants: cached.participants.map((p) =>
            p.id === result.participantId ? { ...p, hasTemporaryPass: false } : p
          ),
          activeLot: updatedLot,
        };
        this.roomCache.set(input.roomId, roomState);
      } else {
        roomState = await this.getRoomStateById(input.roomId);
      }

      const delta = this.buildBidDelta(input.roomId, nextVer, roomState.activeLot!, result.bidDto);
      if (this.io) {
        this.io.to(input.roomId).emit('auction:bid_accepted', delta);
      }
      const serverMs = Number((performance.now() - tStart).toFixed(2));
      return { bid: result.bidDto, delta, stateVersion: nextVer, room: roomState, timing: { serverMs, dbMs } };
    });
  }

  async passOnLot(input: {
    roomId: string;
    participantId: string;
    playerId: string;
    mode?: 'TEMPORARY' | 'PERMANENT';
  }): Promise<RoomStateDTO> {
    return this.withRoomLock(input.roomId, async () => {
      const warm = this.roomCache.get(input.roomId);
      if (warm && warm.state === 'BIDDING_OPEN' && warm.activeLot?.player.id === input.playerId) {
        const lot = warm.activeLot;
        if (lot.highestBidderId === input.participantId) {
          throw new Error('The current highest bidder cannot withdraw or pass.');
        }
        const passType = input.mode ?? warm.config.passMode ?? 'TEMPORARY';
        await this.prisma.roomParticipant.update({
          where: { id: input.participantId },
          data:
            passType === 'PERMANENT'
              ? { hasPermanentPass: true, hasTemporaryPass: true }
              : { hasTemporaryPass: true },
        });

        const nextParticipants = warm.participants.map((p) =>
          p.id === input.participantId
            ? {
                ...p,
                hasTemporaryPass: true,
                hasPermanentPass: passType === 'PERMANENT' ? true : p.hasPermanentPass,
              }
            : p
        );
        const nextVer = this.bumpStateVersion(input.roomId);
        const nextRoom: RoomStateDTO = {
          ...warm,
          stateVersion: nextVer,
          serverTimeEpochMs: Date.now(),
          participants: nextParticipants,
        };
        this.roomCache.set(input.roomId, nextRoom);

        const eligibleOthers = nextParticipants.filter(
          (p) => p.id !== lot.highestBidderId && p.squadCount < warm.config.maxSquadSize
        );
        const allOthersPermanentPassed =
          eligibleOthers.length > 0 && eligibleOthers.every((p) => p.hasPermanentPass);
        const allPassedWithNoBid =
          !lot.highestBidderId &&
          nextParticipants
            .filter((p) => p.squadCount < warm.config.maxSquadSize)
            .every((p) => p.hasPermanentPass);

        if ((lot.highestBidderId && warm.config.earlyFinalizeOnAllPass && allOthersPermanentPassed) || allPassedWithNoBid) {
          const timer = this.activeTimers.get(input.roomId);
          if (timer) clearTimeout(timer);
          await this.finalizeLotInternal(input.roomId);
          return this.roomCache.get(input.roomId) ?? this.getRoomStateById(input.roomId);
        }

        this.io?.to(input.roomId).emit('room:pass_update', {
          roomId: input.roomId,
          stateVersion: nextVer,
          participantId: input.participantId,
          hasTemporaryPass: true,
          hasPermanentPass: passType === 'PERMANENT',
        });
        return nextRoom;
      }

      const room = await this.prisma.auctionRoom.findUniqueOrThrow({
        where: { id: input.roomId },
        include: {
          participants: {
            where: { isRemoved: false },
            include: { acquisitions: true },
          },
        },
      });
      if (room.state !== 'BIDDING_OPEN' || room.activePlayerId !== input.playerId) {
        throw new Error('Cannot pass when bidding is not open for this player.');
      }
      if (room.highestBidderId === input.participantId) {
        throw new Error('The current highest bidder cannot withdraw or pass.');
      }

      const config = JSON.parse(room.configJson) as RoomConfigDTO;
      const passType = input.mode ?? config.passMode ?? 'TEMPORARY';

      await this.prisma.roomParticipant.update({
        where: { id: input.participantId },
        data:
          passType === 'PERMANENT'
            ? { hasPermanentPass: true, hasTemporaryPass: true }
            : { hasTemporaryPass: true },
      });

      const updatedParticipants = await this.prisma.roomParticipant.findMany({
        where: { roomId: input.roomId, isRemoved: false },
        include: { acquisitions: true },
      });

      // Check early finalization if everyone except highest bidder permanently passed
      const eligibleOthers = updatedParticipants.filter(
        (p) =>
          p.id !== room.highestBidderId &&
          p.acquisitions.length < config.maxSquadSize
      );
      const allOthersPermanentPassed =
        eligibleOthers.length > 0 && eligibleOthers.every((p) => p.hasPermanentPass);
      const allPassedWithNoBid =
        !room.highestBidderId &&
        updatedParticipants
          .filter((p) => p.acquisitions.length < config.maxSquadSize)
          .every((p) => p.hasPermanentPass);

      if ((room.highestBidderId && config.earlyFinalizeOnAllPass && allOthersPermanentPassed) || allPassedWithNoBid) {
        const timer = this.activeTimers.get(input.roomId);
        if (timer) clearTimeout(timer);
        await this.finalizeLotInternal(input.roomId);
        return this.getRoomStateById(input.roomId);
      }

      await this.broadcastRoomState(input.roomId);
      return this.getRoomStateById(input.roomId);
    });
  }

  async finalizeActiveLot(roomId: string): Promise<void> {
    await this.withRoomLock(roomId, async () => {
      await this.finalizeLotInternal(roomId);
    });
  }

  private async finalizeLotInternal(roomId: string): Promise<void> {
    this.clearTimersForRoom(roomId);

    const outcome = await this.prisma.$transaction(async (tx) => {
      const room = await tx.auctionRoom.findUnique({
        where: { id: roomId },
        include: { participants: { where: { isRemoved: false } } },
      });
      if (!room || room.state !== 'BIDDING_OPEN' || !room.activePlayerId) {
        return null;
      }

      const activePlayer = await tx.player.findUniqueOrThrow({
        where: { id: room.activePlayerId },
      });

      this.assertValidTransition('BIDDING_OPEN', 'BIDDING_CLOSED');
      await tx.auctionRoom.update({
        where: { id: roomId },
        data: { state: 'BIDDING_CLOSED' },
      });

      if (room.highestBidderId && Number(room.currentBidCents) > 0) {
        const winner = room.participants.find((p) => p.id === room.highestBidderId);
        if (!winner) throw new Error('Highest bidder missing during finalization');

        const price = room.currentBidCents;
        if (winner.remainingBudgetCents < price) {
          throw new Error('Invariant violation: insufficient remaining budget at finalization');
        }

        // Atomic acquisition creation (unique [roomId, playerId] prevents duplicate sales)
        await tx.roomAcquisition.create({
          data: {
            roomId: room.id,
            participantId: winner.id,
            playerId: activePlayer.id,
            canonicalKey: activePlayer.canonicalKey,
            purchasePriceCents: price,
            roundType: room.activeRoundType,
          },
        });

        await tx.roomParticipant.update({
          where: { id: winner.id },
          data: {
            remainingBudgetCents: winner.remainingBudgetCents - price,
            totalSpentCents: winner.totalSpentCents + price,
          },
        });

        await tx.auctionRoom.update({
          where: { id: room.id },
          data: {
            state: 'SOLD',
            deadlineEpochMs: null,
          },
        });

        const club: ClubPreset = JSON.parse(winner.clubJson);
        await tx.roomChatMessage.create({
          data: {
            roomId: room.id,
            senderName: 'Auctioneer',
            message: `SOLD! ${activePlayer.displayName} (${activePlayer.ovr} ${activePlayer.primaryPosition}) joins ${club.name} for $${(Number(price) / 100_000_000).toFixed(2)}M.`,
            isSystem: true,
          },
        });

        return {
          status: 'SOLD' as const,
          player: toPlayerDTO(activePlayer),
          winnerId: winner.id,
          winnerName: winner.displayName,
          winnerClub: club,
          priceCents: Number(price),
        };
      } else {
        const unsold: string[] = JSON.parse(room.unsoldPoolJson);
        if (!unsold.includes(activePlayer.id)) {
          unsold.push(activePlayer.id);
        }

        await tx.auctionRoom.update({
          where: { id: room.id },
          data: {
            state: 'UNSOLD',
            unsoldPoolJson: JSON.stringify(unsold),
            deadlineEpochMs: null,
          },
        });

        await tx.roomChatMessage.create({
          data: {
            roomId: room.id,
            senderName: 'Auctioneer',
            message: `UNSOLD — ${activePlayer.displayName} (${activePlayer.ovr} ${activePlayer.primaryPosition}) moves to the accelerated pool.`,
            isSystem: true,
          },
        });

        return {
          status: 'UNSOLD' as const,
          player: toPlayerDTO(activePlayer),
        };
      }
    }, { maxWait: 10000, timeout: 15000 });

    if (!outcome) return;

    const roomState = await this.getRoomStateById(roomId);
    if (this.io) {
      this.io.to(roomId).emit(outcome.status === 'SOLD' ? 'auction:sold' : 'auction:unsold', {
        outcome,
        room: roomState,
      });
    }

    const intermissionMs = Math.max(1500, (roomState.config.intermissionSeconds ?? 3) * 1000);
    this.scheduleNextLot(roomId, intermissionMs);
  }

  private scheduleNextLot(roomId: string, delayMs: number): void {
    const existing = this.revealTimers.get(roomId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      void this.runSafeTimer('advanceNextLot', () => this.advanceToNextLot(roomId));
    }, delayMs);
    this.revealTimers.set(roomId, timer);
  }

  async advanceToNextLot(roomId: string): Promise<void> {
    await this.withRoomLock(roomId, async () => {
      const room = await this.prisma.auctionRoom.findUnique({
        where: { id: roomId },
        include: {
          participants: {
            where: { isRemoved: false },
            include: { acquisitions: true },
          },
          acquisitions: true,
        },
      });
      if (!room || room.state === 'PAUSED' || room.state === 'AUCTION_COMPLETED') return;

      const config = JSON.parse(room.configJson) as RoomConfigDTO;
      const queue: string[] = JSON.parse(room.playerQueueJson);
      const unsoldPool: string[] = JSON.parse(room.unsoldPoolJson);

      // Stop early if every club reached max squad size
      const allFull = room.participants.every((p) => p.acquisitions.length >= config.maxSquadSize);
      if (allFull) {
        await this.completeAuctionInternal(roomId, 'All squads reached maximum capacity.');
        return;
      }

      const soldCanonicalKeys = new Set(room.acquisitions.map((a) => a.canonicalKey));
      const soldPlayerIds = new Set(room.acquisitions.map((a) => a.playerId));

      let nextIndex = room.activeLotIndex + 1;
      let nextPlayerId: string | null = null;

      const cachedPlayers = this.roomPlayersCache.get(roomId);
      while (nextIndex < queue.length) {
        const candidateId = queue[nextIndex];
        if (!soldPlayerIds.has(candidateId)) {
          const p = cachedPlayers?.get(candidateId) ?? (await this.prisma.player.findUnique({ where: { id: candidateId } }));
          if (p && (config.allowDuplicatePlayers || !soldCanonicalKeys.has(p.canonicalKey))) {
            nextPlayerId = p.id;
            break;
          }
        }
        nextIndex++;
      }

      if (!nextPlayerId) {
        // Main round finished
        if (room.activeRoundType === 'MAIN' && unsoldPool.length > 0) {
          // Enter ACCELERATED_ROUND automatically if any team is below minSquadSize or unsold pool has players
          await this.prisma.auctionRoom.update({
            where: { id: roomId },
            data: {
              state: 'ACCELERATED_ROUND',
              activeRoundType: 'ACCELERATED',
              activePlayerId: null,
              currentBidCents: BigInt(0),
              highestBidderId: null,
              deadlineEpochMs: null,
            },
          });
          await this.prisma.roomChatMessage.create({
            data: {
              roomId,
              senderName: 'Auctioneer',
              message: `Main pool complete! Accelerated Round open (${unsoldPool.length} unsold players available for nomination).`,
              isSystem: true,
            },
          });
          await this.broadcastRoomState(roomId);
          return;
        }

        await this.completeAuctionInternal(roomId, 'All queued players processed.');
        return;
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.auctionRoom.update({
          where: { id: roomId },
          data: {
            state: 'PLAYER_REVEAL',
            activeLotIndex: nextIndex,
            activePlayerId: nextPlayerId,
            currentBidCents: BigInt(0),
            highestBidderId: null,
            deadlineEpochMs: null,
            remainingMsWhenPaused: null,
            extensionsUsed: 0,
            sequenceNumber: 0,
          },
        });
        await tx.roomParticipant.updateMany({
          where: { roomId },
          data: { hasTemporaryPass: false, hasPermanentPass: false },
        });
      });

      await this.broadcastRoomState(roomId);
      this.scheduleRevealToOpen(roomId, 1600);
    });
  }

  async nominateAcceleratedPlayer(roomId: string, participantId: string, playerId: string): Promise<RoomStateDTO> {
    return this.withRoomLock(roomId, async () => {
      const room = await this.prisma.auctionRoom.findUniqueOrThrow({
        where: { id: roomId },
        include: {
          participants: {
            where: { isRemoved: false },
            include: { acquisitions: true },
          },
        },
      });
      if (room.state !== 'ACCELERATED_ROUND') {
        throw new Error('Nominations are only accepted during the Accelerated Round.');
      }

      const config = JSON.parse(room.configJson) as RoomConfigDTO;
      const nominator = room.participants.find((p) => p.id === participantId);
      if (!nominator) throw new Error('Participant not found in room.');

      // Prioritize teams below minimum squad size if any exist
      const teamsBelowMin = room.participants.filter((p) => !p.isAI && p.acquisitions.length < config.minSquadSize);
      if (teamsBelowMin.length > 0 && nominator.acquisitions.length >= config.minSquadSize && !nominator.isHost) {
        throw new Error('Teams that have not yet completed their minimum squad have nomination priority.');
      }

      const unsoldPool: string[] = JSON.parse(room.unsoldPoolJson);
      if (!unsoldPool.includes(playerId)) {
        throw new Error('Selected player is not in the unsold pool.');
      }

      const updatedUnsold = unsoldPool.filter((id) => id !== playerId);
      await this.prisma.$transaction(async (tx) => {
        await tx.auctionRoom.update({
          where: { id: roomId },
          data: {
            state: 'PLAYER_REVEAL',
            activeRoundType: 'ACCELERATED',
            unsoldPoolJson: JSON.stringify(updatedUnsold),
            activePlayerId: playerId,
            currentBidCents: BigInt(0),
            highestBidderId: null,
            deadlineEpochMs: null,
            extensionsUsed: 0,
            sequenceNumber: 0,
          },
        });
        await tx.roomParticipant.updateMany({
          where: { roomId },
          data: { hasTemporaryPass: false, hasPermanentPass: false },
        });
      });

      await this.broadcastRoomState(roomId);
      this.scheduleRevealToOpen(roomId, 1200);
      return this.getRoomStateById(roomId);
    });
  }

  // Host Controls (Section 23)
  private async assertHost(roomId: string, actorId: string) {
    const room = await this.prisma.auctionRoom.findUniqueOrThrow({
      where: { id: roomId },
      include: { participants: { where: { isRemoved: false } } },
    });
    if (room.hostParticipantId !== actorId) {
      throw new Error('Host permission required for this action.');
    }
    const actor = room.participants.find((p) => p.id === actorId);
    return { room, actorName: actor?.displayName ?? 'Host' };
  }

  async pauseAuction(roomId: string, actorId: string): Promise<RoomStateDTO> {
    return this.withRoomLock(roomId, async () => {
      const { actorName } = await this.assertHost(roomId, actorId);
      await this.pauseAuctionInternal(roomId, actorName);
      return this.getRoomStateById(roomId);
    });
  }

  private async pauseAuctionInternal(roomId: string, actorName: string): Promise<void> {
    const room = await this.prisma.auctionRoom.findUniqueOrThrow({ where: { id: roomId } });
    if (room.state === 'PAUSED' || room.state === 'LOBBY' || room.state === 'AUCTION_COMPLETED') return;

    this.clearTimersForRoom(roomId);
    const remainingMs = room.deadlineEpochMs ? Math.max(1000, Number(room.deadlineEpochMs) - Date.now()) : null;

    await this.prisma.$transaction(async (tx) => {
      await tx.auctionRoom.update({
        where: { id: roomId },
        data: {
          previousStateBeforePause: room.state,
          state: 'PAUSED',
          remainingMsWhenPaused: remainingMs !== null ? BigInt(remainingMs) : null,
        },
      });
      await tx.hostAuditLog.create({
        data: {
          roomId,
          actorName,
          action: 'PAUSE_AUCTION',
          details: `Paused auction from state ${room.state}.`,
        },
      });
    });

    await this.broadcastRoomState(roomId);
  }

  async resumeAuction(roomId: string, actorId: string): Promise<RoomStateDTO> {
    return this.withRoomLock(roomId, async () => {
      const { room, actorName } = await this.assertHost(roomId, actorId);
      if (room.state !== 'PAUSED') throw new Error('Auction is not paused.');

      const targetState = (room.previousStateBeforePause as AuctionState) || 'BIDDING_OPEN';
      const remainingMs = Number(room.remainingMsWhenPaused ?? 10_000);
      const newDeadline = targetState === 'BIDDING_OPEN' ? Date.now() + remainingMs : null;

      await this.prisma.$transaction(async (tx) => {
        await tx.auctionRoom.update({
          where: { id: roomId },
          data: {
            state: targetState,
            previousStateBeforePause: null,
            deadlineEpochMs: newDeadline ? BigInt(newDeadline) : null,
            remainingMsWhenPaused: null,
          },
        });
        await tx.hostAuditLog.create({
          data: {
            roomId,
            actorName,
            action: 'RESUME_AUCTION',
            details: `Resumed auction into state ${targetState}.`,
          },
        });
      });

      await this.broadcastRoomState(roomId);
      if (targetState === 'BIDDING_OPEN') {
        this.scheduleLotTimer(roomId, remainingMs);
        this.scheduleAITurn(roomId);
      } else if (targetState === 'PLAYER_REVEAL') {
        this.scheduleRevealToOpen(roomId, 1200);
      } else if (targetState === 'INTERMISSION') {
        this.scheduleNextLot(roomId, 1200);
      }
      return this.getRoomStateById(roomId);
    });
  }

  async skipPlayerBeforeBidding(roomId: string, actorId: string): Promise<RoomStateDTO> {
    return this.withRoomLock(roomId, async () => {
      const { room, actorName } = await this.assertHost(roomId, actorId);
      if (room.state !== 'PLAYER_REVEAL' && !(room.state === 'BIDDING_OPEN' && !room.highestBidderId)) {
        throw new Error('Cannot skip a player after bidding has started.');
      }

      this.clearTimersForRoom(roomId);
      const unsold: string[] = JSON.parse(room.unsoldPoolJson);
      if (room.activePlayerId && !unsold.includes(room.activePlayerId)) {
        unsold.push(room.activePlayerId);
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.auctionRoom.update({
          where: { id: roomId },
          data: {
            state: 'UNSOLD',
            unsoldPoolJson: JSON.stringify(unsold),
            deadlineEpochMs: null,
          },
        });
        await tx.hostAuditLog.create({
          data: {
            roomId,
            actorName,
            action: 'SKIP_PLAYER',
            details: `Skipped active lot ${room.activePlayerId} before any bids were accepted.`,
          },
        });
      });

      await this.broadcastRoomState(roomId);
      this.scheduleNextLot(roomId, 1000);
      return this.getRoomStateById(roomId);
    });
  }

  async adjustTimerBetweenPlayers(roomId: string, actorId: string, newTimerSeconds: number): Promise<RoomStateDTO> {
    return this.withRoomLock(roomId, async () => {
      const { room, actorName } = await this.assertHost(roomId, actorId);
      if (newTimerSeconds < 5 || newTimerSeconds > 120) {
        throw new Error('Timer duration must be between 5 and 120 seconds.');
      }
      const config = JSON.parse(room.configJson) as RoomConfigDTO;
      config.timerSeconds = Math.round(newTimerSeconds);

      await this.prisma.$transaction(async (tx) => {
        await tx.auctionRoom.update({
          where: { id: roomId },
          data: { configJson: JSON.stringify(config) },
        });
        await tx.hostAuditLog.create({
          data: {
            roomId,
            actorName,
            action: 'ADJUST_TIMER',
            details: `Updated player timer to ${config.timerSeconds}s for upcoming lots.`,
          },
        });
      });

      await this.broadcastRoomState(roomId);
      return this.getRoomStateById(roomId);
    });
  }

  async removeParticipant(roomId: string, actorId: string, targetParticipantId: string): Promise<RoomStateDTO> {
    return this.withRoomLock(roomId, async () => {
      const { room, actorName } = await this.assertHost(roomId, actorId);
      if (targetParticipantId === actorId) {
        throw new Error('Host cannot remove themselves; transfer host first.');
      }
      const target = room.participants.find((p) => p.id === targetParticipantId);
      if (!target) throw new Error('Participant not found.');

      await this.prisma.$transaction(async (tx) => {
        await tx.roomParticipant.update({
          where: { id: targetParticipantId },
          data: { isRemoved: true, isConnected: false },
        });
        await tx.hostAuditLog.create({
          data: {
            roomId,
            actorName,
            action: 'REMOVE_PARTICIPANT',
            details: `Removed participant ${target.displayName}.`,
          },
        });
      });

      if (this.io) {
        this.io.to(roomId).emit('room:participant_removed', { participantId: targetParticipantId });
      }
      await this.broadcastRoomState(roomId);
      return this.getRoomStateById(roomId);
    });
  }

  async transferHost(roomId: string, actorId: string, newHostParticipantId: string): Promise<RoomStateDTO> {
    return this.withRoomLock(roomId, async () => {
      const { room, actorName } = await this.assertHost(roomId, actorId);
      const target = room.participants.find((p) => p.id === newHostParticipantId && !p.isAI);
      if (!target) throw new Error('Target human participant not found.');

      await this.prisma.$transaction(async (tx) => {
        await tx.roomParticipant.update({ where: { id: actorId }, data: { isHost: false } });
        await tx.roomParticipant.update({ where: { id: target.id }, data: { isHost: true } });
        await tx.auctionRoom.update({ where: { id: roomId }, data: { hostParticipantId: target.id } });
        await tx.hostAuditLog.create({
          data: {
            roomId,
            actorName,
            action: 'TRANSFER_HOST',
            details: `Transferred host role to ${target.displayName}.`,
          },
        });
      });

      await this.broadcastRoomState(roomId);
      return this.getRoomStateById(roomId);
    });
  }

  async endAuction(roomId: string, actorId: string): Promise<RoomStateDTO> {
    return this.withRoomLock(roomId, async () => {
      const { actorName } = await this.assertHost(roomId, actorId);
      await this.completeAuctionInternal(roomId, `Ended by host (${actorName}).`);
      return this.getRoomStateById(roomId);
    });
  }

  async startAcceleratedRound(roomId: string, actorId: string): Promise<RoomStateDTO> {
    return this.withRoomLock(roomId, async () => {
      const { room, actorName } = await this.assertHost(roomId, actorId);
      const unsoldPool: string[] = JSON.parse(room.unsoldPoolJson);
      if (unsoldPool.length === 0) {
        throw new Error('No unsold players available for an accelerated round.');
      }
      this.clearTimersForRoom(roomId);

      await this.prisma.$transaction(async (tx) => {
        await tx.auctionRoom.update({
          where: { id: roomId },
          data: {
            state: 'ACCELERATED_ROUND',
            activeRoundType: 'ACCELERATED',
            activePlayerId: null,
            currentBidCents: BigInt(0),
            highestBidderId: null,
            deadlineEpochMs: null,
          },
        });
        await tx.hostAuditLog.create({
          data: {
            roomId,
            actorName,
            action: 'START_ACCELERATED_ROUND',
            details: `Started Accelerated Round with ${unsoldPool.length} unsold players.`,
          },
        });
      });

      await this.broadcastRoomState(roomId);
      return this.getRoomStateById(roomId);
    });
  }

  private async completeAuctionInternal(roomId: string, reason: string): Promise<void> {
    this.clearTimersForRoom(roomId);
    await this.prisma.$transaction(async (tx) => {
      await tx.auctionRoom.update({
        where: { id: roomId },
        data: {
          state: 'AUCTION_COMPLETED',
          activePlayerId: null,
          deadlineEpochMs: null,
        },
      });
      await tx.hostAuditLog.create({
        data: {
          roomId,
          actorName: 'Arena System',
          action: 'COMPLETE_AUCTION',
          details: reason,
        },
      });
    });

    const finalState = await this.getRoomStateById(roomId);
    if (this.io) {
      this.io.to(roomId).emit('auction:completed', { room: finalState });
    }
  }

  async postChatMessage(roomId: string, participantId: string, message: string): Promise<void> {
    const clean = message.trim().slice(0, 400);
    if (!clean) return;
    const participant = await this.prisma.roomParticipant.findUnique({ where: { id: participantId } });
    if (!participant || participant.roomId !== roomId || participant.isRemoved) return;
    const club: ClubPreset = JSON.parse(participant.clubJson);

    const created = await this.prisma.roomChatMessage.create({
      data: {
        roomId,
        participantId: participant.id,
        senderName: participant.displayName,
        clubShortCode: club.shortCode,
        message: clean,
        isSystem: false,
      },
    });

    const msgDto = {
      id: created.id,
      participantId: created.participantId,
      senderName: created.senderName,
      clubShortCode: created.clubShortCode,
      message: created.message,
      isSystem: created.isSystem,
      createdAt: created.createdAt.toISOString(),
    };

    const cached = this.roomCache.get(roomId);
    if (cached) {
      this.roomCache.set(roomId, {
        ...cached,
        chat: [...cached.chat, msgDto].slice(-50),
      });
    }

    if (this.io) {
      this.io.to(roomId).emit('room:chat_message', msgDto);
    }
  }

  private getEffectiveBasePriceCents(
    rawBaseCents: number,
    roundType: 'MAIN' | 'ACCELERATED',
    config: RoomConfigDTO
  ): number {
    if (roundType !== 'ACCELERATED') return rawBaseCents;
    const discounted = Math.round(rawBaseCents * (1 - (config.acceleratedDiscountPct ?? 30) / 100));
    return Math.max(config.minAcquisitionPriceCents, discounted);
  }

  async broadcastRoomState(roomId: string): Promise<void> {
    if (!this.io) return;
    const state = await this.getRoomStateById(roomId);
    this.io.to(roomId).emit('room:state', state);
  }

  async getRoomStateByCode(code: string): Promise<RoomStateDTO> {
    const room = await this.prisma.auctionRoom.findUniqueOrThrow({
      where: { code: code.trim().toUpperCase() },
    });
    return this.getRoomStateById(room.id);
  }

  async getRoomStateById(roomId: string): Promise<RoomStateDTO> {
    const room = await this.prisma.auctionRoom.findUniqueOrThrow({
      where: { id: roomId },
      include: {
        participants: {
          where: { isRemoved: false },
          orderBy: { createdAt: 'asc' },
          include: {
            acquisitions: {
              orderBy: { purchasedAt: 'desc' },
              include: { player: true },
            },
          },
        },
        chatMessages: {
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          take: 30,
        },
      },
    });

    const config = JSON.parse(room.configJson) as RoomConfigDTO;
    const queueIds: string[] = JSON.parse(room.playerQueueJson);
    const unsoldPoolIds: string[] = JSON.parse(room.unsoldPoolJson);

    const participantDtos: RoomParticipantDTO[] = room.participants.map((p) => {
      const club: ClubPreset = JSON.parse(p.clubJson);
      const squad: PurchasedPlayerDTO[] = p.acquisitions.map((a) => ({
        acquisitionId: a.id,
        player: toPlayerDTO(a.player),
        purchasePriceCents: Number(a.purchasePriceCents),
        purchasedAt: a.purchasedAt.toISOString(),
        roundType: a.roundType as 'MAIN' | 'ACCELERATED',
      }));
      const hasGK = squad.some((s) => s.player.positionGroup === 'GK');
      const protection = computeSmartBudgetProtection({
        remainingBudgetCents: Number(p.remainingBudgetCents),
        currentSquadSize: squad.length,
        minSquadSize: config.minSquadSize,
        maxSquadSize: config.maxSquadSize,
        minAcquisitionPriceCents: config.minAcquisitionPriceCents,
        enforcePositionMinimums: config.enforcePositionMinimums,
        hasGoalkeeper: hasGK,
      });

      return {
        id: p.id,
        displayName: p.displayName,
        avatarColor: p.avatarColor,
        isHost: p.isHost,
        isReady: p.isReady,
        isConnected: p.isConnected,
        isAI: p.isAI,
        aiDifficulty: p.aiDifficulty as AIDifficulty | null,
        club,
        remainingBudgetCents: Number(p.remainingBudgetCents),
        totalSpentCents: Number(p.totalSpentCents),
        squadCount: squad.length,
        squad,
        hasTemporaryPass: p.hasTemporaryPass,
        hasPermanentPass: p.hasPermanentPass,
        maxAllowedBidCents: protection.maxAllowedBidCents,
        reservedBudgetCents: protection.reservedBudgetCents,
        lastSeenAt: p.lastSeenAt.toISOString(),
      };
    });

    const cachedPlayers = this.roomPlayersCache.get(roomId);
    let activeLot: ActiveLotDTO | null = null;
    if (room.activePlayerId) {
      const cachedDto = cachedPlayers?.get(room.activePlayerId);
      const activePlayer = cachedDto ? null : await this.prisma.player.findUnique({ where: { id: room.activePlayerId } });
      const activePlayerDto = cachedDto ?? (activePlayer ? toPlayerDTO(activePlayer) : null);
      if (activePlayerDto) {
        const recentBidRows = await this.prisma.bid.findMany({
          where: { roomId: room.id, playerId: activePlayerDto.id },
          orderBy: { sequenceNumber: 'desc' },
          take: 12,
          include: { participant: true },
        });
        const recentBids: BidDTO[] = recentBidRows.map((b) => {
          const c: ClubPreset = JSON.parse(b.participant.clubJson);
          return {
            id: b.id,
            sequenceNumber: b.sequenceNumber,
            participantId: b.participantId,
            participantName: b.participant.displayName,
            clubName: c.name,
            clubShortCode: c.shortCode,
            clubColor: c.primaryColor,
            playerId: b.playerId,
            amountCents: Number(b.amountCents),
            createdAt: b.createdAt.toISOString(),
          };
        });

        const highestParticipant = room.highestBidderId
          ? participantDtos.find((p) => p.id === room.highestBidderId)
          : null;

        const basePriceCents = this.getEffectiveBasePriceCents(
          activePlayerDto.basePriceCents,
          room.activeRoundType as 'MAIN' | 'ACCELERATED',
          config
        );

        activeLot = {
          lotIndex: room.activeLotIndex,
          totalLots: queueIds.length,
          roundType: room.activeRoundType as 'MAIN' | 'ACCELERATED',
          player: activePlayerDto,
          basePriceCents,
          currentBidCents: Number(room.currentBidCents),
          highestBidderId: highestParticipant?.id ?? null,
          highestBidderName: highestParticipant?.displayName ?? null,
          highestBidderClub: highestParticipant?.club.name ?? null,
          highestBidderClubCode: highestParticipant?.club.shortCode ?? null,
          highestBidderColor: highestParticipant?.club.primaryColor ?? null,
          nextMinimumBidCents: getNextMinimumBidCents({
            basePriceCents,
            currentBidCents: Number(room.currentBidCents),
            hasHighestBidder: Boolean(highestParticipant),
            incrementMode: config.incrementMode,
            fixedIncrementCents: config.fixedIncrementCents,
            roundType: room.activeRoundType as 'MAIN' | 'ACCELERATED',
          }),
          deadlineEpochMs: room.deadlineEpochMs ? Number(room.deadlineEpochMs) : null,
          remainingMsWhenPaused: room.remainingMsWhenPaused ? Number(room.remainingMsWhenPaused) : null,
          extensionsUsed: room.extensionsUsed,
          sequenceNumber: room.sequenceNumber,
          recentBids,
        };
      }
    }

    let upcomingPlayers: PlayerDTO[] = [];
    if (config.showUpcomingPlayers && room.state !== 'AUCTION_COMPLETED') {
      const nextIds = queueIds.slice(room.activeLotIndex + 1, room.activeLotIndex + 6);
      if (nextIds.length > 0) {
        if (cachedPlayers) {
          upcomingPlayers = nextIds
            .map((id) => cachedPlayers.get(id))
            .filter((x): x is PlayerDTO => Boolean(x));
        }
        if (upcomingPlayers.length < nextIds.length) {
          const rows = await this.prisma.player.findMany({ where: { id: { in: nextIds } } });
          const byId = new Map(rows.map((r) => [r.id, toPlayerDTO(r)]));
          upcomingPlayers = nextIds.map((id) => byId.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
        }
      }
    }

    const allAcquisitions = await this.prisma.roomAcquisition.findMany({
      where: { roomId: room.id },
      orderBy: { purchasedAt: 'desc' },
      take: 25,
      include: { player: true, participant: true },
    });

    const recentSales = allAcquisitions.map((a) => {
      const c: ClubPreset = JSON.parse(a.participant.clubJson);
      return {
        playerId: a.playerId,
        playerName: a.player.displayName,
        ovr: a.player.ovr,
        position: a.player.primaryPosition,
        buyerParticipantId: a.participantId,
        buyerName: a.participant.displayName,
        buyerClub: c.name,
        priceCents: Number(a.purchasePriceCents),
        status: 'SOLD' as const,
        roundType: a.roundType as 'MAIN' | 'ACCELERATED',
        soldAt: a.purchasedAt.toISOString(),
      };
    });

    const totalSoldCount = await this.prisma.roomAcquisition.count({ where: { roomId: room.id } });

    const finalStandings =
      room.state === 'AUCTION_COMPLETED'
        ? rankTeams(
            participantDtos.map((p) =>
              evaluateParticipantTeam({
                participantId: p.id,
                managerName: p.displayName,
                club: p.club,
                squad: p.squad,
                remainingBudgetCents: p.remainingBudgetCents,
                totalSpentCents: p.totalSpentCents,
                minSquadSize: config.minSquadSize,
              })
            )
          )
        : null;

    this.roomCodeToId.set(room.code, room.id);
    this.roomQueueIdsCache.set(room.id, queueIds);
    for (const p of room.participants) {
      this.tokenToAuthCache.set(p.sessionToken, { roomId: room.id, participantId: p.id });
    }
    const dto: RoomStateDTO = {
      id: room.id,
      code: room.code,
      stateVersion: this.getStateVersion(roomId),
      state: room.state as AuctionState,
      previousStateBeforePause: (room.previousStateBeforePause as AuctionState) ?? null,
      config,
      hostParticipantId: room.hostParticipantId,
      exchangeRate: {
        base: 'USD',
        quote: 'INR',
        rate: room.exchangeRateUsdInr,
        rateDate: room.exchangeRateDate,
        source: room.exchangeRateSource,
        isFallback: room.exchangeRateFallback,
        lockedAtStart: room.exchangeRateLocked,
      },
      serverTimeEpochMs: Date.now(),
      participants: participantDtos,
      activeLot,
      upcomingPlayers,
      unsoldCount: unsoldPoolIds.length,
      soldCount: totalSoldCount,
      recentSales,
      chat: [...room.chatMessages].reverse().map((m) => ({
        id: m.id,
        participantId: m.participantId,
        senderName: m.senderName,
        clubShortCode: m.clubShortCode,
        message: m.message,
        isSystem: m.isSystem,
        createdAt: m.createdAt.toISOString(),
      })),
      auditLogs: room.auditLogs.map((l) => ({
        id: l.id,
        actorName: l.actorName,
        action: l.action,
        details: l.details,
        createdAt: l.createdAt.toISOString(),
      })),
      finalStandings,
    };
    this.roomCache.set(roomId, dto);
    return dto;
  }
}
