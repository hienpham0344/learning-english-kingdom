import { getSql } from '@/server/db/client';

export function findExplanation(questionId: string, wrongNorm: string) {
  return getSql()`
    SELECT ai_reply
    FROM ai_explanation_cache
    WHERE question_id = ${questionId}::uuid
      AND wrong_answer_norm = ${wrongNorm}
    LIMIT 1
  `;
}

export function saveExplanation(
  questionId: string,
  wrongNorm: string,
  aiReply: string,
  provider: string,
) {
  return getSql()`
    INSERT INTO ai_explanation_cache (
      question_id,
      wrong_answer_norm,
      ai_reply,
      provider
    )
    VALUES (
      ${questionId}::uuid,
      ${wrongNorm},
      ${aiReply},
      ${provider}
    )
    ON CONFLICT (question_id, wrong_answer_norm) DO NOTHING
  `;
}
