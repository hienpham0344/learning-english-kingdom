import type { NextRequest } from 'next/server';
import { json } from '@/server/http/response';
import { handleTeacherApi } from '@/server/http/teacher';
import {
  duplicateStagePart,
  parseOptionalDuplicateBody,
} from '@/server/modules/stages/duplicate';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ stageId: string }> };

export async function POST(request: NextRequest, context: Context) {
  return handleTeacherApi(
    request,
    'Không thể nhân bản phần câu hỏi.',
    async () => {
      const { stageId } = await context.params;
      const body = await parseOptionalDuplicateBody(request);
      const result = await duplicateStagePart(stageId, body);
      return json(result, 201);
    },
  );
}
