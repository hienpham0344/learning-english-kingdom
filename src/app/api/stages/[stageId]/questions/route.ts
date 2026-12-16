import { NextRequest, NextResponse } from 'next/server';
import {
  ensureSchemaAndSeed,
  getKingdomSettings,
  getPlayerProfileInSession,
  getPublishedRegularQuestionCount,
  getSql,
  mapQuestionRow,
  mapStageSummaryRow,
} from '@/lib/server/db';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ stageId: string }> },
) {
  try {
    await ensureSchemaAndSeed();
    const { stageId } = await context.params;
    const cleanStageId = decodeURIComponent(stageId || '').trim();
    if (!cleanStageId) {
      return NextResponse.json(
        { error: 'Thiếu mã ải (stageId).' },
        { status: 400 },
      );
    }

    const sql = getSql();
    const playerToken =
      request.nextUrl.searchParams.get('playerToken')?.trim() || '';

    const settings = await getKingdomSettings();
    const player = playerToken
      ? await getPlayerProfileInSession(
          playerToken,
          settings.active_session_id,
        )
      : null;

    const stageRows = player
      ? await sql`
          SELECT
            s.*,
            COALESCE(qc.cnt, 0)::int AS question_count,
            COALESCE(sp.best_score, 0)::int AS best_score,
            COALESCE(sp.stars, 0)::int AS stars,
            COALESCE(sp.cleared, FALSE) AS cleared
          FROM stages s
          LEFT JOIN (
            SELECT stage_id, COUNT(*)::int AS cnt
            FROM questions
            GROUP BY stage_id
          ) qc ON qc.stage_id = s.id
          LEFT JOIN stage_progress sp
            ON sp.stage_id = s.id AND sp.player_id = ${player.id}::uuid
          WHERE (s.id = ${cleanStageId} OR s.slug = ${cleanStageId})
            AND s.is_published = TRUE
          LIMIT 1
        `
      : await sql`
          SELECT
            s.*,
            COALESCE(qc.cnt, 0)::int AS question_count,
            0::int AS best_score,
            0::int AS stars,
            FALSE AS cleared
          FROM stages s
          LEFT JOIN (
            SELECT stage_id, COUNT(*)::int AS cnt
            FROM questions
            GROUP BY stage_id
          ) qc ON qc.stage_id = s.id
          WHERE (s.id = ${cleanStageId} OR s.slug = ${cleanStageId})
            AND s.is_published = TRUE
          LIMIT 1
        `;

    const stageRow = stageRows[0];
    if (!stageRow) {
      return NextResponse.json(
        { error: 'Không tìm thấy ải quái vật yêu cầu.' },
        { status: 404 },
      );
    }

    const royalQuestionCount = await getPublishedRegularQuestionCount();
    const stage = mapStageSummaryRow(
      stageRow as Record<string, unknown>,
      royalQuestionCount,
    );
    if (!stage.isPublished) {
      return NextResponse.json(
        { error: 'Không tìm thấy ải quái vật yêu cầu.' },
        { status: 404 },
      );
    }

    const questionRows = stage.isRoyalArena
      ? await sql`
          SELECT q.*
          FROM questions q
          JOIN stages s ON s.id = q.stage_id
          WHERE s.is_published = TRUE AND s.is_royal_arena = FALSE
          ORDER BY RANDOM()
          LIMIT 12
        `
      : await sql`
          SELECT q.*
          FROM questions q
          WHERE q.stage_id = ${stage.id}
          ORDER BY q.created_at ASC, q.id ASC
        `;

    const questions = questionRows.map((row) =>
      mapQuestionRow(row as Record<string, unknown>, true),
    );

    stage.questionCount = questions.length;

    return NextResponse.json({
      stage,
      questions,
    });
  } catch (error) {
    console.error('[GET /api/stages/[stageId]/questions]', error);
    return NextResponse.json(
      { error: 'Không thể tải danh sách câu hỏi cho ải này.' },
      { status: 500 },
    );
  }
}
