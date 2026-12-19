import type { NextRequest } from 'next/server';
import { handleTeacherApi } from '@/server/http/teacher';
import { parseActivation, parseSessionId } from '@/server/modules/sessions/schema';
import { reactivateSession } from '@/server/modules/sessions/service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, context: { params: Promise<{ sessionId: string }> }) {
  return handleTeacherApi(request, 'Không thể mở lại lớp học.', async () => {
    const sessionId = parseSessionId((await context.params).sessionId);
    return reactivateSession(sessionId, await parseActivation(request));
  });
}
