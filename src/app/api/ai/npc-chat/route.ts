import type { NextRequest } from 'next/server';
import { chatWithTeacher, npcChatRateLimiter, npcChatRequestSchema } from '@/server/ai/npc-study-tutor';
import { handleTutorPost } from '@/server/http/ai-studio';

export const dynamic = 'force-dynamic';

export function POST(request: NextRequest) {
  return handleTutorPost(request, npcChatRateLimiter, npcChatRequestSchema, chatWithTeacher);
}
