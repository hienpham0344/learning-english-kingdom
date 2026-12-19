import QRCode from 'qrcode';
import { formatScore10 } from '@/lib/ranking';
import {
  GAME_ROOM_MODE_META,
  buildRoomJoinPath,
  type CreateStageGameRoomRequest,
  type CreateStageGameRoomResponse,
  type DeleteSavedRoomPresetResponse,
  type DuplicateStageRequest,
  type DuplicateStageResponse,
  type GameRoomMode,
  type StageGameRoomDetail,
  type StageGameRoomSummary,
  type StudentRoomBootstrapResponse,
  type TeacherRoomListQuery,
  type TeacherRoomsListResponse,
  type UpdateStageGameRoomRequest,
  type UpdateStageGameRoomResponse,
} from '@/types/game-room';
import type { StageSummary } from '@/types/kingdom';
import { parseApiError } from '../types';

export const DEFAULT_QUICK_CLASS_NAMES = [
  'Lớp 6A1',
  'Lớp 6A2',
  'Lớp 6A3',
  'Lớp 6A4',
] as const;

export type RoomBarStatusFilter = 'open' | 'all';

export const ROOM_QR_OPTIONS = {
  width: 448,
  margin: 2,
  errorCorrectionLevel: 'M' as const,
  color: {
    dark: '#1c1917',
    light: '#ffffff',
  },
};

function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/**
 * Merges default Grade 6 quick class pills (`Lớp 6A1..6A4`) with reusable `classNames`
 * returned from `/api/teacher/rooms`, deduplicating case-insensitively while preserving display casing.
 */
export function mergeQuickClassNames(
  apiClassNames?: readonly string[] | null,
  extraClassNames?: readonly string[] | null,
): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];

  for (const source of [DEFAULT_QUICK_CLASS_NAMES, apiClassNames ?? [], extraClassNames ?? []]) {
    for (const raw of source) {
      if (typeof raw !== 'string') continue;
      const cleaned = normalizeWhitespace(raw);
      if (!cleaned) continue;
      const key = cleaned.toLocaleLowerCase('vi-VN');
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(cleaned);
    }
  }

  return merged;
}

export function isSameClassName(left: string, right: string): boolean {
  const a = normalizeWhitespace(left);
  const b = normalizeWhitespace(right);
  if (!a || !b) return false;
  return a.toLocaleLowerCase('vi-VN') === b.toLocaleLowerCase('vi-VN');
}

export function normalizeRoomOrigin(origin?: string | null): string {
  const candidate =
    typeof origin === 'string'
      ? origin
      : typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '';
  return candidate.trim().replace(/\/+$/, '');
}

export function resolveRoomJoinPath(
  roomOrCode: (Pick<StageGameRoomSummary, 'roomCode'> & { joinPath?: string | null }) | string,
): string {
  if (typeof roomOrCode === 'string') {
    return buildRoomJoinPath(roomOrCode);
  }
  const explicit = roomOrCode.joinPath?.trim() ?? '';
  if (explicit.startsWith('/play/')) {
    return explicit;
  }
  return buildRoomJoinPath(roomOrCode.roomCode);
}

/**
 * Builds the full student direct-play URL (`window.location.origin + room.joinPath` -> `https://.../play/XXXXXX`),
 * falling back cleanly to the relative `/play/XXXXXX` path during SSR when no origin is available.
 */
export function buildFullRoomJoinUrl(
  roomOrCode: (Pick<StageGameRoomSummary, 'roomCode'> & { joinPath?: string | null }) | string,
  origin?: string | null,
): string {
  const joinPath = resolveRoomJoinPath(roomOrCode);
  const baseOrigin = normalizeRoomOrigin(origin);
  return baseOrigin ? `${baseOrigin}${joinPath}` : joinPath;
}

export async function generateRoomQrDataUrl(fullJoinUrl: string): Promise<string> {
  const target = fullJoinUrl.trim();
  if (!target) {
    throw new Error('Thiếu đường dẫn phòng chơi để tạo mã QR.');
  }
  return QRCode.toDataURL(target, ROOM_QR_OPTIONS);
}

export function countRoomsByStatus(rooms: readonly StageGameRoomSummary[]): {
  openCount: number;
  closedCount: number;
  totalCount: number;
} {
  let openCount = 0;
  let closedCount = 0;
  for (const room of rooms) {
    if (room.status === 'open') openCount += 1;
    else closedCount += 1;
  }
  return { openCount, closedCount, totalCount: rooms.length };
}

