import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROYAL_RANKS } from '@/lib/constants';
import type {
  RoomLeaderboardEntry,
  SavedRoomPreset,
  StageGameRoomDetail,
  StageGameRoomSummary,
} from '@/types/game-room';
import type { QuestionItem } from '@/types/kingdom';
import type { TeacherStageWithQuestions } from '@/components/teacher/types';
import { StageQuestionManager } from '@/components/teacher/questions/StageQuestionManager';
import { QuestionBankImportTab } from '@/components/teacher/QuestionBankImportTab';
import { LaunchStageQrModal } from '@/components/teacher/rooms/LaunchStageQrModal';
import { ParallelRoomsBar } from '@/components/teacher/rooms/ParallelRoomsBar';
import {
  buildCreateRoomPayload,
  buildDefaultPresetName,
  buildFullRoomJoinUrl,
  countRoomsByStatus,
  createTeacherStageRoom,
  deleteTeacherRoomPreset,
  duplicateTeacherStage,
  fetchLiveRoomScoreboard,
  fetchTeacherRooms,
  filterParallelRooms,
  formatRoomTopPlayerSummary,
  generateRoomQrDataUrl,
  mergeQuickClassNames,
  resolveRoomJoinPath,
  teacherRoomsListUrl,
  toRoomDetailPreview,
  updateTeacherStageRoom,
} from '@/components/teacher/rooms/room-helpers';

const noop = () => {};
const asyncNoop = async () => {};

const sampleQuestion: QuestionItem = {
  id: 'q-1',
  stageId: 'unit-1-part-1',
  questionType: 'multiple_choice',
  prompt: 'Duy usually ______ to school with his best friend.',
  options: ['walk', 'walks', 'walking', 'to walk'],
  correctAnswer: 'walks',
  acceptedAnswers: [],
  explanationVi: 'Chủ ngữ ngôi thứ 3 số ít đi với usually dùng walks.',
  points: 100,
};

const stagePart1: TeacherStageWithQuestions = {
  id: 'unit-1-part-1',
  slug: 'unit-1-part-1',
  title: 'Unit 1 · Phần 1 — Từ vựng trường học',
  description: '10 câu khởi động đầu giờ',
  sortOrder: 1,
  monsterName: 'Người Đá Phấn Trắng',
  monsterSprite: 'chalk-golem',
  monsterSpriteUrl: '/world/monsters/chalk-golem.png',
  isRoyalArena: false,
  isPublished: true,
  questionCount: 1,
  bestScore: 0,
  stars: 0,
  cleared: false,
  questions: [sampleQuestion],
};

const emptyStage: TeacherStageWithQuestions = {
  ...stagePart1,
  id: 'unit-2-empty',
  slug: 'unit-2-empty',
  title: 'Unit 2 · Phần nháp trống',
  questionCount: 0,
  questions: [],
};

const royalArenaStage: TeacherStageWithQuestions = {
  ...stagePart1,
  id: 'royal-arena-boss',
  slug: 'royal-arena-boss',
  title: 'Đấu Trường Hoàng Gia',
  isRoyalArena: true,
  questionCount: 12,
  questions: [],
};

const openRoom6A1: StageGameRoomSummary = {
  id: 'room-6a1',
  roomCode: 'K6A1X9',
  title: 'Lớp 6A1 · Unit 1 Phần 1',
  stageId: stagePart1.id,
  stageSlug: stagePart1.slug,
  stageTitle: stagePart1.title,
  monsterName: stagePart1.monsterName,
  monsterSprite: stagePart1.monsterSprite,
  monsterSpriteUrl: stagePart1.monsterSpriteUrl,
  isRoyalArena: false,
  questionCount: 10,
  className: 'Lớp 6A1',
  gameMode: 'knight',
  status: 'open',
  joinPath: '/play/K6A1X9',
  playerCount: 28,
  completedCount: 24,
  avgScore: 8.25,
  topScore: 9.5,
  topPlayerName: 'Bảo Ngọc',
  createdAt: '2026-12-18T01:00:00.000Z',
  updatedAt: '2026-12-18T01:20:00.000Z',
  closedAt: null,
};

