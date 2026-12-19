import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LeaderboardPage from '@/app/leaderboard/page';
import { GameNavigationHUD } from '@/components/leaderboard/GameNavigationHUD';
import {
  RoyalLeaderboard,
  buildLeaderboardApiUrl,
  formatArchivedTimestampVi,
  normalizeArchiveSessionId,
  requestLeaderboard,
  resolveHighlightedPlayerId,
  shouldEnableLeaderboardPolling,
  type ArchiveAwareLeaderboardResponse,
  type RoyalLeaderboardProps,
} from '@/components/leaderboard/RoyalLeaderboard';
import { DEFAULT_SESSION_NAME, resolveRoyalRank } from '@/lib/constants';

const liveData: ArchiveAwareLeaderboardResponse = {
  sessionId: '00000000-0000-0000-0000-000000000001',
  sessionName: 'Tiếng Anh lớp 6A',
  updatedAt: '2026-12-17T09:20:00.000Z',
  entries: [1, 2, 3, 4].map((position) => {
    const totalScore = 1000 - position * 100;
    return {
      position,
      playerId: `player-${position}`,
      displayName: `Hiệp sĩ ${position}`,
      avatarId: 'knight-1',
      avatarUrl: '/sprites/avatars/knight-1.png',
      totalScore,
      stagesCleared: 1,
      rank: resolveRoyalRank(totalScore, position),
    };
  }),
};
const archivedData: ArchiveAwareLeaderboardResponse = {
  ...liveData,
  sessionId: '00000000-0000-0000-0000-000000000099',
  sessionName: 'Lớp 6B · Ôn tập cuối kỳ',
  sessionStatus: 'archived',
  archivedAt: '2026-12-17T09:30:00.000Z',
  cohort: { gradeLabel: ' Khối 6 ', semester: ' Học kỳ 1 ', schoolYear: ' 2026-2027 ' },
};
const sealHeading = '📜 BẢNG VÀNG LƯU TRỮ · ĐÃ KHÉP LẠI';
const liveLink = /<a\b[^>]*href="\/leaderboard"[^>]*>Xem ca học đang diễn ra →<\/a>/;
const livePlayer = { id: 'player-4', sessionId: liveData.sessionId };

function renderBoard(props: RoyalLeaderboardProps = {}) {
  return renderToStaticMarkup(React.createElement(RoyalLeaderboard, props));
}

function expectNoLiveControls(html: string) {
  expect(html).not.toContain('Mã QR Lớp');
  expect(html).not.toContain('Tự động cập nhật');
  expect(html).not.toContain('Làm mới bảng xếp hạng ngay');
  expect(html).not.toContain('Tự động (3s)');
  expect(html).not.toContain('Tắt cập nhật tự động');
  expect(html).not.toContain('Bật cập nhật tự động');
  expect(html).not.toContain('Làm mới bảng vàng');
  expect(html).not.toContain('<select');
}

function expectNoHighlight(html: string) {
  expect(html).not.toContain('id="current-player"');
  expect(html).not.toContain('Hạng của em');
  expect(html).not.toContain('>Em<');
  expect(html).not.toContain('>Bạn<');
}

beforeEach(() => {
  // Vitest uses the classic JSX runtime for the existing Royal Hall components.
  vi.stubGlobal('React', React);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LeaderboardPage and archive session IDs', () => {
  it('defaults to the live leaderboard without searchParams', async () => {
    const page = await LeaderboardPage({});
    expect(page.type).toBe(RoyalLeaderboard);
    expect(page.props.archiveSessionId).toBeUndefined();
  });

  it.each([
    { sessionId: undefined, expected: undefined },
    { sessionId: '   ', expected: undefined },
    { sessionId: [], expected: undefined },
    { sessionId: ['  ', 'second'], expected: undefined },
    { sessionId: ` ${archivedData.sessionId} `, expected: archivedData.sessionId },
    { sessionId: [' first ', 'second'], expected: 'first' },
  ])('normalizes $sessionId consistently on the server and client', async ({ sessionId, expected }) => {
    const page = await LeaderboardPage({ searchParams: Promise.resolve({ sessionId }) });
    expect(page.props.archiveSessionId).toBe(expected);
    expect(normalizeArchiveSessionId(sessionId)).toBe(expected);
  });

  it('builds a single encoded query parameter only for a nonempty ID', () => {
    expect(buildLeaderboardApiUrl()).toBe('/api/leaderboard');
    expect(buildLeaderboardApiUrl('  ')).toBe('/api/leaderboard');
    expect(buildLeaderboardApiUrl(' a/b?x=1 &y=# ')).toBe(
      '/api/leaderboard?sessionId=a%2Fb%3Fx%3D1%20%26y%3D%23',
    );
  });
});

