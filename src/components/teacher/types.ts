import type { PixelBadgeVariant } from '@/components/pixel/PixelFrame';
import { MONSTER_SPRITES, NPC_TEACHER_SPRITE } from '@/lib/constants';
import type { MonsterSpriteId, QuestionItem, QuestionType, StageSummary } from '@/types/kingdom';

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

export const WORLD_TEACHER_SPRITE = '/world/actors/teacher.png';

export function getWorldMonsterSpriteUrl(spriteId: string): string {
  return `/world/monsters/${spriteId}.png`;
}

export function getFallbackMonsterSpriteUrl(spriteId: string): string {
  const key = spriteId as MonsterSpriteId;
  return MONSTER_SPRITES[key] || MONSTER_SPRITES['chalk-golem'];
}

export function getFallbackTeacherSpriteUrl(): string {
  return NPC_TEACHER_SPRITE;
}

export const QUESTION_TYPES = ['multiple_choice', 'fill_blank', 'word_order', 'typing'] as const;

export interface QuestionBankActions {
  onRefreshStages: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function getQuestionTypeLabelVi(type: QuestionType): string {
  switch (type) {
    case 'multiple_choice':
      return 'Trắc nghiệm';
    case 'fill_blank':
      return 'Từ vựng · Ghép chữ';
    case 'word_order':
      return 'Sắp xếp câu';
    case 'typing':
      return 'Nhập đáp án';
    default:
      return type;
  }
}

export function getQuestionTypeBadgeVariant(type: QuestionType): PixelBadgeVariant {
  switch (type) {
    case 'multiple_choice':
      return 'royal';
    case 'fill_blank':
      return 'emerald';
    case 'word_order':
      return 'gold';
    case 'typing':
      return 'slate';
  }
}

export async function parseApiError(res: Response, fallbackMessage: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string; message?: string };
    return body.error || body.message || fallbackMessage;
  } catch {
    return fallbackMessage;
  }
}

export async function postStageAction(payload: object, fallbackMessage: string) {
  const res = await fetch('/api/teacher/stages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseApiError(res, fallbackMessage));
  return res;
}

export function deleteQuestion(questionId: string) {
  return postStageAction({ action: 'delete_question', questionId }, 'Không thể xóa câu hỏi này.');
}
