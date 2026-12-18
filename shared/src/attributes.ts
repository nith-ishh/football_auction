import { OutfieldSubAttributes, PlayerAttributes } from './types.js';

export function clampStat(val: number, min = 1, max = 99): number {
  if (!Number.isFinite(val)) return 65;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export type PlayingStyleTag =
  | 'POACHER'
  | 'COMPLETE_FORWARD'
  | 'SPEED_WINGER'
  | 'INSIDE_FORWARD'
  | 'PLAYMAKER'
  | 'DEEP_PLAYMAKER'
  | 'BOX_TO_BOX'
  | 'DESTROYER'
  | 'BALL_PLAYING_CB'
  | 'STOPPER_CB'
  | 'ATTACKING_FB'
  | 'DEFENSIVE_FB'
  | 'DEAD_BALL'
  | 'AERIAL_THREAT';

export function computeMainAttributesFromSubs(sub: OutfieldSubAttributes): Pick<
  PlayerAttributes,
  'pac' | 'sho' | 'pas' | 'dri' | 'def' | 'phy'
> {
  const pac = clampStat(0.45 * sub.acceleration + 0.55 * sub.sprintSpeed);
  const sho = clampStat(
    0.45 * sub.finishing +
      0.2 * sub.shotPower +
      0.2 * sub.longShots +
      0.05 * sub.attPositioning +
      0.05 * sub.volleys +
      0.05 * sub.penalties
  );
  const pas = clampStat(
    0.2 * sub.vision +
      0.35 * sub.shortPassing +
      0.15 * sub.longPassing +
      0.2 * sub.crossing +
      0.05 * sub.curve +
      0.05 * sub.fkAccuracy
  );
  const dri = clampStat(
    0.1 * sub.agility +
      0.05 * sub.balance +
      0.05 * sub.reactions +
      0.3 * sub.ballControl +
      0.5 * sub.dribblingStat
  );
  const def = clampStat(
    0.2 * sub.interceptions +
      0.3 * sub.defAwareness +
      0.3 * sub.standingTackle +
      0.1 * sub.slidingTackle +
      0.1 * sub.headingAccuracy
  );
  const phy = clampStat(
    0.5 * sub.strength + 0.25 * sub.stamina + 0.2 * sub.aggression + 0.05 * sub.jumping
  );
  return { pac, sho, pas, dri, def, phy };
}

/**
 * Position-specific weighted Overall Rating calculation.
 * Never averages the 6 headline numbers blindly; weights exact role sub-attributes
 * (or GK reflexes/diving/handling/positioning/kicking/speed).
 */
export function computeWeightedOvrForPosition(
  position: string,
  sub: OutfieldSubAttributes | null,
  main: PlayerAttributes,
  fallbackOvr = 75
): number {
  const pos = position.toUpperCase();
  if (pos === 'GK') {
    const div = main.gkDiving ?? main.pac;
    const han = main.gkHandling ?? main.sho;
    const kic = main.gkKicking ?? main.pas;
    const ref = main.gkReflexes ?? main.dri;
    const spd = main.gkSpeed ?? main.def ?? 52;
    const gkPos = main.gkPositioning ?? main.phy;
    return clampStat(
      0.23 * ref + 0.23 * div + 0.22 * gkPos + 0.2 * han + 0.08 * kic + 0.04 * spd,
      45,
      98
    );
  }

  if (!sub) {
    return clampStat(fallbackOvr, 45, 98);
  }

  switch (pos) {
    case 'ST':
    case 'CF':
      return clampStat(
        0.22 * sub.finishing +
          0.16 * sub.attPositioning +
          0.1 * sub.shotPower +
          0.1 * sub.reactions +
          0.1 * sub.ballControl +
          0.08 * sub.headingAccuracy +
          0.08 * sub.dribblingStat +
          0.06 * sub.sprintSpeed +
          0.05 * sub.shortPassing +
          0.05 * sub.strength,
        45,
        98
      );
    case 'LW':
    case 'RW':
    case 'LM':
    case 'RM':
      return clampStat(
        0.18 * sub.dribblingStat +
          0.14 * sub.ballControl +
          0.12 * sub.crossing +
          0.12 * sub.acceleration +
          0.12 * sub.finishing +
          0.1 * sub.sprintSpeed +
          0.08 * sub.attPositioning +
          0.08 * sub.shortPassing +
          0.06 * sub.agility,
        45,
        98
      );
    case 'CAM':
      return clampStat(
        0.18 * sub.vision +
          0.18 * sub.shortPassing +
          0.16 * sub.ballControl +
          0.14 * sub.dribblingStat +
          0.08 * sub.finishing +
          0.08 * sub.longShots +
          0.08 * sub.reactions +
          0.06 * sub.attPositioning +
          0.04 * sub.agility,
        45,
        98
      );
    case 'CM':
      return clampStat(
        0.2 * sub.shortPassing +
          0.15 * sub.ballControl +
          0.14 * sub.longPassing +
          0.13 * sub.vision +
          0.1 * sub.stamina +
          0.1 * sub.reactions +
          0.07 * sub.dribblingStat +
          0.06 * sub.interceptions +
          0.05 * sub.longShots,
        45,
        98
      );
    case 'CDM':
      return clampStat(
        0.2 * sub.interceptions +
          0.16 * sub.defAwareness +
          0.16 * sub.standingTackle +
          0.14 * sub.shortPassing +
          0.1 * sub.longPassing +
          0.08 * sub.stamina +
          0.08 * sub.strength +
          0.08 * sub.ballControl,
        45,
        98
      );
    case 'CB':
      return clampStat(
        0.2 * sub.defAwareness +
          0.2 * sub.standingTackle +
          0.16 * sub.interceptions +
          0.14 * sub.strength +
          0.1 * sub.slidingTackle +
          0.1 * sub.headingAccuracy +
          0.05 * sub.jumping +
          0.05 * sub.reactions,
        45,
        98
      );
    case 'LB':
    case 'RB':
    case 'LWB':
    case 'RWB':
      return clampStat(
        0.14 * sub.standingTackle +
          0.13 * sub.defAwareness +
          0.12 * sub.interceptions +
          0.12 * sub.sprintSpeed +
          0.12 * sub.stamina +
          0.12 * sub.crossing +
          0.1 * sub.acceleration +
          0.08 * sub.slidingTackle +
          0.07 * sub.shortPassing,
        45,
        98
      );
    default:
      return clampStat(
        0.18 * sub.shortPassing +
          0.16 * sub.ballControl +
          0.14 * sub.reactions +
          0.14 * sub.dribblingStat +
          0.1 * sub.vision +
          0.1 * sub.stamina +
          0.1 * sub.interceptions +
          0.08 * sub.finishing,
        45,
        98
      );
  }
}

function stableHash(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Generates coherent, position-aware, individually distinct 29 outfield sub-attributes
 * from a player's 6 headline attributes, position, playing style tags, and deterministic hash seed
 * (used when historical datasets only ship 6 card numbers).
 */
export function synthesizeSubAttributesFromMain(params: {
  id: string;
  primaryPosition: string;
  ovr: number;
  pac: number;
  sho: number;
  pas: number;
  dri: number;
  def: number;
  phy: number;
  styleTags?: PlayingStyleTag[];
}): OutfieldSubAttributes {
  const { id, primaryPosition, ovr, pac, sho, pas, dri, def, phy, styleTags = [] } = params;
  const h = stableHash(id);
  const jitter = (shift: number, span = 3) => (((h >>> shift) % (span * 2 + 1)) - span);
  const has = (tag: PlayingStyleTag) => styleTags.includes(tag);
  const pos = primaryPosition.toUpperCase();

  const isFwd = ['ST', 'CF', 'LW', 'RW'].includes(pos);
  const isWinger = ['LW', 'RW', 'LM', 'RM'].includes(pos);
  const isCam = pos === 'CAM';
  const isCm = pos === 'CM';
  const isCdm = pos === 'CDM';
  const isCb = pos === 'CB';
  const isFb = ['LB', 'RB', 'LWB', 'RWB'].includes(pos);

  // Pace split
  const accelBias = isWinger || isCam || has('SPEED_WINGER') ? 2 : isCb ? -3 : 0;
  const acceleration = clampStat(pac + accelBias + jitter(1, 2));
  const sprintSpeed = clampStat(pac - accelBias * 0.8 + jitter(3, 2));

  // Shooting split
  const finishing = clampStat(
    sho +
      (pos === 'ST' || has('POACHER') ? 4 : isCam || isWinger ? 0 : isCb ? -6 : -3) +
      jitter(5, 2)
  );
  const shotPower = clampStat(
    sho + (has('DEAD_BALL') ? 7 : isCb || isCdm ? 6 : 2) + jitter(7, 2)
  );
  const longShots = clampStat(
    sho + (has('DEAD_BALL') || isCam || isCm ? 5 : has('POACHER') ? -4 : -1) + jitter(9, 2)
  );
  const attPositioning = clampStat(
    (isFwd || isCam ? Math.max(sho, ovr - 2) : isCm ? ovr - 8 : def * 0.35 + sho * 0.55) +
      (has('POACHER') ? 5 : 0) +
      jitter(11, 2)
  );
  const volleys = clampStat(sho - 2 + (has('COMPLETE_FORWARD') ? 4 : 0) + jitter(13, 3));
  const penalties = clampStat(sho - 1 + (has('DEAD_BALL') ? 5 : 0) + jitter(15, 3));

  // Passing split
  const vision = clampStat(
    pas + (isCam || has('PLAYMAKER') || has('DEEP_PLAYMAKER') ? 5 : isCb ? -6 : -1) + jitter(17, 2)
  );
  const shortPassing = clampStat(
    pas + (isCm || isCam || isCdm || has('BALL_PLAYING_CB') ? 4 : 1) + jitter(19, 2)
  );
  const longPassing = clampStat(
    pas + (has('DEEP_PLAYMAKER') || has('BALL_PLAYING_CB') || isCdm ? 5 : -2) + jitter(21, 2)
  );
  const crossing = clampStat(
    pas + (isWinger || isFb || has('ATTACKING_FB') ? 5 : isCb ? -12 : -5) + jitter(23, 2)
  );
  const curve = clampStat(
    pas + (has('DEAD_BALL') || isWinger || isCam ? 4 : isCb ? -10 : -2) + jitter(25, 2)
  );
  const fkAccuracy = clampStat(
    pas + (has('DEAD_BALL') ? 10 : isCb && !has('DEAD_BALL') ? -14 : -4) + jitter(27, 3)
  );

  // Dribbling split
  const agility = clampStat(
    dri + (isWinger || isCam || has('SPEED_WINGER') ? 4 : isCb ? -6 : 0) + jitter(2, 2)
  );
  const balance = clampStat(dri + (isCb ? -7 : 1) + jitter(4, 2));
  const reactions = clampStat(Math.max(dri * 0.55 + ovr * 0.45, ovr - 4) + jitter(6, 2));
  const ballControl = clampStat(
    dri + (has('PLAYMAKER') || has('DEEP_PLAYMAKER') || isCam || isCm ? 3 : 1) + jitter(8, 2)
  );
  const dribblingStat = clampStat(dri + (isFwd || isCam ? 2 : -1) + jitter(10, 2));
  const composure = clampStat(ovr - 2 + (has('PLAYMAKER') || has('BALL_PLAYING_CB') ? 3 : 0) + jitter(12, 2));

  // Defending split
  const headingAccuracy = clampStat(
    has('AERIAL_THREAT') || isCb || has('COMPLETE_FORWARD')
      ? Math.max(def, Math.round((ovr + phy) / 2))
      : isFwd
        ? Math.min(86, Math.round(sho * 0.72 + phy * 0.16))
        : Math.round(def * 0.85 + 8),
    25,
    97
  );
  const interceptions = clampStat(
    def + (isCdm || has('DESTROYER') || has('DEEP_PLAYMAKER') ? 3 : isFwd ? -5 : 1) + jitter(14, 2)
  );
  const defAwareness = clampStat(
    def + (isCb || isCdm ? 3 : isFwd ? -6 : 0) + jitter(16, 2)
  );
  const standingTackle = clampStat(
    def + (isCb || isFb || isCdm ? 3 : isFwd ? -7 : 1) + jitter(18, 2)
  );
  const slidingTackle = clampStat(
    def + (isFb || has('STOPPER_CB') ? 2 : isFwd ? -8 : -2) + jitter(20, 2)
  );

  // Physicality split
  const strength = clampStat(
    phy + (isCb || has('STOPPER_CB') || has('COMPLETE_FORWARD') || has('AERIAL_THREAT') ? 4 : isWinger ? -5 : 0) + jitter(22, 2)
  );
  const stamina = clampStat(
    phy + (isCm || isFb || isCdm || has('BOX_TO_BOX') || has('ATTACKING_FB') ? 6 : isCb ? -5 : 1) + jitter(24, 2)
  );
  const aggression = clampStat(
    phy + (has('DESTROYER') || has('STOPPER_CB') ? 6 : -2) + jitter(26, 2)
  );
  const jumping = clampStat(
    phy + (has('AERIAL_THREAT') || isCb ? 5 : 0) + jitter(28, 3)
  );

  return {
    acceleration,
    sprintSpeed,
    finishing,
    shotPower,
    longShots,
    attPositioning,
    volleys,
    penalties,
    vision,
    shortPassing,
    longPassing,
    crossing,
    curve,
    fkAccuracy,
    agility,
    balance,
    reactions,
    ballControl,
    dribblingStat,
    composure,
    interceptions,
    defAwareness,
    standingTackle,
    slidingTackle,
    headingAccuracy,
    strength,
    stamina,
    aggression,
    jumping,
  };
}
