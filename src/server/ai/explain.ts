import type { AiExplainResponse, QuestionItem } from '@/types/kingdom';
import * as tutorHarness from './tutor-harness';

export async function explainWrongAnswer(params: {
  question: QuestionItem;
  wrongAnswer: unknown;
  npcName?: string | null;
}): Promise<AiExplainResponse> {
  return tutorHarness.explainWrongAnswerHardened(params);
}
