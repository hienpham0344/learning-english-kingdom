import type { NextRequest } from 'next/server';
import { connectionTestSchema, testAiConnection } from '@/server/ai/connection-test';
import { parseJsonBody } from '@/server/http/request';
import { json } from '@/server/http/response';
import { handleTeacherApi } from '@/server/http/teacher';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  return handleTeacherApi(request, 'Không thể kiểm tra kết nối AI.', async () => {
    const input = connectionTestSchema.safeParse(await parseJsonBody(request));
    if (!input.success) return json({ error: 'Yêu cầu kiểm tra AI không hợp lệ.', code: 'LLM_CONFIG_INVALID' }, 400);
    const { body, status } = await testAiConnection(input.data);
    return json(body, status);
  });
}
