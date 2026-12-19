import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { briefAfterEdit, computeDraftDiff, validateAndRepairStageDraft } from '@/lib/ai-studio/harness';
import { normalizeEnglishAnswer } from '@/lib/ranking';
import type {
  DraftQuestion, StageDraft, StudioRefineRequest, StudioRefineResult,
} from '@/types/ai-studio';
import type { QuestionType } from '@/types/kingdom';
import type { CurriculumRagContext } from '@/lib/curriculum';
import { StudioError } from '@/server/http/ai-studio';
import { resolveStudioCurriculumRag } from './curriculum-db-rag';
import { studioJsonCompletionWithRetry } from './llm-retry';
import { parseModelJson } from './stage-harness';
import { modeSchema, revisionSchema, slotSchema, stageDraftSchema } from '@/lib/ai-studio/schemas';
import { clarification, extractTypes, fold, nonEmptyMetadata, vocabularyForBrief } from './studio-brief';
import {
  customMaterialInstructions,
  offlineQuestions,
  providerDraftSchema,
  questionInstructions,
  readyStudioConfig,
  type StudioAuthoringDeps,
} from './studio-draft';

export const refineSchema = z.object({
  mode: modeSchema, draft: stageDraftSchema, baseRevision: revisionSchema,
  brief: stageDraftSchema.shape.brief.optional(),
  selectedQuestionIds: z.array(z.string().trim().min(1).max(128)).max(15).optional(),
  messages: z.array(z.object({
    role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(4000),
  }).strict()).min(1).max(100),
}).strict().refine((v) => v.messages.at(-1)?.role === 'user')
  .refine((v) => !v.brief || isDeepStrictEqual(v.brief, v.draft.brief));

const modelResult = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('ask_clarification'),
    message: z.string().trim().min(1).max(1000),
    questions: z.array(z.object({
      id: z.string().min(1).max(128), slot: slotSchema, promptVi: z.string().min(1).max(500),
      reasonVi: z.string().max(500), suggestedChips: z.array(z.string().max(200)).max(8),
      allowCustom: z.boolean(),
    })).max(3).optional(),
  }),
  z.object({
    action: z.literal('update_draft'), message: z.string().max(1000).optional(),
    draft: providerDraftSchema,
  }),
]);

function ask(count = false, message?: string): StudioRefineResult {
  const question = count
    ? clarification('conflict_count', 'Thầy cô muốn giữ lại tổng cộng bao nhiêu câu?',
      'Mỗi ải cần từ 3 đến 15 câu.', ['3 câu', '6 câu', '10 câu', '15 câu'])
    : clarification('preferredTypes', 'Thầy cô muốn sửa câu nào và theo cách nào?',
      'Cần biết nội dung hoặc dạng câu cần thay đổi.',
      ['Đổi câu cuối sang điền từ', 'Thêm 1 câu trắc nghiệm', 'Đổi câu 1 sang sắp xếp từ']);
  return { action: 'ask_clarification', message: message || question.promptVi, questions: [question] };
}

function updated(previous: StageDraft, next: StageDraft, message?: string, changeBrief = true): StudioRefineResult {
  const { draft, harnessReport } = validateAndRepairStageDraft({
    ...next, revision: previous.revision + 1,
    brief: changeBrief ? briefAfterEdit(previous, next.questions) : previous.brief,
  });
  if (!harnessReport.valid) {
    throw new StudioError(422, 'DRAFT_VALIDATION_FAILED', 'Chỉnh sửa chưa hợp lệ. Bản nháp cũ được giữ nguyên.');
  }
  const diff = computeDraftDiff(previous, draft);
  if (!diff.addedIds.length && !diff.removedIds.length && !diff.updatedIds.length) {
    draft.source = previous.source;
    draft.resolvedProvider = previous.resolvedProvider;
    draft.resolvedModel = previous.resolvedModel;
  }
  return { action: 'update_draft', message: message || diff.summaryVi, draft, diff, harnessReport };
}

