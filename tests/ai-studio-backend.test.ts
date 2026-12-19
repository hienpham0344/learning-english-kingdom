import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as generate } from '@/app/api/teacher/ai-generate/draft/route';
import { POST as extractMaterial } from '@/app/api/teacher/ai-generate/extract-material/route';
import { POST as publish } from '@/app/api/teacher/ai-generate/publish/route';
import { POST as refine } from '@/app/api/teacher/ai-generate/refine/route';
import { POST as validate } from '@/app/api/teacher/ai-generate/validate/route';
import { computeDraftDiff, validateAndRepairStageDraft } from '@/lib/ai-studio/harness';
import { briefSchema, editableBriefSchema, stageDraftSchema } from '@/lib/ai-studio/schemas';
import { validateBriefTopic } from '@/lib/ai-studio/topic-validation';
import { analyzeAuthoringBrief, vocabularyForBrief } from '@/server/ai/studio-brief';
import { refineStudioDraft } from '@/server/ai/studio-coauthor';
import { customMaterialInstructions, generateStudioDraft } from '@/server/ai/studio-draft';
import * as bootstrap from '@/server/db/bootstrap';
import * as client from '@/server/db/client';
import { StudioError } from '@/server/http/ai-studio';
import { mapSettingsRow } from '@/server/modules/settings/mapper';
import * as settings from '@/server/modules/settings/service';
import type { DraftQuestion, StageDraft, StudioMode } from '@/types/ai-studio';
import type { QuestionType } from '@/types/kingdom';
import { revalidatePath } from 'next/cache';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const draft: StageDraft = {
  draftId: 'stage-test', revision: 1, source: 'offline_demo',
  metadata: { title: 'My school', bossName: 'Dragon', bossSprite: 'chalk-golem', description: 'Unit 1' },
  brief: {
    topic: 'My school', knowledgeFocus: 'vocabulary', difficultyLevel: 'easy', questionCount: 4,
    preferredTypes: ['multiple_choice', 'fill_blank', 'word_order', 'typing'],
  },
  questions: [
    { clientId: 'a', type: 'multiple_choice', prompt: 'I go to ___ by bus.', options: ['school', 'park'],
      correctAnswer: 'school', explanationVi: 'Đi học.' },
    { clientId: 'b', type: 'fill_blank', prompt: 'This is my ___.', options: [],
      correctAnswer: 'classroom', explanationVi: 'Lớp học.' },
    { clientId: 'c', type: 'word_order', prompt: 'Sắp xếp câu chỉ sở thích.', options: ['math', 'like', 'I'],
      correctAnswer: 'I like math', explanationVi: 'Tôi thích toán.' },
    { clientId: 'd', type: 'typing', prompt: 'Viết từ tiếng Anh cho “thư viện”.', options: [],
      correctAnswer: 'library', explanationVi: 'Thư viện.' },
  ],
};

function withQuestion(index: number, patch: Partial<DraftQuestion>) {
  const next = structuredClone(draft);
  Object.assign(next.questions[index], patch);
  return next;
}

function post(handler: typeof generate, input: unknown, authenticated = true) {
  return handler(new NextRequest('http://localhost/api/teacher/ai-generate', {
    method: 'POST', headers: authenticated ? { 'x-teacher-pin': 'test-pin' } : {}, body: JSON.stringify(input),
  }));
}

function upstream(data: unknown) {
  return Response.json({ choices: [{ message: { content: JSON.stringify(data) } }] });
}

function refineInput(content: string, mode: StudioMode = 'offline_demo') {
  return { draft, mode, baseRevision: draft.revision, messages: [{ role: 'user', content }] };
}

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'test-only');
  vi.stubEnv('GEMINI_API_KEY', '');
  vi.stubEnv('OPENAI_API_KEY', '');
  vi.stubEnv('OPENAI_BASE_URL', '');
  vi.spyOn(settings, 'getKingdomSettings').mockResolvedValue(mapSettingsRow({
    teacher_pin: 'test-pin', ai_provider: 'openai',
  }));
  vi.spyOn(bootstrap, 'ensureSchemaAndSeed').mockResolvedValue(undefined);
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Unexpected provider call')));
  vi.mocked(revalidatePath).mockClear();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('shared Studio harness', () => {
  it('repairs aliases, choices, TTS, metadata, word tokens and typing alternatives deterministically', () => {
    const input = structuredClone(draft);
    input.metadata = { title: '', bossName: '', bossSprite: '', description: '' };
    const questions = [
      { ...input.questions[0], type: 'mcq' as const, correctAnswer: 'School', explanationVi: '' },
      { ...input.questions[1], ttsText: 'This is my classroom.' },
      { ...input.questions[2], type: 'reorder' as const, options: ['bad', 'tokens'] },
      { ...input.questions[3], acceptedAnswers: ['library', ' Books ', 'books', ...Array.from({ length: 12 }, (_, i) => `alt${i}`)] },
    ];
    const result = validateAndRepairStageDraft({ ...input, questions });
    expect(result.harnessReport).toMatchObject({ valid: true, totalChecks: 4, autoRepairedCount: 4, invalidCount: 0 });
    expect(result.draft.metadata.bossSprite).toBe('chalk-golem');
    expect(result.draft.metadata.title).toBeTruthy();
    expect(result.draft.questions[0]).toMatchObject({ type: 'multiple_choice', correctAnswer: 'school' });
    expect(result.draft.questions[0].explanationVi).toBeTruthy();
    expect(result.draft.questions[1].ttsText).toBeUndefined();
    expect(result.draft.questions[2].options.join(' ')).not.toBe('I like math');
    expect(result.draft.questions[2].wordBank).toEqual(result.draft.questions[2].options);
    expect([...result.draft.questions[2].options].sort()).toEqual(['I', 'like', 'math']);
    expect(result.draft.questions[3].acceptedAnswers).toHaveLength(10);
    expect(result.draft.questions[3].acceptedAnswers?.[0]).toBe('Books');
    expect(questions[0].correctAnswer).toBe('School');
    expect(validateAndRepairStageDraft(result.draft).draft).toEqual(result.draft);
    expect(validateAndRepairStageDraft(result.draft).harnessReport.autoRepairedCount).toBe(0);
  });

  it.each<[number, Partial<DraftQuestion>]>([
    [0, { options: ['School', 'school'] }], [0, { correctAnswer: 'garden' }], [0, { correctAnswer: 'school!' }],
    [0, { options: ['school', 'park', ''] }], [0, { options: ['school'] }],
    [1, { prompt: 'This is my classroom ___.' }], [1, { prompt: 'This is _classroom_ ___.' }],
    [1, { prompt: 'No blank here' }], [1, { hintVi: 'Nhập CLASSROOM.' }],
    [1, { correctAnswer: 'one two three four' }], [1, { correctAnswer: '' }],
    [2, { correctAnswer: 'too short' }], [2, { correctAnswer: 'a b c d e f g h i j k' }],
    [3, { prompt: 'Type library.' }], [3, { prompt: '  i GO to ___ by bus!  ' }], [3, { clientId: 'a' }],
  ])('rejects invalid question %s (%j)', (index, patch) => {
    const { harnessReport } = validateAndRepairStageDraft(withQuestion(index, patch));
    expect(harnessReport.valid).toBe(false);
    expect(harnessReport.perQuestion[index].status).toBe('invalid');
  });

  it('retains repeated tokens, detects solved order and reports changes by stable ID', () => {
    const next = withQuestion(2, { correctAnswer: 'I know I can', options: ['I', 'know', 'I', 'can'] });
    const q = validateAndRepairStageDraft(next).draft.questions[2];
    expect(q.options.join(' ')).not.toBe(q.correctAnswer);
    expect(q.options.filter((word) => word === 'I')).toHaveLength(2);
    next.questions[0].clientId = 'new';
    expect(computeDraftDiff(draft, next)).toMatchObject({ addedIds: ['new'], removedIds: ['a'], updatedIds: ['c'] });
  });
});

