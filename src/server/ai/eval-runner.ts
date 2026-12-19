import { randomUUID } from 'node:crypto';
import {
  buildCurriculumOfflineQuestions,
  GLOBAL_SUCCESS_6_UNITS,
  retrieveCurriculumContext,
} from '@/lib/curriculum';
import { evaluateStageDraft, type StageEvalScorecard } from '@/lib/ai-studio/eval-rubric';
import { validateAndRepairStageDraft } from '@/lib/ai-studio/harness';
import { orderedTokens } from '@/lib/ai-studio/question-tools';
import { hasDatabase } from '@/server/config/env';
import type {
  AiProviderPreflight,
  DraftQuestion,
  QuestionAuthoringBrief,
  StageDraft,
} from '@/types/ai-studio';
import { resolveAiSettings, type ResolvedAiConfig } from './config';
import { studioCompletion, testAiConnection } from './connection-test';
import { generateStudioDraft } from './studio-draft';

export interface GoldenBenchmarkCase {
  id: string;
  expectedUnitId: string;
  expectedUnitNumber: number;
  semester: 1 | 2;
  label: string;
  brief: QuestionAuthoringBrief;
}

export interface AdversarialBenchmarkCase {
  id: string;
  label: string;
  defectCategory: 'spoiler_leak' | 'unshuffled_word_order' | 'cefr_c2_no_explanation' | 'bad_distractors';
  expectedAutoRepair?: boolean;
  draft: StageDraft;
}

export interface AuthoringEvalOptions {
  live?: boolean;
  requireLive?: boolean;
  maxLiveCases?: number;
  json?: boolean;
}

export interface UnitBenchmarkResult {
  caseId: string;
  label: string;
  expectedUnitId: string;
  matchedUnitId: string | null;
  ragHit: boolean;
  questionCount: number;
  autoRepairedCount: number;
  scorecard: StageEvalScorecard;
}

export interface AdversarialEvalResult {
  caseId: string;
  label: string;
  defectCategory: AdversarialBenchmarkCase['defectCategory'];
  rawHarnessValid: boolean;
  repairedCount: number;
  caughtBelowThreshold: boolean;
  scorecard: StageEvalScorecard;
}

export interface MockPipelineCaseResult {
  caseId: string;
  label: string;
  expectedUnitId: string;
  groundingUnitId: string | null;
  promptGroundedWithRag: boolean;
  autoRepairedCount: number;
  scorecard: StageEvalScorecard;
}

export interface LiveEvalCaseResult {
  caseId: string;
  label: string;
  latencyMs: number;
  autoRepairedCount: number;
  resolvedProvider: string | null;
  resolvedModel: string | null;
  scorecard: StageEvalScorecard;
  error?: string;
}

export type LiveEvalStatus =
  | 'NOT_REQUESTED'
  | 'SKIPPED_NO_API_KEY'
  | 'CONNECTION_FAILED'
  | 'COMPLETED';

export interface AuthoringEvalSuiteReport {
  timestamp: string;
  overallPassed: boolean;
  curriculumUnitsAvailable: number;
  offlineBenchmark: {
    totalCases: number;
    ragHitCount: number;
    ragHitRate: number;
    passedCount: number;
    passRate: number;
    meanScore: number;
    minScore: number;
    suitePassed: boolean;
    cases: UnitBenchmarkResult[];
  };
  adversarialSuite: {
    totalCases: number;
    caughtCount: number;
    catchRate: number;
    autoRepairVerified: boolean;
    autoRepairNotes: string[];
    suitePassed: boolean;
    cases: AdversarialEvalResult[];
  };
  mockPipelineSuite: {
    totalCases: number;
    groundedPromptCount: number;
    passedCount: number;
    meanScore: number;
    suitePassed: boolean;
    cases: MockPipelineCaseResult[];
  };
  liveSuite: {
    requested: boolean;
    requireLive: boolean;
    status: LiveEvalStatus;
    message: string;
    preflight?: AiProviderPreflight;
    connectionLatencyMs?: number;
    passedCount: number;
    totalCases: number;
    meanScore: number;
    suitePassed: boolean;
    cases: LiveEvalCaseResult[];
  };
  markdownReport: string;
}

