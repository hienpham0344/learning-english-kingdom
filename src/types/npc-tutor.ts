import type { z } from 'zod';
import type {
  chatResponseSchema, npcChatRequestSchema, quickReplySchema, socraticRequestSchema, socraticResponseSchema,
} from '@/lib/ai-studio/npc-schemas';

export type NpcQuickReply = z.infer<typeof quickReplySchema>;
export type NpcChatRequest = z.infer<typeof npcChatRequestSchema>;
export type NpcChatResponse = z.infer<typeof chatResponseSchema>;
export type SocraticTutorRequest = z.infer<typeof socraticRequestSchema>;
export type SocraticTutorResponse = z.infer<typeof socraticResponseSchema>;
export type SocraticChoice = SocraticTutorResponse['choices'][number];