describe('Studio brief topic validation', () => {
  it.each(['', '   ', '...!?'])('requests a topic for "%s"', (topic) => {
    expect(validateBriefTopic(topic)).toEqual({
      valid: false, reason: 'empty', messageVi: 'Vui lòng nhập chủ đề hoặc chọn một đề bài mẫu.',
    });
  });

  it.each(['hi', ' a! ', '12'])('rejects short topics like "%s"', (topic) => {
    expect(validateBriefTopic(topic)).toMatchObject({ valid: false, reason: 'too_short' });
  });

  it.each([
    'hello', 'xin chào', 'HI abcd', 'Chào thầy 123', 'good morning!', 'Good afternoon', 'good evening',
    'abcd', 'qwerty', '12345', 'aaaa', 'đđđ', 'test', 'bcde', 'xyz', 'zyx', 'wert', 'lkjh',
    'xzqvzx', 'bcdfg', 'kjzz',
  ])('rejects noise like "%s"', (topic) => {
    expect(validateBriefTopic(topic)).toMatchObject({ valid: false, reason: 'gibberish' });
  });

  it.each([
    'Unit 1', 'Unit 8', 'U4', 'U8', 'GS6-U12', 'Bài 06', 'Tet', 'Tết', 'My school', 'School',
    'Thì quá khứ đơn', 'hi-tech appliances', '3rs', 'Chỉ từ vựng, 10 câu', 'Ngữ pháp dễ, trắc nghiệm',
    'Chủ đề, 10 câu', '8 câu, không cho phép AI bổ sung từ', '3 câu trắc nghiệm và 3 câu điền từ',
    'apple: quả táo', 'good', 'morning', 'afternoon', 'evening',
  ])('accepts "%s"', (topic) => {
    expect(validateBriefTopic(topic)).toEqual({ valid: true });
  });

  it('skips curriculum retrieval for an invalid topic even when the notes name a unit', () => {
    const result = analyzeAuthoringBrief({ topic: 'hi', rawNotes: 'Unit 10', questionCount: 8 });
    expect(result).toMatchObject({ status: 'clarification_needed', curriculumGrounding: undefined });
  });

  const brief = { topic: 'hi', rawNotes: 'abcd', questionCount: 8 };
  it.each([
    { round: 'before', clarificationAnswers: undefined },
    { round: 'after', clarificationAnswers: {
      knowledgeFocus: 'Từ vựng', difficultyLevel: 'Dễ', preferredTypes: ['Trắc nghiệm'],
    } },
  ])('rejects an invalid offline brief $round clarification', async ({ clarificationAnswers }) => {
    const result = generateStudioDraft({ mode: 'offline_demo', brief, clarificationAnswers });
    await expect(result).rejects.toBeInstanceOf(StudioError);
    await expect(result).rejects.toMatchObject({
      status: 400, code: 'INVALID_BRIEF', message: expect.stringContaining('Chủ đề chưa đủ rõ để tạo đề.'),
    });
  });

  it('rejects an invalid AI brief before resolving the provider', async () => {
    const resolveConfig = vi.fn();
    await expect(generateStudioDraft({ mode: 'ai', brief }, { resolveConfig }))
      .rejects.toMatchObject({ status: 400, code: 'INVALID_BRIEF' });
    expect(resolveConfig).not.toHaveBeenCalled();
  });
});

describe('Teacher material uploads', () => {
  function uploadRequest(body: FormData) {
    return new NextRequest('http://localhost/api/teacher/ai-generate/extract-material', {
      method: 'POST', headers: { 'x-teacher-pin': 'test-pin' }, body,
    });
  }

  it('requires teacher authentication and a multipart file', async () => {
    expect((await post(extractMaterial, {}, false)).status).toBe(401);
    const body = new FormData();
    body.set('file', 'not a file');
    const response = await extractMaterial(uploadRequest(body));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'INVALID_BRIEF' });
  });

  it('returns extracted text or a structured parser error without invoking AI', async () => {
    const body = new FormData();
    body.set('file', new File(['solar car: xe năng lượng mặt trời'], 'Future_Tech.md'));
    const response = await extractMaterial(uploadRequest(body));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      fileName: 'Future_Tech.md', suggestedTopic: 'Giáo trình: Future Tech', text: 'solar car: xe năng lượng mặt trời',
    });
    body.set('file', new File(['...'], 'empty.txt'));
    const failure = await extractMaterial(uploadRequest(body));
    expect(failure.status).toBe(422);
    expect(await failure.json()).toMatchObject({ code: 'INVALID_BRIEF', error: expect.stringContaining('trích xuất') });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('checks the file size before allocating an array buffer', async () => {
    const request = uploadRequest(new FormData());
    const body = new FormData();
    const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.txt');
    const read = vi.spyOn(file, 'arrayBuffer');
    body.set('file', file);
    vi.spyOn(request, 'formData').mockResolvedValue(body);
    const response = await extractMaterial(request);
    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ code: 'INVALID_BRIEF' });
    expect(read).not.toHaveBeenCalled();
  });
});

