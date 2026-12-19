import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROYAL_RANKS } from '@/lib/constants';
import { confirmArchive, resolveActiveClassroom, saveClassroomProfile } from '@/components/teacher/SessionResetTab';
import { ActiveSessionCard } from '@/components/teacher/archive/ActiveSessionCard';
import {
  ArchiveAndOpenClassCard, newClassProfile, SessionMetadataEditor,
} from '@/components/teacher/archive/ArchiveAndOpenClassCard';
import { ArchiveConfirmDialogs } from '@/components/teacher/archive/ArchiveConfirmDialogs';
import { ClassroomVaultSection, sessionListUrl } from '@/components/teacher/archive/ClassroomVaultSection';
import { HistoricalClassInspector, selectStudents } from '@/components/teacher/archive/HistoricalClassInspector';
import { mergeStudentStages, StudentStageBreakdown } from '@/components/teacher/archive/StudentStageBreakdown';
import {
  buildGradebookCsvFilename, downloadTextFile, escapeCsvCell, fetchGradebookExport,
  formatClassroomGradebookCsv, sanitizeCsvFormula, UTF8_BOM,
} from '@/components/teacher/archive/csv-export';
import type {
  ArchiveAction, ClassroomAuditAction, ClassroomProfile, ClassroomSessionDetailResponse,
  ClassroomSessionListResponse, ClassroomSessionSummary, HistoricalStudentGradebookRow,
} from '@/components/teacher/archive/types';

const noop = () => {};
const profile: ClassroomProfile = {
  name: 'Lớp 6A1 · Tiếng Anh', gradeLabel: 'Khối 6', semester: 'Học kỳ 1', schoolYear: '2026-2027',
  notes: 'Kiểm tra 15 phút',
};
const createdAt = '2026-11-12T01:15:00.000Z';
const updatedAt = '2026-11-13T02:30:00.000Z';
const archived: ClassroomSessionSummary = {
  ...profile, id: 'lớp/1', status: 'archived', isActive: false, createdAt, updatedAt, archivedAt: updatedAt,
  kpis: { playerCount: 1, avgScore: 8.75, topScore: 9.5, topPlayerName: 'Bảo Ngọc', stagesClearedTotal: 3 },
};
const active: ClassroomSessionSummary = {
  ...archived, id: 'active', name: 'Lớp 6A2', status: 'active', isActive: true, archivedAt: null,
};
const emptyClass: ClassroomSessionSummary = {
  ...archived, kpis: { playerCount: 0, avgScore: 0, topScore: 0, topPlayerName: null, stagesClearedTotal: 0 },
};
const vault: ClassroomSessionListResponse = {
  activeSessionId: active.id, activeSession: active, items: [archived, active], total: 21, page: 1, pageSize: 10,
  filterOptions: { schoolYears: ['2026-2027'], gradeLabels: ['Khối 6'] },
};
const student: HistoricalStudentGradebookRow = {
  playerId: 'player-1', position: 1, displayName: 'Bảo Ngọc', avatarId: 'knight-1', totalScore: 9.5,
  stagesCleared: 3, totalStars: 8, rank: ROYAL_RANKS.knight, updatedAt,
  stageBreakdown: [{
    stageId: 'gate', stageTitle: 'Cổng thành xưa', sortOrder: 1, monsterName: 'Người đá',
    monsterSprite: 'chalk-golem', isStageDeleted: true, bestScore: 8.5, stars: 2,
    attempts: 4, cleared: true, updatedAt,
  }],
};
const auditActions: ClassroomAuditAction[] = [
  'session.archive_and_create', 'session.archive_and_replay', 'session.reactivate',
  'session.metadata_update', 'session.export',
];
const detail: ClassroomSessionDetailResponse = {
  session: archived,
  stagesCatalog: [
    { stageId: 'gate', title: 'Cổng thành hiện tại', slug: 'gate', sortOrder: 1, monsterName: 'Rồng', monsterSprite: 'royal-boss', isStageDeleted: false },
    { stageId: 'forest', title: 'Rừng phép thuật', slug: 'forest', sortOrder: 2, monsterName: 'Slime', monsterSprite: 'friendly-slime', isStageDeleted: false },
  ],
  students: [student],
  auditLogs: auditActions.map((action, index) => ({
    action, id: String(index), sessionId: archived.id, relatedSessionId: active.id, relatedSessionName: active.name,
    actorType: 'teacher', reason: 'Chuyển tiết', metadata: {}, createdAt: updatedAt,
  })),
};
const dangerousCopy = [
  'Xóa điểm, chơi lại từ 0', 'Xác nhận xóa điểm', 'sẽ bị xóa', 'Đang xóa điểm',
  'Làm mới điểm', 'Đặt lại bảng điểm về 0', '1.230đ', '>0đ<', 'red-600',
];

