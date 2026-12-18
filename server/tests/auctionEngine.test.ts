import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as ioClient, Socket } from 'socket.io-client';
import request from 'supertest';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { PrismaClient } from '@prisma/client';
import { CLUB_PRESETS, FIXED_BID_INCREMENTS, getPositionGroup, usdMillionsToCents } from '@faa/shared';
import { createAppServer } from '../src/app.js';
import { importFootballDatasets } from '../src/db/datasetImporter.js';
import { AuctionEngine } from '../src/engine/auctionEngine.js';
import { interleaveByPosition } from '../src/services/playerService.js';

let pg: PGlite;
let pgServer: PGLiteSocketServer;
let prisma: PrismaClient;
let httpServer: any;
let engine: AuctionEngine;
let baseUrl: string;

async function seedTestPlayers(client: PrismaClient) {
  const players = [
    {
      id: 'test-messi-current',
      canonicalKey: 'lionel-messi',
      name: 'Lionel Messi',
      displayName: 'Lionel Messi',
      ovr: 88,
      primaryPosition: 'RW',
      secondaryPositions: JSON.stringify(['CAM', 'CF']),
      positionGroup: 'FWD',
      nationality: 'Argentina',
      nationalityCode: 'AR',
      league: 'MLS',
      club: 'Inter Miami',
      age: 37,
      era: '2020s Modern Era',
      decade: '2020s',
      seasonLabel: 'FC 25',
      versionType: 'CURRENT',
      isLegend: false,
      isRetired: false,
      cardTier: 'ELITE_PLAYER',
      ratingSource: 'Test',
      sourceDataset: 'Test',
      sourceLicense: 'MIT',
      basePriceCents: BigInt(usdMillionsToCents(12)),
      marketValueCents: BigInt(usdMillionsToCents(40)),
      pac: 80,
      sho: 87,
      pas: 90,
      dri: 92,
      def: 35,
      phy: 65,
      playStyles: '[]',
      careerSummary: 'Test Current Messi',
      auctionBucket: 'MARQUEE',
    },
    {
      id: 'test-messi-prime',
      canonicalKey: 'lionel-messi',
      name: 'Lionel Messi',
      displayName: 'Lionel Messi (2011/12 Prime)',
      ovr: 99,
      primaryPosition: 'CF',
      secondaryPositions: JSON.stringify(['RW', 'CAM']),
      positionGroup: 'FWD',
      nationality: 'Argentina',
      nationalityCode: 'AR',
      league: 'LaLiga',
      club: 'FC Barcelona',
      age: null,
      era: '2010s Golden Era',
      decade: '2010s',
      seasonLabel: '2011/12 Prime',
      versionType: 'PRIME',
      isLegend: false,
      isRetired: false,
      cardTier: 'ELITE_PLAYER',
      ratingSource: 'Test',
      sourceDataset: 'Test',
      sourceLicense: 'MIT',
      basePriceCents: BigInt(usdMillionsToCents(30)),
      marketValueCents: BigInt(usdMillionsToCents(120)),
      pac: 99,
      sho: 99,
      pas: 99,
      dri: 99,
      def: 50,
      phy: 70,
      playStyles: '[]',
      careerSummary: 'Test Prime Messi',
      auctionBucket: 'MARQUEE',
    },
    {
      id: 'test-pele-legend',
      canonicalKey: 'pele',
      name: 'Pelé',
      displayName: 'Pelé (Icon)',
      ovr: 98,
      primaryPosition: 'CAM',
      secondaryPositions: JSON.stringify(['ST', 'CF']),
      positionGroup: 'MID',
      nationality: 'Brazil',
      nationalityCode: 'BR',
      league: 'Icons',
      club: 'World Icons XI',
      age: null,
      era: '1960s Golden Era',
      decade: '1960s',
      seasonLabel: 'Prime Icon',
      versionType: 'LEGEND',
      isLegend: true,
      isRetired: true,
      cardTier: 'CLASSIC_ICON',
      ratingSource: 'Test',
      sourceDataset: 'Test',
      sourceLicense: 'MIT',
      basePriceCents: BigInt(usdMillionsToCents(30)),
      marketValueCents: BigInt(usdMillionsToCents(120)),
      pac: 95,
      sho: 96,
      pas: 93,
      dri: 96,
      def: 60,
      phy: 76,
      playStyles: '[]',
      careerSummary: 'Test Pele',
      auctionBucket: 'LEGEND',
    },
    {
      id: 'test-yashin-gk',
      canonicalKey: 'lev-yashin',
      name: 'Lev Yashin',
      displayName: 'Lev Yashin (Icon)',
      ovr: 94,
      primaryPosition: 'GK',
      secondaryPositions: '[]',
      positionGroup: 'GK',
      nationality: 'Russia',
      nationalityCode: 'RU',
      league: 'Icons',
      club: 'World Icons XI',
      age: null,
      era: '1960s Golden Era',
      decade: '1960s',
      seasonLabel: 'Prime Icon',
      versionType: 'LEGEND',
      isLegend: true,
      isRetired: true,
      cardTier: 'CLASSIC_ICON',
      ratingSource: 'Test',
      sourceDataset: 'Test',
      sourceLicense: 'MIT',
      basePriceCents: BigInt(usdMillionsToCents(22)),
      marketValueCents: BigInt(usdMillionsToCents(75)),
      pac: 92,
      sho: 89,
      pas: 75,
      dri: 95,
      def: 60,
      phy: 94,
      gkDiving: 92,
      gkHandling: 89,
      gkKicking: 75,
      gkPositioning: 94,
      gkReflexes: 95,
      playStyles: '[]',
      careerSummary: 'Test Yashin',
      auctionBucket: 'LEGEND',
    },
    {
      id: 'test-maldini-cb',
      canonicalKey: 'paolo-maldini',
      name: 'Paolo Maldini',
      displayName: 'Paolo Maldini (Icon)',
      ovr: 94,
      primaryPosition: 'CB',
      secondaryPositions: JSON.stringify(['LB']),
      positionGroup: 'DEF',
      nationality: 'Italy',
      nationalityCode: 'IT',
      league: 'Icons',
      club: 'World Icons XI',
      age: null,
      era: '1990s Icon Era',
      decade: '1990s',
      seasonLabel: 'Prime Icon',
      versionType: 'LEGEND',
      isLegend: true,
      isRetired: true,
      cardTier: 'CLASSIC_ICON',
      ratingSource: 'Test',
      sourceDataset: 'Test',
      sourceLicense: 'MIT',
      basePriceCents: BigInt(usdMillionsToCents(22)),
      marketValueCents: BigInt(usdMillionsToCents(75)),
      pac: 86,
      sho: 56,
      pas: 75,
      dri: 69,
      def: 96,
      phy: 83,
      playStyles: '[]',
      careerSummary: 'Test Maldini',
      auctionBucket: 'LEGEND',
    },
    {
      id: 'test-rodri-dm',
      canonicalKey: 'rodri',
      name: 'Rodri',
      displayName: 'Rodri',
      ovr: 91,
      primaryPosition: 'CDM',
      secondaryPositions: JSON.stringify(['CM']),
      positionGroup: 'MID',
      nationality: 'Spain',
      nationalityCode: 'ES',
      league: 'Premier League',
      club: 'Manchester City',
      age: 28,
      era: '2020s Modern Era',
      decade: '2020s',
      seasonLabel: 'FC 25',
      versionType: 'CURRENT',
      isLegend: false,
      isRetired: false,
      cardTier: 'ELITE_PLAYER',
      ratingSource: 'Test',
      sourceDataset: 'Test',
      sourceLicense: 'MIT',
      basePriceCents: BigInt(usdMillionsToCents(16)),
      marketValueCents: BigInt(usdMillionsToCents(60)),
      pac: 66,
      sho: 80,
      pas: 86,
      dri: 84,
      def: 87,
      phy: 85,
      playStyles: '[]',
      careerSummary: 'Test Rodri',
      auctionBucket: 'DM',
    },
  ];

  await client.player.createMany({ data: players });
}

