import type { NextRequest } from 'next/server';
import { handleApi } from '@/server/http/response';
import { getKingdomState } from '@/server/modules/kingdom/service';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return handleApi('Không thể tải trạng thái Tiểu Vương Quốc.', () =>
    getKingdomState(request.nextUrl.searchParams.get('playerToken')?.trim() || ''),
  );
}
