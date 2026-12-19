import type { NextRequest } from 'next/server';
import { connectionTestSchema, listAvailableAiModels } from '@/server/ai/connection-test';
import { parseJsonBody } from '@/server/http/request';
import { json } from '@/server/http/response';
import { handleTeacherApi } from '@/server/http/teacher';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  return handleTeacherApi(request, 'Không thể quét danh sách mô hình AI.', async () => {
    const input = connectionTestSchema.safeParse(await parseJsonBody(request));
    if (!input.success) {
      return json({ ok: false, error: 'Yêu cầu quét mô hình AI không hợp lệ.', code: 'LLM_CONFIG_INVALID', models: [] }, 400);
    }
    const { body, status } = await listAvailableAiModels(input.data);
    return json(body, status);
  });
}
