import { getPrisma, disconnectPrisma } from './prisma.js';
import { stopEmbeddedDatabase } from './pgliteServer.js';
import { importFootballDatasets } from './datasetImporter.js';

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
