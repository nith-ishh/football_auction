import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { getPrisma, disconnectPrisma } from './prisma.js';
import { stopEmbeddedDatabase } from './pgliteServer.js';
import { DOCUMENTED_EXCEPTIONS, rebalancePlayerDatabase, RebalancePlayerInput } from './playerRebalancer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

function sqlStr(val: string): string {
  return `'${val.replace(/'/g, "''")}'`;
}

export interface RebalanceReport {
  totalAudited: number;
  correctedCount: number;
  verifiedCount: number;
  estimatedCount: number;
  nationsFixed: number;
  duplicatesBroken: number;
  updatedRows: number;
  anomaliesAfter: {
    fwdHighDef: number;
    cbHighSho: number;
    gkBadOutfield: number;
    outOfRange: number;
    duplicateSignatures: number;
    missingNation: number;
  };
  sampleComparison: Array<{
    id: string;
    name: string;
    versionType: string;
    pos: string;
    before: string;
    after: string;
    status: string;
    methodology: string;
  }>;
}

const SAMPLE_PLAYER_IDS = [
  // Current forwards, wingers, mids, defs, GKs
  'fc25-158023', // Lionel Messi (or by name)
  'fc25-20801',  // Cristiano Ronaldo
  'fc25-231747', // Kylian Mbappe
  'fc25-239085', // Erling Haaland
  'fc25-192985', // Kevin De Bruyne
  'fc25-177003', // Luka Modric
  'fc25-231866', // Rodri
  'fc25-215914', // N'Golo Kante
  'fc25-203376', // Virgil van Dijk
  'fc25-155862', // Sergio Ramos
  'fc25-231281', // Trent Alexander-Arnold
  'fc25-167495', // Manuel Neuer
  // Legends
  'icon-pele',
  'icon-diego-maradona',
  'icon-zinedine-zidane',
  'icon-ronaldo',
  'icon-johan-cruyff',
  'icon-paolo-maldini',
  'icon-roberto-carlos',
  'icon-cafu',
  'icon-lothar-matthaus',
  'icon-claude-makelele',
  'icon-lev-yashin',
  'icon-franco-baresi',
  // Primes (including repaired FIFA 12-20 rows)
  'prime-carlos-tevez',
  'prime-samuel-eto-o',
  'prime-didier-drogba',
  'prime-giorgio-chiellini',
  'prime-john-terry',
  'prime-gianluca-zambrotta',
  'prime-andrea-pirlo',
  'prime-gianluigi-buffon',
  'prime-karim-benzema',
  'prime-neymar',
];

