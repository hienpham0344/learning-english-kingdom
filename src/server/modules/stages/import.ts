import { parseImportedQuestions } from '@/lib/import-parser';
import { ensureSchemaAndSeed } from '@/server/db/bootstrap';
import { badRequest } from '@/server/http/errors';
import { countForStage } from '@/server/modules/questions/repository';
import { insertQuestions } from '@/server/modules/questions/service';
import type { ImportQuestionsRequest } from '@/types/kingdom';
import { mapStageSummaryRow, slugifyStageId } from './mapper';
import { findRegularStage, insertStage, nextSortOrder } from './repository';
import { resolveMonsterSprite } from './schema';

async function resolveTarget(body: Partial<ImportQuestionsRequest>, count: number) {
  const existingId = String(body.stageId ?? '').trim();
  if (existingId) {
    const [row] = await findRegularStage(existingId);
    if (!row) throw badRequest('Ải đích không tồn tại hoặc không cho phép nạp trực tiếp.');
    return { stageId: existingId, stage: mapStageSummaryRow(row) };
  }

  const title = String(body.newStageTitle ?? '').trim() || 'Ải Đề Cương Giáo Viên';
  const stageId = slugifyStageId(title, 'import-stage');
  const [row] = await insertStage({
    stageId,
    title,
    monsterName: String(body.monsterName ?? '').trim() || 'Quái Vật Đề Cương',
    monsterSprite: resolveMonsterSprite(body.monsterSprite, 'castle-goblin'),
    description: `Bộ ${count} câu hỏi do Giáo viên nạp vào Tiểu Vương Quốc.`,
  }, await nextSortOrder());
  return { stageId, stage: mapStageSummaryRow(row) };
}

export async function importQuestions(body: Partial<ImportQuestionsRequest>) {
  await ensureSchemaAndSeed();
  const rawText = String(body.rawText ?? '').trim();
  if (!rawText) {
    throw badRequest('Vui lòng dán nội dung câu hỏi hoặc bảng từ vựng từ Word/Excel.');
  }
  const parsed = parseImportedQuestions(rawText);
  if (!parsed.length) {
    throw badRequest(
      'Không nhận diện được câu hỏi hợp lệ. Hãy dán theo mẫu Excel (từ vựng [Tab] nghĩa) hoặc mẫu Word (Câu 1: ... A. ... B. ... Đáp án: A).',
    );
  }

  const { stageId, stage } = await resolveTarget(body, parsed.length);
  const questions = await insertQuestions(stageId, parsed, false);
  const [row] = await countForStage(stageId);
  stage.questionCount = Number(row?.cnt ?? questions.length);
  return { stageId, importedCount: questions.length, questions, stage };
}
