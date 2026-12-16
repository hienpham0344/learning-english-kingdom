import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/server/http/request';
import { handleTeacherApi } from '@/server/http/teacher';
import { generateStage } from '@/server/modules/stages/generate';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  return handleTeacherApi(request, 'Không thể khởi tạo ải câu hỏi bằng AI.', async () =>
    generateStage(await parseJsonBody(request)),
  );
}
