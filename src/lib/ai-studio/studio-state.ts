import { z } from 'zod';
import type {
  DraftQuestion, HarnessReport, StageDraft, StudioGenerateResult, StudioRefineResult,
} from '@/types/ai-studio';
import type { QuestionType } from '@/types/kingdom';
import { briefAfterEdit, validateAndRepairStageDraft } from './harness';
import { exceedsAnswerLimit } from './question-tools';
import {
  curriculumGroundingSchema, editableBriefSchema, editableDraftSchema, modeSchema, slotSchema, stageDraftSchema,
} from './schemas';

export const STUDIO_STORAGE_KEY = 'learning_ai_studio_state_v1';

const clarificationSchema = z.object({
  id: z.string(), slot: slotSchema, promptVi: z.string(), reasonVi: z.string(),
  suggestedChips: z.array(z.string()), allowCustom: z.boolean(),
});
const chatSchema = z.object({
  role: z.enum(['user', 'assistant']), content: z.string(), summaryVi: z.string().optional(),
  questions: z.array(clarificationSchema).optional(),
});

const sessionSchema = z.object({
  step: z.enum(['brief', 'clarify', 'draft']),
  mode: modeSchema,
  brief: editableBriefSchema,
  metadata: editableDraftSchema.shape.metadata,
  clarifications: z.array(clarificationSchema).max(3),
  answers: z.record(slotSchema, z.string().max(500)),
  draft: editableDraftSchema.nullable(),
  coAuthorMessages: z.array(chatSchema).max(100),
  undo: z.array(z.unknown()).catch([]).transform((items) => items.slice(-10).flatMap((item) => {
    const parsed = stageDraftSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  })),
  panel: z.enum(['edit', 'demo', 'chat']),
  questionId: z.string().optional(),
  curriculumGrounding: curriculumGroundingSchema.nullish().catch(null),
});

export type StudioState = z.infer<typeof sessionSchema> & { harnessReport: HarnessReport | null };
export type StudioMessage = z.infer<typeof chatSchema>;

