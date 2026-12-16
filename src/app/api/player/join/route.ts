import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/server/http/request';
import { handleApi } from '@/server/http/response';
import { joinPlayer } from '@/server/modules/players/service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  return handleApi('Không thể ghi danh vào Tiểu Vương Quốc.', async () =>
    joinPlayer(await parseJsonBody(request)),
  );
}
