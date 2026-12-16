import { PrismaClient } from '@prisma/client';
import { ensureDatabaseReady, EnsureDatabaseOptions } from './pgliteServer.js';

let prismaInstance: PrismaClient | null = null;

export async function getPrisma(options?: EnsureDatabaseOptions): Promise<PrismaClient> {
  const url = await ensureDatabaseReady(options);
  if (!prismaInstance) {
    prismaInstance = new PrismaClient({
      datasources: {
        db: { url },
      },
    });
    await prismaInstance.$connect();
  }
  return prismaInstance;
}

export async function disconnectPrisma(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
  }
}