function parseTimestamp(iso: string): number {
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function filterParallelRooms(
  rooms: readonly StageGameRoomSummary[],
  filter: RoomBarStatusFilter = 'open',
  stageId?: string | null,
): StageGameRoomSummary[] {
  const targetStageId = stageId?.trim() || null;
  return rooms
    .filter((room) => {
      if (filter === 'open' && room.status !== 'open') return false;
      if (targetStageId && room.stageId !== targetStageId) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
      const timeDiff = parseTimestamp(b.updatedAt) - parseTimestamp(a.updatedAt);
      if (timeDiff !== 0) return timeDiff;
      return a.className.localeCompare(b.className, 'vi');
    });
}

export function formatRoomTopPlayerSummary(
  room: Pick<StageGameRoomSummary, 'playerCount' | 'topPlayerName' | 'topScore'>,
): string {
  const topName = room.topPlayerName?.trim() ?? '';
  if (topName) {
    return `${topName} (${formatScore10(room.topScore)}/10)`;
  }
  if (room.playerCount > 0 && room.topScore > 0) {
    return `Cao nhất ${formatScore10(room.topScore)}/10`;
  }
  return 'Chưa có điểm';
}

export function buildDefaultPresetName(
  stageTitle: string,
  className: string,
  gameMode: GameRoomMode,
): string {
  const cleanClass = normalizeWhitespace(className) || 'Lớp học';
  const cleanStage = normalizeWhitespace(stageTitle) || 'Phần câu hỏi';
  return `${cleanClass} · ${cleanStage} (${GAME_ROOM_MODE_META[gameMode].shortLabelVi})`;
}

export function buildCreateRoomPayload(input: {
  stageId: string;
  className: string;
  gameMode: GameRoomMode;
  title?: string;
  saveAsPreset?: boolean;
  presetName?: string;
  stageTitle?: string;
  reuseOpenRoom?: boolean;
}): CreateStageGameRoomRequest {
  const stageId = input.stageId.trim();
  const className = normalizeWhitespace(input.className);
  if (!stageId) {
    throw new Error('Vui lòng chọn phần câu hỏi cần mở phòng.');
  }
  if (!className) {
    throw new Error('Vui lòng chọn hoặc nhập tên lớp học.');
  }

  const payload: CreateStageGameRoomRequest = {
    stageId,
    className,
    gameMode: input.gameMode,
  };

  const title = input.title ? normalizeWhitespace(input.title) : '';
  if (title) {
    payload.title = title;
  }

  if (input.saveAsPreset) {
    payload.saveAsPreset = true;
    const customPreset = input.presetName ? normalizeWhitespace(input.presetName) : '';
    payload.presetName =
      customPreset ||
      buildDefaultPresetName(input.stageTitle || 'Phần câu hỏi', className, input.gameMode);
  }

  if (typeof input.reuseOpenRoom === 'boolean') {
    payload.reuseOpenRoom = input.reuseOpenRoom;
  }

  return payload;
}

export function toStageSummaryFromRoom(
  room: StageGameRoomSummary,
  fallbackStage?: StageSummary,
): StageSummary {
  if (fallbackStage && fallbackStage.id === room.stageId) {
    return fallbackStage;
  }
  return {
    id: room.stageId,
    slug: room.stageSlug,
    title: room.stageTitle,
    description: '',
    sortOrder: 0,
    monsterName: room.monsterName,
    monsterSprite: room.monsterSprite,
    monsterSpriteUrl: room.monsterSpriteUrl,
    isRoyalArena: room.isRoyalArena,
    isPublished: true,
    questionCount: room.questionCount,
    bestScore: 0,
    stars: 0,
    cleared: false,
  };
}

export function toRoomDetailPreview(
  room: StageGameRoomSummary | StageGameRoomDetail,
  fallbackStage?: StageSummary,
): StageGameRoomDetail {
  if ('leaderboard' in room && Array.isArray(room.leaderboard) && 'stage' in room && room.stage) {
    return room;
  }
  return {
    ...room,
    stage: toStageSummaryFromRoom(room, fallbackStage),
    leaderboard: [],
  };
}

export function teacherRoomsListUrl(query: TeacherRoomListQuery = {}): string {
  const params = new URLSearchParams();
  if (query.stageId?.trim()) params.set('stageId', query.stageId.trim());
  if (query.status) params.set('status', query.status);
  if (query.className?.trim()) params.set('className', normalizeWhitespace(query.className));
  if (query.gameMode) params.set('gameMode', query.gameMode);
  const qs = params.toString();
  return qs ? `/api/teacher/rooms?${qs}` : '/api/teacher/rooms';
}

export async function fetchTeacherRooms(
  query: TeacherRoomListQuery = {},
): Promise<TeacherRoomsListResponse> {
  const res = await fetch(teacherRoomsListUrl(query), { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Không thể tải danh sách phòng lớp song song.'));
  }
  const data = (await res.json()) as Partial<TeacherRoomsListResponse>;
  return {
    rooms: Array.isArray(data.rooms) ? data.rooms : [],
    presets: Array.isArray(data.presets) ? data.presets : [],
    classNames: Array.isArray(data.classNames) ? data.classNames : [],
  };
}

export async function createTeacherStageRoom(
  payload: CreateStageGameRoomRequest,
): Promise<CreateStageGameRoomResponse> {
  const res = await fetch('/api/teacher/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Không thể tạo phòng chơi & mã QR cho lớp.'));
  }
  return (await res.json()) as CreateStageGameRoomResponse;
}

export async function updateTeacherStageRoom(
  roomId: string,
  payload: UpdateStageGameRoomRequest,
): Promise<UpdateStageGameRoomResponse> {
  const res = await fetch(`/api/teacher/rooms/${encodeURIComponent(roomId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Không thể cập nhật trạng thái phòng chơi.'));
  }
  return (await res.json()) as UpdateStageGameRoomResponse;
}

export async function deleteTeacherRoomPreset(
  presetId: string,
): Promise<DeleteSavedRoomPresetResponse> {
  const res = await fetch(`/api/teacher/presets/${encodeURIComponent(presetId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Không thể xóa gói mẫu này.'));
  }
  return (await res.json()) as DeleteSavedRoomPresetResponse;
}

export async function duplicateTeacherStage(
  stageId: string,
  payload: DuplicateStageRequest = {},
): Promise<DuplicateStageResponse> {
  const res = await fetch(`/api/teacher/stages/${encodeURIComponent(stageId)}/duplicate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Không thể nhân bản phần câu hỏi này.'));
  }
  return (await res.json()) as DuplicateStageResponse;
}

export async function fetchLiveRoomScoreboard(
  roomCode: string,
): Promise<StudentRoomBootstrapResponse> {
  const normalizedCode = roomCode.trim().toUpperCase();
  const res = await fetch(`/api/rooms/${encodeURIComponent(normalizedCode)}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Không thể tải bảng điểm trực tiếp của phòng.'));
  }
  return (await res.json()) as StudentRoomBootstrapResponse;
}
