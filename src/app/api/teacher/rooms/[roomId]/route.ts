import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/server/http/request';
import { handleTeacherApi } from '@/server/http/teacher';
import { updateTeacherRoom } from '@/server/modules/rooms/service';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ roomId: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  return handleTeacherApi(
    request,
    'Không thể cập nhật trạng thái phòng chơi.',
    async () => {
      const { roomId } = await context.params;
      const body = await parseJsonBody(request);
      return updateTeacherRoom(roomId, body);
    },
  );
}
