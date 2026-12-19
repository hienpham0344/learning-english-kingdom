import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/server/http/request';
import { json } from '@/server/http/response';
import { handleTeacherApi } from '@/server/http/teacher';
import {
  createOrReuseTeacherRoom,
  listTeacherRooms,
} from '@/server/modules/rooms/service';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return handleTeacherApi(
    request,
    'Không thể tải danh sách phòng chơi song song.',
    async () => listTeacherRooms(request.nextUrl.searchParams),
  );
}

export async function POST(request: NextRequest) {
  return handleTeacherApi(
    request,
    'Không thể tạo phòng chơi QR cho lớp.',
    async () => {
      const body = await parseJsonBody(request);
      const { status, payload } = await createOrReuseTeacherRoom(body);
      return json(payload, status);
    },
  );
}
