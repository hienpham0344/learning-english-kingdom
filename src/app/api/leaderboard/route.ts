import type { NextRequest } from 'next/server';
import { handleApi } from '@/server/http/response';
import { getArchiveLeaderboard, getLeaderboard } from '@/server/modules/leaderboard/service';
import { parseSessionId } from '@/server/modules/sessions/schema';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return handleApi('Không thể tải Bảng Phong Thần.', async () => {
    const sessionId = request.nextUrl.searchParams.get('sessionId')?.trim() || null;
    return sessionId === null ? getLeaderboard() : getArchiveLeaderboard(parseSessionId(sessionId));
  });
}
