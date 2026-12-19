import { getSql } from '@/server/db/client';

export function listPublishedStages(playerId?: string, sessionId?: string) {
  if (playerId) {
    return getSql()`
      SELECT
        s.*,
        COALESCE(qc.cnt, 0)::int AS question_count,
        COALESCE(sp.best_score, 0)::float8 AS best_score,
        COALESCE(sp.stars, 0)::int AS stars,
        COALESCE(sp.cleared, FALSE) AS cleared
      FROM stages s
      LEFT JOIN classroom_sessions cs ON cs.id = ${sessionId ?? null}::uuid
      LEFT JOIN classroom_session_stages css ON css.session_id = cs.id AND css.stage_id = s.id
      LEFT JOIN (
        SELECT stage_id, COUNT(*)::int AS cnt
        FROM questions
        GROUP BY stage_id
      ) qc ON qc.stage_id = s.id
      LEFT JOIN stage_progress sp
        ON sp.stage_id = s.id AND sp.player_id = ${playerId}::uuid
      WHERE s.is_published = TRUE
        AND (cs.id IS NULL OR NOT cs.uses_custom_playlist OR css.stage_id IS NOT NULL)
      ORDER BY s.is_royal_arena ASC, COALESCE(css.sort_order, s.sort_order) ASC, s.sort_order ASC, s.created_at ASC
    `;
  }
  return getSql()`
    SELECT
      s.*,
      COALESCE(qc.cnt, 0)::int AS question_count,
      0::float8 AS best_score,
      0::int AS stars,
      FALSE AS cleared
    FROM stages s
    LEFT JOIN classroom_sessions cs ON cs.id = ${sessionId ?? null}::uuid
    LEFT JOIN classroom_session_stages css ON css.session_id = cs.id AND css.stage_id = s.id
    LEFT JOIN (
      SELECT stage_id, COUNT(*)::int AS cnt
      FROM questions
      GROUP BY stage_id
    ) qc ON qc.stage_id = s.id
    WHERE s.is_published = TRUE
      AND (cs.id IS NULL OR NOT cs.uses_custom_playlist OR css.stage_id IS NOT NULL)
    ORDER BY s.is_royal_arena ASC, COALESCE(css.sort_order, s.sort_order) ASC, s.sort_order ASC, s.created_at ASC
  `;
}
