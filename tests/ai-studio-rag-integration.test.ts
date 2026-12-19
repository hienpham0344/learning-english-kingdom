import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as draftPost } from '@/app/api/teacher/ai-generate/draft/route';
import { POST as refinePost } from '@/app/api/teacher/ai-generate/refine/route';
import { GLOBAL_SUCCESS_6_UNITS, type CurriculumBankExample } from '@/lib/curriculum';
import { validateAndRepairStageDraft } from '@/lib/ai-studio/harness';
import { editableDraftSchema, stageDraftSchema } from '@/lib/ai-studio/schemas';
import {
  initialStudio,
  receiveGeneration,
  receiveRefinement,
  restoreStudio,
  undoStudio,
} from '@/lib/ai-studio/studio-state';
import type { ResolvedAiConfig } from '@/server/ai/config';
import { resolveStudioCurriculumRag, sanitizeBankExamples } from '@/server/ai/curriculum-db-rag';
import { LlmHttpError, withLlmRetry } from '@/server/ai/llm-retry';
import { generateStageQuestionsHardened } from '@/server/ai/stage-harness';
import { refineStudioDraft } from '@/server/ai/studio-coauthor';
import {
  generateStudioDraft,
  resetStudioAuthoringLimitsForTests,
} from '@/server/ai/studio-draft';
import * as bootstrap from '@/server/db/bootstrap';
import { StudioError } from '@/server/http/ai-studio';
import { mapSettingsRow } from '@/server/modules/settings/mapper';
import * as settings from '@/server/modules/settings/service';
import type { StageDraft } from '@/types/ai-studio';

const fakeOpenAiConfig: ResolvedAiConfig = {
  provider: 'openai',
  apiKey: 'sk-test-key',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  npcName: 'Cô Giáo AI',
};

function openAiJsonResponse(payload: unknown, status = 200) {
  return Response.json(
    { choices: [{ message: { content: JSON.stringify(payload) } }] },
    { status },
  );
}

