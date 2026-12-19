import { describe, expect, it } from 'vitest';
import { evaluateStageDraft } from '@/lib/ai-studio/eval-rubric';
import { validateAndRepairStageDraft } from '@/lib/ai-studio/harness';
import { orderedTokens } from '@/lib/ai-studio/question-tools';
import {
  ADVERSARIAL_SYNTHETIC_DRAFTS,
  GOLDEN_GRADE6_BENCHMARK_CASES,
  runAuthoringEvalSuite,
} from '@/server/ai/eval-runner';
import type { DraftQuestion, QuestionAuthoringBrief, StageDraft } from '@/types/ai-studio';

function buildTestDraft(
  questions: DraftQuestion[],
  briefOverrides: Partial<QuestionAuthoringBrief> = {},
): StageDraft {
  const brief: QuestionAuthoringBrief = {
    topic: 'Unit 8: Sports and Games - Past Simple and imperatives',
    rawNotes: 'Ôn từ vựng thể thao (badminton, karate, aerobics, goggles) và thì quá khứ đơn.',
    knowledgeFocus: 'mixed',
    difficultyLevel: 'medium',
    questionCount: questions.length,
    preferredTypes: ['multiple_choice', 'fill_blank', 'word_order', 'typing'],
    ...briefOverrides,
  };

  return {
    draftId: 'test-eval-draft',
    revision: 1,
    source: 'ai',
    resolvedProvider: 'gemini',
    resolvedModel: 'gemini-2.5-flash',
    metadata: {
      title: 'Đấu Trường Thể Thao Lớp 6',
      bossName: 'Chalk Golem',
      bossSprite: 'chalk-golem',
      description: 'Ôn luyện Unit 8 SGK Tiếng Anh 6 Global Success.',
    },
    brief,
    questions,
  };
}

function buildHighQualityUnit8Questions(): DraftQuestion[] {
  const sentence = 'We played badminton in the park yesterday';
  const shuffled = orderedTokens(sentence);
  return [
    {
      clientId: 'hq-1',
      type: 'multiple_choice',
      prompt: 'Yesterday, Mai ___ karate at the school sports club.',
      options: ['did', 'do', 'does', 'doing'],
      correctAnswer: 'did',
      explanationVi: 'Trạng từ “yesterday” chỉ quá khứ nên dùng quá khứ đơn với karate là “did karate”.',
      points: 100,
    },
    {
      clientId: 'hq-2',
      type: 'fill_blank',
      prompt: 'Please put on your swimming ___ before jumping into the pool.',
      options: [],
      correctAnswer: 'goggles',
      explanationVi: '“goggles” nghĩa là kính bơi, bảo vệ mắt khi bơi trong hồ.',
      points: 100,
    },
    {
      clientId: 'hq-3',
      type: 'word_order',
      prompt: 'Sắp xếp các thẻ từ thành câu đúng ở thì quá khứ đơn:',
      options: shuffled,
      wordBank: [...shuffled],
      correctAnswer: sentence,
      explanationVi: 'Câu khẳng định quá khứ đơn: S + V-ed + tân ngữ + trạng ngữ nơi chốn và thời gian.',
      points: 100,
    },
    {
      clientId: 'hq-4',
      type: 'typing',
      prompt: 'Nhập từ tiếng Anh chỉ môn thể dục nhịp điệu học trong Unit 8:',
      options: [],
      correctAnswer: 'aerobics',
      explanationVi: '“aerobics” là môn thể dục nhịp điệu thường đi với động từ “do aerobics”.',
      points: 100,
    },
  ];
}

