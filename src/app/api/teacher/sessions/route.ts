import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/server/http/request';
import { handleTeacherApi } from '@/server/http/teacher';
import { parseSessionList, parseSessionReset } from '@/server/modules/sessions/schema';
import { createSessionOrPlaylist, listSessions } from '@/server/modules/sessions/service';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return handleTeacherApi(request, 'Không thể tải danh sách lớp học.', async () =>
    listSessions(parseSessionList(request.nextUrl.searchParams)),
  );
}

export async function POST(request: NextRequest) {
  return handleTeacherApi(request, 'Không thể mở lớp học mới.', async () => {
    const input = parseSessionReset({ ...await parseJsonBody(request), mode: 'new_session' });
    return createSessionOrPlaylist(input);
  });
}
