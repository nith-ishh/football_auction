import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { rebalancePlayerDatabase, RebalancePlayerInput } from '../src/db/playerRebalancer.js';

const RAW_DIR = path.resolve(process.cwd(), '..', 'data', 'raw');

function makeSample(overrides: Partial<RebalancePlayerInput> & { id: string; name: string; primaryPosition: string }): RebalancePlayerInput {
  return {
    canonicalKey: overrides.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    displayName: overrides.name,
    ovr: 88,
    secondaryPositions: '[]',
    positionGroup: overrides.primaryPosition === 'GK' ? 'GK' : overrides.primaryPosition === 'CB' ? 'DEF' : 'FWD',
    nationality: 'International',
    league: 'Test League',
    club: 'Test FC',
    era: '2010s Golden Era',
    decade: '2010s',
    seasonLabel: '2017/18 Prime',
    versionType: 'PRIME',
    isLegend: false,
    cardTier: 'ELITE_PLAYER',
    ratingSource: 'Test Source',
    pac: 80,
    sho: 80,
    pas: 80,
    dri: 80,
    def: 80,
    phy: 80,
    gkDiving: null,
    gkHandling: null,
    gkKicking: null,
    gkPositioning: null,
    gkReflexes: null,
    gkSpeed: null,
    ...overrides,
  };
}

describe('Player Attribute Rebalancer', () => {
  it('repairs scrambled historical prime rows, preserves $5M/$2M pricing, fixes nations, and populates 29 sub-attributes', () => {
    const inputs: RebalancePlayerInput[] = [
      makeSample({
        id: 'prime-carlos-tevez',
        name: 'Carlos Tévez',
        primaryPosition: 'ST',
        ovr: 95,
        pac: 82,
        sho: 73,
        pas: 88,
        dri: 87,
        def: 97,
        phy: 90,
      }),
      makeSample({
        id: 'prime-giorgio-chiellini',
        name: 'Giorgio Chiellini',
        primaryPosition: 'CB',
        ovr: 94,
        pac: 75,
        sho: 97,
        pas: 93,
        dri: 94,
        def: 52,
        phy: 96,
      }),
      makeSample({
        id: 'icon-pele',
        name: 'Pelé',
        displayName: 'Pelé (Icon)',
        primaryPosition: 'CAM',
        ovr: 98,
        versionType: 'LEGEND',
        isLegend: true,
        cardTier: 'CLASSIC_ICON',
        nationality: 'International',
        pac: 95,
        sho: 96,
        pas: 93,
        dri: 96,
        def: 60,
        phy: 76,
      }),
      makeSample({
        id: 'fc25-167495',
        name: 'Manuel Neuer',
        primaryPosition: 'GK',
        positionGroup: 'GK',
        versionType: 'CURRENT',
        nationality: 'Germany',
        ovr: 86,
        pac: 83,
        sho: 81,
        pas: 90,
        dri: 83,
        def: 75, // previously clamped pac
        phy: 88,
        gkDiving: 83,
        gkHandling: 81,
        gkKicking: 90,
        gkReflexes: 83,
        gkSpeed: 75,
        gkPositioning: 88,
      }),
    ];

    const res = rebalancePlayerDatabase(inputs, RAW_DIR);
    expect(res.records).toHaveLength(4);
    expect(res.stats.nationsFixed).toBe(3);

    const tevez = res.records.find((r) => r.id === 'prime-carlos-tevez')!;
    expect(tevez.sho).toBeGreaterThanOrEqual(89);
    expect(tevez.def).toBeLessThan(62);
    expect(tevez.nationality).toBe('Argentina');
    expect(tevez.attributeStatus).toBe('ESTIMATED');
    expect(tevez.basePriceCents).toBe(500_000_000);
    expect(Object.keys(JSON.parse(tevez.subAttributesJson))).toHaveLength(29);

    const chiellini = res.records.find((r) => r.id === 'prime-giorgio-chiellini')!;
    expect(chiellini.def).toBeGreaterThanOrEqual(90);
    expect(chiellini.sho).toBeLessThan(55);
    expect(chiellini.nationality).toBe('Italy');

    const pele = res.records.find((r) => r.id === 'icon-pele')!;
    expect(pele.ovr).toBe(98);
    expect(pele.attributeStatus).toBe('VERIFIED');
    expect(pele.nationality).toBe('Brazil');
    expect(pele.basePriceCents).toBe(500_000_000);

    const neuer = res.records.find((r) => r.id === 'fc25-167495')!;
    expect(neuer.gkSpeed).toBeLessThan(65);
    expect(neuer.def).toBe(neuer.gkSpeed);
    expect(neuer.attributeStatus).toBe('VERIFIED');
  });
});
