import type { NextRequest } from 'next/server';
import { handleStudioPost } from '@/server/http/ai-studio';
import { publishDraft, publishSchema } from '@/server/modules/stages/publish-draft';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  return handleStudioPost(request, publishSchema, publishDraft);
}
