import type { NextRequest } from 'next/server';
import { guideWrongAnswer, socraticRateLimiter, socraticRequestSchema } from '@/server/ai/socratic-tutor';
import { handleTutorPost } from '@/server/http/ai-studio';

export const dynamic = 'force-dynamic';

export function POST(request: NextRequest) {
  return handleTutorPost(request, socraticRateLimiter, socraticRequestSchema, guideWrongAnswer);
}
