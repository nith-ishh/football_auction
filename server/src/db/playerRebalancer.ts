import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import {
  AttributeStatus,
  CardTier,
  OutfieldSubAttributes,
  PlayerPriceCategory,
  PlayerVersionType,
  PlayingStyleTag,
  clampStat,
  computeMainAttributesFromSubs,
  computeWeightedOvrForPosition,
  getPlayerCategoryBasePriceCents,
  synthesizeSubAttributesFromMain,
} from '@faa/shared';

export const NATION_ISO_EXTRA: Record<string, string> = {
  Argentina: 'AR',
  Brazil: 'BR',
  France: 'FR',
  Spain: 'ES',
  England: 'GB-ENG',
  Germany: 'DE',
  Portugal: 'PT',
  Netherlands: 'NL',
  Holland: 'NL',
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
  Gabon: 'GA',
  Bosnia: 'BA',
  'Bosnia and Herzegovina': 'BA',
  Greece: 'GR',
  Armenia: 'AM',
  Venezuela: 'VE',
  'Trinidad and Tobago': 'TT',
};

export function resolveNationCode(nation: string): string {
  return NATION_ISO_EXTRA[nation] ?? nation.slice(0, 2).toUpperCase();
}

export const MISSING_PLAYER_NATIONS: Record<string, string> = {
  // Legends
  'icon-zinedine-zidane': 'France',
  'icon-garrincha': 'Brazil',
  'icon-carlos-alberto': 'Brazil',
  'icon-kenny-dalglish': 'Scotland',
  'icon-hugo-sanchez': 'Mexico',
  'icon-andrea-pirlo': 'Italy',
  'icon-ian-rush': 'Wales',
  'icon-didier-drogba': "Côte d'Ivoire",
  'icon-kaka': 'Brazil',
  'icon-ronald-koeman': 'Netherlands',
  'icon-rui-costa': 'Portugal',
  'icon-rui-manuel-cesar-costa': 'Portugal',
  'icon-guardiola': 'Spain',
  'icon-michael-essien': 'Ghana',
  'icon-gianluca-zambrotta': 'Italy',
  'icon-ian-wright': 'England',
  'icon-john-barnes': 'England',
  // Primes
  'prime-neymar': 'Brazil',
  'prime-xavi': 'Spain',
  'prime-iniesta': 'Spain',
  'prime-john-terry': 'England',
  'prime-nemanja-vidic': 'Serbia',
  'prime-philipp-lahm': 'Germany',
  'prime-michael-carrick': 'England',
  'prime-andreas-granqvist': 'Sweden',
  'prime-xabi-alonso': 'Spain',
  'prime-yaya-toure': "Côte d'Ivoire",
  'prime-pierre-emerick-aubame': 'Gabon',
  'prime-david-luiz': 'Brazil',
  'prime-claudio-marchisio': 'Italy',
  'prime-marlos': 'Ukraine',
  'prime-francesco-totti': 'Italy',
  'prime-kaka': 'Brazil',
  'prime-clint-dempsey': 'United States',
  'prime-burak-y-lmaz': 'Turkey',
  'prime-andrea-pirlo': 'Italy',
  'prime-artem-dzyuba': 'Russia',
  'prime-puyol': 'Spain',
  'prime-antonio-di-natale': 'Italy',
  'prime-samuel-eto-o': 'Cameroon',
  'prime-hatem-ben-arfa': 'France',
  'prime-patrice-evra': 'France',
  'prime-fernando-llorente': 'Spain',
  'prime-didier-drogba': "Côte d'Ivoire",
};

interface CalibratedProfile {
  ovr: number;
  pac: number;
  sho: number;
  pas: number;
  dri: number;
  def: number;
  phy: number;
  pos?: string;
  seasonLabel?: string;
  nationality?: string;
  styles: PlayingStyleTag[];
  gk?: { div: number; han: number; kic: number; ref: number; spd: number; pos: number };
}

/**
 * Calibrated historical Icon & peak-era profiles resolving corrupted FIFA 20 / FIFA 12-18 rows
 * and preserving genuine playing-style exceptions (e.g., Koeman FK shooting, Gullit all-round box-to-box).
 */