export const GOLDEN_GRADE6_BENCHMARK_CASES: readonly GoldenBenchmarkCase[] = [
  {
    id: 'gs6-bench-u1',
    expectedUnitId: 'gs6-u1',
    expectedUnitNumber: 1,
    semester: 1,
    label: 'Unit 1 · My New School (Mixed: Present Simple & School Things)',
    brief: {
      topic: 'Unit 1: My New School - Present Simple and adverbs of frequency',
      rawNotes:
        'Ôn từ vựng đồ dùng học tập, môn học (boarding school, uniform, calculator, compass) và thì hiện tại đơn với always, usually, often.',
      knowledgeFocus: 'mixed',
      difficultyLevel: 'easy',
      questionCount: 6,
      preferredTypes: ['multiple_choice', 'fill_blank'],
      allowVocabularyExpansion: true,
    },
  },
  {
    id: 'gs6-bench-u2',
    expectedUnitId: 'gs6-u2',
    expectedUnitNumber: 2,
    semester: 1,
    label: 'Unit 2 · My House (Grammar: Possessive Case & Prepositions)',
    brief: {
      topic: 'Unit 2: My House - Possessive case and prepositions of place',
      rawNotes:
        'Luyện sở hữu cách (\'s) và giới từ chỉ vị trí (in, on, under, next to, behind, between, in front of) gắn với các phòng trong nhà.',
      knowledgeFocus: 'grammar',
      difficultyLevel: 'easy',
      questionCount: 6,
      preferredTypes: ['multiple_choice', 'word_order'],
      allowVocabularyExpansion: true,
    },
  },
  {
    id: 'gs6-bench-u3',
    expectedUnitId: 'gs6-u3',
    expectedUnitNumber: 3,
    semester: 1,
    label: 'Unit 3 · My Friends (Vocabulary: Personality & Present Continuous)',
    brief: {
      topic: 'Unit 3: My Friends - Appearance, personality and Present Continuous',
      rawNotes:
        'Từ vựng miêu tả ngoại hình và tính cách bạn bè (friendly, creative, confident, hard-working, funny, caring) và thì hiện tại tiếp diễn.',
      knowledgeFocus: 'vocabulary',
      difficultyLevel: 'easy',
      questionCount: 6,
      preferredTypes: ['multiple_choice', 'typing'],
      allowVocabularyExpansion: true,
    },
  },
  {
    id: 'gs6-bench-u4',
    expectedUnitId: 'gs6-u4',
    expectedUnitNumber: 4,
    semester: 1,
    label: 'Unit 4 · My Neighbourhood (Grammar: Comparative Adjectives)',
    brief: {
      topic: 'Unit 4: My Neighbourhood - Comparative adjectives and directions',
      rawNotes:
        'So sánh hơn của tính từ ngắn và tính từ dài (noisier, quieter, more modern, more peaceful) và chỉ đường tới cathedral, square, railway station.',
      knowledgeFocus: 'grammar',
      difficultyLevel: 'medium',
      questionCount: 6,
      preferredTypes: ['multiple_choice', 'fill_blank', 'word_order'],
      allowVocabularyExpansion: true,
    },
  },
  {
    id: 'gs6-bench-u5',
    expectedUnitId: 'gs6-u5',
    expectedUnitNumber: 5,
    semester: 1,
    label: 'Unit 5 · Natural Wonders of Viet Nam (Mixed: Countable & Must)',
    brief: {
      topic: 'Unit 5: Natural Wonders of Viet Nam - Countable/uncountable nouns and must/mustn\'t',
      rawNotes:
        'Danh từ đếm được/không đếm được và động từ khuyết thiếu must / mustn\'t khi đi du lịch khám phá cave, waterfall, island, desert, backpack, suncream.',
      knowledgeFocus: 'mixed',
      difficultyLevel: 'medium',
      questionCount: 6,
      preferredTypes: ['multiple_choice', 'fill_blank'],
      allowVocabularyExpansion: true,
    },
  },
  {
    id: 'gs6-bench-u6',
    expectedUnitId: 'gs6-u6',
    expectedUnitNumber: 6,
    semester: 1,
    label: 'Unit 6 · Our Tet Holiday (Communication: Should/Shouldn\'t & Wishes)',
    brief: {
      topic: 'Unit 6: Our Tet Holiday - should/shouldn\'t, some/any and New Year wishes',
      rawNotes:
        'Giao tiếp chúc Tết, lời khuyên should / shouldn\'t và lượng từ some / any dịp Tết Nguyên Đán (lucky money, peach blossom, fireworks, decorate).',
      knowledgeFocus: 'communication',
      difficultyLevel: 'easy',
      questionCount: 6,
      preferredTypes: ['multiple_choice', 'word_order'],
      allowVocabularyExpansion: true,
    },
  },
  {
    id: 'gs6-bench-u7',
    expectedUnitId: 'gs6-u7',
    expectedUnitNumber: 7,
    semester: 2,
    label: 'Unit 7 · Television (Grammar: Wh-questions & Conjunctions)',
    brief: {
      topic: 'Unit 7: Television - Wh-questions and conjunctions and, but, so',
      rawNotes:
        'Từ để hỏi Wh-questions (What, Where, When, Why, How often) và liên từ and / but / so chủ đề chương trình truyền hình, channel, animated film, comedy.',
      knowledgeFocus: 'grammar',
      difficultyLevel: 'easy',
      questionCount: 6,
      preferredTypes: ['multiple_choice', 'fill_blank'],
      allowVocabularyExpansion: true,
    },
  },
  {
    id: 'gs6-bench-u8',
    expectedUnitId: 'gs6-u8',
    expectedUnitNumber: 8,
    semester: 2,
    label: 'Unit 8 · Sports and Games (Grammar: Past Simple & Imperatives)',
    brief: {
      topic: 'Unit 8: Sports and Games - Past Simple and imperatives',
      rawNotes:
        'Thì quá khứ đơn (played, went, won, did, watched) và câu mệnh lệnh trong thể thao (karate, aerobics, badminton, goggles, marathon).',
      knowledgeFocus: 'grammar',
      difficultyLevel: 'medium',
      questionCount: 6,
      preferredTypes: ['multiple_choice', 'fill_blank', 'word_order'],
      allowVocabularyExpansion: true,
    },
  },
  {
    id: 'gs6-bench-u9',
    expectedUnitId: 'gs6-u9',
    expectedUnitNumber: 9,
    semester: 2,
    label: 'Unit 9 · Cities of the World (Mixed: Possessive Pronouns & What)',
    brief: {
      topic: 'Unit 9: Cities of the World - Possessive adjectives, possessive pronouns and What exclamations',
      rawNotes:
        'Phân biệt tính từ sở hữu và đại từ sở hữu (mine, yours, ours, theirs, hers, his), câu cảm thán với What và từ vựng landmark, postcard, floating market, palace.',
      knowledgeFocus: 'mixed',
      difficultyLevel: 'medium',
      questionCount: 6,
      preferredTypes: ['multiple_choice', 'typing'],
      allowVocabularyExpansion: true,
    },
  },
  {
    id: 'gs6-bench-u10',
    expectedUnitId: 'gs6-u10',
    expectedUnitNumber: 10,
    semester: 2,
    label: 'Unit 10 · Our Houses in the Future (Vocabulary: Appliances & Will/Might)',
    brief: {
      topic: 'Unit 10: Our Houses in the Future - Future appliances, will and might',
      rawNotes:
        'Từ vựng thiết bị nhà tương lai (smart TV, wireless, solar energy, automatic dishwasher, robot) kết hợp will và might.',
      knowledgeFocus: 'vocabulary',
      difficultyLevel: 'medium',
      questionCount: 6,
      preferredTypes: ['multiple_choice', 'fill_blank', 'typing'],
      allowVocabularyExpansion: true,
    },
  },
  {
    id: 'gs6-bench-u11',
    expectedUnitId: 'gs6-u11',
    expectedUnitNumber: 11,
    semester: 2,
    label: 'Unit 11 · Our Greener World (Grammar: Articles & First Conditional)',
    brief: {
      topic: 'Unit 11: Our Greener World - Articles a/an/the and First Conditional',
      rawNotes:
        'Mạo từ a / an / the và câu điều kiện loại 1 (If + Present Simple, will + V) về bảo vệ môi trường: reduce, reuse, recycle, plastic bag.',
      knowledgeFocus: 'grammar',
      difficultyLevel: 'hard',
      questionCount: 6,
      preferredTypes: ['multiple_choice', 'fill_blank', 'word_order'],
      allowVocabularyExpansion: true,
    },
  },
  {
    id: 'gs6-bench-u12',
    expectedUnitId: 'gs6-u12',
    expectedUnitNumber: 12,
    semester: 2,
    label: 'Unit 12 · Robots (Mixed: All 4 Question Types & Superlatives)',
    brief: {
      topic: 'Unit 12: Robots - Superlative short adjectives and could for past ability',
      rawNotes:
        'So sánh nhất của tính từ ngắn (the tallest, the strongest, the smartest, the fastest), could / couldn\'t và các loại robot (home robot, doctor robot, worker robot).',
      knowledgeFocus: 'mixed',
      difficultyLevel: 'hard',
      questionCount: 6,
      preferredTypes: ['multiple_choice', 'fill_blank', 'word_order', 'typing'],
      allowVocabularyExpansion: true,
    },
  },
];

