import { validateBriefTopic } from '@/lib/ai-studio/topic-validation';
import {
  retrieveCurriculumContext,
  type CurriculumGroundingSummary,
  type CurriculumRagContext,
  type CurriculumUnit,
} from '@/lib/curriculum';
import { resolveMonsterSprite } from '@/lib/constants';
import { ALLOWED_QUESTION_TYPES } from '@/lib/question-validation';
import type {
  ClarificationQuestion, ClarificationSlot, DifficultyLevel, KnowledgeFocus,
  QuestionAuthoringBrief, StageDraftMetadata, StudioGenerateRequest,
} from '@/types/ai-studio';
import type { QuestionType } from '@/types/kingdom';
import { getFallbackCandidates } from './fallback';

export function fold(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
}

const typePatterns: Record<QuestionType, RegExp> = {
  multiple_choice: /\b(mcq|multiple[ _-]choice|trac nghiem|chon dap an)\b/,
  fill_blank: /\b(fill[ _-](?:in[ _-])?(?:the[ _-])?blanks?|dien (?:vao )?(?:cho )?trong|dien tu|ghep chu)\b/,
  word_order: /\b(word[ _-]order|reorder|sap xep|dao tu|xep tu)\b/,
  typing: /\b(typing|dien chu|go (?:tu|phim|dap an|chu)|nhap (?:tu|dap an)|tu luan)\b/,
};

export function extractTypes(text: string): QuestionType[] {
  const value = fold(text);
  const types = ALLOWED_QUESTION_TYPES.filter((type) => typePatterns[type].test(value))
    .sort((a, b) => value.search(typePatterns[a]) - value.search(typePatterns[b]));
  if (!types.length && /\b(tat ca|ca 4|all types)\b/.test(value)) return [...ALLOWED_QUESTION_TYPES];
  return types;
}

function focus(value: string): KnowledgeFocus | undefined {
  if (/\b(mixed|hon hop|tong hop|ket hop)\b/.test(value)) return 'mixed';
  if (/\b(vocab(?:ulary)?|tu vung)\b/.test(value)) return 'vocabulary';
  if (/\b(grammar|ngu phap|thi hien tai|present simple|past simple)\b/.test(value)) return 'grammar';
  if (/\b(communication|giao tiep|hoi thoai)\b/.test(value)) return 'communication';
}

function difficulty(value: string): DifficultyLevel | undefined {
  if (/\b(medium|trung binh|vua phai|b1|b2|kha)\b/.test(value)) return 'medium';
  if (/\b(hard|nang cao|kho|c1|c2)\b/.test(value)) return 'hard';
  if (/\b(easy|co ban|a1|a2)\b/.test(value) || /(?:^|\s)dễ(?:\s|$|[.,!])/iu.test(value)) return 'easy';
}

export function clarification(
  slot: ClarificationSlot, promptVi: string, reasonVi: string, suggestedChips: string[],
): ClarificationQuestion {
  return { id: slot, slot, promptVi, reasonVi, suggestedChips, allowCustom: true };
}

// The fallback module owns the pair grammar. Its typing path is linear, whereas
// generating MCQ distractors for the entire pasted list would be quadratic.
export function vocabularyForBrief(brief: QuestionAuthoringBrief) {
  const topic = [brief.topic, brief.rawNotes].filter(Boolean).join('\n');
  const candidates = getFallbackCandidates({
    topic, stageTitle: '', monsterName: '', monsterSprite: '', questionCount: 15, questionTypes: ['typing'],
  }, 30);
  return candidates.flatMap((q) => {
    const match = q.prompt.match(/^Nhập từ hoặc cụm từ tiếng Anh có nghĩa là "(.+)"\.$/);
    return match && q.ttsText === q.correctAnswer ? [{ word: q.correctAnswer, meaning: match[1] }] : [];
  });
}

const countPattern = /(\d+)(\s*(?:câu|questions?)\b)/giu;
function quotaType(afterCount: string) {
  const tail = fold(afterCount.slice(0, 60).trimStart());
  return ALLOWED_QUESTION_TYPES.find((type) => tail.search(typePatterns[type]) === 0);
}

