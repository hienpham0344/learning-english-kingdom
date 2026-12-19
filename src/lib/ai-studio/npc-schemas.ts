import { z } from 'zod';

export const choiceId = z.string().trim().regex(/^[a-zA-Z0-9_-]{1,64}$/);
export const quickReplySchema = z.object({
  id: choiceId, label: z.string().trim().min(1).max(120),
}).strict();
const identity = {
  source: z.enum(['ai', 'cache', 'fallback']),
  npcName: z.string().min(1).max(50),
};
export const turnIdSchema = z.string().min(32).max(6144).regex(/^[a-zA-Z0-9_-]+$/);
export const chatResponseSchema = z.object({
  ...identity, turnId: turnIdSchema, quizSource: z.enum(['ai', 'fallback']).optional(), reply: z.string().min(1),
  followUpQuestion: z.string().min(1), quickReplies: z.array(quickReplySchema).min(2).max(3),
}).strict();

export const guidanceSchema = z.object({
  guidingQuestionVi: z.string().trim().min(1).max(320),
  choices: z.array(quickReplySchema.extend({
    feedbackVi: z.string().trim().min(1).max(360),
  })).min(2).max(3),
  explanationVi: z.string().trim().min(1).max(660),
  memoryTipVi: z.string().trim().min(1).max(360),
}).strict();

export const socraticResponseSchema = guidanceSchema.extend(identity);

export const playerTokenSchema = z.string().trim().min(1).max(256).optional();
// Reject overlong text instead of truncating it before the injection check.
export const MAX_STUDENT_TEXT = 240;
export const studentText = z.string().max(MAX_STUDENT_TEXT).refine((s) => Boolean(s.trim()));

const common = {
  stageId: z.string().trim().min(1).max(200).optional(), playerToken: playerTokenSchema,
  inActiveBattle: z.boolean().optional(),
};

export const npcChatRequestSchema = z.union([
  z.object({ ...common, message: studentText }).strict(),
  z.object({ ...common, turnId: turnIdSchema, choiceId }).strict(),
]);

export const socraticRequestSchema = z.object({
  questionId: z.string().trim().uuid(), wrongAnswer: studentText,
  canRetry: z.boolean().optional(), playerToken: playerTokenSchema,
}).strict();

export function gameplayTutorAnswer(raw: string): string {
  const text = raw.normalize('NFC').replace(/[\s\p{Cc}]+/gu, ' ').trim();
  return text.slice(0, MAX_STUDENT_TEXT).replace(/[\uD800-\uDBFF]$/, '').trim() || '(Chưa đúng)';
}