function makeSyntheticDraft(
  id: string,
  brief: QuestionAuthoringBrief,
  questions: DraftQuestion[],
): StageDraft {
  return {
    draftId: id,
    revision: 1,
    source: 'ai',
    resolvedProvider: 'gemini',
    resolvedModel: 'synthetic-adversarial',
    metadata: {
      title: `Adversarial Draft ${id}`,
      bossName: 'Chalk Golem',
      bossSprite: 'chalk-golem',
      description: 'Synthetic flawed draft for eval harness verification.',
    },
    brief,
    questions,
  };
}

export const ADVERSARIAL_SYNTHETIC_DRAFTS: readonly AdversarialBenchmarkCase[] = [
  {
    id: 'adv-spoiler-leak',
    label: 'Spoiler Leak in fill_blank Prompt & ttsText',
    defectCategory: 'spoiler_leak',
    expectedAutoRepair: true,
    draft: makeSyntheticDraft(
      'adv-spoiler-leak',
      {
        topic: 'Unit 1: My New School',
        rawNotes: 'Present Simple and school vocabulary',
        knowledgeFocus: 'vocabulary',
        difficultyLevel: 'easy',
        questionCount: 3,
        preferredTypes: ['fill_blank'],
      },
      [
        {
          clientId: 'adv-s1',
          type: 'fill_blank',
          prompt: 'My cousin studies at a ___ (boarding school) in Da Lat.',
          options: [],
          correctAnswer: 'boarding school',
          ttsText: 'My cousin studies at a boarding school in Da Lat.',
          explanationVi: '“boarding school” nghĩa là trường nội trú trong Unit 1.',
          points: 100,
        },
        {
          clientId: 'adv-s2',
          type: 'fill_blank',
          prompt: 'Students wear a clean uniform ___ every Monday morning.',
          options: [],
          correctAnswer: 'uniform',
          ttsText: 'Students wear a clean uniform every Monday morning.',
          explanationVi: '“uniform” nghĩa là đồng phục học sinh.',
          points: 100,
        },
        {
          clientId: 'adv-s3',
          type: 'fill_blank',
          prompt: 'I use my ___ to do Maths homework.',
          options: [],
          correctAnswer: 'calculator',
          ttsText: 'I use my calculator to do Maths homework.',
          explanationVi: '“calculator” là máy tính bỏ túi dùng trong môn Toán.',
          points: 100,
        },
      ],
    ),
  },
  {
    id: 'adv-unshuffled-word-order',
    label: 'Unshuffled word_order Tokens & Duplicate Stage Prompts',
    defectCategory: 'unshuffled_word_order',
    expectedAutoRepair: true,
    draft: makeSyntheticDraft(
      'adv-unshuffled-word-order',
      {
        topic: 'Unit 6: Our Tet Holiday',
        rawNotes: 'should and shouldn\'t at Tet',
        knowledgeFocus: 'grammar',
        difficultyLevel: 'easy',
        questionCount: 3,
        preferredTypes: ['word_order'],
      },
      [
        {
          clientId: 'adv-w1',
          type: 'word_order',
          prompt: 'Sắp xếp các từ thành câu khuyên đúng dịp Tết:',
          options: ['We', 'should', 'decorate', 'our', 'house', 'before', 'Tet'],
          wordBank: ['We', 'should', 'decorate', 'our', 'house', 'before', 'Tet'],
          correctAnswer: 'We should decorate our house before Tet',
          explanationVi: 'Dùng cấu trúc S + should + V nguyên thể để đưa ra lời khuyên dịp Tết.',
          points: 100,
        },
        {
          clientId: 'adv-w2',
          type: 'word_order',
          prompt: 'Sắp xếp các từ thành câu khuyên đúng dịp Tết:',
          options: ['Children', 'should', 'help', 'their', 'parents', 'clean', 'rooms'],
          wordBank: ['Children', 'should', 'help', 'their', 'parents', 'clean', 'rooms'],
          correctAnswer: 'Children should help their parents clean rooms',
          explanationVi: 'Cấu trúc should + V nguyên thể diễn tả việc nên làm.',
          points: 100,
        },
        {
          clientId: 'adv-w3',
          type: 'word_order',
          prompt: 'Sắp xếp câu nói về pháo hoa đêm giao thừa:',
          options: ['They', 'watch', 'colorful', 'fireworks', 'on', 'New', 'Year', 'Eve'],
          wordBank: ['They', 'watch', 'colorful', 'fireworks', 'on', 'New', 'Year', 'Eve'],
          correctAnswer: 'They watch colorful fireworks on New Year Eve',
          explanationVi: 'Trật tự câu khẳng định S + V + O + trạng ngữ chỉ thời gian.',
          points: 100,
        },
      ],
    ),
  },
  {
    id: 'adv-c2-empty-explanation',
    label: 'CEFR C2 Overly Complex Prose, >40-char Typing & Missing Vietnamese Explanation',
    defectCategory: 'cefr_c2_no_explanation',
    expectedAutoRepair: true,
    draft: makeSyntheticDraft(
      'adv-c2-empty-explanation',
      {
        topic: 'Unit 4: My Neighbourhood',
        rawNotes: 'Comparative adjectives',
        knowledgeFocus: 'grammar',
        difficultyLevel: 'easy',
        questionCount: 3,
        preferredTypes: ['typing', 'multiple_choice'],
      },
      [
        {
          clientId: 'adv-c1',
          type: 'typing',
          prompt:
            'Notwithstanding the multifaceted epistemological ramifications of contemporary metropolitan urbanization, transcribe the overarching architectural sustainability conceptualization phenomenologically demonstrated throughout postindustrial municipalities across intercontinental jurisdictions.',
          options: [],
          correctAnswer: 'epistemological metropolitan urbanization sustainability',
          explanationVi: '',
          points: 100,
        },
        {
          clientId: 'adv-c2',
          type: 'multiple_choice',
          prompt:
            'Which jurisprudential macroeconomic characterization most unambiguously encapsulates infrastructural disenfranchisement within hyperindustrialized agglomerations during socioeconomic transformations across contemporary historiography and geopolitical stratification?',
          options: [
            'macroeconomic disenfranchisement',
            'epistemological stratification',
            'phenomenological urbanization',
            'historiographical agglomeration',
          ],
          correctAnswer: 'macroeconomic disenfranchisement',
          explanationVi: 'ok',
          points: 100,
        },
        {
          clientId: 'adv-c3',
          type: 'typing',
          prompt:
            'Articulate the quintessential socioanthropological paradigm underpinning transdisciplinary telecommunications institutionalization within hypermodernized bureaucratic infrastructures worldwide.',
          options: [],
          correctAnswer: 'socioanthropological transdisciplinary institutionalization',
          explanationVi: 'TODO',
          points: 100,
        },
      ],
    ),
  },
  {
    id: 'adv-bad-distractors',
    label: 'Duplicate Options, Trivial A/B/C Placeholders & Giveaway Length Outlier',
    defectCategory: 'bad_distractors',
    expectedAutoRepair: false,
    draft: makeSyntheticDraft(
      'adv-bad-distractors',
      {
        topic: 'Unit 8: Sports and Games',
        rawNotes: 'Past Simple tense',
        knowledgeFocus: 'grammar',
        difficultyLevel: 'medium',
        questionCount: 3,
        preferredTypes: ['multiple_choice'],
      },
      [
        {
          clientId: 'adv-d1',
          type: 'multiple_choice',
          prompt: 'Yesterday, Nam ___ badminton with his father in the yard.',
          options: ['played', 'played', 'play', 'plays'],
          correctAnswer: 'played',
          explanationVi: 'ok',
          points: 100,
        },
        {
          clientId: 'adv-d2',
          type: 'multiple_choice',
          prompt: 'Which sport uses a racket and a shuttlecock?',
          options: ['A', 'B', 'C', 'badminton'],
          correctAnswer: 'badminton',
          explanationVi: 'good',
          points: 100,
        },
        {
          clientId: 'adv-d3',
          type: 'multiple_choice',
          prompt: 'What did Lan do at the sports centre last Sunday?',
          options: [
            'go',
            'do',
            'be',
            'practised aerobics and won the school table tennis championship',
          ],
          correctAnswer: 'practised aerobics and won the school table tennis championship',
          explanationVi: 'correct',
          points: 100,
        },
      ],
    ),
  },
];

