import { type NextRequest, NextResponse } from 'next/server';
import {
  EXPLAIN_RATE_LIMIT_ERROR_VI,
  explainRateLimiter,
  extractExplainClientKey,
} from '@/server/ai/tutor-harness';
import { parseJsonBody } from '@/server/http/request';
import { handleApi } from '@/server/http/response';
import { explainAnswer } from '@/server/modules/explanations/service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  return handleApi('Cô Giáo AI đang bận một chút, em thử lại nhé!', async () => {
    const limit = explainRateLimiter.check(extractExplainClientKey(request));
    if (!limit.allowed) {
      return NextResponse.json(
        { error: EXPLAIN_RATE_LIMIT_ERROR_VI },
        {
          status: 429,
          headers: { 'Retry-After': String(limit.retryAfterSeconds) },
        },
      );
    }
    return explainAnswer(await parseJsonBody(request));
  });
}
