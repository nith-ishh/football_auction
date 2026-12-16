import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { ensureDatabaseReady, stopEmbeddedDatabase } from './pgliteServer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
for (const envPath of [path.join(REPO_ROOT, 'server', '.env'), path.join(REPO_ROOT, '.env')]) {
  if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
}
const SCHEMA_PATH = path.resolve(__dirname, '..', '..', 'prisma', 'schema.prisma');

function runAsync(cmd: string, args: string[], env: NodeJS.ProcessEnv): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: 'inherit',
      shell: true,
      env,
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Command ${cmd} ${args.join(' ')} exited with code ${code}`));
    });
    child.on('error', reject);
  });
}

async function main() {
  const url = await ensureDatabaseReady();
  console.log('Database connection target configured (credentials masked).');
  try {
    await runAsync('npx', ['prisma', 'db', 'push', `--schema="${SCHEMA_PATH}"`, '--skip-generate'], {
      ...process.env,
      DATABASE_URL: url,
    });
  } finally {
    await stopEmbeddedDatabase();
  }
}

main().catch((err) => {
  console.error('db:push failed:', err);
  process.exit(1);
});
