import { handleApi } from '@/server/http/response';
import { getLeaderboard } from '@/server/modules/leaderboard/service';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handleApi('Không thể tải Bảng Phong Thần.', getLeaderboard);
}
