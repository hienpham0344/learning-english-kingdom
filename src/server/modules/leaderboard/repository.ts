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