describe('Studio with teacher material only', () => {
  const brief = {
    ...draft.brief, useCurriculumRag: false, materialName: 'Custom_Handout.pdf',
    topic: 'Unit 10: Future Tech', rawNotes: 'solar car: xe năng lượng mặt trời\ndrone: máy bay không người lái',
  };

  async function offlineDraft() {
    const fetchBankExamples = vi.fn(async () => []);
    const result = await generateStudioDraft({ mode: 'offline_demo', brief }, { fetchBankExamples });
    expect(fetchBankExamples).not.toHaveBeenCalled();
    if (result.status !== 'draft_ready') throw new Error('Expected a custom material draft');
    expect(result.harnessReport.valid).toBe(true);
    return result.draft;
  }

  it('keeps 24,000 characters through count alignment, storage and validation', () => {
    const rawNotes = '9 câu\n'.padEnd(24000, 'x');
    const full = { ...brief, rawNotes };
    expect(briefSchema.parse(full)).toMatchObject(full);
    expect(editableBriefSchema.parse(full)).toMatchObject(full);
    const { normalizedBrief } = analyzeAuthoringBrief(full, { conflict_count: '4 câu' });
    expect(normalizedBrief.rawNotes).toBe(rawNotes.replace('9 câu', '4 câu'));
    expect(validateAndRepairStageDraft({ ...draft, brief: normalizedBrief }).harnessReport.valid).toBe(true);
    const overflow = { ...full, rawNotes: rawNotes + 'x' };
    expect(briefSchema.safeParse(overflow).success).toBe(false);
    expect(validateAndRepairStageDraft({ ...draft, brief: overflow }).harnessReport.valid).toBe(false);
    expect(briefSchema.safeParse({ ...brief, materialName: 'x'.repeat(201) }).success).toBe(false);
  });

  it('skips SGK and DB retrieval even when an explicit Unit needs clarification', async () => {
    const incomplete = { ...brief, preferredTypes: undefined };
    const expected = { status: 'clarification_needed', curriculumGrounding: undefined };
    expect(analyzeAuthoringBrief(incomplete)).toMatchObject(expected);
    const fetchBankExamples = vi.fn(async () => []);
    expect(await generateStudioDraft({ mode: 'offline_demo', brief: incomplete }, { fetchBankExamples }))
      .toMatchObject(expected);
    expect(fetchBankExamples).not.toHaveBeenCalled();
  });

  it('uses only teacher pairs and no SGK defaults in offline_demo', async () => {
    const demo = await offlineDraft();
    expect(demo.curriculumGrounding).toBeUndefined();
    expect(demo.brief).toMatchObject(brief);
    expect(demo.metadata).toMatchObject({ title: brief.topic, description: '' });
    expect(demo.questions).toHaveLength(brief.questionCount);
    for (const q of demo.questions) {
      expect(q.correctAnswer).toMatch(/\b(solar car|drone)\b/);
      if (q.type === 'multiple_choice') expect(q.options.sort()).toEqual(['drone', 'solar car']);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('never pads a custom offline draft with unrelated bank questions', async () => {
    await expect(generateStudioDraft({
      mode: 'offline_demo', brief: { ...brief, rawNotes: 'Read about tomorrow’s electric vehicles.' },
    })).rejects.toMatchObject({ status: 422, code: 'INVALID_BRIEF' });
  });

  it('keeps custom distractors when converting a question offline', async () => {
    const demo = await offlineDraft();
    const result = await refineStudioDraft({
      draft: demo, mode: 'offline_demo', baseRevision: demo.revision,
      messages: [{ role: 'user', content: 'Đổi câu cuối sang trắc nghiệm' }],
    });
    if (result.action !== 'update_draft') throw new Error('Expected a converted question');
    const converted = result.draft.questions.at(-1)!;
    expect(converted.type).toBe('multiple_choice');
    expect(converted.options.sort()).toEqual(['drone', 'solar car']);
  });

  it('uses custom instructions and no curriculumRag on both AI attempts', async () => {
    const demo = await offlineDraft();
    const fetchBankExamples = vi.fn(async () => []);
    vi.stubEnv('OPENAI_API_KEY', 'fake');
    vi.mocked(fetch).mockResolvedValueOnce(upstream({ questions: [] }))
      .mockResolvedValueOnce(upstream({ questions: demo.questions }));
    const result = await generateStudioDraft({ mode: 'ai', brief }, { fetchBankExamples });
    if (result.status !== 'draft_ready') throw new Error('Expected AI draft');
    expect(result.draft.curriculumGrounding).toBeUndefined();
    expect(result.harnessReport.valid).toBe(true);
    expect(fetchBankExamples).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const [, init] of vi.mocked(fetch).mock.calls) {
      const { messages } = JSON.parse(String(init?.body));
      expect(messages[0].content).toBe(customMaterialInstructions);
      expect(messages[0].content).not.toContain('Global Success');
      const prompt = JSON.parse(messages[1].content);
      expect(prompt).toMatchObject({ brief, materialMode: 'custom_material_only' });
      expect(prompt).not.toHaveProperty('curriculumRag');
      expect(prompt.task).toContain('100%');
    }
  });

  it.each<StudioMode>(['ai', 'offline_demo'])('drops stale SGK grounding during %s refinement', async (mode) => {
    const demo = await offlineDraft();
    demo.curriculumGrounding = {
      textbook: 'Global Success 6', matchedUnits: [], matchedGrammarPoints: [], matchedVocabulary: [],
      dbExampleCount: 0, summaryVi: 'Stale SGK context',
    };
    const fetchBankExamples = vi.fn(async () => []);
    vi.stubEnv('OPENAI_API_KEY', 'fake');
    vi.mocked(fetch).mockResolvedValueOnce(upstream({
      action: 'update_draft', draft: { metadata: { title: 'Future Tech' }, questions: demo.questions },
    }));
    const result = await refineStudioDraft({
      draft: demo, mode, baseRevision: demo.revision,
      messages: [{ role: 'user', content: 'Đổi tên ải thành Future Tech' }],
    }, { fetchBankExamples });
    if (result.action !== 'update_draft') throw new Error('Expected refined draft');
    expect(result.draft.curriculumGrounding).toBeUndefined();
    expect(result.draft.brief).toMatchObject(brief);
    expect(result.draft.metadata.title).toBe('Future Tech');
    expect(fetchBankExamples).not.toHaveBeenCalled();
    if (mode === 'offline_demo') {
      expect(fetch).not.toHaveBeenCalled();
    } else {
      const { messages } = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body));
      expect(messages[0].content).toContain(customMaterialInstructions);
      expect(messages[0].content).not.toContain('Global Success');
      const prompt = JSON.parse(messages[1].content);
      expect(prompt).not.toHaveProperty('curriculumRag');
      expect(prompt.draft).not.toHaveProperty('curriculumGrounding');
      expect(prompt.draft.brief).toMatchObject(brief);
    }
  });
});