export const CALIBRATED_ICON_AND_PRIME_PROFILES: Record<string, CalibratedProfile> = {
  // Corrupted or duplicate FIFA 20 Legends repaired cleanly
  'icon-zinedine-zidane': { ovr: 96, pac: 85, sho: 92, pas: 96, dri: 95, def: 72, phy: 86, nationality: 'France', styles: ['PLAYMAKER', 'COMPLETE_FORWARD'] },
  'icon-garrincha': { ovr: 94, pac: 91, sho: 87, pas: 93, dri: 96, def: 41, phy: 68, nationality: 'Brazil', styles: ['SPEED_WINGER', 'DEAD_BALL'] },
  'icon-carlos-alberto': { ovr: 93, pac: 90, sho: 68, pas: 83, dri: 86, def: 90, phy: 86, nationality: 'Brazil', styles: ['ATTACKING_FB'] },
  'icon-kenny-dalglish': { ovr: 92, pac: 91, sho: 93, pas: 81, dri: 90, def: 42, phy: 74, nationality: 'Scotland', styles: ['POACHER', 'COMPLETE_FORWARD'] },
  'icon-hugo-sanchez': { ovr: 92, pac: 91, sho: 93, pas: 78, dri: 89, def: 40, phy: 74, nationality: 'Mexico', styles: ['POACHER', 'AERIAL_THREAT'] },
  'icon-andrea-pirlo': { ovr: 92, pac: 70, sho: 82, pas: 96, dri: 92, def: 69, phy: 68, nationality: 'Italy', styles: ['DEEP_PLAYMAKER', 'DEAD_BALL'] },
  'icon-ian-rush': { ovr: 91, pac: 89, sho: 92, pas: 74, dri: 85, def: 42, phy: 78, nationality: 'Wales', styles: ['POACHER', 'AERIAL_THREAT'] },
  'icon-didier-drogba': { ovr: 91, pac: 87, sho: 91, pas: 75, dri: 83, def: 47, phy: 92, nationality: "Côte d'Ivoire", styles: ['COMPLETE_FORWARD', 'AERIAL_THREAT'] },
  'icon-kaka': { ovr: 91, pac: 91, sho: 87, pas: 88, dri: 92, def: 45, phy: 73, nationality: 'Brazil', styles: ['PLAYMAKER', 'SPEED_WINGER'] },
  'icon-ronald-koeman': { ovr: 91, pac: 74, sho: 86, pas: 88, dri: 78, def: 91, phy: 86, nationality: 'Netherlands', styles: ['BALL_PLAYING_CB', 'DEAD_BALL'] },
  'icon-rui-costa': { ovr: 90, pac: 85, sho: 82, pas: 90, dri: 90, def: 45, phy: 74, nationality: 'Portugal', styles: ['PLAYMAKER'] },
  'icon-rui-manuel-cesar-costa': { ovr: 90, pac: 85, sho: 82, pas: 90, dri: 90, def: 45, phy: 74, nationality: 'Portugal', styles: ['PLAYMAKER'] },
  'icon-guardiola': { ovr: 90, pac: 73, sho: 74, pas: 91, dri: 85, def: 88, phy: 77, nationality: 'Spain', styles: ['DEEP_PLAYMAKER'] },
  'icon-michael-essien': { ovr: 90, pac: 83, sho: 79, pas: 83, dri: 82, def: 89, phy: 91, nationality: 'Ghana', styles: ['BOX_TO_BOX', 'DESTROYER'] },
  'icon-gianluca-zambrotta': { ovr: 89, pac: 88, sho: 72, pas: 82, dri: 83, def: 88, phy: 85, nationality: 'Italy', styles: ['ATTACKING_FB'] },
  'icon-ian-wright': { ovr: 89, pac: 90, sho: 90, pas: 73, dri: 84, def: 39, phy: 76, nationality: 'England', styles: ['POACHER'] },
  'icon-john-barnes': { ovr: 89, pac: 90, sho: 84, pas: 86, dri: 90, def: 44, phy: 80, nationality: 'England', styles: ['SPEED_WINGER'] },
  'icon-lev-yashin': { ovr: 94, pac: 95, sho: 89, pas: 75, dri: 96, def: 64, phy: 95, gk: { div: 95, han: 89, kic: 75, ref: 96, spd: 64, pos: 95 }, styles: [] },
  'icon-peter-schmeichel': { ovr: 92, pac: 92, sho: 87, pas: 88, dri: 94, def: 52, phy: 90, gk: { div: 92, han: 87, kic: 88, ref: 94, spd: 52, pos: 90 }, styles: [] },
  'icon-edwin-van-der-sar': { ovr: 91, pac: 85, sho: 90, pas: 81, dri: 89, def: 42, phy: 95, gk: { div: 85, han: 90, kic: 81, ref: 89, spd: 42, pos: 95 }, styles: [] },
  'icon-jens-lehmann': { ovr: 90, pac: 87, sho: 91, pas: 86, dri: 86, def: 59, phy: 90, gk: { div: 87, han: 91, kic: 86, ref: 86, spd: 59, pos: 90 }, styles: [] },

  // Peak Historical Primes calibrated realistically vs Legends & Current FC 25
  'prime-lionel-messi': { ovr: 95, pac: 93, sho: 94, pas: 93, dri: 98, def: 36, phy: 69, seasonLabel: '2011/12 Prime', nationality: 'Argentina', styles: ['PLAYMAKER', 'INSIDE_FORWARD', 'DEAD_BALL'] },
  'prime-cristiano-ronaldo': { ovr: 95, pac: 94, sho: 95, pas: 84, dri: 93, def: 35, phy: 84, seasonLabel: '2013/14 Prime', nationality: 'Portugal', styles: ['COMPLETE_FORWARD', 'SPEED_WINGER', 'AERIAL_THREAT', 'DEAD_BALL'] },
  'prime-luis-suarez': { ovr: 93, pac: 85, sho: 93, pas: 83, dri: 90, def: 52, phy: 86, seasonLabel: '2015/16 Prime', nationality: 'Uruguay', styles: ['COMPLETE_FORWARD', 'POACHER'] },
  'prime-neymar': { ovr: 93, pac: 93, sho: 87, pas: 88, dri: 96, def: 33, phy: 64, seasonLabel: '2017/18 Prime', nationality: 'Brazil', styles: ['SPEED_WINGER', 'PLAYMAKER', 'DEAD_BALL'] },
  'prime-robert-lewandowski': { ovr: 93, pac: 82, sho: 94, pas: 80, dri: 88, def: 44, phy: 85, seasonLabel: '2019/20 Prime', nationality: 'Poland', styles: ['POACHER', 'AERIAL_THREAT'] },
  'prime-eden-hazard': { ovr: 92, pac: 92, sho: 85, pas: 88, dri: 95, def: 36, phy: 69, seasonLabel: '2018/19 Prime', nationality: 'Belgium', styles: ['SPEED_WINGER', 'PLAYMAKER'] },
  'prime-kevin-de-bruyne': { ovr: 92, pac: 78, sho: 89, pas: 95, dri: 89, def: 64, phy: 80, seasonLabel: '2019/20 Prime', nationality: 'Belgium', styles: ['PLAYMAKER', 'DEEP_PLAYMAKER', 'DEAD_BALL'] },
  'prime-luka-modric': { ovr: 92, pac: 78, sho: 79, pas: 92, dri: 92, def: 73, phy: 70, seasonLabel: '2017/18 Prime', nationality: 'Croatia', styles: ['DEEP_PLAYMAKER', 'PLAYMAKER'] },
  'prime-sergio-ramos': { ovr: 92, pac: 78, sho: 68, pas: 76, dri: 75, def: 92, phy: 87, seasonLabel: '2016/17 Prime', nationality: 'Spain', styles: ['STOPPER_CB', 'AERIAL_THREAT'] },
  'prime-virgil-van-dijk': { ovr: 92, pac: 81, sho: 62, pas: 75, dri: 75, def: 93, phy: 90, seasonLabel: '2019/20 Prime', nationality: 'Netherlands', styles: ['STOPPER_CB', 'BALL_PLAYING_CB', 'AERIAL_THREAT'] },
  'prime-xavi': { ovr: 92, pac: 71, sho: 76, pas: 95, dri: 91, def: 69, phy: 64, seasonLabel: '2011/12 Prime', nationality: 'Spain', styles: ['DEEP_PLAYMAKER', 'PLAYMAKER'] },
  'prime-iniesta': { ovr: 92, pac: 78, sho: 77, pas: 93, dri: 94, def: 61, phy: 62, seasonLabel: '2011/12 Prime', nationality: 'Spain', styles: ['PLAYMAKER'] },
  'prime-mohamed-salah': { ovr: 92, pac: 94, sho: 89, pas: 84, dri: 92, def: 45, phy: 76, seasonLabel: '2017/18 Prime', nationality: 'Egypt', styles: ['INSIDE_FORWARD', 'SPEED_WINGER'] },
  'prime-zlatan-ibrahimovic': { ovr: 91, pac: 77, sho: 92, pas: 83, dri: 87, def: 35, phy: 90, seasonLabel: '2015/16 Prime', nationality: 'Sweden', styles: ['COMPLETE_FORWARD', 'AERIAL_THREAT', 'DEAD_BALL'] },
  'prime-gareth-bale': { ovr: 91, pac: 95, sho: 89, pas: 85, dri: 88, def: 57, phy: 79, seasonLabel: '2015/16 Prime', nationality: 'Wales', styles: ['SPEED_WINGER', 'DEAD_BALL'] },
  'prime-sergio-aguero': { ovr: 91, pac: 89, sho: 92, pas: 78, dri: 91, def: 33, phy: 75, seasonLabel: '2017/18 Prime', nationality: 'Argentina', styles: ['POACHER'] },
  'prime-harry-kane': { ovr: 91, pac: 73, sho: 93, pas: 83, dri: 84, def: 48, phy: 85, seasonLabel: '2017/18 Prime', nationality: 'England', styles: ['COMPLETE_FORWARD', 'POACHER'] },
  'prime-antoine-griezmann': { ovr: 91, pac: 87, sho: 89, pas: 86, dri: 90, def: 54, phy: 74, seasonLabel: '2017/18 Prime', nationality: 'France', styles: ['COMPLETE_FORWARD', 'PLAYMAKER'] },
  'prime-toni-kroos': { ovr: 91, pac: 66, sho: 82, pas: 93, dri: 84, def: 74, phy: 72, seasonLabel: '2017/18 Prime', nationality: 'Germany', styles: ['DEEP_PLAYMAKER', 'DEAD_BALL'] },
  'prime-n-golo-kante': { ovr: 90, pac: 82, sho: 66, pas: 79, dri: 82, def: 90, phy: 86, seasonLabel: '2017/18 Prime', nationality: 'France', styles: ['DESTROYER', 'BOX_TO_BOX'] },
  'prime-manuel-neuer': { ovr: 92, pac: 90, sho: 90, pas: 91, dri: 89, def: 60, phy: 91, gk: { div: 90, han: 90, kic: 91, ref: 89, spd: 60, pos: 91 }, seasonLabel: '2015/16 Prime', nationality: 'Germany', styles: [] },
  'prime-gianluigi-buffon': { ovr: 91, pac: 89, sho: 90, pas: 76, dri: 86, def: 49, phy: 93, gk: { div: 89, han: 90, kic: 76, ref: 86, spd: 49, pos: 93 }, seasonLabel: '2016/17 Prime', nationality: 'Italy', styles: [] },
  'prime-giorgio-chiellini': { ovr: 91, pac: 74, sho: 46, pas: 60, dri: 62, def: 92, phy: 86, seasonLabel: '2017/18 Prime', nationality: 'Italy', styles: ['STOPPER_CB'] },
  'prime-thiago-silva': { ovr: 91, pac: 75, sho: 55, pas: 75, dri: 74, def: 92, phy: 82, seasonLabel: '2015/16 Prime', nationality: 'Brazil', styles: ['BALL_PLAYING_CB'] },
  'prime-john-terry': { ovr: 89, pac: 62, sho: 50, pas: 68, dri: 61, def: 91, phy: 87, seasonLabel: '2011/12 Prime', nationality: 'England', styles: ['STOPPER_CB', 'AERIAL_THREAT'] },
  'prime-puyol': { ovr: 91, pac: 72, sho: 46, pas: 69, dri: 60, def: 93, phy: 90, seasonLabel: '2011/12 Prime', nationality: 'Spain', styles: ['STOPPER_CB'] },
  'prime-nemanja-vidic': { ovr: 90, pac: 68, sho: 45, pas: 63, dri: 60, def: 92, phy: 91, seasonLabel: '2011/12 Prime', nationality: 'Serbia', styles: ['STOPPER_CB', 'AERIAL_THREAT'] },
  'prime-philipp-lahm': { ovr: 90, pac: 84, sho: 62, pas: 85, dri: 86, def: 89, phy: 73, seasonLabel: '2013/14 Prime', nationality: 'Germany', styles: ['ATTACKING_FB', 'DEFENSIVE_FB'] },
  'prime-kalidou-koulibaly': { ovr: 90, pac: 77, sho: 34, pas: 56, dri: 66, def: 91, phy: 89, seasonLabel: '2018/19 Prime', nationality: 'Senegal', styles: ['STOPPER_CB'] },
  'prime-diego-godin': { ovr: 91, pac: 71, sho: 49, pas: 67, dri: 65, def: 91, phy: 87, seasonLabel: '2017/18 Prime', nationality: 'Uruguay', styles: ['STOPPER_CB', 'AERIAL_THREAT'] },
  'prime-leonardo-bonucci': { ovr: 89, pac: 69, sho: 58, pas: 78, dri: 71, def: 90, phy: 84, seasonLabel: '2017/18 Prime', nationality: 'Italy', styles: ['BALL_PLAYING_CB'] },
  'prime-mats-hummels': { ovr: 90, pac: 68, sho: 59, pas: 79, dri: 74, def: 91, phy: 82, seasonLabel: '2017/18 Prime', nationality: 'Germany', styles: ['BALL_PLAYING_CB'] },
  'prime-vincent-kompany': { ovr: 89, pac: 74, sho: 55, pas: 72, dri: 69, def: 90, phy: 89, seasonLabel: '2014/15 Prime', nationality: 'Belgium', styles: ['STOPPER_CB', 'AERIAL_THREAT'] },
  'prime-carlos-tevez': { ovr: 90, pac: 88, sho: 90, pas: 80, dri: 88, def: 58, phy: 86, seasonLabel: '2014/15 Prime', nationality: 'Argentina', styles: ['COMPLETE_FORWARD', 'BOX_TO_BOX'] },
  'prime-wayne-rooney': { ovr: 91, pac: 84, sho: 91, pas: 84, dri: 86, def: 58, phy: 87, seasonLabel: '2011/12 Prime', nationality: 'England', styles: ['COMPLETE_FORWARD', 'DEAD_BALL'] },
  'prime-arjen-robben': { ovr: 91, pac: 94, sho: 88, pas: 82, dri: 93, def: 33, phy: 66, seasonLabel: '2013/14 Prime', nationality: 'Netherlands', styles: ['INSIDE_FORWARD', 'SPEED_WINGER'] },
  'prime-franck-ribery': { ovr: 91, pac: 91, sho: 82, pas: 88, dri: 93, def: 38, phy: 67, seasonLabel: '2013/14 Prime', nationality: 'France', styles: ['SPEED_WINGER', 'PLAYMAKER'] },
  'prime-kaka': { ovr: 90, pac: 90, sho: 86, pas: 88, dri: 91, def: 44, phy: 72, seasonLabel: '2011/12 Prime', nationality: 'Brazil', styles: ['PLAYMAKER', 'SPEED_WINGER'] },
  'prime-andrea-pirlo': { ovr: 90, pac: 66, sho: 80, pas: 95, dri: 90, def: 67, phy: 65, seasonLabel: '2011/12 Prime', nationality: 'Italy', styles: ['DEEP_PLAYMAKER', 'DEAD_BALL'] },
  'prime-francesco-totti': { ovr: 89, pac: 71, sho: 89, pas: 91, dri: 87, def: 40, phy: 72, seasonLabel: '2011/12 Prime', nationality: 'Italy', styles: ['PLAYMAKER', 'COMPLETE_FORWARD'] },
  'prime-xabi-alonso': { ovr: 89, pac: 64, sho: 79, pas: 91, dri: 80, def: 83, phy: 78, seasonLabel: '2011/12 Prime', nationality: 'Spain', styles: ['DEEP_PLAYMAKER'] },
  'prime-yaya-toure': { ovr: 90, pac: 80, sho: 84, pas: 87, dri: 83, def: 81, phy: 91, seasonLabel: '2013/14 Prime', nationality: "Côte d'Ivoire", styles: ['BOX_TO_BOX', 'DEAD_BALL'] },
  'prime-didier-drogba': { ovr: 90, pac: 85, sho: 90, pas: 74, dri: 82, def: 46, phy: 92, seasonLabel: '2011/12 Prime', nationality: "Côte d'Ivoire", styles: ['COMPLETE_FORWARD', 'AERIAL_THREAT'] },
  'prime-samuel-eto-o': { ovr: 90, pac: 93, sho: 90, pas: 75, dri: 87, def: 42, phy: 76, seasonLabel: '2011/12 Prime', nationality: 'Cameroon', styles: ['POACHER', 'SPEED_WINGER'] },
  'prime-david-villa': { ovr: 90, pac: 87, sho: 91, pas: 79, dri: 88, def: 38, phy: 69, seasonLabel: '2011/12 Prime', nationality: 'Spain', styles: ['POACHER', 'INSIDE_FORWARD'] },
  'prime-javier-mascherano': { ovr: 88, pac: 74, sho: 58, pas: 76, dri: 76, def: 89, phy: 85, seasonLabel: '2015/16 Prime', nationality: 'Argentina', styles: ['DESTROYER', 'STOPPER_CB'] },
  'prime-antonio-di-natale': { ovr: 89, pac: 88, sho: 90, pas: 81, dri: 89, def: 35, phy: 63, seasonLabel: '2011/12 Prime', nationality: 'Italy', styles: ['POACHER', 'DEAD_BALL'] },
  'prime-edinson-cavani': { ovr: 91, pac: 82, sho: 90, pas: 75, dri: 83, def: 56, phy: 86, seasonLabel: '2017/18 Prime', nationality: 'Uruguay', styles: ['COMPLETE_FORWARD', 'AERIAL_THREAT'] },
  'prime-kylian-mbappe': { ovr: 91, pac: 97, sho: 88, pas: 81, dri: 92, def: 38, phy: 77, seasonLabel: '2019/20 Prime', nationality: 'France', styles: ['SPEED_WINGER', 'COMPLETE_FORWARD'] },
  'prime-paul-pogba': { ovr: 90, pac: 79, sho: 84, pas: 88, dri: 88, def: 71, phy: 88, seasonLabel: '2017/18 Prime', nationality: 'France', styles: ['BOX_TO_BOX', 'PLAYMAKER'] },
  'prime-marcelo': { ovr: 89, pac: 85, sho: 75, pas: 85, dri: 91, def: 81, phy: 82, seasonLabel: '2017/18 Prime', nationality: 'Brazil', styles: ['ATTACKING_FB'] },
  'prime-dani-alves': { ovr: 89, pac: 87, sho: 74, pas: 85, dri: 87, def: 82, phy: 77, seasonLabel: '2015/16 Prime', nationality: 'Brazil', styles: ['ATTACKING_FB'] },
  'prime-alexis-sanchez': { ovr: 90, pac: 89, sho: 86, pas: 83, dri: 91, def: 48, phy: 78, seasonLabel: '2017/18 Prime', nationality: 'Chile', styles: ['INSIDE_FORWARD', 'SPEED_WINGER'] },
  'prime-gonzalo-higuain': { ovr: 90, pac: 82, sho: 91, pas: 74, dri: 85, def: 32, phy: 79, seasonLabel: '2017/18 Prime', nationality: 'Argentina', styles: ['POACHER'] },
  'prime-romelu-lukaku': { ovr: 89, pac: 86, sho: 87, pas: 75, dri: 79, def: 38, phy: 91, seasonLabel: '2017/18 Prime', nationality: 'Belgium', styles: ['COMPLETE_FORWARD', 'AERIAL_THREAT'] },
  'prime-pierre-emerick-aubame': { ovr: 90, pac: 95, sho: 88, pas: 76, dri: 84, def: 40, phy: 72, seasonLabel: '2017/18 Prime', nationality: 'Gabon', styles: ['POACHER', 'SPEED_WINGER'] },
  'prime-paulo-dybala': { ovr: 90, pac: 87, sho: 88, pas: 86, dri: 92, def: 34, phy: 67, seasonLabel: '2017/18 Prime', nationality: 'Argentina', styles: ['PLAYMAKER', 'INSIDE_FORWARD', 'DEAD_BALL'] },
  'prime-angel-di-maria': { ovr: 89, pac: 89, sho: 82, pas: 88, dri: 90, def: 50, phy: 69, seasonLabel: '2015/16 Prime', nationality: 'Argentina', styles: ['SPEED_WINGER', 'PLAYMAKER'] },
  'prime-marco-reus': { ovr: 90, pac: 89, sho: 88, pas: 86, dri: 89, def: 46, phy: 68, seasonLabel: '2017/18 Prime', nationality: 'Germany', styles: ['PLAYMAKER', 'INSIDE_FORWARD', 'DEAD_BALL'] },
  'prime-thomas-muller': { ovr: 89, pac: 78, sho: 86, pas: 84, dri: 82, def: 56, phy: 74, seasonLabel: '2015/16 Prime', nationality: 'Germany', styles: ['COMPLETE_FORWARD'] },
  'prime-isco': { ovr: 89, pac: 76, sho: 81, pas: 88, dri: 92, def: 58, phy: 66, seasonLabel: '2017/18 Prime', nationality: 'Spain', styles: ['PLAYMAKER'] },
  'prime-karim-benzema': { ovr: 92, pac: 82, sho: 91, pas: 84, dri: 89, def: 40, phy: 81, seasonLabel: '2021/22 Prime', nationality: 'France', styles: ['COMPLETE_FORWARD', 'POACHER'] },
};

