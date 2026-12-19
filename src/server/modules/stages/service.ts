import { ensureSchemaAndSeed } from '@/server/db/bootstrap';
import { badRequest, conflict, notFound } from '@/server/http/errors';
import { mapQuestionRow } from '@/server/modules/questions/mapper';
import { listQuestions } from '@/server/modules/questions/repository';
import {
  deleteQuestion,
  getPublishedRegularQuestionCount,
  saveQuestion,
} from '@/server/modules/questions/service';
import type { QuestionItem } from '@/types/kingdom';
import { availableStageId, deleteStageWithActiveProgress, insertGeneratedStage } from './archive-safe-delete';
import { mapStageSummaryRow, slugifyStageId } from './mapper';
import * as stages from './repository';
import { resolveMonsterSprite } from './schema';

export async function listTeacherStages() {
  await ensureSchemaAndSeed();
  const stageRows = await stages.listStages();
  const questionRows = await listQuestions();
  const byStage = new Map<string, QuestionItem[]>();
  for (const row of questionRows) {
    const item = mapQuestionRow(row);
    const list = byStage.get(item.stageId) ?? [];
    list.push(item);
    byStage.set(item.stageId, list);
  }

  const count = await getPublishedRegularQuestionCount();
  return {
    stages: stageRows.map((row) => {
      const stage = mapStageSummaryRow(row, count);
      return { ...stage, questions: byStage.get(stage.id) ?? [] };
    }),
  };
}

async function togglePublish(body: Record<string, unknown>) {
  const stageId = String(body.stageId ?? '').trim();
  if (!stageId) throw badRequest('Thiếu mã ải (stageId).');
  const explicit = typeof body.isPublished === 'boolean' ? body.isPublished : null;
  const [row] = await stages.togglePublish(stageId, explicit);
  if (!row) throw notFound('Không tìm thấy ải cần cập nhật.');
  return { stageId: String(row.id), isPublished: Boolean(row.is_published) };
}

async function saveStage(body: Record<string, unknown>) {
  const input = body.stage && typeof body.stage === 'object'
    ? body.stage as Record<string, unknown> : body;
  const title = String(input.title ?? '').trim();
  if (!title) throw badRequest('Vui lòng nhập tên ải.');

  const explicitId = String(input.id ?? '').trim();
  const stageId = explicitId || await availableStageId(slugifyStageId(title, 'custom'));
  const order = Number(input.sortOrder ?? NaN);
  const save = explicitId ? stages.upsertStage : insertGeneratedStage;
  const [row] = await save({
    stageId,
    title,
    slug: String(input.slug ?? '').trim() || stageId,
    monsterName: String(input.monsterName ?? '').trim() || 'Quái Vật Tri Thức',
    monsterSprite: resolveMonsterSprite(input.monsterSprite, 'chalk-golem'),
    description: String(input.description ?? '').trim() || `Ải thử thách Tiếng Anh 6: ${title}`,
    isPublished: typeof input.isPublished === 'boolean' ? input.isPublished : true,
    sortOrder: Number.isFinite(order) ? order : await stages.nextSortOrder(),
  });
  if (!row) throw conflict('Mã ải hoặc đường dẫn đã được sử dụng. Vui lòng thử lại.');
  return { stage: mapStageSummaryRow(row) };
}

export async function manageStage(body: Record<string, unknown>) {
  await ensureSchemaAndSeed();
  const action = String(body.action ?? '').trim();
  switch (action) {
    case 'toggle_publish':
      return togglePublish(body);
    case 'upsert_stage':
      return saveStage(body);
    case 'add_question':
    case 'update_question':
      return saveQuestion(body, action === 'update_question');
    case 'delete_question':
      return deleteQuestion(String(body.questionId ?? '').trim());
    default:
      throw badRequest(`Hành động không hợp lệ: ${action}`);
  }
}

export async function deleteStage(stageId: string) {
  await ensureSchemaAndSeed();
  if (!stageId) throw badRequest('Thiếu mã ải (stageId) cần xóa.');
  const [row] = await stages.findStage(stageId);
  if (!row) throw notFound('Không tìm thấy ải cần xóa.');
  if (row.is_royal_arena) {
    throw badRequest('Không thể xóa Đấu Trường Hoàng Gia mặc định của Vương Quốc!');
  }
  const [deleted] = await deleteStageWithActiveProgress(stageId);
  if (!deleted) throw notFound('Không tìm thấy ải cần xóa.');
  return { deleted: true, stageId };
}
