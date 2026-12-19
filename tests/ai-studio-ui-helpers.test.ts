import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { QuestionStudentPreview, type QuestionStudentPreviewProps } from '@/components/teacher/questions/QuestionStudentPreview';
import { AiStageGeneratorTab } from '@/components/teacher/AiStageGeneratorTab';
import { DraftQuestionEditorList } from '@/components/teacher/ai-studio/DraftQuestionEditorList';
import { getConnectionTestRequest, KEY_SOURCE_LABELS } from '@/components/teacher/types';
import { validateAndRepairStageDraft } from '@/lib/ai-studio/harness';
import { assembleDemoAnswer, buildDemoTokens, checkDemoAnswer, demoPrompt } from '@/lib/ai-studio/student-demo';
import {
  changeQuestionType, createQuestionId, editStudioDraft, initialStudio, moveQuestion, publishBlockReason, receiveGeneration,
  receiveRefinement, recheckStudio, restoreStudio, undoStudio,
} from '@/lib/ai-studio/studio-state';
import { getTutorBadge } from '@/lib/ai-studio/tutor-badge';
import type { ClarificationQuestion, StageDraft } from '@/types/ai-studio';

describe('Tutor source', () => {
  it.each([
    ['ai', 'CÔ GIÁO AI GIẢI THÍCH', true],
    ['cache', 'CÔ GIÁO AI (ĐÃ LƯU)', true],
    ['fallback', 'GỢI Ý CÔ GIÁO (OFFLINE)', false],
    ['local_hint', 'GỢI Ý CÔ GIÁO (OFFLINE)', false],
    [undefined, 'GỢI Ý CÔ GIÁO (OFFLINE)', false],
  ] as const)('labels %s accurately', (source, labelVi, isLiveAi) => {
    expect(getTutorBadge(source)).toEqual({ labelVi, isLiveAi });
  });
});

describe('saved versus unsaved connection test', () => {
  const saved = { aiProvider: 'openai' as const, aiBaseUrl: 'https://example.org/v1', aiModel: 'model' };
  it('omits overrides and credentials when form values are unchanged', () => {
    expect(getConnectionTestRequest(saved, { ...saved, aiApiKey: '  ' })).toEqual({ target: 'saved' });
  });
  it.each([{ aiProvider: 'gemini' as const }, { aiModel: 'other' }, { aiBaseUrl: '' }, { aiApiKey: 'test-only' }])(
    'tests form changes without a save', (change) => {
      const result = getConnectionTestRequest(saved, { ...saved, aiApiKey: '', ...change });
      expect(result.target).toBe('draft');
      if ('aiBaseUrl' in change) expect(result.overrides?.aiBaseUrl).toBeNull();
      if (!('aiApiKey' in change)) expect(result.overrides).not.toHaveProperty('aiApiKey');
    },
  );
});

const demo = {
  questionType: 'typing' as const, prompt: 'Viết từ chỉ thư viện.', options: [],
  correctAnswer: 'library', acceptedAnswers: ['reading room'], explanationVi: 'Đây là nơi đọc sách.',
  correctOptionIndex: null, points: 100, ttsText: 'library',
};