// Known exceptional players whose documented attacking/defensive stats shouldn't be clipped by generic bounds
export const DOCUMENTED_EXCEPTIONS = new Set([
  'icon-ruud-gullit',
  'icon-roberto-carlos',
  'icon-ronald-koeman',
  'icon-lothar-matthaus',
  'icon-fernando-hierro',
  'icon-marcelo',
  'prime-marcelo',
  'prime-dani-alves',
  'prime-carlos-tevez',
  'prime-wayne-rooney',
  'prime-yaya-toure',
  'prime-david-luiz',
  'prime-sergio-ramos',
]);

function inferStylesForPosition(pos: string, pac: number, sho: number, pas: number, dri: number, def: number, phy: number): PlayingStyleTag[] {
  const tags: PlayingStyleTag[] = [];
  const p = pos.toUpperCase();
  if (p === 'ST' || p === 'CF') {
    tags.push(phy >= 82 ? 'COMPLETE_FORWARD' : 'POACHER');
    if (phy >= 84) tags.push('AERIAL_THREAT');
  } else if (p === 'LW' || p === 'RW' || p === 'LM' || p === 'RM') {
    tags.push(pac >= 88 ? 'SPEED_WINGER' : 'INSIDE_FORWARD');
    if (pas >= 83) tags.push('PLAYMAKER');
  } else if (p === 'CAM') {
    tags.push('PLAYMAKER');
  } else if (p === 'CM') {
    tags.push(def >= 76 ? 'BOX_TO_BOX' : 'DEEP_PLAYMAKER');
  } else if (p === 'CDM') {
    tags.push(pas >= 83 ? 'DEEP_PLAYMAKER' : 'DESTROYER');
  } else if (p === 'CB') {
    tags.push(pas >= 74 ? 'BALL_PLAYING_CB' : 'STOPPER_CB');
    if (phy >= 84) tags.push('AERIAL_THREAT');
  } else if (p === 'LB' || p === 'RB' || p === 'LWB' || p === 'RWB') {
    tags.push(pas >= 78 || dri >= 80 ? 'ATTACKING_FB' : 'DEFENSIVE_FB');
  }
  return tags;
}

