import type { ScoreBattleRunResult } from '@/lib/ranking';
import { getSql } from '@/server/db/client';

export function loadRoyalQuestions(validIds: string[], sessionId?: string) {
  return getSql()`
    SELECT q.*
    FROM questions q
    JOIN stages s ON s.id = q.stage_id
    WHERE q.id = ANY(${validIds}::uuid[])
      AND s.is_published = TRUE
      AND s.is_royal_arena = FALSE
      AND (
        ${sessionId ?? null}::uuid IS NULL
        OR NOT COALESCE(
          (SELECT cs.uses_custom_playlist FROM classroom_sessions cs WHERE cs.id = ${sessionId ?? null}::uuid),
          FALSE
        )
        OR EXISTS (
          SELECT 1 FROM classroom_session_stages css
          WHERE css.session_id = ${sessionId ?? null}::uuid AND css.stage_id = s.id
        )
      )
  `;
}

// A statement waiting on another submission still sees its original progress snapshot.
// Check the revision under the player lock, so a stale attempt can retry without writing.
export function saveBattle(
  playerToken: string, stageId: string, scoreRev: string, scored: ScoreBattleRunResult,
) {
  return getSql()`
    WITH k AS (
      SELECT active_session_id FROM kingdom_settings WHERE id = 1 FOR SHARE
    ), g AS (
      SELECT p.id AS player_id, s.id AS stage_id, s.title, s.slug, s.monster_name, s.monster_sprite,
        s.sort_order, prev.best_score AS prev_best_score,
        ${scored.runScore}::numeric(10,2) AS earned_score, ${scored.stars}::int AS stars, ${scored.cleared}::boolean AS cleared
      FROM k JOIN classroom_sessions c ON c.id = k.active_session_id AND c.status = 'active' AND c.is_active = TRUE
      JOIN players p ON p.session_id = c.id AND p.player_token = ${playerToken}
      JOIN stages s ON s.id = ${stageId} AND s.is_published = TRUE
        AND (
          NOT c.uses_custom_playlist
          OR EXISTS (
            SELECT 1 FROM classroom_session_stages css
            WHERE css.session_id = c.id AND css.stage_id = s.id
          )
        )
      LEFT JOIN stage_progress prev ON prev.player_id = p.id AND prev.stage_id = s.id
      WHERE p.score_rev = ${scoreRev}::bigint
      FOR UPDATE OF p FOR SHARE OF c, s
    ), u AS (
      INSERT INTO stage_progress (player_id, stage_id, best_score, stars, attempts, cleared, updated_at,
        stage_title_snapshot, stage_slug_snapshot, monster_name_snapshot, monster_sprite_snapshot, stage_sort_order_snapshot)
      SELECT player_id, stage_id, earned_score, stars, 1, cleared, NOW(),
        title, slug, monster_name, monster_sprite, sort_order FROM g
      ON CONFLICT (player_id, stage_id) DO UPDATE SET
        best_score = GREATEST(stage_progress.best_score, EXCLUDED.best_score),
        stars = GREATEST(stage_progress.stars, EXCLUDED.stars),
        attempts = stage_progress.attempts + 1,
        cleared = stage_progress.cleared OR EXCLUDED.cleared,
        updated_at = NOW(),
        stage_title_snapshot = EXCLUDED.stage_title_snapshot,
        stage_slug_snapshot = EXCLUDED.stage_slug_snapshot,
        monster_name_snapshot = EXCLUDED.monster_name_snapshot,
        monster_sprite_snapshot = EXCLUDED.monster_sprite_snapshot,
        stage_sort_order_snapshot = EXCLUDED.stage_sort_order_snapshot
      RETURNING player_id, stage_id, best_score, stars, attempts, cleared
    )
    UPDATE players p SET
      (total_score, stages_cleared) = (
        SELECT
          COALESCE(
            ROUND(
              (
                (COALESCE(SUM(x.best_score) FILTER (WHERE x.cleared), 0) + CASE WHEN u.cleared THEN u.best_score ELSE 0 END)::numeric
                / NULLIF(COUNT(*) FILTER (WHERE x.cleared) + CASE WHEN u.cleared THEN 1 ELSE 0 END, 0)
              ),
              2
            ),
            0
          ),
          COUNT(*) FILTER (WHERE x.cleared) + CASE WHEN u.cleared THEN 1 ELSE 0 END
        FROM stage_progress x WHERE x.player_id = u.player_id AND x.stage_id <> u.stage_id
      ),
      score_rev = p.score_rev + 1, updated_at = NOW()
    FROM u JOIN g ON g.player_id = u.player_id WHERE p.id = u.player_id
    RETURNING p.total_score::float8 AS total_score, u.best_score::float8 AS best_score, g.cleared AND g.earned_score > COALESCE(g.prev_best_score, 0) AS is_record
  `;
}
