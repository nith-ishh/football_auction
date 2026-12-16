import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { getPrisma, disconnectPrisma } from './prisma.js';
import { stopEmbeddedDatabase } from './pgliteServer.js';
import { importFootballDatasets } from './datasetImporter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
for (const envPath of [path.join(REPO_ROOT, 'server', '.env'), path.join(REPO_ROOT, '.env')]) {
  if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
}

async function main() {
  const prisma = await getPrisma();
  console.log('Importing open-source football datasets...');
  const report = await importFootballDatasets(prisma);
  console.log('Dataset import complete:', JSON.stringify(report, null, 2));
  await disconnectPrisma();
  await stopEmbeddedDatabase();
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