describe('Studio routes and brief', () => {
  it.each([generate, refine, validate, publish])('enforces teacher auth and schema checks', async (handler) => {
    expect((await post(handler, {}, false)).status).toBe(401);
    expect((await post(handler, {})).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('resolves a conflicting count and a short vocabulary list before generating', () => {
    const brief = { ...draft.brief, questionCount: 9, topic: 'Chỉ từ vựng, 10 câu', rawNotes: 'apple: táo\npear: lê' };
    const result = analyzeAuthoringBrief(brief);
    expect(result.status).toBe('clarification_needed');
    if (result.status !== 'clarification_needed') throw new Error('Expected clarification');
    expect(result.questions.map((q) => q.slot)).toEqual(['conflict_count', 'vocabulary_scope']);
    const merged = analyzeAuthoringBrief(brief, { conflict_count: '8 câu', vocabulary_scope: 'Cho phép AI mở rộng' });
    expect(merged.status).toBe('ready');
    expect(merged.normalizedBrief).toMatchObject({ questionCount: 8, topic: 'Chỉ từ vựng, 8 câu' });
    expect(analyzeAuthoringBrief(merged.normalizedBrief).status).toBe('ready');
  });

  it('extracts implicit slots and limits each clarification round to three questions', () => {
    expect(analyzeAuthoringBrief({ topic: 'Ngữ pháp dễ, trắc nghiệm', questionCount: 3 }))
      .toMatchObject({ status: 'ready', normalizedBrief: {
        knowledgeFocus: 'grammar', difficultyLevel: 'easy', preferredTypes: ['multiple_choice'],
      } });
    const partial = analyzeAuthoringBrief({ topic: 'Chủ đề, 10 câu', questionCount: 3 });
    expect(partial.status === 'clarification_needed' && partial.questions.length).toBe(3);
  });

  it('does not treat a refusal to expand as consent and keeps a reduced count consistent', () => {
    const brief = { ...draft.brief, questionCount: 8, topic: '8 câu, không cho phép AI bổ sung từ', rawNotes: 'pear: lê' };
    expect(analyzeAuthoringBrief(brief, { vocabulary_scope: 'Không cho phép' }).status)
      .toBe('clarification_needed');
    const reduced = analyzeAuthoringBrief(brief, { vocabulary_scope: 'Giảm còn 6 câu' });
    expect(reduced.normalizedBrief.questionCount).toBe(6);
    expect(analyzeAuthoringBrief(reduced.normalizedBrief).status).toBe('ready');
  });

  it('fails before asking clarifications if the AI configuration is missing or invalid', async () => {
    const input = { mode: 'ai', brief: { topic: 'My school', questionCount: 4 } };
    const missing = await post(generate, input);
    expect(missing.status).toBe(503);
    expect(await missing.json()).toMatchObject({ code: 'LLM_NOT_CONFIGURED', preflight: { status: 'missing_key' } });
    vi.stubEnv('OPENAI_BASE_URL', 'file:///bad');
    const invalid = await post(generate, input);
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({ code: 'LLM_CONFIG_INVALID', preflight: { status: 'invalid_config' } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['offline_demo', 'ai'])('clarifies, merges chip answers and generates in %s mode', async (mode) => {
    vi.stubEnv('OPENAI_API_KEY', 'fake');
    const input = { mode, brief: { topic: 'My school', questionCount: 4 } };
    const response = await post(generate, input);
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.status).toBe('clarification_needed');
    expect(data.questions).toHaveLength(3);
    expect(fetch).not.toHaveBeenCalled();
    vi.mocked(fetch).mockResolvedValueOnce(upstream({ questions: draft.questions }));
    const ready = await post(generate, {
      ...input, brief: data.normalizedBrief,
      clarificationAnswers: {
        knowledgeFocus: 'Từ vựng', difficultyLevel: 'Dễ',
        preferredTypes: ['Trắc nghiệm', 'Điền từ', 'Sắp xếp từ', 'Gõ đáp án'],
      },
    });
    expect(ready.status).toBe(200);
    const result = await ready.json();
    expect(result).toMatchObject({
      status: 'draft_ready', draft: { source: mode, revision: 1, brief: draft.brief },
      harnessReport: { valid: true, invalidCount: 0 },
    });
    expect(result.draft.questions).toHaveLength(4);
    expect(fetch).toHaveBeenCalledTimes(mode === 'ai' ? 1 : 0);
  });

  it.each<QuestionType>(['multiple_choice', 'fill_blank', 'word_order', 'typing'])(
    'supports 15 offline %s questions', async (type) => {
      const result = await post(generate, { mode: 'offline_demo', brief: {
        ...draft.brief, questionCount: 15, preferredTypes: [type],
      } });
      const data = await result.json();
      expect(data.harnessReport.valid).toBe(true);
      expect(data.draft.questions).toHaveLength(15);
      expect(data.draft.questions.every((q: DraftQuestion) => q.type === type)).toBe(true);
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it('repairs a failed AI batch once without inserting offline content', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'fake');
    vi.mocked(fetch).mockResolvedValueOnce(upstream(withQuestion(0, { correctAnswer: 'bad' })))
      .mockResolvedValueOnce(upstream(draft));
    const result = await post(generate, { mode: 'ai', brief: draft.brief });
    expect(await result.json()).toMatchObject({ draft: { source: 'ai', questions: draft.questions },
      harnessReport: { valid: true } });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(vi.mocked(fetch).mock.calls[1][1]?.body).toContain('invalidCount');
  });

  it('retries malformed JSON only once and never substitutes offline data', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'fake');
    vi.mocked(fetch).mockImplementation(async () => Response.json({ choices: [{ message: { content: '{bad' } }] }));
    const response = await post(generate, { mode: 'ai', brief: draft.brief });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: 'LLM_UNAVAILABLE' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('stops after one unsuccessful repair and returns the actual errors', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'fake');
    vi.mocked(fetch).mockImplementation(async () => upstream(withQuestion(0, { correctAnswer: 'bad' })));
    const result = await post(generate, { mode: 'ai', brief: draft.brief });
    expect(await result.json()).toMatchObject({
      draft: { source: 'ai' }, harnessReport: { valid: false, invalidCount: 1 },
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([[403, 502, 'LLM_AUTH_FAILED', 1], [503, 503, 'LLM_UNAVAILABLE', 3]])(
    'surfaces provider error %i without fallback', async (status, http, code, expectedCalls) => {
      vi.stubEnv('OPENAI_API_KEY', 'fake');
      vi.mocked(fetch).mockImplementation(async () => new Response('', { status }));
      const result = await post(generate, { mode: 'ai', brief: draft.brief });
      expect(result.status).toBe(http);
      expect(await result.json()).toMatchObject({ code });
      expect(fetch).toHaveBeenCalledTimes(expectedCalls);
    },
  );

  it('uses the shared harness at validate without an AI call', async () => {
    const changed = withQuestion(1, { ttsText: 'classroom' });
    const result = await post(validate, { draft: changed });
    expect(await result.json()).toEqual(validateAndRepairStageDraft(changed));
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('Co-Author', () => {
  it('checks the revision before the provider and rejects missing credentials for actionable AI edits', async () => {
    const input = refineInput('Đổi câu cuối sang trắc nghiệm', 'ai');
    const stale = await post(refine, { ...input, baseRevision: 0 });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ code: 'REVISION_CONFLICT' });
    const noKey = await post(refine, input);
    expect(noKey.status).toBe(503);
    expect(await noKey.json()).toMatchObject({ code: 'LLM_NOT_CONFIGURED' });
    vi.stubEnv('OPENAI_BASE_URL', 'file:///bad');
    const invalid = await post(refine, input);
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({ code: 'LLM_CONFIG_INVALID', preflight: { status: 'invalid_config' } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['sửa lại', 'đổi đi', 'Chỉ giữ lại 2 câu', 'Tăng lên 16 câu', 'Thêm 12 câu', 'Xóa 2 câu'])(
    'asks without changing the revision for %s', async (message) => {
      const response = await post(refine, refineInput(message, 'ai'));
      expect(response.status).toBe(200);
      const result = await response.json();
      expect(result.action).toBe('ask_clarification');
      expect(result.questions.length).toBeGreaterThan(0);
      expect(result.draft).toBeUndefined();
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['Đổi 2 câu cuối sang điền từ', 'fill_blank', ['c', 'd']],
    ['Đổi câu 1 sang sắp xếp từ', 'word_order', ['a']],
    ['Chuyển câu cuối sang trắc nghiệm', 'multiple_choice', ['d']],
    ['Đổi câu 1, 2 sang gõ đáp án', 'typing', ['a', 'b']],
  ] as const)('converts the requested questions for %s', async (message, type, ids) => {
    const response = await post(refine, refineInput(message));
    const data = await response.json();
    expect(data).toMatchObject({
      action: 'update_draft', draft: { revision: 2 }, harnessReport: { valid: true },
      diff: { updatedIds: ids, addedIds: [], removedIds: [] },
    });
    const next: StageDraft = data.draft;
    expect(next.questions.filter((q) => ids.some((id) => id === q.clientId)).every((q) => q.type === type)).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('honors explicit selection and supports add, remove and renaming', async () => {
    const selected = await post(refine, { ...refineInput('Chuyển sang gõ đáp án'), selectedQuestionIds: ['b'] });
    expect(await selected.json()).toMatchObject({ diff: { updatedIds: ['b'] } });
    const add = await post(refine, refineInput('Thêm 2 câu trắc nghiệm'));
    const data = await add.json();
    expect(data.diff.addedIds).toHaveLength(2);
    expect(data.draft.brief.questionCount).toBe(6);
    expect(data.harnessReport.valid).toBe(true);
    const remove = await post(refine, refineInput('Xóa câu 2'));
    expect(await remove.json()).toMatchObject({ diff: { removedIds: ['b'] }, draft: { brief: { questionCount: 3 } } });
    const title = await post(refine, refineInput('Đổi tên ải thành Lớp học vui'));
    expect(await title.json()).toMatchObject({ draft: { metadata: { title: 'Lớp học vui' } } });
    const boss = await post(refine, refineInput('Đổi tên boss thành Rồng Xanh'));
    expect(await boss.json()).toMatchObject({ draft: { metadata: { bossName: 'Rồng Xanh' } } });
  });

  it('distinguishes a target total from a relative change and handles all-question conversion', async () => {
    const more = await post(refine, refineInput('Tăng lên 7 câu'));
    expect(await more.json()).toMatchObject({ draft: { brief: { questionCount: 7 } } });
    const fewer = await post(refine, refineInput('Giảm còn 3 câu'));
    expect(await fewer.json()).toMatchObject({ diff: { removedIds: ['d'] } });
    const all = await post(refine, refineInput('Đổi tất cả sang trắc nghiệm'));
    expect(await all.json()).toMatchObject({ harnessReport: { valid: true }, diff: { updatedIds: ['b', 'c', 'd'] } });
  });

  it('bounds AI history and keeps control of revision and draft ID', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'fake');
    const input = refineInput('Sửa lời giải cho câu 1', 'ai');
    const next = withQuestion(0, { explanationVi: 'Ta đi đến trường bằng xe buýt.' });
    vi.mocked(fetch).mockResolvedValueOnce(upstream({
      action: 'update_draft', message: 'Đã sửa.', draft: { ...next, revision: 99, draftId: 'different' },
    }));
    const response = await post(refine, {
      ...input,
      messages: [...Array.from({ length: 8 }, (_, i) => ({ role: 'assistant', content: `history-${i}` })), ...input.messages],
    });
    expect(await response.json()).toMatchObject({
      action: 'update_draft', draft: { draftId: draft.draftId, source: 'ai', revision: 2 },
      diff: { updatedIds: ['a'] }, harnessReport: { valid: true },
    });
    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body));
    const prompt = JSON.parse(body.messages[1].content);
    expect(prompt.messages).toHaveLength(6);
    expect(prompt.messages[0].content).toBe('history-3');
    expect(prompt.draft.revision).toBe(1);
  });

  it('preserves an AI request for clarification', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'fake');
    vi.mocked(fetch).mockResolvedValueOnce(upstream({ action: 'ask_clarification', message: 'Chủ đề nào?' }));
    const response = await post(refine, refineInput('Đổi chủ đề của tất cả các câu', 'ai'));
    expect(await response.json()).toMatchObject({ action: 'ask_clarification', message: 'Chủ đề nào?' });
  });
});

describe('publish', () => {
  const input = { draft, approvedRevision: 1, idempotencyKey: 'publish-1' };

  function mockSql() {
    const sql = vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const payload: Record<string, unknown>[] = JSON.parse(String(values.at(-1)));
      return [{
        stage: {
          id: values[0], slug: values[1], title: values[2], monster_name: values[3],
          monster_sprite: values[4], description: values[5], is_published: true, sort_order: 6,
        },
        questions: payload.map((q, i) => ({ ...q, id: `q-${i}`, stage_id: values[0] })),
      }];
    });
    vi.spyOn(client, 'getSql').mockReturnValue(sql);
    return sql;
  }

  it('checks stale approval, count and invalid answers before DB writes', async () => {
    const sql = mockSql();
    const stale = await post(publish, { ...input, approvedRevision: 2 });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ code: 'REVISION_CONFLICT' });
    for (const invalid of [
      withQuestion(1, { prompt: 'The classroom ___.' }),
      { ...draft, questions: draft.questions.slice(0, 2) },
      { ...draft, questions: Array.from({ length: 16 }, (_, i) => ({
        ...draft.questions[0], clientId: String(i), prompt: `unique ${i}`,
      })) },
    ]) {
      const response = await post(publish, { ...input, draft: invalid });
      expect(response.status).toBe(422);
      expect(await response.json()).toMatchObject({
        code: 'DRAFT_VALIDATION_FAILED', harnessReport: { valid: false },
      });
    }
    expect(sql).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('uses one ordered, parameterized CTE, shares concurrent inserts and caches the response', async () => {
    const sql = mockSql();
    const changed = withQuestion(0, { correctAnswer: 'SCHOOL' });
    changed.questions[1].ttsText = 'This is my classroom.';
    changed.questions[3].acceptedAnswers = ['books', 'Books', 'library'];
    const request = { ...input, draft: changed };
    const [a, b] = await Promise.all([post(publish, request), post(publish, request)]);
    expect(a.status).toBe(200);
    const result = await a.json();
    expect(await b.json()).toEqual(result);
    expect(await (await post(publish, request)).json()).toEqual(result);
    expect(sql).toHaveBeenCalledTimes(1);
    const statement = sql.mock.calls[0][0].join('?');
    expect(statement).toMatch(/WITH created_stage AS[\s\S]*INSERT INTO stages[\s\S]*INSERT INTO questions/i);
    expect(statement).toMatch(/WITH ORDINALITY/);
    expect(statement).toContain("INTERVAL '1 millisecond'");
    expect(statement).toMatch(/json_agg\(q ORDER BY q.created_at/);
    expect(statement).not.toContain(draft.questions[0].prompt);
    expect(result.stage).toMatchObject({ questionCount: 4, isPublished: true, title: draft.metadata.title });
    expect(result.questions.map((q: DraftQuestion) => q.prompt)).toEqual(draft.questions.map((q) => q.prompt));
    expect(result.questions[0].correctAnswer).toBe('school');
    expect(result.questions[1].ttsText).toBeNull();
    expect(result.questions[3].acceptedAnswers).toEqual(['books']);
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith('/api/kingdom/state');
    const conflict = await post(publish, input);
    expect(conflict.status).toBe(409);
    expect(sql).toHaveBeenCalledTimes(1);
  });

  it('requires the teacher to review a shortened alternative list before inserting it', async () => {
    const sql = mockSql();
    const long = withQuestion(3, { acceptedAnswers: Array.from({ length: 11 }, (_, i) => 'alt-' + i) });
    const request = { ...input, draft: long, idempotencyKey: 'alternatives' };
    const failed = await post(publish, request);
    expect(failed.status).toBe(422);
    expect((await failed.json()).harnessReport.perQuestion[3].errors.join(' ')).toContain('10');
    expect(sql).not.toHaveBeenCalled();
    const reviewed = await (await post(validate, { draft: long })).json();
    const accepted = await post(publish, { ...request, draft: reviewed.draft });
    expect(accepted.status).toBe(200);
    expect((await accepted.json()).questions[3].acceptedAnswers).toEqual(long.questions[3].acceptedAnswers?.slice(0, 10));
  });

  it('reads the committed winner on a new worker and rejects different content after expiry', async () => {
    const sql = mockSql();
    const request = { ...input, idempotencyKey: 'durable-key' };
    const first = await post(publish, request);
    expect(first.status).toBe(200);
    const saved = await sql.mock.results[0].value;
    const [statement, id, slug] = sql.mock.calls[0];
    expect(statement.join('?')).toMatch(/ON CONFLICT \(id\) DO NOTHING[\s\S]*FROM created_stage s/);
    expect(id).toMatch(/^studio-[a-f0-9]{64}$/);
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 11 * 60_000);
    sql.mockResolvedValueOnce([]).mockResolvedValueOnce(saved);
    const duplicate = await post(publish, request);
    expect(await duplicate.json()).toEqual(await first.json());
    expect(sql.mock.calls[1].slice(1, 3)).toEqual([id, slug]);
    expect(sql.mock.calls[2].slice(1)).toEqual([id, slug]);
    expect(sql.mock.calls[2][0].join('?')).toMatch(/ORDER BY q.created_at, q.id[\s\S]*WHERE s.id = \? AND s.slug = \?/);
    clock.mockReturnValue(now + 22 * 60_000);
    sql.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    const conflict = await post(publish, { ...request, draft: withQuestion(0, { explanationVi: 'Khác' }) });
    expect(conflict.status).toBe(409);
    expect(sql.mock.calls[3][1]).toBe(id);
    expect(sql.mock.calls[3][2]).not.toBe(slug);
  });

  it('evicts a failed submission and permits retry, then expires the successful entry', async () => {
    const sql = mockSql();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    sql.mockRejectedValueOnce(new Error('DB unavailable'));
    const request = { ...input, idempotencyKey: 'retry-key' };
    expect((await post(publish, request)).status).toBe(500);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect((await post(publish, request)).status).toBe(200);
    expect(sql).toHaveBeenCalledTimes(2);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60_000);
    expect((await post(publish, request)).status).toBe(200);
    expect(sql).toHaveBeenCalledTimes(3);
  });
});

describe('Studio review regressions', () => {
  it.each([{ questionCount: 6 }, { preferredTypes: ['typing'] }])(
    'keeps failed requirements through recheck and publish (%j)', async (change) => {
      vi.stubEnv('OPENAI_API_KEY', 'fake');
      vi.mocked(fetch).mockImplementation(async () => upstream(draft));
      const sql = vi.spyOn(client, 'getSql');
      const result = await (await post(generate, { mode: 'ai', brief: { ...draft.brief, ...change } })).json();
      expect(result.harnessReport.valid).toBe(false);
      expect(fetch).toHaveBeenCalledTimes(2);
      const checked = await (await post(validate, { draft: result.draft })).json();
      expect(checked.harnessReport.valid).toBe(false);
      const published = await post(publish, { draft: checked.draft, approvedRevision: 1, idempotencyKey: 'short' });
      expect(published.status).toBe(422);
      expect(sql).not.toHaveBeenCalled();
    });

  it.each([[0, 50], [49.1, 50], [120.6, 121], [2147483647, 500], [undefined, 100]])(
    'normalizes a score of %s to %i at both boundaries', (points, expected) => {
      const changed = withQuestion(0, { points });
      expect(stageDraftSchema.parse(changed).questions[0].points).toBe(expected);
      expect(validateAndRepairStageDraft(changed).draft.questions[0].points).toBe(expected);
    });

  it('overrides untrusted generated scores and preserves supplied hints in the explanation', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'fake');
    vi.mocked(fetch).mockResolvedValueOnce(upstream(withQuestion(0, { points: 2147483647, hintVi: 'Gợi ý cũ.' })));
    const result = await (await post(generate, { mode: 'ai', brief: draft.brief })).json();
    expect(result.draft.questions[0]).toMatchObject({ points: 100, explanationVi: 'Đi học.\nGợi ý cũ.' });
    expect(result.draft.questions[0]).not.toHaveProperty('hintVi');
    expect(result.harnessReport.perQuestion[0].status).toBe('repaired');
  });

  it('scrubs audio in every type including typing alternatives and keeps safe audio', () => {
    const changed = structuredClone(draft);
    changed.questions.forEach((q) => { q.ttsText = q.correctAnswer.toUpperCase() + '!'; });
    changed.questions[3].acceptedAnswers = ['reading room'];
    changed.questions[3].ttsText = 'A reading   room.';
    const result = validateAndRepairStageDraft(changed);
    expect(result.harnessReport.autoRepairedCount).toBe(4);
    expect(result.draft.questions.every((q) => !q.ttsText)).toBe(true);
    const safe = withQuestion(3, { ttsText: 'Find the place with books.' });
    expect(validateAndRepairStageDraft(safe).draft.questions[3].ttsText).toBe(safe.questions[3].ttsText);
  });

  it('retains quotas and only reconciles a conflicting total', async () => {
    const topic = '8 câu gồm 3 câu trắc nghiệm và 3 câu điền từ';
    const brief = { ...draft.brief, topic, questionCount: 8 };
    expect(analyzeAuthoringBrief(brief).status).toBe('clarification_needed');
    const data = await (await post(generate, {
      mode: 'offline_demo', brief, clarificationAnswers: { conflict_count: '6 câu' },
    })).json();
    expect(data.draft.brief.topic).toBe('6 câu gồm 3 câu trắc nghiệm và 3 câu điền từ');
    expect(data.draft.questions.map((q: DraftQuestion) => q.type).sort())
      .toEqual(['fill_blank', 'fill_blank', 'fill_blank', 'multiple_choice', 'multiple_choice', 'multiple_choice']);
    expect(data.harnessReport.valid).toBe(true);
    expect(analyzeAuthoringBrief({ ...brief, topic: '3 câu trắc nghiệm và 3 câu điền từ', questionCount: 6 }).status)
      .toBe('ready');
  });

  it('clamps clarification counts, maps CEFR and never grows a full notes field', async () => {
    const rawNotes = 'pear: lê\n'.padEnd(12000, 'x');
    const brief = { ...draft.brief, rawNotes, questionCount: 8, difficultyLevel: undefined };
    for (const [value, count] of [['2 câu', 3], ['100 câu', 15], [99, 15]] as const) {
      const data = await (await post(generate, { mode: 'offline_demo', brief,
        clarificationAnswers: { conflict_count: value, difficultyLevel: 'A2', vocabulary_scope: 'Cho phép mở rộng' },
      })).json();
      expect(data.draft.brief).toMatchObject({
        questionCount: count, rawNotes, allowVocabularyExpansion: true, difficultyLevel: 'easy', proficiency: 'A2',
      });
      expect(stageDraftSchema.safeParse(data.draft).success).toBe(true);
    }
  });

  it('does not pad a restricted list after reducing count and asks for permission if insufficient', async () => {
    const brief = { ...draft.brief, questionCount: 8, rawNotes: 'pear: lê; apple - táo', preferredTypes: ['typing'] };
    const request = { brief, mode: 'offline_demo', clarificationAnswers: { vocabulary_scope: 'Giảm còn 6 câu' } };
    const short = await (await post(generate, request)).json();
    expect(short).toMatchObject({
      status: 'clarification_needed', questions: [{ slot: 'vocabulary_scope' }],
      normalizedBrief: { allowVocabularyExpansion: false, questionCount: 6 },
    });
    const mixed = await (await post(generate, { ...request, brief: { ...brief, preferredTypes: draft.brief.preferredTypes } })).json();
    expect(mixed.harnessReport.valid).toBe(true);
    expect(mixed.draft.questions).toHaveLength(6);
    for (const q of mixed.draft.questions as DraftQuestion[]) {
      expect(q.correctAnswer).toMatch(/\b(pear|apple)\b/);
      expect(q.ttsText).toBeUndefined();
      if (q.type === 'multiple_choice') expect(q.options.sort()).toEqual(['apple', 'pear']);
    }
  });

  it('bounds MCQ construction for 1,400 pairs and reuses the fallback pair grammar', async () => {
    const rawNotes = Array.from({ length: 1400 }, (_, i) =>
      String.fromCharCode(97 + i % 26, 97 + Math.floor(i / 26) % 26, 97 + Math.floor(i / 676)) + ':' + i).join('\n');
    const brief = { ...draft.brief, rawNotes, questionCount: 3, preferredTypes: ['multiple_choice' as const] };
    expect(vocabularyForBrief(brief)).toHaveLength(30);
    expect(vocabularyForBrief({ ...brief, rawNotes: 'Unit 4: Do not use\nx: skip\npear — lê;apple = táo' })
      .map((q) => q.word)).toEqual(['pear', 'apple']);
    const data = await (await post(generate, { mode: 'offline_demo', brief })).json();
    expect(data.harnessReport.valid).toBe(true);
    expect(data.draft.questions).toHaveLength(3);
    expect(data.draft.questions[0].correctAnswer).toBe('aaa');
  });

  it('reports pure moves, without marking all rows after a deletion as edited', () => {
    const questions = [...draft.questions];
    [questions[0], questions[2]] = [questions[2], questions[0]];
    const moved = computeDraftDiff(draft, { ...draft, questions });
    expect(moved.updatedIds).toEqual(['c', 'a']);
    expect(moved.summaryVi).toContain('thứ tự');
    expect(computeDraftDiff(draft, { ...draft, questions: draft.questions.slice(1) }).updatedIds).toEqual([]);
  });

  it.each(['Giảm độ khó câu 1', 'Tăng độ khó câu 1', 'Không xóa câu 2', 'Đừng xóa câu 2', 'Xóa'])(
    'never mutates the offline list on %s', async (message) => {
      const result = await (await post(refine, refineInput(message))).json();
      expect(result.action).toBe('ask_clarification');
      expect(result).not.toHaveProperty('draft');
    });

  it('combines a bare deletion with the selected follow-up and accepts a matching optional brief', async () => {
    const input = { ...refineInput('Xóa'), brief: draft.brief };
    const first = await (await post(refine, input)).json();
    expect(first.questions[0].suggestedChips).toContain('Câu 2');
    const result = await (await post(refine, { ...input, messages: [
      ...input.messages, { role: 'assistant', content: first.message }, { role: 'user', content: 'Câu 2' },
    ] })).json();
    expect(result).toMatchObject({ action: 'update_draft', diff: { removedIds: ['b'] } });
    expect((await post(refine, { ...input, brief: { ...draft.brief, questionCount: 7 } })).status).toBe(400);
  });

  it('applies a count chip to the pending total instead of starting another clarification', async () => {
    const initial = refineInput('Chỉ giữ lại 2 câu');
    const ask = await (await post(refine, initial)).json();
    const data = await (await post(refine, { ...initial, messages: [
      ...initial.messages, { role: 'assistant', content: ask.message },
      { role: 'user', content: ask.questions[0].suggestedChips[0] },
    ] })).json();
    expect(data).toMatchObject({ action: 'update_draft', draft: { brief: { questionCount: 3 } } });
  });

  it.each(['Dễ', 'Khó', 'My house', 'Đồng ý'])('forwards a contextual reply "%s" and preserves offline provenance', async (reply) => {
    vi.stubEnv('OPENAI_API_KEY', 'fake');
    const input = refineInput('Đổi tên ải theo chủ đề', 'ai');
    vi.mocked(fetch).mockResolvedValueOnce(upstream({
      action: 'update_draft', draft: { ...draft, metadata: { ...draft.metadata, title: reply } },
    }));
    const data = await (await post(refine, { ...input, messages: [
      ...input.messages, { role: 'assistant', content: 'Thầy cô muốn chọn chủ đề hoặc độ khó nào?' },
      { role: 'user', content: reply },
    ] })).json();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(data).toMatchObject({ action: 'update_draft', draft: { source: 'offline_demo', metadata: { title: reply } } });
    expect(data.draft.resolvedProvider).toBeUndefined();
  });

  it.each([[], draft.questions.slice(0, 3), withQuestion(0, { clientId: 'replacement' }).questions,
    withQuestion(0, { prompt: '' }).questions])('rejects a truncated, substituted or invalid AI draft %#', async (...questions) => {
    vi.stubEnv('OPENAI_API_KEY', 'fake');
    vi.mocked(fetch).mockResolvedValueOnce(upstream({ action: 'update_draft', draft: { questions } }));
    const response = await post(refine, refineInput('Đổi tên ải thành My house', 'ai'));
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ code: 'DRAFT_VALIDATION_FAILED' });
  });

  it('rejects deleting a different question than requested by the teacher', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'fake');
    vi.mocked(fetch).mockResolvedValueOnce(upstream({
      action: 'update_draft', draft: { questions: draft.questions.slice(1) },
    }));
    const response = await post(refine, refineInput('Xóa câu 2', 'ai'));
    expect(response.status).toBe(422);
  });
});
