import { explainWrongAnswer } from '@/server/ai/explain';
import { badRequest, notFound } from '@/server/http/errors';
import { mapQuestionRow } from '@/server/modules/questions/mapper';
import { findQuestion } from '@/server/modules/questions/repository';
import { UUID_REGEX } from '@/server/modules/questions/schema';
import { getKingdomSettings } from '@/server/modules/settings/service';
import type { AiExplainRequest } from '@/types/kingdom';

export async function explainAnswer(body: AiExplainRequest) {
  const questionId = typeof body.questionId === 'string' ? body.questionId.trim() : '';
  if (!UUID_REGEX.test(questionId)) throw badRequest('Mã câu hỏi không hợp lệ.');

  const settings = await getKingdomSettings();
  const [row] = await findQuestion(questionId);
  if (!row) throw notFound('Không tìm thấy câu hỏi cần giải thích.');

  return explainWrongAnswer({
    question: mapQuestionRow(row),
    wrongAnswer: body.wrongAnswer,
    npcName: settings.npc_name,
  });
}
