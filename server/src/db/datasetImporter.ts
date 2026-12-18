import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';
import { PrismaClient } from '@prisma/client';
import {
  CardTier,
  PlayerPriceCategory,
  PlayerVersionType,
  PositionGroup,
  getPlayerCategoryBasePriceCents,
  getPositionGroup,
  usdMillionsToCents,
} from '@faa/shared';
import { rebalancePlayerDatabase } from './playerRebalancer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_RAW_DIR = path.resolve(__dirname, '..', '..', '..', 'data', 'raw');

type VerifiedPhotoEntry = {
  photoUrl: string;
  photoSource: string;
  photoAttribution: string;
};

function loadVerifiedPhotoMap(resolvedRawDir: string): Record<string, VerifiedPhotoEntry> {
  const candidates = [
    path.resolve(resolvedRawDir, '..', 'verified_player_photos.json'),
    path.resolve(process.cwd(), 'data', 'verified_player_photos.json'),
    path.resolve(__dirname, '..', '..', '..', 'data', 'verified_player_photos.json'),
  ];
  for (const p of candidates) {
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

export interface ImportReport {
  totalImported: number;
  currentCount: number;
  primeCount: number;
  legendCount: number;
  skippedMalformed: number;
  errors: string[];
  sources: Array<{ name: string; count: number; license: string }>;
}

const NATION_ISO_MAP: Record<string, string> = {
  Argentina: 'AR',
  Brazil: 'BR',
  France: 'FR',
  Spain: 'ES',
  England: 'GB-ENG',
  Germany: 'DE',
  Portugal: 'PT',
  Netherlands: 'NL',
  Italy: 'IT',
  Belgium: 'BE',
  Croatia: 'HR',
  Norway: 'NO',
  Poland: 'PL',
  Uruguay: 'UY',
  Colombia: 'CO',
  Nigeria: 'NG',
  Egypt: 'EG',
  Senegal: 'SN',
  Morocco: 'MA',
  Japan: 'JP',
  'Korea Republic': 'KR',
  'South Korea': 'KR',
  'United States': 'US',
  USA: 'US',
  Canada: 'CA',
  Mexico: 'MX',
  Sweden: 'SE',
  Denmark: 'DK',
  Switzerland: 'CH',
  Austria: 'AT',
  Scotland: 'GB-SCT',
  Wales: 'GB-WLS',
  Ireland: 'IE',
  'Republic of Ireland': 'IE',
  'Northern Ireland': 'GB-NIR',
  Serbia: 'RS',
  Ukraine: 'UA',
  Russia: 'RU',
  Turkey: 'TR',
  'Türkiye': 'TR',
  Ghana: 'GH',
  Cameroon: 'CM',
  "Côte d'Ivoire": 'CI',
  'Ivory Coast': 'CI',
  Algeria: 'DZ',
  Chile: 'CL',
  Hungary: 'HU',
  'Czech Republic': 'CZ',
  Czechia: 'CZ',
  Bulgaria: 'BG',
  Romania: 'RO',
  Finland: 'FI',
  Georgia: 'GE',
  Slovenia: 'SI',
  Slovakia: 'SK',
  Ecuador: 'EC',
  Peru: 'PE',
  Paraguay: 'PY',
  'Costa Rica': 'CR',
  Australia: 'AU',
  'South Africa': 'ZA',
  Mali: 'ML',
  Guinea: 'GN',
  Liberia: 'LR',
  'Trinidad and Tobago': 'TT',
};

const CLASSIC_1950_1980_LEGENDS = new Set([
  'pele',
  'diego-maradona',
  'johan-cruyff',
  'eusebio',
  'garrincha',
  'socrates',
  'lev-yashin',
  'bobby-moore',
  'george-best',
  'franco-baresi',
  'carlos-alberto',
  'marco-van-basten',
  'ruud-gullit',
  'frank-rijkaard',
  'kenny-dalglish',
  'ian-rush',
  'lothar-matthaus',
  'hugo-sanchez',
  'paolo-maldini',
  'gary-lineker',
  'emilio-butragueno',
  'john-barnes',
]);

export function normalizeCanonicalKey(rawName: string, nationality?: string, isIcon?: boolean): string {
  const clean = rawName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (clean === 'ronaldo' && (isIcon || nationality === 'Brazil')) {
    return 'ronaldo-nazario';
  }
  if (clean === 'vini jr' || clean === 'vinicius jr' || clean === 'vinicius junior') {
    return 'vinicius-junior';
  }
  if (clean === 'kaka') return 'kaka';
  if (clean === 'pele') return 'pele';
  return clean.replace(/\s+/g, '-');
}

function getNationCode(nation: string): string {
  return NATION_ISO_MAP[nation] ?? nation.slice(0, 2).toUpperCase();
}

function parseIntSafe(val: string | undefined, fallback = 0): number {
  if (!val) return fallback;
  const n = Number.parseInt(val.trim(), 10);
  return Number.isFinite(n) ? n : fallback;
}

function parseHeightCm(raw: string | undefined): number | null {
  if (!raw) return null;
  const m = raw.match(/(\d{3})\s*cm/i);
  return m ? Number(m[1]) : null;
}

function normalizePosition(rawPos: string): string {
  const p = rawPos.trim().toUpperCase().split(/[,/\s]+/)[0] || 'CM';
  if (p === 'LF') return 'LW';
  if (p === 'RF') return 'RW';
  if (p === 'LWB') return 'LB';
  if (p === 'RWB') return 'RB';
  return p;
}

function classifyCardTier(ovr: number, versionType: PlayerVersionType, age: number | null, era: string): CardTier {
  if (versionType === 'LEGEND') {
    if (ovr >= 92 || era.includes('1960') || era.includes('1970') || era.includes('1980')) {
      return 'CLASSIC_ICON';
    }
    return 'PRIME_LEGEND';
  }
  if (versionType === 'PRIME' && ovr >= 90) return 'ELITE_PLAYER';
  if (ovr >= 88) return 'ELITE_PLAYER';
  if (ovr >= 84) return 'MODERN_STAR';
  if (age !== null && age <= 22 && ovr >= 76) return 'EMERGING_TALENT';
  if (ovr >= 75) return 'STANDARD_PLAYER';
  return 'BUDGET_PLAYER';
}

function computeBasePriceCents(
  ovr: number,
  versionType: PlayerVersionType,
  cardTier: CardTier
): { category: PlayerPriceCategory; base: number; market: number } {
  const { category, basePriceCents } = getPlayerCategoryBasePriceCents({
    versionType,
    isLegend: versionType === 'LEGEND',
    cardTier,
    ovr,
  });

  // Market value still reflects scarcity and OVR while starting auction base follows category rules ($5M/$2M)
  let marketM = 4;
  if (ovr >= 96) marketM = 110;
  else if (ovr >= 93) marketM = 85;
  else if (ovr >= 90) marketM = 65;
  else if (ovr >= 88) marketM = 48;
  else if (ovr >= 85) marketM = 30;
  else if (ovr >= 82) marketM = 18;
  else if (ovr >= 78) marketM = 9;
  else marketM = 4;

  if (versionType === 'LEGEND') marketM = Math.max(marketM, 50);
  if (versionType === 'PRIME') marketM = Math.round(marketM * 1.15);

  return {
    category,
    base: basePriceCents,
    market: usdMillionsToCents(marketM),
  };
}

function computeAuctionBucket(ovr: number, pos: string, versionType: PlayerVersionType, age: number | null): string {
  if (versionType === 'LEGEND') return 'LEGEND';
  if (ovr >= 89) return 'MARQUEE';
  if (age !== null && age <= 22 && ovr >= 78) return 'YOUNG_TALENT';
  if (pos === 'GK') return 'GK';
  if (pos === 'CB') return 'CB';
  if (pos === 'LB' || pos === 'RB' || pos === 'LWB' || pos === 'RWB') return 'FB';
  if (pos === 'CDM') return 'DM';
  if (pos === 'CM') return 'CM';
  if (pos === 'CAM') return 'AM';
  if (pos === 'LW' || pos === 'RW' || pos === 'LM' || pos === 'RM') return 'WINGER';
  return 'ST';
}

function inferLegendEra(canonicalKey: string): { era: string; decade: string } {
  if (CLASSIC_1950_1980_LEGENDS.has(canonicalKey)) {
    if (canonicalKey === 'pele' || canonicalKey === 'eusebio' || canonicalKey === 'garrincha' || canonicalKey === 'lev-yashin' || canonicalKey === 'bobby-moore' || canonicalKey === 'george-best') {
      return { era: '1960s–1970s Golden Era', decade: '1960s' };
    }
    return { era: '1970s–1980s Classic Era', decade: '1980s' };
  }
  return { era: '1990s–2000s Icon Era', decade: '1990s' };
}

export async function importFootballDatasets(
  prisma: PrismaClient,
  rawDir: string = DEFAULT_RAW_DIR
): Promise<ImportReport> {
  const resolvedDir = fs.existsSync(rawDir)
    ? rawDir
    : path.resolve(process.cwd(), 'data', 'raw');

  const report: ImportReport = {
    totalImported: 0,
    currentCount: 0,
    primeCount: 0,
    legendCount: 0,
    skippedMalformed: 0,
    errors: [],
    sources: [],
  };

  if (!fs.existsSync(resolvedDir)) {
    report.errors.push(`Dataset directory not found: ${resolvedDir}`);
    return report;
  }

  const verifiedPhotos = loadVerifiedPhotoMap(resolvedDir);
  const playersToInsert: Array<any> = [];
  const seenIds = new Set<string>();

  // 1. Import Current FC 25 Players (male_players.csv)
  const fc25Path = path.join(resolvedDir, 'male_players.csv');
  if (!fs.existsSync(fc25Path)) {
    report.errors.push(`Missing FC 25 dataset: ${fc25Path}`);
  } else {
    try {
      const content = fs.readFileSync(fc25Path, 'utf-8');
      const rows = parse(content, { columns: true, skip_empty_lines: true, relax_column_count: true }) as Record<string, string>[];
      let importedFc25 = 0;

      // Keep top 2200 players + any notable 72+ players so DB is rich, diverse across leagues/nations, and snappy
      for (const row of rows) {
        const name = row['Name']?.trim();
        const ovrRaw = row['OVR']?.trim();
        const ovr = parseIntSafe(ovrRaw, -1);
        const rawPos = row['Position']?.trim();
        if (!name || ovr < 0 || ovr > 99 || !rawPos) {
          report.skippedMalformed++;
          continue;
        }
        if (ovr < 60) continue;
        // Import all 75+ OVR plus first 300 budget gems (60-74) for realistic budget variety
        if (ovr < 75 && importedFc25 > 2400) continue;

        const pos = normalizePosition(rawPos);
        const posGroup: PositionGroup = getPositionGroup(pos);
        const nation = row['Nation']?.trim() || 'International';
        const league = row['League']?.trim() || 'World League';
        const club = row['Team']?.trim() || 'Free Agent';
        const age = parseIntSafe(row['Age'], 24);
        const canonicalKey = normalizeCanonicalKey(name, nation, false);

        const eaUrl = row['url']?.trim() || null;
        const eaIdMatch = eaUrl?.match(/\/(\d+)\/?$/);
        const id = eaIdMatch ? `fc25-${eaIdMatch[1]}` : `fc25-${canonicalKey}-${importedFc25}`;
        if (seenIds.has(id)) continue;
        seenIds.add(id);

        const pac = parseIntSafe(row['PAC'], 65);
        const sho = parseIntSafe(row['SHO'], 60);
        const pas = parseIntSafe(row['PAS'], 65);
        const dri = parseIntSafe(row['DRI'], 65);
        const def = parseIntSafe(row['DEF'], 55);
        const phy = parseIntSafe(row['PHY'], 68);

        const altPos = (row['Alternative positions'] || '')
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
        const playStyles = (row['play style'] || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

        const era = '2020s Modern Era';
        const cardTier = classifyCardTier(ovr, 'CURRENT', age, era);
        const { category, base, market } = computeBasePriceCents(ovr, 'CURRENT', cardTier);
        const photoMeta = verifiedPhotos[id];

        playersToInsert.push({
          id,
          canonicalKey,
          name,
          displayName: name,
          ovr,
          primaryPosition: pos,
          secondaryPositions: JSON.stringify(altPos),
          positionGroup: posGroup,
          nationality: nation,
          nationalityCode: getNationCode(nation),
          league,
          club,
          age,
          era,
          decade: '2020s',
          seasonLabel: 'FC 25 (2024/25)',
          versionType: 'CURRENT',
          isLegend: false,
          isRetired: false,
          cardTier,
          ratingSource: 'EA FC 25 Open Ratings',
          sourceDataset: 'inboxpraveen/FIFA-Player-Recomendation',
          sourceLicense: 'MIT',
          externalUrl: eaUrl,
          photoUrl: photoMeta?.photoUrl ?? null,
          photoSource: photoMeta?.photoSource ?? null,
          photoAttribution: photoMeta?.photoAttribution ?? null,
          priceCategory: category,
          basePriceCents: BigInt(base),
          marketValueCents: BigInt(market),
          pac,
          sho,
          pas,
          dri,
          def,
          phy,
          gkDiving: pos === 'GK' ? parseIntSafe(row['GK Diving'], ovr) : null,
          gkHandling: pos === 'GK' ? parseIntSafe(row['GK Handling'], ovr - 2) : null,
          gkKicking: pos === 'GK' ? parseIntSafe(row['GK Kicking'], ovr - 4) : null,
          gkPositioning: pos === 'GK' ? parseIntSafe(row['GK Positioning'], ovr - 1) : null,
          gkReflexes: pos === 'GK' ? parseIntSafe(row['GK Reflexes'], ovr) : null,
          gkSpeed: pos === 'GK' ? def : null,
          playStyles: JSON.stringify(playStyles),
          weakFoot: parseIntSafe(row['Weak foot'], 3),
          skillMoves: parseIntSafe(row['Skill moves'], 3),
          preferredFoot: row['Preferred foot']?.trim() || 'Right',
          heightCm: parseHeightCm(row['Height']),
          careerSummary: `${club} (${league}) · ${ovr} OVR ${pos}`,
          auctionBucket: computeAuctionBucket(ovr, pos, 'CURRENT', age),
        });
        importedFc25++;
        report.currentCount++;
      }

      report.sources.push({
        name: 'EA FC 25 Current Players (inboxpraveen/FIFA-Player-Recomendation)',
        count: importedFc25,
        license: 'MIT',
      });
    } catch (err) {
      report.errors.push(`Failed parsing male_players.csv: ${(err as Error).message}`);
    }
  }

  // 2. Import Historical Icons & Legends from FutBinCards19.csv + FIFA20.csv
  // Pick highest-rated Icon card per canonical legend so each legend has an authentic Prime Icon version
  const legendBestMap = new Map<string, any>();

  const fut19Path = path.join(resolvedDir, 'kafagy_FutBinCards19.csv');
  if (fs.existsSync(fut19Path)) {
    try {
      const content = fs.readFileSync(fut19Path, 'utf-8');
      const rows = parse(content, { columns: true, skip_empty_lines: true, relax_column_count: true }) as Record<string, string>[];
      for (const row of rows) {
        if (row['Revision'] !== 'Icon' && row['Club'] !== 'Icons') continue;
        const name = row['Name']?.trim();
        const ovr = parseIntSafe(row['Rating']);
        const rawPos = row['Position']?.trim();
        if (!name || ovr < 85 || !rawPos) {
          report.skippedMalformed++;
          continue;
        }
        const nation = row['Country']?.trim() || 'International';
        const canonicalKey = normalizeCanonicalKey(name, nation, true);
        const existing = legendBestMap.get(canonicalKey);
        if (existing && existing.ovr >= ovr) continue;

        const pos = normalizePosition(rawPos);
        const posGroup = getPositionGroup(pos);
        const { era, decade } = inferLegendEra(canonicalKey);
        const pac = parseIntSafe(row['Pace'], 82);
        const sho = parseIntSafe(row['Shooting'], 80);
        const pas = parseIntSafe(row['Passing'], 82);
        const dri = parseIntSafe(row['Dribbling'], 84);
        const def = parseIntSafe(row['Defending'], 55);
        const phy = parseIntSafe(row['Phyiscality'], 78);
        const cardTier = classifyCardTier(ovr, 'LEGEND', null, era);
        const { category, base, market } = computeBasePriceCents(ovr, 'LEGEND', cardTier);
        const legendId = `icon-${canonicalKey}`;
        const photoMeta = verifiedPhotos[legendId];

        legendBestMap.set(canonicalKey, {
          id: legendId,
          canonicalKey,
          name,
          displayName: `${name} (Icon)`,
          ovr,
          primaryPosition: pos,
          secondaryPositions: JSON.stringify([]),
          positionGroup: posGroup,
          nationality: nation,
          nationalityCode: getNationCode(nation),
          league: 'Icons',
          club: 'World Icons XI',
          age: null,
          era,
          decade,
          seasonLabel: 'Prime Icon',
          versionType: 'LEGEND',
          isLegend: true,
          isRetired: true,
          cardTier,
          ratingSource: 'FUT 19 Icon Dataset',
          sourceDataset: 'kafagy/fifa-FUT-Data',
          sourceLicense: 'MIT',
          externalUrl: null,
          photoUrl: photoMeta?.photoUrl ?? null,
          photoSource: photoMeta?.photoSource ?? null,
          photoAttribution: photoMeta?.photoAttribution ?? null,
          priceCategory: category,
          basePriceCents: BigInt(base),
          marketValueCents: BigInt(market),
          pac,
          sho,
          pas,
          dri,
          def,
          phy,
          gkDiving: pos === 'GK' ? pac : null,
          gkHandling: pos === 'GK' ? sho : null,
          gkKicking: pos === 'GK' ? pas : null,
          gkPositioning: pos === 'GK' ? phy : null,
          gkReflexes: pos === 'GK' ? dri : null,
          gkSpeed: pos === 'GK' ? def : null,
          playStyles: JSON.stringify(['Iconic Flair', 'Leadership']),
          weakFoot: parseIntSafe(row['WeakFoot'], 4),
          skillMoves: parseIntSafe(row['SkillsMoves'], 4),
          preferredFoot: 'Right',
          heightCm: parseHeightCm(row['Height']),
          careerSummary: `${era} · ${nation} Legend · ${ovr} OVR ${pos}`,
          auctionBucket: 'LEGEND',
        });
      }
    } catch (err) {
      report.errors.push(`Failed parsing kafagy_FutBinCards19.csv: ${(err as Error).message}`);
    }
  } else {
    report.errors.push(`Missing FUT 19 Icons dataset: ${fut19Path}`);
  }

  const fifa20Path = path.join(resolvedDir, 'kafagy_FIFA20.csv');
  if (fs.existsSync(fifa20Path)) {
    try {
      const content = fs.readFileSync(fifa20Path, 'utf-8');
      const rows = parse(content, { columns: true, skip_empty_lines: true, relax_column_count: true }) as Record<string, string>[];
      for (const row of rows) {
        const clubLeague = `${row['CLUB'] || ''} ${row['LEAGUE'] || ''} ${row['TIER'] || ''}`;
        if (!clubLeague.includes('Icon')) continue;
        const name = row['NAME']?.trim();
        const ovr = parseIntSafe(row['RATING']);
        const rawPos = row['POSITION']?.trim();
        if (!name || ovr < 85 || !rawPos) {
          report.skippedMalformed++;
          continue;
        }
        const canonicalKey = normalizeCanonicalKey(name, undefined, true);
        const existing = legendBestMap.get(canonicalKey);
        if (existing && existing.ovr >= ovr) continue;

        const pos = normalizePosition(rawPos);
        const posGroup = getPositionGroup(pos);
        const { era, decade } = inferLegendEra(canonicalKey);
        const pac = parseIntSafe(row['PACE'], 82);
        const sho = parseIntSafe(row['SHOOTING'], 80);
        const pas = parseIntSafe(row['PASSING'], 82);
        const dri = parseIntSafe(row['DRIBBLING'], 84);
        const def = parseIntSafe(row['DEFENDING'], 55);
        const phy = parseIntSafe(row['PHYSICAL'], 78);
        const cardTier = classifyCardTier(ovr, 'LEGEND', null, era);
        const { category, base, market } = computeBasePriceCents(ovr, 'LEGEND', cardTier);
        const legendId = `icon-${canonicalKey}`;
        const photoMeta = verifiedPhotos[legendId];

        legendBestMap.set(canonicalKey, {
          id: legendId,
          canonicalKey,
          name,
          displayName: `${name} (Icon)`,
          ovr,
          primaryPosition: pos,
          secondaryPositions: JSON.stringify([]),
          positionGroup: posGroup,
          nationality: existing?.nationality || 'International',
          nationalityCode: existing?.nationalityCode || 'UN',
          league: 'Icons',
          club: 'World Icons XI',
          age: null,
          era,
          decade,
          seasonLabel: 'Prime Icon',
          versionType: 'LEGEND',
          isLegend: true,
          isRetired: true,
          cardTier,
          ratingSource: 'FIFA 20 Icon Dataset',
          sourceDataset: 'kafagy/fifa-FUT-Data',
          sourceLicense: 'MIT',
          externalUrl: null,
          photoUrl: photoMeta?.photoUrl ?? null,
          photoSource: photoMeta?.photoSource ?? null,
          photoAttribution: photoMeta?.photoAttribution ?? null,
          priceCategory: category,
          basePriceCents: BigInt(base),
          marketValueCents: BigInt(market),
          pac,
          sho,
          pas,
          dri,
          def,
          phy,
          gkDiving: pos === 'GK' ? pac : null,
          gkHandling: pos === 'GK' ? sho : null,
          gkKicking: pos === 'GK' ? pas : null,
          gkPositioning: pos === 'GK' ? phy : null,
          gkReflexes: pos === 'GK' ? dri : null,
          gkSpeed: pos === 'GK' ? def : null,
          playStyles: JSON.stringify(['Iconic Flair', 'Match Winner']),
          weakFoot: existing?.weakFoot ?? 4,
          skillMoves: existing?.skillMoves ?? 4,
          preferredFoot: 'Right',
          heightCm: existing?.heightCm ?? null,
          careerSummary: `${era} · Football Icon · ${ovr} OVR ${pos}`,
          auctionBucket: 'LEGEND',
        });
      }
    } catch (err) {
      report.errors.push(`Failed parsing kafagy_FIFA20.csv: ${(err as Error).message}`);
    }
  }

  for (const legend of legendBestMap.values()) {
    if (!seenIds.has(legend.id)) {
      seenIds.add(legend.id);
      playersToInsert.push(legend);
      report.legendCount++;
    }
  }

  // 3. Import Historical Prime Versions (FIFA 12, 14, 16, 18, 20 non-icon peak cards >= 89 OVR)
  const primeFiles = [
    { file: 'kafagy_FIFA12.csv', season: '2011/12 Prime', decade: '2010s', era: '2010s Golden Era' },
    { file: 'kafagy_FIFA14.csv', season: '2013/14 Prime', decade: '2010s', era: '2010s Golden Era' },
    { file: 'kafagy_FIFA16.csv', season: '2015/16 Prime', decade: '2010s', era: '2010s Golden Era' },
    { file: 'kafagy_FIFA18.csv', season: '2017/18 Prime', decade: '2010s', era: '2010s Golden Era' },
    { file: 'kafagy_FIFA20.csv', season: '2019/20 Prime', decade: '2010s', era: '2010s Golden Era' },
  ];

  const primeBestMap = new Map<string, any>();

  for (const pf of primeFiles) {
    const fullPath = path.join(resolvedDir, pf.file);
    if (!fs.existsSync(fullPath)) continue;
    try {
      const content = fs.readFileSync(fullPath, 'utf-8');
      const rows = parse(content, { columns: true, skip_empty_lines: true, relax_column_count: true }) as Record<string, string>[];
      for (const row of rows) {
        const clubLeague = `${row['CLUB'] || ''} ${row['LEAGUE'] || ''}`;
        if (clubLeague.includes('Icon')) continue;
        const name = row['NAME']?.trim();
        const ovr = parseIntSafe(row['RATING']);
        const rawPos = row['POSITION']?.trim();
        if (!name || ovr < 89 || ovr > 99 || !rawPos) continue;

        const canonicalKey = normalizeCanonicalKey(name, undefined, false);
        const existing = primeBestMap.get(canonicalKey);
        if (existing && existing.ovr >= ovr) continue;

        const pos = normalizePosition(rawPos);
        const posGroup = getPositionGroup(pos);
        const pac = parseIntSafe(row['PACE'], 84);
        const sho = parseIntSafe(row['SHOOTING'], 82);
        const pas = parseIntSafe(row['PASSING'], 82);
        const dri = parseIntSafe(row['DRIBBLING'], 85);
        const def = parseIntSafe(row['DEFENDING'], 60);
        const phy = parseIntSafe(row['PHYSICAL'], 78);
        const cardTier = classifyCardTier(ovr, 'PRIME', null, pf.era);
        const { category, base, market } = computeBasePriceCents(ovr, 'PRIME', cardTier);
        const club = row['CLUB']?.trim() || 'Classic Club';
        const league = row['LEAGUE']?.trim() || 'European Elite';
        const primeId = `prime-${canonicalKey}`;
        const photoMeta = verifiedPhotos[primeId];

        primeBestMap.set(canonicalKey, {
          id: primeId,
          canonicalKey,
          name,
          displayName: `${name} (${pf.season.split(' ')[0]} Prime)`,
          ovr,
          primaryPosition: pos,
          secondaryPositions: JSON.stringify([]),
          positionGroup: posGroup,
          nationality: 'International',
          nationalityCode: 'UN',
          league,
          club,
          age: null,
          era: pf.era,
          decade: pf.decade,
          seasonLabel: pf.season,
          versionType: 'PRIME',
          isLegend: false,
          isRetired: false,
          cardTier,
          ratingSource: `${pf.file.replace('kafagy_', '').replace('.csv', '')} Peak Rating`,
          sourceDataset: 'kafagy/fifa-FUT-Data',
          sourceLicense: 'MIT',
          externalUrl: null,
          photoUrl: photoMeta?.photoUrl ?? null,
          photoSource: photoMeta?.photoSource ?? null,
          photoAttribution: photoMeta?.photoAttribution ?? null,
          priceCategory: category,
          basePriceCents: BigInt(base),
          marketValueCents: BigInt(market),
          pac,
          sho,
          pas,
          dri,
          def,
          phy,
          gkDiving: pos === 'GK' ? pac : null,
          gkHandling: pos === 'GK' ? sho : null,
          gkKicking: pos === 'GK' ? pas : null,
          gkPositioning: pos === 'GK' ? phy : null,
          gkReflexes: pos === 'GK' ? dri : null,
          gkSpeed: pos === 'GK' ? def : null,
          playStyles: JSON.stringify(['Prime Season', 'Big Game Player']),
          weakFoot: 4,
          skillMoves: 4,
          preferredFoot: 'Right',
          heightCm: null,
          careerSummary: `${pf.season} at ${club} (${league}) · ${ovr} OVR ${pos}`,
          auctionBucket: ovr >= 91 ? 'MARQUEE' : computeAuctionBucket(ovr, pos, 'PRIME', null),
        });
      }
    } catch (err) {
      report.errors.push(`Failed parsing ${pf.file}: ${(err as Error).message}`);
    }
  }

  // Enrich Prime versions with nationality from FC 25 current players if available
  const nationByCanonical = new Map<string, { nation: string; code: string; retired: boolean }>();
  for (const p of playersToInsert) {
    if (p.versionType === 'CURRENT') {
      nationByCanonical.set(p.canonicalKey, {
        nation: p.nationality,
        code: p.nationalityCode,
        retired: false,
      });
    }
  }
  for (const prime of primeBestMap.values()) {
    const match = nationByCanonical.get(prime.canonicalKey);
    if (match) {
      prime.nationality = match.nation;
      prime.nationalityCode = match.code;
      prime.isRetired = false;
    } else {
      prime.isRetired = true;
    }
    if (!seenIds.has(prime.id)) {
      seenIds.add(prime.id);
      playersToInsert.push(prime);
      report.primeCount++;
    }
  }

  report.sources.push({
    name: 'Historical FIFA 12–20 & FUT 19 Icons/Primes (kafagy/fifa-FUT-Data)',
    count: report.legendCount + report.primeCount,
    license: 'MIT',
  });

  // Upsert / batch insert into PostgreSQL
  await prisma.$transaction(async (tx) => {
    await tx.datasetSource.deleteMany({});
    for (const src of report.sources) {
      await tx.datasetSource.create({
        data: {
          name: src.name,
          repository: src.name.includes('inboxpraveen')
            ? 'https://github.com/inboxpraveen/FIFA-Player-Recomendation'
            : 'https://github.com/kafagy/fifa-FUT-Data',
          license: src.license,
          attributionText: `${src.name} (${src.license} License)`,
          importedCount: src.count,
        },
      });
    }
  });

  // Apply realistic attribute rebalance + 29-stat sub-attribute enrichment before batch insert
  const rebalanced = rebalancePlayerDatabase(
    playersToInsert.map((p) => ({
      id: p.id,
      canonicalKey: p.canonicalKey,
      name: p.name,
      displayName: p.displayName,
      ovr: p.ovr,
      primaryPosition: p.primaryPosition,
      secondaryPositions: p.secondaryPositions,
      positionGroup: p.positionGroup,
      nationality: p.nationality,
      nationalityCode: p.nationalityCode,
      league: p.league,
      club: p.club,
      era: p.era,
      decade: p.decade,
      seasonLabel: p.seasonLabel,
      versionType: p.versionType,
      isLegend: p.isLegend,
      cardTier: p.cardTier,
      ratingSource: p.ratingSource,
      pac: p.pac,
      sho: p.sho,
      pas: p.pas,
      dri: p.dri,
      def: p.def,
      phy: p.phy,
      gkDiving: p.gkDiving,
      gkHandling: p.gkHandling,
      gkKicking: p.gkKicking,
      gkPositioning: p.gkPositioning,
      gkReflexes: p.gkReflexes,
      gkSpeed: p.gkSpeed,
    })),
    resolvedDir
  );
  const recMap = new Map(rebalanced.records.map((r) => [r.id, r]));
  for (const p of playersToInsert) {
    const rec = recMap.get(p.id);
    if (rec) {
      Object.assign(p, {
        canonicalKey: rec.canonicalKey,
        ovr: rec.ovr,
        pac: rec.pac,
        sho: rec.sho,
        pas: rec.pas,
        dri: rec.dri,
        def: rec.def,
        phy: rec.phy,
        gkDiving: rec.gkDiving,
        gkHandling: rec.gkHandling,
        gkKicking: rec.gkKicking,
        gkPositioning: rec.gkPositioning,
        gkReflexes: rec.gkReflexes,
        gkSpeed: rec.gkSpeed,
        nationality: rec.nationality,
        nationalityCode: rec.nationalityCode,
        seasonLabel: rec.seasonLabel,
        ratingSource: rec.ratingSource,
        cardTier: rec.cardTier,
        priceCategory: rec.priceCategory,
        basePriceCents: BigInt(rec.basePriceCents),
        subAttributesJson: rec.subAttributesJson,
        attributeStatus: rec.attributeStatus,
        attributeMethodology: rec.attributeMethodology,
        careerSummary: rec.careerSummary,
      });
    }
  }

  // Batch insert players (ignore duplicates on re-seed)
  const BATCH_SIZE = 250;
  for (let i = 0; i < playersToInsert.length; i += BATCH_SIZE) {
    const chunk = playersToInsert.slice(i, i + BATCH_SIZE);
    await prisma.player.createMany({
      data: chunk,
      skipDuplicates: true,
    });
  }

  report.totalImported = playersToInsert.length;
  return report;
}