describe('evaluateStageDraft semantic quality rubric', () => {
  it('scores a clean Grade 6 Global Success draft as Grade A/B and passes', () => {
    const draft = buildTestDraft(buildHighQualityUnit8Questions());
    const scorecard = evaluateStageDraft(draft);

    const dimensionSum = Object.values(scorecard.dimensions).reduce(
      (sum, dim) => sum + dim.score,
      0,
    );

    expect(scorecard.overallScore).toBe(dimensionSum);
    expect(scorecard.overallScore).toBeGreaterThanOrEqual(88);
    expect(['A', 'B']).toContain(scorecard.grade);
    expect(scorecard.passed).toBe(true);
    expect(scorecard.dimensions.structuralValidity.score).toBe(25);
    expect(scorecard.dimensions.antiSpoilerIntegrity.score).toBe(20);
    expect(scorecard.dimensions.distractorQuality.score).toBe(10);
    expect(scorecard.dimensions.explanationPedagogy.score).toBe(10);
  });

  it('does not falsely penalize English article "a" in Unit 11 article MCQs', () => {
    const draft = buildTestDraft(
      [
        {
          clientId: 'u11-1',
          type: 'multiple_choice',
          prompt: 'If we bring ___ reusable bag, we will reduce plastic waste.',
          options: ['a', 'an', 'the', 'some'],
          correctAnswer: 'a',
          explanationVi: 'Danh từ đếm được số ít “reusable bag” bắt đầu bằng phụ âm nên dùng mạo từ “a”.',
          points: 100,
        },
        {
          clientId: 'u11-2',
          type: 'multiple_choice',
          prompt: '___ Earth needs everyone to recycle paper and bottles.',
          options: ['The', 'A', 'An', 'Some'],
          correctAnswer: 'The',
          explanationVi: '“The” dùng trước danh từ duy nhất trong tự nhiên như “the Earth”, “the Sun”.',
          points: 100,
        },
        {
          clientId: 'u11-3',
          type: 'fill_blank',
          prompt: 'If people ___ more trees, the air will be cleaner.',
          options: [],
          correctAnswer: 'plant',
          explanationVi: 'Mệnh đề If trong câu điều kiện loại 1 chia thì hiện tại đơn (plant).',
          points: 100,
        },
      ],
      {
        topic: 'Unit 11: Our Greener World - Articles and First Conditional',
        rawNotes: 'a, an, the, recycle, reusable bag, First Conditional',
        preferredTypes: ['multiple_choice', 'fill_blank'],
      },
    );

    const scorecard = evaluateStageDraft(draft);
    expect(scorecard.dimensions.distractorQuality.score).toBe(10);
    expect(scorecard.passed).toBe(true);
  });

  it('catches fill_blank prompt spoilers and ttsText answer leakage', () => {
    const questions = buildHighQualityUnit8Questions();
    questions[1] = {
      ...questions[1],
      prompt: 'Please put on your swimming ___ (goggles) before jumping into the pool.',
      ttsText: 'Please put on your swimming goggles before jumping into the pool.',
    };

    const draft = buildTestDraft(questions);
    const scorecard = evaluateStageDraft(draft);

    expect(scorecard.passed).toBe(false);
    expect(scorecard.dimensions.antiSpoilerIntegrity.score).toBeLessThanOrEqual(8);
    expect(scorecard.findings.some((f) => f.includes('lộ đáp án'))).toBe(true);
  });

  it('flags bad MCQ distractors (trivial A/B/C placeholders, duplicates, and length outliers)', () => {
    const draft = buildTestDraft(
      [
        {
          clientId: 'bad-d1',
          type: 'multiple_choice',
          prompt: 'Which sport uses a shuttlecock?',
          options: ['A', 'B', 'C', 'badminton'],
          correctAnswer: 'badminton',
          explanationVi: 'Môn cầu lông (badminton) sử dụng vợt và quả cầu.',
          points: 100,
        },
        {
          clientId: 'bad-d2',
          type: 'multiple_choice',
          prompt: 'Yesterday Nam ___ football with his classmates.',
          options: ['played', 'played', 'play', 'plays'],
          correctAnswer: 'played',
          explanationVi: 'Có trạng từ yesterday nên chia quá khứ đơn là played.',
          points: 100,
        },
        {
          clientId: 'bad-d3',
          type: 'multiple_choice',
          prompt: 'What did Lan do at the gym?',
          options: [
            'go',
            'do',
            'be',
            'practised aerobics with her best friends all Saturday morning',
          ],
          correctAnswer: 'practised aerobics with her best friends all Saturday morning',
          explanationVi: 'Câu hỏi ở quá khứ đơn nên đáp án dùng động từ quá khứ practised.',
          points: 100,
        },
      ],
      { preferredTypes: ['multiple_choice'] },
    );

    const scorecard = evaluateStageDraft(draft);
    expect(scorecard.passed).toBe(false);
    expect(scorecard.dimensions.distractorQuality.score).toBe(0);
  });

  it('penalizes missing, placeholder, or non-Vietnamese explanations even after harness auto-fill', () => {
    const questions = buildHighQualityUnit8Questions().map((q, idx) => ({
      ...q,
      explanationVi: idx === 0 ? '' : idx === 1 ? 'ok' : 'Correct answer in past tense.',
    }));
    const rawDraft = buildTestDraft(questions);
    const rawScore = evaluateStageDraft(rawDraft);

    expect(rawScore.dimensions.explanationPedagogy.score).toBeLessThanOrEqual(2);

    const { draft: repaired, harnessReport } = validateAndRepairStageDraft(rawDraft);
    const repairedScore = evaluateStageDraft(repaired, { harnessReport });
    expect(repairedScore.dimensions.explanationPedagogy.score).toBeLessThanOrEqual(2);
  });

  it('detects unshuffled word_order tokens on raw draft and verifies harness auto-shuffles them', () => {
    const unshuffledTokens = ['We', 'played', 'badminton', 'in', 'the', 'park', 'yesterday'];
    const questions = buildHighQualityUnit8Questions();
    questions[2] = {
      ...questions[2],
      options: [...unshuffledTokens],
      wordBank: [...unshuffledTokens],
      correctAnswer: unshuffledTokens.join(' '),
    };

    const rawDraft = buildTestDraft(questions);
    const rawScorecard = evaluateStageDraft(rawDraft);
    expect(rawScorecard.dimensions.antiSpoilerIntegrity.score).toBeLessThan(20);
    expect(rawScorecard.findings.some((f) => f.includes('word_order'))).toBe(true);

    const { draft: repaired, harnessReport } = validateAndRepairStageDraft(rawDraft);
    expect(harnessReport.valid).toBe(true);
    expect((repaired.questions[2].wordBank ?? []).join(' ')).not.toBe(
      repaired.questions[2].correctAnswer,
    );
  });

  it('penalizes CEFR C2 academic complexity and >40-char typing answers', () => {
    const c2Case = ADVERSARIAL_SYNTHETIC_DRAFTS.find(
      (item) => item.defectCategory === 'cefr_c2_no_explanation',
    )!;
    const scorecard = evaluateStageDraft(c2Case.draft);

    expect(scorecard.passed).toBe(false);
    expect(scorecard.overallScore).toBeLessThan(65);
    expect(scorecard.dimensions.cefrGrade6Readability.score).toBeLessThanOrEqual(5);
    expect(scorecard.dimensions.explanationPedagogy.score).toBe(0);
  });
});

