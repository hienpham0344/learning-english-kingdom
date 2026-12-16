import { NextRequest, NextResponse } from 'next/server';
import { getKingdomSettings, getSql } from '@/lib/server/db';
import {
  attachTeacherSessionCookie,
  requireTeacherAuth,
} from '@/lib/server/teacher-auth';
import type {
  AiProvider,
  TeacherSettingsPublic,
  TeacherSettingsUpdateRequest,
} from '@/types/kingdom';

export const dynamic = 'force-dynamic';

function toPublicSettings(
  settings: Awaited<ReturnType<typeof getKingdomSettings>>,
): TeacherSettingsPublic {
  const hasDbKey = Boolean(settings.ai_api_key && settings.ai_api_key.trim());
  const hasEnvKey = Boolean(
    (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) ||
      (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim()),
  );

  return {
    npcName: settings.npc_name,
    npcGreeting: settings.npc_greeting,
    npcAvatarId: settings.npc_avatar_id,
    sessionId: settings.active_session_id,
    sessionName: settings.session_name,
    aiProvider: settings.ai_provider,
    hasAiKey: hasDbKey || hasEnvKey,
    aiBaseUrl: settings.ai_base_url ?? '',
    aiModel: settings.ai_model ?? '',
  };
}

export async function GET(request: NextRequest) {
  const authError = await requireTeacherAuth(request);
  if (authError) {
    return authError;
  }

  try {
    const settings = await getKingdomSettings();
    return NextResponse.json(toPublicSettings(settings));
  } catch (error) {
    console.error('[GET /api/teacher/settings]', error);
    return NextResponse.json(
      { error: 'Không thể tải cấu hình Giáo viên.' },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const authError = await requireTeacherAuth(request);
  if (authError) {
    return authError;
  }

  try {
    const body = (await request.json()) as TeacherSettingsUpdateRequest;
    const current = await getKingdomSettings();
    const sql = getSql();

    const npcName =
      body.npcName !== undefined && body.npcName.trim()
        ? body.npcName.trim().slice(0, 60)
        : current.npc_name;

    const npcGreeting =
      body.npcGreeting !== undefined && body.npcGreeting.trim()
        ? body.npcGreeting.trim().slice(0, 400)
        : current.npc_greeting;

    const npcAvatarId =
      body.npcAvatarId !== undefined && body.npcAvatarId.trim()
        ? body.npcAvatarId.trim()
        : current.npc_avatar_id;

    const validProviders: AiProvider[] = ['auto', 'gemini', 'openai'];
    const aiProvider: AiProvider =
      body.aiProvider && validProviders.includes(body.aiProvider)
        ? body.aiProvider
        : current.ai_provider;

    let aiApiKey = current.ai_api_key;
    if (body.aiApiKey !== undefined) {
      const trimmedKey = body.aiApiKey.trim();
      if (trimmedKey === '__CLEAR__') {
        aiApiKey = null;
      } else if (trimmedKey.length > 0) {
        aiApiKey = trimmedKey;
      }
      // If blank string '', keep existing stored key unchanged per UI specification
    }

    const aiBaseUrl =
      body.aiBaseUrl !== undefined
        ? body.aiBaseUrl.trim() || null
        : current.ai_base_url;

    const aiModel =
      body.aiModel !== undefined
        ? body.aiModel.trim() || null
        : current.ai_model;

    let updatedPin = current.teacher_pin;
    let pinWasUpdated = false;
    if (body.newPin !== undefined && body.newPin.trim().length > 0) {
      updatedPin = body.newPin.trim().slice(0, 32);
      pinWasUpdated = true;
    }

    await sql`
      UPDATE kingdom_settings
      SET
        npc_name = ${npcName},
        npc_greeting = ${npcGreeting},
        npc_avatar_id = ${npcAvatarId},
        teacher_pin = ${updatedPin},
        ai_provider = ${aiProvider},
        ai_api_key = ${aiApiKey},
        ai_base_url = ${aiBaseUrl},
        ai_model = ${aiModel},
        updated_at = NOW()
      WHERE id = 1
    `;

    if (body.sessionName !== undefined && body.sessionName.trim()) {
      await sql`
        UPDATE classroom_sessions
        SET name = ${body.sessionName.trim().slice(0, 80)}
        WHERE id = ${current.active_session_id}::uuid
      `;
    }

    const refreshed = await getKingdomSettings();
    const response = NextResponse.json(toPublicSettings(refreshed));
    if (pinWasUpdated) {
      return attachTeacherSessionCookie(response, updatedPin);
    }
    return response;
  } catch (error) {
    console.error('[PATCH /api/teacher/settings]', error);
    return NextResponse.json(
      { error: 'Không thể lưu cấu hình Giáo viên.' },
      { status: 500 },
    );
  }
}