describe('student demo', () => {
  it('keeps read-only answers and masks interactive prompts, solutions, TTS and explanations', () => {
    expect(checkDemoAnswer(demo)).toBeNull();
    expect(checkDemoAnswer(demo, ' ')).toBeNull();
    const original = renderToStaticMarkup(createElement(QuestionStudentPreview, demo));
    expect(original).toContain('library');
    const html = renderToStaticMarkup(createElement(QuestionStudentPreview, {
      ...demo, interactive: true, prompt: 'Viết _LIBRARY_ hoặc reading   room.',
    }));
    expect(html).not.toMatch(/library|reading\s+room|nơi đọc sách|Đáp án đúng/i);
    expect(html).toContain('Chấm thử đáp án');
    expect(demoPrompt({ ...demo, prompt: 'This ___ _is_ here', correctAnswer: 'is' })).toBe('This ___ ___ here');
  });

  it('keeps MCQ choices neutral until submission and grades with the gameplay rules', () => {
    const mc: QuestionStudentPreviewProps = { ...demo, questionType: 'multiple_choice',
      correctOptionIndex: 1, options: ['garden', 'library'], interactive: true };
    const html = renderToStaticMarkup(createElement(QuestionStudentPreview, mc));
    expect(html).toContain('garden');
    expect(html).toContain('library');
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(2);
    expect(html).not.toMatch(/aria-pressed="true"|CHÍNH XÁC|CHƯA ĐÚNG|nơi đọc sách/);
    expect(checkDemoAnswer({ ...demo, questionType: 'multiple_choice' }, 'garden')?.correct).toBe(false);
    expect(checkDemoAnswer({ ...demo, questionType: 'multiple_choice' }, ' LIBRARY ')?.correct).toBe(true);
  });

  it('grades fill blanks and typing alternatives without weakening typing punctuation', () => {
    expect(checkDemoAnswer({ ...demo, questionType: 'fill_blank' }, 'Library!')?.correct).toBe(true);
    expect(checkDemoAnswer(demo, 'library!')?.correct).toBe(false);
    expect(checkDemoAnswer(demo, ' READING  ROOM ')).toEqual({
      correct: true, correctAnswer: demo.correctAnswer, explanationVi: demo.explanationVi,
    });
    expect(checkDemoAnswer(demo, 'other')?.correct).toBe(false);
  });

  it('builds stable, unsolved word tokens and selects repeated words by index', () => {
    const sentence = 'I think I can';
    const tokens = buildDemoTokens(sentence, sentence.split(' '));
    expect(tokens.join(' ')).not.toBe(sentence);
    expect(buildDemoTokens(sentence, ['unrelated'])).toEqual(tokens);
    expect([...tokens].sort()).toEqual(sentence.split(' ').sort());
    expect(buildDemoTokens(sentence, tokens)).toEqual(tokens);
    const ids = [1, 0, 3, 2];
    expect(assembleDemoAnswer(tokens, [1, 1, 99, 0])).toBe('I think');
    expect(assembleDemoAnswer(tokens, ids)).toBe(sentence);
    expect(assembleDemoAnswer(tokens, [])).toBe('');
    expect(checkDemoAnswer({ ...demo, questionType: 'word_order', correctAnswer: sentence },
      assembleDemoAnswer(tokens, ids))?.correct).toBe(true);
  });

  it('never displays a solved tray for a draft that cannot be shuffled', () => {
    expect(buildDemoTokens('alone')).toEqual([]);
    expect(buildDemoTokens('go go go')).toEqual([]);
    const html = renderToStaticMarkup(createElement(QuestionStudentPreview, {
      ...demo, interactive: true, questionType: 'word_order', correctAnswer: 'alone',
    }));
    expect(html).not.toContain('alone');
    expect(html).toContain('trước khi chơi thử');
  });
});

const draft: StageDraft = {
  draftId: 'draft-x', revision: 1, source: 'offline_demo',
  metadata: { title: 'School', bossName: 'Dragon', bossSprite: 'chalk-golem', description: '' },
  brief: { topic: 'School', questionCount: 3 },
  questions: ['book', 'desk', 'pen'].map((word, i) => ({
    clientId: 'q' + i, type: 'typing', points: 100, prompt: 'Dịch từ số ' + (i + 1), options: [],
    correctAnswer: word, explanationVi: 'Lời giải ' + i,
  })),
};
const ready = receiveGeneration(initialStudio(), {
  status: 'draft_ready', ...validateAndRepairStageDraft(draft),
});
const clarification: ClarificationQuestion = {
  id: 'difficultyLevel', slot: 'difficultyLevel', promptVi: 'Chọn mức nào?', reasonVi: 'Cần độ khó.',
  suggestedChips: ['Dễ', 'Khó'], allowCustom: true,
};

