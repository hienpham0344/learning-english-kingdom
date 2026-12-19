import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/server/http/request';
import { handleApi } from '@/server/http/response';
import { handleTeacherApi } from '@/server/http/teacher';
import { parseSessionReset } from '@/server/modules/sessions/schema';
import { resetLeaderboard } from '@/server/modules/sessions/service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const fallback = 'Không thể làm mới Bảng Phong Thần.';
  // Teacher authentication reads settings. Reject malformed requests before that query.
  return handleApi(fallback, async () => {
    const input = parseSessionReset(await parseJsonBody(request));
    return handleTeacherApi(request, fallback, () => resetLeaderboard(input));
  });
}
