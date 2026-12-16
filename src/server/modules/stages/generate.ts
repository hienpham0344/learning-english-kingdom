import { isQuestionType } from '@/lib/question-validation';
import { generateStageQuestionsWithAi } from '@/server/ai/generate';
import { sanitizeStageInputs, sanitizeTopic } from '@/server/ai/stage-harness';
import { ensureSchemaAndSeed } from '@/server/db/bootstrap';
import { badRequest } from '@/server/http/errors';
import { insertQuestions } from '@/server/modules/questions/service';
import type { AiGenerateQuestionsRequest } from '@/types/kingdom';
import { mapStageSummaryRow, slugifyStageId } from './mapper';
import { insertStage, nextSortOrder } from './repository';
import { resolveMonsterSprite } from './schema';

export async function generateStage(body: Partial<AiGenerateQuestionsRequest>) {
  await ensureSchemaAndSeed();
  const topic = sanitizeTopic(String(body.topic ?? ''));
  if (!topic) throw badRequest('Vui lòng nhập chủ đề hoặc từ vựng để AI tạo đề.');

  const { questionTypes } = body;
  if (questionTypes !== undefined && (
    !Array.isArray(questionTypes) || !questionTypes.length || !questionTypes.every(isQuestionType)
  )) {
    throw badRequest('Vui lòng chọn ít nhất một loại câu hỏi hợp lệ.');
  }

  const monsterSprite = resolveMonsterSprite(body.monsterSprite, 'chalk-golem');
  const questionCount = Math.min(15, Math.max(3, Math.floor(Number(body.questionCount) || 6)));
  const rawTitle = String(body.stageTitle ?? '').trim() || `Ải AI: ${topic.split('\n')[0].slice(0, 42)}`;
  const rawMonsterName = String(body.monsterName ?? '').trim() || 'Quái Vật Tri Thức AI';
  const rawDescription = String(body.description ?? '').trim() ||
    `Chinh phục thử thách Tiếng Anh 6 theo chủ đề: ${topic.replace(/\s+/g, ' ').slice(0, 120)}`;
  const sanitized = sanitizeStageInputs({
    topic,
    stageTitle: rawTitle,
    monsterName: rawMonsterName,
    monsterSprite,
    description: rawDescription,
    questionCount,
  });
  const title = sanitized.stageTitle || `Ải AI: ${sanitized.topic.split('\n')[0].slice(0, 42)}`;
  const monsterName = sanitized.monsterName || 'Quái Vật Tri Thức AI';
  const description = sanitized.description ||
    `Chinh phục thử thách Tiếng Anh 6 theo chủ đề: ${sanitized.topic.replace(/\s+/g, ' ').slice(0, 120)}`;
  const generated = await generateStageQuestionsWithAi({
    topic: sanitized.topic,
    stageTitle: title,
    monsterName,
    monsterSprite,
    description,
    questionCount,
    questionTypes,
  });

  const stageId = slugifyStageId(title, 'ai-stage');
  const [row] = await insertStage(
    { stageId, title, monsterName, monsterSprite, description },
    await nextSortOrder(),
  );
  const questions = await insertQuestions(stageId, generated.questions, true);
  const stage = mapStageSummaryRow({ ...row, question_count: questions.length });
  return { stage, questions, source: generated.source };
}
