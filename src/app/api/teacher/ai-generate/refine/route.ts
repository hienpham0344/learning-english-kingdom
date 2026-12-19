import type { NextRequest } from 'next/server';
import { refineSchema, refineStudioDraft } from '@/server/ai/studio-coauthor';
import { checkStudioAuthoringLimit } from '@/server/ai/studio-draft';
import { handleStudioPost } from '@/server/http/ai-studio';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  return handleStudioPost(request, refineSchema, async (input) => {
    const limited = checkStudioAuthoringLimit(request, 'refine');
    if (limited) return limited;
    return refineStudioDraft(input, {
      retryOptions: { signal: request.signal },
    });
  });
}
