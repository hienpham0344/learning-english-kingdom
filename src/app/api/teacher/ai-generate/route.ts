import { NextRequest, NextResponse } from 'next/server';
import { generateStageQuestionsWithAi } from '@/lib/server/ai-service';
import { MONSTER_SPRITES } from '@/lib/constants';
import { isQuestionType } from '@/lib/question-validation';
import {
  ensureSchemaAndSeed,
  getSql,
  mapQuestionRow,
  mapStageSummaryRow,
  serializeAcceptedAnswers,
  slugifyStageId,
} from '@/lib/server/db';
import { requireTeacherAuth } from '@/lib/server/teacher-auth';
import type {
  AiGenerateQuestionsRequest,
  MonsterSpriteId,
  QuestionItem,
} from '@/types/kingdom';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authError = await requireTeacherAuth(request);
  if (authError) {
    return authError;
  }

  try {
    await ensureSchemaAndSeed();
    const body = (await request.json()) as Partial<AiGenerateQuestionsRequest>;

    const topic = String(body.topic ?? '').trim();
    if (!topic) {
      return NextResponse.json(
        { error: 'Vui lòng nhập chủ đề hoặc từ vựng để AI tạo đề.' },
        { status: 400 },
      );
    }

    const { questionTypes } = body;
    if (
      questionTypes !== undefined &&
      (!Array.isArray(questionTypes) || !questionTypes.length || !questionTypes.every(isQuestionType))
    ) {
      return NextResponse.json(
        { error: 'Vui lòng chọn ít nhất một loại câu hỏi hợp lệ.' },
        { status: 400 },
      );
    }

    const stageTitle =
      String(body.stageTitle ?? '').trim() ||
      `Ải AI: ${topic.split('\n')[0].slice(0, 42)}`;
    const monsterName =
      String(body.monsterName ?? '').trim() || 'Quái Vật Tri Thức AI';
    const rawSprite = String(body.monsterSprite ?? 'chalk-golem').trim();
    const monsterSprite = Object.prototype.hasOwnProperty.call(
      MONSTER_SPRITES,
      rawSprite,
    )
      ? rawSprite
      : ('chalk-golem' satisfies MonsterSpriteId);
    const questionCount = Math.min(
      15,
      Math.max(3, Math.floor(Number(body.questionCount) || 6)),
    );
    const description =
      String(body.description ?? '').trim() ||
      `Chinh phục thử thách Tiếng Anh 6 theo chủ đề: ${topic
        .replace(/\s+/g, ' ')
        .slice(0, 120)}`;

    const genReq: AiGenerateQuestionsRequest = {
      topic,
      stageTitle,
      monsterName,
      monsterSprite,
      description,
      questionCount,
      questionTypes,
    };

    const { questions: generatedList, source } =
      await generateStageQuestionsWithAi(genReq);

    const sql = getSql();
    const stageId = slugifyStageId(stageTitle, 'ai-stage');

    const maxOrderRows = await sql`
      SELECT COALESCE(MAX(sort_order), 5)::int AS max_order
      FROM stages
      WHERE is_royal_arena = FALSE
    `;
    const nextSortOrder = Number(maxOrderRows[0]?.max_order ?? 5) + 1;

    const insertedStageRows = await sql`
      INSERT INTO stages (
        id,
        slug,
        title,
        monster_name,
        monster_sprite,
        description,
        is_royal_arena,
        is_published,
        sort_order
      )
      VALUES (
        ${stageId},
        ${stageId},
        ${stageTitle},
        ${monsterName},
        ${monsterSprite},
        ${description},
        FALSE,
        TRUE,
        ${nextSortOrder}
      )
      RETURNING *
    `;

    const insertedQuestions: QuestionItem[] = [];
    for (const q of generatedList) {
      const optionsJson = q.options ? JSON.stringify(q.options) : null;
      const qRows = await sql`
        INSERT INTO questions (
          stage_id,
          question_type,
          prompt,
          tts_text,
          options,
          correct_answer,
          accepted_answers,
          explanation_vi,
          points
        )
        VALUES (
          ${stageId},
          ${q.questionType},
          ${q.prompt},
          ${q.ttsText},
          ${optionsJson}::jsonb,
          ${q.correctAnswer},
          ${serializeAcceptedAnswers(q)}::jsonb,
          ${q.explanationVi},
          ${q.points}
        )
        RETURNING *
      `;
      insertedQuestions.push(
        mapQuestionRow(qRows[0] as Record<string, unknown>, true),
      );
    }

    const stage = mapStageSummaryRow({
      ...(insertedStageRows[0] as Record<string, unknown>),
      question_count: insertedQuestions.length,
    });

    return NextResponse.json({
      stage,
      questions: insertedQuestions,
      source,
    });
  } catch (error) {
    console.error('[POST /api/teacher/ai-generate]', error);
    return NextResponse.json(
      { error: 'Không thể khởi tạo ải câu hỏi bằng AI.' },
      { status: 500 },
    );
  }
}