const openRoom6A2Speed: StageGameRoomSummary = {
  ...openRoom6A1,
  id: 'room-6a2',
  roomCode: 'S6A2M4',
  title: 'Lớp 6A2 · Tốc Chiến Unit 1',
  className: 'Lớp 6A2',
  gameMode: 'speed',
  joinPath: '/play/S6A2M4',
  playerCount: 31,
  completedCount: 29,
  topScore: 10,
  topPlayerName: 'Minh Khôi',
  updatedAt: '2026-12-18T01:35:00.000Z',
};

const closedRoom6A3: StageGameRoomSummary = {
  ...openRoom6A1,
  id: 'room-6a3',
  roomCode: 'C6A3Z7',
  className: 'Lớp 6A3',
  status: 'closed',
  joinPath: '/play/C6A3Z7',
  playerCount: 0,
  completedCount: 0,
  topScore: 0,
  topPlayerName: null,
  updatedAt: '2026-12-18T02:00:00.000Z',
  closedAt: '2026-12-18T02:00:00.000Z',
};

const leaderboardEntry: RoomLeaderboardEntry = {
  playerId: 'rp-1',
  position: 1,
  displayName: 'Bảo Ngọc',
  avatarId: 'knight-1',
  avatarUrl: '/sprites/avatars/knight-1.png',
  bestScore: 9.5,
  stars: 3,
  attempts: 2,
  cleared: true,
  bestCorrectCount: 10,
  totalQuestions: 10,
  bestCombo: 10,
  bestTimeMs: 64_000,
  rank: ROYAL_RANKS.knight,
  updatedAt: '2026-12-18T01:20:00.000Z',
};

const roomDetail6A1: StageGameRoomDetail = {
  ...openRoom6A1,
  stage: stagePart1,
  leaderboard: [leaderboardEntry],
};

const preset6A1Speed: SavedRoomPreset = {
  id: 'preset/1',
  name: 'Khởi động 5 phút đầu giờ',
  className: 'Lớp 6A1',
  gameMode: 'speed',
  stageId: stagePart1.id,
  stageTitle: stagePart1.title,
  createdAt: '2026-12-18T01:00:00.000Z',
  updatedAt: '2026-12-18T01:00:00.000Z',
};

function renderModal(overrides: Partial<ComponentProps<typeof LaunchStageQrModal>> = {}) {
  return renderToStaticMarkup(
    createElement(LaunchStageQrModal, {
      isOpen: true,
      stage: stagePart1,
      onClose: noop,
      ...overrides,
    }),
  );
}

function renderRoomsBar(overrides: Partial<ComponentProps<typeof ParallelRoomsBar>> = {}) {
  return renderToStaticMarkup(
    createElement(ParallelRoomsBar, {
      rooms: [openRoom6A1, openRoom6A2Speed, closedRoom6A3],
      presets: [preset6A1Speed],
      onRefresh: noop,
      onProjectRoom: noop,
      onToggleRoomStatus: noop,
      onLaunchPreset: noop,
      onDeletePreset: noop,
      ...overrides,
    }),
  );
}

