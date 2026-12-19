import { z } from 'zod';
import { AVATAR_OPTIONS, AVATAR_SPRITES } from '@/lib/constants';
import { badRequest } from '@/server/http/errors';
import {
  ROOM_CODE_REGEX,
  type GameRoomMode,
  type GameRoomStatus,
} from '@/types/game-room';

export const CANONICAL_UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const collapseSpaces = (raw: string) => raw.replace(/\s+/g, ' ').trim();

const optionalNullableText = (max: number) =>
  z
    .string()
    .max(max)
    .nullable()
    .transform((v) => (v === null ? null : collapseSpaces(v) || null))
    .optional();

export function parseUuidId(raw: string, labelVi = 'Mã định danh'): string {
  const value = String(raw ?? '').trim();
  if (!CANONICAL_UUID_REGEX.test(value)) {
    throw badRequest(`${labelVi} không hợp lệ.`);
  }
  return value;
}

export function parseRoomCode(raw: string): string {
  const normalized = String(raw ?? '').trim().toUpperCase();
  if (!ROOM_CODE_REGEX.test(normalized)) {
    throw badRequest('Mã phòng chơi không hợp lệ (gồm 6 ký tự chữ in hoa hoặc số).');
  }
  return normalized;
}

const roomListQuerySchema = z.object({
  stageId: z.string().trim().max(120).optional(),
  status: z.enum(['all', 'open', 'closed']).default('all'),
  className: z.string().trim().max(80).optional(),
  gameMode: z.enum(['all', 'knight', 'speed']).default('all'),
  search: z.string().trim().max(120).optional(),
});

export interface ParsedTeacherRoomListFilters {
  stageId: string | null;
  status: 'all' | GameRoomStatus;
  className: string | null;
  gameMode: 'all' | GameRoomMode;
  search: string | null;
}

export function parseTeacherRoomListQuery(
  searchParams: URLSearchParams,
): ParsedTeacherRoomListFilters {
  const rawSearch = searchParams.get('search') ?? searchParams.get('q') ?? undefined;
  const parsed = roomListQuerySchema.safeParse({
    stageId: searchParams.get('stageId') ?? undefined,
    status: searchParams.get('status')?.trim() || undefined,
    className: searchParams.get('className') ?? undefined,
    gameMode: searchParams.get('gameMode')?.trim() || undefined,
    search: rawSearch,
  });

  if (!parsed.success) {
    throw badRequest('Bộ lọc danh sách phòng chơi không hợp lệ.');
  }

  return {
    stageId: parsed.data.stageId || null,
    status: parsed.data.status,
    className: parsed.data.className ? collapseSpaces(parsed.data.className) : null,
    gameMode: parsed.data.gameMode,
    search: parsed.data.search ? collapseSpaces(parsed.data.search) : null,
  };
}

const createRoomSchema = z.object({
  stageId: z.string().trim().min(1).max(120),
  className: z
    .string()
    .transform(collapseSpaces)
    .pipe(z.string().min(1).max(80)),
  gameMode: z.enum(['knight', 'speed']),
  title: z
    .string()
    .transform(collapseSpaces)
    .pipe(z.string().max(140))
    .optional(),
  saveAsPreset: z.boolean().optional(),
  presetName: z
    .string()
    .transform(collapseSpaces)
    .pipe(z.string().max(120))
    .optional(),
  presetLabel: z
    .string()
    .transform(collapseSpaces)
    .pipe(z.string().max(120))
    .optional(),
  reuseOpenRoom: z.boolean().optional(),
  presetId: z.string().trim().regex(CANONICAL_UUID_REGEX).nullable().optional(),
  schoolYear: optionalNullableText(24),
  semester: optionalNullableText(40),
  gradeLabel: optionalNullableText(32),
  notes: optionalNullableText(500),
});

export interface ParsedCreateRoomInput {
  stageId: string;
  className: string;
  gameMode: GameRoomMode;
  title?: string;
  saveAsPreset: boolean;
  presetName?: string;
  reuseOpenRoom: boolean;
  presetId: string | null;
  schoolYear: string | null;
  semester: string | null;
  gradeLabel: string | null;
  notes: string | null;
}

export function parseCreateRoomInput(body: unknown): ParsedCreateRoomInput {
  const parsed = createRoomSchema.safeParse(body);
  if (!parsed.success) {
    const classIssue = parsed.error.issues.some((i) => i.path[0] === 'className');
    if (classIssue) {
      throw badRequest('Vui lòng nhập tên lớp học hợp lệ (tối đa 80 ký tự).');
    }
    const modeIssue = parsed.error.issues.some((i) => i.path[0] === 'gameMode');
    if (modeIssue) {
      throw badRequest('Chế độ chơi không hợp lệ (chỉ hỗ trợ knight hoặc speed).');
    }
    throw badRequest('Thông tin khởi tạo phòng chơi QR không hợp lệ.');
  }

  const data = parsed.data;
  const resolvedPresetName = data.presetName || data.presetLabel || undefined;

  return {
    stageId: data.stageId,
    className: data.className,
    gameMode: data.gameMode,
    title: data.title || undefined,
    saveAsPreset: Boolean(data.saveAsPreset),
    presetName: resolvedPresetName,
    reuseOpenRoom: data.reuseOpenRoom !== false,
    presetId: data.presetId ?? null,
    schoolYear: data.schoolYear ?? null,
    semester: data.semester ?? null,
    gradeLabel: data.gradeLabel ?? null,
    notes: data.notes ?? null,
  };
}

