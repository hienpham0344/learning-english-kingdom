import { ensureSchemaAndSeed } from '@/server/db/bootstrap';
import { badRequest, notFound } from '@/server/http/errors';
import { getPlayerProfileInSession } from '@/server/modules/players/service';
import { mapQuestionRow } from '@/server/modules/questions/mapper';
import { listStageQuestions, sampleRoyalQuestions } from '@/server/modules/questions/repository';
import { getKingdomSettings } from '@/server/modules/settings/service';
import { mapStageSummaryRow } from './mapper';
import { findPublishedStage } from './repository';

export async function getStageQuestions(stageId: string, playerToken: string) {
  await ensureSchemaAndSeed();
  let cleanStageId: string;
  try {
    cleanStageId = decodeURIComponent(stageId || '').trim();
  } catch {
    throw badRequest('Mã ải (stageId) không hợp lệ.');
  }
  if (!cleanStageId) throw badRequest('Thiếu mã ải (stageId).');

  const settings = await getKingdomSettings();
  const player = await getPlayerProfileInSession(playerToken, settings.active_session_id);
  const [row] = await findPublishedStage(cleanStageId, player?.id, settings.active_session_id);
  if (!row?.is_published) throw notFound('Không tìm thấy ải quái vật yêu cầu.');

  const stage = mapStageSummaryRow(row, 0);
  const rows = stage.isRoyalArena
    ? await sampleRoyalQuestions(settings.active_session_id)
    : await listStageQuestions(stage.id);
  const items = rows.map((item) => mapQuestionRow(item, true));
  stage.questionCount = items.length;
  return { stage, questions: items };
}
