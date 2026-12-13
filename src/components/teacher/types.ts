import { MONSTER_SPRITES, NPC_TEACHER_SPRITE } from '@/lib/constants';
import type {
  MonsterSpriteId,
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

export const TEACHER_UI = {
  pageBg: 'bg-[#F6F5F0] text-[#18181B]',
  sheet:
    'rounded-xl border border-[#E2DFD7] bg-white shadow-[0_1px_2px_rgba(24,24,27,0.03)]',
  inset: 'rounded-lg border border-[#E8E5DD] bg-[#FAF9F5]',
  label: 'mb-1.5 block text-[13px] font-semibold text-[#27272A]',
  hint: 'mt-1.5 text-[12.5px] leading-relaxed text-[#6B675E]',
  input:
    'w-full rounded-lg border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-[14px] text-[#18181B] placeholder:text-[#9A958B] transition-colors focus:border-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#18181B]/10',
  btnPrimary:
    'inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#18181B] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#2D2D32] active:translate-y-[0.5px] disabled:cursor-not-allowed disabled:opacity-50',
  btnSecondary:
    'inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#D5D1C7] bg-white px-3.5 text-[13.5px] font-medium text-[#18181B] transition-colors hover:border-[#B8B2A4] hover:bg-[#F7F6F1] disabled:cursor-not-allowed disabled:opacity-50',
  btnSmallSecondary:
    'inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#DCD8CE] bg-white px-2.5 text-[12.5px] font-medium text-[#27272A] transition-colors hover:border-[#BDB7A9] hover:bg-[#F6F5F0] disabled:cursor-not-allowed disabled:opacity-50',
  btnDangerOutline:
    'inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#F2C6C6] bg-white px-2.5 text-[12.5px] font-medium text-[#B91C1C] transition-colors hover:border-[#E29B9B] hover:bg-[#FEF2F2] disabled:cursor-not-allowed disabled:opacity-50',
  btnDangerSolid:
    'inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-[#DC2626] px-3 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-50',
} as const;

export function getQuestionTypeLabelVi(type: QuestionType): string {
  switch (type) {
    case 'multiple_choice':
      return 'Trắc nghiệm';
    case 'fill_blank':
      return 'Từ vựng · Ghép chữ';
    case 'word_order':
      return 'Sắp xếp câu';
    default:
      return type;
  }
}

export function getQuestionTypeBadgeStyle(type: QuestionType): string {
  switch (type) {
    case 'multiple_choice':
      return 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]';
    case 'fill_blank':
      return 'border-[#DDD6FE] bg-[#F5F3FF] text-[#5B21B6]';
    case 'word_order':
      return 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]';
    default:
      return 'border-[#E4E4E7] bg-[#F4F4F5] text-[#52525B]';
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