function renderVault(overrides: Partial<ComponentProps<typeof ClassroomVaultSection>> = {}) {
  return renderToStaticMarkup(createElement(ClassroomVaultSection, {
    data: vault, query: {}, busy: false, loading: false, error: null, onQueryChange: noop,
    onView: noop, onExport: noop, onRetry: noop, ...overrides,
  }));
}

function renderInspector(overrides: Partial<ComponentProps<typeof HistoricalClassInspector>> = {}) {
  return renderToStaticMarkup(createElement(HistoricalClassInspector, {
    isOpen: true, detail, busy: false, onClose: noop, onSave: async () => true,
    onReactivate: noop, onExport: noop, onRetry: noop, ...overrides,
  }));
}

describe('ClassroomVaultSection', () => {
  it('renders the filters, KPI badges, two distinct leaderboard links and page controls', () => {
    const html = renderVault();
    for (const text of [
      'Kho lưu trữ lớp học &amp; Sổ điểm lịch sử', 'Tìm tên lớp, ghi chú, học sinh…', 'Tất cả',
      'Đã lưu trữ · Chỉ đọc', 'Đang mở cho học sinh', 'Tất cả năm học', 'Tất cả khối',
      'Mới nhất', 'Cũ nhất', 'Đông học sinh nhất', 'Điểm cao nhất', 'Trang 1 / 3', 'Trước', 'Sau',
      '1 học sinh', 'TB 8,75 · Cao nhất 9,5 / 10', 'Bảo Ngọc', '3 lượt vượt ải',
      'Tạo ', '12/11/2026', 'Lưu trữ ', '13/11/2026', 'Xem sổ điểm', 'Xuất CSV', 'Chiếu Bảng Vàng',
      'href="/leaderboard?sessionId=l%E1%BB%9Bp%2F1"', 'href="/leaderboard"', profile.notes!,
    ]) expect(html).toContain(text);
    for (const emoji of ['👥', '📊', '👑', '🏰', '🕒']) expect(html).not.toContain(emoji);
    for (const status of ['Tất cả', 'Đã lưu trữ', 'Đang mở']) expect(html).toContain(`>${status}</button>`);
  });

  it('distinguishes loading, retry, empty vault, and an empty search or filter', () => {
    const data = { ...vault, items: [], total: 0 };
    expect(renderVault({ loading: true, data: null })).toContain('Đang tải kho lưu trữ…');
    const error = renderVault({ error: 'Lỗi tải lớp', data: null });
    expect(error).toContain('Lỗi tải lớp');
    expect(error).toContain('Thử lại');
    expect(renderVault({ data })).toContain('Chưa có lớp lưu trữ nào');
    expect(renderVault({ data })).not.toContain('Xóa bộ lọc');
    for (const query of [{ q: 'không tồn tại' }, { status: 'archived' as const }, { gradeLabel: 'Khối 9' }]) {
      const html = renderVault({ data, query });
      expect(html).toContain('Không tìm thấy lớp phù hợp');
      expect(html).toContain('Xóa bộ lọc');
      expect(html).not.toContain('Chưa có lớp lưu trữ nào');
    }
  });

  it('disables CSV only for an empty class', () => {
    const html = renderVault({ data: { ...vault, items: [emptyClass] } });
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*title="Lớp chưa có học sinh tham gia để xuất CSV"[^>]*>.*?Xuất CSV<\/button>/);
    expect(renderVault()).not.toContain('Lớp chưa có học sinh tham gia để xuất CSV');
  });

  it('encodes search and filters, omits blank values and bounds the page size', () => {
    const url = new URL(sessionListUrl({
      q: '  Đạt & An ', gradeLabel: 'Khối 6', semester: 'Học kỳ 2', schoolYear: '2026-2027',
      status: 'archived', sort: 'students_desc', pageSize: 20, page: 2,
    }), 'https://example.test');
    expect(url.pathname).toBe('/api/teacher/sessions');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: 'Đạt & An', gradeLabel: 'Khối 6', semester: 'Học kỳ 2', schoolYear: '2026-2027',
      status: 'archived', sort: 'students_desc', pageSize: '20', page: '2',
    });
    expect(sessionListUrl({ q: ' ', gradeLabel: '', page: 0, pageSize: 30 }))
      .toBe('/api/teacher/sessions?status=all&sort=recent&page=1&pageSize=30');
  });

  it.each([
    [1, 1], [10, 10], [20, 20], [25, 25], [50, 50], [0, 1], [99, 50],
    [25.9, 25], [Number.NaN, 10], [Number.POSITIVE_INFINITY, 10], [undefined, 10],
  ])('normalizes pageSize %s to %s', (pageSize, expected) => {
    const url = new URL(sessionListUrl({ pageSize }), 'https://example.test');
    expect(url.searchParams.get('pageSize')).toBe(String(expected));
  });
});