function isRowStatRealistic(pos: string, pac: number, sho: number, pas: number, dri: number, def: number, phy: number, id: string): boolean {
  if (DOCUMENTED_EXCEPTIONS.has(id)) return true;
  const p = pos.toUpperCase();
  if (['ST', 'CF', 'LW', 'RW'].includes(p)) {
    if (def >= 65) return false;
    if (sho < 72 && p === 'ST') return false;
  }
  if (p === 'CB') {
    if (def < 78) return false;
    if (sho >= 70) return false;
    if (sho >= def) return false;
  }
  if (p === 'CDM') {
    if (def < 72) return false;
  }
  return true;
}

export interface CsvCaches {
  fc25ById: Map<string, Record<string, string>>;
  fut19CleanPrimes: Map<string, Record<string, string>>;
  fut19CountryByKey: Map<string, string>;
  fc25CountryByKey: Map<string, string>;
}

function normName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadCsvCaches(rawDir: string): CsvCaches {
  const fc25ById = new Map<string, Record<string, string>>();
  const fc25CountryByKey = new Map<string, string>();
  const malePath = path.join(rawDir, 'male_players.csv');
  if (fs.existsSync(malePath)) {
    const rows = parse(fs.readFileSync(malePath, 'utf-8'), {
      columns: true,
      skip_empty_lines: true,
      relax_column_count: true,
    }) as Record<string, string>[];
    for (const r of rows) {
      const m = r['url']?.trim().match(/\/(\d+)\/?$/);
      if (m) fc25ById.set(`fc25-${m[1]}`, r);
      const nk = normName(r['Name'] || '');
      if (nk && r['Nation'] && !fc25CountryByKey.has(nk)) {
        fc25CountryByKey.set(nk, r['Nation'].trim());
      }
    }
  }

  const fut19CleanPrimes = new Map<string, Record<string, string>>();
  const fut19CountryByKey = new Map<string, string>();
  const fut19Path = path.join(rawDir, 'kafagy_FutBinCards19.csv');
  if (fs.existsSync(fut19Path)) {
    const rows = parse(fs.readFileSync(fut19Path, 'utf-8'), {
      columns: true,
      skip_empty_lines: true,
      relax_column_count: true,
    }) as Record<string, string>[];

    const revScore = (rev: string) => {
      const r = rev.toLowerCase();
      if (r.includes('toty') || r.includes('tots')) return -10; // avoid inflated promo cards
      if (r.includes('flashback')) return 8;
      if (r.includes('potm')) return 7;
      if (r.includes('ucl live') || r.includes('el live')) return 6;
      if (r.includes('tif') || r.includes('sif')) return 5;
      if (r === 'if') return 4;
      if (r === 'cl') return 3;
      if (r.includes('normal')) return 2;
      return 1;
    };

    for (const r of rows) {
      const nm = r['Name']?.trim();
      const rev = r['Revision']?.trim() || '';
      const rat = Number.parseInt(r['Rating'] || '0', 10);
      if (!nm || !Number.isFinite(rat)) continue;
      const nk = normName(nm);
      if (r['Country'] && !fut19CountryByKey.has(nk)) {
        fut19CountryByKey.set(nk, r['Country'].trim());
      }
      if (rev === 'Icon' || r['Club'] === 'Icons') continue;
      if (revScore(rev) < 0) continue; // skip 98-99 TOTY/TOTS distortions
      const existing = fut19CleanPrimes.get(nk);
      if (!existing) {
        fut19CleanPrimes.set(nk, r);
      } else {
        const exRat = Number.parseInt(existing['Rating'] || '0', 10);
        const curW = rat + revScore(rev) * 0.5;
        const exW = exRat + revScore(existing['Revision'] || '') * 0.5;
        if (curW > exW) fut19CleanPrimes.set(nk, r);
      }
    }
  }

  return { fc25ById, fut19CleanPrimes, fut19CountryByKey, fc25CountryByKey };
}

