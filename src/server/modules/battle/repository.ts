import type { ScoreBattleRunResult } from '@/lib/ranking';
import { getSql } from '@/server/db/client';

export function loadRoyalQuestions(validIds: string[]) {
  return getSql()`
    SELECT q.*
    FROM questions q
    JOIN stages s ON s.id = q.stage_id
    WHERE q.id = ANY(${validIds}::uuid[])
      AND s.is_published = TRUE
      AND s.is_royal_arena = FALSE
  `;
}

export function getPreviousBest(playerId: string, resolvedStageId: string) {
  return getSql()`
    SELECT best_score
    FROM stage_progress
    WHERE player_id = ${playerId}::uuid AND stage_id = ${resolvedStageId}
    LIMIT 1
  `;
}

export function saveProgress(
  playerId: string,
  resolvedStageId: string,
  scored: ScoreBattleRunResult,
) {
  return getSql()`
    INSERT INTO stage_progress (
      player_id,
      stage_id,
      best_score,
      stars,
      attempts,
      cleared,
      updated_at
    )
    VALUES (
      ${playerId}::uuid,
      ${resolvedStageId},
      ${scored.runScore},
      ${scored.stars},
      1,
      ${scored.cleared},
      NOW()
    )
    ON CONFLICT (player_id, stage_id) DO UPDATE SET
      best_score = GREATEST(stage_progress.best_score, EXCLUDED.best_score),
      stars = GREATEST(stage_progress.stars, EXCLUDED.stars),
      attempts = stage_progress.attempts + 1,
      cleared = stage_progress.cleared OR EXCLUDED.cleared,
      updated_at = NOW()
    RETURNING best_score
  `;
}

export function recalculatePlayerScore(playerId: string) {
  return getSql()`
    UPDATE players
    SET
      total_score = COALESCE(
        (SELECT SUM(best_score)::int FROM stage_progress WHERE player_id = ${playerId}::uuid),
        0
      ),
      stages_cleared = COALESCE(
        (SELECT COUNT(*)::int FROM stage_progress WHERE player_id = ${playerId}::uuid AND cleared = TRUE),
        0
      ),
      updated_at = NOW()
    WHERE id = ${playerId}::uuid
    RETURNING total_score
  `;
}