describe('Studio revision history and persistence', () => {
  it('round trips a partial clarification then opens a clean editor on success', () => {
    const pending = receiveGeneration(initialStudio(), {
      status: 'clarification_needed', normalizedBrief: draft.brief, questions: [clarification],
    });
    const state = restoreStudio(JSON.stringify({ ...pending, answers: { difficultyLevel: 'Dễ' } }));
    expect(state.step).toBe('clarify');
    expect(state.answers.difficultyLevel).toBe('Dễ');
    expect(state.clarifications).toEqual([clarification]);
    expect(ready.step).toBe('draft');
    expect(restoreStudio('{broken')).toEqual(initialStudio());
    expect(restoreStudio(JSON.stringify({ ...ready, draft: { questions: [] } }))).toEqual(initialStudio());
  });

  it('validates without trimming during typing and groups keystrokes into a single undo', () => {
    const next = structuredClone(draft);
    next.questions[0].prompt = ' ';
    const invalid = editStudioDraft(ready, next);
    expect(invalid.draft?.questions[0].prompt).toBe(' ');
    expect(invalid.harnessReport?.invalidCount).toBe(1);
    expect(publishBlockReason(invalid.draft!, invalid.harnessReport!)).toContain('sửa 1');
    const typing = editStudioDraft(invalid, { ...next, questions: next.questions.map((q, i) =>
      i === 0 ? { ...q, prompt: 'Mới ' } : q) }, true);
    expect(typing.draft?.revision).toBe(3);
    expect(typing.undo).toHaveLength(1);
    expect(typing.harnessReport?.valid).toBe(true);
    expect(typing.draft?.questions[0].prompt).toBe('Mới ');
    const undone = undoStudio(typing);
    expect(undone.draft).toEqual({ ...draft, revision: 4 });
    expect(undoStudio(undone)).toBe(undone);
    expect(ready.draft?.revision).toBe(1);
  });

  it('moves and converts by ID, keeps the original immutable and gates counts', () => {
    const moved = moveQuestion(draft.questions, 0, 2);
    expect(moved.map((q) => q.clientId)).toEqual(['q1', 'q2', 'q0']);
    expect(moveQuestion(moved, 0, -1)).toBe(moved);
    expect(draft.questions[0].clientId).toBe('q0');
    expect(changeQuestionType(moved[0], 'multiple_choice')).toMatchObject({
      clientId: 'q1', options: ['desk', ''], correctAnswer: 'desk',
    });
    const short = editStudioDraft(ready, { ...draft, questions: moved.slice(1) });
    expect(publishBlockReason(short.draft!, short.harnessReport!)).toContain('ít nhất 3');
    expect(publishBlockReason(draft, ready.harnessReport!)).toBe('');
    expect(short.draft?.brief.questionCount).toBe(2);
    expect(undoStudio(short).draft?.questions).toHaveLength(3);
  });

  it('applies repairs on request, keeps monotonic revisions and bounds history', () => {
    const next = structuredClone(draft);
    next.questions[0].explanationVi = '';
    const edited = editStudioDraft(ready, next);
    expect(edited.draft?.questions[0].explanationVi).toBe('');
    let state = recheckStudio(edited);
    expect(state.draft?.questions[0].explanationVi).toBeTruthy();
    expect(state.harnessReport?.autoRepairedCount).toBe(1);
    expect(undoStudio(state).draft?.questions[0].explanationVi).toBe('');
    for (let i = 0; i < 14; i++) state = editStudioDraft(state, { ...draft, metadata: { ...draft.metadata, title: String(i) } });
    expect(state.undo).toHaveLength(10);
  });

  it('preserves draft on clarification, stores the diff and undoes a refinement after reload', () => {
    const asked = receiveRefinement(ready, 'Sửa lại', {
      action: 'ask_clarification', message: 'Chọn mức nào?', questions: [clarification],
    });
    expect(asked.draft).toBe(ready.draft);
    expect(asked.undo).toHaveLength(0);
    expect(asked.coAuthorMessages.at(-1)?.questions).toEqual([clarification]);
    const revised = { ...draft, revision: 2, metadata: { ...draft.metadata, title: 'My school' } };
    const result = {
      action: 'update_draft' as const, message: 'Đã sửa', ...validateAndRepairStageDraft(revised),
      diff: { addedIds: [], removedIds: [], updatedIds: [], summaryVi: 'Đổi tên ải' },
    };
    const saved = restoreStudio(JSON.stringify(receiveRefinement(asked, 'Đổi tên ải', result)));
    expect(saved.coAuthorMessages.at(-1)?.summaryVi).toBe('Đổi tên ải');
    expect(saved.draft?.revision).toBe(2);
    expect(undoStudio(saved).draft).toEqual({ ...draft, revision: 3 });
    expect(() => receiveRefinement(saved, 'Sửa tiếp', result)).toThrow(/Phiên bản/);
  });
});

