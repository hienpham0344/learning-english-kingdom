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

export const QUESTION_TYPES = [
  'multiple_choice',
  'typing',
  'word_order',
  'fill_blank',
] as const satisfies readonly QuestionType[];

export interface QuestionTypeMetadata {
  type: QuestionType;
  label: string;
  chooserTitle: string;
  badgeText: string;
  badgeVariant: PixelBadgeVariant;
  tier: 'primary' | 'secondary';
  description: string;
  exampleHint: string;
  promptPlaceholder: string;
}

export const QUESTION_TYPE_META: Record<QuestionType, QuestionTypeMetadata> = {
  multiple_choice: {
    type: 'multiple_choice',
    label: 'Trắc nghiệm A/B/C/D',
    chooserTitle: 'Trắc nghiệm (A/B/C/D)',
    badgeText: 'Phổ biến nhất',
    badgeVariant: 'royal',
    tier: 'primary',
    description: '4 ô đáp án màu sắc — học sinh chọn 1 đáp án đúng',
    exampleHint: 'Ví dụ: chọn A/B/C/D cho ngữ pháp hoặc từ vựng',
    promptPlaceholder: 'My brother ______ badminton every afternoon.',
  },
  typing: {
    type: 'typing',
    label: 'Gõ đáp án',
    chooserTitle: 'Nhập đáp án (Gõ chữ)',
    badgeText: 'Gõ chính xác',
    badgeVariant: 'emerald',
    tier: 'primary',
    description: 'Học sinh tự gõ đúng từ/cụm từ, ví dụ: apple',
    exampleHint: 'Ví dụ: Quả táo trong tiếng Anh là gì? → apple',
    promptPlaceholder: 'Quả táo trong tiếng Anh là gì?',
  },
  word_order: {
    type: 'word_order',
    label: 'Sắp xếp câu',
    chooserTitle: 'Sắp xếp câu',
    badgeText: 'Chế độ mở rộng',
    badgeVariant: 'gold',
    tier: 'secondary',
    description: 'Học sinh ghép các cụm từ bị xáo trộn thành câu đúng thứ tự',
    exampleHint: 'Ví dụ: I love my new school.',
    promptPlaceholder: 'Sắp xếp các từ sau thành câu tiếng Anh hoàn chỉnh.',
  },
  fill_blank: {
    type: 'fill_blank',
    label: 'Ghép chữ · 4 khối',
    chooserTitle: 'Ghép chữ · 4 khối',
    badgeText: 'Chế độ mở rộng',
    badgeVariant: 'wood',
    tier: 'secondary',
    description: 'Học sinh chọn nhanh từ đúng trong 4 khối chữ trên màn chơi',
    exampleHint: 'Ví dụ: Nghĩa tiếng Anh của “máy tính bỏ túi” → calculator',
    promptPlaceholder: 'Nghĩa tiếng Anh của từ “máy tính bỏ túi” là gì?',
  },
};

export interface McChoiceStyle {
  letter: string;
  nameVi: string;
  headerBg: string;
  cardBg: string;
  letterBg: string;
  previewTileBg: string;
  chipClass: string;
  chipCorrectClass: string;
}

export const MC_CHOICE_STYLES: readonly McChoiceStyle[] = [
  {
    letter: 'A',
    nameVi: 'Đỏ thẫm',
    headerBg: 'bg-[#b91c1c] text-[#fff5f5] shadow-[inset_2px_2px_0_#f87171,inset_-2px_-2px_0_#7f1d1d]',
    cardBg: 'bg-[#fff5f5]',
    letterBg: 'bg-[#7f1d1d] text-[#fff5f5]',
    previewTileBg:
      'bg-[#b91c1c] text-[#fff5f5] shadow-[inset_2px_2px_0_#f87171,inset_-2px_-2px_0_#7f1d1d,0_3px_0_#1b120c]',
    chipClass: 'border-[#991b1b] bg-[#fef2f2] text-[#450a0a]',
    chipCorrectClass:
      'border-[#065f46] bg-[#d1fae5] text-[#022c22] shadow-[inset_2px_2px_0_#ffffff,0_2px_0_#065f46]',
  },
  {
    letter: 'B',
    nameVi: 'Xanh dương',
    headerBg: 'bg-[#1d4ed8] text-[#eff6ff] shadow-[inset_2px_2px_0_#60a5fa,inset_-2px_-2px_0_#1e3a8a]',
    cardBg: 'bg-[#eff6ff]',
    letterBg: 'bg-[#172554] text-[#eff6ff]',
    previewTileBg:
      'bg-[#1d4ed8] text-[#eff6ff] shadow-[inset_2px_2px_0_#60a5fa,inset_-2px_-2px_0_#1e3a8a,0_3px_0_#1b120c]',
    chipClass: 'border-[#1e40af] bg-[#eff6ff] text-[#172554]',
    chipCorrectClass:
      'border-[#065f46] bg-[#d1fae5] text-[#022c22] shadow-[inset_2px_2px_0_#ffffff,0_2px_0_#065f46]',
  },
  {
    letter: 'C',
    nameVi: 'Xanh ngọc',
    headerBg: 'bg-[#047857] text-[#ecfdf5] shadow-[inset_2px_2px_0_#34d399,inset_-2px_-2px_0_#064e3b]',
    cardBg: 'bg-[#ecfdf5]',
    letterBg: 'bg-[#022c22] text-[#ecfdf5]',
    previewTileBg:
      'bg-[#047857] text-[#ecfdf5] shadow-[inset_2px_2px_0_#34d399,inset_-2px_-2px_0_#064e3b,0_3px_0_#1b120c]',
    chipClass: 'border-[#065f46] bg-[#ecfdf5] text-[#022c22]',
    chipCorrectClass:
      'border-[#065f46] bg-[#d1fae5] text-[#022c22] shadow-[inset_2px_2px_0_#ffffff,0_2px_0_#065f46]',
  },
  {
    letter: 'D',
    nameVi: 'Vàng hổ phách',
    headerBg: 'bg-[#d97706] text-[#fffbeb] shadow-[inset_2px_2px_0_#fde047,inset_-2px_-2px_0_#92400e]',
    cardBg: 'bg-[#fffbeb]',
    letterBg: 'bg-[#78350f] text-[#fffbeb]',
    previewTileBg:
      'bg-[#d97706] text-[#1c130d] shadow-[inset_2px_2px_0_#fde047,inset_-2px_-2px_0_#92400e,0_3px_0_#1b120c]',
    chipClass: 'border-[#b45309] bg-[#fffbeb] text-[#451a03]',
    chipCorrectClass:
      'border-[#065f46] bg-[#d1fae5] text-[#022c22] shadow-[inset_2px_2px_0_#ffffff,0_2px_0_#065f46]',
  },
] as const;

export function getMcChoiceStyle(index: number): McChoiceStyle {
  return MC_CHOICE_STYLES[index % MC_CHOICE_STYLES.length];
}

export interface QuestionBankActions {
  onRefreshStages: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function getQuestionTypeLabelVi(type: QuestionType): string {
  return QUESTION_TYPE_META[type]?.label ?? type;
}

export function getQuestionTypeBadgeVariant(type: QuestionType): PixelBadgeVariant {
  switch (type) {
    case 'multiple_choice':
      return 'royal';
    case 'typing':
      return 'emerald';
    case 'word_order':
      return 'gold';
    case 'fill_blank':
      return 'wood';
    default:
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