describe('Active and next classroom cards', () => {
  it('uses the settings id until the leaderboard or vault identifies the active session', () => {
    const settings = { sessionId: 'from-settings', sessionName: 'Lớp 6A3' };
    const leaderboard = {
      sessionId: 'old', sessionName: 'Lớp cũ', updatedAt, entries: [{ ...student, avatarUrl: '' }],
    };
    expect(resolveActiveClassroom(null, null, settings)).toEqual({
      activeId: settings.sessionId, activeName: settings.sessionName, activePlayers: [],
    });
    expect(resolveActiveClassroom(undefined, leaderboard, settings).activeId).toBe('old');
    expect(resolveActiveClassroom(active, leaderboard, settings)).toEqual({
      activeId: active.id, activeName: active.name, activePlayers: [],
    });
  });

  it('keeps the class count and actions while the leaderboard is out of sync', () => {
    const html = renderToStaticMarkup(createElement(ActiveSessionCard, {
      profile, activePlayers: [], playerCount: 6, busy: false, isLoadingLeaderboard: false,
      onSave: async () => true, onRefresh: noop, onView: noop, onReplay: noop,
    }));
    expect(html).toContain('6 học sinh đã tham gia');
    expect(html).toContain('Xem đầy đủ cả 6 học sinh');
    expect(html).toContain('Lưu trữ &amp; mở lượt thi mới từ 0');
    expect(html).toContain('Bảng xếp hạng chưa đồng bộ');
    expect(html).not.toContain('Bảng điểm đang trống');
    expect(html).not.toContain('<ol');
  });

  it('shows the active cohort, quick presets, metadata editors and safe actions', () => {
    const current = renderToStaticMarkup(createElement(ActiveSessionCard, {
      profile, activePlayers: [{ ...student, avatarUrl: '' }], busy: false, isLoadingLeaderboard: false,
      onSave: async () => true, onRefresh: noop, onView: noop, onReplay: noop,
    }));
    for (const text of [
      'Đang mở cho học sinh', 'Cập nhật', profile.name, 'Khối 6', '2026-2027', 'Học kỳ 1', 'Kiểm tra 15 phút',
      '1 học sinh đã tham gia', '9,5 / 10 điểm', 'Hiệp Sĩ Hoàng Gia', 'Xem đầy đủ cả 1 học sinh',
      '/sprites/avatars/knight-1.png', '[image-rendering:pixelated]', 'Lưu trữ &amp; mở lượt thi mới từ 0',
    ]) expect(current).toContain(text);
    const next = renderToStaticMarkup(createElement(ArchiveAndOpenClassCard, { busy: false, onRequest: noop }));
    for (const text of [
      'Chuyển sang lớp tiếp theo', 'Lớp 6A1 · Tiết Tiếng Anh', 'Lớp 6A2 · Tiết Tiếng Anh',
      'Lớp 6A3 · Tiết Tiếng Anh', 'Ôn tập Giữa kỳ Khối 6', 'Tên lớp / tiết học mới', 'Khác',
      'Học kỳ 2', 'Ôn tập / Hè', 'Lưu trữ &amp; Mở lớp mới', 'required=""',
    ]) expect(next).toContain(text);
    const edit = renderToStaticMarkup(createElement(SessionMetadataEditor, {
      profile, busy: false, onSave: async () => true, onClose: noop,
    }));
    for (const html of [edit, next]) {
      for (const text of ['Tên lớp', 'Khối', 'Năm học', 'Học kỳ', 'Ghi chú hồ sơ', 'maxLength="24"', 'maxLength="500"']) {
        expect(html).toContain(text);
      }
    }
    for (const banned of dangerousCopy) expect(current + next + edit).not.toContain(banned);
  });

  it('uses the school calendar in Vietnam including the September rollover', () => {
    expect(newClassProfile(new Date('2026-08-31T17:00:00Z'))).toMatchObject({
      schoolYear: '2026-2027', gradeLabel: 'Khối 6', semester: 'Học kỳ 1',
    });
    expect(newClassProfile(new Date('2027-02-01T00:00:00Z'))).toMatchObject({ schoolYear: '2026-2027', semester: 'Học kỳ 2' });
    expect(newClassProfile(new Date('2027-06-01T00:00:00Z')).semester).toBe('Ôn tập / Hè');
  });
});

