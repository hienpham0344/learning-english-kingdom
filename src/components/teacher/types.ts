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
      return 'border-slate-700 bg-slate-800/70 text-slate-300';
    case 'fill_blank':
      return 'border-slate-700 bg-slate-900/70 text-slate-300';
    case 'word_order':
      return 'border-slate-600 bg-slate-800/70 text-slate-200';
    default:
      return 'border-slate-800 bg-slate-900/70 text-slate-400';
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
