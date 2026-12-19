import { resolveMonsterSprite } from '@/lib/constants';
import { validateQuestionPayload } from '@/lib/question-validation';
import { normalizeEnglishAnswer, normalizeTypingAnswer } from '@/lib/ranking';
import type {
  DraftDiff, DraftQuestion, HarnessQuestionCheck, HarnessReport, StageDraft,
} from '@/types/ai-studio';
import {
  exceedsAnswerLimit, MAX_OPTION_LENGTH, MAX_TEXT_LENGTH, MAX_LIST_LENGTH, orderedTokens, studioPoints,
} from './question-tools';
import type { QuestionType } from '@/types/kingdom';

type InputQuestion = Omit<DraftQuestion, 'type'> & { type: QuestionType | 'mcq' | 'reorder' };
type InputDraft = Omit<StageDraft, 'questions'> & { questions: InputQuestion[] };

export function normalizeStudioType(type: InputQuestion['type']): QuestionType {
  if (type === 'mcq') return 'multiple_choice';
  if (type === 'reorder') return 'word_order';
  return type;
}

function leaks(text: string | undefined, answer: string): boolean {
  // Underscores and punctuation are boundaries. A short answer like "is" must not match "this".
  const words = (value: string) =>
    normalizeTypingAnswer(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const key = words(answer);
  return Boolean(key && text && ` ${words(text)} `.includes(` ${key} `));
}

function sameList(a: string[], b: string[]) {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

export function checkQuestion(input: InputQuestion, index = 0, ids = new Set<string>(), prompts = new Set<string>()) {
  const q: DraftQuestion = {
    ...input,
    points: studioPoints(input.points),
    clientId: input.clientId.trim(),
    type: normalizeStudioType(input.type),
    prompt: input.prompt.trim(),
    correctAnswer: input.correctAnswer.trim(),
    options: (input.options ?? []).map((s) => s.trim()),
    explanationVi: input.explanationVi.trim(),
  };
  const repairs: string[] = [];
  const errors: string[] = [];
  if (input.points !== undefined && input.points !== q.points) {
    repairs.push('Điều chỉnh điểm về số nguyên từ 50 đến 500.');
  }
  const lists = [input.options, input.wordBank, input.acceptedAnswers];
  if (lists.some((list) => list && (list.length > MAX_LIST_LENGTH || list.some((s) => s.length > MAX_OPTION_LENGTH)))) {
    errors.push(`Mỗi danh sách tối đa ${MAX_LIST_LENGTH} mục, mỗi mục tối đa ${MAX_OPTION_LENGTH} ký tự.`);
  }
  if ([input.prompt, input.correctAnswer, input.explanationVi, input.ttsText, input.hintVi]
    .some((v) => v && v.length > MAX_TEXT_LENGTH)) errors.push(`Mỗi trường tối đa ${MAX_TEXT_LENGTH} ký tự.`);
  if (q.type !== input.type) repairs.push('Chuẩn hóa loại câu hỏi.');
  if (!q.clientId || q.clientId.length > 128 || ids.has(q.clientId)) errors.push('Mã câu hỏi trống hoặc trùng.');
  ids.add(q.clientId);
  const promptKey = normalizeEnglishAnswer(q.prompt);
  if (prompts.has(promptKey)) errors.push('Nội dung câu hỏi bị trùng.');
  prompts.add(promptKey);

  const answer = q.correctAnswer;
  if (q.type === 'multiple_choice') {
    if (q.options.some((option) => !option)) errors.push('Lựa chọn không được để trống.');
    const option = q.options.find((item) => normalizeTypingAnswer(item) === normalizeTypingAnswer(answer));
    if (option && option !== answer) {
      q.correctAnswer = option;
      repairs.push('Khớp đáp án với lựa chọn.');
    } else if (!option && q.options.some((item) => normalizeEnglishAnswer(item) === normalizeEnglishAnswer(answer))) {
      errors.push('Đáp án đúng phải khớp với một lựa chọn.');
    }
  } else if (q.type === 'word_order') {
    const shuffled = orderedTokens(answer, q.options.length ? q.options : q.wordBank);
    if (!shuffled.length || shuffled.some((word) => word.length > MAX_OPTION_LENGTH)) {
      errors.push('Cần 3–10 từ có thể đảo thứ tự, mỗi từ tối đa 500 ký tự.');
    } else if (!sameList(q.options, shuffled) || (q.wordBank && !sameList(q.wordBank, shuffled))) {
      repairs.push('Tạo lại các thẻ từ đã đảo thứ tự.');
      q.options = shuffled;
      q.wordBank = [...shuffled];
    }
  } else if (q.type === 'fill_blank') {
    if (!q.prompt.includes('___')) errors.push('Thiếu chỗ trống ___.');
    if (answer.split(/\s+/).length > 3) errors.push('Đáp án chỉ được có 1–3 từ.');
    if (leaks(q.prompt, answer) || /_[^_\n]*[\p{L}\p{N}][^_\n]*_/u.test(q.prompt.replace(/_{3,}/g, ' '))) {
      errors.push('Đề bài làm lộ đáp án.');
    }
    if (leaks(q.hintVi, answer)) errors.push('Gợi ý làm lộ đáp án.');
  }

  if ([answer, ...(q.acceptedAnswers ?? [])].some((a) => leaks(q.ttsText, a))) {
    delete q.ttsText;
    repairs.push('Xóa nội dung đọc làm lộ đáp án.');
  }
  if (q.hintVi?.trim()) {
    const explanation = [q.explanationVi, q.hintVi.trim()].filter(Boolean).join('\n');
    if (explanation.length > MAX_TEXT_LENGTH) errors.push('Rút ngắn lời giải để lưu cả gợi ý.');
    else {
      q.explanationVi = explanation;
      delete q.hintVi;
      repairs.push('Gộp gợi ý vào lời giải sau khi trả lời.');
    }
  }
  if (!q.explanationVi && q.correctAnswer) {
    q.explanationVi = q.type === 'word_order'
      ? `Câu hoàn chỉnh là “${q.correctAnswer}”.`
      : `Đáp án đúng là “${q.correctAnswer}”.`;
    if (q.explanationVi.length > MAX_TEXT_LENGTH) q.explanationVi = 'Hãy đối chiếu với đáp án đúng ở trên.';
    repairs.push('Bổ sung lời giải tiếng Việt.');
  }
  const result = validateQuestionPayload({ ...q, questionType: q.type });
  if (!result.ok) {
    errors.push(result.error);
  } else {
    q.options = result.data.options ?? [];
    if (q.acceptedAnswers) {
      const accepted = result.data.acceptedAnswers ?? [];
      if (!sameList(q.acceptedAnswers, accepted)) repairs.push('Chuẩn hóa đáp án thay thế.');
      q.acceptedAnswers = accepted;
    }
    if (q.type === 'typing' && [answer, ...(q.acceptedAnswers ?? [])].some((a) => leaks(q.prompt, a))) {
      errors.push('Đề bài làm lộ đáp án.');
    }
  }
  const check: HarnessQuestionCheck = {
    clientId: q.clientId, index, repairs, errors,
    status: errors.length ? 'invalid' : repairs.length ? 'repaired' : 'valid',
  };
  return { question: q, check };
}

export function normalizeDraftMetadata(value: Partial<StageDraft['metadata']>, topic: string): StageDraft['metadata'] {
  return {
    title: value.title?.trim() || topic.trim().split('\n')[0].slice(0, 80) || 'Ải tiếng Anh',
    bossName: value.bossName?.trim() || 'Quái Vật Tri Thức',
    bossSprite: resolveMonsterSprite(value.bossSprite),
    description: value.description ?? '',
  };
}

// Only an intentional edit to the list changes the agreed size or permits a new type.
export function briefAfterEdit(previous: StageDraft, questions: DraftQuestion[]) {
  const brief = { ...previous.brief };
  if (questions.length !== previous.questions.length) brief.questionCount = questions.length;
  const before = new Map(previous.questions.map((q) => [q.clientId, q.type]));
  const changed = questions.filter((q) => before.get(q.clientId) !== q.type);
  if (changed.length || questions.length !== previous.questions.length) delete brief.typeCounts;
  if (brief.preferredTypes?.length) {
    brief.preferredTypes = [...new Set([...brief.preferredTypes, ...changed.map((q) => q.type)])];
  }
  return brief;
}

export function validateAndRepairStageDraft(
  input: InputDraft,
  options: { expectedCount?: number; preferredTypes?: QuestionType[]; approval?: boolean } = {},
): { draft: StageDraft; harnessReport: HarnessReport } {
  const metadata = normalizeDraftMetadata(input.metadata, input.brief.topic);
  const warnings: string[] = [];
  const briefValid = input.brief.topic.trim().length > 0 && input.brief.topic.trim().length <= 4000 &&
    (input.brief.rawNotes?.trim().length ?? 0) <= 24000 && (input.brief.proficiency?.length ?? 0) <= 500;
  if (!briefValid) warnings.push('Kiểm tra độ dài của chủ đề và ghi chú trong đề bài.');
  const metadataValid = metadata.title.length <= 200 && metadata.bossName.length <= 120 &&
    metadata.description.length <= MAX_TEXT_LENGTH && input.metadata.bossSprite.length <= 100;
  if (!metadataValid) warnings.push('Thông tin ải vượt quá độ dài cho phép.');
  if (metadata.title !== input.metadata.title || metadata.bossName !== input.metadata.bossName ||
      metadata.bossSprite !== input.metadata.bossSprite) {
    warnings.push('Đã chuẩn hóa thông tin ải.');
  }
  const ids = new Set<string>();
  const prompts = new Set<string>();
  const results = input.questions.map((q, i) => checkQuestion(q, i, ids, prompts));
  const questions = results.map((row) => row.question);
  const perQuestion = results.map((row) => row.check);
  const totalChecks = questions.length;
  const quotasValid = Object.entries(input.brief.typeCounts ?? {}).every(([type, count]) =>
    questions.filter((q) => q.type === type).length === count);
  if (!quotasValid) warnings.push('Số câu theo từng dạng chưa đúng yêu cầu.');
  const countValid = totalChecks >= 3 && totalChecks <= 15 && totalChecks === input.brief.questionCount &&
    (options.expectedCount === undefined || options.expectedCount === totalChecks);
  if (!countValid) warnings.push(totalChecks < 3 || totalChecks > 15
    ? 'Mỗi ải cần 3–15 câu.' : `Cần đúng ${input.brief.questionCount} câu.`);
  questions.forEach((q, i) => {
    const check = perQuestion[i];
    if ([input.brief.preferredTypes, options.preferredTypes].some((types) => types?.length && !types.includes(q.type))) {
      check.errors.push('Loại câu hỏi nằm ngoài yêu cầu.');
    }
    if (options.approval && q.type === 'typing' && exceedsAnswerLimit(input.questions[i])) {
      check.errors.push('Chỉ lưu được 10 đáp án thay thế. Hãy kiểm định lại và duyệt danh sách đã rút gọn.');
    }
    if (check.errors.length) check.status = 'invalid';
  });
  const invalidCount = perQuestion.filter((row) => row.status === 'invalid').length;
  const autoRepairedCount = perQuestion.filter((row) => row.status === 'repaired').length;
  return {
    draft: { ...input, metadata, questions },
    harnessReport: {
      valid: briefValid && metadataValid && quotasValid && countValid && invalidCount === 0, totalChecks,
      passedCount: totalChecks - invalidCount - autoRepairedCount,
      autoRepairedCount, invalidCount, warnings, perQuestion,
    },
  };
}

export function computeDraftDiff(prev: StageDraft, next: StageDraft): DraftDiff {
  const before = new Map(prev.questions.map((q) => [q.clientId, q]));
  const after = new Map(next.questions.map((q) => [q.clientId, q]));
  const addedIds = [...after.keys()].filter((id) => !before.has(id));
  const removedIds = [...before.keys()].filter((id) => !after.has(id));
  const oldOrder = [...before.keys()].filter((id) => after.has(id));
  const newOrder = [...after.keys()].filter((id) => before.has(id));
  const moved = new Set(newOrder.filter((id, i) => oldOrder[i] !== id));
  const updatedIds = newOrder.filter((id) => {
    if (moved.has(id)) return true;
    const a = before.get(id);
    const b = after.get(id);
    return a && b && [...new Set([...Object.keys(a), ...Object.keys(b)])].some((field) => {
      const key = field as keyof DraftQuestion;
      if (key === 'points') return studioPoints(a.points) !== studioPoints(b.points);
      if (key === 'wordBank') return !sameList(a.wordBank ?? a.options, b.wordBank ?? b.options);
      if (key === 'acceptedAnswers') return !sameList(a.acceptedAnswers ?? [], b.acceptedAnswers ?? []);
      return JSON.stringify(a[key]) !== JSON.stringify(b[key]);
    });
  });
  const metadataChanged = Object.keys(prev.metadata).some((key) =>
    prev.metadata[key as keyof StageDraft['metadata']] !== next.metadata[key as keyof StageDraft['metadata']]);
  const summaryVi = `Thêm ${addedIds.length}, sửa ${updatedIds.length}, xóa ${removedIds.length} câu.` +
    (moved.size ? ` Đã đổi thứ tự ${moved.size} câu.` : '') +
    (metadataChanged ? ' Đã cập nhật thông tin ải.' : '');
  return { addedIds, updatedIds, removedIds, summaryVi };
}
