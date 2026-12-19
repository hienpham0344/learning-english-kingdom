import { formatScore10 } from '@/lib/ranking';
import type { RoyalRankId } from '@/types/kingdom';

export const ROYAL_HALL_COLORS = {
  bgPrimary: '#141B2D',
  bgDeep: '#0D1322',
  surfaceSecondary: '#252F45',
  surfaceElevated: '#303B52',
  surfaceInset: '#1A2338',
  antiqueGold: '#C5A36A',
  antiqueGoldBright: '#E4C992',
  antiqueGoldDeep: '#846637',
  royalPurple: '#795B9D',
  royalPurpleDeep: '#4B3669',
  silver: '#ABB8CC',
  silverBright: '#D4DFEE',
  silverDeep: '#6B7A94',
  bronze: '#A67752',
  bronzeBright: '#CCA07A',
  bronzeDeep: '#6B492F',
  textPrimary: '#F1ECE2',
  textSecondary: '#A0ACC2',
  hairline: 'rgba(171, 184, 204, 0.14)',
  hairlineStrong: 'rgba(171, 184, 204, 0.24)',
} as const;

export const ROYAL_HALL_TIMING = {
  pollIntervalMs: 3000,
  bannerSwayMs: 5600,
  crownFloatMs: 3200,
  rankHighlightMs: 2600,
  coronationMs: 3600,
  emoteSpeechMs: 2200,
  rowFlipMs: 420,
} as const;

export interface RankVisualToken {
  id: RoyalRankId;
  color: string;
  accent: string;
  mutedBg: string;
  border: string;
}

export const RANK_VISUAL_TOKENS: Record<RoyalRankId, RankVisualToken> = {
  king: {
    id: 'king',
    color: '#E4C992',
    accent: '#C5A36A',
    mutedBg: 'rgba(197, 163, 106, 0.14)',
    border: 'rgba(197, 163, 106, 0.45)',
  },
  prime_minister: {
    id: 'prime_minister',
    color: '#C7B2E3',
    accent: '#795B9D',
    mutedBg: 'rgba(121, 91, 157, 0.18)',
    border: 'rgba(121, 91, 157, 0.48)',
  },
  general: {
    id: 'general',
    color: '#D9A786',
    accent: '#A67752',
    mutedBg: 'rgba(166, 119, 82, 0.16)',
    border: 'rgba(166, 119, 82, 0.42)',
  },
  knight: {
    id: 'knight',
    color: '#C2D2E8',
    accent: '#ABB8CC',
    mutedBg: 'rgba(171, 184, 204, 0.14)',
    border: 'rgba(171, 184, 204, 0.36)',
  },
  scholar: {
    id: 'scholar',
    color: '#9CD3C2',
    accent: '#5FA692',
    mutedBg: 'rgba(95, 166, 146, 0.14)',
    border: 'rgba(95, 166, 146, 0.34)',
  },
  citizen: {
    id: 'citizen',
    color: '#A0ACC2',
    accent: '#74829C',
    mutedBg: 'rgba(116, 130, 156, 0.12)',
    border: 'rgba(116, 130, 156, 0.28)',
  },
};

export interface PodiumTierToken {
  place: 1 | 2 | 3;
  accent: string;
  accentBright: string;
  accentDeep: string;
  plinthTop: string;
  plinthTopEdge: string;
  plinthFront: string;
  plinthFrontMid: string;
  plinthShadow: string;
  stoneSeam: string;
  spriteSizeDesktop: number;
  spriteSizeMobile: number;
  phaseOffset: number;
}

export const PODIUM_TIERS: Record<1 | 2 | 3, PodiumTierToken> = {
  1: {
    place: 1,
    accent: ROYAL_HALL_COLORS.antiqueGold,
    accentBright: ROYAL_HALL_COLORS.antiqueGoldBright,
    accentDeep: ROYAL_HALL_COLORS.antiqueGoldDeep,
    plinthTop: '#4A433D',
    plinthTopEdge: '#665A4A',
    plinthFront: '#312E3E',
    plinthFrontMid: '#262638',
    plinthShadow: '#181A2A',
    stoneSeam: 'rgba(197, 163, 106, 0.22)',
    spriteSizeDesktop: 120,
    spriteSizeMobile: 94,
    phaseOffset: 0,
  },
  2: {
    place: 2,
    accent: ROYAL_HALL_COLORS.silver,
    accentBright: ROYAL_HALL_COLORS.silverBright,
    accentDeep: ROYAL_HALL_COLORS.silverDeep,
    plinthTop: '#3B4A66',
    plinthTopEdge: '#526587',
    plinthFront: '#28354F',
    plinthFrontMid: '#202B42',
    plinthShadow: '#151D30',
    stoneSeam: 'rgba(171, 184, 204, 0.2)',
    spriteSizeDesktop: 96,
    spriteSizeMobile: 76,
    phaseOffset: 0.37,
  },
  3: {
    place: 3,
    accent: ROYAL_HALL_COLORS.bronze,
    accentBright: ROYAL_HALL_COLORS.bronzeBright,
    accentDeep: ROYAL_HALL_COLORS.bronzeDeep,
    plinthTop: '#453939',
    plinthTopEdge: '#5E4B45',
    plinthFront: '#2F2836',
    plinthFrontMid: '#242030',
    plinthShadow: '#161726',
    stoneSeam: 'rgba(166, 119, 82, 0.22)',
    spriteSizeDesktop: 88,
    spriteSizeMobile: 72,
    phaseOffset: 0.71,
  },
};

export function formatScoreVi(score: number): string {
  return formatScore10(score);
}

export function formatTimeVi(isoOrDate?: string | null): string {
  const date = isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(date.getTime())) {
    return new Date().toLocaleTimeString('vi-VN');
  }
  return date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function getHeroEmoteLine(
  position: number,
  totalScore: number,
  stagesCleared: number,
): string {
  if (totalScore <= 0) {
    return 'Sẵn sàng ghi điểm!';
  }
  if (position === 1) {
    return stagesCleared > 0
      ? `Quốc Vương • ${stagesCleared} ải!`
      : 'Quốc Vương xin chào!';
  }
  if (position === 2) {
    return 'Bám sát ngôi vương!';
  }
  if (position === 3) {
    return 'Hiệp sĩ kiên cường!';
  }
  return stagesCleared > 0
    ? `Đã vượt ${stagesCleared} ải!`
    : 'Tiến lên nào!';
}

