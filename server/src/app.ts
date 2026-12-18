import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { Server as SocketIOServer } from 'socket.io';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import {
  CLUB_PRESETS,
  FormationName,
  evaluateParticipantTeam,
  scoreSquadForFormation,
} from '@faa/shared';
import { AuctionEngine, getDefaultRoomConfig } from './engine/auctionEngine.js';
import { currencyService } from './services/currencyService.js';
import {
  buildEligiblePoolAndQueue,
  queryPlayersPaginated,
  toPlayerDTO,
} from './services/playerService.js';

export interface ServerContext {
  app: express.Express;
  httpServer: http.Server;
  io: SocketIOServer;
  engine: AuctionEngine;
}

const clubSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(2).max(64),
  shortCode: z.string().min(2).max(5),
  primaryColor: z.string().min(4).max(16),
  secondaryColor: z.string().min(4).max(16),
  accentColor: z.string().min(4).max(16),
  league: z.string().min(1).max(64),
  logoUrl: z.string().max(500).optional(),
  logoSource: z.string().max(300).optional(),
  logoLicense: z.string().max(300).optional(),
  isCustom: z.boolean().optional(),
});

export function createAppServer(prisma: PrismaClient, corsOrigin = '*'): ServerContext {
  const app = express();
  const httpServer = http.createServer(app);
  const resolvedOrigin =
    corsOrigin === '*'
      ? true
      : corsOrigin
          .split(',')
          .map((s) => s.trim().replace(/\/+$/, ''))
          .filter(Boolean);

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: resolvedOrigin,
      credentials: true,
    },
    perMessageDeflate: false,
    pingInterval: 15000,
    pingTimeout: 10000,
    transports: ['websocket', 'polling'],
  });

  const engine = new AuctionEngine(prisma);
  engine.attachSocketServer(io);

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );
  app.use(
    cors({
      origin: resolvedOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  // Health
  app.get('/api/health', async (_req, res) => {
    const playerCount = await prisma.player.count();
    res.json({ ok: true, database: 'connected', playerCount, serverTimeEpochMs: Date.now() });
  });

  // Currency rates
  app.get('/api/currency', async (_req, res, next) => {
    try {
      const [usdInr, eurUsd] = await Promise.all([
        currencyService.getUsdToInrRate(prisma),
        currencyService.getEurToUsdRate(),
      ]);
      res.json({ usdInr, eurUsd });
    } catch (err) {
      next(err);
    }
  });

  // Players scouting database (paginated)
  app.get('/api/players', async (req, res, next) => {
    try {
      const q = req.query;
      const num = (v: unknown) => (v !== undefined && v !== '' ? Number(v) : undefined);
      const bool = (v: unknown) =>
        v === 'true' ? true : v === 'false' ? false : undefined;

      const result = await queryPlayersPaginated(prisma, {
        search: typeof q.search === 'string' ? q.search : undefined,
        versionType: typeof q.versionType === 'string' ? q.versionType : undefined,
        isLegend: bool(q.isLegend),
        isRetired: bool(q.isRetired),
        decade: typeof q.decade === 'string' ? q.decade : undefined,
        league: typeof q.league === 'string' ? q.league : undefined,
        club: typeof q.club === 'string' ? q.club : undefined,
        nationality: typeof q.nationality === 'string' ? q.nationality : undefined,
        position: typeof q.position === 'string' ? q.position : undefined,
        positionGroup: typeof q.positionGroup === 'string' ? q.positionGroup : undefined,
        minRating: num(q.minRating),
        maxRating: num(q.maxRating),
        minAge: num(q.minAge),
        maxAge: num(q.maxAge),
        minBasePriceCents: num(q.minBasePriceCents),
        maxBasePriceCents: num(q.maxBasePriceCents),
        minMarketValueCents: num(q.minMarketValueCents),
        maxMarketValueCents: num(q.maxMarketValueCents),
        sortBy: (q.sortBy as any) || 'ovr',
        sortDir: (q.sortDir as any) || 'desc',
        page: num(q.page) ?? 1,
        pageSize: num(q.pageSize) ?? 24,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/players/filters', async (_req, res, next) => {
    try {
      const [leagues, nationalities, decades, positions, sources] = await Promise.all([
        prisma.player.findMany({ select: { league: true }, distinct: ['league'], orderBy: { league: 'asc' } }),
        prisma.player.findMany({ select: { nationality: true }, distinct: ['nationality'], orderBy: { nationality: 'asc' } }),
        prisma.player.findMany({ select: { decade: true }, distinct: ['decade'], orderBy: { decade: 'asc' } }),
        prisma.player.findMany({ select: { primaryPosition: true }, distinct: ['primaryPosition'], orderBy: { primaryPosition: 'asc' } }),
        prisma.datasetSource.findMany({ orderBy: { importedAt: 'desc' } }),
      ]);
      res.json({
        leagues: leagues.map((l) => l.league),
        nationalities: nationalities.map((n) => n.nationality),
        decades: decades.map((d) => d.decade),
        positions: positions.map((p) => p.primaryPosition),
        sources,
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/players/:id/versions', async (req, res, next) => {
    try {
      const player = await prisma.player.findUnique({ where: { id: req.params.id } });
      if (!player) {
        res.status(404).json({ error: 'Player not found.' });
        return;
      }
      const versions = await prisma.player.findMany({
        where: { canonicalKey: player.canonicalKey },
        orderBy: [{ ovr: 'desc' }],
      });
      res.json({
        canonicalKey: player.canonicalKey,
        versions: versions.map(toPlayerDTO),
      });
    } catch (err) {
      next(err);
    }
  });

  // Public rooms & auction history
  app.get('/api/rooms', async (_req, res, next) => {
    try {
      const rooms = await prisma.auctionRoom.findMany({
        where: { isPublic: true },
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: {
          participants: { where: { isRemoved: false } },
          acquisitions: true,
        },
      });
      res.json({
        rooms: rooms.map((r) => {
          const cfg = JSON.parse(r.configJson);
          return {
            id: r.id,
            code: r.code,
            roomName: r.roomName,
            mode: r.mode,
            state: r.state,
            hasPassword: Boolean(r.passwordHash),
            participantCount: r.participants.length,
            maxParticipants: cfg.maxParticipants,
            soldCount: r.acquisitions.length,
            startingBudgetCents: cfg.startingBudgetCents,
            createdAt: r.createdAt.toISOString(),
          };
        }),
      });
    } catch (err) {
      next(err);
    }
  });

  // Validate Step 4 pool & budget feasibility
  app.post('/api/rooms/validate-pool', async (req, res, next) => {
    try {
      const defaults = getDefaultRoomConfig(req.body?.mode ?? 'ALL_TIME_MEGA');
      const config = { ...defaults, ...(req.body || {}) };
      const check = await buildEligiblePoolAndQueue(prisma, config, 'preview-seed');
      const minBudgetNeeded = config.minSquadSize * config.minAcquisitionPriceCents;
      const budgetValid = config.startingBudgetCents >= minBudgetNeeded;
      res.json({
        eligibleCount: check.eligibleCount,
        selectedCount: check.selectedQueueIds.length,
        positionCounts: check.positionCounts,
        validationError:
          check.validationError ||
          (!budgetValid ? 'Starting budget is below minimum required squad completion cost.' : null),
        budgetValid,
      });
    } catch (err) {
      next(err);
    }
  });

  // Create room
  app.post('/api/rooms', async (req, res, next) => {
    try {
      const schema = z.object({
        hostName: z.string().min(1).max(40),
        hostClub: clubSchema,
        config: z.record(z.any()).optional(),
        password: z.string().max(64).optional(),
        hostSelectedPlayerIds: z.array(z.string()).optional(),
      });
      const parsed = schema.parse(req.body);
      const created = await engine.createRoom({
        hostName: parsed.hostName,
        hostClub: parsed.hostClub,
        config: parsed.config ?? {},
        password: parsed.password,
        hostSelectedPlayerIds: parsed.hostSelectedPlayerIds,
      });
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  // Quick Auction (instant room with AI opponents)
  app.post('/api/rooms/quick', async (req, res, next) => {
    try {
      const hostName = String(req.body?.hostName || 'Manager').slice(0, 40);
      const hostClub = req.body?.hostClub ? clubSchema.parse(req.body.hostClub) : CLUB_PRESETS[0];
      const difficulty = req.body?.aiDifficulty || 'MEDIUM';
      const botCount = Math.min(7, Math.max(1, Number(req.body?.aiBotCount ?? 3)));
      const created = await engine.createRoom({
        hostName,
        hostClub,
        config: {
          roomName: `${hostClub.shortCode} Quick Auction`,
          mode: 'ALL_TIME_MEGA',
          maxParticipants: botCount + 1,
          enableAIBots: true,
          aiBotCount: botCount,
          aiDifficulty: difficulty,
          timerSeconds: 12,
          minSquadSize: 11,
          maxSquadSize: 18,
          playerPoolSize: 120,
          isPublic: false,
        },
      });
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/rooms/:code', async (req, res, next) => {
    try {
      const room = await engine.getRoomStateByCode(req.params.code);
      res.json({ room });
    } catch {
      res.status(404).json({ error: 'Room not found.' });
    }
  });

  app.get('/api/rooms/:code/unsold', async (req, res, next) => {
    try {
      const room = await prisma.auctionRoom.findUnique({
        where: { code: req.params.code.trim().toUpperCase() },
      });
      if (!room) {
        res.status(404).json({ error: 'Room not found.' });
        return;
      }
      const unsoldIds: string[] = JSON.parse(room.unsoldPoolJson);
      const players =
        unsoldIds.length > 0
          ? await prisma.player.findMany({ where: { id: { in: unsoldIds } }, orderBy: { ovr: 'desc' } })
          : [];
      res.json({ players: players.map(toPlayerDTO) });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/rooms/:code/join', async (req, res, next) => {
    try {
      const schema = z.object({
        displayName: z.string().min(1).max(40).default('Manager'),
        club: clubSchema.default(CLUB_PRESETS[1]),
        password: z.string().optional(),
        sessionToken: z.string().optional(),
      });
      const parsed = schema.parse(req.body);
      const joined = await engine.joinRoom({
        code: req.params.code,
        displayName: parsed.displayName,
        club: parsed.club,
        password: parsed.password,
        sessionToken: parsed.sessionToken,
      });
      res.json(joined);
    } catch (err) {
      next(err);
    }
  });

  // Shortlist endpoints
  app.get('/api/rooms/:code/shortlist', async (req, res, next) => {
    try {
      const token = String(req.headers['x-session-token'] || req.query.sessionToken || '');
      const p = await engine.authenticateParticipant(req.params.code, token);
      if (!p) {
        res.status(401).json({ error: 'Unauthorized session.' });
        return;
      }
      const ids: string[] = JSON.parse(p.shortlistJson || '[]');
      const players = ids.length
        ? await prisma.player.findMany({ where: { id: { in: ids } } })
        : [];
      res.json({ shortlistIds: ids, players: players.map(toPlayerDTO) });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/rooms/:code/shortlist', async (req, res, next) => {
    try {
      const token = String(req.headers['x-session-token'] || req.body?.sessionToken || '');
      const p = await engine.authenticateParticipant(req.params.code, token);
      if (!p) {
        res.status(401).json({ error: 'Unauthorized session.' });
        return;
      }
      const playerId = String(req.body?.playerId || '');
      const ids = new Set<string>(JSON.parse(p.shortlistJson || '[]'));
      if (ids.has(playerId)) ids.delete(playerId);
      else if (playerId) ids.add(playerId);
      const updated = Array.from(ids);
      await prisma.roomParticipant.update({
        where: { id: p.id },
        data: { shortlistJson: JSON.stringify(updated) },
      });
      res.json({ shortlistIds: updated });
    } catch (err) {
      next(err);
    }
  });

  // Squad formation optimization & save
  app.post('/api/rooms/:code/best-xi', async (req, res, next) => {
    try {
      const participantId = String(req.body?.participantId || '');
      const formation = req.body?.formation as FormationName | undefined;
      const roomState = await engine.getRoomStateByCode(req.params.code);
      const participant = roomState.participants.find((p) => p.id === participantId);
      if (!participant) {
        res.status(404).json({ error: 'Participant not found.' });
        return;
      }
      if (formation) {
        const result = scoreSquadForFormation(
          participant.squad,
          formation,
          roomState.config.minSquadSize
        );
        res.json({ formation, ...result });
        return;
      }
      const evaluated = evaluateParticipantTeam({
        participantId: participant.id,
        managerName: participant.displayName,
        club: participant.club,
        squad: participant.squad,
        remainingBudgetCents: participant.remainingBudgetCents,
        totalSpentCents: participant.totalSpentCents,
        minSquadSize: roomState.config.minSquadSize,
      });
      res.json({ evaluation: evaluated });
    } catch (err) {
      next(err);
    }
  });

  // Socket.IO Real-Time Multiplayer Gateway
  io.on('connection', (socket) => {
    let boundRoomId: string | null = null;
    let boundParticipantId: string | null = null;

    socket.on('time:sync', (_payload, ack) => {
      if (typeof ack === 'function') {
        ack({ serverTimeEpochMs: Date.now() });
      }
    });

    socket.on('room:auth', async (payload: { roomCode: string; sessionToken?: string }, ack) => {
      try {
        const authRes = await engine.authenticateAndJoinSocket(
          payload.roomCode,
          payload.sessionToken
        );
        boundRoomId = authRes.room.id;
        boundParticipantId = authRes.participantId;
        socket.join(authRes.room.id);

        if (typeof ack === 'function') {
          ack({ ok: true, room: authRes.room, participantId: boundParticipantId });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: (err as Error).message });
        }
      }
    });

    socket.on('room:sync', async (_payload, ack) => {
      try {
        if (!boundRoomId) throw new Error('Socket session is not bound to a room.');
        const fresh = await engine.getRoomStateById(boundRoomId);
        ack?.({ ok: true, room: fresh });
      } catch (err) {
        ack?.({ ok: false, error: (err as Error).message });
      }
    });

    const requireAuth = () => {
      if (!boundRoomId || !boundParticipantId) {
        throw new Error('Socket session is not authenticated for this room.');
      }
      return { roomId: boundRoomId, participantId: boundParticipantId };
    };

    socket.on('room:lobby_update', async (payload: { isReady?: boolean; club?: any }, ack) => {
      try {
        const { roomId, participantId } = requireAuth();
        const room = await engine.updateLobbyChoice(roomId, participantId, payload);
        ack?.({ ok: true, room });
      } catch (err) {
        ack?.({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('auction:start', async (_payload, ack) => {
      try {
        const { roomId, participantId } = requireAuth();
        const room = await engine.startAuction(roomId, participantId);
        ack?.({ ok: true, room });
      } catch (err) {
        ack?.({ ok: false, error: (err as Error).message });
      }
    });

    socket.on(
      'auction:bid',
      async (
        payload: {
          playerId: string;
          amountCents: number;
          idempotencyKey: string;
          expectedVersion?: number;
        },
        ack
      ) => {
        try {
          const { roomId, participantId } = requireAuth();
          const res = await engine.placeBid({
            roomId,
            participantId,
            playerId: payload.playerId,
            amountCents: Math.round(Number(payload.amountCents)),
            idempotencyKey: payload.idempotencyKey,
            expectedVersion:
              typeof payload.expectedVersion === 'number' ? payload.expectedVersion : undefined,
          });
          ack?.({
            ok: true,
            bid: res.bid,
            delta: res.delta,
            stateVersion: res.stateVersion,
            timing: res.timing,
          });
        } catch (err: any) {
          ack?.({
            ok: false,
            code: err?.code || 'BID_REJECTED',
            error: err?.message || 'Bid rejected.',
            stateVersion: err?.stateVersion,
            delta: err?.latestDelta,
          });
        }
      }
    );

    socket.on(
      'auction:pass',
      async (payload: { playerId: string; mode?: 'TEMPORARY' | 'PERMANENT' }, ack) => {
        try {
          const { roomId, participantId } = requireAuth();
          const room = await engine.passOnLot({
            roomId,
            participantId,
            playerId: payload.playerId,
            mode: payload.mode,
          });
          ack?.({ ok: true, room });
        } catch (err) {
          ack?.({ ok: false, error: (err as Error).message });
        }
      }
    );

    socket.on('auction:pause', async (_payload, ack) => {
      try {
        const { roomId, participantId } = requireAuth();
        const room = await engine.pauseAuction(roomId, participantId);
        ack?.({ ok: true, room });
      } catch (err) {
        ack?.({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('auction:resume', async (_payload, ack) => {
      try {
        const { roomId, participantId } = requireAuth();
        const room = await engine.resumeAuction(roomId, participantId);
        ack?.({ ok: true, room });
      } catch (err) {
        ack?.({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('auction:skip', async (_payload, ack) => {
      try {
        const { roomId, participantId } = requireAuth();
        const room = await engine.skipPlayerBeforeBidding(roomId, participantId);
        ack?.({ ok: true, room });
      } catch (err) {
        ack?.({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('auction:adjust_timer', async (payload: { timerSeconds: number }, ack) => {
      try {
        const { roomId, participantId } = requireAuth();
        const room = await engine.adjustTimerBetweenPlayers(
          roomId,
          participantId,
          Number(payload.timerSeconds)
        );
        ack?.({ ok: true, room });
      } catch (err) {
        ack?.({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('auction:start_accelerated', async (_payload, ack) => {
      try {
        const { roomId, participantId } = requireAuth();
        const room = await engine.startAcceleratedRound(roomId, participantId);
        ack?.({ ok: true, room });
      } catch (err) {
        ack?.({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('auction:nominate', async (payload: { playerId: string }, ack) => {
      try {
        const { roomId, participantId } = requireAuth();
        const room = await engine.nominateAcceleratedPlayer(roomId, participantId, payload.playerId);
        ack?.({ ok: true, room });
      } catch (err) {
        ack?.({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('auction:remove_participant', async (payload: { targetParticipantId: string }, ack) => {
      try {
        const { roomId, participantId } = requireAuth();
        const room = await engine.removeParticipant(
          roomId,
          participantId,
          payload.targetParticipantId
        );
        ack?.({ ok: true, room });
      } catch (err) {
        ack?.({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('auction:transfer_host', async (payload: { newHostParticipantId: string }, ack) => {
      try {
        const { roomId, participantId } = requireAuth();
        const room = await engine.transferHost(roomId, participantId, payload.newHostParticipantId);
        ack?.({ ok: true, room });
      } catch (err) {
        ack?.({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('auction:end', async (_payload, ack) => {
      try {
        const { roomId, participantId } = requireAuth();
        const room = await engine.endAuction(roomId, participantId);
        ack?.({ ok: true, room });
      } catch (err) {
        ack?.({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('room:chat', async (payload: { message: string }, ack) => {
      try {
        const { roomId, participantId } = requireAuth();
        await engine.postChatMessage(roomId, participantId, payload.message);
        ack?.({ ok: true });
      } catch (err) {
        ack?.({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('disconnect', () => {
      if (boundRoomId && boundParticipantId) {
        void engine.setParticipantConnection(boundRoomId, boundParticipantId, false);
      }
    });
  });

  // Serve built client static assets in production if present
  const appDir = path.dirname(fileURLToPath(import.meta.url));
  const clientDist = path.resolve(appDir, '..', '..', 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        return next();
      }
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  // Global error handler
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err?.name === 'ZodError' ? 400 : 400;
    res.status(status).json({
      error: err?.message || 'Unexpected server error',
    });
  });

  return { app, httpServer, io, engine };
}