function verifyRepairableDefectHandling(): { verified: boolean; notes: string[] } {
  const notes: string[] = [];
  const repairableDraft = makeSyntheticDraft(
    'repairable-probe',
    {
      topic: 'Unit 8: Sports and Games',
      rawNotes: 'Past Simple tense',
      knowledgeFocus: 'grammar',
      difficultyLevel: 'easy',
      questionCount: 3,
      preferredTypes: ['word_order', 'fill_blank', 'multiple_choice'],
    },
    [
      {
        clientId: 'rep-1',
        type: 'word_order',
        prompt: 'Sắp xếp thành câu hoàn chỉnh ở thì quá khứ đơn:',
        options: ['We', 'played', 'football', 'yesterday', 'afternoon'],
        wordBank: ['We', 'played', 'football', 'yesterday', 'afternoon'],
        correctAnswer: 'We played football yesterday afternoon',
        explanationVi: 'Thì quá khứ đơn với yesterday dùng động từ thêm -ed (played).',
        points: 100,
      },
      {
        clientId: 'rep-2',
        type: 'fill_blank',
        prompt: 'Mai ___ karate at the club last Saturday.',
        options: [],
        correctAnswer: 'did',
        ttsText: 'Mai did karate at the club last Saturday.',
        explanationVi: '',
        points: 999,
      },
      {
        clientId: 'rep-3',
        type: 'multiple_choice',
        prompt: 'Pelé ___ three World Cups with Brazil.',
        options: ['won', 'win', 'wins', 'winning'],
        correctAnswer: 'WON',
        explanationVi: 'Sự kiện trong quá khứ nên dùng quá khứ đơn của win là won.',
        points: 100,
      },
    ],
  );

  const { draft: repaired, harnessReport } = validateAndRepairStageDraft(repairableDraft);
  const q1Shuffled =
    (repaired.questions[0].wordBank ?? []).join(' ') !== repaired.questions[0].correctAnswer;
  const q2TtsStripped = repaired.questions[1].ttsText === undefined;
  const q2ExplanationFilled = repaired.questions[1].explanationVi.length > 0;
  const q3CaseMatched = repaired.questions[2].correctAnswer === 'won';

  if (q1Shuffled) notes.push('Auto-repair xáo trộn thành công word_order chưa đảo từ.');
  if (q2TtsStripped) notes.push('Auto-repair tự xóa ttsText làm lộ đáp án.');
  if (q2ExplanationFilled) notes.push('Auto-repair điền lời giải mặc định khi bị bỏ trống.');
  if (q3CaseMatched) notes.push('Auto-repair chuẩn hóa hoa/thường đáp án khớp phương án MCQ.');

  const verified =
    harnessReport.valid &&
    harnessReport.autoRepairedCount === 3 &&
    q1Shuffled &&
    q2TtsStripped &&
    q2ExplanationFilled &&
    q3CaseMatched;

  return { verified, notes };
}