describe('ArchiveConfirmDialogs', () => {
  const cases: [ArchiveAction, string, string, string][] = [
    [{ mode: 'switch_and_archive', profile }, 'Lưu trữ &amp; Mở lớp mới', 'Ghi chú bàn giao / lý do', 'Mở lớp mới:'],
    [{ mode: 'replay_from_zero' }, 'Lưu trữ &amp; Thi đấu lượt mới', 'Ghi chú lượt thi', 'bắt đầu từ 0 điểm'],
    [{ mode: 'reactivate_session', target: archived }, 'Xác nhận kích hoạt lại', 'Lý do kích hoạt lại', '“Lớp 6A1 · Tiếng Anh” sẽ mở lại'],
  ];
  it.each(cases)('confirms %j with a preservation guarantee', (action, cta, label, summary) => {
    const html = renderToStaticMarkup(createElement(ArchiveConfirmDialogs, {
      action, activeSessionName: active.name, activePlayerCount: 26, busy: false, onClose: noop, onConfirm: noop,
    }));
    for (const text of [
      'role="dialog"', 'aria-modal="true"', 'aria-labelledby=', 'fixed inset-0 z-50',
      'Toàn bộ điểm số và lịch sử vượt ải của học sinh được lưu giữ nguyên vẹn trong Kho Lưu Trữ, không xóa bất kỳ dữ liệu nào.',
      'Lưu vào Kho Lưu Trữ (Chỉ đọc):', '“Lớp 6A2”', '(26 học sinh)', cta, label, summary, 'maxLength="300"',
    ]) expect(html).toContain(text);
    if (action.mode === 'switch_and_archive') {
      expect(html).toContain('“Lớp 6A1 · Tiếng Anh”');
      expect(html).toContain('2026-2027');
    }
    for (const banned of dangerousCopy) expect(html).not.toContain(banned);
  });
});

