import { NextRequest, NextResponse } from 'next/server';
import { resolveRoyalRank } from '@/lib/constants';
import {
  ensureSchemaAndSeed,
  getPublishedRegularQuestionCount,
  getSessionLeaderboardEntries,
  getSql,
  mapQuestionRow,
} from '@/lib/server/db';
import { isAnswerCorrect, scoreBattleRun } from '@/lib/ranking';
import type {
  BattleCompleteRequest,
  BattleCompleteResponse,
} from '@/types/kingdom';

export const dynamic = 'force-dynamic';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  try {
    await ensureSchemaAndSeed();
    const body = (await request.json()) as BattleCompleteRequest;

    const playerToken = (body.playerToken ?? '').trim();
    const stageId = (body.stageId ?? '').trim();

    if (!playerToken || !stageId) {
      return NextResponse.json(
        { error: 'Thiếu thông tin người chơi hoặc mã ải.' },
        { status: 400 },
      );
    }

    const sql = getSql();

    const playerRows = await sql`
      SELECT id, session_id
      FROM players
      WHERE player_token = ${playerToken}
      LIMIT 1
    `;
    const playerRow = playerRows[0];
    if (!playerRow) {
      return NextResponse.json(
        { error: 'Không tìm thấy hiệp sĩ trong phiên học hiện tại.' },
        { status: 404 },
      );
    }

    const playerId = String(playerRow.id);
    const sessionId = String(playerRow.session_id);

    const stageRows = await sql`
      SELECT id, is_royal_arena, is_published
      FROM stages
      WHERE (id = ${stageId} OR slug = ${stageId})
        AND is_published = TRUE
      LIMIT 1
    `;
    const stageRow = stageRows[0];
    if (!stageRow || stageRow.is_published === false) {
      return NextResponse.json(
        { error: 'Không tìm thấy ải quái vật.' },
        { status: 404 },
      );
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
      const royalTargetCount = await getPublishedRegularQuestionCount();
      const validIds = Array.from(answerByQuestionId.keys())
        .filter((id) => UUID_REGEX.test(id))
        .slice(0, 12);

      if (validIds.length > 0) {
        questionRows = (await sql`
          SELECT q.*
          FROM questions q
          JOIN stages s ON s.id = q.stage_id
          WHERE q.id = ANY(${validIds}::uuid[])
            AND s.is_published = TRUE
            AND s.is_royal_arena = FALSE
        `) as Record<string, unknown>[];
      }
      totalQuestions = Math.max(royalTargetCount, questionRows.length);
    } else {
      questionRows = (await sql`
        SELECT q.*
        FROM questions q
        WHERE q.stage_id = ${resolvedStageId}
      `) as Record<string, unknown>[];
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

    const prevProgressRows = await sql`
      SELECT best_score
      FROM stage_progress
      WHERE player_id = ${playerId}::uuid AND stage_id = ${resolvedStageId}
      LIMIT 1
    `;
    const previousBest = Number(prevProgressRows[0]?.best_score ?? 0);
    const isNewRecord = scored.cleared && scored.runScore > previousBest;

    const upsertedRows = await sql`
      INSERT INTO stage_progress (
        player_id,
        stage_id,
        best_score,
        stars,
        attempts,
        cleared,
        updated_at
      )
      VALUES (
        ${playerId}::uuid,
        ${resolvedStageId},
        ${scored.runScore},
        ${scored.stars},
        1,
        ${scored.cleared},
        NOW()
      )
      ON CONFLICT (player_id, stage_id) DO UPDATE SET
        best_score = GREATEST(stage_progress.best_score, EXCLUDED.best_score),
        stars = GREATEST(stage_progress.stars, EXCLUDED.stars),
        attempts = stage_progress.attempts + 1,
        cleared = stage_progress.cleared OR EXCLUDED.cleared,
        updated_at = NOW()
      RETURNING best_score
    `;

    const bestScore = Number(upsertedRows[0]?.best_score ?? scored.runScore);

    const updatedPlayerRows = await sql`
      UPDATE players
      SET
        total_score = COALESCE(
          (SELECT SUM(best_score)::int FROM stage_progress WHERE player_id = ${playerId}::uuid),
          0
        ),
        stages_cleared = COALESCE(
          (SELECT COUNT(*)::int FROM stage_progress WHERE player_id = ${playerId}::uuid AND cleared = TRUE),
          0
        ),
        updated_at = NOW()
      WHERE id = ${playerId}::uuid
      RETURNING total_score
    `;

    const totalScore = Number(updatedPlayerRows[0]?.total_score ?? bestScore);

    const leaderboard = await getSessionLeaderboardEntries(sessionId);
    const entry = leaderboard.find((item) => item.playerId === playerId);
    const position = entry?.position ?? leaderboard.length + 1;
    const rank = entry?.rank ?? resolveRoyalRank(totalScore, position);

    const response: BattleCompleteResponse = {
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

    return NextResponse.json(response);
  } catch (error) {
    console.error('[POST /api/battle/complete]', error);
    return NextResponse.json(
      { error: 'Không thể lưu kết quả trận chiến.' },
      { status: 500 },
    );
  }
}
