import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/server/http/request';
import { json } from '@/server/http/response';
import { handleTeacherApi } from '@/server/http/teacher';
import {
  createTeacherPreset,
  listTeacherPresets,
} from '@/server/modules/rooms/service';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return handleTeacherApi(
    request,
    'Không thể tải danh sách gói mẫu phòng chơi.',
    async () => listTeacherPresets(),
  );
}

export async function POST(request: NextRequest) {
  return handleTeacherApi(
    request,
    'Không thể lưu gói mẫu phòng chơi.',
    async () => {
      const body = await parseJsonBody(request);
      const result = await createTeacherPreset(body);
      return json(result, 201);
    },
  );
}
