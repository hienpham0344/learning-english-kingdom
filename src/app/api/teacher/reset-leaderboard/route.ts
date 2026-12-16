import { NextRequest, NextResponse } from 'next/server';
import { getKingdomSettings, getSql } from '@/lib/server/db';
import { requireTeacherAuth } from '@/lib/server/teacher-auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authError = await requireTeacherAuth(request);
  if (authError) {
    return authError;
  }

  try {
    let body: {
      newSessionName?: string;
      mode?: 'clear_current' | 'new_session';
    } = {};

    try {
      body = (await request.json()) as typeof body;
    } catch {
      // Allow empty POST body
    }

    const current = await getKingdomSettings();
    const sql = getSql();

    const requestedName = (body.newSessionName ?? '').trim().slice(0, 80);
    const mode = body.mode ?? (requestedName ? 'new_session' : 'clear_current');

    if (mode === 'clear_current') {
      await sql`
        DELETE FROM players
        WHERE session_id = ${current.active_session_id}::uuid
      `;

      const finalName = requestedName || current.session_name;
      if (requestedName) {
        await sql`
          UPDATE classroom_sessions
          SET name = ${finalName}
          WHERE id = ${current.active_session_id}::uuid
        `;
      }

      return NextResponse.json({
        sessionId: current.active_session_id,
        sessionName: finalName,
      });
    }

    // mode === 'new_session'
    const nextName = requestedName || current.session_name;
    await sql`UPDATE classroom_sessions SET is_active = FALSE WHERE is_active = TRUE`;

    const createdRows = await sql`
      INSERT INTO classroom_sessions (name, is_active)
      VALUES (${nextName}, TRUE)
      RETURNING id, name
    `;

    const newSessionId = String(createdRows[0].id);
    const newSessionName = String(createdRows[0].name);

    await sql`
      UPDATE kingdom_settings
      SET active_session_id = ${newSessionId}::uuid, updated_at = NOW()
      WHERE id = 1
    `;

    return NextResponse.json({
      sessionId: newSessionId,
      sessionName: newSessionName,
    });
  } catch (error) {
    console.error('[POST /api/teacher/reset-leaderboard]', error);
    return NextResponse.json(
      { error: 'Không thể làm mới Bảng Phong Thần.' },
      { status: 500 },
    );
  }
}