const updateRoomSchema = z.object({
  status: z.enum(['open', 'closed']).optional(),
  title: z
    .string()
    .transform(collapseSpaces)
    .pipe(z.string().min(1).max(140))
    .optional(),
  className: z
    .string()
    .transform(collapseSpaces)
    .pipe(z.string().min(1).max(80))
    .optional(),
  schoolYear: optionalNullableText(24),
  semester: optionalNullableText(40),
  gradeLabel: optionalNullableText(32),
  notes: optionalNullableText(500),
});

export type ParsedUpdateRoomInput = z.infer<typeof updateRoomSchema>;

export function parseUpdateRoomInput(body: unknown): ParsedUpdateRoomInput {
  const parsed = updateRoomSchema.safeParse(body);
  if (!parsed.success) {
    throw badRequest('Thông tin cập nhật phòng chơi không hợp lệ.');
  }
  const hasAnyField = Object.values(parsed.data).some((v) => v !== undefined);
  if (!hasAnyField) {
    throw badRequest('Vui lòng cung cấp ít nhất một trường cần cập nhật.');
  }
  return parsed.data;
}

const createPresetSchema = z.object({
  name: z
    .string()
    .transform(collapseSpaces)
    .pipe(z.string().max(120))
    .optional(),
  label: z
    .string()
    .transform(collapseSpaces)
    .pipe(z.string().max(120))
    .optional(),
  className: z
    .string()
    .transform(collapseSpaces)
    .pipe(z.string().min(1).max(80))
    .optional(),
  defaultClassName: z
    .string()
    .transform(collapseSpaces)
    .pipe(z.string().min(1).max(80))
    .optional(),
  gameMode: z.enum(['knight', 'speed']),
  stageId: z
    .string()
    .trim()
    .max(120)
    .nullable()
    .transform((v) => (v ? v : null))
    .optional(),
});

export interface ParsedCreatePresetInput {
  name?: string;
  className: string;
  gameMode: GameRoomMode;
  stageId: string | null;
}

export function parseCreatePresetInput(body: unknown): ParsedCreatePresetInput {
  const parsed = createPresetSchema.safeParse(body);
  if (!parsed.success) {
    throw badRequest('Thông tin gói mẫu phòng chơi không hợp lệ.');
  }
  const className = parsed.data.className || parsed.data.defaultClassName || '';
  if (!className) {
    throw badRequest('Vui lòng nhập tên lớp cho gói mẫu.');
  }
  return {
    name: parsed.data.name || parsed.data.label || undefined,
    className,
    gameMode: parsed.data.gameMode,
    stageId: parsed.data.stageId ?? null,
  };
}

const joinRoomSchema = z.object({
  displayName: z
    .string()
    .transform(collapseSpaces)
    .pipe(z.string().min(1).max(64)),
  avatarId: z.string().trim().max(40).optional(),
  playerToken: z.string().trim().max(128).optional(),
});

export interface ParsedJoinRoomInput {
  displayName: string;
  avatarId: string;
  playerToken: string;
}

export function parseJoinRoomInput(body: unknown): ParsedJoinRoomInput {
  const parsed = joinRoomSchema.safeParse(body);
  if (!parsed.success) {
    throw badRequest('Vui lòng nhập tên hiệp sĩ của em!');
  }
  const rawAvatar = parsed.data.avatarId;
  const avatarId =
    rawAvatar && AVATAR_SPRITES[rawAvatar] ? rawAvatar : AVATAR_OPTIONS[0].id;
  return {
    displayName: parsed.data.displayName.slice(0, 32),
    avatarId,
    playerToken: parsed.data.playerToken ?? '',
  };
}

const completeRoomSchema = z.object({
  playerToken: z.string().trim().min(1).max(128),
  answers: z
    .array(
      z.object({
        questionId: z.string(),
        answer: z.string(),
      }),
    )
    .max(100),
  heartsLeft: z.number().finite(),
  maxCombo: z.number().finite(),
  timeSpentMs: z.number().finite().nonnegative().nullable().optional(),
});

export type ParsedCompleteRoomInput = z.infer<typeof completeRoomSchema>;

export function parseCompleteRoomInput(body: unknown): ParsedCompleteRoomInput {
  const parsed = completeRoomSchema.safeParse(body);
  if (!parsed.success) {
    throw badRequest('Dữ liệu nộp bài phòng chơi không hợp lệ.');
  }
  return parsed.data;
}