describe('Editing safeguards', () => {
  it('keeps a short AI draft blocked on restore, text edits, reordering and rechecking', () => {
    const short: StageDraft = { ...draft, source: 'ai', brief: { ...draft.brief, questionCount: 8, preferredTypes: ['typing'] } };
    const generated = receiveGeneration(initialStudio(), { status: 'draft_ready', ...validateAndRepairStageDraft(short) });
    const reordered = editStudioDraft(generated, { ...short, questions: moveQuestion(short.questions, 0, 1) });
    const edited = editStudioDraft(reordered, { ...reordered.draft!, metadata: { ...short.metadata, title: 'Mới' } });
    const checked = recheckStudio(restoreStudio(JSON.stringify(edited)));
    expect(checked.draft?.brief.questionCount).toBe(8);
    expect(checked.draft?.revision).toBe(edited.draft?.revision);
    expect(checked.harnessReport?.valid).toBe(false);
    expect(publishBlockReason(checked.draft!, checked.harnessReport!)).toContain('8');
    const added = editStudioDraft(checked, { ...short, questions: [...short.questions,
      { ...short.questions[0], clientId: 'new', prompt: 'Chọn từ.', type: 'multiple_choice', options: ['book', 'desk'] },
    ] });
    expect(added.draft?.brief).toMatchObject({ questionCount: 4, preferredTypes: ['typing', 'multiple_choice'] });
    expect(added.harnessReport?.valid).toBe(true);
    expect(undoStudio(added).harnessReport?.valid).toBe(false);
  });

  it('changes the authorized types only when the teacher actually changes type', () => {
    const restricted: StageDraft = { ...draft, brief: { ...draft.brief, preferredTypes: ['typing'] } };
    const state = receiveGeneration(initialStudio(), { status: 'draft_ready', ...validateAndRepairStageDraft(restricted) });
    const changed = editStudioDraft(state, { ...restricted, questions: restricted.questions.map((q, i) =>
      i ? q : { ...q, type: 'fill_blank', prompt: 'Dịch từ số 1 ___' }) });
    expect(changed.draft?.brief.preferredTypes).toEqual(['typing', 'fill_blank']);
    expect(changed.harnessReport?.valid).toBe(true);
  });

  it.each([['x'.repeat(501)], Array.from({ length: 51 }, (_, i) => 'alt-' + i)].map((answers) => ({ answers })))(
    'preserves over-limit input and independently discards broken history %#', ({ answers }) => {
      const next = structuredClone(draft);
      next.questions[0].acceptedAnswers = answers;
      const invalid = editStudioDraft(ready, next);
      expect(invalid.harnessReport?.valid).toBe(false);
      expect(invalid.harnessReport?.perQuestion[0].errors.join(' ')).toContain('500');
      const restored = restoreStudio(JSON.stringify(invalid));
      expect(restored.draft?.questions[0].acceptedAnswers).toEqual(answers);
      expect(restored.harnessReport?.valid).toBe(false);
      const fixed = editStudioDraft(invalid, draft);
      const corrected = restoreStudio(JSON.stringify({ ...fixed, undo: [...fixed.undo, { draftId: 'broken' }, null] }));
      expect(corrected.draft?.questions).toEqual(draft.questions);
      expect(corrected.harnessReport?.valid).toBe(true);
      expect(corrected.undo).toHaveLength(1);
      expect(undoStudio(corrected).draft?.questions).toEqual(draft.questions);
    });

  it('does not grade or approve an eleventh unique alternative and shows the repaired list before approval', () => {
    const acceptedAnswers = ['book', ' ALT 1 ', 'alt 1', ...Array.from({ length: 10 }, (_, i) => `alt ${i + 2}`)];
    const next = structuredClone(draft);
    next.questions[0].acceptedAnswers = acceptedAnswers;
    const edited = editStudioDraft(ready, next);
    const question = { ...demo, correctAnswer: 'book', acceptedAnswers };
    expect(checkDemoAnswer(question, 'Alt   10')?.correct).toBe(true);
    expect(checkDemoAnswer(question, 'alt 11')?.correct).toBe(false);
    expect(publishBlockReason(edited.draft!, edited.harnessReport!)).toContain('10');
    const checked = recheckStudio(edited);
    expect(checked.draft?.questions[0].acceptedAnswers).toHaveLength(10);
    expect(publishBlockReason(checked.draft!, checked.harnessReport!)).toBe('');
    expect(undoStudio(checked).draft?.questions[0].acceptedAnswers).toEqual(acceptedAnswers);
  });

  it('recovers an over-limit draft independently from corrupt undo and a stale valid report', () => {
    const rawNotes = 'x'.repeat(12036);
    const brief = { ...draft.brief, rawNotes };
    const next = { ...draft, brief, metadata: { ...draft.metadata, title: 'y'.repeat(201) } };
    const restored = restoreStudio(JSON.stringify({ ...ready, brief, draft: next, undo: 'broken' }));
    expect(restored.draft?.brief.rawNotes).toBe(rawNotes);
    expect(restored.draft?.questions).toEqual(draft.questions);
    expect(restored.harnessReport?.valid).toBe(false);
    expect(restored.undo).toEqual([]);
  });

  it('rejects invalid refinements without replacing a recoverable working draft', () => {
    const next = { ...draft, revision: 2, questions: [] };
    const result = { action: 'update_draft' as const, ...validateAndRepairStageDraft(next), message: 'Đã đổi tên',
      diff: { addedIds: [], removedIds: [], updatedIds: [], summaryVi: '' } };
    expect(() => receiveRefinement(ready, 'Đổi tên', result)).toThrow('chưa hợp lệ');
    expect(ready.draft?.questions).toEqual(draft.questions);
  });

  it('creates distinct IDs on classroom HTTP without randomUUID', () => {
    const getRandomValues = globalThis.crypto.getRandomValues.bind(globalThis.crypto);
    vi.stubGlobal('crypto', { getRandomValues });
    try {
      expect(createQuestionId()).toMatch(/^[a-f0-9]{32}$/);
      expect(createQuestionId()).not.toBe(createQuestionId());
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('clears rejected custom answers and explains why the slot is open again', () => {
    const state = receiveGeneration({ ...initialStudio(), answers: { difficultyLevel: '???', knowledgeFocus: 'Từ vựng' } },
      { status: 'clarification_needed', questions: [clarification], normalizedBrief: draft.brief });
    expect(state.answers).toEqual({ knowledgeFocus: 'Từ vựng' });
    expect(state.clarifications[0].reasonVi).toContain('chưa giải quyết');
  });

  it('does not offer transient hint editing and exposes the preflight source even for invalid settings', () => {
    const next = structuredClone(draft);
    next.questions[0].hintVi = 'Gợi ý cũ';
    const html = renderToStaticMarkup(createElement(DraftQuestionEditorList, {
      draft: next, report: ready.harnessReport!, busy: false, onEdit: vi.fn(), onPlay: vi.fn(),
    }));
    expect(html).not.toContain('Gợi ý tiếng Việt');
    const studio = renderToStaticMarkup(createElement(AiStageGeneratorTab, {
      studio: initialStudio(), setStudio: vi.fn(), onStageCreated: vi.fn(), onNotify: vi.fn(), onOpenStageLibrary: vi.fn(),
      settings: {
        npcName: '', npcGreeting: '', npcAvatarId: '', sessionId: '', sessionName: '',
        aiProvider: 'openai', hasAiKey: true, aiBaseUrl: '', aiModel: '',
        preflight: { status: 'invalid_config', configuredProvider: 'openai', resolvedProvider: 'openai',
          resolvedModel: 'custom-model', keySource: 'db', hasCustomEndpoint: true, messageVi: 'Kiểm tra địa chỉ.' },
      },
    }));
    expect(studio).toContain(KEY_SOURCE_LABELS.db);
    expect(studio).toContain('custom-model');
    expect(studio).toContain('Kiểm tra địa chỉ.');
  });
});