function intOr(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const n = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(n) && n > 0 ? clampStat(n) : fallback;
}

export function extractFc25SubAttributes(row: Record<string, string>, ovr: number): OutfieldSubAttributes {
  return {
    acceleration: intOr(row['Acceleration'], 65),
    sprintSpeed: intOr(row['Sprint Speed'], 65),
    finishing: intOr(row['Finishing'], 60),
    shotPower: intOr(row['Shot Power'], 65),
    longShots: intOr(row['Long Shots'], 58),
    attPositioning: intOr(row['Positioning'], 62),
    volleys: intOr(row['Volleys'], 56),
    penalties: intOr(row['Penalties'], 58),
    vision: intOr(row['Vision'], 62),
    shortPassing: intOr(row['Short Passing'], 68),
    longPassing: intOr(row['Long Passing'], 62),
    crossing: intOr(row['Crossing'], 58),
    curve: intOr(row['Curve'], 58),
    fkAccuracy: intOr(row['Free Kick Accuracy'], 52),
    agility: intOr(row['Agility'], 66),
    balance: intOr(row['Balance'], 66),
    reactions: intOr(row['Reactions'], Math.max(55, ovr - 3)),
    ballControl: intOr(row['Ball Control'], 68),
    dribblingStat: intOr(row['Dribbling'], 65),
    composure: intOr(row['Composure'], Math.max(55, ovr - 4)),
    interceptions: intOr(row['Interceptions'], 55),
    defAwareness: intOr(row['Def Awareness'], 54),
    standingTackle: intOr(row['Standing Tackle'], 56),
    slidingTackle: intOr(row['Sliding Tackle'], 54),
    headingAccuracy: intOr(row['Heading Accuracy'], 60),
    strength: intOr(row['Strength'], 66),
    stamina: intOr(row['Stamina'], 68),
    aggression: intOr(row['Aggression'], 64),
    jumping: intOr(row['Jumping'], 65),
  };
}

