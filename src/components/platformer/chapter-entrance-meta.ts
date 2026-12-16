import type { BiomeThemeId } from '@/lib/platformer/types';
import type { StageSummary } from '@/types/kingdom';

export interface ChapterHeadingInfo {
  /** Compact chapter / unit label displayed above the main title (e.g. "Unit 1"). */
  chapterBadge: string;
  /** Prominent chapter or English unit title (e.g. "My New School"). */
  mainTitle: string;
  /** Stage order label when helpful as accessible/contextual metadata. */
  stageNumberLabel: string;
}

export interface ChapterThemePalette {
  theme: BiomeThemeId;
  backdropSrc: string;
  skyBackdrop: string;
  /** Subtle radial/linear wash that distinguishes chapters while keeping bright daylight clarity. */
  atmosphereOverlay: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  accentBar: string;
  titleColor: string;
  titleShadow: string;
  feedbackText: string;
  progressTrackBg: string;
  progressTrackBorder: string;
  progressFill: string;
  groundShadow: string;
}

const DEFAULT_LOADING_MESSAGE = 'Đang mở cổng ải Vương Quốc...';

/**
 * Parses actual `StageSummary` fields into a structured RPG chapter badge
 * and prominent main title without hardcoding unit strings.
 */
export function parseChapterHeading(stage: Pick<StageSummary, 'title' | 'sortOrder' | 'isRoyalArena'>): ChapterHeadingInfo {
  const rawTitle = (stage.title ?? '').trim();
  const stageNumberLabel =
    stage.sortOrder > 0 ? `Ải ${stage.sortOrder}` : 'Ải Thử Thách';

  // Match e.g. "Unit 1: My New School", "Unit 2 - My House", "Unit 10 — Review"
  const unitMatch = rawTitle.match(/^(Unit\s+\d+)\s*[:\-–—]\s*(.+)$/i);
  if (unitMatch) {
    const unitTag = unitMatch[1].replace(/\s+/g, ' ').trim();
    const formattedUnit = unitTag.charAt(0).toUpperCase() + unitTag.slice(1).toLowerCase();
    return {
      chapterBadge: formattedUnit,
      mainTitle: unitMatch[2].trim(),
      stageNumberLabel,
    };
  }

  // Match "Đấu Trường Hoàng Gia (Tổng Hợp)" or custom royal arena stages
  if (stage.isRoyalArena) {
    const colonSplit = rawTitle.match(/^([^:–—-]+)\s*[:\-–—]\s*(.+)$/);
    if (colonSplit) {
      return {
        chapterBadge: stage.sortOrder > 0 ? `${stageNumberLabel} · Đấu Trường` : 'Đấu Trường Hoàng Gia',
        mainTitle: colonSplit[2].trim(),
        stageNumberLabel,
      };
    }
    return {
      chapterBadge: stage.sortOrder > 0 ? `${stageNumberLabel} · Chung Kết` : 'Đấu Trường Cuối',
      mainTitle: rawTitle || 'Đấu Trường Hoàng Gia',
      stageNumberLabel,
    };
  }

  // Match e.g. "Hang Rồng: Thì Hiện Tại Đơn", "Tháp Sét: Thì Hiện Tại Tiếp Diễn"
  const prefixedMatch = rawTitle.match(/^([^:–—-]+)\s*[:\-–—]\s*(.+)$/);
  if (prefixedMatch) {
    const prefix = prefixedMatch[1].trim();
    const rest = prefixedMatch[2].trim();
    return {
      chapterBadge: stage.sortOrder > 0 ? `${stageNumberLabel} · ${prefix}` : prefix,
      mainTitle: rest,
      stageNumberLabel,
    };
  }

  return {
    chapterBadge: stage.sortOrder > 0 ? `Chương ${stage.sortOrder}` : 'Chương Khám Phá',
    mainTitle: rawTitle || 'Vương Quốc Tiếng Anh',
    stageNumberLabel,
  };
}

/**
 * Selects bright adventure fantasy colors aligned with the stage's biome theme
 * while preserving readable contrast without dull gray overlays.
 */
