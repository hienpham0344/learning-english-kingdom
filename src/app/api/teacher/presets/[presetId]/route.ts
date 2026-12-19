import type { NextRequest } from 'next/server';
import { handleTeacherApi } from '@/server/http/teacher';
import { deleteTeacherPreset } from '@/server/modules/rooms/service';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ presetId: string }> };

export async function DELETE(request: NextRequest, context: Context) {
  return handleTeacherApi(
    request,
    'Không thể xóa gói mẫu phòng chơi.',
    async () => {
      const { presetId } = await context.params;
      return deleteTeacherPreset(presetId);
    },
  );
}