function convert(q: DraftQuestion, type: QuestionType, choices: string[]): DraftQuestion {
  if (q.type === type) return q;
  let { prompt, correctAnswer } = q;
  let options: string[] = [];
  if (type === 'word_order') {
    const sentence = prompt.replace(/^[^:]+:\s*/, '').replace(/\s*\([^)]*\)\s*$/, '')
      .replace(/_{3,}/, () => correctAnswer).replace(/[.!?]+$/, '');
    const size = sentence.split(/\s+/).length;
    if (prompt.includes('___') && /^[a-z ,.'?!-]+$/i.test(sentence) && size >= 3 && size <= 10) {
      correctAnswer = sentence;
    } else if (correctAnswer.split(/\s+/).length < 3) {
      correctAnswer = `We learn ${correctAnswer} in class`;
    }
    prompt = `Sắp xếp từ để hoàn thành câu. ${q.prompt}`;
  } else {
    if (q.type === 'word_order' && type === 'fill_blank') {
      const words = correctAnswer.split(/\s+/);
      const index = words.findLastIndex((word) => words.indexOf(word) === words.lastIndexOf(word));
      correctAnswer = words[Math.max(index, 0)];
      words[Math.max(index, 0)] = '___';
      prompt = words.join(' ');
    } else if (type === 'fill_blank' && !prompt.includes('___')) {
      prompt = `${prompt} ___`;
    }
    if (type === 'multiple_choice') {
      options.push(correctAnswer);
      for (const item of choices) {
        if (!options.some((s) => normalizeEnglishAnswer(s) === normalizeEnglishAnswer(item))) options.push(item);
        if (options.length === 4) break;
      }
    }
  }
  return {
    clientId: q.clientId, type, prompt, options, correctAnswer, points: q.points,
    explanationVi: correctAnswer === q.correctAnswer ? q.explanationVi : '',
  };
}

function targetIds(input: StudioRefineRequest, text: string, amount?: number) {
  const items = input.draft.questions;
  if (input.selectedQuestionIds?.length) return new Set(input.selectedQuestionIds);
  const indices = text.match(/\bcau\s+(?:thu\s+|so\s+)?(\d+(?:\s*(?:,|va|&)\s*\d+)*)/);
  if (indices) {
    const ids = indices[1].split(/\s*(?:,|va|&)\s*/).map((n) => items[Number(n) - 1]?.clientId);
    return new Set(ids);
  }
  const first = /\bdau\b/.test(text);
  const n = amount ?? (/\b(cuoi|dau)\b/.test(text) ? 1 : items.length);
  if (n < 1 || n > items.length) return new Set<string>();
  return new Set((first ? items.slice(0, n) : items.slice(-n)).map((q) => q.clientId));
}

