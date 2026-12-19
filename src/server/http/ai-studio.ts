import type { NextRequest } from 'next/server';
import type { z } from 'zod';
import type { AiErrorCode, AiProviderPreflight, HarnessReport } from '@/types/ai-studio';
import { ApiError } from './errors';
import { parseJsonBody } from './request';
import { extractExplainClientKey, type createSlidingWindowRateLimiter } from '@/server/ai/tutor-harness';
import { handleApi, json } from './response';
import { handleTeacherApi } from './teacher';

export class StudioError extends ApiError {
  constructor(
    status: number,
    readonly code: AiErrorCode,
    message: string,
    readonly details: { preflight?: AiProviderPreflight; harnessReport?: HarnessReport } = {},
  ) {
    super(status, message);
  }
}

export async function handleStudioPost<T>(
  request: NextRequest, schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  handler: (input: T) => unknown,
) {
  return handleTeacherApi(request, 'Không thể xử lý yêu cầu soạn đề.', async () => {
    const input = schema.safeParse(await parseJsonBody(request));
    if (!input.success) return json({ error: 'Dữ liệu soạn đề không hợp lệ.' }, 400);
    try {
      return await handler(input.data);
    } catch (error) {
      if (!(error instanceof StudioError)) throw error;
      return json({ error: error.message, code: error.code, ...error.details }, error.status);
    }
  });
}

export function handleTutorPost<T>(
  request: NextRequest, limiter: ReturnType<typeof createSlidingWindowRateLimiter>,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>, handler: (input: T) => Promise<unknown>,
) {
  return handleApi('Cô đang bận một chút, em thử lại nhé!', async () => {
    const limit = limiter.check(extractExplainClientKey(request));
    if (!limit.allowed) {
      const response = json({ error: 'Em đợi một chút rồi hỏi cô tiếp nhé!' }, 429);
      response.headers.set('Retry-After', String(limit.retryAfterSeconds));
      return response;
    }
    const input = schema.safeParse(await parseJsonBody(request));
    if (!input.success) return json({ error: 'Em kiểm tra lại nội dung câu hỏi nhé.' }, 400);
    return handler(input.data);
  });
}
