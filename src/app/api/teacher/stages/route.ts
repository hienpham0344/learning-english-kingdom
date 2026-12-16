import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/server/http/request';
import { handleTeacherApi } from '@/server/http/teacher';
import { deleteStage, listTeacherStages, manageStage } from '@/server/modules/stages/service';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return handleTeacherApi(request, 'Không thể tải danh sách ải và kho câu hỏi.', listTeacherStages);
}

export async function POST(request: NextRequest) {
  return handleTeacherApi(request, 'Không thể xử lý thao tác quản lý ải.', async () =>
    manageStage(await parseJsonBody(request)),
  );
}

export async function DELETE(request: NextRequest) {
  return handleTeacherApi(request, 'Không thể xóa ải này.', async () => {
    let stageId = request.nextUrl.searchParams.get('stageId')?.trim() || '';
    if (!stageId && request.body) {
      const body = await parseJsonBody(request);
      stageId = String(body.stageId ?? '').trim();
    }
    return deleteStage(stageId);
  });
}
