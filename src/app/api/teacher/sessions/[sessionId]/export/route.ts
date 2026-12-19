import type { NextRequest } from 'next/server';
import { handleTeacherApi } from '@/server/http/teacher';
import { exportSession } from '@/server/modules/sessions/export';
import { parseExportFormat, parseSessionId } from '@/server/modules/sessions/schema';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, context: { params: Promise<{ sessionId: string }> }) {
  return handleTeacherApi(request, 'Không thể xuất sổ điểm.', async () => {
    const sessionId = parseSessionId((await context.params).sessionId);
    return exportSession(sessionId, parseExportFormat(request.nextUrl.searchParams.get('format')));
  });
}