describe('HistoricalClassInspector and StudentStageBreakdown', () => {
  it('shows a sealed gradebook with an expanded student and all audit actions', () => {
    const html = renderInspector({ defaultExpandedPlayerIds: [student.playerId], defaultAuditOpen: true });
    for (const text of [
      'role="dialog"', 'aria-modal="true"', 'aria-labelledby=', 'Hồ sơ lưu trữ nguyên vẹn · Chỉ đọc',
      'Chỉnh sửa thông tin hồ sơ', 'Xuất sổ điểm CSV (Excel)', 'Xuất JSON', 'Chiếu Bảng Vàng lưu trữ',
      'href="/leaderboard?sessionId=l%E1%BB%9Bp%2F1"', 'Kích hoạt lại lớp học', 'Tổng học sinh',
      'Điểm trung bình', 'Điểm cao nhất', 'Tổng lượt vượt ải', 'Tìm học sinh trong lớp…',
      'Thứ hạng chuẩn', 'Điểm cao → thấp', 'Số ải vượt', 'Tổng sao', 'Tên A → Z',
      'aria-expanded="true"', '#1', 'Bảo Ngọc', '/sprites/avatars/knight-1.png', 'Hiệp Sĩ Hoàng Gia',
      '3 ải', '<span>8</span>', '9,5 / 10 điểm', 'Cổng thành xưa',
      '/world/monsters/chalk-golem.png', '[image-rendering:pixelated]', 'Ải đã ngừng phát hành',
      '8,5 / 10 điểm', '★★☆', '2/3 ★', '4 lượt thử', 'Đã vượt ải', '13/11/2026', 'Rừng phép thuật',
      '0 / 10 điểm', '☆☆☆', '0 lượt thử', 'Chưa qua ải', 'Nhật ký kiểm toán lớp học', 'Lớp liên quan: Lớp 6A2',
      'Chuyển tiết', 'Lưu trữ và mở lớp mới', 'Lưu trữ và mở lượt thi mới từ 0', 'Cập nhật thông tin hồ sơ',
      'Xuất sổ điểm</span>', 'Kích hoạt lại lớp học</span>',
    ]) expect(html).toContain(text);
    expect(html).not.toContain('Cổng thành hiện tại');
    expect(html).not.toContain('/world/monsters/royal-boss.png');
  });

  it('uses live actions for an active class, hides collapsed data and handles an empty class', () => {
    const current = renderInspector({ detail: { ...detail, session: active } });
    expect(current).toContain('Ca học đang mở trực tiếp cho học sinh');
    expect(current).toContain('href="/leaderboard"');
    expect(current).not.toContain('Kích hoạt lại lớp học');
    expect(current).not.toContain('Cổng thành xưa');
    expect(current).not.toContain('Chuyển tiết');
    const empty = renderInspector({ detail: { ...detail, session: emptyClass, students: [] } });
    expect(empty).toContain('Lớp học này chưa ghi nhận học sinh tham gia');
    expect(empty).toMatch(/disabled="" title="Lớp chưa có học sinh tham gia để xuất CSV">Xuất sổ điểm CSV \(Excel\)/);
    expect(renderInspector({ isOpen: false })).toBe('');
    expect(renderInspector({ detail: null })).toContain('Đang tải sổ điểm…');
    expect(renderInspector({ detail: null, error: 'Lỗi mạng' })).toContain('Thử lại');
  });

  it('merges snapshot-only, catalog-only and overlapping stages by snapshot order without duplication', () => {
    const lost = { ...student.stageBreakdown[0], stageId: 'extra', stageTitle: 'Ải cũ', sortOrder: 0, stars: 3 };
    const props = { stagesCatalog: detail.stagesCatalog, stageBreakdown: [...student.stageBreakdown, lost] };
    const cells = mergeStudentStages(props);
    expect(cells.map(cell => cell.stageTitle)).toEqual(['Ải cũ', 'Cổng thành xưa', 'Rừng phép thuật']);
    expect(cells[2]).toMatchObject({ attempts: 0, bestScore: 0, cleared: false, updatedAt: null });
    const html = renderToStaticMarkup(createElement(StudentStageBreakdown, props));
    expect(html).toContain('★★★');
    expect(html).toContain('3/3 ★');
  });

  it('sorts per metric without changing ranks or the original student order', () => {
    const second = {
      ...student, playerId: '2', displayName: 'An', position: 2, totalScore: 1250, stagesCleared: 2, totalStars: 9,
    };
    const input = [second, student];
    expect(selectStudents(input, '  BẢO ', 'position')).toEqual([student]);
    expect(selectStudents(input, '', 'position')).toEqual([student, second]);
    expect(selectStudents(input, '', 'score')[0]).toBe(second);
    expect(selectStudents(input, '', 'stages')[0]).toBe(student);
    expect(selectStudents(input, '', 'stars')[0]).toBe(second);
    expect(selectStudents(input, '', 'name')[0]).toBe(second);
    expect(input).toEqual([second, student]);
  });
});

