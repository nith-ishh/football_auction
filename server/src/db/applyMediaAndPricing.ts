import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { getPlayerCategoryBasePriceCents } from '@faa/shared';
import { getPrisma, disconnectPrisma } from './prisma.js';
import { stopEmbeddedDatabase } from './pgliteServer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

type PhotoEntry = {
  photoUrl: string;
  photoSource: string;
  photoAttribution: string;
};

function loadPhotoMap(): Record<string, PhotoEntry> {
  for (const p of [
    path.join(REPO_ROOT, 'data', 'verified_player_photos.json'),
    path.join(process.cwd(), 'data', 'verified_player_photos.json'),
    path.join(process.cwd(), '..', 'data', 'verified_player_photos.json'),
  ]) {
    if (fs.existsSync(p)) {
      try {
        return JSON.parse(fs.readFileSync(p, 'utf-8'));
      } catch {
        return {};
      }
    }
  }
  return {};
}

export async function syncPlayersMediaAndPricing(prisma: PrismaClient): Promise<{
  totalChecked: number;
  updatedCount: number;
  photosMapped: number;
  iconOrStar5M: number;
  normal2M: number;
}> {
  const starMinOvr = Number(process.env.STAR_PLAYER_MIN_OVR || 84);
  const photoMap = loadPhotoMap();

  const rows = await prisma.player.findMany({
    select: {
      id: true,
      ovr: true,
      versionType: true,
      isLegend: true,
      cardTier: true,
      photoUrl: true,
      photoSource: true,
      priceCategory: true,
      basePriceCents: true,
    },
  });

  const updates: Array<{
    id: string;
    priceCategory: string;
    basePriceCents: bigint;
    photoUrl: string | null;
    photoSource: string | null;
    photoAttribution: string | null;
  }> = [];

  let iconOrStar5M = 0;
  let normal2M = 0;
  let photosMapped = 0;

  for (const r of rows) {
    const { category, basePriceCents } = getPlayerCategoryBasePriceCents(r, starMinOvr);
    if (category === 'NORMAL') normal2M++;
    else iconOrStar5M++;

    const media = photoMap[r.id];
    const targetPhoto = media?.photoUrl ?? r.photoUrl ?? null;
    const targetSrc = media?.photoSource ?? r.photoSource ?? null;
    const targetAttr = media?.photoAttribution ?? null;
    if (targetPhoto) photosMapped++;

    const needsUpdate =
      Number(r.basePriceCents) !== basePriceCents ||
      r.priceCategory !== category ||
      (targetPhoto && r.photoUrl !== targetPhoto) ||
      (targetSrc && r.photoSource !== targetSrc);

    if (needsUpdate) {
      updates.push({
        id: r.id,
        priceCategory: category,
        basePriceCents: BigInt(basePriceCents),
        photoUrl: targetPhoto,
        photoSource: targetSrc,
        photoAttribution: targetAttr,
      });
    }
  }

  // Batch update via PostgreSQL VALUES CTE (fast even across WAN!)
  const CHUNK = 150;
  for (let i = 0; i < updates.length; i += CHUNK) {
    const chunk = updates.slice(i, i + CHUNK);
    const valuesSql = chunk
      .map(
        (u) =>
          `(${sqlStr(u.id)}, ${sqlStr(u.priceCategory)}, ${u.basePriceCents.toString()}::bigint, ${u.photoUrl ? sqlStr(u.photoUrl) : 'NULL'}, ${u.photoSource ? sqlStr(u.photoSource) : 'NULL'}, ${u.photoAttribution ? sqlStr(u.photoAttribution) : 'NULL'})`
      )
      .join(',\n');

    await prisma.$executeRawUnsafe(`
      UPDATE "Player" AS p
      SET
        "priceCategory" = v.cat,
        "basePriceCents" = v.base_cents,
        "photoUrl" = COALESCE(v.photo_url, p."photoUrl"),
        "photoSource" = COALESCE(v.photo_src, p."photoSource"),
        "photoAttribution" = COALESCE(v.photo_attr, p."photoAttribution")
      FROM (VALUES
        ${valuesSql}
      ) AS v(id, cat, base_cents, photo_url, photo_src, photo_attr)
      WHERE p."id" = v.id
    `);
  }

  return {
    totalChecked: rows.length,
    updatedCount: updates.length,
    photosMapped,
    iconOrStar5M,
    normal2M,
  };
}

function sqlStr(val: string): string {
  return `'${val.replace(/'/g, "''")}'`;
}

export async function syncMediaAndPricingIfNeeded(prisma: PrismaClient): Promise<void> {
  const outdatedCount = await prisma.player.count({
    where: {
      OR: [{ photoUrl: null }, { basePriceCents: { notIn: [BigInt(200_000_000), BigInt(500_000_000)] } }],
    },
  });
  if (outdatedCount > 0) {
    console.log(`Detected ${outdatedCount} player records requiring photo/category pricing sync...`);
    const summary = await syncPlayersMediaAndPricing(prisma);
    console.log('Player media & pricing sync complete:', summary);
  }
}

// Run standalone via `npm --workspace=server run db:sync-media`
if (process.argv[1] && process.argv[1].endsWith('applyMediaAndPricing.ts')) {
  for (const envPath of [path.join(REPO_ROOT, 'server', '.env'), path.join(REPO_ROOT, '.env')]) {
    if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
  }
  const prisma = await getPrisma();
  const result = await syncPlayersMediaAndPricing(prisma);
  console.log('Synced player media & pricing:', result);
  await disconnectPrisma();
  await stopEmbeddedDatabase();
}
