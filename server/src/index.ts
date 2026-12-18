import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { getPrisma, disconnectPrisma } from './db/prisma.js';
import { stopEmbeddedDatabase } from './db/pgliteServer.js';
import { createAppServer } from './app.js';
import { importFootballDatasets } from './db/datasetImporter.js';
import { syncMediaAndPricingIfNeeded } from './db/applyMediaAndPricing.js';
import { syncAttributesIfNeeded } from './db/applyAttributeRebalance.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
for (const envPath of [path.join(REPO_ROOT, 'server', '.env'), path.join(REPO_ROOT, '.env')]) {
  if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
}

async function bootstrap() {
  const prisma = await getPrisma();

  // Auto-seed on first startup if player table is empty (e.g. fresh deploy)
  const count = await prisma.player.count();
  if (count === 0) {
    console.log('Player table empty — running initial dataset import...');
    const report = await importFootballDatasets(prisma);
    console.log(`Imported ${report.totalImported} players.`);
  } else {
    await syncMediaAndPricingIfNeeded(prisma);
    await syncAttributesIfNeeded(prisma);
  }

  const port = Number(process.env.PORT || 4000);
  const corsOrigin = process.env.CORS_ORIGIN || process.env.FRONTEND_URL || '*';
  const { httpServer, engine } = createAppServer(prisma, corsOrigin);

  // Recover any active auctions after server restart
  if (process.env.SKIP_ROOM_RECOVERY !== 'true') {
    await engine.recoverActiveRooms();
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Football Auction Arena server listening on http://localhost:${port}`);
  });

  const shutdown = async () => {
    console.log('Shutting down Football Auction Arena server...');
    await engine.shutdown();
    httpServer.close();
    await disconnectPrisma();
    await stopEmbeddedDatabase();
    process.exit(0);
  };

  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled promise rejection (kept server alive):', reason);
  });

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
