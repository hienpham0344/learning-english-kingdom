import type { NextRequest } from 'next/server';
import { handleApi } from '@/server/http/response';
import { getStudentRoomBootstrap } from '@/server/modules/rooms/service';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ code: string }> };

export async function GET(request: NextRequest, context: Context) {
  return handleApi(
    'Không thể tải thông tin phòng chơi QR.',
    async () => {
      const { code } = await context.params;
      const playerToken = request.nextUrl.searchParams.get('playerToken');
      return getStudentRoomBootstrap(code, playerToken);
    },
  );
}