export async function runPlayerAttributeRebalance(
  prisma: PrismaClient,
  options: { dryRun?: boolean; backupDir?: string } = {}
): Promise<RebalanceReport> {
  const rows = await prisma.player.findMany({
    orderBy: [{ ovr: 'desc' }, { id: 'asc' }],
    select: {
      id: true,
      canonicalKey: true,
      name: true,
      displayName: true,
      ovr: true,
      primaryPosition: true,
      secondaryPositions: true,
      positionGroup: true,
      nationality: true,
      nationalityCode: true,
      league: true,
      club: true,
      era: true,
      decade: true,
      seasonLabel: true,
      versionType: true,
      isLegend: true,
      cardTier: true,
      ratingSource: true,
      pac: true,
      sho: true,
      pas: true,
      dri: true,
      def: true,
      phy: true,
      gkDiving: true,
      gkHandling: true,
      gkKicking: true,
      gkPositioning: true,
      gkReflexes: true,
      gkSpeed: true,
      photoUrl: true,
      priceCategory: true,
      basePriceCents: true,
      subAttributesJson: true,
      attributeStatus: true,
      attributeMethodology: true,
    },
  });

  if (!options.dryRun) {
    const backupDir = options.backupDir ?? path.join(REPO_ROOT, 'data', 'backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const backupPayload = JSON.stringify(
      rows.map((r) => ({
        ...r,
        basePriceCents: r.basePriceCents.toString(),
      })),
      null,
      2
    );
    const stableBackupPath = path.join(backupDir, 'players_pre_rebalance.json');
    if (!fs.existsSync(stableBackupPath)) {
      fs.writeFileSync(stableBackupPath, backupPayload, 'utf-8');
      console.log(`Saved initial pre-rebalance backup (${rows.length} rows) to ${stableBackupPath}`);
    } else {
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const snapPath = path.join(backupDir, `players_snapshot_${ts}.json`);
      fs.writeFileSync(snapPath, backupPayload, 'utf-8');
      console.log(`Saved snapshot backup (${rows.length} rows) to ${snapPath}`);
    }
  }

  const rawDir = path.join(REPO_ROOT, 'data', 'raw');
  const inputs: RebalancePlayerInput[] = rows.map((r) => ({
    id: r.id,
    canonicalKey: r.canonicalKey,
    name: r.name,
    displayName: r.displayName,
    ovr: r.ovr,
    primaryPosition: r.primaryPosition,
    secondaryPositions: r.secondaryPositions,
    positionGroup: r.positionGroup,
    nationality: r.nationality,
    nationalityCode: r.nationalityCode,
    league: r.league,
    club: r.club,
    era: r.era,
    decade: r.decade,
    seasonLabel: r.seasonLabel,
    versionType: r.versionType,
    isLegend: r.isLegend,
    cardTier: r.cardTier,
    ratingSource: r.ratingSource,
    pac: r.pac,
    sho: r.sho,
    pas: r.pas,
    dri: r.dri,
    def: r.def,
    phy: r.phy,
    gkDiving: r.gkDiving,
    gkHandling: r.gkHandling,
    gkKicking: r.gkKicking,
    gkPositioning: r.gkPositioning,
    gkReflexes: r.gkReflexes,
    gkSpeed: r.gkSpeed,
  }));

  const { records, stats } = rebalancePlayerDatabase(inputs, rawDir);

  const rowById = new Map(rows.map((r) => [r.id, r]));
  const recById = new Map(records.map((r) => [r.id, r]));

  // Audit post-rebalance anomalies
  const sigSet = new Set<string>();
  let fwdHighDef = 0;
  let cbHighSho = 0;
  let gkBadOutfield = 0;
  let outOfRange = 0;
  let duplicateSignatures = 0;
  let missingNation = 0;

  for (const rec of records) {
    const orig = rowById.get(rec.id)!;
    const pos = orig.primaryPosition;
    const vals = [rec.ovr, rec.pac, rec.sho, rec.pas, rec.dri, rec.def, rec.phy];
    if (vals.some((v) => v < 1 || v > 99)) outOfRange++;

    if (pos === 'GK') {
      if ((rec.gkSpeed ?? 0) > 74 || (rec.gkDiving ?? 0) < 40) gkBadOutfield++;
    } else if (!DOCUMENTED_EXCEPTIONS.has(rec.id)) {
      if (['ST', 'CF', 'LW', 'RW'].includes(pos) && rec.def >= 75) fwdHighDef++;
      if (pos === 'CB' && rec.sho >= 76) cbHighSho++;
    }

    if (!rec.nationality || rec.nationality === 'International') missingNation++;
    const sig = `${pos}|${rec.ovr}|${rec.pac}|${rec.sho}|${rec.pas}|${rec.dri}|${rec.def}|${rec.phy}`;
    if (sigSet.has(sig)) duplicateSignatures++;
    sigSet.add(sig);
  }

  // Build >=30 player before/after comparison covering ST, LW/RW, CAM, CM, CDM, CB, LB/RB, GK across CURRENT, PRIME, LEGEND
  const sampleComparison: RebalanceReport['sampleComparison'] = [];
  const addedSampleIds = new Set<string>();

  const pushSample = (id: string) => {
    if (addedSampleIds.has(id)) return;
    const o = rowById.get(id);
    const n = recById.get(id);
    if (!o || !n) return;
    addedSampleIds.add(id);
    const fmt = (ovr: number, p: number, s: number, pa: number, d: number, de: number, ph: number, isGk: boolean, gks?: number | null) =>
      isGk
        ? `OVR ${ovr} | DIV ${p} HAN ${s} KIC ${pa} REF ${d} SPD ${gks ?? de} POS ${ph}`
        : `OVR ${ovr} | PAC ${p} SHO ${s} PAS ${pa} DRI ${d} DEF ${de} PHY ${ph}`;
    const isGk = o.primaryPosition === 'GK';
    sampleComparison.push({
      id: o.id,
      name: o.displayName,
      versionType: o.versionType,
      pos: o.primaryPosition,
      before: fmt(o.ovr, o.pac, o.sho, o.pas, o.dri, o.def, o.phy, isGk, o.gkSpeed),
      after: fmt(n.ovr, n.pac, n.sho, n.pas, n.dri, n.def, n.phy, isGk, n.gkSpeed),
      status: n.attributeStatus,
      methodology: n.attributeMethodology,
    });
  };

  for (const id of SAMPLE_PLAYER_IDS) pushSample(id);

  // Fill to at least 34 samples with top CURRENT / PRIME / LEGEND players by name if IDs differ
  const fallbackNames = ['Lionel Messi', 'Cristiano Ronaldo', 'Kylian Mbappé', 'Erling Haaland', 'Kevin De Bruyne', 'Luka Modrić', 'Rodri', "N'Golo Kanté", 'Virgil van Dijk', 'Trent Alexander-Arnold', 'Manuel Neuer', 'Thibaut Courtois', 'Jude Bellingham', 'Bukayo Saka', 'Vinícius Júnior'];
  for (const nm of fallbackNames) {
    const match = rows.find((r) => r.name.toLowerCase() === nm.toLowerCase() && r.versionType === 'CURRENT');
    if (match) pushSample(match.id);
  }
  for (const r of rows) {
    if (sampleComparison.length >= 36) break;
    if (r.ovr >= 88) pushSample(r.id);
  }

  let updatedRows = 0;
  if (!options.dryRun) {
    const toUpdate = records.filter((rec) => {
      const o = rowById.get(rec.id)!;
      return (
        o.canonicalKey !== rec.canonicalKey ||
        o.ovr !== rec.ovr ||
        o.pac !== rec.pac ||
        o.sho !== rec.sho ||
        o.pas !== rec.pas ||
        o.dri !== rec.dri ||
        o.def !== rec.def ||
        o.phy !== rec.phy ||
        o.gkDiving !== rec.gkDiving ||
        o.gkHandling !== rec.gkHandling ||
        o.gkKicking !== rec.gkKicking ||
        o.gkPositioning !== rec.gkPositioning ||
        o.gkReflexes !== rec.gkReflexes ||
        o.gkSpeed !== rec.gkSpeed ||
        o.nationality !== rec.nationality ||
        o.nationalityCode !== rec.nationalityCode ||
        o.seasonLabel !== rec.seasonLabel ||
        o.ratingSource !== rec.ratingSource ||
        o.cardTier !== rec.cardTier ||
        o.priceCategory !== rec.priceCategory ||
        Number(o.basePriceCents) !== rec.basePriceCents ||
        o.subAttributesJson !== rec.subAttributesJson ||
        o.attributeStatus !== rec.attributeStatus ||
        o.attributeMethodology !== rec.attributeMethodology ||
        true // always ensure careerSummary synced cleanly
      );
    });

    const CHUNK = 150;
    for (let i = 0; i < toUpdate.length; i += CHUNK) {
      const chunk = toUpdate.slice(i, i + CHUNK);
      const valuesSql = chunk
        .map(
          (u) =>
            `(${sqlStr(u.id)}, ${sqlStr(u.canonicalKey)}, ${u.ovr}::int, ${u.pac}::int, ${u.sho}::int, ${u.pas}::int, ${u.dri}::int, ${u.def}::int, ${u.phy}::int, ${u.gkDiving ?? 'NULL'}::int, ${u.gkHandling ?? 'NULL'}::int, ${u.gkKicking ?? 'NULL'}::int, ${u.gkPositioning ?? 'NULL'}::int, ${u.gkReflexes ?? 'NULL'}::int, ${u.gkSpeed ?? 'NULL'}::int, ${sqlStr(u.nationality)}, ${sqlStr(u.nationalityCode)}, ${sqlStr(u.seasonLabel)}, ${sqlStr(u.ratingSource)}, ${sqlStr(u.cardTier)}, ${sqlStr(u.priceCategory)}, ${BigInt(u.basePriceCents).toString()}::bigint, ${sqlStr(u.subAttributesJson)}, ${sqlStr(u.attributeStatus)}, ${sqlStr(u.attributeMethodology)}, ${sqlStr(u.careerSummary)})`
        )
        .join(',\n');

      await prisma.$executeRawUnsafe(`
        UPDATE "Player" AS p
        SET
          "canonicalKey" = v.canonical_key,
          "ovr" = v.ovr,
          "pac" = v.pac,
          "sho" = v.sho,
          "pas" = v.pas,
          "dri" = v.dri,
          "def" = v.def,
          "phy" = v.phy,
          "gkDiving" = v.gk_diving,
          "gkHandling" = v.gk_handling,
          "gkKicking" = v.gk_kicking,
          "gkPositioning" = v.gk_pos,
          "gkReflexes" = v.gk_ref,
          "gkSpeed" = v.gk_speed,
          "nationality" = v.nation,
          "nationalityCode" = v.nation_code,
          "seasonLabel" = v.season_label,
          "ratingSource" = v.rating_source,
          "cardTier" = v.card_tier,
          "priceCategory" = v.price_cat,
          "basePriceCents" = v.base_cents,
          "subAttributesJson" = v.sub_attrs,
          "attributeStatus" = v.attr_status,
          "attributeMethodology" = v.attr_method,
          "careerSummary" = v.career_summary
        FROM (VALUES
          ${valuesSql}
        ) AS v(
          id, canonical_key, ovr, pac, sho, pas, dri, def, phy,
          gk_diving, gk_handling, gk_kicking, gk_pos, gk_ref, gk_speed,
          nation, nation_code, season_label, rating_source, card_tier,
          price_cat, base_cents, sub_attrs, attr_status, attr_method, career_summary
        )
        WHERE p."id" = v.id
      `);
      updatedRows += chunk.length;
    }
  }

  return {
    ...stats,
    updatedRows,
    anomaliesAfter: {
      fwdHighDef,
      cbHighSho,
      gkBadOutfield,
      outOfRange,
      duplicateSignatures,
      missingNation,
    },
    sampleComparison,
  };
}