describe('live leaderboard', () => {
  it('keeps live controls available during the default initial load', () => {
    const html = renderBoard({ archiveSessionId: '   ' });
    expect(html).toContain('Đang mở sổ vàng');
    expect(html).toContain('Mã QR Lớp');
    expect(html).toContain('Tự động cập nhật');
  });

  it('preserves the live HUD and highlights the matching student in the roster', () => {
    const html = renderBoard({ initialData: liveData, initialCurrentPlayer: livePlayer });
    expect(html).toContain('title="Mã QR Lớp"');
    expect(html).toContain('Tự động cập nhật');
    expect(html).toContain('3 giây/lần');
    expect(html).toContain('Làm mới bảng xếp hạng ngay');
    expect(html).not.toContain(sealHeading);
    expect(html).not.toContain('<select');
    expect(html).toContain('id="current-player"');
    expect(html).toContain('Hạng của em');
    expect(html).toContain('>Em<');
  });

  it('does not mark a player with the same ID from another session', () => {
    expectNoHighlight(renderBoard({
      initialData: liveData,
      initialCurrentPlayer: { ...livePlayer, sessionId: archivedData.sessionId },
    }));
  });

  it('keeps QR prompts in live empty and podium-only states', () => {
    const empty = renderBoard({ initialData: { ...liveData, entries: [] } });
    expect(empty).toContain('Quét mã QR lớp học');
    expect(empty).toContain('Hiện mã QR vào lớp');
    const podium = renderBoard({ initialData: { ...liveData, entries: liveData.entries.slice(0, 2) } });
    expect(podium).toContain('Mời thêm hiệp sĩ tham gia ca học');
  });

  it('hides controls while looking up a session and restores them for an active result', () => {
    const archiveSessionId = liveData.sessionId;
    const pending = renderBoard({ archiveSessionId });
    expect(pending).toContain('Đang mở sổ vàng');
    expectNoLiveControls(pending);
    const active = renderBoard({
      archiveSessionId,
      initialData: { ...liveData, sessionStatus: 'active' },
      initialCurrentPlayer: { id: 'player-1', sessionId: archiveSessionId },
    });
    expect(active).toContain('Mã QR Lớp');
    expect(active).toContain('Tự động cập nhật');
    expect(active).toContain('id="current-player"');
    expect(active).not.toContain(sealHeading);
  });
});

describe('archived leaderboard', () => {
  it('frames the session, trimmed cohort and Vietnam time in the archive seal', () => {
    const html = renderBoard({ archiveSessionId: archivedData.sessionId, initialData: archivedData });
    const seal = html.match(/<main[^>]*>(<section[\s\S]*?<\/section>)/)?.[1] ?? '';
    expect(seal).toContain(sealHeading);
    expect(seal).toContain(archivedData.sessionName);
    expect(seal).toContain('>Khối 6<');
    expect(seal).toContain('>Học kỳ 1<');
    expect(seal).toContain('>Năm học 2026-2027<');
    expect(seal).toContain('Lưu trữ: 17/12/2026, 16:30');
    expect(seal).toMatch(liveLink);
    expect(seal).toContain('rounded-[2px] border-2 border-[#C5A36A] bg-[#1D263C]');
    expect(seal).toContain('inset 2px 2px 0');
    expect(seal).toContain('0 0 0 2px #0D1322, 0 4px 0 #090E1A');
    expect(seal).not.toMatch(/backdrop-blur|rounded-full/);
    expect(html).toContain('Về Vương Quốc');
    expect(html).toContain('Cổng Giáo Viên');
    expect(html).toContain('Bảng Vàng Hoàng Gia');
  });

  it.each([4, 2, 0])('keeps %i archived entries read-only, including for a matching player', (count) => {
    const html = renderBoard({
      archiveSessionId: archivedData.sessionId,
      initialData: { ...archivedData, entries: archivedData.entries.slice(0, count) },
      initialCurrentPlayer: { id: count === 4 ? 'player-4' : 'player-1', sessionId: archivedData.sessionId },
    });
    expect(html).toContain(sealHeading);
    expect(html).toMatch(liveLink);
    expectNoLiveControls(html);
    expectNoHighlight(html);
    expect(html).not.toContain('Quét mã QR');
    expect(html).not.toContain('Mời thêm hiệp sĩ');
    if (count === 0) {
      expect(html).toContain('Ca học lưu trữ chưa ghi nhận điểm số');
      expect(html).not.toMatch(/mã QR/i);
    } else if (count === 2) {
      expect(html).toContain('toàn bộ danh sách hiệp sĩ khi ca học khép lại');
    } else {
      expect(html).toContain('Hiệp sĩ 4');
    }
  });

  it('omits empty chips and invalid timestamps', () => {
    const html = renderBoard({
      archiveSessionId: archivedData.sessionId,
      initialData: {
        ...archivedData,
        cohort: { gradeLabel: null, semester: '  ', schoolYear: '' },
        archivedAt: 'invalid',
      },
    });
    const seal = html.match(/<main[^>]*>(<section[\s\S]*?<\/section>)/)?.[1] ?? '';
    expect(seal).toContain(sealHeading);
    expect(seal).not.toContain('<ul');
    expect(seal).not.toContain('Lưu trữ:');
  });
});