function createMockGeminiFetchForBrief(
  brief: QuestionAuthoringBrief,
  onPromptCaptured: (promptText: string) => void,
): typeof fetch {
  return (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const bodyRaw = typeof init?.body === 'string' ? init.body : '';
    let userPromptText = '';
    try {
      const parsedBody = JSON.parse(bodyRaw) as {
        contents?: Array<{ parts?: Array<{ text?: string }> }>;
      };
      userPromptText = parsedBody.contents?.[0]?.parts?.[0]?.text ?? '';
    } catch {
      userPromptText = bodyRaw;
    }
    onPromptCaptured(userPromptText);

    const rag = retrieveCurriculumContext({
      topic: brief.topic,
      rawNotes: brief.rawNotes,
      knowledgeFocus: brief.knowledgeFocus,
      difficultyLevel: brief.difficultyLevel,
      questionCount: brief.questionCount,
      preferredTypes: brief.preferredTypes,
    });

    const generated = buildCurriculumOfflineQuestions(
      {
        topic: brief.topic,
        rawNotes: brief.rawNotes,
        knowledgeFocus: brief.knowledgeFocus,
        difficultyLevel: brief.difficultyLevel,
        questionCount: brief.questionCount,
        preferredTypes: brief.preferredTypes,
      },
      rag,
    );

    const normalizedQuestions = generated.slice(0, brief.questionCount).map((q, index) => {
      const base = {
        clientId: `mock-llm-${index + 1}-${randomUUID().slice(0, 6)}`,
        type: q.type,
        prompt: q.prompt,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanationVi: q.explanationVi,
        points: 100,
        ...(q.acceptedAnswers?.length ? { acceptedAnswers: q.acceptedAnswers } : {}),
      };
      if (q.type === 'word_order') {
        const shuffled = orderedTokens(
          q.correctAnswer,
          q.options.length ? q.options : q.wordBank,
        );
        return {
          ...base,
          options: shuffled,
          wordBank: [...shuffled],
        };
      }
      return base;
    });

    const topUnit = rag.units[0];
    const llmPayload = {
      metadata: topUnit
        ? {
            title: topUnit.bossSuggestion.stageTitleVi,
            bossName: topUnit.bossSuggestion.bossName,
            bossSprite: topUnit.bossSuggestion.bossSprite,
            description: topUnit.bossSuggestion.descriptionVi,
          }
        : undefined,
      questions: normalizedQuestions,
    };

    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [{ text: JSON.stringify(llmPayload) }],
            },
          },
        ],
      }),
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
      },
    );
  }) as typeof fetch;
}

async function loadSavedSettingsWithTimeout() {
  if (!hasDatabase()) return null;
  try {
    const { getKingdomSettings } = await import('@/server/modules/settings/service');
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        getKingdomSettings(),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), 2500);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export async function getAiPreflight(): Promise<{
  preflight: AiProviderPreflight;
  config: ResolvedAiConfig;
  hasDbSettings: boolean;
}> {
  const settings = await loadSavedSettingsWithTimeout();
  const { config, preflight } = resolveAiSettings(settings);
  return {
    preflight,
    config,
    hasDbSettings: settings !== null,
  };
}

function pad(value: string, width: number): string {
  return value.length >= width ? value.slice(0, width) : value + ' '.repeat(width - value.length);
}

