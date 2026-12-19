import { resolveRoyalRank } from '@/lib/constants';
import { isAnswerCorrect, scoreBattleRun } from '@/lib/ranking';
import { ensureSchemaAndSeed } from '@/server/db/bootstrap';
import { archivedClassroom, badRequest, conflict, notFound } from '@/server/http/errors';
import { getSessionLeaderboardEntries } from '@/server/modules/leaderboard/service';
import { findPlayerByToken } from '@/server/modules/players/repository';
import { mapQuestionRow } from '@/server/modules/questions/mapper';
import { listStageQuestions } from '@/server/modules/questions/repository';
import { UUID_REGEX } from '@/server/modules/questions/schema';
import { getPublishedRegularQuestionCount } from '@/server/modules/questions/service';
import { findPublishedStage } from '@/server/modules/stages/repository';
import type { BattleCompleteRequest, BattleCompleteResponse } from '@/types/kingdom';
import * as battle from './repository';

export async function completeBattle(body: BattleCompleteRequest): Promise<BattleCompleteResponse> {
  await ensureSchemaAndSeed();
  const playerToken = (body.playerToken ?? '').trim();
  const stageId = (body.stageId ?? '').trim();
  if (!playerToken || !stageId) throw badRequest('Thiếu thông tin người chơi hoặc mã ải.');

  const [player] = await findPlayerByToken(playerToken);
  if (!player) throw notFound('Không tìm thấy hiệp sĩ trong phiên học hiện tại.');
  if (player.is_current === false) throw archivedClassroom();
  const playerId = String(player.id);
  const sessionId = String(player.session_id);

  const [stageRow] = await findPublishedStage(stageId, undefined, sessionId);
  if (!stageRow || stageRow.is_published === false) {
    throw notFound('Không tìm thấy ải quái vật.');
  }

  const resolvedStageId = String(stageRow.id);
  const isRoyalArena = Boolean(stageRow.is_royal_arena);

  const rawAnswers = Array.isArray(body.answers) ? body.answers : [];
  const answerByQuestionId = new Map<string, string>();
  for (const item of rawAnswers) {
    if (item && typeof item.questionId === 'string') {
      const qId = item.questionId.trim();
      if (qId) {
        answerByQuestionId.set(qId, String(item.answer ?? ''));
      }
    }
  }

  let questionRows: Record<string, unknown>[] = [];
  let totalQuestions = 0;

  if (isRoyalArena) {
    const royalTargetCount = await getPublishedRegularQuestionCount(sessionId);
    const validIds = Array.from(answerByQuestionId.keys())
      .filter((id) => UUID_REGEX.test(id))
      .slice(0, 12);
    if (validIds.length > 0) questionRows = await battle.loadRoyalQuestions(validIds, sessionId);
    totalQuestions = Math.max(royalTargetCount, questionRows.length);
  } else {
    questionRows = await listStageQuestions(resolvedStageId);
    totalQuestions = questionRows.length;
  }

  let correctCount = 0;
  let correctPoints = 0;

  for (const row of questionRows) {
    const q = mapQuestionRow(row, false);
    const submitted = answerByQuestionId.get(q.id);
    if (submitted !== undefined && isAnswerCorrect(q, submitted)) {
      correctCount += 1;
      correctPoints += q.points;
    }
  }

  const wrongCount = Math.max(0, totalQuestions - correctCount);
  const rawHearts = Number.isFinite(body.heartsLeft)
    ? Math.floor(body.heartsLeft)
    : 0;
  const effectiveHearts =
    rawHearts <= 0
      ? 0
      : Math.max(0, Math.min(5, rawHearts, 5 - wrongCount));

  const rawCombo = Number.isFinite(body.maxCombo)
    ? Math.floor(body.maxCombo)
    : 0;
  const effectiveCombo = Math.min(correctCount, 15, Math.max(0, rawCombo));

  const scored = scoreBattleRun({
    correctPoints,
    correctCount,
    totalQuestions,
    heartsLeft: effectiveHearts,
    maxCombo: effectiveCombo,
  });

  let revision = String(player.score_rev ?? 0);
  let result;
  for (let attempt = 0; attempt < 3; attempt++) {
    [result] = await battle.saveBattle(playerToken, resolvedStageId, revision, scored);
    if (result) break;
    const [latest] = await findPlayerByToken(playerToken);
    if (!latest) throw notFound('Không tìm thấy hiệp sĩ trong phiên học hiện tại.');
    if (!latest.is_current || latest.session_id !== sessionId) throw archivedClassroom();
    if (String(latest.score_rev) === revision) throw notFound('Không tìm thấy ải quái vật.');
    revision = String(latest.score_rev);
  }
  if (!result) throw conflict('Điểm vừa thay đổi. Vui lòng gửi lại kết quả.');
  const bestScore = Number(result.best_score);
  const isNewRecord = Boolean(result.is_record);
  const totalScore = Number(result.total_score ?? bestScore);

  const leaderboard = await getSessionLeaderboardEntries(sessionId);
  const entry = leaderboard.find((item) => item.playerId === playerId);
  const position = entry?.position ?? leaderboard.length + 1;
  const rank = entry?.rank ?? resolveRoyalRank(totalScore, position);

  return {
    cleared: scored.cleared,
    runScore: scored.runScore,
    bestScore,
    isNewRecord,
    stars: scored.stars,
    correctCount,
    totalQuestions,
    totalScore,
    rank,
    position,
  };
}
