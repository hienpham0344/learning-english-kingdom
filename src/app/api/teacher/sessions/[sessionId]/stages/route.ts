import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/server/http/request';
import { handleTeacherApi } from '@/server/http/teacher';
import { parseSessionId, parseSessionStagesUpdate } from '@/server/modules/sessions/schema';
import { updateSessionStages } from '@/server/modules/sessions/service';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ sessionId: string }> };

export async function PUT(request: NextRequest, context: Context) {
  return handleTeacherApi(request, 'Không thể cập nhật danh sách ải của playlist.', async () => {
    const sessionId = parseSessionId((await context.params).sessionId);
    const { stageIds } = parseSessionStagesUpdate(await parseJsonBody(request));
    return updateSessionStages(sessionId, stageIds);
  });
}