function editIntent(text: string) {
  const count = text.match(/(\d+)\s*(?:cau|questions?)\b/);
  const total = /\b(tong|con|len|xuong|thanh|tao|du|giu lai)\s*(?:cong\s*)?\d+\s*cau\b/.test(text);
  const add = /\b(them|bo sung|add)\s+(?:(?:\d+|mot)\s+)?(?:cau|questions?)\b|\btang\s+\d+\s+cau\b/.test(text);
  const remove = /\b(?:xoa|bo bot|bo|bot|remove|delete)\s+(?:(?:\d+|mot)\s+)?(?:cau|questions?)\b|\bgiam\s+\d+\s+cau\b/.test(text)
    || /^(?:xoa|bo bot|bot|remove|delete)(?: di)?[.!]?$/i.test(text);
  const negated = /\b(?:khong|dung|chua|do not|don't|never)\b.*\b(?:xoa|bo|bot|giam|them|tang|giu lai|remove|delete|add)\b/.test(text);
  return { n: count ? Number(count[1]) : undefined, total, add, remove, negated };
}

function askDeletion(draft: StageDraft): StudioRefineResult {
  const question = clarification('conflict_count', 'Thầy cô muốn xóa câu nào?',
    'Chọn số thứ tự để tránh xóa nhầm.', draft.questions.map((_, i) => `Câu ${i + 1}`));
  return { action: 'ask_clarification', message: question.promptVi, questions: [question] };
}

function contextualCommand(messages: StudioRefineRequest['messages']) {
  const latest = messages.at(-1)!.content.trim();
  const assistant = messages.at(-2);
  const prior = messages.at(-3);
  const pending = assistant?.role === 'assistant' &&
    /[?？]|\b(?:chon|xac nhan|cho biet|lam ro)\b/.test(fold(assistant.content));
  if (!pending) return { raw: latest, pending: false };
  const reply = fold(latest);
  const question = fold(assistant.content);
  if (prior?.role === 'user' && editIntent(fold(prior.content)).remove && /\bxoa cau nao\b/.test(question) &&
      /^(?:cau\s*)?(?:\d+|dau|cuoi)[.!]?$/.test(reply)) {
    return { raw: 'Xóa câu ' + latest.replace(/^câu\s*/iu, ''), pending };
  }
  if (/\btong cong bao nhieu cau\b/.test(question) && /^\d+(?:\s*cau)?$/.test(reply)) {
    return { raw: `Giữ lại ${parseInt(reply, 10)} câu`, pending };
  }
  return { raw: latest, pending };
}

function offlineRefine(
  input: StudioRefineRequest,
  raw: string,
  text: string,
  intent: ReturnType<typeof editIntent>,
  rag: CurriculumRagContext | null,
  type?: QuestionType,
): StudioRefineResult {
  const { draft } = input;
  const preservedGrounding = rag ? draft.curriculumGrounding ?? rag.grounding : undefined;
  const next: StageDraft = {
    ...draft,
    curriculumGrounding: preservedGrounding,
    metadata: { ...draft.metadata },
    questions: [...draft.questions],
    source: 'offline_demo',
    resolvedProvider: null,
    resolvedModel: null,
  };
  const rename = raw.match(/(?:tên\s+)?(boss|quái vật|tiêu đề(?: ải)?|tên ải|ải)\s*(?:(?:thành|là|sang|mới)\s*|[:=]\s*|["“])(.+?)["”]?[.!]?$/iu);
  if (rename) {
    const field = /boss|quái vật/iu.test(rename[1]) ? 'bossName' : 'title';
    const name = rename[2].trim().replace(/^["“]|["”]$/g, '');
    if (!name || name.length > (field === 'title' ? 200 : 120)) return ask();
    next.metadata[field] = name;
    return updated(draft, next);
  }
  const { n, total, add, remove } = intent;
  const current = draft.questions.length;
  const difference = total && n !== undefined ? n - current : add ? n ?? 1 : 0;
  if (total && !difference && !type) return ask(true);
  if (difference > 0) {
    if (current + difference > 15) return ask(true);
    const extra = offlineQuestions(
      draft,
      difference,
      type ? [type] : undefined,
      vocabularyForBrief(draft.brief),
      rag,
    );
    if (extra.length !== difference) return ask();
    next.questions.push(...extra);
  } else {
    const ids = total && difference < 0
      ? new Set(draft.questions.slice(difference).map((q) => q.clientId))
      : targetIds(input, text, n ?? (remove ? 1 : undefined));
    if (!ids.size || [...ids].some((id) => !draft.questions.some((q) => q.clientId === id))) return ask();
    if ((remove && !total) || difference < 0) {
      next.questions = next.questions.filter((q) => !ids.has(q.clientId));
      if (next.questions.length < 3) return ask(true);
    } else if (type) {
      const words = type === 'multiple_choice' && draft.brief.useCurriculumRag === false
        ? vocabularyForBrief(draft.brief).map(({ word }) => word) : [];
      const choices = words.length >= 2 ? words : draft.questions.map((q) => q.correctAnswer);
      if (draft.brief.useCurriculumRag !== false) choices.push('library', 'pencil', 'waterfall', 'school');
      next.questions = next.questions.map((q) => ids.has(q.clientId) ? convert(q, type, choices) : q);
    } else return ask();
  }
  return updated(draft, next);
}

export async function refineStudioDraft(
  input: StudioRefineRequest,
  deps: StudioAuthoringDeps = {},
): Promise<StudioRefineResult> {
  const { draft, mode } = input;
  if (draft.revision !== input.baseRevision || draft.revision >= Number.MAX_SAFE_INTEGER - 1) {
    throw new StudioError(409, 'REVISION_CONFLICT', 'Bản nháp đã thay đổi. Vui lòng tải lại trước khi sửa.');
  }
  const { raw, pending } = contextualCommand(input.messages);
  const text = fold(raw);
  const types = extractTypes(text);
  const intent = editIntent(text);
  const { n, total, add, remove } = intent;
  const target = /\b(cau\s+(?:thu\s+)?\d+|cuoi|dau|boss|tieu de|ten ai|chu de|topic)\b/.test(text);
  if (intent.negated) return ask();
  if (mode === 'offline_demo' && /\b(?:do kho|de hon|kho hon)\b/.test(text)) return ask();
  if (remove && !total && !/\b(?:cau\s+(?:(?:thu|so)\s+)?\d+|cuoi|dau)\b/.test(text) && !n && !input.selectedQuestionIds?.length) return askDeletion(draft);
  if ((add && remove) || n === 0 || (n && n > 15)) return ask(true);
  if (remove && !total) {
    const ids = targetIds(input, text, n ?? 1);
    if (!ids.size || [...ids].some((id) => !draft.questions.some((q) => q.clientId === id))) return askDeletion(draft);
    if (draft.questions.length - ids.size < 3) return ask(true);
  }
  if (n !== undefined) {
    const size = total ? n : add ? draft.questions.length + n : remove ? draft.questions.length - n
      : !types.length && !target ? n : undefined;
    if (size !== undefined && (size < 3 || size > 15)) return ask(true);
  }
  if (!pending && text.length < 12 && !types.length && !target && !add && !remove && !n) return ask();
  if (mode === 'offline_demo' && types.length > 1) return ask();

  const config = mode === 'ai' ? await (deps.resolveConfig ?? readyStudioConfig)() : null;
  const useRag = draft.brief.useCurriculumRag !== false;
  const rag = useRag ? await resolveStudioCurriculumRag(draft.brief, {
    includeDbExamples: deps.includeDbExamples ?? (mode === 'ai' || Boolean(deps.fetchBankExamples)),
    allowDbInTest: deps.allowDbInTest,
    timeoutMs: deps.timeoutMs,
    fetchBankExamples: deps.fetchBankExamples,
  }) : null;
  if (!config) return offlineRefine(input, raw, text, intent, rag, types[0]);

  const preservedGrounding = rag ? draft.curriculumGrounding ?? rag.grounding : undefined;
  const groundedDraft: StageDraft = {
    ...draft,
    curriculumGrounding: preservedGrounding,
  };

  const result = await studioJsonCompletionWithRetry(
    config,
    (useRag ? questionInstructions : customMaterialInstructions) +
      ' Trả lại đầy đủ mọi câu và giữ nguyên clientId của câu còn lại.' +
      (useRag
        ? ' Bám sát khối curriculumRag (SGK Tiếng Anh 6 Global Success).'
        : ' Chỉ chỉnh sửa theo draft.brief.topic và draft.brief.rawNotes. Nếu thiếu dữ liệu trong giáo trình, hãy hỏi lại giáo viên.') +
      ' Trả JSON {action:"update_draft",message,draft:{metadata,questions}} hoặc {action:"ask_clarification",message} nếu chưa rõ.',
    JSON.stringify({
      draft: groundedDraft,
      messages: input.messages.slice(-6),
      selectedQuestionIds: input.selectedQuestionIds,
      ...(rag ? { curriculumRag: rag.promptBlock } : { materialMode: 'custom_material_only' }),
    }),
    deps.retryOptions,
    deps.fetchImpl,
  );
  const parsed = modelResult.safeParse(parseModelJson(result));
  if (!parsed.success) throw new StudioError(503, 'LLM_UNAVAILABLE', 'AI trả về phản hồi không hợp lệ.');
  const reply = parsed.data;
  if (reply.action === 'ask_clarification') {
    return reply.questions?.length ? { ...reply, questions: reply.questions } : ask(false, reply.message);
  }
  const original = new Map(draft.questions.map((q) => [q.clientId, q]));
  const questions = reply.draft.questions.map((q) => ({ ...q, points: original.get(q.clientId)?.points ?? 100 }));
  if (questions.some((q) => {
    const old = original.get(q.clientId);
    return old && old.type !== q.type && !types.includes(q.type) && !pending;
  })) {
    throw new StudioError(422, 'DRAFT_VALIDATION_FAILED', 'AI tự đổi dạng câu hỏi. Bản nháp cũ được giữ nguyên.');
  }
  const ids = new Set(questions.map((q) => q.clientId));
  const removed = draft.questions.filter((q) => !ids.has(q.clientId));
  const desired = total && n !== undefined ? n : add ? original.size + (n ?? 1) : original.size;
  const deletion = remove && !total ? targetIds(input, text, n ?? 1) : new Set<string>();
  const expected = desired - deletion.size;
  if (ids.size !== questions.length || questions.length !== expected ||
      removed.length !== Math.max(0, original.size - expected) ||
      (remove && !total && removed.some((q) => !deletion.has(q.clientId)))) {
    throw new StudioError(422, 'DRAFT_VALIDATION_FAILED',
      'AI trả thiếu câu hoặc thay đổi sai danh sách. Bản nháp cũ được giữ nguyên.');
  }
  return updated(draft, {
    ...draft,
    curriculumGrounding: preservedGrounding,
    source: 'ai',
    resolvedModel: config.model,
    resolvedProvider: config.provider === 'none' ? null : config.provider,
    questions,
    metadata: { ...draft.metadata, ...nonEmptyMetadata(reply.draft.metadata) },
  }, reply.message, add || remove || total || types.length > 0);
}
