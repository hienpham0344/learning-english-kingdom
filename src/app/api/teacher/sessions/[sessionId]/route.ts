import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/server/http/request';
import { handleTeacherApi } from '@/server/http/teacher';
import { parseCohortUpdate, parseSessionId } from '@/server/modules/sessions/schema';
import { getSessionDetail, updateSession } from '@/server/modules/sessions/service';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ sessionId: string }> };

export async function GET(request: NextRequest, context: Context) {
  return handleTeacherApi(request, 'Không thể tải sổ điểm lớp học.', async () =>
    getSessionDetail(parseSessionId((await context.params).sessionId)),
  );
}

export async function PATCH(request: NextRequest, context: Context) {
  return handleTeacherApi(request, 'Không thể cập nhật lớp học.', async () => {
    const sessionId = parseSessionId((await context.params).sessionId);
    return updateSession(sessionId, parseCohortUpdate(await parseJsonBody(request)));
  });
}
