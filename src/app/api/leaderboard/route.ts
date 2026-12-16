import { NextResponse } from 'next/server';
import {
  getKingdomSettings,
  getSessionLeaderboardEntries,
} from '@/lib/server/db';
import type { LeaderboardResponse } from '@/types/kingdom';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const settings = await getKingdomSettings();
    const entries = await getSessionLeaderboardEntries(
      settings.active_session_id,
    );

    const response: LeaderboardResponse = {
      sessionId: settings.active_session_id,
      sessionName: settings.session_name,
      updatedAt: new Date().toISOString(),
      entries,
    };

    return NextResponse.json(response, {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  } catch (error) {
    console.error('[GET /api/leaderboard]', error);
    return NextResponse.json(
      { error: 'Không thể tải Bảng Phong Thần.' },
      { status: 500 },
    );
  }
}