describe('session lookup', () => {
  it.each([
    { status: 400, body: 'invalid JSON', message: 'Mã hồ sơ Bảng Vàng lưu trữ không hợp lệ.' },
    { status: 404, body: '{"error":"internal detail"}', message: 'Không tìm thấy hồ sơ Bảng Vàng lưu trữ cho ca học này.' },
  ])('shows a safe, terminal $status error with a link back to the live class', async ({ status, body, message }) => {
    const archiveSessionId = status === 400 ? 'bad uuid' : archivedData.sessionId;
    const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await requestLeaderboard(archiveSessionId);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      `/api/leaderboard?sessionId=${encodeURIComponent(archiveSessionId)}`,
      expect.objectContaining({ cache: 'no-store' }),
    );
    expect(result).toEqual({ status, message });
    if (!('status' in result)) throw new Error('Expected an archive lookup error');
    const html = renderBoard({ archiveSessionId, initialArchiveError: result });
    expect(html).toContain('role="alert"');
    expect(html).toContain('border-2 border-[#C5A36A]');
    expect(html).toContain(message);
    expect(html).toMatch(liveLink);
    expect(html).not.toContain(DEFAULT_SESSION_NAME);
    expect(html).not.toContain('Kết nối lại');
    expect(html).not.toContain('internal detail');
    expectNoLiveControls(html);
  });

  it('rejects a payload from the wrong class when an endpoint ignores the query', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(liveData)));
    await expect(requestLeaderboard(archivedData.sessionId)).rejects.toThrow('session mismatch');
  });

  it('keeps transport failures retryable instead of treating them as missing archives', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    await expect(requestLeaderboard(archivedData.sessionId)).rejects.toThrow('HTTP 503');
  });

  it('loads live and archived responses from their respective endpoints', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json(liveData))
      .mockResolvedValueOnce(Response.json(archivedData));
    vi.stubGlobal('fetch', fetchMock);
    await expect(requestLeaderboard()).resolves.toEqual(liveData);
    await expect(requestLeaderboard(` ${archivedData.sessionId} `)).resolves.toEqual(archivedData);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/leaderboard',
      `/api/leaderboard?sessionId=${archivedData.sessionId}`,
    ]);
  });
});

describe('polling, highlights and Vietnam time', () => {
  it('only polls when live, resolved, valid and enabled', () => {
    const live = {
      autoUpdateEnabled: true,
      isArchivedSession: false,
      hasArchiveError: false,
      isPendingSessionLookup: false,
    };
    expect(shouldEnableLeaderboardPolling(live)).toBe(true);
    expect(shouldEnableLeaderboardPolling({ ...live, autoUpdateEnabled: false })).toBe(false);
    expect(shouldEnableLeaderboardPolling({ ...live, isArchivedSession: true })).toBe(false);
    expect(shouldEnableLeaderboardPolling({ ...live, hasArchiveError: true })).toBe(false);
    expect(shouldEnableLeaderboardPolling({ ...live, isPendingSessionLookup: true })).toBe(false);
  });

  it('requires a known player and matching live session to highlight a row', () => {
    const live = { player: livePlayer, leaderboardSessionId: liveData.sessionId, isArchived: false };
    expect(resolveHighlightedPlayerId(live)).toBe('player-4');
    expect(resolveHighlightedPlayerId({ ...live, player: null })).toBeNull();
    expect(resolveHighlightedPlayerId({ ...live, leaderboardSessionId: null })).toBeNull();
    expect(resolveHighlightedPlayerId({ ...live, leaderboardSessionId: archivedData.sessionId })).toBeNull();
    expect(resolveHighlightedPlayerId({ ...live, isArchived: true })).toBeNull();
  });

  it('formats timestamps in Ho Chi Minh City, including the next calendar day', () => {
    expect(formatArchivedTimestampVi(archivedData.archivedAt)).toBe('17/12/2026, 16:30');
    expect(formatArchivedTimestampVi('2026-12-31T18:05:00Z')).toBe('01/01/2027, 01:05');
    expect(formatArchivedTimestampVi('bad date')).toBeNull();
    expect(formatArchivedTimestampVi(null)).toBeNull();
    expect(formatArchivedTimestampVi()).toBeNull();
  });
});

describe('GameNavigationHUD', () => {
  it('can hide QR and live controls independently or both for an archive', () => {
    const props = {
      sessionName: liveData.sessionName,
      isLoading: false,
      autoUpdateEnabled: true,
      isRefreshing: false,
      pollError: null,
      lastFetchedTime: '',
      onOpenQr: vi.fn(),
      onGoKingdom: vi.fn(),
      onGoTeacher: vi.fn(),
      onToggleAutoUpdate: vi.fn(),
      onManualRefresh: vi.fn(),
    };
    const renderHud = (flags: Partial<React.ComponentProps<typeof GameNavigationHUD>>) =>
      renderToStaticMarkup(React.createElement(GameNavigationHUD, { ...props, ...flags }));
    const noQr = renderHud({ hideQrButton: true });
    expect(noQr).not.toContain('Mã QR Lớp');
    expect(noQr).toContain('Tự động cập nhật');
    const noLive = renderHud({ hideLiveControls: true });
    expect(noLive).toContain('Mã QR Lớp');
    expect(noLive).not.toContain('Tự động cập nhật');
    expectNoLiveControls(renderHud({ isArchivedView: true }));
  });
});
