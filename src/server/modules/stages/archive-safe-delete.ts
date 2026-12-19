import { getSql } from '@/server/db/client';
import { conflict } from '@/server/http/errors';
import type { StageUpdate } from './schema';

export async function availableStageId(baseId: string): Promise<string> {
  const prefix = `${baseId}-%`;
  const rows = await getSql()`
    SELECT id AS stage_id FROM stages WHERE id = ${baseId} OR id LIKE ${prefix}
    UNION
    SELECT DISTINCT stage_id FROM stage_progress WHERE stage_id = ${baseId} OR stage_id LIKE ${prefix}
    UNION
    SELECT slug AS stage_id FROM stages WHERE slug = ${baseId} OR slug LIKE ${prefix}
  `;
  const reserved = new Set(rows.map((row) => row.stage_id));
  let candidate = baseId;
  for (let n = 2; reserved.has(candidate); n++) candidate = `${baseId}-${n}`;
  return candidate;
}

// A concurrent create can claim the ID after the lookup. Never upsert over it.
export function insertGeneratedStage(stage: StageUpdate) {
  return getSql()`
    INSERT INTO stages (id, slug, title, monster_name, monster_sprite, description,
      is_royal_arena, is_published, sort_order)
    SELECT ${stage.stageId}, ${stage.slug}, ${stage.title}, ${stage.monsterName}, ${stage.monsterSprite},
      ${stage.description}, FALSE, ${stage.isPublished}, ${stage.sortOrder}
    WHERE NOT EXISTS (SELECT 1 FROM stage_progress WHERE stage_id = ${stage.stageId})
    ON CONFLICT DO NOTHING RETURNING *
  `;
}

export async function deleteStageWithActiveProgress(stageId: string) {
  // A battle holds a shared lock on settings. Waiting for it would leave this
  // statement with a snapshot that predates the newly inserted progress.
  return getSql()`
    WITH k AS (
      SELECT active_session_id FROM kingdom_settings WHERE id = 1 FOR UPDATE NOWAIT
    ), removed_stage AS (
      DELETE FROM stages s USING k, classroom_sessions cs
      WHERE s.id = ${stageId} AND s.is_royal_arena = FALSE
        AND cs.id = k.active_session_id AND cs.status = 'active' AND cs.is_active = TRUE
      RETURNING s.id
    ), removed_progress AS (
      DELETE FROM stage_progress sp USING removed_stage s, players p, classroom_sessions cs, k
      WHERE sp.stage_id = s.id AND sp.player_id = p.id AND p.session_id = cs.id
        AND cs.id = k.active_session_id AND cs.status = 'active' AND cs.is_active = TRUE
      RETURNING sp.player_id, sp.stage_id
    ), updated AS (
      UPDATE players p SET (total_score, stages_cleared) = (
        SELECT COALESCE(ROUND((AVG(x.best_score) FILTER (WHERE x.cleared))::numeric, 2), 0), COUNT(*) FILTER (WHERE x.cleared)
        FROM stage_progress x WHERE x.player_id = p.id AND x.stage_id <> removed.stage_id
      ), score_rev = p.score_rev + 1
      FROM removed_progress removed WHERE p.id = removed.player_id RETURNING p.id
    )
    SELECT id FROM removed_stage
  `.catch((error: unknown) => {
    if (error && typeof error === 'object' && 'code' in error && error.code === '55P03') {
      throw conflict('Lớp học đang cập nhật kết quả. Vui lòng thử xóa ải lại.');
    }
    throw error;
  });
}
