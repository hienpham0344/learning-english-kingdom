import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { validateAndRepairStageDraft } from '@/lib/ai-studio/harness';
import { stageDraftSchema } from '@/lib/ai-studio/schemas';
import { handleStudioPost } from '@/server/http/ai-studio';

const validateSchema = z.object({ draft: stageDraftSchema }).strict();

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  return handleStudioPost(request, validateSchema, ({ draft }) => validateAndRepairStageDraft(draft));
}