function formatMarkdownReport(report: Omit<AuthoringEvalSuiteReport, 'markdownReport'>): string {
  const lines: string[] = [];
  lines.push('# AI Authoring Eval Harness Report — SGK Tiếng Anh 6 Global Success');
  lines.push('');
  lines.push(
    `- **Overall Verdict**: ${report.overallPassed ? 'PASS' : 'FAIL'} | **SGK Units Indexed**: ${report.curriculumUnitsAvailable}/12 | **Timestamp**: ${report.timestamp}`,
  );
  lines.push('');

  // 1) 12-Unit RAG + Offline Benchmark
  const ob = report.offlineBenchmark;
  lines.push('## 1. 12-Unit Curriculum RAG + Offline Grounded Benchmark');
  lines.push(
    `- **RAG Hit Rate**: ${ob.ragHitCount}/${ob.totalCases} (${Math.round(ob.ragHitRate * 100)}%) | **Draft Pass Rate**: ${ob.passedCount}/${ob.totalCases} (${Math.round(ob.passRate * 100)}%) | **Mean Rubric Score**: **${ob.meanScore.toFixed(1)}/100** (Min: ${ob.minScore}/100)`,
  );
  lines.push('');
  lines.push('| Unit Case | RAG Match | Score | Grade | Repairs | Status |');
  lines.push('| :--- | :---: | :---: | :---: | :---: | :---: |');
  for (const c of ob.cases) {
    lines.push(
      `| ${pad(c.label, 52)} | ${c.matchedUnitId ?? 'none'} ${c.ragHit ? 'OK' : 'MISS'} | ${c.scorecard.overallScore}/100 | ${c.scorecard.grade} | ${c.autoRepairedCount} | ${c.scorecard.passed ? 'PASS' : 'FAIL'} |`,
    );
  }
  lines.push('');

  // 2) Adversarial Catch-Rate Suite
  const adv = report.adversarialSuite;
  lines.push('## 2. Adversarial Harness Catch-Rate Suite');
  lines.push(
    `- **Adversarial Catch Rate**: ${adv.caughtCount}/${adv.totalCases} (${Math.round(adv.catchRate * 100)}%) | **Auto-Repair Probe**: ${adv.autoRepairVerified ? 'VERIFIED' : 'FAILED'}`,
  );
  lines.push('');
  lines.push('| Adversarial Defect Case | Raw Harness | Score | Grade | Caught (<75 or Invalid) |');
  lines.push('| :--- | :---: | :---: | :---: | :---: |');
  for (const c of adv.cases) {
    lines.push(
      `| ${pad(c.label, 54)} | ${c.rawHarnessValid ? 'valid' : 'INVALID'} | ${c.scorecard.overallScore}/100 | ${c.scorecard.grade} | ${c.caughtBelowThreshold ? 'CAUGHT' : 'MISSED'} |`,
    );
  }
  lines.push('');

  // 3) Mocked-LLM Full Pipeline Eval
  const mp = report.mockPipelineSuite;
  lines.push('## 3. Mocked-LLM Full Authoring Pipeline Eval');
  lines.push(
    `- **RAG Prompt Grounding**: ${mp.groundedPromptCount}/${mp.totalCases} | **Pipeline Pass Rate**: ${mp.passedCount}/${mp.totalCases} | **Mean Score**: **${mp.meanScore.toFixed(1)}/100**`,
  );
  lines.push('');
  lines.push('| Pipeline Case | Grounded Unit | RAG Prompt Block | Score | Grade | Status |');
  lines.push('| :--- | :---: | :---: | :---: | :---: | :---: |');
  for (const c of mp.cases) {
    lines.push(
      `| ${pad(c.label, 50)} | ${c.groundingUnitId ?? 'none'} | ${c.promptGroundedWithRag ? 'INJECTED' : 'MISSING'} | ${c.scorecard.overallScore}/100 | ${c.scorecard.grade} | ${c.scorecard.passed ? 'PASS' : 'FAIL'} |`,
    );
  }
  lines.push('');

  // 4) Live LLM Eval (if requested)
  const lv = report.liveSuite;
  lines.push('## 4. Live LLM Provider Eval');
  lines.push(`- **Status**: \`${lv.status}\` — ${lv.message}`);
  if (lv.cases.length > 0) {
    lines.push(
      `- **Live Pass Rate**: ${lv.passedCount}/${lv.totalCases} | **Mean Score**: **${lv.meanScore.toFixed(1)}/100**`,
    );
    lines.push('');
    lines.push('| Live Case | Provider / Model | Latency | Repairs | Score | Status |');
    lines.push('| :--- | :---: | :---: | :---: | :---: | :---: |');
    for (const c of lv.cases) {
      const modelLabel = [c.resolvedProvider, c.resolvedModel].filter(Boolean).join('/') || 'n/a';
      lines.push(
        `| ${pad(c.label, 44)} | ${modelLabel} | ${c.latencyMs}ms | ${c.autoRepairedCount} | ${c.scorecard.overallScore}/100 | ${c.scorecard.passed ? 'PASS' : 'FAIL'} |`,
      );
    }
  }
  lines.push('');

  return lines.join('\n');
}

