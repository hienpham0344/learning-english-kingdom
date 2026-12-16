import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/server/http/request';
import { handleApi } from '@/server/http/response';
import { completeBattle } from '@/server/modules/battle/service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  return handleApi('Không thể lưu kết quả trận chiến.', async () =>
    completeBattle(await parseJsonBody(request)),
  );
}