describe('Teacher room pure helpers & URL/QR builders', () => {
  it('merges default quick class pills with API classNames without case-insensitive duplicates', () => {
    expect(
      mergeQuickClassNames(
        ['  lớp 6a2 ', 'Lớp 6A5', 'Nhóm   Bồi Dưỡng', '', '   '],
        ['LỚP 6A5', 'Lớp 6A6'],
      ),
    ).toEqual([
      'Lớp 6A1',
      'Lớp 6A2',
      'Lớp 6A3',
      'Lớp 6A4',
      'Lớp 6A5',
      'Nhóm Bồi Dưỡng',
      'Lớp 6A6',
    ]);
  });

  it('builds crisp full direct-play URLs and degrades gracefully to /play/CODE during SSR', () => {
    expect(resolveRoomJoinPath(' k6a1x9 ')).toBe('/play/K6A1X9');
    expect(resolveRoomJoinPath({ roomCode: 'k6a1x9', joinPath: '' })).toBe('/play/K6A1X9');
    expect(buildFullRoomJoinUrl(openRoom6A1, 'https://kingdom.edu.vn/')).toBe(
      'https://kingdom.edu.vn/play/K6A1X9',
    );
    expect(buildFullRoomJoinUrl('s6a2m4', '')).toBe('/play/S6A2M4');
  });

  it('generates a PNG data URL QR code for direct game URLs and rejects blank input', async () => {
    const dataUrl = await generateRoomQrDataUrl('https://kingdom.edu.vn/play/K6A1X9');
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    await expect(generateRoomQrDataUrl('   ')).rejects.toThrow('Thiếu đường dẫn');
  });

  it('filters parallel rooms by status/stage and sorts open rooms first by newest activity without mutating input', () => {
    const input = [closedRoom6A3, openRoom6A1, openRoom6A2Speed];
    expect(countRoomsByStatus(input)).toEqual({ openCount: 2, closedCount: 1, totalCount: 3 });

    const openOnly = filterParallelRooms(input, 'open');
    expect(openOnly.map((room) => room.roomCode)).toEqual(['S6A2M4', 'K6A1X9']);

    const allRooms = filterParallelRooms(input, 'all');
    expect(allRooms.map((room) => room.roomCode)).toEqual(['S6A2M4', 'K6A1X9', 'C6A3Z7']);
    expect(filterParallelRooms(input, 'all', 'non-existent')).toEqual([]);
    expect(input.map((room) => room.roomCode)).toEqual(['C6A3Z7', 'K6A1X9', 'S6A2M4']);
  });

  it('formats top player summary and builds validated CreateStageGameRoomRequest payloads', () => {
    expect(formatRoomTopPlayerSummary(openRoom6A1)).toBe('Bảo Ngọc (9,5/10)');
    expect(formatRoomTopPlayerSummary(closedRoom6A3)).toBe('Chưa có điểm');

    expect(buildDefaultPresetName('Unit 1', ' Lớp 6A1 ', 'speed')).toBe(
      'Lớp 6A1 · Unit 1 (Tốc Chiến Boss)',
    );

    expect(
      buildCreateRoomPayload({
        stageId: ' unit-1-part-1 ',
        stageTitle: 'Unit 1 · Phần 1',
        className: '  Lớp   6A2 ',
        gameMode: 'speed',
        saveAsPreset: true,
        presetName: '   ',
      }),
    ).toEqual({
      stageId: 'unit-1-part-1',
      className: 'Lớp 6A2',
      gameMode: 'speed',
      saveAsPreset: true,
      presetName: 'Lớp 6A2 · Unit 1 · Phần 1 (Tốc Chiến Boss)',
    });

    expect(() =>
      buildCreateRoomPayload({ stageId: 'unit-1', className: '   ', gameMode: 'knight' }),
    ).toThrow('tên lớp học');

    const preview = toRoomDetailPreview(openRoom6A1);
    expect(preview.stage.title).toBe(openRoom6A1.stageTitle);
    expect(preview.leaderboard).toEqual([]);
  });
});

describe('StageQuestionManager & QuestionBankImportTab playlist controls', () => {
  it('renders duplicate stage button on playable stages without QR launch button', () => {
    const html = renderToStaticMarkup(
      createElement(StageQuestionManager, {
        stages: [stagePart1, emptyStage, royalArenaStage],
        selectedStage: stagePart1,
        isLoadingStages: false,
        onSelectStage: noop,
        onAddQuestion: noop,
        onEditQuestion: noop,
        onImport: noop,
        onRefreshStages: asyncNoop,
        onNotify: noop,
      }),
    );

    expect(html).toContain('Kho ải chung (3)');
    expect(html).toContain('Nhân bản ải');
    expect(html).not.toContain('Cho lớp chơi &amp; Lấy QR');
  });

  it('hides duplicate on Royal Arena and shows empty stage cleanly', () => {
    const emptyHtml = renderToStaticMarkup(
      createElement(StageQuestionManager, {
        stages: [emptyStage],
        selectedStage: emptyStage,
        isLoadingStages: false,
        onSelectStage: noop,
        onAddQuestion: noop,
        onEditQuestion: noop,
        onImport: noop,
        onRefreshStages: asyncNoop,
        onNotify: noop,
      }),
    );

    expect(emptyHtml).toContain('Nhân bản ải');
    expect(emptyHtml).not.toContain('Cho lớp chơi &amp; Lấy QR');

    const arenaHtml = renderToStaticMarkup(
      createElement(StageQuestionManager, {
        stages: [royalArenaStage],
        selectedStage: royalArenaStage,
        isLoadingStages: false,
        onSelectStage: noop,
        onAddQuestion: noop,
        onEditQuestion: noop,
        onImport: noop,
        onRefreshStages: asyncNoop,
        onNotify: noop,
      }),
    );

    expect(arenaHtml).not.toContain('Nhân bản ải');
    expect(arenaHtml).not.toContain('Cho lớp chơi &amp; Lấy QR');
  });

  it('mounts ClassPlaylistsBar inside QuestionBankImportTab above the stage workspace', () => {
    const html = renderToStaticMarkup(
      createElement(QuestionBankImportTab, {
        stages: [stagePart1],
        isLoadingStages: false,
        onRefreshStages: asyncNoop,
        onNotify: noop,
      }),
    );

    expect(html).toContain('Playlist theo lớp');
    expect(html).toContain('Kho ải chung (1)');
    expect(html).toContain('Nhân bản ải');
    expect(html).not.toContain('Phòng lớp đang mở song song');
    expect(html).not.toContain('Cho lớp chơi &amp; Lấy QR');
  });
});

