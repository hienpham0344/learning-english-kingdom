import { describe, expect, it } from 'vitest';
import {
  normalizeLoadingFeedback,
  parseChapterHeading,
  resolveChapterTheme,
} from '@/components/platformer/chapter-entrance-meta';

describe('RPG Chapter Entrance Metadata', () => {
  it('extracts Unit number and English unit title cleanly from standard Unit stages', () => {
    expect(
      parseChapterHeading({
        title: 'Unit 1: My New School',
        sortOrder: 1,
        isRoyalArena: false,
      }),
    ).toEqual({
      chapterBadge: 'Unit 1',
      mainTitle: 'My New School',
      stageNumberLabel: 'Ải 1',
    });

    expect(
      parseChapterHeading({
        title: 'unit 3 - My Friends',
        sortOrder: 3,
        isRoyalArena: false,
      }),
    ).toEqual({
      chapterBadge: 'Unit 3',
      mainTitle: 'My Friends',
      stageNumberLabel: 'Ải 3',
    });
  });

  it('formats themed boss stages and royal arena dynamically from stage data', () => {
    expect(
      parseChapterHeading({
        title: 'Hang Rồng: Thì Hiện Tại Đơn',
        sortOrder: 4,
        isRoyalArena: false,
      }),
    ).toEqual({
      chapterBadge: 'Ải 4 · Hang Rồng',
      mainTitle: 'Thì Hiện Tại Đơn',
      stageNumberLabel: 'Ải 4',
    });

    expect(
      parseChapterHeading({
        title: 'Đấu Trường Hoàng Gia (Tổng Hợp)',
        sortOrder: 6,
        isRoyalArena: true,
      }),
    ).toEqual({
      chapterBadge: 'Ải 6 · Chung Kết',
      mainTitle: 'Đấu Trường Hoàng Gia (Tổng Hợp)',
      stageNumberLabel: 'Ải 6',
    });
  });

  it('handles custom stages without colons or zero sortOrder gracefully', () => {
    expect(
      parseChapterHeading({
        title: 'Vocabulary Quest',
        sortOrder: 7,
        isRoyalArena: false,
      }),
    ).toEqual({
      chapterBadge: 'Chương 7',
      mainTitle: 'Vocabulary Quest',
      stageNumberLabel: 'Ải 7',
    });

    expect(
      parseChapterHeading({
        title: '  ',
        sortOrder: 0,
        isRoyalArena: false,
      }),
    ).toEqual({
      chapterBadge: 'Chương Khám Phá',
      mainTitle: 'Vương Quốc Tiếng Anh',
      stageNumberLabel: 'Ải Thử Thách',
    });
  });

  it('resolves bright adventure fantasy palettes and normalizes contextual loading feedback', () => {
    const academyTheme = resolveChapterTheme('school_meadow');
    expect(academyTheme.backdropSrc).toBe('/world/academy-entrance-bg.jpg');
    expect(academyTheme.skyBackdrop).toBe('#7EC8F8');

    const arenaTheme = resolveChapterTheme('royal_citadel');
    expect(arenaTheme.backdropSrc).toBe('/world/academy-entrance-bg.jpg');
    expect(arenaTheme.badgeBorder).toBe('#E5BD67');

    expect(normalizeLoadingFeedback()).toBe('Đang mở cổng ải Vương Quốc...');
    expect(normalizeLoadingFeedback('  Đang chuẩn bị ải... ')).toBe(
      'Đang chuẩn bị ải...',
    );
  });
});

