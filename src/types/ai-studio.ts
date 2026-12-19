import type { CurriculumGroundingSummary } from '@/lib/curriculum';
import type { AiProvider, QuestionItem, QuestionType, StageSummary } from './kingdom';

export type { CurriculumGroundingSummary } from '@/lib/curriculum';

export type StudioMode = 'ai' | 'offline_demo';
export type AiErrorCode =
  | 'LLM_NOT_CONFIGURED'
  | 'LLM_CONFIG_INVALID'
  | 'LLM_AUTH_FAILED'
  | 'LLM_UNAVAILABLE'
  | 'INVALID_BRIEF'
  | 'DRAFT_VALIDATION_FAILED'
  | 'REVISION_CONFLICT';

type Provider = Exclude<AiProvider, 'auto'>;

export interface AiProviderPreflight {
  status: 'ready' | 'missing_key' | 'invalid_config';
  keySource: 'db' | 'env' | 'none';
  configuredProvider: AiProvider;
  resolvedProvider: Provider | null;
  resolvedModel: string | null;
  hasCustomEndpoint: boolean;
  messageVi: string;
}

export interface AiConnectionTestRequest {
  target: 'saved' | 'draft';
  overrides?: {
    aiProvider?: AiProvider;
    aiApiKey?: string;
    aiBaseUrl?: string | null;
    aiModel?: string | null;
  };
}

export interface AiConnectionTestResponse {
  ok: boolean;
  latencyMs: number;
  resolvedProvider: Provider | null;
  resolvedModel: string | null;
  keySource: AiProviderPreflight['keySource'] | 'draft';
  code?: AiErrorCode;
  messageVi: string;
}

export type KnowledgeFocus = 'vocabulary' | 'grammar' | 'communication' | 'mixed';
export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export interface QuestionAuthoringBrief {
  topic: string;
  rawNotes?: string;
  useCurriculumRag?: boolean;
  materialName?: string;
  allowVocabularyExpansion?: boolean;
  proficiency?: string;
  typeCounts?: Partial<Record<QuestionType, number>>;
  knowledgeFocus?: KnowledgeFocus;
  difficultyLevel?: DifficultyLevel;
  questionCount: number;
  preferredTypes?: QuestionType[];
}

export interface StageDraftMetadata {
  title: string;
  bossName: string;
  bossSprite: string;
  description: string;
}

export type ClarificationSlot =
  | 'knowledgeFocus'
  | 'difficultyLevel'
  | 'preferredTypes'
  | 'conflict_count'
  | 'vocabulary_scope';

export interface ClarificationQuestion {
  id: string;
  slot: ClarificationSlot;
  promptVi: string;
  reasonVi: string;
  suggestedChips: string[];
  allowCustom: boolean;
}

export interface DraftQuestion {
  clientId: string;
  type: QuestionType;
  prompt: string;
  options: string[];
  wordBank?: string[];
  correctAnswer: string;
  acceptedAnswers?: string[];
  hintVi?: string;
  explanationVi: string;
  ttsText?: string;
  points?: number;
}

export interface StageDraft {
  draftId: string;
  revision: number;
  source: StudioMode;
  resolvedProvider?: Provider | null;
  resolvedModel?: string | null;
  metadata: StageDraftMetadata;
  brief: QuestionAuthoringBrief;
  questions: DraftQuestion[];
  curriculumGrounding?: CurriculumGroundingSummary;
}

export interface HarnessQuestionCheck {
  clientId: string;
  index: number;
  status: 'valid' | 'repaired' | 'invalid';
  repairs: string[];
  errors: string[];
}

export interface HarnessReport {
  valid: boolean;
  totalChecks: number;
  passedCount: number;
  autoRepairedCount: number;
  invalidCount: number;
  warnings: string[];
  perQuestion: HarnessQuestionCheck[];
}

export interface DraftDiff {
  addedIds: string[];
  updatedIds: string[];
  removedIds: string[];
  summaryVi: string;
}

export interface StudioGenerateRequest {
  mode: StudioMode;
  brief: QuestionAuthoringBrief;
  metadata?: Partial<StageDraftMetadata>;
  clarificationAnswers?: Partial<Record<ClarificationSlot, string | string[] | number>>;
}

export type StudioGenerateResult =
  | {
      status: 'clarification_needed';
      questions: ClarificationQuestion[];
      normalizedBrief: QuestionAuthoringBrief;
      curriculumGrounding?: CurriculumGroundingSummary;
    }
  | { status: 'draft_ready'; draft: StageDraft; harnessReport: HarnessReport };

export interface CoAuthorMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface StudioRefineRequest {
  brief?: QuestionAuthoringBrief;
  mode: StudioMode;
  draft: StageDraft;
  baseRevision: number;
  messages: CoAuthorMessage[];
  selectedQuestionIds?: string[];
}

export type StudioRefineResult =
  | { action: 'ask_clarification'; message: string; questions: ClarificationQuestion[] }
  | { action: 'update_draft'; message: string; draft: StageDraft; diff: DraftDiff; harnessReport: HarnessReport };

export interface StudioPublishRequest {
  draft: StageDraft;
  approvedRevision: number;
  idempotencyKey: string;
}

export interface StudioPublishResponse {
  stage: StageSummary;
  questions: QuestionItem[];
}
