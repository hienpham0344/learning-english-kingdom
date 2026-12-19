import { z } from 'zod';
import type { CurriculumGroundingSummary, DraftQuestion } from '@/types/ai-studio';
import { MAX_LIST_LENGTH, MAX_OPTION_LENGTH, MAX_TEXT_LENGTH, studioPoints } from './question-tools';
import { normalizeStudioType } from './harness';

export const modeSchema = z.enum(['ai', 'offline_demo']);
export const questionTypeSchema = z.enum([
  'multiple_choice', 'fill_blank', 'word_order', 'typing', 'mcq', 'reorder',
]);
export const briefSchema = z.object({
  topic: z.string().trim().min(1).max(4000),
  allowVocabularyExpansion: z.boolean().optional(),
  proficiency: z.string().max(500).optional(),
  typeCounts: z.record(z.enum(['multiple_choice', 'fill_blank', 'word_order', 'typing']),
    z.number().int().min(1).max(15)).optional(),
  rawNotes: z.string().trim().max(24000).optional(),
  useCurriculumRag: z.boolean().optional(),
  materialName: z.string().trim().min(1).max(200).optional(),
  questionCount: z.number().int().min(3).max(15),
  knowledgeFocus: z.enum(['vocabulary', 'grammar', 'communication', 'mixed']).optional(),
  difficultyLevel: z.enum(['easy', 'medium', 'hard']).optional(),
  preferredTypes: z.array(questionTypeSchema.transform(normalizeStudioType)).max(4).optional(),
}).strict();

export const metadataSchema = z.object({
  title: z.string().trim().max(200),
  bossName: z.string().trim().max(120),
  bossSprite: z.string().trim().max(100),
  description: z.string().trim().max(2000),
}).strict();

const answer = z.string().trim().min(1).max(500);
export const slotSchema = z.enum([
  'knowledgeFocus', 'difficultyLevel', 'preferredTypes', 'conflict_count', 'vocabulary_scope',
]);
export const generateSchema = z.object({
  mode: modeSchema, brief: briefSchema, metadata: metadataSchema.partial().optional(),
  clarificationAnswers: z.record(slotSchema, z.union([
    answer, z.array(answer).min(1).max(4), z.number().int().safe(),
  ])).optional(),
}).strict();

const text = z.string().max(MAX_TEXT_LENGTH);
const strings = z.array(z.string().max(MAX_OPTION_LENGTH)).max(MAX_LIST_LENGTH);
export const clientId = z.string().trim().min(1).max(128);
export const questionFields = z.object({
  clientId,
  type: questionTypeSchema.optional(),
  questionType: questionTypeSchema.optional(),
  prompt: text,
  options: strings.nullish(),
  wordBank: strings.nullish(),
  correctAnswer: text,
  acceptedAnswers: strings.nullish(),
  hintVi: text.nullish(),
  explanationVi: text.nullish(),
  ttsText: text.nullish(),
  points: z.number().optional().transform(studioPoints),
}).strict();

export function asQuestion(q: z.infer<typeof questionFields>, ctx: z.RefinementCtx): DraftQuestion {
  const { type, questionType, options, wordBank, acceptedAnswers, hintVi, explanationVi, ttsText, ...rest } = q;
  const kind = type ?? questionType;
  if (!kind || (type && questionType && normalizeStudioType(type) !== normalizeStudioType(questionType))) {
    ctx.addIssue({ code: 'custom', message: 'Loại câu hỏi không hợp lệ.' });
    return z.NEVER;
  }
  return {
    ...rest, type: normalizeStudioType(kind), options: options ?? [], explanationVi: explanationVi ?? '',
    ...(wordBank && { wordBank }), ...(acceptedAnswers && { acceptedAnswers }),
    ...(hintVi && { hintVi }), ...(ttsText && { ttsText }),
  };
}

const groundingText = z.string().max(500);
export const curriculumUnitMatchSchema = z.object({
  unitId: z.string().min(1).max(64),
  unitNumber: z.number().int().min(1).max(12),
  semester: z.union([z.literal(1), z.literal(2)]),
  titleEn: groundingText,
  titleVi: groundingText,
  score: z.number().finite().min(0).max(1),
  matchedKeywords: z.array(groundingText).max(128),
  matchedGrammarVis: z.array(groundingText).max(64),
  sampleVocabulary: z.array(groundingText).max(128),
}).strict();

export const curriculumGroundingSchema = z.object({
  textbook: z.literal('Global Success 6'),
  matchedUnits: z.array(curriculumUnitMatchSchema).max(12),
  matchedVocabulary: z.array(groundingText).max(256),
  matchedGrammarPoints: z.array(groundingText).max(128),
  dbExampleCount: z.number().int().nonnegative(),
  summaryVi: z.string().max(4000),
}).strict() satisfies z.ZodType<CurriculumGroundingSummary>;

export const revisionSchema = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1);
export const stageDraftSchema = z.object({
  draftId: clientId, revision: revisionSchema, source: modeSchema,
  resolvedProvider: z.enum(['gemini', 'openai']).nullish(),
  resolvedModel: z.string().max(256).nullish(),
  metadata: metadataSchema,
  brief: briefSchema.extend({ questionCount: z.number().int() }),
  questions: z.array(questionFields.transform(asQuestion)).max(100),
  curriculumGrounding: curriculumGroundingSchema.optional(),
}).strict();

// Session snapshots contain unfinished editor values. Preserve whitespace and over-limit
// text for correction, while still checking field types and identity before rendering.
const editableQuestion = questionFields.extend({
  prompt: z.string(), correctAnswer: z.string(), explanationVi: z.string(),
  options: z.array(z.string()), wordBank: z.array(z.string()).optional(),
  acceptedAnswers: z.array(z.string()).optional(), ttsText: z.string().optional(), hintVi: z.string().optional(),
}).transform(asQuestion);
export const editableBriefSchema = briefSchema.extend({
  topic: z.string(), rawNotes: z.string().optional(), proficiency: z.string().optional(),
  materialName: z.string().max(200).optional(),
});
export const editableDraftSchema = stageDraftSchema.extend({
  brief: editableBriefSchema.extend({ questionCount: z.number().int() }),
  metadata: z.object({ title: z.string(), bossName: z.string(), bossSprite: z.string(), description: z.string() }),
  questions: z.array(editableQuestion),
  curriculumGrounding: curriculumGroundingSchema.optional().catch(undefined),
});
