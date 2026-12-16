import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/server/http/request';
import { handleTeacherApi } from '@/server/http/teacher';
import { resetLeaderboard } from '@/server/modules/sessions/service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  return handleTeacherApi(request, 'Không thể làm mới Bảng Phong Thần.', async () =>
    resetLeaderboard(await parseJsonBody(request)),
  );
}