export async function runAuthoringEvalSuite(
  options: AuthoringEvalOptions = {},
): Promise<AuthoringEvalSuiteReport> {
  // 1) 12-Unit Curriculum RAG + Offline Grounded Benchmark
  const offlineCases: UnitBenchmarkResult[] = [];
  for (const bench of GOLDEN_GRADE6_BENCHMARK_CASES) {
    const rag = retrieveCurriculumContext(bench.brief);
    const matchedUnitId = rag.grounding.matchedUnits[0]?.unitId ?? null;
    const ragHit = matchedUnitId === bench.expectedUnitId;

    const generated = await generateStudioDraft(
      {
        mode: 'offline_demo',
        brief: bench.brief,
      },
      { includeDbExamples: false },
    );

    if (generated.status !== 'draft_ready') {
      throw new Error(
        `Golden benchmark case ${bench.id} unexpectedly requested clarification: ${generated.questions
          .map((q) => q.slot)
          .join(', ')}`,
      );
    }

    const scorecard = evaluateStageDraft(generated.draft, {
      harnessReport: generated.harnessReport,
    });

    offlineCases.push({
      caseId: bench.id,
      label: bench.label,
      expectedUnitId: bench.expectedUnitId,
      matchedUnitId,
      ragHit,
      questionCount: generated.draft.questions.length,
      autoRepairedCount: generated.harnessReport.autoRepairedCount,
      scorecard,
    });
  }

  const ragHitCount = offlineCases.filter((c) => c.ragHit).length;
  const offlinePassedCount = offlineCases.filter((c) => c.scorecard.passed).length;
  const offlineMeanScore =
    offlineCases.reduce((sum, c) => sum + c.scorecard.overallScore, 0) /
    Math.max(1, offlineCases.length);
  const offlineMinScore = Math.min(...offlineCases.map((c) => c.scorecard.overallScore));
  const offlineSuitePassed =
    GLOBAL_SUCCESS_6_UNITS.length === 12 &&
    ragHitCount === GOLDEN_GRADE6_BENCHMARK_CASES.length &&
    offlinePassedCount === GOLDEN_GRADE6_BENCHMARK_CASES.length &&
    offlineMeanScore >= 85;

  // 2) Adversarial Harness Catch-Rate Suite
  const repairProbe = verifyRepairableDefectHandling();
  const adversarialCases: AdversarialEvalResult[] = [];
  for (const adv of ADVERSARIAL_SYNTHETIC_DRAFTS) {
    const repaired = validateAndRepairStageDraft(adv.draft);
    // Evaluate the raw synthetic draft so unshuffled tokens, tts spoilers, and empty explanations are scored honestly
    const scorecard = evaluateStageDraft(adv.draft);
    const caughtBelowThreshold = !scorecard.passed && scorecard.overallScore < 75;

    adversarialCases.push({
      caseId: adv.id,
      label: adv.label,
      defectCategory: adv.defectCategory,
      rawHarnessValid: repaired.harnessReport.valid,
      repairedCount: repaired.harnessReport.autoRepairedCount,
      caughtBelowThreshold,
      scorecard,
    });
  }

  const caughtCount = adversarialCases.filter((c) => c.caughtBelowThreshold).length;
  const adversarialSuitePassed =
    repairProbe.verified && caughtCount === ADVERSARIAL_SYNTHETIC_DRAFTS.length;

  // 3) Mocked-LLM Full Pipeline Eval (4 representative units across HK1/HK2 & all 4 question types)
  const mockTargets = [
    GOLDEN_GRADE6_BENCHMARK_CASES[0], // U1 Mixed
    GOLDEN_GRADE6_BENCHMARK_CASES[3], // U4 Comparative Grammar
    GOLDEN_GRADE6_BENCHMARK_CASES[7], // U8 Past Simple
    GOLDEN_GRADE6_BENCHMARK_CASES[11], // U12 All 4 QuestionTypes
  ];
  const mockConfig: ResolvedAiConfig = {
    provider: 'gemini',
    apiKey: 'mock-eval-gemini-key',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-2.5-flash',
    npcName: 'Cố Vấn Học Tập',
  };

  const mockCases: MockPipelineCaseResult[] = [];
  for (const target of mockTargets) {
    let capturedPrompt = '';
    const fetchImpl = createMockGeminiFetchForBrief(target.brief, (promptText) => {
      capturedPrompt = promptText;
    });

    const result = await generateStudioDraft(
      {
        mode: 'ai',
        brief: target.brief,
      },
      {
        includeDbExamples: false,
        resolveConfig: async () => mockConfig,
        fetchImpl,
      },
    );

    if (result.status !== 'draft_ready') {
      throw new Error(`Mocked-LLM pipeline case ${target.id} returned clarification_needed`);
    }

    const promptGroundedWithRag =
      capturedPrompt.includes('[CURRICULUM RAG') &&
      capturedPrompt.toLowerCase().includes(`unit ${target.expectedUnitNumber}`);
    const groundingUnitId = result.draft.curriculumGrounding?.matchedUnits[0]?.unitId ?? null;
    const scorecard = evaluateStageDraft(result.draft, {
      harnessReport: result.harnessReport,
    });

    mockCases.push({
      caseId: target.id,
      label: target.label,
      expectedUnitId: target.expectedUnitId,
      groundingUnitId,
      promptGroundedWithRag,
      autoRepairedCount: result.harnessReport.autoRepairedCount,
      scorecard,
    });
  }

  const groundedPromptCount = mockCases.filter((c) => c.promptGroundedWithRag).length;
  const mockPassedCount = mockCases.filter(
    (c) => c.scorecard.passed && c.groundingUnitId === c.expectedUnitId,
  ).length;
  const mockMeanScore =
    mockCases.reduce((sum, c) => sum + c.scorecard.overallScore, 0) / Math.max(1, mockCases.length);
  const mockSuitePassed =
    groundedPromptCount === mockCases.length &&
    mockPassedCount === mockCases.length &&
    mockMeanScore >= 85;

  // 4) Optional Live LLM Suite
  const liveRequested = Boolean(options.live);
  const requireLive = Boolean(options.requireLive);
  const maxLiveCases = Math.max(1, Math.min(12, options.maxLiveCases ?? 3));

  let liveSuite: AuthoringEvalSuiteReport['liveSuite'] = {
    requested: false,
    requireLive,
    status: 'NOT_REQUESTED',
    message: 'Chế độ live không được bật (chạy với --live hoặc npm run eval:ai:live để kiểm thử provider thật).',
    passedCount: 0,
    totalCases: 0,
    meanScore: 0,
    suitePassed: true,
    cases: [],
  };

  if (liveRequested) {
    const { preflight, config, hasDbSettings } = await getAiPreflight();
    if (preflight.status !== 'ready') {
      liveSuite = {
        requested: true,
        requireLive,
        status: 'SKIPPED_NO_API_KEY',
        message:
          'SKIPPED_NO_API_KEY — Chưa có khóa API AI hợp lệ. Hãy thiết lập GEMINI_API_KEY hoặc OPENAI_API_KEY trong .env.local hoặc cấu hình tại /teacher -> Cài đặt. (Set GEMINI_API_KEY or OPENAI_API_KEY in .env.local or configure in /teacher -> Cài đặt.)',
        preflight,
        passedCount: 0,
        totalCases: 0,
        meanScore: 0,
        suitePassed: !requireLive,
        cases: [],
      };
    } else {
      let connectionOk = false;
      let connectionLatencyMs = 0;
      let connectionMessage = '';

      if (hasDbSettings) {
        const conn = await testAiConnection({ target: 'saved' });
        connectionOk = conn.body.ok;
        connectionLatencyMs = conn.body.latencyMs;
        connectionMessage = conn.body.messageVi;
      } else {
        const pingStart = performance.now();
        try {
          await studioCompletion(config, 'Reply with OK.', 'Ping', true);
          connectionOk = true;
          connectionLatencyMs = Math.round(performance.now() - pingStart);
          connectionMessage = 'Đã kết nối thành công với nhà cung cấp AI qua biến môi trường.';
        } catch (err) {
          connectionOk = false;
          connectionLatencyMs = Math.round(performance.now() - pingStart);
          connectionMessage = err instanceof Error ? err.message : 'Không thể kết nối tới nhà cung cấp AI.';
        }
      }

      if (!connectionOk) {
        liveSuite = {
          requested: true,
          requireLive,
          status: 'CONNECTION_FAILED',
          message: `Kiểm tra kết nối AI thất bại: ${connectionMessage}`,
          preflight,
          connectionLatencyMs,
          passedCount: 0,
          totalCases: 0,
          meanScore: 0,
          suitePassed: false,
          cases: [],
        };
      } else {
        const selectedLiveCases = GOLDEN_GRADE6_BENCHMARK_CASES.slice(0, maxLiveCases);
        const liveResults: LiveEvalCaseResult[] = [];

        for (const bench of selectedLiveCases) {
          const startedAt = performance.now();
          try {
            const generated = await generateStudioDraft(
              { mode: 'ai', brief: bench.brief },
              hasDbSettings ? {} : { includeDbExamples: false, resolveConfig: async () => config },
            );
            const latencyMs = Math.round(performance.now() - startedAt);
            if (generated.status !== 'draft_ready') {
              throw new Error('Live draft unexpectedly returned clarification_needed');
            }
            const scorecard = evaluateStageDraft(generated.draft, {
              harnessReport: generated.harnessReport,
            });
            liveResults.push({
              caseId: bench.id,
              label: bench.label,
              latencyMs,
              autoRepairedCount: generated.harnessReport.autoRepairedCount,
              resolvedProvider: generated.draft.resolvedProvider ?? preflight.resolvedProvider,
              resolvedModel: generated.draft.resolvedModel ?? preflight.resolvedModel,
              scorecard,
            });
          } catch (err) {
            const latencyMs = Math.round(performance.now() - startedAt);
            const emptyDraft = makeSyntheticDraft(bench.id, bench.brief, []);
            liveResults.push({
              caseId: bench.id,
              label: bench.label,
              latencyMs,
              autoRepairedCount: 0,
              resolvedProvider: preflight.resolvedProvider,
              resolvedModel: preflight.resolvedModel,
              scorecard: evaluateStageDraft(emptyDraft),
              error: err instanceof Error ? err.message : String(err),
            });
          }
        }

        const livePassedCount = liveResults.filter((r) => r.scorecard.passed && !r.error).length;
        const liveMeanScore =
          liveResults.reduce((sum, r) => sum + r.scorecard.overallScore, 0) /
          Math.max(1, liveResults.length);

        liveSuite = {
          requested: true,
          requireLive,
          status: 'COMPLETED',
          message: `${connectionMessage} (Ping: ${connectionLatencyMs}ms)`,
          preflight,
          connectionLatencyMs,
          passedCount: livePassedCount,
          totalCases: liveResults.length,
          meanScore: liveMeanScore,
          suitePassed: livePassedCount === liveResults.length,
          cases: liveResults,
        };
      }
    }
  }

  const overallPassed =
    offlineSuitePassed && adversarialSuitePassed && mockSuitePassed && liveSuite.suitePassed;

  const baseReport: Omit<AuthoringEvalSuiteReport, 'markdownReport'> = {
    timestamp: new Date().toISOString(),
    overallPassed,
    curriculumUnitsAvailable: GLOBAL_SUCCESS_6_UNITS.length,
    offlineBenchmark: {
      totalCases: GOLDEN_GRADE6_BENCHMARK_CASES.length,
      ragHitCount,
      ragHitRate: ragHitCount / GOLDEN_GRADE6_BENCHMARK_CASES.length,
      passedCount: offlinePassedCount,
      passRate: offlinePassedCount / GOLDEN_GRADE6_BENCHMARK_CASES.length,
      meanScore: Number(offlineMeanScore.toFixed(2)),
      minScore: offlineMinScore,
      suitePassed: offlineSuitePassed,
      cases: offlineCases,
    },
    adversarialSuite: {
      totalCases: ADVERSARIAL_SYNTHETIC_DRAFTS.length,
      caughtCount,
      catchRate: caughtCount / ADVERSARIAL_SYNTHETIC_DRAFTS.length,
      autoRepairVerified: repairProbe.verified,
      autoRepairNotes: repairProbe.notes,
      suitePassed: adversarialSuitePassed,
      cases: adversarialCases,
    },
    mockPipelineSuite: {
      totalCases: mockCases.length,
      groundedPromptCount,
      passedCount: mockPassedCount,
      meanScore: Number(mockMeanScore.toFixed(2)),
      suitePassed: mockSuitePassed,
      cases: mockCases,
    },
    liveSuite,
  };

  return {
    ...baseReport,
    markdownReport: formatMarkdownReport(baseReport),
  };
}