describe('runAuthoringEvalSuite end-to-end deterministic benchmark', () => {
  it('passes 12/12 Global Success 6 units, catches 4/4 adversarial cases, and verifies mocked-LLM RAG grounding', async () => {
    const report = await runAuthoringEvalSuite({ live: false });

    expect(report.curriculumUnitsAvailable).toBe(12);
    expect(report.offlineBenchmark.totalCases).toBe(GOLDEN_GRADE6_BENCHMARK_CASES.length);
    expect(report.offlineBenchmark.ragHitCount).toBe(12);
    expect(report.offlineBenchmark.ragHitRate).toBe(1);
    expect(report.offlineBenchmark.passedCount).toBe(12);
    expect(report.offlineBenchmark.meanScore).toBeGreaterThanOrEqual(85);

    expect(report.adversarialSuite.autoRepairVerified).toBe(true);
    expect(report.adversarialSuite.caughtCount).toBe(ADVERSARIAL_SYNTHETIC_DRAFTS.length);
    expect(report.adversarialSuite.catchRate).toBe(1);

    expect(report.mockPipelineSuite.groundedPromptCount).toBe(report.mockPipelineSuite.totalCases);
    expect(report.mockPipelineSuite.passedCount).toBe(report.mockPipelineSuite.totalCases);
    expect(report.mockPipelineSuite.meanScore).toBeGreaterThanOrEqual(85);

    expect(report.overallPassed).toBe(true);
    expect(report.markdownReport).toContain('12-Unit Curriculum RAG + Offline Grounded Benchmark');
    expect(report.markdownReport).toContain('Adversarial Harness Catch-Rate Suite');
    expect(report.markdownReport).toContain('Mocked-LLM Full Authoring Pipeline Eval');
  });

  it('records SKIPPED_NO_API_KEY cleanly when live mode runs without API keys', async () => {
    const savedEnv = {
      GEMINI_API_KEY: process.env.GEMINI_API_KEY,
      OPENAI_API_KEY: process.env.OPENAI_API_KEY,
      OPENAI_BASE_URL: process.env.OPENAI_BASE_URL,
      DATABASE_URL: process.env.DATABASE_URL,
    };

    try {
      delete process.env.GEMINI_API_KEY;
      delete process.env.OPENAI_API_KEY;
      delete process.env.OPENAI_BASE_URL;
      delete process.env.DATABASE_URL;

      const graceful = await runAuthoringEvalSuite({ live: true, requireLive: false });
      expect(graceful.liveSuite.status).toBe('SKIPPED_NO_API_KEY');
      expect(graceful.liveSuite.message).toContain('GEMINI_API_KEY');
      expect(graceful.liveSuite.message).toContain('/teacher -> Cài đặt');
      expect(graceful.overallPassed).toBe(true);

      const strict = await runAuthoringEvalSuite({ live: true, requireLive: true });
      expect(strict.liveSuite.status).toBe('SKIPPED_NO_API_KEY');
      expect(strict.overallPassed).toBe(false);
    } finally {
      for (const [key, value] of Object.entries(savedEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