export function createQuestionId() {
  // randomUUID is secure-context-only. getRandomValues also works on classroom HTTP origins.
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  if (!globalThis.crypto?.getRandomValues) {
    // Client IDs only track unsaved editor rows, never authentication or publish keys.
    return `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('');
}

export function initialStudio(): StudioState {
  return {
    step: 'brief', mode: 'ai', brief: { topic: '', questionCount: 8 },
    metadata: { title: '', bossName: '', bossSprite: 'chalk-golem', description: '' },
    clarifications: [], answers: {}, draft: null, harnessReport: null,
    coAuthorMessages: [], undo: [], panel: 'edit', curriculumGrounding: null,
  };
}

export function restoreStudio(raw: string | null): StudioState {
  if (!raw) return initialStudio();
  try {
    // Derive the report from the working copy instead of trusting a cached approval.
    const state: StudioState = { ...sessionSchema.parse(JSON.parse(raw)), harnessReport: null };
    if (state.step === 'clarify' && !state.clarifications.length) state.step = 'brief';
    if (state.draft) {
      state.harnessReport = validateAndRepairStageDraft(state.draft, { approval: true }).harnessReport;
      state.undo = state.undo.filter((draft) => draft.draftId === state.draft?.draftId);
    } else if (state.step === 'draft') return initialStudio();
    state.curriculumGrounding = state.step === 'clarify'
      ? (state.curriculumGrounding ?? null)
      : (state.draft?.curriculumGrounding ?? state.curriculumGrounding ?? null);
    return state;
  } catch {
    return initialStudio();
  }
}

export function receiveGeneration(state: StudioState, result: StudioGenerateResult): StudioState {
  if (result.status === 'clarification_needed') {
    const answers = { ...state.answers };
    const clarifications = result.questions.map((question) => {
      if (!answers[question.slot]) return question;
      delete answers[question.slot];
      return { ...question, reasonVi: 'Câu trả lời chưa giải quyết được yêu cầu. ' + question.reasonVi };
    });
    return {
      ...state, step: 'clarify', brief: result.normalizedBrief, answers, clarifications,
      curriculumGrounding: result.curriculumGrounding ?? null,
    };
  }
  return {
    ...state, step: 'draft', panel: 'edit', brief: result.draft.brief,
    draft: result.draft, harnessReport: result.harnessReport, questionId: result.draft.questions[0]?.clientId,
    undo: [], coAuthorMessages: [], clarifications: [], answers: {},
    curriculumGrounding: result.draft.curriculumGrounding ?? null,
  };
}

function snapshot(state: StudioState) {
  return state.draft ? [...state.undo.slice(-9), state.draft] : state.undo;
}

export function editStudioDraft(state: StudioState, next: StageDraft, groupWithPrevious = false): StudioState {
  if (!state.draft || next.draftId !== state.draft.draftId) return state;
  const draft = {
    ...next, revision: state.draft.revision + 1,
    brief: briefAfterEdit(state.draft, next.questions),
  };
  // Validate a copy. Writing normalized values into controlled inputs would consume spaces and move the caret.
  const { harnessReport } = validateAndRepairStageDraft(draft, { approval: true });
  return { ...state, draft, harnessReport, undo: groupWithPrevious ? state.undo : snapshot(state) };
}

export function recheckStudio(state: StudioState): StudioState {
  if (!state.draft) return state;
  const { draft, harnessReport } = validateAndRepairStageDraft(state.draft);
  if (!harnessReport.valid || JSON.stringify(draft) === JSON.stringify(state.draft)) return { ...state, harnessReport };
  return { ...state, draft: { ...draft, revision: draft.revision + 1 }, undo: snapshot(state), harnessReport };
}

export function undoStudio(state: StudioState): StudioState {
  const previous = state.undo.at(-1);
  if (!previous || !state.draft) return state;
  // An undo is a new revision so that a published idempotency key cannot refer to different content.
  const draft = { ...previous, revision: state.draft.revision + 1 };
  return {
    ...state, draft, undo: state.undo.slice(0, -1),
    harnessReport: validateAndRepairStageDraft(draft, { approval: true }).harnessReport,
    curriculumGrounding: draft.curriculumGrounding ?? null,
  };
}

export function receiveRefinement(state: StudioState, content: string, result: StudioRefineResult): StudioState {
  const reply: StudioMessage = { role: 'assistant', content: result.message };
  const coAuthorMessages: StudioMessage[] = [...state.coAuthorMessages.slice(-98), { role: 'user', content }, reply];
  if (result.action === 'ask_clarification') {
    reply.questions = result.questions;
    return { ...state, coAuthorMessages };
  }
  if (!state.draft || result.draft.draftId !== state.draft.draftId || result.draft.revision !== state.draft.revision + 1) {
    throw new Error('Phiên bản chỉnh sửa không còn khớp. Vui lòng thử lại.');
  }
  if (!result.harnessReport.valid) throw new Error('Bản chỉnh sửa chưa hợp lệ. Đã giữ nguyên bản nháp.');
  reply.summaryVi = result.diff.summaryVi;
  return {
    ...state, draft: result.draft, harnessReport: result.harnessReport,
    coAuthorMessages, undo: snapshot(state),
    curriculumGrounding: result.draft.curriculumGrounding ?? state.curriculumGrounding ?? null,
  };
}

export function moveQuestion(questions: DraftQuestion[], from: number, to: number) {
  if (!questions[from] || !questions[to] || from === to) return questions;
  const next = [...questions];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function changeQuestionType(question: DraftQuestion, type: QuestionType): DraftQuestion {
  if (type === question.type) return question;
  const { clientId, prompt, correctAnswer, explanationVi, ttsText, points, hintVi } = question;
  return {
    clientId, type, prompt, correctAnswer, explanationVi, ttsText, points, hintVi,
    options: type === 'multiple_choice' ? [correctAnswer, ''] : [],
  };
}

export function publishBlockReason(draft: StageDraft, report: HarnessReport) {
  if (draft.questions.length < 3) return 'Cần ít nhất 3 câu hỏi để phát hành.';
  if (draft.questions.length > 15) return 'Mỗi ải có tối đa 15 câu hỏi.';
  if (draft.questions.some((q) => q.type === 'typing' && exceedsAnswerLimit(q))) {
    return 'Chỉ lưu 10 đáp án thay thế mỗi câu. Hãy sửa hoặc kiểm định lại để xem danh sách rút gọn.';
  }
  if (report.invalidCount) return `Cần sửa ${report.invalidCount} câu hỏi trước khi phát hành.`;
  if (!report.valid) return report.warnings[0] || 'Hãy kiểm định lại bản nháp trước khi phát hành.';
  return '';
}
