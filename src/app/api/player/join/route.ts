import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { AVATAR_OPTIONS, AVATAR_SPRITES } from '@/lib/constants';
import {
  getKingdomSettings,
  getPlayerProfileInSession,
  getSql,
} from '@/lib/server/db';

export const dynamic = 'force-dynamic';

async function resolveUniqueDisplayName(
  sessionId: string,
  desiredName: string,
  excludePlayerId?: string,
): Promise<string> {
  const sql = getSql();
  const baseName = desiredName.replace(/\s+/g, ' ').trim().slice(0, 32);

  const existingRows = excludePlayerId
    ? await sql`
        SELECT display_name
        FROM players
        WHERE session_id = ${sessionId}::uuid
          AND id <> ${excludePlayerId}::uuid
      `
    : await sql`
        SELECT display_name
        FROM players
        WHERE session_id = ${sessionId}::uuid
      `;

  const takenLower = new Set(
    existingRows.map((r) => String(r.display_name).trim().toLowerCase()),
  );

  if (!takenLower.has(baseName.toLowerCase())) {
    return baseName;
  }

  let suffix = 2;
  while (suffix < 500) {
    const candidate = `${baseName} #${suffix}`;
    if (!takenLower.has(candidate.toLowerCase())) {
      return candidate;
    }
    suffix += 1;
  }

  return `${baseName} #${Math.floor(Math.random() * 900 + 100)}`;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      displayName?: string;
      avatarId?: string;
      playerToken?: string;
    };

    const rawName = (body.displayName ?? '').replace(/\s+/g, ' ').trim();
    if (!rawName) {
      return NextResponse.json(
        { error: 'Vui lòng nhập tên hiệp sĩ của em!' },
        { status: 400 },
      );
    }

    const avatarId =
      body.avatarId && AVATAR_SPRITES[body.avatarId]
        ? body.avatarId
        : AVATAR_OPTIONS[0].id;

    const requestedToken = (body.playerToken ?? '').trim();
    const settings = await getKingdomSettings();
    const sessionId = settings.active_session_id;
    const sql = getSql();

    if (requestedToken) {
      const existingRows = await sql`
        SELECT id, session_id, display_name
        FROM players
        WHERE player_token = ${requestedToken}
        LIMIT 1
      `;
      const existing = existingRows[0];

      if (existing && String(existing.session_id) === sessionId) {
        const finalName = await resolveUniqueDisplayName(
          sessionId,
          rawName,
          String(existing.id),
        );
        await sql`
          UPDATE players
          SET
            display_name = ${finalName},
            avatar_id = ${avatarId},
            updated_at = NOW()
          WHERE id = ${String(existing.id)}::uuid
        `;
        const player = await getPlayerProfileInSession(
          requestedToken,
          sessionId,
        );
        return NextResponse.json({ player });
      }
    }

    // Either no token provided, token unused, or token belonged to a previous classroom session
    let finalToken = requestedToken || crypto.randomUUID();
    if (requestedToken) {
      const tokenCollision = await sql`
        SELECT 1 FROM players WHERE player_token = ${requestedToken} LIMIT 1
      `;
      if (tokenCollision.length > 0) {
        finalToken = crypto.randomUUID();
      }
    }

    const finalName = await resolveUniqueDisplayName(sessionId, rawName);

    await sql`
      INSERT INTO players (
        session_id,
        player_token,
        display_name,
        avatar_id,
        total_score,
        stages_cleared
      )
      VALUES (
        ${sessionId}::uuid,
        ${finalToken},
        ${finalName},
        ${avatarId},
        0,
        0
      )
    `;

    const player = await getPlayerProfileInSession(finalToken, sessionId);
    return NextResponse.json({ player });
  } catch (error) {
    console.error('[POST /api/player/join]', error);
    return NextResponse.json(
      { error: 'Không thể ghi danh vào Tiểu Vương Quốc.' },
      { status: 500 },
    );
  }
}