export async function syncAttributesIfNeeded(prisma: PrismaClient): Promise<void> {
  const uncalibrated = await prisma.player.count({
    where: {
      AND: [{ primaryPosition: { not: 'GK' } }, { subAttributesJson: '{}' }],
    },
  });
  if (uncalibrated > 0) {
    console.log(`Detected ${uncalibrated} outfield player records missing sub-attributes — running attribute rebalance...`);
    const summary = await runPlayerAttributeRebalance(prisma);
    console.log('Attribute rebalance complete:', {
      totalAudited: summary.totalAudited,
      correctedCount: summary.correctedCount,
      verifiedCount: summary.verifiedCount,
      estimatedCount: summary.estimatedCount,
      nationsFixed: summary.nationsFixed,
      anomaliesAfter: summary.anomaliesAfter,
    });
  }
}

if (process.argv[1] && process.argv[1].endsWith('applyAttributeRebalance.ts')) {
  for (const envPath of [path.join(REPO_ROOT, 'server', '.env'), path.join(REPO_ROOT, '.env')]) {
    if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
  }
  const dryRun = process.argv.includes('--dry-run');
  const prisma = await getPrisma();
  const report = await runPlayerAttributeRebalance(prisma, { dryRun });

  // Write machine-readable audit report in data/backups for inspection (gitignored)
  const backupDir = path.join(REPO_ROOT, 'data', 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  fs.writeFileSync(path.join(backupDir, 'rebalance_audit_report.json'), JSON.stringify(report, null, 2), 'utf-8');

  console.log('\n=== ATTRIBUTE REBALANCE SUMMARY ===');
  console.log({
    dryRun,
    totalAudited: report.totalAudited,
    correctedCount: report.correctedCount,
    verifiedCount: report.verifiedCount,
    estimatedCount: report.estimatedCount,
    nationsFixed: report.nationsFixed,
    duplicatesBroken: report.duplicatesBroken,
    updatedRows: report.updatedRows,
    anomaliesAfter: report.anomaliesAfter,
  });
  console.log(`\nSample Comparisons (${report.sampleComparison.length}):`);
  for (const s of report.sampleComparison) {
    console.log(`- [${s.versionType}] ${s.name} (${s.pos}) [${s.status}]`);
    console.log(`    Before: ${s.before}`);
    console.log(`    After : ${s.after}`);
  }

  await disconnectPrisma();
  await stopEmbeddedDatabase();
}
