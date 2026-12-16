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

export function countPublishedRegular() {
  return getSql()`
    SELECT COUNT(*)::int AS cnt
    FROM questions q
    JOIN stages s ON s.id = q.stage_id
    WHERE s.is_published = TRUE AND s.is_royal_arena = FALSE
  `;
}

export function countForStage(stageId: string) {
  return getSql()`
    SELECT COUNT(*)::int AS cnt FROM questions WHERE stage_id = ${stageId}
  `;
}

export function sampleRoyalQuestions() {
  return getSql()`
    SELECT q.*
    FROM questions q
    JOIN stages s ON s.id = q.stage_id
    WHERE s.is_published = TRUE AND s.is_royal_arena = FALSE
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