describe('LaunchStageQrModal (2-step flow) & ParallelRoomsBar SSR', () => {
  it('renders Step 1 class pills, parallel isolation subtitle, game modes, preset toggle, and CTA', () => {
    expect(renderModal({ isOpen: false })).toBe('');

    const html = renderModal({
      knownClassNames: ['Lớp 6A5', 'Câu Lạc Bộ Tiếng Anh'],
      initialGameMode: 'speed',
    });

    for (const expected of [
      'role="dialog"',
      'aria-modal="true"',
      'Bước 1 / 2 · Chọn Lớp &amp; Kiểu Game',
      stagePart1.title,
      '1 câu hỏi',
      'Lớp 6A1',
      'Lớp 6A2',
      'Lớp 6A3',
      'Lớp 6A4',
      'Lớp 6A5',
      'Câu Lạc Bộ Tiếng Anh',
      'Mở song song — lưu bảng điểm riêng cho từng lớp, không đè lớp trước',
      'Hiệp Sĩ Vượt Ải (16-bit Platformer)',
      'Đột Kích Boss Tốc Chiến (Speed Raid)',
      'Lưu làm Gói mẫu để tiết sau phát lại 1 chạm',
      'Tạo Mã QR ngay →',
    ]) {
      expect(html).toContain(expected);
    }
  });

  it('renders Step 2 QR projector badges, direct student link, switch-class action, and live mini-scoreboard', () => {
    const html = renderModal({
      initialStep: 'project',
      initialRoom: roomDetail6A1,
      initialQrDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
      origin: 'https://kingdom.edu.vn',
    });

    for (const expected of [
      'Bước 2 / 2 · Chiếu Mã QR vào thẳng Game',
      'Lớp 6A1',
      'Hiệp Sĩ Vượt Ải',
      'Mã phòng: K6A1X9',
      'src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA"',
      'value="https://kingdom.edu.vn/play/K6A1X9"',
      'Sao chép link',
      'href="/play/K6A1X9"',
      'target="_blank"',
      'Mở thử trang Học sinh ↗',
      'Phát tiếp cho lớp khác',
      '28 học sinh tham gia',
      '24 hoàn thành',
      '#1',
      'Bảo Ngọc',
      '★★★',
      '9,5/10',
    ]) {
      expect(html).toContain(expected);
    }
  });

  it('renders ParallelRoomsBar open vs all filters, room actions, presets, loading, and error retry', () => {
    const openHtml = renderRoomsBar({ defaultFilter: 'open' });
    for (const expected of [
      'Phòng lớp đang mở song song',
      '2 đang mở',
      'Đang mở',
      'Tất cả',
      'Lớp 6A1',
      'K6A1X9',
      'Bảo Ngọc (9,5/10)',
      'Lớp 6A2',
      'S6A2M4',
      'Tốc Chiến Boss',
      'Minh Khôi (10/10)',
      'Chiếu QR &amp; Điểm',
      'Đóng phòng',
      'Gói mẫu tái sử dụng',
      'Khởi động 5 phút đầu giờ',
      'aria-label="Xóa gói mẫu Khởi động 5 phút đầu giờ"',
    ]) {
      expect(openHtml).toContain(expected);
    }
    expect(openHtml).not.toContain('C6A3Z7');
    expect(openHtml).not.toContain('Mở lại');

    const allHtml = renderRoomsBar({ defaultFilter: 'all' });
    expect(allHtml).toContain('C6A3Z7');
    expect(allHtml).toContain('Chưa có điểm');
    expect(allHtml).toContain('Mở lại');

    expect(renderRoomsBar({ rooms: [], presets: [], loading: true })).toContain(
      'Đang tải danh sách phòng lớp song song…',
    );
    const errHtml = renderRoomsBar({ rooms: [], presets: [], error: 'Mất kết nối máy chủ' });
    expect(errHtml).toContain('Mất kết nối máy chủ');
    expect(errHtml).toContain('Thử lại');
  });
});