describe('Gradebook CSV', () => {
  it.each(['=', '+', '-', '@', '\t', '\r'])('neutralizes spreadsheet formulas starting with %j', prefix => {
    const raw = prefix + 'SUM(A1)';
    expect(sanitizeCsvFormula(raw)).toBe("'" + raw);
    expect(escapeCsvCell(raw)).toBe(prefix === '\r' ? `"'${raw}"` : "'" + raw);
  });

  it('quotes commas, double quotes and line breaks after sanitization', () => {
    expect(escapeCsvCell('Ngọc, "Ánh"\nLớp 6')).toBe('"Ngọc, ""Ánh""\nLớp 6"');
    expect(escapeCsvCell('=SUM(1,2)')).toBe('"\'=SUM(1,2)"');
    expect([null, undefined, 0, true, false, 'Bảo Ngọc'].map(escapeCsvCell)).toEqual(['', '', '0', 'true', 'false', 'Bảo Ngọc']);
  });

  it('keeps Vietnamese metadata, catalog order, absent cells, zeros, and uncatalogued historical columns', () => {
    const extra = { ...student.stageBreakdown[0], stageId: 'extra', stageTitle: 'Ải phụ', bestScore: 0, stars: 0, attempts: 1 };
    const csv = formatClassroomGradebookCsv({
      ...detail, session: { ...archived, notes: 'Lớp "A",\nTiết 2' },
      students: [{ ...student, displayName: '=Ngọc', stageBreakdown: [extra, ...student.stageBreakdown] }],
    });
    expect(UTF8_BOM).toBe('\uFEFF');
    expect(csv.startsWith('\uFEFFTên lớp,Lớp 6A1 · Tiếng Anh\r\n')).toBe(true);
    for (const row of [
      'Trạng thái,Đã lưu trữ', 'Khối,Khối 6', 'Học kỳ,Học kỳ 1', 'Năm học,2026-2027',
      'Ghi chú,"Lớp ""A"",\nTiết 2"', `Ngày tạo,${createdAt}`, `Ngày lưu trữ,${updatedAt}`,
      'Sĩ số,1', 'Điểm trung bình,8.75', 'Điểm cao nhất,9.5',
    ]) expect(csv).toContain(`${row}\r\n`);
    const columns = ['Cổng thành hiện tại', 'Rừng phép thuật', 'Ải phụ'].flatMap(title =>
      [`[${title}] Điểm cao nhất`, `[${title}] Sao`, `[${title}] Số lượt`]);
    expect(csv).toContain(`\r\n\r\nHạng,Học sinh,Danh hiệu,Điểm TB (thang 10),Số ải đã vượt,Tổng sao,Cập nhật cuối,${columns.join(',')}\r\n`);
    expect(csv).toContain(`1,'=Ngọc,Hiệp Sĩ Hoàng Gia,9.5,3,8,${updatedAt},8.5,2,4,,,,0,0,1`);
  });

  it('slugifies Vietnamese filenames and guards the browser helper during SSR', () => {
    expect(buildGradebookCsvFilename('Đấu Trường – Lớp 6A1!', createdAt)).toBe('so-diem-dau-truong-lop-6a1-20261112.csv');
    expect(buildGradebookCsvFilename(' ☆ ', '2026-12-18')).toBe('so-diem-lop-hoc-20261218.csv');
    expect(() => downloadTextFile('sổ điểm', 'test.csv')).not.toThrow();
  });
});

