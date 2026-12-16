import { getSql } from '@/server/db/client';
import type { NewStage, StageUpdate } from './schema';

export function listStages() {
  return getSql()`
    SELECT
      s.*,
      COALESCE(qc.cnt, 0)::int AS question_count
    FROM stages s
    LEFT JOIN (
      SELECT stage_id, COUNT(*)::int AS cnt
      FROM questions
      GROUP BY stage_id
    ) qc ON qc.stage_id = s.id
    ORDER BY s.is_royal_arena ASC, s.sort_order ASC, s.created_at ASC
  `;
}

export function findPublishedStage(stageId: string, playerId?: string) {
  if (playerId) {
    return getSql()`
      SELECT
        s.*,
        COALESCE(sp.best_score, 0)::int AS best_score,
        COALESCE(sp.stars, 0)::int AS stars,
        COALESCE(sp.cleared, FALSE) AS cleared
      FROM stages s
      LEFT JOIN stage_progress sp
        ON sp.stage_id = s.id AND sp.player_id = ${playerId}::uuid
      WHERE (s.id = ${stageId} OR s.slug = ${stageId})
        AND s.is_published = TRUE
      LIMIT 1
    `;
  }
  return getSql()`
    SELECT
      s.*,
      0::int AS best_score,
      0::int AS stars,
      FALSE AS cleared
    FROM stages s
    WHERE (s.id = ${stageId} OR s.slug = ${stageId})
      AND s.is_published = TRUE
    LIMIT 1
  `;
}

export function findRegularStage(targetStageId: string) {
  return getSql()`
    SELECT *
    FROM stages
    WHERE id = ${targetStageId} AND is_royal_arena = FALSE
    LIMIT 1
  `;
}

export function findStage(stageId: string) {
  return getSql()`
    SELECT id, is_royal_arena
    FROM stages
    WHERE id = ${stageId}
    LIMIT 1
  `;
}

export function togglePublish(stageId: string, explicit: boolean | null) {
  if (explicit !== null) {
    return getSql()`
      UPDATE stages
      SET is_published = ${explicit}
      WHERE id = ${stageId}
      RETURNING id, is_published
    `;
  }
  return getSql()`
    UPDATE stages
    SET is_published = NOT is_published
    WHERE id = ${stageId}
    RETURNING id, is_published
  `;
}

export async function nextSortOrder() {
  const [row] = await getSql()`
    SELECT COALESCE(MAX(sort_order), 5)::int AS max_order
    FROM stages
    WHERE is_royal_arena = FALSE
  `;
  return Number(row?.max_order ?? 5) + 1;
}

export function insertStage(stage: NewStage, nextSortOrder: number) {
  const { stageId, title, monsterName, monsterSprite, description } = stage;
  return getSql()`
    INSERT INTO stages (
      id,
      slug,
      title,
      monster_name,
      monster_sprite,
      description,
      is_royal_arena,
      is_published,
      sort_order
    )
    VALUES (
      ${stageId},
      ${stageId},
      ${title},
      ${monsterName},
      ${monsterSprite},
      ${description},
      FALSE,
      TRUE,
      ${nextSortOrder}
    )
    RETURNING *
  `;
}

export function upsertStage(stage: StageUpdate) {
  const { stageId, slug, title, monsterName, monsterSprite, description, isPublished, sortOrder } = stage;
  return getSql()`
    INSERT INTO stages (
      id,
      slug,
      title,
      monster_name,
      monster_sprite,
      description,
      is_royal_arena,
      is_published,
      sort_order
    )
    VALUES (
      ${stageId},
      ${slug},
      ${title},
      ${monsterName},
      ${monsterSprite},
      ${description},
      FALSE,
      ${isPublished},
      ${sortOrder}
    )
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title,
      monster_name = EXCLUDED.monster_name,
      monster_sprite = EXCLUDED.monster_sprite,
      description = EXCLUDED.description,
      is_published = EXCLUDED.is_published,
      sort_order = EXCLUDED.sort_order
    RETURNING *, 0::int AS question_count
  `;
}

export async function deleteStageWithProgress(stageId: string) {
  await getSql()`DELETE FROM stages WHERE id = ${stageId}`;
  // Cascading stage_progress deletions also change the leaderboard.
  await getSql()`
    UPDATE players p
    SET
      total_score = COALESCE(
        (SELECT SUM(best_score)::int FROM stage_progress sp WHERE sp.player_id = p.id),
        0
      ),
      stages_cleared = COALESCE(
        (SELECT COUNT(*)::int FROM stage_progress sp WHERE sp.player_id = p.id AND sp.cleared = TRUE),
        0
      )
  `;
}
