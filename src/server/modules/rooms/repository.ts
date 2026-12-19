import { getSql } from '@/server/db/client';
import type { GameRoomMode } from '@/types/game-room';
import type {
  ParsedTeacherRoomListFilters,
  ParsedUpdateRoomInput,
} from './schema';

export function escapeLikePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, '\\$&')}%`;
}

export function findStageForRoom(stageId: string) {
  return getSql()`
    SELECT
      s.*,
      (SELECT COUNT(*)::int FROM questions q WHERE q.stage_id = s.id) AS question_count
    FROM stages s
    WHERE s.id = ${stageId}
    LIMIT 1
  `;
}

export function readNpcSettings() {
  return getSql()`
    SELECT npc_name, npc_greeting, npc_avatar_id
    FROM kingdom_settings
    WHERE id = 1
    LIMIT 1
  `;
}

export function listRooms(filters: ParsedTeacherRoomListFilters) {
  const searchPattern = filters.search ? escapeLikePattern(filters.search) : null;
  return getSql()`
    SELECT
      r.*,
      s.slug AS live_stage_slug,
      s.title AS live_stage_title,
      s.monster_name AS live_monster_name,
      s.monster_sprite AS live_monster_sprite,
      s.description AS live_stage_description,
      s.is_royal_arena AS live_is_royal_arena,
      s.is_published AS live_is_published,
      s.sort_order AS live_sort_order,
      qc.cnt AS live_question_count,
      COALESCE(kpi.player_count, 0)::int AS player_count,
      COALESCE(kpi.completed_count, 0)::int AS completed_count,
      COALESCE(kpi.avg_score, 0)::float8 AS avg_score,
      COALESCE(kpi.top_score, 0)::float8 AS top_score,
      kpi.top_player_name
    FROM stage_game_rooms r
    LEFT JOIN stages s ON s.id = r.stage_id
    LEFT JOIN (
      SELECT stage_id, COUNT(*)::int AS cnt
      FROM questions
      GROUP BY stage_id
    ) qc ON qc.stage_id = s.id
    LEFT JOIN LATERAL (
      SELECT
        COUNT(p.id)::int AS player_count,
        COUNT(p.id) FILTER (WHERE p.cleared = TRUE)::int AS completed_count,
        COALESCE(ROUND(AVG(p.best_score)::numeric, 2)::float8, 0) AS avg_score,
        COALESCE(ROUND(MAX(p.best_score)::numeric, 2)::float8, 0) AS top_score,
        (
          SELECT t.display_name
          FROM stage_game_room_players t
          WHERE t.room_id = r.id
          ORDER BY
            t.best_score DESC,
            t.cleared DESC,
            t.stars DESC,
            COALESCE(t.best_time_ms, 2147483647) ASC,
            t.updated_at ASC,
            t.id ASC
          LIMIT 1
        ) AS top_player_name
      FROM stage_game_room_players p
      WHERE p.room_id = r.id
    ) kpi ON TRUE
    WHERE (${filters.stageId}::text IS NULL OR r.stage_id = ${filters.stageId})
      AND (${filters.status}::text = 'all' OR r.status = ${filters.status})
      AND (
        ${filters.className}::text IS NULL
        OR LOWER(BTRIM(r.class_name)) = LOWER(BTRIM(${filters.className}))
      )
      AND (${filters.gameMode}::text = 'all' OR r.game_mode = ${filters.gameMode})
      AND (
        ${searchPattern}::text IS NULL
        OR r.title ILIKE ${searchPattern} ESCAPE '\'
        OR r.class_name ILIKE ${searchPattern} ESCAPE '\'
        OR r.room_code ILIKE ${searchPattern} ESCAPE '\'
        OR COALESCE(s.title, r.stage_title_snapshot) ILIKE ${searchPattern} ESCAPE '\'
        OR COALESCE(kpi.top_player_name, '') ILIKE ${searchPattern} ESCAPE '\'
      )
    ORDER BY
      CASE WHEN r.status = 'open' THEN 0 ELSE 1 END ASC,
      r.updated_at DESC,
      r.created_at DESC,
      r.id DESC
  `;
}

export function findOpenMatchingRoom(
  stageId: string,
  className: string,
  gameMode: GameRoomMode,
) {
  return getSql()`
    SELECT r.*
    FROM stage_game_rooms r
    WHERE r.stage_id = ${stageId}
      AND LOWER(BTRIM(r.class_name)) = LOWER(BTRIM(${className}))
      AND r.game_mode = ${gameMode}
      AND r.status = 'open'
    ORDER BY r.updated_at DESC, r.created_at DESC, r.id DESC
    LIMIT 1
  `;
}

export function findRoomById(roomId: string) {
  return getSql()`
    SELECT r.*
    FROM stage_game_rooms r
    WHERE r.id = ${roomId}::uuid
    LIMIT 1
  `;
}

export function findRoomByCode(roomCode: string) {
  return getSql()`
    SELECT r.*
    FROM stage_game_rooms r
    WHERE r.room_code = ${roomCode}
    LIMIT 1
  `;
}

export interface InsertRoomRowParams {
  roomCode: string;
  title: string;
  stageId: string;
  stageSlugSnapshot: string;
  stageTitleSnapshot: string;
  monsterNameSnapshot: string;
  monsterSpriteSnapshot: string;
  descriptionSnapshot: string;
  isRoyalArenaSnapshot: boolean;
  questionCountSnapshot: number;
  className: string;
  schoolYear: string | null;
  semester: string | null;
  gradeLabel: string | null;
  notes: string | null;
  gameMode: GameRoomMode;
  presetId: string | null;
}

export function insertRoom(params: InsertRoomRowParams) {
  return getSql()`
    INSERT INTO stage_game_rooms (
      room_code,
      title,
      stage_id,
      stage_slug_snapshot,
      stage_title_snapshot,
      monster_name_snapshot,
      monster_sprite_snapshot,
      description_snapshot,
      is_royal_arena_snapshot,
      question_count_snapshot,
      class_name,
      school_year,
      semester,
      grade_label,
      notes,
      game_mode,
      status,
      preset_id
    )
    VALUES (
      ${params.roomCode},
      ${params.title},
      ${params.stageId},
      ${params.stageSlugSnapshot},
      ${params.stageTitleSnapshot},
      ${params.monsterNameSnapshot},
      ${params.monsterSpriteSnapshot},
      ${params.descriptionSnapshot},
      ${params.isRoyalArenaSnapshot},
      ${params.questionCountSnapshot},
      ${params.className},
      ${params.schoolYear},
      ${params.semester},
      ${params.gradeLabel},
      ${params.notes},
      ${params.gameMode},
      'open',
      ${params.presetId}::uuid
    )
    ON CONFLICT (room_code) DO NOTHING
    RETURNING *
  `;
}

export function attachRoomPreset(roomId: string, presetId: string) {
  return getSql()`
    UPDATE stage_game_rooms
    SET preset_id = ${presetId}::uuid,
        updated_at = NOW()
    WHERE id = ${roomId}::uuid
    RETURNING *
  `;
}

export function updateRoom(roomId: string, patch: ParsedUpdateRoomInput) {
  const hasTitle = patch.title !== undefined;
  const hasClassName = patch.className !== undefined;
  const hasStatus = patch.status !== undefined;
  const hasSchoolYear = patch.schoolYear !== undefined;
  const hasSemester = patch.semester !== undefined;
  const hasGradeLabel = patch.gradeLabel !== undefined;
  const hasNotes = patch.notes !== undefined;

  return getSql()`
    UPDATE stage_game_rooms r
    SET
      title = CASE WHEN ${hasTitle}::boolean THEN ${patch.title ?? null} ELSE r.title END,
      class_name = CASE WHEN ${hasClassName}::boolean THEN ${patch.className ?? null} ELSE r.class_name END,
      status = CASE WHEN ${hasStatus}::boolean THEN ${patch.status ?? null} ELSE r.status END,
      closed_at = CASE
        WHEN ${hasStatus}::boolean AND ${patch.status ?? null} = 'closed' THEN COALESCE(r.closed_at, NOW())
        WHEN ${hasStatus}::boolean AND ${patch.status ?? null} = 'open' THEN NULL
        ELSE r.closed_at
      END,
      school_year = CASE WHEN ${hasSchoolYear}::boolean THEN ${patch.schoolYear ?? null} ELSE r.school_year END,
      semester = CASE WHEN ${hasSemester}::boolean THEN ${patch.semester ?? null} ELSE r.semester END,
      grade_label = CASE WHEN ${hasGradeLabel}::boolean THEN ${patch.gradeLabel ?? null} ELSE r.grade_label END,
      notes = CASE WHEN ${hasNotes}::boolean THEN ${patch.notes ?? null} ELSE r.notes END,
      updated_at = NOW()
    WHERE r.id = ${roomId}::uuid
    RETURNING *
  `;
}

export function listRoomPlayers(roomId: string) {
  return getSql()`
    SELECT *
    FROM stage_game_room_players p
    WHERE p.room_id = ${roomId}::uuid
    ORDER BY
      p.best_score DESC,
      p.cleared DESC,
      p.stars DESC,
      COALESCE(p.best_time_ms, 2147483647) ASC,
      p.updated_at ASC,
      p.id ASC
  `;
}

export function findRoomPlayerByToken(roomId: string, playerToken: string) {
  return getSql()`
    SELECT *
    FROM stage_game_room_players p
    WHERE p.room_id = ${roomId}::uuid
      AND p.player_token = ${playerToken}
    LIMIT 1
  `;
}

export function listRoomDisplayNames(roomId: string, excludePlayerId?: string) {
  if (excludePlayerId) {
    return getSql()`
      SELECT display_name
      FROM stage_game_room_players
      WHERE room_id = ${roomId}::uuid
        AND id <> ${excludePlayerId}::uuid
    `;
  }
  return getSql()`
    SELECT display_name
    FROM stage_game_room_players
    WHERE room_id = ${roomId}::uuid
  `;
}

export function insertRoomPlayer(params: {
  roomId: string;
  playerToken: string;
  displayName: string;
  avatarId: string;
  totalQuestions: number;
}) {
  return getSql()`
    INSERT INTO stage_game_room_players (
      room_id,
      player_token,
      display_name,
      avatar_id,
      total_questions
    )
    SELECT
      ${params.roomId}::uuid,
      ${params.playerToken},
      ${params.displayName},
      ${params.avatarId},
      ${params.totalQuestions}
    WHERE EXISTS (
      SELECT 1
      FROM stage_game_rooms r
      WHERE r.id = ${params.roomId}::uuid
        AND r.status = 'open'
      FOR SHARE
    )
    RETURNING *
  `;
}

export function updateRoomPlayerIdentity(params: {
  roomId: string;
  playerId: string;
  displayName: string;
  avatarId: string;
}) {
  return getSql()`
    UPDATE stage_game_room_players p
    SET
      display_name = ${params.displayName},
      avatar_id = ${params.avatarId},
      updated_at = NOW()
    WHERE p.id = ${params.playerId}::uuid
      AND p.room_id = ${params.roomId}::uuid
      AND EXISTS (
        SELECT 1
        FROM stage_game_rooms r
        WHERE r.id = ${params.roomId}::uuid
          AND r.status = 'open'
        FOR SHARE
      )
    RETURNING *
  `;
}

export interface RecordRoomCompletionParams {
  roomId: string;
  playerId: string;
  totalRunScore: number;
  runStars: number;
  runCleared: boolean;
  correctCount: number;
  totalQuestions: number;
  effectiveCombo: number;
  effectiveHearts: number;
  timeSpentMs: number | null;
}

export function recordRoomRunCompletion(params: RecordRoomCompletionParams) {
  return getSql()`
    WITH vals AS (
      SELECT
        ${params.roomId}::uuid AS room_id,
        ${params.playerId}::uuid AS player_id,
        ${params.totalRunScore}::numeric(10,2) AS run_score,
        ${params.runStars}::int AS run_stars,
        ${params.runCleared}::boolean AS run_cleared,
        ${params.correctCount}::int AS correct_count,
        ${params.totalQuestions}::int AS total_questions,
        ${params.effectiveCombo}::int AS effective_combo,
        ${params.effectiveHearts}::int AS effective_hearts,
        ${params.timeSpentMs}::int AS time_spent_ms
    ), open_room AS (
      UPDATE stage_game_rooms r
      SET updated_at = NOW()
      FROM vals v
      WHERE r.id = v.room_id
        AND r.status = 'open'
      RETURNING r.id
    ), prev AS (
      SELECT p.id, p.best_score AS prev_best_score
      FROM stage_game_room_players p
      JOIN open_room o ON o.id = p.room_id
      JOIN vals v ON v.player_id = p.id
      FOR UPDATE OF p
    )
    UPDATE stage_game_room_players p
    SET
      best_time_ms = CASE
        WHEN v.run_cleared = FALSE OR v.time_spent_ms IS NULL THEN p.best_time_ms
        WHEN v.run_score > p.best_score THEN v.time_spent_ms
        WHEN v.run_score = p.best_score THEN LEAST(COALESCE(p.best_time_ms, v.time_spent_ms), v.time_spent_ms)
        WHEN p.best_time_ms IS NULL THEN v.time_spent_ms
        ELSE p.best_time_ms
      END,
      best_score = GREATEST(p.best_score, v.run_score),
      last_score = v.run_score,
      stars = GREATEST(p.stars, v.run_stars),
      attempts = p.attempts + 1,
      cleared = p.cleared OR v.run_cleared,
      best_correct_count = GREATEST(p.best_correct_count, v.correct_count),
      total_questions = CASE WHEN v.total_questions > 0 THEN v.total_questions ELSE p.total_questions END,
      best_combo = GREATEST(p.best_combo, v.effective_combo),
      best_hearts_left = GREATEST(p.best_hearts_left, v.effective_hearts),
      score_rev = p.score_rev + 1,
      updated_at = NOW()
    FROM prev, vals v
    WHERE p.id = prev.id
    RETURNING p.*, prev.prev_best_score
  `;
}

export function listPresets() {
  return getSql()`
    SELECT
      pr.*,
      s.title AS live_stage_title
    FROM saved_room_presets pr
    LEFT JOIN stages s ON s.id = pr.stage_id
    ORDER BY pr.updated_at DESC, pr.created_at DESC, pr.id DESC
  `;
}

export function findMatchingPreset(
  className: string,
  gameMode: GameRoomMode,
  stageId: string | null,
) {
  return getSql()`
    SELECT *
    FROM saved_room_presets
    WHERE LOWER(BTRIM(class_name)) = LOWER(BTRIM(${className}))
      AND game_mode = ${gameMode}
      AND COALESCE(stage_id, '') = COALESCE(${stageId}, '')
    ORDER BY updated_at DESC, id DESC
    LIMIT 1
  `;
}

export function insertPreset(params: {
  name: string;
  className: string;
  gameMode: GameRoomMode;
  stageId: string | null;
  stageTitleSnapshot: string | null;
}) {
  return getSql()`
    INSERT INTO saved_room_presets (
      name,
      class_name,
      game_mode,
      stage_id,
      stage_title_snapshot
    )
    VALUES (
      ${params.name},
      ${params.className},
      ${params.gameMode},
      ${params.stageId},
      ${params.stageTitleSnapshot}
    )
    RETURNING *
  `;
}

export function updatePreset(params: {
  presetId: string;
  name: string;
  stageTitleSnapshot: string | null;
}) {
  return getSql()`
    UPDATE saved_room_presets
    SET
      name = ${params.name},
      stage_title_snapshot = COALESCE(${params.stageTitleSnapshot}, stage_title_snapshot),
      updated_at = NOW()
    WHERE id = ${params.presetId}::uuid
    RETURNING *
  `;
}

export function deletePreset(presetId: string) {
  return getSql()`
    DELETE FROM saved_room_presets
    WHERE id = ${presetId}::uuid
    RETURNING id
  `;
}

export function listKnownClassNames() {
  return getSql()`
    SELECT class_name, MAX(seen_at) AS last_seen
    FROM (
      SELECT BTRIM(class_name) AS class_name, updated_at AS seen_at
      FROM stage_game_rooms
      WHERE BTRIM(COALESCE(class_name, '')) <> ''
      UNION ALL
      SELECT BTRIM(class_name) AS class_name, updated_at AS seen_at
      FROM saved_room_presets
      WHERE BTRIM(COALESCE(class_name, '')) <> ''
      UNION ALL
      SELECT BTRIM(name) AS class_name, updated_at AS seen_at
      FROM classroom_sessions
      WHERE BTRIM(COALESCE(name, '')) <> ''
    ) combined
    GROUP BY LOWER(class_name), class_name
    ORDER BY MAX(seen_at) DESC, class_name ASC
    LIMIT 50
  `;
}
