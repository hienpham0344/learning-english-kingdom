import type { StageDraft } from '@/types/ai-studio';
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

export function findPublishedStage(stageId: string, playerId?: string, sessionId?: string) {
  if (playerId) {
    return getSql()`
      SELECT
        s.*,
        COALESCE(sp.best_score, 0)::float8 AS best_score,
        COALESCE(sp.stars, 0)::int AS stars,
        COALESCE(sp.cleared, FALSE) AS cleared
      FROM stages s
      LEFT JOIN stage_progress sp
        ON sp.stage_id = s.id AND sp.player_id = ${playerId}::uuid
      WHERE (s.id = ${stageId} OR s.slug = ${stageId})
        AND s.is_published = TRUE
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
      LIMIT 1
    `;
  }
  return getSql()`
    SELECT
      s.*,
      0::float8 AS best_score,
      0::int AS stars,
      FALSE AS cleared
    FROM stages s
    WHERE (s.id = ${stageId} OR s.slug = ${stageId})
      AND s.is_published = TRUE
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
        (SELECT ROUND(AVG(best_score)::numeric, 2) FROM stage_progress sp WHERE sp.player_id = p.id AND sp.cleared = TRUE),
        0
      ),
      stages_cleared = COALESCE(
        (SELECT COUNT(*)::int FROM stage_progress sp WHERE sp.player_id = p.id AND sp.cleared = TRUE),
        0
      )
  `;
}

export async function insertStageWithQuestions(stageId: string, slug: string, draft: StageDraft) {
  const { title, bossName, bossSprite, description } = draft.metadata;
  const payload = draft.questions.map((q) => ({
    question_type: q.type, prompt: q.prompt, correct_answer: q.correctAnswer,
    options: q.options.length ? q.options : undefined,
    accepted_answers: q.type === 'typing' && q.acceptedAnswers?.length ? q.acceptedAnswers : undefined,
    tts_text: q.ttsText?.trim() || null, explanation_vi: q.explanationVi, points: q.points ?? 100,
  }));

  // One parameterized statement is atomic on both the pg Pool and Neon HTTP runners.
  const [row] = await getSql()`
    WITH created_stage AS (
      INSERT INTO stages (id, slug, title, monster_name, monster_sprite, description,
                          is_royal_arena, is_published, sort_order)
      SELECT ${stageId}, ${slug}, ${title}, ${bossName}, ${bossSprite}, ${description},
             FALSE, TRUE, COALESCE(MAX(sort_order), 5) + 1
      FROM stages WHERE is_royal_arena = FALSE
      ON CONFLICT (id) DO NOTHING
      RETURNING *
    ), inserted_questions AS (
      INSERT INTO questions (stage_id, question_type, prompt, tts_text, options, correct_answer,
                             accepted_answers, explanation_vi, points, created_at)
      SELECT s.id, item->>'question_type', item->>'prompt', item->>'tts_text', item->'options',
             item->>'correct_answer', item->'accepted_answers', item->>'explanation_vi',
             (item->>'points')::int, s.created_at + (idx - 1) * INTERVAL '1 millisecond'
      FROM created_stage s
      CROSS JOIN jsonb_array_elements(${JSON.stringify(payload)}::jsonb) WITH ORDINALITY AS q(item, idx)
      RETURNING *
    )
    SELECT row_to_json(s) AS stage,
           (SELECT json_agg(q ORDER BY q.created_at, q.id) FROM inserted_questions q) AS questions
    FROM created_stage s
  `;
  if (row) return row;
  // ON CONFLICT can observe a concurrent commit invisible to this statement's snapshot.
  // A new statement sees the winner and its complete batch of questions.
  const [existing] = await getSql()`
    SELECT row_to_json(s) AS stage,
           (SELECT json_agg(q ORDER BY q.created_at, q.id) FROM questions q WHERE q.stage_id = s.id) AS questions
    FROM stages s WHERE s.id = ${stageId} AND s.slug = ${slug}
  `;
  return existing;
}
