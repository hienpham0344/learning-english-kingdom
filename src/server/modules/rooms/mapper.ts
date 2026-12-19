import {
  getAvatarSpriteUrl,
  getMonsterSpriteUrl,
  resolveRoyalRank,
} from '@/lib/constants';
import { roundScore10 } from '@/lib/ranking';
import { mapStageSummaryRow } from '@/server/modules/stages/mapper';
import {
  buildRoomJoinPath,
  type GameRoomMode,
  type GameRoomStatus,
  type RoomLeaderboardEntry,
  type RoomPlayerProfile,
  type SavedRoomPreset,
  type StageGameRoomDetail,
  type StageGameRoomSummary,
} from '@/types/game-room';
import type { StageSummary } from '@/types/kingdom';

const TIE_BREAK_MAX_TIME_MS = 2_147_483_647;

function toIso(value: unknown, fallback = new Date(0).toISOString()): string {
  if (!value) return fallback;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function toNullableIso(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  return toIso(value);
}

function toNullableTimeMs(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : null;
}

export function compareRoomPlayerRows(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): number {
  const scoreDiff = Number(b.best_score ?? 0) - Number(a.best_score ?? 0);
  if (scoreDiff !== 0) return scoreDiff;

  const clearedDiff = Number(Boolean(b.cleared)) - Number(Boolean(a.cleared));
  if (clearedDiff !== 0) return clearedDiff;

  const starsDiff = Number(b.stars ?? 0) - Number(a.stars ?? 0);
  if (starsDiff !== 0) return starsDiff;

  const timeA = toNullableTimeMs(a.best_time_ms) ?? TIE_BREAK_MAX_TIME_MS;
  const timeB = toNullableTimeMs(b.best_time_ms) ?? TIE_BREAK_MAX_TIME_MS;
  if (timeA !== timeB) return timeA - timeB;

  const updatedA = toIso(a.updated_at);
  const updatedB = toIso(b.updated_at);
  if (updatedA !== updatedB) return updatedA.localeCompare(updatedB);

  return String(a.id ?? '').localeCompare(String(b.id ?? ''));
}

export function mapRoomLeaderboard(
  playerRows: Record<string, unknown>[],
  defaultTotalQuestions = 0,
): RoomLeaderboardEntry[] {
  const sorted = [...playerRows].sort(compareRoomPlayerRows);

  return sorted.map((row, idx) => {
    const position = idx + 1;
    const bestScore = Number(row.best_score ?? 0);
    const avatarId = String(row.avatar_id ?? 'knight-1');
    const rowTotalQuestions = Number(row.total_questions ?? 0);

    // Security invariant: construct explicit fields only — never spread row or expose player_token.
    return {
      playerId: String(row.id),
      position,
      displayName: String(row.display_name ?? ''),
      avatarId,
      avatarUrl: getAvatarSpriteUrl(avatarId),
      bestScore,
      stars: Number(row.stars ?? 0),
      attempts: Number(row.attempts ?? 0),
      cleared: Boolean(row.cleared),
      bestCorrectCount: Number(row.best_correct_count ?? 0),
      totalQuestions: rowTotalQuestions > 0 ? rowTotalQuestions : defaultTotalQuestions,
      bestCombo: Number(row.best_combo ?? 0),
      bestTimeMs: toNullableTimeMs(row.best_time_ms),
      rank: resolveRoyalRank(bestScore, position),
      updatedAt: toIso(row.updated_at),
    };
  });
}

export function mapRoomPlayerProfile(
  row: Record<string, unknown>,
  roomCode: string,
  leaderboard: RoomLeaderboardEntry[],
  defaultTotalQuestions = 0,
): RoomPlayerProfile {
  const id = String(row.id);
  const entry = leaderboard.find((item) => item.playerId === id);
  const bestScore = Number(row.best_score ?? 0);
  const position = entry?.position ?? leaderboard.length + 1;
  const rank = entry?.rank ?? resolveRoyalRank(bestScore, position);
  const avatarId = String(row.avatar_id ?? 'knight-1');
  const rowTotalQuestions = Number(row.total_questions ?? 0);

  return {
    id,
    roomId: String(row.room_id),
    roomCode,
    playerToken: String(row.player_token),
    displayName: String(row.display_name ?? ''),
    avatarId,
    avatarUrl: getAvatarSpriteUrl(avatarId),
    bestScore,
    lastScore: Number(row.last_score ?? 0),
    stars: Number(row.stars ?? 0),
    attempts: Number(row.attempts ?? 0),
    cleared: Boolean(row.cleared),
    bestCorrectCount: Number(row.best_correct_count ?? 0),
    totalQuestions: rowTotalQuestions > 0 ? rowTotalQuestions : defaultTotalQuestions,
    bestCombo: Number(row.best_combo ?? 0),
    bestHeartsLeft: Number(row.best_hearts_left ?? 0),
    bestTimeMs: toNullableTimeMs(row.best_time_ms),
    rank,
    position,
    joinedAt: toIso(row.created_at ?? row.updated_at),
    updatedAt: toIso(row.updated_at),
  };
}

export function mapRoomStageSummary(
  roomRow: Record<string, unknown>,
  liveStageRow?: Record<string, unknown> | null,
  royalQuestionCount = 12,
): StageSummary {
  if (liveStageRow && liveStageRow.id) {
    return mapStageSummaryRow(liveStageRow, royalQuestionCount);
  }

  const isRoyalArena = Boolean(
    roomRow.live_is_royal_arena ?? roomRow.is_royal_arena_snapshot ?? false,
  );
  const monsterSprite = String(
    roomRow.live_monster_sprite ?? roomRow.monster_sprite_snapshot ?? 'chalk-golem',
  );
  const liveQuestionCount =
    roomRow.live_question_count !== undefined && roomRow.live_question_count !== null
      ? Number(roomRow.live_question_count)
      : Number(roomRow.question_count_snapshot ?? 0);

  return {
    id: String(roomRow.stage_id),
    slug: String(roomRow.live_stage_slug ?? roomRow.stage_slug_snapshot ?? roomRow.stage_id),
    title: String(roomRow.live_stage_title ?? roomRow.stage_title_snapshot ?? ''),
    monsterName: String(
      roomRow.live_monster_name ?? roomRow.monster_name_snapshot ?? 'Quái Vật Tri Thức',
    ),
    monsterSprite,
    monsterSpriteUrl: getMonsterSpriteUrl(monsterSprite),
    description: String(
      roomRow.live_stage_description ?? roomRow.description_snapshot ?? '',
    ),
    isRoyalArena,
    isPublished: Boolean(roomRow.live_is_published ?? false),
    sortOrder: Number(roomRow.live_sort_order ?? 0),
    questionCount: isRoyalArena ? royalQuestionCount : liveQuestionCount,
    bestScore: 0,
    stars: 0,
    cleared: false,
  };
}

export function mapRoomSummaryRow(
  row: Record<string, unknown>,
  royalQuestionCount = 12,
): StageGameRoomSummary {
  const roomCode = String(row.room_code ?? '').trim().toUpperCase();
  const isRoyalArena = Boolean(
    row.live_is_royal_arena ?? row.is_royal_arena_snapshot ?? false,
  );
  const monsterSprite = String(
    row.live_monster_sprite ?? row.monster_sprite_snapshot ?? 'chalk-golem',
  );
  const rawQuestionCount =
    row.live_question_count !== undefined && row.live_question_count !== null
      ? Number(row.live_question_count)
      : Number(row.question_count_snapshot ?? 0);
  const questionCount = isRoyalArena ? royalQuestionCount : rawQuestionCount;

  return {
    id: String(row.id),
    roomCode,
    title: String(row.title ?? ''),
    stageId: String(row.stage_id),
    stageSlug: String(row.live_stage_slug ?? row.stage_slug_snapshot ?? row.stage_id),
    stageTitle: String(row.live_stage_title ?? row.stage_title_snapshot ?? ''),
    monsterName: String(
      row.live_monster_name ?? row.monster_name_snapshot ?? 'Quái Vật Tri Thức',
    ),
    monsterSprite,
    monsterSpriteUrl: getMonsterSpriteUrl(monsterSprite),
    isRoyalArena,
    questionCount,
    className: String(row.class_name ?? ''),
    gameMode: (row.game_mode === 'speed' ? 'speed' : 'knight') as GameRoomMode,
    status: (row.status === 'closed' ? 'closed' : 'open') as GameRoomStatus,
    joinPath: buildRoomJoinPath(roomCode),
    playerCount: Number(row.player_count ?? 0),
    completedCount: Number(row.completed_count ?? 0),
    avgScore: Number(row.avg_score ?? 0),
    topScore: Number(row.top_score ?? 0),
    topPlayerName:
      row.top_player_name !== null && row.top_player_name !== undefined
        ? String(row.top_player_name)
        : null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    closedAt: toNullableIso(row.closed_at),
  };
}

export function mapRoomDetail(
  roomRow: Record<string, unknown>,
  playerRows: Record<string, unknown>[],
  liveStageRow?: Record<string, unknown> | null,
  royalQuestionCount = 12,
): StageGameRoomDetail {
  const stage = mapRoomStageSummary(roomRow, liveStageRow, royalQuestionCount);
  const leaderboard = mapRoomLeaderboard(playerRows, stage.questionCount);
  const playerCount = leaderboard.length;
  const completedCount = leaderboard.filter((p) => p.cleared).length;
  const topScore = leaderboard[0]?.bestScore ?? 0;
  const topPlayerName = leaderboard[0]?.displayName ?? null;
  const avgScore =
    playerCount > 0
      ? roundScore10(leaderboard.reduce((sum, p) => sum + p.bestScore, 0) / playerCount)
      : 0;

  const base = mapRoomSummaryRow(
    {
      ...roomRow,
      player_count: playerCount,
      completed_count: completedCount,
      avg_score: avgScore,
      top_score: topScore,
      top_player_name: topPlayerName,
    },
    royalQuestionCount,
  );

  return {
    ...base,
    questionCount: stage.questionCount,
    stage,
    leaderboard,
  };
}

export function mapSavedPresetRow(row: Record<string, unknown>): SavedRoomPreset {
  const stageTitleRaw = row.live_stage_title ?? row.stage_title_snapshot ?? null;
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    className: String(row.class_name ?? ''),
    gameMode: (row.game_mode === 'speed' ? 'speed' : 'knight') as GameRoomMode,
    stageId: row.stage_id ? String(row.stage_id) : null,
    stageTitle: stageTitleRaw ? String(stageTitleRaw) : null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export function deduplicateClassNames(rawNames: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of rawNames) {
    const cleaned = String(raw ?? '').replace(/\s+/g, ' ').trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}