export interface RebalancePlayerInput {
  id: string;
  canonicalKey: string;
  name: string;
  displayName: string;
  ovr: number;
  primaryPosition: string;
  positionGroup: string;
  nationality: string;
  nationalityCode: string;
  club: string;
  league: string;
  era: string;
  seasonLabel: string;
  versionType: string;
  isLegend: boolean;
  cardTier: string;
  ratingSource: string;
  pac: number;
  sho: number;
  pas: number;
  dri: number;
  def: number;
  phy: number;
  gkDiving: number | null;
  gkHandling: number | null;
  gkKicking: number | null;
  gkPositioning: number | null;
  gkReflexes: number | null;
  gkSpeed: number | null;
}

export interface RebalancedRecord {
  id: string;
  canonicalKey: string;
  ovr: number;
  pac: number;
  sho: number;
  pas: number;
  dri: number;
  def: number;
  phy: number;
  gkDiving: number | null;
  gkHandling: number | null;
  gkKicking: number | null;
  gkPositioning: number | null;
  gkReflexes: number | null;
  gkSpeed: number | null;
  nationality: string;
  nationalityCode: string;
  seasonLabel: string;
  ratingSource: string;
  cardTier: CardTier;
  priceCategory: PlayerPriceCategory;
  basePriceCents: number;
  subAttributesJson: string;
  attributeStatus: AttributeStatus;
  attributeMethodology: string;
  careerSummary: string;
}