describe('Teacher archive API wiring', () => {
  afterEach(() => vi.unstubAllGlobals());

  function mockApi(...responses: Response[]) {
    const fetchMock = vi.fn<typeof fetch>();
    for (const response of responses) fetchMock.mockResolvedValueOnce(response);
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  const pending = { activeId: active.id, activeName: active.name, playerCount: 1 };

  it('verifies the active class before replay and carries its complete cohort forward', async () => {
    const api = mockApi(Response.json(vault), Response.json({ sessionName: active.name }));
    await confirmArchive({ ...pending, action: { mode: 'replay_from_zero' } }, '  Lượt thứ hai  ');
    expect(api.mock.calls[0][0]).toContain('/api/teacher/sessions?status=active');
    expect(api.mock.calls[1][0]).toBe('/api/teacher/reset-leaderboard');
    expect(api.mock.calls[1][1]?.method).toBe('POST');
    expect(JSON.parse(String(api.mock.calls[1][1]?.body))).toEqual({
      mode: 'clear_current', gradeLabel: active.gradeLabel, semester: active.semester,
      schoolYear: active.schoolYear, notes: active.notes, reason: 'Lượt thứ hai',
    });
  });

  it('never posts a replay to a legacy backend or after another teacher has switched classes', async () => {
    const api = mockApi(new Response(null, { status: 404 }), Response.json(vault));
    const action = { mode: 'replay_from_zero' } as const;
    await expect(confirmArchive({ ...pending, action }, null)).rejects.toThrow('Không thể tải kho lưu trữ');
    await expect(confirmArchive({ ...pending, action, activeId: 'other' }, null)).rejects.toThrow('đã thay đổi');
    expect(api).toHaveBeenCalledTimes(2);
    for (const [url] of api.mock.calls) expect(url).not.toContain('reset-leaderboard');
  });

  it('uses the same trimmed name on both new_session fields and posts reactivation reasons to the encoded id', async () => {
    const api = mockApi(Response.json(vault), Response.json({ sessionName: profile.name }),
      Response.json(vault), Response.json({ session: archived }));
    await confirmArchive({ ...pending, action: { mode: 'switch_and_archive', profile: { ...profile, name: ` ${profile.name} ` } } }, ' ');
    expect(JSON.parse(String(api.mock.calls[1][1]?.body))).toEqual({
      mode: 'new_session', ...profile, newSessionName: profile.name, reason: null,
    });
    await confirmArchive({ ...pending, action: { mode: 'reactivate_session', target: archived } }, '  Học tiếp ');
    expect(api.mock.calls[3][0]).toBe('/api/teacher/sessions/l%E1%BB%9Bp%2F1/activate');
    expect(api.mock.calls[3][1]?.method).toBe('POST');
    expect(JSON.parse(String(api.mock.calls[3][1]?.body))).toEqual({ reason: 'Học tiếp' });
  });

  it('patches only cohort fields and accepts either response shape', async () => {
    const api = mockApi(Response.json(archived), Response.json({ session: archived }));
    for (let index = 0; index < 2; index++) {
      expect(await saveClassroomProfile(archived.id, profile, false)).toEqual(archived);
      expect(api.mock.calls[index][0]).toBe('/api/teacher/sessions/l%E1%BB%9Bp%2F1');
      expect(api.mock.calls[index][1]?.method).toBe('PATCH');
      expect(JSON.parse(String(api.mock.calls[index][1]?.body))).toEqual(profile);
    }
  });

  it('omits unknown cohort values for an unloaded class but sends explicit clears for a loaded class', async () => {
    const api = mockApi(Response.json(active), Response.json(active), Response.json(active));
    const draft = { name: '  Lớp 6A2  ', schoolYear: null, semester: null, gradeLabel: null, notes: null };
    await saveClassroomProfile(active.id, draft, true);
    await saveClassroomProfile(active.id, { ...draft, notes: '  ', semester: 'Học kỳ 2' }, true);
    await saveClassroomProfile(active.id, draft, false);
    expect(api.mock.calls.map(([, options]) => JSON.parse(String(options?.body)))).toEqual([
      { name: 'Lớp 6A2' },
      { name: 'Lớp 6A2', semester: 'Học kỳ 2' },
      { name: 'Lớp 6A2', schoolYear: null, semester: null, gradeLabel: null, notes: null },
    ]);
  });

  it('never renames through settings on a 404 for the loaded active session', async () => {
    const api = mockApi(Response.json({ error: 'Không tìm thấy lớp' }, { status: 404 }));
    await expect(saveClassroomProfile(active.id, profile, false)).rejects.toThrow('Không tìm thấy lớp');
    expect(api).toHaveBeenCalledTimes(1);
    expect(api.mock.calls[0][0]).toBe('/api/teacher/sessions/active');
  });

  it('falls back to name-only settings only for an absent id or an unloaded active card 404', async () => {
    const api = mockApi(new Response(null, { status: 404 }), Response.json({}), Response.json({}),
      new Response(null, { status: 404 }), Response.json({ error: 'Bị từ chối' }, { status: 403 }));
    expect(await saveClassroomProfile(active.id, profile, true)).toBeNull();
    expect(await saveClassroomProfile(undefined, profile, true)).toBeNull();
    for (const index of [1, 2]) {
      expect(api.mock.calls[index][0]).toBe('/api/teacher/settings');
      expect(api.mock.calls[index][1]?.method).toBe('PATCH');
      expect(JSON.parse(String(api.mock.calls[index][1]?.body))).toEqual({ sessionName: profile.name });
    }
    await expect(saveClassroomProfile(archived.id, profile, false)).rejects.toThrow('Không thể cập nhật');
    await expect(saveClassroomProfile(active.id, profile, true)).rejects.toThrow('Bị từ chối');
    expect(api).toHaveBeenCalledTimes(5);
  });

  it('prefers attachment names and preserves the actual server bytes for CSV and JSON', async () => {
    const api = mockApi(
      new Response('\uFEFFHọc sinh', { headers: { 'Content-Disposition': "attachment; filename=book.csv; filename*=UTF-8''L%E1%BB%9Bp.csv" } }),
      new Response('{"students":[]}', { headers: { 'Content-Disposition': "attachment; filename*=UTF-8''S%E1%BB%95%20%C4%91i%E1%BB%83m.json" } }),
      new Response('{}', { headers: { 'Content-Disposition': 'attachment; filename="Report 1.json"' } }),
    );
    const csv = await fetchGradebookExport(archived, 'csv', detail);
    expect(api.mock.calls[0][0]).toBe('/api/teacher/sessions/l%E1%BB%9Bp%2F1/export?format=csv');
    expect(csv.filename).toBe('Lớp.csv');
    expect(csv.local).toBe(false);
    expect(new Uint8Array(await csv.blob.arrayBuffer()).slice(0, 3)).toEqual(new Uint8Array([239, 187, 191]));
    const json = await fetchGradebookExport(archived, 'json', detail);
    expect(api.mock.calls[1][0]).toBe('/api/teacher/sessions/l%E1%BB%9Bp%2F1/export?format=json');
    expect(json.filename).toBe('Sổ điểm.json');
    expect(await json.blob.text()).toBe('{"students":[]}');
    expect((await fetchGradebookExport(archived, 'json')).filename).toBe('Report 1.json');
  });

  it.each([400, 401, 403, 409, 429])('rejects HTTP %i without a local CSV even for a matching class', async status => {
    const error = `Không thể xuất: ${status}`;
    mockApi(Response.json({ error }, { status }));
    await expect(fetchGradebookExport(archived, 'csv', detail)).rejects.toThrow(error);
  });

  it('falls back on a server failure but propagates attachment read failures', async () => {
    const unreadable = new Response('csv');
    await unreadable.text();
    mockApi(new Response(null, { status: 500 }), unreadable);
    expect((await fetchGradebookExport(archived, 'csv', detail)).local).toBe(true);
    await expect(fetchGradebookExport(archived, 'csv', detail)).rejects.toThrow();
  });

  it('only falls back to a loaded CSV for the exact same class, including network failures', async () => {
    const api = mockApi(...Array.from({ length: 4 }, () => new Response(null, { status: 404 })));
    const local = await fetchGradebookExport(archived, 'csv', detail);
    expect(local.local).toBe(true);
    expect(local.filename).toMatch(/^so-diem-lop-6a1-tieng-anh-\d{8}\.csv$/);
    expect(await local.blob.text()).toContain('Bảo Ngọc');
    await expect(fetchGradebookExport(archived, 'json', detail)).rejects.toThrow();
    await expect(fetchGradebookExport(active, 'csv', detail)).rejects.toThrow();
    await expect(fetchGradebookExport(archived, 'csv')).rejects.toThrow();
    api.mockRejectedValueOnce(new TypeError('offline'));
    expect((await fetchGradebookExport(archived, 'csv', detail)).local).toBe(true);
  });
});
