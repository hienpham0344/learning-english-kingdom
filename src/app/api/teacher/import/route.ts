import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/server/http/request';
import { handleTeacherApi } from '@/server/http/teacher';
import { importQuestions } from '@/server/modules/stages/import';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  return handleTeacherApi(request, 'Không thể nạp câu hỏi vào kho đề.', async () =>
    importQuestions(await parseJsonBody(request)),
  );
}
