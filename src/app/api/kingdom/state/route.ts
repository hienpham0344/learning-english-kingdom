import { NextRequest, NextResponse } from 'next/server';
import { NPC_TEACHER_SPRITE, SCHOOL_NAME } from '@/lib/constants';
import {
  getKingdomSettings,
  getPlayerProfileInSession,
  getPublishedRegularQuestionCount,
  getSql,
  mapStageSummaryRow,
} from '@/lib/server/db';
import type { KingdomStateResponse } from '@/types/kingdom';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const settings = await getKingdomSettings();
    const sql = getSql();
    const playerToken =
      request.nextUrl.searchParams.get('playerToken')?.trim() || '';

    const player = playerToken
      ? await getPlayerProfileInSession(
          playerToken,
          settings.active_session_id,
        )
      : null;

    const royalQuestionCount = await getPublishedRegularQuestionCount();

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
          WHERE s.is_published = TRUE
          ORDER BY s.is_royal_arena ASC, s.sort_order ASC, s.created_at ASC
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
          WHERE s.is_published = TRUE
          ORDER BY s.is_royal_arena ASC, s.sort_order ASC, s.created_at ASC
        `;

    const stages = stageRows.map((row) =>
      mapStageSummaryRow(
        row as Record<string, unknown>,
        royalQuestionCount,
      ),
    );

    const payload: KingdomStateResponse = {
      sessionId: settings.active_session_id,
      sessionName: settings.session_name,
      schoolName: SCHOOL_NAME,
      npcName: settings.npc_name,
      npcGreeting: settings.npc_greeting,
      npcAvatarUrl: NPC_TEACHER_SPRITE,
      stages,
      player,
    };

    return NextResponse.json(payload);
  } catch (error) {
    console.error('[GET /api/kingdom/state]', error);
    return NextResponse.json(
      { error: 'Không thể tải trạng thái Tiểu Vương Quốc.' },
      { status: 500 },
    );
  }
}
