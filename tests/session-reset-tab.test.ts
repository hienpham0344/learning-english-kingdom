import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SessionResetTab } from '@/components/teacher/SessionResetTab';
import { TeacherHeader } from '@/components/teacher/TeacherPinGate';
import type { LeaderboardEntry, LeaderboardResponse, RoyalRankInfo } from '@/types/kingdom';

const MOCK_RANK: RoyalRankInfo = {
  id: 'knight',
  titleVi: 'Hiệp Sĩ',
  subtitleVi: 'Chiến binh dũng cảm',
  emoji: '⚔️',
  badgeBg: 'bg-amber-50',
  badgeBorder: 'border-amber-200',
  textColor: 'text-amber-900',
};

function makeEntry(position: number, displayName: string, totalScore: number): LeaderboardEntry {
  return {
    position,
    playerId: `player-${position}`,
    displayName,
    avatarId: 'knight-1',
    avatarUrl: '/sprites/knight-1.png',
    totalScore,
    stagesCleared: 1,
    rank: MOCK_RANK,
  };
}

function makeLeaderboard(
  entries: LeaderboardEntry[],
  sessionName = 'Đấu Trường Tiếng Anh 6',
): LeaderboardResponse {
  return {
    sessionId: '00000000-0000-0000-0000-000000000001',
    sessionName,
    updatedAt: '2026-12-17T01:00:00.000Z',
    entries,
  };
}

describe('SessionResetTab UX clarity', () => {
  it('renders a clean empty state without ambiguous reset buttons when no students have joined', () => {
    const html = renderToStaticMarkup(
      React.createElement(SessionResetTab, {
        leaderboard: makeLeaderboard([]),
        settings: null,
        isLoadingLeaderboard: false,
        onRefreshAll: async () => {},
        onNotify: () => {},
      }),
    );

    expect(html).toContain('Đấu Trường Tiếng Anh 6');
    expect(html).toContain('Cập nhật');
    expect(html).toContain('Chiếu Mã QR &amp; Bảng xếp hạng');
    expect(html).toContain('Chuyển sang lớp tiếp theo');
    expect(html).toContain('Bảng điểm đang trống');
    expect(html).not.toContain('Lưu trữ &amp; mở lượt thi mới từ 0');
    expect(html).not.toContain('Làm mới điểm');
    expect(html).not.toContain('Xóa điểm, chơi lại từ 0');
    expect(html).not.toContain('Đặt lại bảng điểm về 0');
  });

  it('formats scores with explicit "điểm" unit and exposes replay-from-zero when students exist', () => {
    const entries = [
      makeEntry(1, 'Ngọc Huyền', 9.5),
      makeEntry(2, 'hiển', 0),
      makeEntry(3, 'Hiệp Sĩ Nhí', 0),
      makeEntry(4, 'Minh Anh', 8.25),
      makeEntry(5, 'Gia Bảo', 7),
      makeEntry(6, 'Thảo Nhi', 5.5),
    ];

    const html = renderToStaticMarkup(
      React.createElement(SessionResetTab, {
        leaderboard: makeLeaderboard(entries),
        settings: null,
        isLoadingLeaderboard: false,
        onRefreshAll: async () => {},
        onNotify: () => {},
      }),
    );

    expect(html).toContain('6 học sinh đã tham gia');
    expect(html).toContain('Gia Bảo');
    expect(html).not.toContain('Thảo Nhi');
    expect(html).toContain('9,5 / 10 điểm');
    expect(html).toContain('0 / 10 điểm');
    expect(html).not.toContain('9,5đ');
    expect(html).not.toContain('>0đ<');
    expect(html).toContain('Lưu trữ &amp; mở lượt thi mới từ 0');
    expect(html).not.toContain('Xóa điểm, chơi lại từ 0');
    expect(html).toContain('Xem đầy đủ cả 6 học sinh');
  });

  it('renders TeacherHeader navigation without overflow-x-auto horizontal scrollbar wrapper', () => {
    const html = renderToStaticMarkup(
      React.createElement(TeacherHeader, {
        sessionName: 'Đấu Trường Tiếng Anh 6',
        navigation: React.createElement('nav', null, 'Lớp & Bảng điểm'),
      }),
    );

    expect(html).not.toContain('overflow-x-auto');
    expect(html).toContain('lg:grid-cols-[1fr_auto_1fr]');
  });
});