export function resolveChapterTheme(theme: BiomeThemeId): ChapterThemePalette {
  switch (theme) {
    case 'royal_citadel':
      return {
        theme,
        backdropSrc: '/world/academy-entrance-bg.jpg',
        skyBackdrop: '#88C8F2',
        atmosphereOverlay:
          'linear-gradient(180deg, rgba(37, 57, 108, 0.14) 0%, rgba(251, 224, 155, 0.16) 56%, rgba(16, 28, 54, 0.42) 100%)',
        badgeBg: '#27407A',
        badgeBorder: '#E5BD67',
        badgeText: '#FFF8E2',
        accentBar: '#E5BD67',
        titleColor: '#FFFDF7',
        titleShadow: '0 3px 0 #1B2B52, 0 6px 18px rgba(15, 25, 48, 0.55)',
        feedbackText: '#FFF8E7',
        progressTrackBg: '#162344',
        progressTrackBorder: '#E5BD67',
        progressFill: '#F4C95D',
        groundShadow: 'rgba(28, 38, 66, 0.34)',
      };
    case 'dragon_cavern':
    case 'lightning_tower':
      return {
        theme,
        backdropSrc: '/world/academy-entrance-bg.jpg',
        skyBackdrop: '#5B76C4',
        atmosphereOverlay:
          'linear-gradient(180deg, rgba(46, 53, 122, 0.24) 0%, rgba(111, 134, 214, 0.14) 52%, rgba(17, 25, 52, 0.5) 100%)',
        badgeBg: '#2E3A78',
        badgeBorder: '#9BB7FF',
        badgeText: '#F8FAFF',
        accentBar: '#D8B66E',
        titleColor: '#FFFDF8',
        titleShadow: '0 3px 0 #1B2352, 0 6px 18px rgba(13, 19, 44, 0.58)',
        feedbackText: '#F1F5FF',
        progressTrackBg: '#19214A',
        progressTrackBorder: '#9BB7FF',
        progressFill: '#F6C851',
        groundShadow: 'rgba(20, 28, 56, 0.36)',
      };
    case 'crystal_forest':
    case 'haunted_castle':
      return {
        theme,
        backdropSrc: '/world/academy-entrance-bg.jpg',
        skyBackdrop: '#84D4E4',
        atmosphereOverlay:
          'linear-gradient(180deg, rgba(24, 92, 130, 0.08) 0%, rgba(255, 255, 255, 0) 48%, rgba(16, 42, 46, 0.4) 100%)',
        badgeBg: '#1E5B7A',
        badgeBorder: '#F2C96B',
        badgeText: '#FFFDF5',
        accentBar: '#F2C96B',
        titleColor: '#FFFDF7',
        titleShadow: '0 3px 0 #173F59, 0 6px 16px rgba(13, 38, 52, 0.45)',
        feedbackText: '#FFFBEB',
        progressTrackBg: '#153B50',
        progressTrackBorder: '#F2C96B',
        progressFill: '#5EEAD4',
        groundShadow: 'rgba(24, 52, 42, 0.34)',
      };
    case 'school_meadow':
    case 'village':
    default:
      return {
        theme,
        backdropSrc: '/world/academy-entrance-bg.jpg',
        skyBackdrop: '#7EC8F8',
        atmosphereOverlay:
          'linear-gradient(180deg, rgba(28, 72, 128, 0.06) 0%, rgba(255, 255, 255, 0) 45%, rgba(20, 38, 28, 0.42) 100%)',
        badgeBg: '#2356B8',
        badgeBorder: '#F4CD6C',
        badgeText: '#FFFDF5',
        accentBar: '#F4CD6C',
        titleColor: '#FFFDF7',
        titleShadow: '0 3px 0 #183B82, 0 6px 16px rgba(15, 40, 88, 0.46)',
        feedbackText: '#FFFBEB',
        progressTrackBg: '#172E62',
        progressTrackBorder: '#F4CD6C',
        progressFill: '#FACC15',
        groundShadow: 'rgba(28, 54, 34, 0.32)',
      };
  }
}

export function normalizeLoadingFeedback(message?: string | null): string {
  const trimmed = (message ?? '').trim();
  return trimmed || DEFAULT_LOADING_MESSAGE;
}