beforeAll(async () => {
  pg = new PGlite();
  await pg.waitReady;
  const port = 54339;
  pgServer = new PGLiteSocketServer({ db: pg, host: '127.0.0.1', port, maxConnections: 10 });
  await pgServer.start();
  const dbUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?connection_limit=1&sslmode=disable`;

  // Push schema asynchronously using child process
  const { spawn } = await import('node:child_process');
  await new Promise<void>((resolve, reject) => {
    const child = spawn('npx', ['prisma', 'db', 'push', '--skip-generate'], {
      cwd: path.resolve(process.cwd()),
      shell: true,
      env: { ...process.env, DATABASE_URL: dbUrl },
      stdio: 'pipe',
    });
    child.on('exit', (c) => (c === 0 ? resolve() : reject(new Error(`db push failed: ${c}`))));
  });

  prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  await prisma.$connect();
  await seedTestPlayers(prisma);

  const ctx = createAppServer(prisma);
  httpServer = ctx.httpServer;
  engine = ctx.engine;

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => {
      const addr = httpServer.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
}, 30000);

afterAll(async () => {
  if (engine) await engine.shutdown();
  if (httpServer) httpServer.close();
  if (prisma) await prisma.$disconnect();
  if (pgServer) await pgServer.stop();
  if (pg) await pg.close();
});

function connectSocket(roomCode: string, sessionToken: string): Promise<{ socket: Socket; room: any }> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(baseUrl, { transports: ['websocket'] });
    socket.on('connect', () => {
      socket.emit('room:auth', { roomCode, sessionToken }, (res: any) => {
        if (res?.ok) resolve({ socket, room: res.room });
        else reject(new Error(res?.error || 'Auth failed'));
      });
    });
    socket.on('connect_error', reject);
  });
}

describe('Server-Authoritative Multiplayer Auction Engine', () => {
  it('handles multiplayer join, simultaneous bids, canonical duplicate prevention, host permissions, and restart recovery', async () => {
    // 0. Undersized pool validation rejects impossible config
    const badPoolRes = await request(baseUrl).post('/api/rooms').send({
      hostName: 'HostAlice',
      hostClub: CLUB_PRESETS[0],
      config: { maxParticipants: 8, minSquadSize: 15 },
    });
    expect(badPoolRes.status).toBe(400);
    expect(badPoolRes.body.error).toContain('unique players');

    // 1. Create room (allowDuplicatePlayers: false)
    const createRes = await request(baseUrl).post('/api/rooms').send({
      hostName: 'HostAlice',
      hostClub: CLUB_PRESETS[0],
      config: {
        roomName: 'Integration Test Room',
        maxParticipants: 2,
        minSquadSize: 2,
        maxSquadSize: 5,
        playerPoolSize: 6,
        startingBudgetCents: usdMillionsToCents(100),
        minAcquisitionPriceCents: usdMillionsToCents(5),
        timerSeconds: 5,
        antiSnipingSeconds: 2,
        allowDuplicatePlayers: false,
        versionFilter: 'ALL',
        minRating: 70,
        maxRating: 99,
        queueOrder: 'RATING_DESC',
        intermissionSeconds: 1,
      },
    });
    expect(createRes.status).toBe(201);
    const code = createRes.body.room.code;
    const hostToken = createRes.body.sessionToken;

    // 2. Second participant joins
    const joinRes = await request(baseUrl).post(`/api/rooms/${code}/join`).send({
      displayName: 'BobManager',
      club: CLUB_PRESETS[1],
    });
    expect(joinRes.status).toBe(200);
    const bobToken = joinRes.body.sessionToken;

    // Duplicate club rejected
    const dupClubRes = await request(baseUrl).post(`/api/rooms/${code}/join`).send({
      displayName: 'Charlie',
      club: CLUB_PRESETS[1],
    });
    expect(dupClubRes.status).toBe(400);

    // 3. Connect both sockets
    const c1 = await connectSocket(code, hostToken);
    const c2 = await connectSocket(code, bobToken);

    try {
      // Non-host cannot start auction
      const nonHostStart: any = await new Promise((r) => c2.socket.emit('auction:start', {}, r));
      expect(nonHostStart.ok).toBe(false);

      // Host starts auction
      const hostStart: any = await new Promise((r) => c1.socket.emit('auction:start', {}, r));
      expect(hostStart.ok).toBe(true);

      // Wait until BIDDING_OPEN (reveal is 1.8s)
      await new Promise<void>((resolve) => {
        const check = (st: any) => {
          if (st?.state === 'BIDDING_OPEN') {
            c1.socket.off('room:state', check);
            resolve();
          }
        };
        c1.socket.on('room:state', check);
      });

      const currentRoomRes = await request(baseUrl).get(`/api/rooms/${code}`);
      const activeLot = currentRoomRes.body.room.activeLot;
      expect(activeLot.player.canonicalKey).toBe('lionel-messi'); // 99 OVR Prime Messi first in RATING_DESC

      // 4. Simultaneous bids for the exact same opening price!
      const bidAmount = activeLot.nextMinimumBidCents;
      const [res1, res2] = await Promise.all([
        new Promise<any>((r) =>
          c1.socket.emit(
            'auction:bid',
            { playerId: activeLot.player.id, amountCents: bidAmount, idempotencyKey: 'sim-1' },
            r
          )
        ),
        new Promise<any>((r) =>
          c2.socket.emit(
            'auction:bid',
            { playerId: activeLot.player.id, amountCents: bidAmount, idempotencyKey: 'sim-2' },
            r
          )
        ),
      ]);

      // Exactly ONE must succeed and ONE must be rejected!
      const successes = [res1, res2].filter((r) => r.ok);
      const failures = [res1, res2].filter((r) => !r.ok);
      expect(successes).toHaveLength(1);
      expect(failures).toHaveLength(1);

      // 4b. Stale expectedVersion bid must be rejected rather than silently auto-increasing
      const staleVersionRes: any = await new Promise((r) =>
        (res1.ok ? c2.socket : c1.socket).emit(
          'auction:bid',
          {
            playerId: activeLot.player.id,
            amountCents: bidAmount + FIXED_BID_INCREMENTS[0].amountCents,
            idempotencyKey: 'stale-ver-check',
            expectedVersion: 0,
          },
          r
        )
      );
      expect(staleVersionRes.ok).toBe(false);
      expect(staleVersionRes.code).toBe('STALE_BID');

      // 5. Idempotency key prevents duplicate charge
      const winningClient = res1.ok ? c1.socket : c2.socket;
      const dupBid: any = await new Promise((r) =>
        winningClient.emit(
          'auction:bid',
          { playerId: activeLot.player.id, amountCents: bidAmount + usdMillionsToCents(2), idempotencyKey: res1.ok ? 'sim-1' : 'sim-2' },
          r
        )
      );
      expect(dupBid.ok).toBe(false);

      // 6. Smart budget protection rejects over-budget bid (budget=100M, minSquad=2, minPrice=5M => max allowed = 95M)
      const losingClient = res1.ok ? c2.socket : c1.socket;
      const overMaxBid: any = await new Promise((r) =>
        losingClient.emit(
          'auction:bid',
          { playerId: activeLot.player.id, amountCents: usdMillionsToCents(96), idempotencyKey: 'over-max' },
          r
        )
      );
      expect(overMaxBid.ok).toBe(false);

      // 6b. Server rejects arbitrary custom increment (+$1.5M is not in the 5 allowed increments)
      const curBeforeCustom = await request(baseUrl).get(`/api/rooms/${code}`);
      const badCustomRes: any = await new Promise((r) =>
        losingClient.emit(
          'auction:bid',
          {
            playerId: activeLot.player.id,
            amountCents: curBeforeCustom.body.room.activeLot.currentBidCents + usdMillionsToCents(1.5),
            idempotencyKey: 'bad-custom-15',
          },
          r
        )
      );
      expect(badCustomRes.ok).toBe(false);

      // 6c. Every valid fixed increment bid refreshes the countdown timer back to full duration
      const beforeWait = await request(baseUrl).get(`/api/rooms/${code}`);
      const prevDeadline = beforeWait.body.room.activeLot.deadlineEpochMs;
      const curBid = beforeWait.body.room.activeLot.currentBidCents;
      await new Promise((r) => setTimeout(r, 2100));
      const refreshedRes: any = await new Promise((r) =>
        losingClient.emit(
          'auction:bid',
          { playerId: activeLot.player.id, amountCents: curBid + FIXED_BID_INCREMENTS[2].amountCents, idempotencyKey: 'refresh-check' },
          r
        )
      );
      expect(refreshedRes.ok).toBe(true);
      const afterRefresh = await request(baseUrl).get(`/api/rooms/${code}`);
      expect(afterRefresh.body.room.activeLot.deadlineEpochMs).toBeGreaterThanOrEqual(prevDeadline + 1500);

      // 7. Wait for lot finalization (SOLD) & verify duplicate prevention
      const soldEvent: any = await new Promise((resolve) => {
        c1.socket.once('auction:sold', resolve);
      });
      expect(soldEvent.outcome.status).toBe('SOLD');
      expect(soldEvent.outcome.player.canonicalKey).toBe('lionel-messi');

      // Calling finalizeActiveLot again after restart recovery must not create a duplicate sale!
      await engine.finalizeActiveLot(createRes.body.room.id);
      const acquisitions = await prisma.roomAcquisition.findMany({
        where: { roomId: createRes.body.room.id },
      });
      expect(acquisitions).toHaveLength(1);
    } finally {
      c1.socket.disconnect();
      c2.socket.disconnect();
    }
  }, 20000);

  it('reports dataset import failures accurately when directory or files are missing or malformed', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'faa-bad-csv-'));
    // Missing directory test
    const missingReport = await importFootballDatasets(prisma, path.join(tmpDir, 'nonexistent'));
    expect(missingReport.errors.length).toBeGreaterThan(0);

    // Malformed CSV rows test
    fs.writeFileSync(
      path.join(tmpDir, 'male_players.csv'),
      'Name,OVR,Position,Nation,League,Team,Age,PAC,SHO,PAS,DRI,DEF,PHY\n' +
        'Valid Player,85,ST,Spain,LaLiga,Real Madrid,24,85,85,80,84,40,75\n' +
        ',99,ST,Spain,LaLiga,Real Madrid,24,85,85,80,84,40,75\n' +
        'Bad OVR,notanumber,CM,Spain,LaLiga,Real Madrid,24,85,85,80,84,40,75\n'
    );
    const badReport = await importFootballDatasets(prisma, tmpDir);
    expect(badReport.skippedMalformed).toBe(2);
    expect(badReport.errors.some((e) => e.includes('Missing FUT 19'))).toBe(true);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('interleaves players by position (GK/DEF/MID/FWD), avoids consecutive same positions, and skips empty groups', () => {
    const sample = [
      ...Array.from({ length: 4 }, (_, i) => ({ id: `gk-${i}`, primaryPosition: 'GK' })),
      ...Array.from({ length: 12 }, (_, i) => ({ id: `def-${i}`, primaryPosition: ['CB', 'LB', 'RB'][i % 3] })),
      ...Array.from({ length: 12 }, (_, i) => ({ id: `mid-${i}`, primaryPosition: ['CDM', 'CM', 'CAM'][i % 3] })),
      ...Array.from({ length: 10 }, (_, i) => ({ id: `fwd-${i}`, primaryPosition: ['LW', 'RW', 'ST'][i % 3] })),
    ];

    const shuffled = interleaveByPosition(sample);
    expect(shuffled).toHaveLength(sample.length);

    // Zero consecutive players from the same main position group
    for (let i = 1; i < shuffled.length; i++) {
      const prevGrp = getPositionGroup(shuffled[i - 1].primaryPosition!);
      const curGrp = getPositionGroup(shuffled[i].primaryPosition!);
      expect(curGrp).not.toBe(prevGrp);
    }

    // Skip empty categories cleanly (only DEF + FWD)
    const twoGroups = sample.filter((p) => p.primaryPosition === 'CB' || p.primaryPosition === 'ST');
    const interleavedTwo = interleaveByPosition(twoGroups);
    expect(interleavedTwo).toHaveLength(twoGroups.length);
  });
});
