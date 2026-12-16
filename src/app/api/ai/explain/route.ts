import { NextRequest, NextResponse } from 'next/server';
import { explainWrongAnswer } from '@/lib/server/ai-service';
import { getKingdomSettings, getSql, mapQuestionRow } from '@/lib/server/db';
import type { AiExplainRequest } from '@/types/kingdom';

export const dynamic = 'force-dynamic';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as AiExplainRequest;
    const questionId = (body.questionId ?? '').trim();
    const wrongAnswer = String(body.wrongAnswer ?? '').trim();

    if (!questionId || !UUID_REGEX.test(questionId)) {
      return NextResponse.json(
        { error: 'Mã câu hỏi không hợp lệ.' },
        { status: 400 },
      );
    }

    const settings = await getKingdomSettings();
    const sql = getSql();

    const rows = await sql`
      SELECT *
      FROM questions
      WHERE id = ${questionId}::uuid
      LIMIT 1
    `;
    const row = rows[0];
    if (!row) {
      return NextResponse.json(
        { error: 'Không tìm thấy câu hỏi cần giải thích.' },
        { status: 404 },
      );
    }

    const question = mapQuestionRow(row as Record<string, unknown>, false);
    const result = await explainWrongAnswer({
      question,
      wrongAnswer,
      npcName: settings.npc_name,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error('[POST /api/ai/explain]', error);
    return NextResponse.json(
      { error: 'Cô Giáo AI đang bận một chút, em thử lại nhé!' },
      { status: 500 },
    );
  }
}