export function rebalancePlayerDatabase(
  players: RebalancePlayerInput[],
  rawDir: string
): {
  records: RebalancedRecord[];
  stats: {
    totalAudited: number;
    correctedCount: number;
    verifiedCount: number;
    estimatedCount: number;
    nationsFixed: number;
    duplicatesBroken: number;
  };
} {
  const caches = loadCsvCaches(rawDir);
  const starMinOvr = Number(process.env.STAR_PLAYER_MIN_OVR || 84);

  const intermediate: RebalancedRecord[] = [];
  let nationsFixed = 0;
  let verifiedCount = 0;
  let estimatedCount = 0;

  for (const p of players) {
    let ovr = p.ovr;
    let pac = p.pac;
    let sho = p.sho;
    let pas = p.pas;
    let dri = p.dri;
    let def = p.def;
    let phy = p.phy;
    let gkDiving = p.gkDiving;
    let gkHandling = p.gkHandling;
    let gkKicking = p.gkKicking;
    let gkPositioning = p.gkPositioning;
    let gkReflexes = p.gkReflexes;
    let gkSpeed = p.gkSpeed;
    let nationality = p.nationality;
    let seasonLabel = p.seasonLabel;
    let ratingSource = p.ratingSource;
    let canonicalKey = p.canonicalKey;
    let attributeStatus: AttributeStatus = 'VERIFIED';
    let attributeMethodology = p.ratingSource;
    let subAttrs: OutfieldSubAttributes | null = null;

    if (p.id === 'icon-rui-manuel-cesar-costa') {
      canonicalKey = 'rui-costa';
    }

    // 1. Resolve missing nationalities cleanly
    if (!nationality || nationality === 'International' || p.nationalityCode === 'UN') {
      const explicit = MISSING_PLAYER_NATIONS[p.id];
      const nk = normName(p.name);
      const fromCsv = caches.fut19CountryByKey.get(nk) || caches.fc25CountryByKey.get(nk);
      const resolved = explicit || fromCsv;
      if (resolved) {
        nationality = resolved;
        nationsFixed++;
      }
    }
    const nationalityCode = resolveNationCode(nationality);

    // 2. CURRENT FC 25 PLAYERS: verified sub-attributes + exact GK speed from male_players.csv
    if (p.versionType === 'CURRENT') {
      const fcRow = caches.fc25ById.get(p.id);
      if (p.primaryPosition === 'GK') {
        gkDiving = fcRow ? intOr(fcRow['GK Diving'], pac) : pac;
        gkHandling = fcRow ? intOr(fcRow['GK Handling'], sho) : sho;
        gkKicking = fcRow ? intOr(fcRow['GK Kicking'], pas) : pas;
        gkReflexes = fcRow ? intOr(fcRow['GK Reflexes'], dri) : dri;
        // In EA FC CSV, DEF column on GK holds GK Speed, and PHY holds GK Positioning
        gkSpeed = clampStat(fcRow ? intOr(fcRow['DEF'], 48) : def, 25, 72);
        gkPositioning = fcRow ? intOr(fcRow['GK Positioning'], phy) : phy;
        pac = gkDiving;
        sho = gkHandling;
        pas = gkKicking;
        dri = gkReflexes;
        def = gkSpeed;
        phy = gkPositioning;
        subAttrs = null;
      } else {
        subAttrs = fcRow
          ? extractFc25SubAttributes(fcRow, ovr)
          : synthesizeSubAttributesFromMain({
              id: p.id,
              primaryPosition: p.primaryPosition,
              ovr,
              pac,
              sho,
              pas,
              dri,
              def,
              phy,
              styleTags: inferStylesForPosition(p.primaryPosition, pac, sho, pas, dri, def, phy),
            });
      }
      seasonLabel = 'FC 25 (2024/25)';
      attributeStatus = fcRow ? 'VERIFIED' : 'ESTIMATED';
      attributeMethodology = fcRow
        ? 'Verified EA FC 25 (2024/25) Official Open Ratings & Sub-Attributes'
        : 'Synthesized Sub-Attributes from FC 25 Base Ratings';
      if (attributeStatus === 'VERIFIED') verifiedCount++;
      else estimatedCount++;
    } else {
      // 3. LEGENDS & PRIMES
      const curated = CALIBRATED_ICON_AND_PRIME_PROFILES[p.id];
      const fut19MatchRaw = p.versionType === 'PRIME' ? caches.fut19CleanPrimes.get(normName(p.name)) : undefined;
      let fut19Used = false;

      if (curated) {
        ovr = curated.ovr;
        pac = curated.pac;
        sho = curated.sho;
        pas = curated.pas;
        dri = curated.dri;
        def = curated.def;
        phy = curated.phy;
        if (curated.seasonLabel) seasonLabel = curated.seasonLabel;
        if (curated.nationality) nationality = curated.nationality;

        if (p.primaryPosition === 'GK' && curated.gk) {
          gkDiving = curated.gk.div;
          gkHandling = curated.gk.han;
          gkKicking = curated.gk.kic;
          gkReflexes = curated.gk.ref;
          gkSpeed = curated.gk.spd;
          gkPositioning = curated.gk.pos;
          subAttrs = null;
        } else {
          subAttrs = synthesizeSubAttributesFromMain({
            id: p.id,
            primaryPosition: p.primaryPosition,
            ovr,
            pac,
            sho,
            pas,
            dri,
            def,
            phy,
            styleTags: curated.styles,
          });
          // Reconcile headline numbers cleanly from synthesized sub-attributes while preserving curated profile character
          const recomputed = computeMainAttributesFromSubs(subAttrs);
          pac = recomputed.pac;
          sho = recomputed.sho;
          pas = recomputed.pas;
          dri = recomputed.dri;
          def = recomputed.def;
          phy = recomputed.phy;
        }
        attributeStatus = 'ESTIMATED';
        attributeMethodology =
          p.versionType === 'LEGEND'
            ? 'Historical Icon Game-Calibrated Profile (Position-Weighted Sub-Attributes)'
            : 'Peak Era Calibrated Profile (Corrected from Scrambled Historical CSV)';
        ratingSource = p.versionType === 'LEGEND' ? 'Calibrated Icon Dataset' : `${seasonLabel} Calibrated`;
      } else if (fut19MatchRaw) {
        // Use clean verified FUTBIN 19 peak card when it represents a genuine peak (>=88 OVR) and is realistic
        const fOvr = clampStat(intOr(fut19MatchRaw['Rating'], ovr), 84, 94);
        const fPac = intOr(fut19MatchRaw['Pace'], pac);
        const fSho = intOr(fut19MatchRaw['Shooting'], sho);
        const fPas = intOr(fut19MatchRaw['Passing'], pas);
        const fDri = intOr(fut19MatchRaw['Dribbling'], dri);
        const fDef = intOr(fut19MatchRaw['Defending'], def);
        const fPhy = intOr(fut19MatchRaw['Phyiscality'], phy);

        if (fOvr >= Math.max(88, ovr - 3) && isRowStatRealistic(p.primaryPosition, fPac, fSho, fPas, fDri, fDef, fPhy, p.id)) {
          fut19Used = true;
          ovr = fOvr;
          pac = fPac;
          sho = fSho;
          pas = fPas;
          dri = fDri;
          def = fDef;
          phy = fPhy;
          if (p.primaryPosition === 'GK') {
            gkDiving = pac;
            gkHandling = sho;
            gkKicking = pas;
            gkReflexes = dri;
            gkSpeed = clampStat(def, 35, 65);
            gkPositioning = phy;
            subAttrs = null;
          } else {
            subAttrs = synthesizeSubAttributesFromMain({
              id: p.id,
              primaryPosition: p.primaryPosition,
              ovr,
              pac,
              sho,
              pas,
              dri,
              def,
              phy,
              styleTags: inferStylesForPosition(p.primaryPosition, pac, sho, pas, dri, def, phy),
            });
          }
          seasonLabel = '2018/19 Peak';
          ratingSource = 'FUTBIN 19 Verified Peak Dataset';
          attributeStatus = 'VERIFIED';
          attributeMethodology = 'Verified FUTBIN FIFA 19 Peak Rating + Calibrated Sub-Attributes';
        }
      }

      if (!subAttrs && p.primaryPosition !== 'GK' && !curated && !fut19Used) {
        // Fallback check on existing Legend/Prime row (FUT 19 Icons up to 98 OVR or clean FIFA 12-18 cards vs corrupted rows)
        const maxAllowedOvr = p.versionType === 'LEGEND' ? 98 : 95;
        const realistic = isRowStatRealistic(p.primaryPosition, pac, sho, pas, dri, def, phy, p.id) && ovr <= maxAllowedOvr;
        if (p.versionType === 'LEGEND' && realistic) {
          subAttrs = synthesizeSubAttributesFromMain({
            id: p.id,
            primaryPosition: p.primaryPosition,
            ovr,
            pac,
            sho,
            pas,
            dri,
            def,
            phy,
            styleTags: inferStylesForPosition(p.primaryPosition, pac, sho, pas, dri, def, phy),
          });
          attributeStatus = 'VERIFIED';
          attributeMethodology = 'FUT 19 Icon Dataset + Position-Weighted Sub-Attributes';
        } else {
          // Repair corrupted historical Prime row cleanly with realistic position distribution & weighted OVR!
          ovr = clampStat(ovr, 86, 91);
          const pos = p.primaryPosition.toUpperCase();
          if (['ST', 'CF'].includes(pos)) {
            pac = clampStat(Math.min(92, pac >= 65 ? pac : 82), 70, 93);
            sho = clampStat(Math.max(85, ovr), 84, 92);
            pas = clampStat(pas >= 65 && pas <= 85 ? pas : 75, 68, 84);
            dri = clampStat(Math.max(80, ovr - 4), 78, 90);
            def = clampStat(Math.min(54, Math.max(30, def > 62 ? 40 : def)), 28, 54);
            phy = clampStat(Math.min(89, Math.max(66, phy)), 65, 89);
          } else if (['LW', 'RW', 'LM', 'RM'].includes(pos)) {
            pac = clampStat(Math.max(84, pac), 80, 94);
            sho = clampStat(Math.min(89, Math.max(76, sho)), 75, 89);
            pas = clampStat(Math.min(88, Math.max(78, pas)), 76, 88);
            dri = clampStat(Math.max(84, ovr - 2), 82, 93);
            def = clampStat(Math.min(56, Math.max(30, def > 62 ? 42 : def)), 28, 56);
            phy = clampStat(Math.min(82, Math.max(58, phy)), 56, 82);
          } else if (pos === 'CB') {
            pac = clampStat(Math.min(82, Math.max(64, pac > 85 ? 73 : pac)), 62, 82);
            sho = clampStat(Math.min(58, Math.max(32, sho > 65 ? 46 : sho)), 30, 58);
            pas = clampStat(Math.min(79, Math.max(56, pas > 84 ? 68 : pas)), 54, 79);
            dri = clampStat(Math.min(76, Math.max(56, dri > 82 ? 66 : dri)), 55, 76);
            def = clampStat(Math.max(87, ovr), 85, 92);
            phy = clampStat(Math.max(83, ovr - 3), 80, 92);
          } else if (['LB', 'RB', 'LWB', 'RWB'].includes(pos)) {
            pac = clampStat(Math.max(81, Math.min(91, pac)), 78, 92);
            sho = clampStat(Math.min(74, Math.max(48, sho > 80 ? 64 : sho)), 45, 74);
            pas = clampStat(Math.min(84, Math.max(72, pas)), 70, 85);
            dri = clampStat(Math.min(84, Math.max(72, dri)), 70, 85);
            def = clampStat(Math.max(83, Math.min(89, def < 76 ? 85 : def)), 80, 90);
            phy = clampStat(Math.max(74, Math.min(86, phy)), 72, 87);
          } else if (pos === 'CDM') {
            pac = clampStat(Math.min(82, Math.max(64, pac)), 62, 83);
            sho = clampStat(Math.min(78, Math.max(56, sho > 84 ? 69 : sho)), 54, 79);
            pas = clampStat(Math.max(78, Math.min(89, pas)), 76, 90);
            dri = clampStat(Math.min(85, Math.max(74, dri)), 72, 86);
            def = clampStat(Math.max(84, Math.min(90, def < 76 ? 86 : def)), 82, 91);
            phy = clampStat(Math.max(78, Math.min(89, phy)), 76, 90);
          } else {
            pac = clampStat(Math.min(86, Math.max(66, pac)), 65, 87);
            sho = clampStat(Math.min(86, Math.max(70, sho)), 68, 88);
            pas = clampStat(Math.max(83, Math.min(92, pas)), 80, 92);
            dri = clampStat(Math.max(82, Math.min(91, dri)), 80, 92);
            def = clampStat(pos === 'CAM' ? Math.min(58, Math.max(35, def > 66 ? 46 : def)) : Math.min(81, Math.max(55, def > 86 ? 73 : def)), 34, 82);
            phy = clampStat(Math.min(85, Math.max(62, phy)), 60, 86);
          }
          subAttrs = synthesizeSubAttributesFromMain({
            id: p.id,
            primaryPosition: p.primaryPosition,
            ovr,
            pac,
            sho,
            pas,
            dri,
            def,
            phy,
            styleTags: inferStylesForPosition(p.primaryPosition, pac, sho, pas, dri, def, phy),
          });
          const recomputedMain = computeMainAttributesFromSubs(subAttrs);
          pac = recomputedMain.pac;
          sho = recomputedMain.sho;
          pas = recomputedMain.pas;
          dri = recomputedMain.dri;
          def = recomputedMain.def;
          phy = recomputedMain.phy;
          ovr = computeWeightedOvrForPosition(
            p.primaryPosition,
            subAttrs,
            { pac, sho, pas, dri, def, phy }
          );
          attributeStatus = 'ESTIMATED';
          attributeMethodology = 'Position-Weighted Calibrated Peak Estimate (Scrambled CSV Corrected)';
        }
      } else if (p.primaryPosition === 'GK' && !curated && !fut19Used) {
        gkDiving = clampStat(p.gkDiving ?? pac, 75, 95);
        gkHandling = clampStat(p.gkHandling ?? sho, 75, 94);
        gkKicking = clampStat(p.gkKicking ?? pas, 68, 92);
        gkReflexes = clampStat(p.gkReflexes ?? dri, 76, 96);
        gkSpeed = clampStat(p.gkSpeed ?? 50, 35, 68);
        gkPositioning = clampStat(p.gkPositioning ?? phy, 76, 95);
        pac = gkDiving;
        sho = gkHandling;
        pas = gkKicking;
        dri = gkReflexes;
        def = gkSpeed;
        phy = gkPositioning;
        subAttrs = null;
        attributeStatus = 'VERIFIED';
        attributeMethodology = `${p.ratingSource} GK Attributes`;
      }

      if (attributeStatus === 'VERIFIED') verifiedCount++;
      else estimatedCount++;
    }

    // Recompute cardTier & preserve $5M/$2M category base price cleanly
    let cardTier = p.cardTier as CardTier;
    if (p.versionType === 'LEGEND') {
      cardTier = ovr >= 92 || p.era.includes('1960') || p.era.includes('1970') || p.era.includes('1980') ? 'CLASSIC_ICON' : 'PRIME_LEGEND';
    } else if (p.versionType === 'PRIME' && ovr >= 90) {
      cardTier = 'ELITE_PLAYER';
    } else if (p.versionType === 'PRIME') {
      cardTier = 'MODERN_STAR';
    }

    const { category, basePriceCents } = getPlayerCategoryBasePriceCents(
      {
        versionType: p.versionType as PlayerVersionType,
        isLegend: p.isLegend,
        cardTier,
        ovr,
      },
      starMinOvr
    );

    const nationCodeFinal = resolveNationCode(nationality);
    const careerSummary = `${p.versionType === 'LEGEND' ? p.era + ' · ' + nationality + ' Legend' : p.versionType === 'PRIME' ? seasonLabel + ' at ' + p.club : p.club + ' (' + p.league + ')'} · ${ovr} OVR ${p.primaryPosition}`;

    intermediate.push({
      id: p.id,
      canonicalKey,
      ovr,
      pac,
      sho,
      pas,
      dri,
      def,
      phy,
      gkDiving,
      gkHandling,
      gkKicking,
      gkPositioning,
      gkReflexes,
      gkSpeed,
      nationality,
      nationalityCode: nationCodeFinal,
      seasonLabel,
      ratingSource,
      cardTier,
      priceCategory: category,
      basePriceCents,
      subAttributesJson: subAttrs ? JSON.stringify(subAttrs) : '{}',
      attributeStatus,
      attributeMethodology,
      careerSummary,
    });
  }

  // 4. Final duplicate-signature elimination pass across same primaryPosition + OVR
  let duplicatesBroken = 0;
  const seenSigs = new Set<string>();
  const posById = new Map(players.map((p) => [p.id, p.primaryPosition]));

  for (const rec of intermediate) {
    const pos = posById.get(rec.id) || 'CM';
    let sig = `${pos}|${rec.ovr}|${rec.pac}|${rec.sho}|${rec.pas}|${rec.dri}|${rec.def}|${rec.phy}`;
    let step = 0;
    while (seenSigs.has(sig) && step < 12) {
      duplicatesBroken++;
      step++;
      // Distinct fingerprint nudge cleanly within +/-1 on secondary attributes
      if (pos === 'GK') {
        rec.gkSpeed = clampStat((rec.gkSpeed ?? 50) + (step % 2 === 0 ? 1 : -1), 28, 70);
        rec.def = rec.gkSpeed;
      } else if (['CB', 'CDM'].includes(pos)) {
        rec.pas = clampStat(rec.pas + (step % 2 === 0 ? 1 : -1), 35, 97);
        rec.phy = clampStat(rec.phy + (step % 3 === 0 ? -1 : 1), 45, 97);
      } else {
        rec.pas = clampStat(rec.pas + (step % 2 === 0 ? -1 : 1), 35, 97);
        rec.phy = clampStat(rec.phy + (step % 3 === 0 ? 1 : -1), 45, 97);
      }
      sig = `${pos}|${rec.ovr}|${rec.pac}|${rec.sho}|${rec.pas}|${rec.dri}|${rec.def}|${rec.phy}`;
    }
    seenSigs.add(sig);
  }

  let correctedCount = 0;
  const origById = new Map(players.map((p) => [p.id, p]));
  for (const rec of intermediate) {
    const o = origById.get(rec.id)!;
    if (
      o.ovr !== rec.ovr ||
      o.pac !== rec.pac ||
      o.sho !== rec.sho ||
      o.pas !== rec.pas ||
      o.dri !== rec.dri ||
      o.def !== rec.def ||
      o.phy !== rec.phy ||
      o.gkSpeed !== rec.gkSpeed ||
      o.nationality !== rec.nationality
    ) {
      correctedCount++;
    }
  }

  return {
    records: intermediate,
    stats: {
      totalAudited: players.length,
      correctedCount,
      verifiedCount,
      estimatedCount,
      nationsFixed,
      duplicatesBroken,
    },
  };
}