export function analyzeAuthoringBrief(
  brief: QuestionAuthoringBrief,
  answers: StudioGenerateRequest['clarificationAnswers'] = {},
  vocabulary = vocabularyForBrief(brief),
) {
  const normalizedBrief = { ...brief, topic: brief.topic.trim() };
  delete normalizedBrief.typeCounts;
  const text = [brief.topic, brief.rawNotes].filter(Boolean).join('\n');
  const folded = fold(text);
  const questions: ClarificationQuestion[] = [];
  normalizedBrief.knowledgeFocus = focus(fold(String(answers.knowledgeFocus ?? ''))) ??
    brief.knowledgeFocus ?? focus(folded);
  const level = String(answers.difficultyLevel ?? '');
  normalizedBrief.difficultyLevel = difficulty(level) ?? difficulty(fold(level)) ??
    brief.difficultyLevel ?? difficulty(text) ?? difficulty(folded);
  if (level && normalizedBrief.difficultyLevel && /\b[a-c][12]\b/i.test(level)) normalizedBrief.proficiency = level.slice(0, 500);
  const chosenTypes = extractTypes(String(answers.preferredTypes ?? ''));
  normalizedBrief.preferredTypes = [...new Set(chosenTypes.length ? chosenTypes :
    brief.preferredTypes?.length ? brief.preferredTypes : extractTypes(text))];

  const totals: number[] = [];
  const quotas: Partial<Record<QuestionType, number>> = {};
  for (const match of text.matchAll(countPattern)) {
    const type = quotaType(text.slice(match.index + match[0].length));
    if (type && Number(match[1]) > 0) quotas[type] = (quotas[type] ?? 0) + Number(match[1]);
    else totals.push(Number(match[1]));
  }
  const quotaTotal = Object.values(quotas).reduce((sum, n) => sum + n, 0);
  function setCount(requested: number) {
    const count = Math.max(3, Math.min(15, requested));
    normalizedBrief.questionCount = count;
    const align = (s: string, limit: number) => {
      const aligned = s.replace(countPattern, (original, _n: string, unit: string, offset: number) =>
        quotaType(s.slice(offset + original.length)) ? original : count + unit);
      return aligned.length <= limit ? aligned : s;
    };
    normalizedBrief.topic = align(normalizedBrief.topic, 4000);
    if (normalizedBrief.rawNotes) normalizedBrief.rawNotes = align(normalizedBrief.rawNotes, 24000);
  }
  const chosen = String(answers.conflict_count ?? '').match(/-?\d+/)?.[0];
  if (chosen) setCount(Number(chosen));
  const scope = fold(String(answers.vocabulary_scope ?? ''));
  if (/^(?:6|giam.*6)/.test(scope)) setCount(6);
  const count = normalizedBrief.questionCount;
  const conflict = quotaTotal > 0 && quotaTotal !== count;
  if (conflict || (!chosen && totals.some((n) => n !== brief.questionCount) && count === brief.questionCount)) {
    const values = conflict ? [quotaTotal] : [...new Set([count, ...totals])];
    questions.push(clarification('conflict_count', 'Thầy cô muốn tạo bao nhiêu câu?',
      conflict ? `Tổng số câu theo từng dạng là ${quotaTotal}. Hãy chọn đúng tổng hoặc sửa đề bài.`
        : 'Số câu trong ghi chú khác số đã chọn.',
      values.filter((n) => n >= 3 && n <= 15).slice(0, 3).map((n) => `${n} câu`)));
  } else if (quotaTotal) {
    const missingType = ALLOWED_QUESTION_TYPES.some((type) => quotas[type] && !normalizedBrief.preferredTypes?.includes(type));
    if (missingType) {
      questions.push(clarification('preferredTypes', 'Thầy cô muốn giữ những dạng câu nào?',
        'Các dạng đã chọn chưa bao gồm đủ dạng trong đề bài. Hãy chọn đủ dạng hoặc sửa đề bài.',
        ['Trắc nghiệm', 'Điền từ', 'Sắp xếp từ', 'Gõ đáp án']));
    } else normalizedBrief.typeCounts = quotas;
  }
  const optIn = /\b(cho phep (?:ai )?(?:bo sung|mo rong|them)|co the them tu)\b/;
  const denied = /\b(khong|cam|dung|no|do not)\b/;
  const expanded = scope
    ? !denied.test(scope) && /\b(cho phep|mo rong|bo sung|expand|allow|them tu|co|yes)\b/.test(scope)
    : brief.allowVocabularyExpansion ?? folded.split(/[;\n.!?]/).some((s) => !denied.test(s) && optIn.test(s));
  if (brief.useCurriculumRag === false) {
    normalizedBrief.allowVocabularyExpansion = false;
  } else if (vocabulary.length && (normalizedBrief.knowledgeFocus === 'vocabulary' || scope || expanded ||
      /\b(?:chi dung|chi su dung|khong (?:cho phep (?:ai )?)?(?:mo rong|them|bo sung))\b/.test(folded))) {
    normalizedBrief.allowVocabularyExpansion = expanded;
    if (vocabulary.length <= 2 && count > 6 && !expanded) {
      questions.push(clarification('vocabulary_scope', 'Có thể bổ sung từ cùng chủ đề không?',
        'Danh sách chỉ có một hoặc hai từ, dễ tạo câu trùng.', ['Cho phép AI mở rộng', 'Giảm còn 6 câu']));
    }
  }
  if (!normalizedBrief.knowledgeFocus) questions.push(clarification('knowledgeFocus',
    'Thầy cô muốn luyện nội dung nào?', 'Cần xác định kiến thức trọng tâm.',
    ['Từ vựng', 'Ngữ pháp', 'Giao tiếp', 'Tổng hợp']));
  if (!normalizedBrief.difficultyLevel) questions.push(clarification('difficultyLevel',
    'Độ khó phù hợp là mức nào?', 'Chọn Dễ, Trung bình, Khó hoặc nhập trình độ từ A1 đến C2.', ['Dễ', 'Trung bình', 'Khó']));
  if (!normalizedBrief.preferredTypes.length) questions.push(clarification('preferredTypes',
    'Thầy cô muốn dùng dạng câu nào?', 'Mỗi dạng luyện một kỹ năng khác nhau.',
    ['Trắc nghiệm', 'Điền từ', 'Sắp xếp từ', 'Gõ đáp án']));
  if (questions.length) {
    const curriculumGrounding = normalizedBrief.useCurriculumRag !== false &&
      validateBriefTopic(normalizedBrief.topic, normalizedBrief.rawNotes).valid
      ? retrieveCurriculumContext(normalizedBrief, { topK: 2 }).grounding
      : undefined;
    return {
      status: 'clarification_needed' as const,
      questions: questions.slice(0, 3),
      normalizedBrief,
      curriculumGrounding,
    };
  }
  return { status: 'ready' as const, normalizedBrief };
}

