import { getSql } from '@/server/db/client';

export function listPublishedStages(playerId?: string) {
  if (playerId) {
    return getSql()`
      SELECT
        s.*,
        COALESCE(qc.cnt, 0)::int AS question_count,
        COALESCE(sp.best_score, 0)::int AS best_score,
        COALESCE(sp.stars, 0)::int AS stars,
        COALESCE(sp.cleared, FALSE) AS cleared
      FROM stages s
      LEFT JOIN (
        SELECT stage_id, COUNT(*)::int AS cnt
        FROM questions
        GROUP BY stage_id
      ) qc ON qc.stage_id = s.id
      LEFT JOIN stage_progress sp
        ON sp.stage_id = s.id AND sp.player_id = ${playerId}::uuid
      WHERE s.is_published = TRUE
      ORDER BY s.is_royal_arena ASC, s.sort_order ASC, s.created_at ASC
    `;
  }
  return getSql()`
    SELECT
      s.*,
      COALESCE(qc.cnt, 0)::int AS question_count,
      0::int AS best_score,
      0::int AS stars,
      FALSE AS cleared
    FROM stages s
    LEFT JOIN (
      SELECT stage_id, COUNT(*)::int AS cnt
      FROM questions
      GROUP BY stage_id
    ) qc ON qc.stage_id = s.id
    WHERE s.is_published = TRUE
    ORDER BY s.is_royal_arena ASC, s.sort_order ASC, s.created_at ASC
  `;
}