describe('Teacher room REST client helpers', () => {
  afterEach(() => vi.unstubAllGlobals());

  function mockFetch(...responses: Response[]) {
    const fn = vi.fn<typeof fetch>();
    for (const response of responses) fn.mockResolvedValueOnce(response);
    vi.stubGlobal('fetch', fn);
    return fn;
  }

  it('calls exact teacher room, preset, duplicate, and live scoreboard endpoints', async () => {
    expect(teacherRoomsListUrl({ status: 'all', stageId: 'unit-1' })).toBe(
      '/api/teacher/rooms?stageId=unit-1&status=all',
    );

    const api = mockFetch(
      Response.json({ rooms: [openRoom6A1], presets: [preset6A1Speed], classNames: ['Lớp 6A1'] }),
      Response.json({ room: roomDetail6A1, reusedExisting: false, savedPreset: preset6A1Speed }, { status: 201 }),
      Response.json({ room: { ...roomDetail6A1, status: 'closed' } }),
      Response.json({ deleted: true, presetId: preset6A1Speed.id }),
      Response.json(
        { stage: stagePart1, sourceStageId: 'unit-1', copiedQuestionCount: 1 },
        { status: 201 },
      ),
      Response.json({
        room: roomDetail6A1,
        questions: [sampleQuestion],
        player: null,
        npcName: 'Cô Giáo',
        npcGreeting: 'Xin chào',
        npcAvatarUrl: '/world/actors/teacher.png',
      }),
    );

    const listed = await fetchTeacherRooms({ status: 'all' });
    expect(listed.rooms).toHaveLength(1);
    expect(api.mock.calls[0][0]).toBe('/api/teacher/rooms?status=all');

    const created = await createTeacherStageRoom({
      stageId: stagePart1.id,
      className: 'Lớp 6A1',
      gameMode: 'knight',
    });
    expect(created.room.roomCode).toBe('K6A1X9');
    expect(api.mock.calls[1][0]).toBe('/api/teacher/rooms');
    expect(api.mock.calls[1][1]?.method).toBe('POST');

    const closed = await updateTeacherStageRoom('room/6a1', { status: 'closed' });
    expect(closed.room.status).toBe('closed');
    expect(api.mock.calls[2][0]).toBe('/api/teacher/rooms/room%2F6a1');
    expect(api.mock.calls[2][1]?.method).toBe('PATCH');

    await deleteTeacherRoomPreset(preset6A1Speed.id);
    expect(api.mock.calls[3][0]).toBe('/api/teacher/presets/preset%2F1');
    expect(api.mock.calls[3][1]?.method).toBe('DELETE');

    const duplicated = await duplicateTeacherStage('stage/1');
    expect(duplicated.copiedQuestionCount).toBe(1);
    expect(api.mock.calls[4][0]).toBe('/api/teacher/stages/stage%2F1/duplicate');
    expect(api.mock.calls[4][1]?.method).toBe('POST');

    const live = await fetchLiveRoomScoreboard(' k6a1x9 ');
    expect(live.room.leaderboard[0].displayName).toBe('Bảo Ngọc');
    expect(api.mock.calls[5][0]).toBe('/api/rooms/K6A1X9');
  });

  it('surfaces backend Vietnamese errors cleanly across room endpoints', async () => {
    mockFetch(Response.json({ error: 'Ải này chưa có câu hỏi để tạo phòng.' }, { status: 400 }));
    await expect(
      createTeacherStageRoom({ stageId: emptyStage.id, className: 'Lớp 6A1', gameMode: 'knight' }),
    ).rejects.toThrow('Ải này chưa có câu hỏi để tạo phòng.');
  });
});
