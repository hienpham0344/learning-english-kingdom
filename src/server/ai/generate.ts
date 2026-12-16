import type { ParsedImportQuestion } from '@/lib/import-parser';
import type { AiGenerateQuestionsRequest } from '@/types/kingdom';
import * as stageHarness from './stage-harness';

export async function generateStageQuestionsWithAi(
  req: AiGenerateQuestionsRequest,
): Promise<{ questions: ParsedImportQuestion[]; source: 'ai' | 'fallback' }> {
  return stageHarness.generateStageQuestionsHardened(req);
}
