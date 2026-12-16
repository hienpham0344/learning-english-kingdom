import { normalizeEnglishAnswer, normalizeTypingAnswer } from '@/lib/ranking';
import type { QuestionType } from '@/types/kingdom';

export const ALLOWED_QUESTION_TYPES: readonly QuestionType[] = [
  'multiple_choice',
  'fill_blank',
  'word_order',
  'typing',
];

export function isQuestionType(value: unknown): value is QuestionType {
  return ALLOWED_QUESTION_TYPES.some((type) => type === value);
}

export interface ValidatedQuestionPayload {
  questionType: QuestionType;
  prompt: string;
  correctAnswer: string;
  options: string[] | null;
  acceptedAnswers: string[] | null;
  points: number;
  ttsText: string | null;
  explanationVi: string;
}

export type RawQuestionInput = Partial<Record<keyof ValidatedQuestionPayload, unknown>>;
type ValidationError = { ok: false; error: string };

export function normalizeAcceptedAnswers(
  raw: unknown,
  correctAnswer: string,
): { ok: true; value: string[] | null } | ValidationError {
  if (raw == null) return { ok: true, value: null };
  if (!Array.isArray(raw) || !raw.every((item) => typeof item === 'string')) {
    return { ok: false, error: 'Danh sách đáp án thay thế chỉ được chứa văn bản.' };
  }

  const seen = new Set([normalizeTypingAnswer(correctAnswer)]);
  const answers: string[] = [];
  for (const item of raw) {
    const key = normalizeTypingAnswer(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    answers.push(item.trim());
    if (answers.length === 10) break;
  }
  return { ok: true, value: answers.length ? answers : null };
}

export function validateQuestionPayload(
  input: RawQuestionInput,
): { ok: true; data: ValidatedQuestionPayload } | ValidationError {
  const { questionType } = input;
  if (!isQuestionType(questionType)) {
    return { ok: false, error: 'Loại câu hỏi không hợp lệ.' };
  }

  const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
  const correctAnswer = typeof input.correctAnswer === 'string' ? input.correctAnswer.trim() : '';
  if (!prompt || !correctAnswer) {
    return { ok: false, error: 'Vui lòng nhập đầy đủ nội dung câu hỏi và đáp án đúng.' };
  }

  const points = input.points == null || input.points === '' ? 100 : input.points;
  if (typeof points !== 'number' || !Number.isInteger(points) || points < 10) {
    return { ok: false, error: 'Điểm câu hỏi phải là số nguyên từ 10 trở lên.' };
  }
  if (input.ttsText != null && typeof input.ttsText !== 'string') {
    return { ok: false, error: 'Nội dung đọc phát âm phải là văn bản.' };
  }
  if (input.explanationVi != null && typeof input.explanationVi !== 'string') {
    return { ok: false, error: 'Lời giải thích phải là văn bản.' };
  }

  let options: string[] | null = null;
  let acceptedAnswers: string[] | null = null;
  if (questionType === 'typing') {
    const result = normalizeAcceptedAnswers(input.acceptedAnswers, correctAnswer);
    if (!result.ok) return result;
    acceptedAnswers = result.value;
  } else if (questionType === 'multiple_choice' || questionType === 'word_order') {
    const raw = input.options ?? [];
    if (!Array.isArray(raw) || !raw.every((item) => typeof item === 'string')) {
      return { ok: false, error: 'Danh sách lựa chọn chỉ được chứa văn bản.' };
    }
    const trimmed = raw.map((item) => item.trim()).filter(Boolean);
    if (questionType === 'multiple_choice') {
      if (trimmed.length < 2 || trimmed.length > 4) {
        return { ok: false, error: 'Câu hỏi trắc nghiệm cần từ 2 đến 4 lựa chọn.' };
      }
      const choices = new Set(trimmed.map(normalizeEnglishAnswer));
      if (choices.size !== trimmed.length || choices.has('')) {
        return { ok: false, error: 'Các lựa chọn phải có nội dung và không được trùng nhau.' };
      }
      if (!choices.has(normalizeEnglishAnswer(correctAnswer))) {
        return { ok: false, error: 'Đáp án đúng phải khớp với một trong các lựa chọn.' };
      }
    } else if (trimmed.length === 1) {
      return { ok: false, error: 'Câu hỏi sắp xếp câu cần ít nhất 2 từ hoặc cụm từ.' };
    }
    options = trimmed.length ? trimmed : null;
  }

  return {
    ok: true,
    data: {
      questionType,
      prompt,
      correctAnswer,
      options,
      acceptedAnswers,
      points,
      ttsText: input.ttsText?.trim() || null,
      explanationVi: input.explanationVi?.trim() ?? '',
    },
  };
}