const STRONG_UNIT_SCORE = 0.45;
const MIN_SCORE_MARGIN = 0.08;

export function selectStrongCurriculumUnit(
  rag: CurriculumRagContext,
  briefTopic: string,
): CurriculumUnit | undefined {
  const explicitMatch = briefTopic.match(/\b(?:unit|bài|bai|u)\s*(1[0-2]|[1-9])\b/iu);
  if (explicitMatch) {
    const explicitNum = Number(explicitMatch[1]);
    const direct = rag.units.find((u) => u.unitNumber === explicitNum);
    if (direct) return direct;
  }

  const ranked = [...rag.grounding.matchedUnits].sort((a, b) => b.score - a.score);
  const top = ranked[0];
  if (!top || top.score < STRONG_UNIT_SCORE) return undefined;
  const second = ranked[1];
  if (second && top.score < 0.75 && top.score - second.score < MIN_SCORE_MARGIN) {
    return undefined;
  }
  return rag.units.find((u) => u.id === top.unitId);
}

export function nonEmptyMetadata(
  meta?: Partial<StageDraftMetadata>,
): Partial<StageDraftMetadata> {
  if (!meta) return {};
  const cleaned: Partial<StageDraftMetadata> = {};
  if (meta.title?.trim()) cleaned.title = meta.title.trim();
  if (meta.bossName?.trim()) cleaned.bossName = meta.bossName.trim();
  if (meta.bossSprite?.trim()) cleaned.bossSprite = meta.bossSprite.trim();
  if (meta.description?.trim()) cleaned.description = meta.description.trim();
  return cleaned;
}

export function curriculumMetadataDefaults(
  rag: CurriculumRagContext,
  briefTopic: string,
  teacherMetadata?: Partial<StageDraftMetadata>,
): Partial<StageDraftMetadata> {
  const explicit = nonEmptyMetadata(teacherMetadata);
  const strongUnit = selectStrongCurriculumUnit(rag, briefTopic);
  if (!strongUnit) return explicit;

  const { bossSuggestion } = strongUnit;
  return {
    title: explicit.title ?? bossSuggestion.stageTitleVi.trim(),
    bossName: explicit.bossName ?? bossSuggestion.bossName.trim(),
    bossSprite: explicit.bossSprite ?? resolveMonsterSprite(bossSuggestion.bossSprite),
    description: explicit.description ?? bossSuggestion.descriptionVi.trim(),
  };
}

export type { CurriculumGroundingSummary };
