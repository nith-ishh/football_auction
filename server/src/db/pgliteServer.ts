import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

let socketServer: PGLiteSocketServer | null = null;
let pgliteInstance: PGlite | null = null;
let resolvedDatabaseUrl: string | null = null;

export interface EnsureDatabaseOptions {
  dataDir?: string;
  port?: number;
  inMemory?: boolean;
}

/**
 * Ensures process.env.DATABASE_URL points to a live PostgreSQL wire-protocol endpoint.
 * If DATABASE_URL is already provided (e.g., Neon, Supabase, Render Postgres), uses it directly.
 * Otherwise starts an embedded PGlite + PGLiteSocketServer so Prisma runs real PostgreSQL locally.
 */
export async function ensureDatabaseReady(options: EnsureDatabaseOptions = {}): Promise<string> {
  if (resolvedDatabaseUrl) {
    return resolvedDatabaseUrl;
  }

  const existingUrl = process.env.DATABASE_URL?.trim();
  if (
    process.env.FORCE_PGLITE !== 'true' &&
    existingUrl &&
    (existingUrl.startsWith('postgres://') || existingUrl.startsWith('postgresql://')) &&
    !existingUrl.includes('pglite-pending')
  ) {
    resolvedDatabaseUrl = existingUrl;
    return resolvedDatabaseUrl;
  }

  const port = options.port ?? Number(process.env.PGLITE_PORT ?? 54329);
  if (options.inMemory) {
    pgliteInstance = new PGlite();
    await pgliteInstance.waitReady;
  } else {
    const dir =
      options.dataDir ??
      (process.env.PGLITE_DATA_DIR
        ? path.resolve(REPO_ROOT, process.env.PGLITE_DATA_DIR)
        : path.join(REPO_ROOT, 'server', 'data', 'pgdata'));
    fs.mkdirSync(dir, { recursive: true });
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        pgliteInstance = new PGlite(dir);
        await pgliteInstance.waitReady;
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        pgliteInstance = null;
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    }
    if (lastErr || !pgliteInstance) {
      throw lastErr instanceof Error ? lastErr : new Error('PGlite failed to initialize');
    }
  }

  socketServer = new PGLiteSocketServer({
    db: pgliteInstance,
    host: '127.0.0.1',
    port,
    maxConnections: 10,
  });

  await socketServer.start();
  resolvedDatabaseUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?connection_limit=1&sslmode=disable`;
  process.env.DATABASE_URL = resolvedDatabaseUrl;
  return resolvedDatabaseUrl;
}

export async function stopEmbeddedDatabase(): Promise<void> {
  if (socketServer) {
    await socketServer.stop();
    socketServer = null;
  }
  if (pgliteInstance) {
    await pgliteInstance.close();
    pgliteInstance = null;
  }
  resolvedDatabaseUrl = null;
}
