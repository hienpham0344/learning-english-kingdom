import type { ParsedImportQuestion } from '@/lib/import-parser';
import { getSql } from '@/server/db/client';
import { serializeAcceptedAnswers } from './mapper';

export function listQuestions() {
  return getSql()`
    SELECT *
    FROM questions
    ORDER BY created_at ASC, id ASC
  `;
}

export function findQuestion(questionId: string) {
  return getSql()`
    SELECT *
    FROM questions
    WHERE id = ${questionId}::uuid
    LIMIT 1
  `;
}

export function findPublishedTutorQuestion(questionId: string) {
  return getSql()`
    SELECT q.*
    FROM questions q JOIN stages s ON s.id = q.stage_id
    WHERE q.id = ${questionId}::uuid
      AND (
        s.is_published = TRUE
        OR EXISTS (
          SELECT 1
          FROM stage_game_rooms r
          WHERE r.stage_id = q.stage_id
            AND r.status = 'open'
        )
      )
    LIMIT 1
  `;
}

// General study and Royal Arena share the published regular pool. Only sample prompts are needed.
export function listStudyQuestions(stageId?: string) {
  return getSql()`
    SELECT q.question_type, q.correct_answer, q.accepted_answers,
      CASE WHEN row_number() OVER (ORDER BY q.created_at, q.id) <= 12 THEN left(q.prompt, 500) END AS prompt
    FROM questions q JOIN stages s ON s.id = q.stage_id
    LEFT JOIN kingdom_settings k ON k.id = 1
    LEFT JOIN classroom_sessions cs ON cs.id = k.active_session_id
    WHERE s.is_published = TRUE AND s.is_royal_arena = FALSE
      AND (${stageId ?? null}::text IS NULL OR s.id = ${stageId ?? null})
      AND (
        cs.id IS NULL
        OR NOT cs.uses_custom_playlist
        OR EXISTS (
          SELECT 1 FROM classroom_session_stages css
          WHERE css.session_id = cs.id AND css.stage_id = s.id
        )
      )
    ORDER BY q.created_at, q.id
  `;
}

export function countPublishedRegular(sessionId?: string) {
  return getSql()`
    SELECT COUNT(*)::int AS cnt
    FROM questions q
    JOIN stages s ON s.id = q.stage_id
    WHERE s.is_published = TRUE AND s.is_royal_arena = FALSE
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

export function countForStage(stageId: string) {
  return getSql()`
    SELECT COUNT(*)::int AS cnt FROM questions WHERE stage_id = ${stageId}
  `;
}

export function sampleRoyalQuestions(sessionId?: string) {
  return getSql()`
    SELECT q.*
    FROM questions q
    JOIN stages s ON s.id = q.stage_id
    WHERE s.is_published = TRUE AND s.is_royal_arena = FALSE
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
    ORDER BY RANDOM()
    LIMIT 12
  `;
}

export function listStageQuestions(stageId: string) {
  return getSql()`
    SELECT q.*
    FROM questions q
    WHERE q.stage_id = ${stageId}
    ORDER BY q.created_at ASC, q.id ASC
  `;
}

export function insertQuestion(stageId: string, q: ParsedImportQuestion) {
  const optionsJson = q.options ? JSON.stringify(q.options) : null;
  return getSql()`
    INSERT INTO questions (
      stage_id,
      question_type,
      prompt,
      tts_text,
      options,
      correct_answer,
      accepted_answers,
      explanation_vi,
      points
    )
    VALUES (
      ${stageId},
      ${q.questionType},
      ${q.prompt},
      ${q.ttsText},
      ${optionsJson}::jsonb,
      ${q.correctAnswer},
      ${serializeAcceptedAnswers(q)}::jsonb,
      ${q.explanationVi},
      ${q.points}
    )
    RETURNING *
  `;
}

export function updateQuestion(stageId: string, questionId: string, q: ParsedImportQuestion) {
  const { questionType, prompt, options, correctAnswer, ttsText, explanationVi, points } = q;
  const optionsJson = options ? JSON.stringify(options) : null;
  const acceptedAnswersJson = serializeAcceptedAnswers(q);
  // Invalidate explanations only if the matching question was actually updated.
  return getSql()`
    WITH updated_question AS (
      UPDATE questions
      SET question_type = ${questionType},
          prompt = ${prompt},
          tts_text = ${ttsText},
          options = ${optionsJson}::jsonb,
          correct_answer = ${correctAnswer},
          accepted_answers = ${acceptedAnswersJson}::jsonb,
          explanation_vi = ${explanationVi},
          points = ${points}
      WHERE id = ${questionId}::uuid AND stage_id = ${stageId}
      RETURNING *
    ), cleared_cache AS (
      DELETE FROM ai_explanation_cache
      WHERE question_id IN (SELECT id FROM updated_question)
    )
    SELECT * FROM updated_question
  `;
}

export function deleteQuestion(questionId: string) {
  return getSql()`
    DELETE FROM questions
    WHERE id = ${questionId}::uuid
  `;
}
