import type { AiConnectionTestRequest, AiProviderPreflight } from '@/types/ai-studio';
import type { TeacherSettingsPublic } from '@/types/kingdom';
import { MONSTER_SPRITES, NPC_TEACHER_SPRITE } from '@/lib/constants';
import type { MonsterSpriteId, QuestionItem, QuestionType, StageSummary } from '@/types/kingdom';

export type TeacherBadgeVariant =
  | 'gold'
  | 'emerald'
  | 'crimson'
  | 'royal'
  | 'slate'
  | 'muted';

export type TeacherStageWithQuestions = StageSummary & {
  questions: QuestionItem[];
};

export interface TeacherStagesResponse {
  stages: TeacherStageWithQuestions[];
}

export const PREFLIGHT_LABELS = {
  ready: { label: 'AI SẴN SÀNG', variant: 'emerald' },
  missing_key: { label: 'CHƯA CÓ API KEY', variant: 'gold' },
  invalid_config: { label: 'CẤU HÌNH LỖI', variant: 'crimson' },
} as const satisfies Record<AiProviderPreflight['status'], { label: string; variant: TeacherBadgeVariant }>;

type AiFields = Pick<TeacherSettingsPublic, 'aiProvider' | 'aiBaseUrl' | 'aiModel'>;

export function getConnectionTestRequest(saved: AiFields, form: AiFields & { aiApiKey: string }): AiConnectionTestRequest {
  const aiApiKey = form.aiApiKey.trim();
  const aiBaseUrl = form.aiBaseUrl.trim();
  const aiModel = form.aiModel.trim();
  if (!aiApiKey && form.aiProvider === saved.aiProvider && aiBaseUrl === saved.aiBaseUrl &&
      aiModel === saved.aiModel) return { target: 'saved' };
  return {
    target: 'draft',
    overrides: { aiProvider: form.aiProvider, aiBaseUrl: aiBaseUrl || null, aiModel: aiModel || null,
      ...(aiApiKey && { aiApiKey }) },
  };
}

export const KEY_SOURCE_LABELS = {
  db: 'Đã lưu trên Cổng Giáo Viên (DB)', env: 'Biến môi trường máy chủ (.env)', none: 'Chưa có khóa',
} satisfies Record<AiProviderPreflight['keySource'], string>;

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
  badgeVariant: TeacherBadgeVariant;
  tier: 'primary' | 'secondary';
  description: string;
  exampleHint: string;
  promptPlaceholder: string;
}

export const QUESTION_TYPE_META: Record<QuestionType, QuestionTypeMetadata> = {
  multiple_choice: {
    type: 'multiple_choice',
    label: 'Trắc nghiệm',
    chooserTitle: 'Trắc nghiệm (A / B / C / D)',
    badgeText: 'Phổ biến',
    badgeVariant: 'slate',
    tier: 'primary',
    description: '4 đáp án A, B, C, D — học sinh chọn 1 đáp án đúng.',
    exampleHint: 'Ví dụ: chọn A/B/C/D cho ngữ pháp hoặc từ vựng',
    promptPlaceholder: 'My brother ______ badminton every afternoon.',
  },
  typing: {
    type: 'typing',
    label: 'Điền chữ',
    chooserTitle: 'Điền chữ (Gõ đáp án)',
    badgeText: 'Gõ đáp án',
    badgeVariant: 'emerald',
    tier: 'primary',
    description: 'Học sinh tự gõ đúng từ hoặc cụm từ (ví dụ: apple).',
    exampleHint: 'Ví dụ: Quả táo trong tiếng Anh là gì? → apple',
    promptPlaceholder: 'Quả táo trong tiếng Anh là gì?',
  },
  word_order: {
    type: 'word_order',
    label: 'Sắp xếp câu',
    chooserTitle: 'Sắp xếp câu',
    badgeText: 'Dạng khác',
    badgeVariant: 'slate',
    tier: 'secondary',
    description: 'Học sinh ghép các cụm từ bị xáo trộn thành câu đúng thứ tự.',
    exampleHint: 'Ví dụ: I love my new school.',
    promptPlaceholder: 'Sắp xếp các từ sau thành câu tiếng Anh hoàn chỉnh.',
  },
  fill_blank: {
    type: 'fill_blank',
    label: 'Ghép chữ',
    chooserTitle: 'Ghép chữ',
    badgeText: 'Dạng khác',
    badgeVariant: 'slate',
    tier: 'secondary',
    description: 'Học sinh chọn nhanh từ đúng trong 4 khối chữ trên màn chơi.',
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

const NEUTRAL_CHOICE_BASE = {
  headerBg: 'bg-stone-100 text-stone-800',
  cardBg: 'bg-white',
  letterBg: 'bg-stone-200 text-stone-700',
  previewTileBg: 'bg-stone-50 text-stone-700 border border-stone-200',
  chipClass: 'border-stone-200 bg-stone-50 text-stone-600',
  chipCorrectClass: 'border-emerald-300 bg-emerald-50 text-emerald-900',
} as const;

export const MC_CHOICE_STYLES: readonly McChoiceStyle[] = [
  { letter: 'A', nameVi: 'Đáp án A', ...NEUTRAL_CHOICE_BASE },
  { letter: 'B', nameVi: 'Đáp án B', ...NEUTRAL_CHOICE_BASE },
  { letter: 'C', nameVi: 'Đáp án C', ...NEUTRAL_CHOICE_BASE },
  { letter: 'D', nameVi: 'Đáp án D', ...NEUTRAL_CHOICE_BASE },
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

export function getQuestionTypeBadgeVariant(type: QuestionType): TeacherBadgeVariant {
  switch (type) {
    case 'typing':
      return 'emerald';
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
