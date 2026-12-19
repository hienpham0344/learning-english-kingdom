import type { ParsedImportQuestion } from '@/lib/import-parser';
import { validateQuestionPayload } from '@/lib/question-validation';
import { badRequest, notFound } from '@/server/http/errors';
import type { QuestionItem } from '@/types/kingdom';
import { mapQuestionRow } from './mapper';
import * as questions from './repository';
import { UUID_REGEX } from './schema';

export async function getPublishedRegularQuestionCount(sessionId?: string): Promise<number> {
  const [row] = await questions.countPublishedRegular(sessionId);
  return Math.min(12, Number(row?.cnt ?? 0));
}

export async function insertQuestions(
  stageId: string,
  items: ParsedImportQuestion[],
  includeTokens: boolean,
) {
  const inserted: QuestionItem[] = [];
  for (const item of items) {
    const [row] = await questions.insertQuestion(stageId, item);
    inserted.push(mapQuestionRow(row, includeTokens));
  }
  return inserted;
}

export async function saveQuestion(body: Record<string, unknown>, update: boolean) {
  const stageId = String(body.stageId ?? '').trim();
  if (!stageId) throw badRequest('Thiếu mã ải (stageId).');
  const input = body.question && typeof body.question === 'object'
    ? body.question as Record<string, unknown> : body;
  const result = validateQuestionPayload(input);
  if (!result.ok) throw badRequest(result.error);

  const questionId = String(body.questionId ?? input.id ?? '').trim();
  if (update && !UUID_REGEX.test(questionId)) {
    throw badRequest('Mã câu hỏi (questionId) không hợp lệ.');
  }

  const [row] = update
    ? await questions.updateQuestion(stageId, questionId, result.data)
    : await questions.insertQuestion(stageId, result.data);
  if (!row) throw notFound('Không tìm thấy câu hỏi cần cập nhật.');
  return { ok: true, question: mapQuestionRow(row) };
}

export async function deleteQuestion(questionId: string) {
  if (!questionId) throw badRequest('Thiếu mã câu hỏi (questionId).');
  if (!UUID_REGEX.test(questionId)) throw badRequest('Mã câu hỏi (questionId) không hợp lệ.');
  await questions.deleteQuestion(questionId);
  return { deleted: true, questionId };
}
