import { getSql } from '@/server/db/client';

export function listPlayersByScore(sessionId: string) {
  return getSql()`
    SELECT
      id,
      display_name,
      avatar_id,
      total_score,
      stages_cleared
    FROM players
    WHERE session_id = ${sessionId}::uuid
    ORDER BY total_score DESC, stages_cleared DESC, updated_at ASC, id ASC
  `;
}

export function readSessionLeaderboard(sessionId: string) {
  return getSql()`
    SELECT cs.id AS session_id, cs.name AS session_name, cs.status, cs.archived_at,
      cs.updated_at AS session_updated_at, cs.school_year, cs.semester, cs.grade_label,
      p.id, p.display_name, p.avatar_id, p.total_score, p.stages_cleared
    FROM classroom_sessions cs LEFT JOIN players p ON p.session_id = cs.id
    WHERE cs.id = ${sessionId}::uuid
    ORDER BY p.total_score DESC, p.stages_cleared DESC, p.updated_at ASC, p.id ASC
  `;
}
