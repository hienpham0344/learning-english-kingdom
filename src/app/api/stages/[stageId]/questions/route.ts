import type { NextRequest } from 'next/server';
import { handleApi } from '@/server/http/response';
import { getStageQuestions } from '@/server/modules/stages/questions';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ stageId: string }> },
) {
  return handleApi('Không thể tải danh sách câu hỏi cho ải này.', async () => {
    const { stageId } = await context.params;
    return getStageQuestions(stageId, request.nextUrl.searchParams.get('playerToken')?.trim() || '');
  });
}
