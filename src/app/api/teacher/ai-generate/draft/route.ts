import type { NextRequest } from 'next/server';
import { generateSchema } from '@/lib/ai-studio/schemas';
import { checkStudioAuthoringLimit, generateStudioDraft } from '@/server/ai/studio-draft';
import { handleStudioPost } from '@/server/http/ai-studio';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  return handleStudioPost(request, generateSchema, async (input) => {
    const limited = checkStudioAuthoringLimit(request, 'draft');
    if (limited) return limited;
    return generateStudioDraft(input, {
      retryOptions: { signal: request.signal },
    });
  });
}
