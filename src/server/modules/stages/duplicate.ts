import { z } from 'zod';
import type { ParsedImportQuestion } from '@/lib/import-parser';
import { ensureSchemaAndSeed } from '@/server/db/bootstrap';
import { getSql } from '@/server/db/client';
import { badRequest, conflict, notFound } from '@/server/http/errors';
import { mapQuestionRow } from '@/server/modules/questions/mapper';
import { listStageQuestions } from '@/server/modules/questions/repository';
import { insertQuestions } from '@/server/modules/questions/service';
import type { DuplicateStageResponse } from '@/types/game-room';
import { availableStageId, insertGeneratedStage } from './archive-safe-delete';
import { mapStageSummaryRow, slugifyStageId } from './mapper';
import { nextSortOrder } from './repository';
import { resolveMonsterSprite } from './schema';

const CANONICAL_UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const duplicateStageSchema = z.object({
  title: z.string().trim().max(120).optional(),
  monsterName: z.string().trim().max(120).optional(),
  monsterSprite: z.string().trim().max(80).optional(),
  description: z.string().trim().max(500).optional(),
  isPublished: z.boolean().optional(),
  questionIds: z.array(z.string().trim().regex(CANONICAL_UUID_REGEX)).max(200).optional(),
});

export async function parseOptionalDuplicateBody(request: Request): Promise<unknown> {
  const raw = (await request.text()).trim();
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw badRequest('Nội dung JSON không hợp lệ.');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw badRequest('Nội dung yêu cầu phải là một đối tượng JSON.');
  }
  return parsed;
}

export function parseDuplicateStageInput(stageId: string, body: unknown) {
  const normalizedStageId = String(stageId ?? '').trim();
  if (!normalizedStageId || normalizedStageId.length > 120) {
    throw badRequest('Mã ải nguồn không hợp lệ.');
  }

  const parsed = duplicateStageSchema.safeParse(body ?? {});
  if (!parsed.success) {
    throw badRequest('Thông tin nhân bản phần câu hỏi không hợp lệ.');
  }

  return {
    sourceStageId: normalizedStageId,
    input: parsed.data,
  };
}

function findAnyStageById(stageId: string) {
  return getSql()`
    SELECT *
    FROM stages
    WHERE id = ${stageId}
    LIMIT 1
  `;
}

function toImportQuestion(row: Record<string, unknown>): ParsedImportQuestion {
  const item = mapQuestionRow(row, false);
  return {
    questionType: item.questionType,
    prompt: item.prompt,
    ttsText: item.ttsText ?? null,
    options: item.options ?? null,
    correctAnswer: item.correctAnswer,
    acceptedAnswers: item.acceptedAnswers ?? null,
    explanationVi: item.explanationVi,
    points: item.points,
  };
}

export async function duplicateStagePart(
  rawStageId: string,
  rawBody: unknown,
): Promise<DuplicateStageResponse> {
  const { sourceStageId, input } = parseDuplicateStageInput(rawStageId, rawBody);
  await ensureSchemaAndSeed();

  const [sourceStage] = await findAnyStageById(sourceStageId);
  if (!sourceStage) {
    throw notFound('Không tìm thấy ải nguồn để nhân bản.');
  }
  if (Boolean(sourceStage.is_royal_arena)) {
    throw badRequest('Không thể nhân bản Đấu Trường Hoàng Gia.');
  }

  const sourceQuestionRows = await listStageQuestions(sourceStageId);
  let selectedRows: Record<string, unknown>[] = sourceQuestionRows;

  if (input.questionIds !== undefined) {
    const byId = new Map(
      sourceQuestionRows.map((row) => [String(row.id).toLowerCase(), row]),
    );
    selectedRows = [];
    const seen = new Set<string>();
    for (const qId of input.questionIds) {
      const key = qId.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const found = byId.get(key);
      if (!found) {
        throw badRequest('Một hoặc nhiều câu hỏi được chọn không thuộc ải nguồn.');
      }
      selectedRows.push(found);
    }
  }

  const sourceTitle = String(sourceStage.title ?? '').trim() || 'Ải câu hỏi';
  const title = input.title || `${sourceTitle} (Bản sao)`;
  const monsterName = input.monsterName || String(sourceStage.monster_name ?? 'Quái Vật Tri Thức');
  const monsterSprite = resolveMonsterSprite(
    input.monsterSprite || sourceStage.monster_sprite,
    'chalk-golem',
  );
  const description =
    input.description !== undefined
      ? input.description
      : String(sourceStage.description ?? '');
  const isPublished =
    typeof input.isPublished === 'boolean'
      ? input.isPublished
      : Boolean(sourceStage.is_published);
  const sortOrder = await nextSortOrder();

  let createdStageRow: Record<string, unknown> | undefined;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const candidateId = await availableStageId(slugifyStageId(title, 'part'));
    const [row] = await insertGeneratedStage({
      stageId: candidateId,
      slug: candidateId,
      title,
      monsterName,
      monsterSprite,
      description,
      isPublished,
      sortOrder,
    });
    if (row) {
      createdStageRow = row;
      break;
    }
  }

  if (!createdStageRow) {
    throw conflict('Không thể khởi tạo mã phần câu hỏi mới. Vui lòng thử lại.');
  }

  const newStageId = String(createdStageRow.id);
  const itemsToCopy = selectedRows.map(toImportQuestion);
  const copiedQuestions = await insertQuestions(newStageId, itemsToCopy, false);

  const stageSummary = mapStageSummaryRow({
    ...createdStageRow,
    question_count: copiedQuestions.length,
  });

  return {
    stage: {
      ...stageSummary,
      questions: copiedQuestions,
    },
    sourceStageId,
    copiedQuestionCount: copiedQuestions.length,
  };
}
