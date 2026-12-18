import { ClubPreset } from './types.js';

const CREST_DISCLAIMER =
  'Football club crests are used strictly for visual identification in this non-commercial simulation game with no official club affiliation.';

export const CLUB_ASSET_ATTRIBUTION = CREST_DISCLAIMER;

export const CLUB_PRESETS: ClubPreset[] = [
  { id: 'rma', name: 'Real Madrid', shortCode: 'RMA', primaryColor: '#F8FAFC', secondaryColor: '#1E3A8A', accentColor: '#FFD700', league: 'LaLiga', logoUrl: '/clubs/rma.svg', logoSource: 'Wikimedia Commons / Wikipedia (Real_Madrid_CF.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'mci', name: 'Manchester City', shortCode: 'MCI', primaryColor: '#6CABDD', secondaryColor: '#1C2C5B', accentColor: '#FFD700', league: 'Premier League', logoUrl: '/clubs/mci.svg', logoSource: 'Wikimedia Commons / Wikipedia (Manchester_City_FC_badge.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'fcb', name: 'FC Barcelona', shortCode: 'FCB', primaryColor: '#A50044', secondaryColor: '#004D98', accentColor: '#EDBB00', league: 'LaLiga', logoUrl: '/clubs/fcb.svg', logoSource: 'Wikimedia Commons / Wikipedia (FC_Barcelona_crest.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'liv', name: 'Liverpool FC', shortCode: 'LIV', primaryColor: '#C8102E', secondaryColor: '#00B2A9', accentColor: '#F6EB61', league: 'Premier League', logoUrl: '/clubs/liv.svg', logoSource: 'Wikimedia Commons / Wikipedia (Liverpool_FC.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'bay', name: 'Bayern Munich', shortCode: 'BAY', primaryColor: '#DC052D', secondaryColor: '#0066B2', accentColor: '#FFFFFF', league: 'Bundesliga', logoUrl: '/clubs/bay.svg', logoSource: 'Wikimedia Commons (FC_Bayern_Munchen_logo_2024.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'ars', name: 'Arsenal FC', shortCode: 'ARS', primaryColor: '#EF0107', secondaryColor: '#063672', accentColor: '#9C824A', league: 'Premier League', logoUrl: '/clubs/ars.svg', logoSource: 'Wikimedia Commons / Wikipedia (Arsenal_FC.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'psg', name: 'Paris Saint-Germain', shortCode: 'PSG', primaryColor: '#004170', secondaryColor: '#DA291C', accentColor: '#FFFFFF', league: 'Ligue 1', logoUrl: '/clubs/psg.svg', logoSource: 'Wikimedia Commons / Wikipedia (Paris_Saint-Germain_F.C..svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'int', name: 'Inter Milan', shortCode: 'INT', primaryColor: '#010E80', secondaryColor: '#000000', accentColor: '#FFD700', league: 'Serie A', logoUrl: '/clubs/int.svg', logoSource: 'Wikimedia Commons (FC_Internazionale_Milano_2021.svg)', logoLicense: 'Public Domain / Club Emblem' },
  { id: 'acm', name: 'AC Milan', shortCode: 'ACM', primaryColor: '#FB090B', secondaryColor: '#111827', accentColor: '#FFD700', league: 'Serie A', logoUrl: '/clubs/acm.svg', logoSource: 'Wikimedia Commons (Logo_of_AC_Milan.svg)', logoLicense: 'Public Domain / Club Emblem' },
  { id: 'juv', name: 'Juventus', shortCode: 'JUV', primaryColor: '#F8FAFC', secondaryColor: '#111827', accentColor: '#FFD700', league: 'Serie A', logoUrl: '/clubs/juv.svg', logoSource: 'Wikimedia Commons (Juventus_FC_logo_2020.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'che', name: 'Chelsea FC', shortCode: 'CHE', primaryColor: '#034694', secondaryColor: '#DBA111', accentColor: '#FFFFFF', league: 'Premier League', logoUrl: '/clubs/che.svg', logoSource: 'Wikimedia Commons / Wikipedia (Chelsea_FC.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'mun', name: 'Manchester United', shortCode: 'MUN', primaryColor: '#DA291C', secondaryColor: '#FBE122', accentColor: '#000000', league: 'Premier League', logoUrl: '/clubs/mun.svg', logoSource: 'Wikimedia Commons / Wikipedia (Manchester_United_FC_crest.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'atm', name: 'Atlético Madrid', shortCode: 'ATM', primaryColor: '#CB3524', secondaryColor: '#272E61', accentColor: '#FFFFFF', league: 'LaLiga', logoUrl: '/clubs/atm.svg', logoSource: 'Wikimedia Commons / Wikipedia (Atletico_Madrid_Logo_2024.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'bvb', name: 'Borussia Dortmund', shortCode: 'BVB', primaryColor: '#FDE100', secondaryColor: '#111827', accentColor: '#FFFFFF', league: 'Bundesliga', logoUrl: '/clubs/bvb.svg', logoSource: 'Wikimedia Commons (Borussia_Dortmund_logo.svg)', logoLicense: 'Public Domain / Club Emblem' },
  { id: 'nap', name: 'SSC Napoli', shortCode: 'NAP', primaryColor: '#12A0D7', secondaryColor: '#003C82', accentColor: '#FFFFFF', league: 'Serie A', logoUrl: '/clubs/nap.svg', logoSource: 'Wikimedia Commons (SSC_Napoli_2025.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'ajx', name: 'AFC Ajax', shortCode: 'AJX', primaryColor: '#D2122E', secondaryColor: '#F8FAFC', accentColor: '#111827', league: 'Eredivisie', logoUrl: '/clubs/ajx.png', logoSource: 'Wikimedia Commons (Logo_AFC_Ajax.png)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'slb', name: 'SL Benfica', shortCode: 'SLB', primaryColor: '#E81C24', secondaryColor: '#111827', accentColor: '#FFD700', league: 'Liga Portugal', logoUrl: '/clubs/slb.svg', logoSource: 'Wikimedia Commons / Wikipedia (SL_Benfica_logo.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'b04', name: 'Bayer Leverkusen', shortCode: 'B04', primaryColor: '#E32221', secondaryColor: '#111827', accentColor: '#FFFFFF', league: 'Bundesliga', logoUrl: '/clubs/b04.svg', logoSource: 'Wikimedia Commons / Wikipedia (Bayer_04_Leverkusen_logo.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'tot', name: 'Tottenham Hotspur', shortCode: 'TOT', primaryColor: '#E2E8F0', secondaryColor: '#132257', accentColor: '#00E676', league: 'Premier League', logoUrl: '/clubs/tot.svg', logoSource: 'Wikimedia Commons / Wikipedia (Tottenham_Hotspur.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
  { id: 'por', name: 'FC Porto', shortCode: 'POR', primaryColor: '#00428C', secondaryColor: '#FFFFFF', accentColor: '#FFD700', league: 'Liga Portugal', logoUrl: '/clubs/por.svg', logoSource: 'Wikimedia Commons / Wikipedia (FC_Porto.svg)', logoLicense: 'Club Emblem (Fair-Use Identification)' },
];

const CLUB_ALIAS_MAP: Record<string, string> = {
  'real madrid': '/clubs/rma.svg',
  'manchester city': '/clubs/mci.svg',
  'man city': '/clubs/mci.svg',
  'fc barcelona': '/clubs/fcb.svg',
  barcelona: '/clubs/fcb.svg',
  liverpool: '/clubs/liv.svg',
  'liverpool fc': '/clubs/liv.svg',
  'bayern munich': '/clubs/bay.svg',
  'bayern munchen': '/clubs/bay.svg',
  'fc bayern munchen': '/clubs/bay.svg',
  'fc bayern munich': '/clubs/bay.svg',
  'bay. munich': '/clubs/bay.svg',
  arsenal: '/clubs/ars.svg',
  'arsenal fc': '/clubs/ars.svg',
  'paris saint-germain': '/clubs/psg.svg',
  'paris sg': '/clubs/psg.svg',
  psg: '/clubs/psg.svg',
  'inter milan': '/clubs/int.svg',
  inter: '/clubs/int.svg',
  'lombardia fc': '/clubs/int.svg',
  'ac milan': '/clubs/acm.svg',
  'milano fc': '/clubs/acm.svg',
  milan: '/clubs/acm.svg',
  juventus: '/clubs/juv.svg',
  chelsea: '/clubs/che.svg',
  'chelsea fc': '/clubs/che.svg',
  'manchester united': '/clubs/mun.svg',
  'man utd': '/clubs/mun.svg',
  'man. united': '/clubs/mun.svg',
  'atletico madrid': '/clubs/atm.svg',
  'atletico de madrid': '/clubs/atm.svg',
  'borussia dortmund': '/clubs/bvb.svg',
  'bor. dortmund': '/clubs/bvb.svg',
  dortmund: '/clubs/bvb.svg',
  'ssc napoli': '/clubs/nap.svg',
  napoli: '/clubs/nap.svg',
  'afc ajax': '/clubs/ajx.png',
  ajax: '/clubs/ajx.png',
  'sl benfica': '/clubs/slb.svg',
  benfica: '/clubs/slb.svg',
  'bayer leverkusen': '/clubs/b04.svg',
  'bayer 04 leverkusen': '/clubs/b04.svg',
  'tottenham hotspur': '/clubs/tot.svg',
  spurs: '/clubs/tot.svg',
  tottenham: '/clubs/tot.svg',
  'fc porto': '/clubs/por.svg',
  porto: '/clubs/por.svg',
};

const PRESET_BY_ID = new Map(CLUB_PRESETS.map((c) => [c.id, c]));

export function normalizeClubKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolvePresetClubLogo(club?: Pick<ClubPreset, 'id' | 'name' | 'logoUrl'> | null): string | null {
  if (!club) return null;
  if (club.logoUrl) return club.logoUrl;
  const preset = PRESET_BY_ID.get(club.id);
  if (preset?.logoUrl) return preset.logoUrl;
  return CLUB_ALIAS_MAP[normalizeClubKey(club.name)] ?? null;
}

export function resolveClubNameAliasLogo(clubName: string): string | null {
  return CLUB_ALIAS_MAP[normalizeClubKey(clubName)] ?? null;
}