describe('AI Studio Curriculum + DB RAG Integration & Harness Hardening', () => {
  beforeEach(() => {
    resetStudioAuthoringLimitsForTests();
    vi.stubEnv('DATABASE_URL', 'test-only');
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('OPENAI_API_KEY', '');
    vi.stubEnv('OPENAI_BASE_URL', '');
    vi.spyOn(settings, 'getKingdomSettings').mockResolvedValue(
      mapSettingsRow({
        teacher_pin: 'test-pin',
        ai_provider: 'openai',
      }),
    );
    vi.spyOn(bootstrap, 'ensureSchemaAndSeed').mockResolvedValue(undefined);
  });

  afterEach(() => {
    resetStudioAuthoringLimitsForTests();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  describe('resolveStudioCurriculumRag & DB few-shot retrieval', () => {
    it('enriches SGK retrieval with sanitized, deduplicated DB bank examples via fetchBankExamples seam', async () => {
      const fetchBankExamples = vi.fn(async (): Promise<CurriculumBankExample[]> => [
        {
          type: 'multiple_choice',
          prompt: 'Last Sunday, Nam ___ football with his friends.\u0007 <script>',
          correctAnswer: 'played',
        },
        {
          type: 'multiple_choice',
          prompt: '  last sunday, nam ___ football with his friends. <script> ',
          correctAnswer: 'played',
        },
        {
          type: 'fill_blank',
          prompt: '___ go swimming in the deep pool alone!',
          correctAnswer: "Don't",
        },
      ]);

      const rag = await resolveStudioCurriculumRag(
        {
          topic: 'Unit 8: Sports and Games',
          knowledgeFocus: 'grammar',
          difficultyLevel: 'easy',
          questionCount: 6,
          preferredTypes: ['multiple_choice', 'fill_blank'],
        },
        { fetchBankExamples },
      );

      expect(fetchBankExamples).toHaveBeenCalledTimes(1);
      expect(rag.grounding.textbook).toBe('Global Success 6');
      expect(rag.grounding.matchedUnits[0]?.unitNumber).toBe(8);
      expect(rag.dbExamples).toHaveLength(2);
      expect(rag.grounding.dbExampleCount).toBe(2);
      expect(rag.dbExamples[0]?.prompt).not.toContain('<script>');
      expect(rag.dbExamples[0]?.prompt).not.toContain('\u0007');
      expect(rag.promptBlock).toContain('Unit 8');
    });

    it('falls back cleanly to SGK-only grounding when DB query throws or times out', async () => {
      const failingRag = await resolveStudioCurriculumRag(
        {
          topic: 'Unit 11: Our Greener World',
          questionCount: 5,
        },
        {
          fetchBankExamples: async () => {
            throw new Error('DB connection refused');
          },
        },
      );
      expect(failingRag.grounding.matchedUnits[0]?.unitNumber).toBe(11);
      expect(failingRag.grounding.dbExampleCount).toBe(0);

      const slowRag = await resolveStudioCurriculumRag(
        {
          topic: 'Unit 12: Robots',
          questionCount: 5,
        },
        {
          timeoutMs: 60,
          fetchBankExamples: () =>
            new Promise<CurriculumBankExample[]>((resolve) => {
              setTimeout(
                () => resolve([{ type: 'typing', prompt: 'A robot can ___', correctAnswer: 'work' }]),
                400,
              );
            }),
        },
      );
      expect(slowRag.grounding.matchedUnits[0]?.unitNumber).toBe(12);
      expect(slowRag.grounding.dbExampleCount).toBe(0);
    });

    it('sanitizes malformed bank rows and caps output to 4 items', () => {
      const cleaned = sanitizeBankExamples([
        null,
        { type: 'invalid_kind', prompt: 'Bad', correctAnswer: 'x' },
        { type: 'typing', prompt: '   ', correctAnswer: 'school' },
        ...Array.from({ length: 7 }, (_, i) => ({
          type: 'typing' as const,
          prompt: `Translate word #${i} into English`,
          correctAnswer: `word${i}`,
        })),
      ]);
      expect(cleaned).toHaveLength(4);
    });
  });

  describe('withLlmRetry transient backoff vs fast-fail policy', () => {
    it('recovers from transient 429 and 503 errors honoring Retry-After capped at <= 5000ms', async () => {
      const sleeps: number[] = [];
      let calls = 0;
      const value = await withLlmRetry(
        async (attempt) => {
          calls++;
          if (attempt === 1) {
            throw new LlmHttpError('openai', 429, new Headers({ 'Retry-After': '2' }));
          }
          if (attempt === 2) {
            throw new LlmHttpError('openai', 503, new Headers({ 'Retry-After': '60' }));
          }
          return 'ok-after-retries';
        },
        {
          baseDelayMs: 200,
          randomImpl: () => 0.1,
          sleepImpl: async (ms) => {
            sleeps.push(ms);
          },
        },
      );

      expect(value).toBe('ok-after-retries');
      expect(calls).toBe(3);
      expect(sleeps).toEqual([2000, 5000]);
    });

    it('retries transient network errors (ECONNRESET / fetch failed) up to 3 total attempts', async () => {
      let calls = 0;
      await expect(
        withLlmRetry(
          async () => {
            calls++;
            const err = new TypeError('fetch failed');
            (err as Error & { cause?: unknown }).cause = { code: 'ECONNRESET' };
            throw err;
          },
          { sleepImpl: async () => {} },
        ),
      ).rejects.toThrow('fetch failed');
      expect(calls).toBe(3);
    });

    it.each([
      ['HTTP 400', new LlmHttpError('openai', 400)],
      ['HTTP 401', new LlmHttpError('openai', 401)],
      ['HTTP 403', new LlmHttpError('gemini', 403)],
      ['LLM_NOT_CONFIGURED', new StudioError(503, 'LLM_NOT_CONFIGURED', 'Missing key')],
      ['LLM_CONFIG_INVALID', new StudioError(400, 'LLM_CONFIG_INVALID', 'Bad URL')],
      ['LLM_AUTH_FAILED', new StudioError(502, 'LLM_AUTH_FAILED', 'Bad key')],
    ])('fast-fails without retrying on non-transient %s', async (_label, error) => {
      let calls = 0;
      await expect(
        withLlmRetry(
          async () => {
            calls++;
            throw error;
          },
          { sleepImpl: async () => {} },
        ),
      ).rejects.toBe(error);
      expect(calls).toBe(1);
    });

    it('stops immediately when caller AbortSignal is aborted', async () => {
      const controller = new AbortController();
      let calls = 0;
      await expect(
        withLlmRetry(
          async () => {
            calls++;
            controller.abort(new Error('user cancelled'));
            throw new LlmHttpError('openai', 503);
          },
          { signal: controller.signal, sleepImpl: async () => {} },
        ),
      ).rejects.toThrow('user cancelled');
      expect(calls).toBe(1);
    });
  });

  describe('generateStudioDraft & refineStudioDraft RAG grounding + LLM retry integration', () => {
    it('attaches curriculumGrounding when returning clarification_needed', async () => {
      const result = await generateStudioDraft({
        mode: 'offline_demo',
        brief: {
          topic: 'Unit 8: Sports and Games',
          questionCount: 6,
        },
      });

      expect(result.status).toBe('clarification_needed');
      if (result.status !== 'clarification_needed') {
        throw new Error('Expected clarification_needed');
      }
      expect(result.curriculumGrounding?.textbook).toBe('Global Success 6');
      expect(result.curriculumGrounding?.matchedUnits[0]?.unitNumber).toBe(8);
    });

    it('injects SGK + DB few-shot promptBlock into AI draft generation, recovers from 429, and attaches curriculumGrounding + SGK bossSuggestion metadata', async () => {
      let providerCalls = 0;
      let capturedUserPrompt = '';

      const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        providerCalls++;
        const body = JSON.parse(String(init?.body ?? '{}'));
        capturedUserPrompt = body.messages?.[1]?.content ?? '';
        if (providerCalls === 1) {
          return new Response('rate limit', {
            status: 429,
            headers: { 'Retry-After': '1' },
          });
        }
        return openAiJsonResponse({
          questions: [
            {
              clientId: 'q1',
              type: 'multiple_choice',
              prompt: 'Yesterday, Mai ___ badminton at the sports centre.',
              options: ['played', 'plays', 'playing', 'play'],
              correctAnswer: 'played',
              explanationVi: 'Có trạng từ Yesterday nên động từ chia ở thì quá khứ đơn: played.',
            },
            {
              clientId: 'q2',
              type: 'fill_blank',
              prompt: '___ talk loudly during the chess match.',
              options: [],
              correctAnswer: "Don't",
              explanationVi: 'Câu mệnh lệnh phủ định bắt đầu bằng Don’t + V nguyên mẫu.',
            },
            {
              clientId: 'q3',
              type: 'word_order',
              prompt: 'Sắp xếp các từ thành câu đúng về thể thao:',
              options: ['did', 'karate', 'last', 'Saturday', 'We'],
              correctAnswer: 'We did karate last Saturday',
              explanationVi: 'Đi với môn võ karate ta dùng động từ do -> quá khứ là did.',
            },
          ],
        });
      });

      const result = await generateStudioDraft(
        {
          mode: 'ai',
          brief: {
            topic: 'Unit 8: Sports and Games',
            knowledgeFocus: 'mixed',
            difficultyLevel: 'easy',
            questionCount: 3,
            preferredTypes: ['multiple_choice', 'fill_blank', 'word_order'],
          },
        },
        {
          resolveConfig: async () => fakeOpenAiConfig,
          fetchImpl: fetchMock as unknown as typeof fetch,
          retryOptions: { sleepImpl: async () => {} },
          fetchBankExamples: async () => [
            {
              type: 'multiple_choice',
              prompt: 'Pelé ___ born in 1940 in Brazil.',
              correctAnswer: 'was',
            },
          ],
        },
      );

      expect(providerCalls).toBe(2);
      expect(result.status).toBe('draft_ready');
      if (result.status !== 'draft_ready') throw new Error('Expected draft_ready');

      const parsedPrompt = JSON.parse(capturedUserPrompt);
      expect(parsedPrompt.curriculumRag).toContain('GLOBAL SUCCESS');
      expect(parsedPrompt.curriculumRag).toContain('Unit 8');
      expect(parsedPrompt.curriculumRag).toContain('Pelé');

      expect(result.draft.curriculumGrounding?.matchedUnits[0]?.unitNumber).toBe(8);
      expect(result.draft.curriculumGrounding?.dbExampleCount).toBe(1);
      const unit8 = GLOBAL_SUCCESS_6_UNITS.find((u) => u.unitNumber === 8)!;
      expect(result.draft.metadata.bossName).toBe(unit8.bossSuggestion.bossName);
      expect(result.draft.metadata.title).toBe(unit8.bossSuggestion.stageTitleVi);
      expect(result.harnessReport.valid).toBe(true);
    });

    it('fast-fails on 401 in generateStudioDraft without retrying', async () => {
      const fetchMock = vi.fn(async () => new Response('unauthorized', { status: 401 }));
      await expect(
        generateStudioDraft(
          {
            mode: 'ai',
            brief: {
              topic: 'Unit 1: My New School',
              knowledgeFocus: 'vocabulary',
              difficultyLevel: 'easy',
              questionCount: 3,
              preferredTypes: ['multiple_choice'],
            },
          },
          {
            resolveConfig: async () => fakeOpenAiConfig,
            fetchImpl: fetchMock as unknown as typeof fetch,
            includeDbExamples: false,
            retryOptions: { sleepImpl: async () => {} },
          },
        ),
      ).rejects.toMatchObject({
        status: 502,
        code: 'LLM_AUTH_FAILED',
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('injects curriculumRag into refineStudioDraft, retries transient 503, and preserves curriculumGrounding', async () => {
      const initial = await generateStudioDraft(
        {
          mode: 'offline_demo',
          brief: {
            topic: 'Unit 4: My Neighbourhood',
            knowledgeFocus: 'grammar',
            difficultyLevel: 'easy',
            questionCount: 3,
            preferredTypes: ['multiple_choice'],
          },
        },
        { includeDbExamples: false },
      );
      if (initial.status !== 'draft_ready') throw new Error('Expected draft_ready');

      let calls = 0;
      let capturedRefinePrompt = '';
      const updatedQuestions = initial.draft.questions.map((q, idx) =>
        idx === 0
          ? {
              ...q,
              explanationVi:
                'Tính từ ngắn thêm đuôi -er + than trong cấu trúc so sánh hơn lớp 6.',
            }
          : q,
      );

      const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        calls++;
        const body = JSON.parse(String(init?.body ?? '{}'));
        capturedRefinePrompt = body.messages?.[1]?.content ?? '';
        if (calls === 1) {
          return new Response('overloaded', { status: 503 });
        }
        return openAiJsonResponse({
          action: 'update_draft',
          message: 'Đã làm rõ lời giải câu 1 theo ngữ pháp Unit 4.',
          draft: {
            metadata: initial.draft.metadata,
            questions: updatedQuestions,
          },
        });
      });

      const refined = await refineStudioDraft(
        {
          mode: 'ai',
          draft: initial.draft,
          baseRevision: initial.draft.revision,
          messages: [{ role: 'user', content: 'Hãy viết lời giải chi tiết hơn cho câu số 1' }],
        },
        {
          resolveConfig: async () => fakeOpenAiConfig,
          fetchImpl: fetchMock as unknown as typeof fetch,
          retryOptions: { sleepImpl: async () => {} },
          fetchBankExamples: async () => [
            {
              type: 'multiple_choice',
              prompt: 'This street is ___ than that street.',
              correctAnswer: 'wider',
            },
          ],
        },
      );

      expect(calls).toBe(2);
      expect(refined.action).toBe('update_draft');
      if (refined.action !== 'update_draft') throw new Error('Expected update_draft');

      const parsedRefinePrompt = JSON.parse(capturedRefinePrompt);
      expect(parsedRefinePrompt.curriculumRag).toContain('Unit 4');
      expect(parsedRefinePrompt.curriculumRag).toContain('wider');
      expect(refined.draft.curriculumGrounding).toEqual(initial.draft.curriculumGrounding);
      expect(refined.draft.revision).toBe(2);
    });
  });

  describe('offline_demo Global Success 6 Units 1–12 generation & schema/state preservation', () => {
    it.each(GLOBAL_SUCCESS_6_UNITS)(
      'generates authentic, spoiler-free SGK questions for Unit $unitNumber ($titleEn)',
      async (unit) => {
        const result = await generateStudioDraft(
          {
            mode: 'offline_demo',
            brief: {
              topic: `Unit ${unit.unitNumber}: ${unit.titleEn}`,
              knowledgeFocus: 'mixed',
              difficultyLevel: 'easy',
              questionCount: 8,
              preferredTypes: ['multiple_choice', 'fill_blank', 'word_order', 'typing'],
            },
          },
          { includeDbExamples: false },
        );

        expect(result.status).toBe('draft_ready');
        if (result.status !== 'draft_ready') throw new Error('Expected draft_ready');

        expect(result.draft.questions).toHaveLength(8);
        expect(result.harnessReport.valid).toBe(true);
        expect(result.harnessReport.invalidCount).toBe(0);
        expect(result.draft.curriculumGrounding?.matchedUnits[0]?.unitId).toBe(unit.id);
        expect(result.draft.metadata.bossName).toBe(unit.bossSuggestion.bossName);

        const rechecked = validateAndRepairStageDraft(result.draft);
        expect(rechecked.harnessReport.valid).toBe(true);
        expect(rechecked.harnessReport.invalidCount).toBe(0);

        // Verify schemas & StudioState round-trip (validate / sessionStorage / undo)
        const parsedStrict = stageDraftSchema.parse(result.draft);
        expect(parsedStrict.curriculumGrounding?.matchedUnits[0]?.unitId).toBe(unit.id);
        const parsedEditable = editableDraftSchema.parse(result.draft);
        expect(parsedEditable.curriculumGrounding?.matchedUnits[0]?.unitId).toBe(unit.id);
      },
    );

    it('preserves curriculumGrounding across StudioState lifecycle and legacy payloads omitting it', () => {
      const start = initialStudio();
      expect(start.curriculumGrounding).toBeNull();

      const sampleGrounding = {
        textbook: 'Global Success 6' as const,
        matchedUnits: [
          {
            unitId: 'gs6-u6',
            unitNumber: 6,
            semester: 1 as const,
            titleEn: 'Our Tet Holiday',
            titleVi: 'Tết của chúng ta',
            score: 0.94,
            matchedKeywords: ['tet', 'peach blossom'],
            matchedGrammarVis: ['Lời khuyên với should / shouldn’t'],
            sampleVocabulary: ['celebrate', 'decorate', 'fireworks'],
          },
        ],
        matchedVocabulary: ['celebrate', 'decorate', 'fireworks'],
        matchedGrammarPoints: ['should / shouldn’t'],
        dbExampleCount: 2,
        summaryVi: 'Đối chiếu SGK Global Success 6 · Unit 6: Our Tet Holiday',
      };

      const clarified = receiveGeneration(start, {
        status: 'clarification_needed',
        normalizedBrief: { topic: 'Unit 6 Tet', questionCount: 4 },
        curriculumGrounding: sampleGrounding,
        questions: [
          {
            id: 'knowledgeFocus',
            slot: 'knowledgeFocus',
            promptVi: 'Chọn trọng tâm?',
            reasonVi: 'Thiếu trọng tâm.',
            suggestedChips: ['Tổng hợp'],
            allowCustom: true,
          },
        ],
      });
      expect(clarified.curriculumGrounding).toEqual(sampleGrounding);

      const sampleDraft: StageDraft = {
        draftId: 'draft-u6',
        revision: 1,
        source: 'offline_demo',
        metadata: {
          title: 'Ải Tết',
          bossName: 'Lân Sư Rồng',
          bossSprite: 'royal-boss',
          description: 'Unit 6',
        },
        brief: {
          topic: 'Unit 6: Our Tet Holiday',
          knowledgeFocus: 'vocabulary',
          difficultyLevel: 'easy',
          questionCount: 3,
          preferredTypes: ['typing'],
        },
        questions: [
          {
            clientId: '1',
            type: 'typing',
            prompt: 'Viết tiếng Anh cho "pháo hoa":',
            options: [],
            correctAnswer: 'fireworks',
            explanationVi: 'Fireworks có nghĩa là pháo hoa dịp Tết.',
          },
          {
            clientId: '2',
            type: 'typing',
            prompt: 'Viết tiếng Anh cho "trang trí":',
            options: [],
            correctAnswer: 'decorate',
            explanationVi: 'Decorate có nghĩa là trang trí nhà cửa.',
          },
          {
            clientId: '3',
            type: 'typing',
            prompt: 'Viết tiếng Anh cho "ăn mừng":',
            options: [],
            correctAnswer: 'celebrate',
            explanationVi: 'Celebrate có nghĩa là tổ chức, ăn mừng.',
          },
        ],
        curriculumGrounding: sampleGrounding,
      };

      const { harnessReport } = validateAndRepairStageDraft(sampleDraft);
      const ready = receiveGeneration(clarified, {
        status: 'draft_ready',
        draft: sampleDraft,
        harnessReport,
      });
      expect(ready.curriculumGrounding).toEqual(sampleGrounding);

      const refinedDraft: StageDraft = {
        ...sampleDraft,
        revision: 2,
        metadata: { ...sampleDraft.metadata, title: 'Ải Tết Nguyên Đán' },
      };
      const refined = receiveRefinement(ready, 'Đổi tên ải', {
        action: 'update_draft',
        message: 'Đã đổi tên ải.',
        draft: refinedDraft,
        diff: { addedIds: [], updatedIds: [], removedIds: [], summaryVi: 'Đã cập nhật thông tin ải.' },
        harnessReport,
      });
      expect(refined.curriculumGrounding).toEqual(sampleGrounding);

      const restored = restoreStudio(JSON.stringify(refined));
      expect(restored.curriculumGrounding).toEqual(sampleGrounding);

      const undone = undoStudio(restored);
      expect(undone.curriculumGrounding).toEqual(sampleGrounding);
    });
  });

  describe('stage-harness partial fallback padding & authoring route rate limits', () => {
    it('notes partialFallbackCount and warnings when AI output is padded from fallback bank', async () => {
      const partial = await generateStageQuestionsHardened(
        {
          topic: 'My New School',
          stageTitle: 'Unit 1',
          monsterName: 'Slime',
          monsterSprite: 'friendly-slime',
          questionCount: 4,
          questionTypes: ['fill_blank'],
        },
        {
          configOverride: fakeOpenAiConfig,
          fetchImpl: (async () =>
            openAiJsonResponse({
              questions: [
                {
                  questionType: 'fill_blank',
                  prompt: 'Students borrow books from the school ___.',
                  correctAnswer: 'library',
                  explanationVi: 'Thư viện trường học là library.',
                },
              ],
            })) as unknown as typeof fetch,
        },
      );

      expect(partial.source).toBe('ai');
      expect(partial.questions).toHaveLength(4);
      expect(partial.partialFallbackCount).toBe(3);
      expect(partial.warnings?.[0]).toContain('3/4');
    });

    it('enforces 20 requests / 60s per client IP independently on draft and refine routes', async () => {
      const validDraftBody = {
        mode: 'offline_demo',
        brief: {
          topic: 'Unit 1: My New School',
          knowledgeFocus: 'vocabulary',
          difficultyLevel: 'easy',
          questionCount: 3,
          preferredTypes: ['multiple_choice'],
        },
      };

      const makeDraftReq = (ip: string) =>
        new NextRequest('http://localhost/api/teacher/ai-generate/draft', {
          method: 'POST',
          headers: {
            'x-teacher-pin': 'test-pin',
            'x-forwarded-for': ip,
          },
          body: JSON.stringify(validDraftBody),
        });

      for (let i = 0; i < 20; i++) {
        const res = await draftPost(makeDraftReq('203.0.113.10'));
        expect(res.status).toBe(200);
      }

      const blocked = await draftPost(makeDraftReq('203.0.113.10'));
      expect(blocked.status).toBe(429);
      expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThan(0);

      // Different IP is unaffected
      const otherIp = await draftPost(makeDraftReq('203.0.113.11'));
      expect(otherIp.status).toBe(200);

      // Refine route has an independent bucket for the first IP
      const generated = await otherIp.json();
      const refineRes = await refinePost(
        new NextRequest('http://localhost/api/teacher/ai-generate/refine', {
          method: 'POST',
          headers: {
            'x-teacher-pin': 'test-pin',
            'x-forwarded-for': '203.0.113.10',
          },
          body: JSON.stringify({
            mode: 'offline_demo',
            draft: generated.draft,
            baseRevision: 1,
            messages: [{ role: 'user', content: 'Đổi tên ải thành Ải Trường Mới' }],
          }),
        }),
      );
      expect(refineRes.status).toBe(200);
    });
  });
});
