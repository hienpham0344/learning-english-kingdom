import type {
  QuestionItem,
  QuestionType,
  StageSummary,
} from '@/types/kingdom';

export type TeacherStageWithQuestions = StageSummary & {
  questions: QuestionItem[];
};

export interface TeacherStagesResponse {
  stages: TeacherStageWithQuestions[];
}

export interface AiGenerateStageResponse {
  stage: StageSummary;
  questions: QuestionItem[];
  source: 'ai' | 'fallback' | 'cache';
}

export interface ImportQuestionsResponse {
  stageId: string;
  importedCount: number;
  questions: QuestionItem[];
}

export interface ResetLeaderboardResponse {
  sessionId: string;
  sessionName: string;
}

export const SEEDED_CORE_STAGE_IDS = new Set<string>([
  'unit-1-my-new-school',
  'unit-2-my-house',
  'unit-3-my-friends',
  'boss-present-simple',
  'boss-present-continuous',
  'royal-arena-boss',
]);

export function getQuestionTypeLabelVi(type: QuestionType): string {
  switch (type) {
    case 'multiple_choice':
      return 'Trắc nghiệm 4 đáp án';
    case 'fill_blank':
      return 'Ghép thẻ chữ cái (Từ vựng)';
    case 'word_order':
      return 'Sắp xếp từ thành câu';
    default:
      return type;
  }
}

export function getQuestionTypeBadgeStyle(type: QuestionType): string {
  switch (type) {
    case 'multiple_choice':
      return 'border-sky-400/70 bg-sky-500/15 text-sky-200';
    case 'fill_blank':
      return 'border-amber-400/70 bg-amber-500/15 text-amber-200';
    case 'word_order':
      return 'border-purple-400/70 bg-purple-500/15 text-purple-200';
    default:
      return 'border-slate-500 bg-slate-800 text-slate-200';
  }
}

export async function parseApiError(
  res: Response,
  fallbackMessage: string,
): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string; message?: string };
    return body.error || body.message || fallbackMessage;
  } catch {
    return fallbackMessage;
  }
}
