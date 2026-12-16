import { NextRequest, NextResponse } from 'next/server';
import { MONSTER_SPRITES } from '@/lib/constants';
import {
  ensureSchemaAndSeed,
  getPublishedRegularQuestionCount,
  getSql,
  mapQuestionRow,
  mapStageSummaryRow,
  slugifyStageId,
} from '@/lib/server/db';
import { requireTeacherAuth } from '@/lib/server/teacher-auth';
import type {
  MonsterSpriteId,
  QuestionItem,
  QuestionType,
  StageSummary,
} from '@/types/kingdom';

export const dynamic = 'force-dynamic';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const authError = await requireTeacherAuth(request);
  if (authError) {
    return authError;
  }

  try {
    await ensureSchemaAndSeed();
    const sql = getSql();

    const stageRows = await sql`
      SELECT
        s.*,
        COALESCE(qc.cnt, 0)::int AS question_count
      FROM stages s
      LEFT JOIN (
        SELECT stage_id, COUNT(*)::int AS cnt
        FROM questions
        GROUP BY stage_id
      ) qc ON qc.stage_id = s.id
      ORDER BY s.is_royal_arena ASC, s.sort_order ASC, s.created_at ASC
    `;

    const questionRows = await sql`
      SELECT *
      FROM questions
      ORDER BY created_at ASC, id ASC
    `;

    const questionsByStage = new Map<string, QuestionItem[]>();
    for (const qRow of questionRows) {
      const item = mapQuestionRow(qRow as Record<string, unknown>, false);
      const list = questionsByStage.get(item.stageId) ?? [];
      list.push(item);
      questionsByStage.set(item.stageId, list);
    }

    const royalQuestionCount = await getPublishedRegularQuestionCount();

    const stages: Array<StageSummary & { questions: QuestionItem[] }> =
      stageRows.map((sRow) => {
        const summary = mapStageSummaryRow(
          sRow as Record<string, unknown>,
          royalQuestionCount,
        );
        return {
          ...summary,
          questions: questionsByStage.get(summary.id) ?? [],
        };
      });

    return NextResponse.json({ stages });
  } catch (error) {
    console.error('[GET /api/teacher/stages]', error);
    return NextResponse.json(
      { error: 'Không thể tải danh sách ải và kho câu hỏi.' },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const authError = await requireTeacherAuth(request);
  if (authError) {
    return authError;
  }

  try {
    await ensureSchemaAndSeed();
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action ?? '').trim();
    const sql = getSql();

    if (action === 'toggle_publish') {
      const stageId = String(body.stageId ?? '').trim();
      if (!stageId) {
        return NextResponse.json(
          { error: 'Thiếu mã ải (stageId).' },
          { status: 400 },
        );
      }

      const explicit =
        typeof body.isPublished === 'boolean' ? body.isPublished : null;

      const updated =
        explicit !== null
          ? await sql`
              UPDATE stages
              SET is_published = ${explicit}
              WHERE id = ${stageId}
              RETURNING id, is_published
            `
          : await sql`
              UPDATE stages
              SET is_published = NOT is_published
              WHERE id = ${stageId}
              RETURNING id, is_published
            `;

      if (updated.length === 0) {
        return NextResponse.json(
          { error: 'Không tìm thấy ải cần cập nhật.' },
          { status: 404 },
        );
      }

      return NextResponse.json({
        stageId: String(updated[0].id),
        isPublished: Boolean(updated[0].is_published),
      });
    }

    if (action === 'upsert_stage') {
      const stageInput =
        body.stage && typeof body.stage === 'object'
          ? (body.stage as Record<string, unknown>)
          : body;

      const title = String(stageInput.title ?? '').trim();
      if (!title) {
        return NextResponse.json(
          { error: 'Vui lòng nhập tên ải.' },
          { status: 400 },
        );
      }

      const providedId = String(stageInput.id ?? '').trim();
      const stageId = providedId || slugifyStageId(title, 'custom');
      const slug = String(stageInput.slug ?? '').trim() || stageId;
      const monsterName =
        String(stageInput.monsterName ?? '').trim() || 'Quái Vật Tri Thức';
      const rawSprite = String(stageInput.monsterSprite ?? 'chalk-golem').trim();
      const monsterSprite = Object.prototype.hasOwnProperty.call(
        MONSTER_SPRITES,
        rawSprite,
      )
        ? rawSprite
        : ('chalk-golem' satisfies MonsterSpriteId);
      const description =
        String(stageInput.description ?? '').trim() ||
        `Ải thử thách Tiếng Anh 6: ${title}`;
      const isPublished =
        typeof stageInput.isPublished === 'boolean'
          ? stageInput.isPublished
          : true;

      let sortOrder = Number(stageInput.sortOrder ?? NaN);
      if (!Number.isFinite(sortOrder)) {
        const maxRows = await sql`
          SELECT COALESCE(MAX(sort_order), 5)::int AS max_order
          FROM stages
          WHERE is_royal_arena = FALSE
        `;
        sortOrder = Number(maxRows[0]?.max_order ?? 5) + 1;
      }

      const upserted = await sql`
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
          ${slug},
          ${title},
          ${monsterName},
          ${monsterSprite},
          ${description},
          FALSE,
          ${isPublished},
          ${sortOrder}
        )
        ON CONFLICT (id) DO UPDATE SET
          title = EXCLUDED.title,
          monster_name = EXCLUDED.monster_name,
          monster_sprite = EXCLUDED.monster_sprite,
          description = EXCLUDED.description,
          is_published = EXCLUDED.is_published,
          sort_order = EXCLUDED.sort_order
        RETURNING *, 0::int AS question_count
      `;

      const stage = mapStageSummaryRow(
        upserted[0] as Record<string, unknown>,
      );
      return NextResponse.json({ stage });
    }

    if (action === 'add_question' || action === 'update_question') {
      const stageId = String(body.stageId ?? '').trim();
      const qInput =
        body.question && typeof body.question === 'object'
          ? (body.question as Record<string, unknown>)
          : body;

      if (!stageId) {
        return NextResponse.json(
          { error: 'Thiếu mã ải (stageId).' },
          { status: 400 },
        );
      }

      const prompt = String(qInput.prompt ?? '').trim();
      const correctAnswer = String(qInput.correctAnswer ?? '').trim();
      if (!prompt || !correctAnswer) {
        return NextResponse.json(
          { error: 'Vui lòng nhập đầy đủ nội dung câu hỏi và đáp án đúng.' },
          { status: 400 },
        );
      }

      const rawType = String(qInput.questionType ?? 'multiple_choice').trim();
      const questionType: QuestionType =
        rawType === 'fill_blank' || rawType === 'word_order'
          ? rawType
          : 'multiple_choice';

      let options: string[] | null = null;
      if (questionType === 'multiple_choice') {
        const rawOpts = Array.isArray(qInput.options)
          ? qInput.options.map((o) => String(o).trim()).filter(Boolean)
          : [];
        if (rawOpts.length < 2) {
          return NextResponse.json(
            { error: 'Câu hỏi trắc nghiệm cần ít nhất 2 lựa chọn.' },
            { status: 400 },
          );
        }
        options = rawOpts;
      } else if (questionType === 'word_order' && Array.isArray(qInput.options)) {
        const rawOpts = qInput.options
          .map((o) => (typeof o === 'string' ? o.trim() : ''))
          .filter(Boolean);
        if (rawOpts.length >= 2) options = rawOpts;
      }

      const ttsText = String(qInput.ttsText ?? '').trim() || correctAnswer;
      const explanationVi =
        String(qInput.explanationVi ?? '').trim() || `Đáp án đúng là "${correctAnswer}".`;

      const points = Math.max(10, Number(qInput.points ?? 100) || 100);
      const optionsJson = options ? JSON.stringify(options) : null;

      if (action === 'update_question') {
        const questionId = String(body.questionId ?? qInput.id ?? '').trim();
        if (!UUID_REGEX.test(questionId)) {
          return NextResponse.json(
            { error: 'Mã câu hỏi (questionId) không hợp lệ.' },
            { status: 400 },
          );
        }

        // Cached explanations are keyed by UUID and can refer to the old answer.
        const updated = await sql`
          WITH updated_question AS (
            UPDATE questions
            SET question_type = ${questionType},
                prompt = ${prompt},
                tts_text = ${ttsText},
                options = ${optionsJson}::jsonb,
                correct_answer = ${correctAnswer},
                explanation_vi = ${explanationVi},
                points = ${points}
            WHERE id = ${questionId}::uuid AND stage_id = ${stageId}
            RETURNING *
          ), cleared_cache AS (
            DELETE FROM ai_explanation_cache
            WHERE question_id IN (SELECT id FROM updated_question)
          )
          SELECT * FROM updated_question
        `;
        if (updated.length === 0) {
          return NextResponse.json(
            { error: 'Không tìm thấy câu hỏi cần cập nhật.' },
            { status: 404 },
          );
        }
        const question = mapQuestionRow(updated[0] as Record<string, unknown>, false);
        return NextResponse.json({ ok: true, question });
      }

      const inserted = await sql`
        INSERT INTO questions (
          stage_id,
          question_type,
          prompt,
          tts_text,
          options,
          correct_answer,
          explanation_vi,
          points
        )
        VALUES (
          ${stageId},
          ${questionType},
          ${prompt},
          ${ttsText},
          ${optionsJson}::jsonb,
          ${correctAnswer},
          ${explanationVi},
          ${points}
        )
        RETURNING *
      `;

      const question = mapQuestionRow(
        inserted[0] as Record<string, unknown>,
        false,
      );
      return NextResponse.json({ ok: true, question });
    }

    if (action === 'delete_question') {
      const questionId = String(body.questionId ?? '').trim();
      if (!questionId) {
        return NextResponse.json(
          { error: 'Thiếu mã câu hỏi (questionId).' },
          { status: 400 },
        );
      }

      await sql`
        DELETE FROM questions
        WHERE id = ${questionId}::uuid
      `;

      return NextResponse.json({ deleted: true, questionId });
    }

    return NextResponse.json(
      { error: `Hành động không hợp lệ: ${action}` },
      { status: 400 },
    );
  } catch (error) {
    console.error('[POST /api/teacher/stages]', error);
    return NextResponse.json(
      { error: 'Không thể xử lý thao tác quản lý ải.' },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const authError = await requireTeacherAuth(request);
  if (authError) {
    return authError;
  }

  try {
    await ensureSchemaAndSeed();
    let stageId = request.nextUrl.searchParams.get('stageId')?.trim() || '';

    if (!stageId) {
      try {
        const body = (await request.json()) as { stageId?: string };
        stageId = String(body.stageId ?? '').trim();
      } catch {
        // Ignore empty body
      }
    }

    if (!stageId) {
      return NextResponse.json(
        { error: 'Thiếu mã ải (stageId) cần xóa.' },
        { status: 400 },
      );
    }

    const sql = getSql();
    const existing = await sql`
      SELECT id, is_royal_arena
      FROM stages
      WHERE id = ${stageId}
      LIMIT 1
    `;

    if (existing.length === 0) {
      return NextResponse.json(
        { error: 'Không tìm thấy ải cần xóa.' },
        { status: 404 },
      );
    }

    if (existing[0].is_royal_arena) {
      return NextResponse.json(
        { error: 'Không thể xóa Đấu Trường Hoàng Gia mặc định của Vương Quốc!' },
        { status: 400 },
      );
    }

    await sql`DELETE FROM stages WHERE id = ${stageId}`;

    // Keep player total scores accurate if any stage_progress rows cascaded
    await sql`
      UPDATE players p
      SET
        total_score = COALESCE(
          (SELECT SUM(best_score)::int FROM stage_progress sp WHERE sp.player_id = p.id),
          0
        ),
        stages_cleared = COALESCE(
          (SELECT COUNT(*)::int FROM stage_progress sp WHERE sp.player_id = p.id AND sp.cleared = TRUE),
          0
        )
    `;

    return NextResponse.json({ deleted: true, stageId });
  } catch (error) {
    console.error('[DELETE /api/teacher/stages]', error);
    return NextResponse.json(
      { error: 'Không thể xóa ải này.' },
      { status: 500 },
    );
  }
}
