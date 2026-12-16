import { NextRequest, NextResponse } from 'next/server';
import { MONSTER_SPRITES } from '@/lib/constants';
import {
  ensureSchemaAndSeed,
  getSql,
  mapQuestionRow,
  mapStageSummaryRow,
  serializeAcceptedAnswers,
  slugifyStageId,
} from '@/lib/server/db';
import { parseImportedQuestions } from '@/lib/import-parser';
import { requireTeacherAuth } from '@/lib/server/teacher-auth';
import type {
  ImportQuestionsRequest,
  MonsterSpriteId,
  QuestionItem,
  StageSummary,
} from '@/types/kingdom';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authError = await requireTeacherAuth(request);
  if (authError) {
    return authError;
  }

  try {
    await ensureSchemaAndSeed();
    const body = (await request.json()) as Partial<ImportQuestionsRequest>;
    const rawText = String(body.rawText ?? '').trim();

    if (!rawText) {
      return NextResponse.json(
        { error: 'Vui lòng dán nội dung câu hỏi hoặc bảng từ vựng từ Word/Excel.' },
        { status: 400 },
      );
    }

    const parsedQuestions = parseImportedQuestions(rawText);
    if (parsedQuestions.length === 0) {
      return NextResponse.json(
        {
          error:
            'Không nhận diện được câu hỏi hợp lệ. Hãy dán theo mẫu Excel (từ vựng [Tab] nghĩa) hoặc mẫu Word (Câu 1: ... A. ... B. ... Đáp án: A).',
        },
        { status: 400 },
      );
    }

    const sql = getSql();
    let targetStageId = String(body.stageId ?? '').trim();
    let createdOrLoadedStage: StageSummary | null = null;

    if (targetStageId) {
      const existing = await sql`
        SELECT *
        FROM stages
        WHERE id = ${targetStageId} AND is_royal_arena = FALSE
        LIMIT 1
      `;
      if (existing.length === 0) {
        return NextResponse.json(
          { error: 'Ải đích không tồn tại hoặc không cho phép nạp trực tiếp.' },
          { status: 400 },
        );
      }
      createdOrLoadedStage = mapStageSummaryRow(
        existing[0] as Record<string, unknown>,
      );
    } else {
      const stageTitle =
        String(body.newStageTitle ?? '').trim() || 'Ải Đề Cương Giáo Viên';
      const monsterName =
        String(body.monsterName ?? '').trim() || 'Quái Vật Đề Cương';
      const rawSprite = String(body.monsterSprite ?? 'castle-goblin').trim();
      const monsterSprite = Object.prototype.hasOwnProperty.call(
        MONSTER_SPRITES,
        rawSprite,
      )
        ? rawSprite
        : ('castle-goblin' satisfies MonsterSpriteId);

      targetStageId = slugifyStageId(stageTitle, 'import-stage');

      const maxOrderRows = await sql`
        SELECT COALESCE(MAX(sort_order), 5)::int AS max_order
        FROM stages
        WHERE is_royal_arena = FALSE
      `;
      const nextSortOrder = Number(maxOrderRows[0]?.max_order ?? 5) + 1;

      const insertedStage = await sql`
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
          ${targetStageId},
          ${targetStageId},
          ${stageTitle},
          ${monsterName},
          ${monsterSprite},
          ${`Bộ ${parsedQuestions.length} câu hỏi do Giáo viên nạp vào Tiểu Vương Quốc.`},
          FALSE,
          TRUE,
          ${nextSortOrder}
        )
        RETURNING *
      `;
      createdOrLoadedStage = mapStageSummaryRow(
        insertedStage[0] as Record<string, unknown>,
      );
    }

    const insertedQuestions: QuestionItem[] = [];
    for (const q of parsedQuestions) {
      const optionsJson = q.options ? JSON.stringify(q.options) : null;
      const rows = await sql`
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
          ${targetStageId},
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
        mapQuestionRow(rows[0] as Record<string, unknown>, false),
      );
    }

    if (createdOrLoadedStage) {
      const cntRows = await sql`
        SELECT COUNT(*)::int AS cnt FROM questions WHERE stage_id = ${targetStageId}
      `;
      createdOrLoadedStage.questionCount = Number(
        cntRows[0]?.cnt ?? insertedQuestions.length,
      );
    }

    return NextResponse.json({
      stageId: targetStageId,
      importedCount: insertedQuestions.length,
      questions: insertedQuestions,
      stage: createdOrLoadedStage,
    });
  } catch (error) {
    console.error('[POST /api/teacher/import]', error);
    return NextResponse.json(
      { error: 'Không thể nạp câu hỏi vào kho đề.' },
      { status: 500 },
    );
  }
}
