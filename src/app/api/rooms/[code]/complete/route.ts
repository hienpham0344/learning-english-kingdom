import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/server/http/request';
import { handleApi } from '@/server/http/response';
import { completeStudentRoomRun } from '@/server/modules/rooms/service';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ code: string }> };

export async function POST(request: NextRequest, context: Context) {
  return handleApi(
    'Không thể ghi nhận kết quả lượt chơi.',
    async () => {
      const { code } = await context.params;
      const body = await parseJsonBody(request);
      return completeStudentRoomRun(code, body);
    },
  );
}
