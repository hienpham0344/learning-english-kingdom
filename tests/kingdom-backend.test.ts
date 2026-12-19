import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as saveQuestion } from '@/app/api/teacher/stages/route';
import { POST as generateStage } from '@/app/api/teacher/ai-generate/route';
import { POST as importQuestions } from '@/app/api/teacher/import/route';
import { GET as getStageQuestions } from '@/app/api/stages/[stageId]/questions/route';
import { POST as completeBattle } from '@/app/api/battle/complete/route';
import * as teacherGuard from '@/server/auth/teacher-guard';
import { buildFallbackWrongAnswerReply, generateFallbackQuestionsForTopic } from '@/server/ai/fallback';
import { explainWrongAnswer } from '@/server/ai/explain';
import { generateStageQuestionsWithAi } from '@/server/ai/generate';
import * as client from '@/server/db/client';
import * as bootstrap from '@/server/db/bootstrap';
import * as leaderboardService from '@/server/modules/leaderboard/service';
import * as questionsService from '@/server/modules/questions/service';
import * as settingsService from '@/server/modules/settings/service';
import { mapQuestionRow } from '@/server/modules/questions/mapper';
import { parseImportedQuestions } from '@/lib/import-parser';
import { isQuestionType, normalizeAcceptedAnswers, validateQuestionPayload } from '@/lib/question-validation';
import {
  assignLeaderboardRanks,
  buildLetterTiles,
  buildWordTokens,
  computeAntiFarmBestScore,
  computeScore10,
  formatScore10,
  isAnswerCorrect,
  normalizeEnglishAnswer,
  normalizeTypingAnswer,
  resolveRoyalRank,
  roundScore10,
  scoreBattleRun,
} from '@/lib/ranking';
import {
  createTeacherSessionToken,
  safeComparePin,
  verifyTeacherSessionToken,
} from '@/server/auth/session';

describe('6-Tier Royal Rank System', () => {
  it('assigns King, Prime Minister, General only when score > 0 and falls back by score outside Top 6', () => {
    expect(resolveRoyalRank(0, 1).id).toBe('citizen');
    expect(resolveRoyalRank(250, 1).id).toBe('king');
    expect(resolveRoyalRank(250, 2).id).toBe('prime_minister');
    expect(resolveRoyalRank(250, 3).id).toBe('prime_minister');
    expect(resolveRoyalRank(180, 4).id).toBe('general');
    expect(resolveRoyalRank(180, 6).id).toBe('general');

    // Outside Top 6: 10-point threshold-based ranks
    expect(resolveRoyalRank(9.5, 7).id).toBe('knight');
    expect(resolveRoyalRank(8, 10).id).toBe('knight');
    expect(resolveRoyalRank(7.99, 8).id).toBe('scholar');
    expect(resolveRoyalRank(5, 12).id).toBe('scholar');
    expect(resolveRoyalRank(4.99, 9).id).toBe('citizen');

    const roster = assignLeaderboardRanks([
      { name: 'A', totalScore: 10 },
      { name: 'B', totalScore: 9.75 },
      { name: 'C', totalScore: 9.5 },
      { name: 'D', totalScore: 9.25 },
      { name: 'E', totalScore: 9 },
      { name: 'F', totalScore: 8.75 },
      { name: 'G', totalScore: 8.5 },
      { name: 'H', totalScore: 6.25 },
      { name: 'I', totalScore: 3.5 },
    ]);

    expect(roster.map((r) => r.rank.id)).toEqual([
      'king',
      'prime_minister',
      'prime_minister',
      'general',
      'general',
      'general',
      'knight',
      'scholar',
      'citizen',
    ]);
  });
});

describe('Battle Scoring & Anti-Farm Best Score Logic', () => {
  it('returns 0 score and cleared=false on 0 hearts or 0 correct answers', () => {
    expect(
      scoreBattleRun({
        correctPoints: 600,
        correctCount: 6,
        totalQuestions: 10,
        heartsLeft: 0,
        maxCombo: 4,
      }),
    ).toEqual({ cleared: false, runScore: 0, stars: 0 });

    expect(
      scoreBattleRun({
        correctPoints: 0,
        correctCount: 0,
        totalQuestions: 10,
        heartsLeft: 5,
        maxCombo: 0,
      }),
    ).toEqual({ cleared: false, runScore: 0, stars: 0 });
  });

  it('calculates pure 10-point accuracy runScore (2 decimals) and 1-3 stars accurately', () => {
    // Perfect 10/10 with 5 hearts -> 10, 3 stars (ignores correctPoints/combo/hearts bonuses)
    expect(
      scoreBattleRun({
        correctPoints: 1000,
        correctCount: 10,
        totalQuestions: 10,
        heartsLeft: 5,
        maxCombo: 10,
      }),
    ).toEqual({ cleared: true, runScore: 10, stars: 3 });

    // 7/10 (>= 70%) with 2 hearts -> 7, 2 stars
    expect(
      scoreBattleRun({
        correctPoints: 700,
        correctCount: 7,
        totalQuestions: 10,
        heartsLeft: 2,
        maxCombo: 5,
      }),
    ).toEqual({ cleared: true, runScore: 7, stars: 2 });

    // 5/10 (< 70%) with 1 heart -> 5, 1 star
    expect(
      scoreBattleRun({
        correctPoints: 500,
        correctCount: 5,
        totalQuestions: 10,
        heartsLeft: 1,
        maxCombo: 2,
      }),
    ).toEqual({ cleared: true, runScore: 5, stars: 1 });

    // 2-decimal rounding cases: 7/8 -> 8.75, 2/3 -> 6.67
    expect(
      scoreBattleRun({
        correctPoints: 0,
        correctCount: 7,
        totalQuestions: 8,
        heartsLeft: 4,
        maxCombo: 0,
      }),
    ).toEqual({ cleared: true, runScore: 8.75, stars: 2 });

    expect(
      scoreBattleRun({
        correctPoints: 0,
        correctCount: 2,
        totalQuestions: 3,
        heartsLeft: 3,
        maxCombo: 0,
      }),
    ).toEqual({ cleared: true, runScore: 6.67, stars: 1 });
  });

  it('prevents infinite replay farming while preserving 2-decimal bestScore values', () => {
    const firstClear = computeAntiFarmBestScore(0, 7.5);
    expect(firstClear).toEqual({
      bestScore: 7.5,
      isNewRecord: true,
      scoreDelta: 7.5,
    });

    // Replaying with equal or lower score adds 0
    const lowerReplay = computeAntiFarmBestScore(firstClear.bestScore, 6.25);
    expect(lowerReplay).toEqual({
      bestScore: 7.5,
      isNewRecord: false,
      scoreDelta: 0,
    });

    // Beating previous record preserves exact 2-decimal delta
    const recordReplay = computeAntiFarmBestScore(lowerReplay.bestScore, 8.75);
    expect(recordReplay).toEqual({
      bestScore: 8.75,
      isNewRecord: true,
      scoreDelta: 1.25,
    });
  });

  it('rounds, computes, and formats 10-point scores cleanly in vi-VN locale', () => {
    expect(roundScore10(12.345)).toBe(10);
    expect(roundScore10(-0.5)).toBe(0);
    expect(computeScore10(7, 8)).toBe(8.75);
    expect(computeScore10(2, 3)).toBe(6.67);
    expect(formatScore10(0)).toBe('0');
    expect(formatScore10(8.5)).toBe('8,5');
    expect(formatScore10(8.75)).toBe('8,75');
    expect(formatScore10(10)).toBe('10');
  });
});

describe('Unikey-Safe Normalization & Tile/Token Builders', () => {
  it('normalizes Vietnamese accents, đ/ư/ơ, smart apostrophes, and Unikey Telex typos', () => {
    expect(normalizeEnglishAnswer('  Đoàn   kết! ')).toBe('doan ket');
    expect(normalizeEnglishAnswer('  Úniform.  ')).toBe('uniform');
    expect(normalizeEnglishAnswer('She   doesn’t   eat   fast food.')).toBe(
      "she doesn't eat fast food",
    );

    // Unikey Telex accidental transformations when typing English
    expect(
      isAnswerCorrect(
        { questionType: 'fill_blank', correctAnswer: 'wardrobe' },
        'ưardrobe',
      ),
    ).toBe(true);
    expect(
      isAnswerCorrect(
        { questionType: 'fill_blank', correctAnswer: 'school' },
        'schôl',
      ),
    ).toBe(true);
    expect(
      isAnswerCorrect(
        { questionType: 'fill_blank', correctAnswer: 'now' },
        'nơ',
      ),
    ).toBe(true);
    expect(
      isAnswerCorrect(
        { questionType: 'fill_blank', correctAnswer: 'does' },
        'đoes',
      ),
    ).toBe(true);

    // Rejects genuinely wrong answers
    expect(
      isAnswerCorrect(
        { questionType: 'multiple_choice', correctAnswer: 'watches' },
        'watch',
      ),
    ).toBe(false);
  });

  it('builds uppercase letter tiles with distractors and never leaves wordTokens in solved order', () => {
    const tiles = buildLetterTiles('compass');
    expect(tiles.length).toBeGreaterThanOrEqual(9);
    expect(tiles.every((t) => /^[A-Z]$/.test(t))).toBe(true);
    for (const ch of 'COMPASS') {
      expect(tiles.filter((t) => t === ch).length).toBeGreaterThanOrEqual(
        Array.from('COMPASS').filter((c) => c === ch).length,
      );
    }

    const multiWordTiles = buildLetterTiles('do judo');
    expect(multiWordTiles.includes(' ')).toBe(false);

    const sentence = 'They play football in the playground';
    for (let i = 0; i < 25; i += 1) {
      const tokens = buildWordTokens(sentence);
      expect(tokens.join(' ')).not.toBe(sentence);
      expect([...tokens].sort()).toEqual(sentence.split(' ').sort());
    }
  });
});

describe('Typing normalization and grading', () => {
  it.each([
    ['apple', 'apple'],
    ['Apple', 'apple'],
    ['  apple   pie  ', 'apple pie'],
    ['“it’s”', '"it\'s"'],
    ['Quả\t  Táo'.normalize('NFD'), 'quả táo'],
    ['qua tao', 'qua tao'],
    ['Go,  go-go!', 'go, go-go!'],
    ['', ''],
    ['  \n\t', ''],
  ])('normalizes %j to %j', (raw, expected) => {
    expect(normalizeTypingAnswer(raw)).toBe(expected);
  });

  it.each([
    ['apple', 'apple', true],
    ['Apple', 'apple', true],
    ['  apple  ', 'apple', true],
    ['aple', 'apple', false],
    ['applee', 'apple', false],
    ['apple!', 'apple', false],
    ['Quả   táo', 'quả táo', true],
    ['qua tao', 'quả táo', false],
    ['tooi', 'tôi', false],
    ['schôl', 'school', false],
    ['ưardrobe', 'wardrobe', false],
    [' Ô   TÔ ', 'car', true],
    ['ô tô'.normalize('NFD'), 'car', true],
    ['o to', 'car', false],
    ['', 'apple', false],
    ['  ', '', false],
  ] as const)('grades %j against %j with either signature', (submitted, correctAnswer, expected) => {
    const questionType = 'typing';
    const acceptedAnswers = [' ', 'Ô tô'];
    expect(isAnswerCorrect({ questionType, correctAnswer, acceptedAnswers }, submitted)).toBe(expected);
    expect(isAnswerCorrect(questionType, submitted, correctAnswer, acceptedAnswers)).toBe(expected);
  });

  it('requires a non-empty target and uses Telex candidates only for the two tile modes', () => {
    expect(isAnswerCorrect('typing', 'apple', '', ['  '])).toBe(false);
    expect(isAnswerCorrect('typing', 'apple', '  ', ['Apple'])).toBe(true);
    expect(isAnswerCorrect('typing', 'Apple', 'apple')).toBe(true);
    expect(isAnswerCorrect('fill_blank', 'schôl', 'school')).toBe(true);
    expect(isAnswerCorrect('word_order', 'my schôl', 'My school')).toBe(true);
    expect(isAnswerCorrect('multiple_choice', 'schôl', 'school')).toBe(false);
    expect(isAnswerCorrect('multiple_choice', 'Úniform.', 'uniform')).toBe(true);
    expect(isAnswerCorrect('fill_blank', 'pear', 'apple', ['pear'])).toBe(false);
  });
});

describe('Teacher question validation', () => {
  const base = { questionType: 'typing', prompt: '  Fruit? ', correctAnswer: ' Apple ' };

  it('rejects missing and invalid types with a Vietnamese error', () => {
    expect(validateQuestionPayload({ prompt: 'Fruit?', correctAnswer: 'apple' })).toEqual({
      ok: false, error: expect.stringContaining('Loại câu hỏi'),
    });
    for (const questionType of [null, '', 'unknown', 'TYPING', 4, ['typing']]) {
      expect(isQuestionType(questionType)).toBe(false);
      expect(validateQuestionPayload({ ...base, questionType })).toMatchObject({
        ok: false, error: expect.stringContaining('Loại câu hỏi'),
      });
    }
  });

  it('requires non-empty strings for the prompt and primary answer', () => {
    for (const value of ['', ' \n', null, undefined, 1, {}]) {
      expect(validateQuestionPayload({ ...base, prompt: value }).ok).toBe(false);
      expect(validateQuestionPayload({ ...base, correctAnswer: value }).ok).toBe(false);
    }
  });

  it('trims text, supplies defaults, and accepts only integer points from 10', () => {
    expect(validateQuestionPayload(base)).toEqual({
      ok: true,
      data: {
        questionType: 'typing', prompt: 'Fruit?', correctAnswer: 'Apple', points: 100,
        options: null, acceptedAnswers: null, ttsText: null, explanationVi: '',
      },
    });
    for (const points of [undefined, null, '']) {
      expect(validateQuestionPayload({ ...base, points, ttsText: '  ' })).toMatchObject({
        ok: true, data: { points: 100, ttsText: null },
      });
    }
    for (const points of [10, 250]) {
      expect(validateQuestionPayload({
        ...base, points, ttsText: ' Apple ', explanationVi: ' Quả táo ',
      })).toMatchObject({ ok: true, data: { points, ttsText: 'Apple', explanationVi: 'Quả táo' } });
    }
    for (const points of [9, 0, -10, 10.1, NaN, Infinity, true, {}]) {
      expect(validateQuestionPayload({ ...base, points })).toMatchObject({
        ok: false, error: expect.stringContaining('số nguyên'),
      });
    }
  });

  it('matches the correct choice by English normalization in 2–4 unique options', () => {
    const multiple = { ...base, questionType: 'multiple_choice', acceptedAnswers: ['pear'] };
    for (const size of [2, 3, 4]) {
      const options = [' Ápple! ', 'pear', 'plum', 'kiwi'].slice(0, size);
      expect(validateQuestionPayload({ ...multiple, options })).toMatchObject({
        ok: true, data: { options: options.map((o) => o.trim()), acceptedAnswers: null },
      });
    }
    for (const options of [
      null, 'apple', ['apple', ' '], ['apple', 2], ['apple', ' APPLE! '],
      ['pear', 'plum'], ['apple', 'pear', 'plum', 'kiwi', 'lime'],
    ]) {
      expect(validateQuestionPayload({ ...multiple, options }).ok).toBe(false);
    }
  });

  it('trims, deduplicates and caps typing alternatives after excluding the primary answer', () => {
    const extra = Array.from({ length: 12 }, (_, i) => `fruit ${i}`);
    const acceptedAnswers = [
      ' APPLE ', '   ', ' Quả táo ', 'QUẢ    TÁO'.normalize('NFD'), 'qua tao',
      ' it’s ', "IT'S", ...extra,
    ];
    expect(validateQuestionPayload({ ...base, options: ['a', 'b'], acceptedAnswers })).toMatchObject({
      ok: true,
      data: { options: null, acceptedAnswers: ['Quả táo', 'qua tao', 'it’s', ...extra.slice(0, 7)] },
    });
    for (const raw of [undefined, null, [], ['', '   ', ' APPLE ']]) {
      expect(normalizeAcceptedAnswers(raw, 'apple')).toEqual({ ok: true, value: null });
    }
    for (const raw of ['pear', {}, [1], [...extra, false]]) {
      expect(validateQuestionPayload({ ...base, acceptedAnswers: raw })).toMatchObject({
        ok: false, error: expect.stringContaining('đáp án thay thế'),
      });
    }
  });

  it('clears irrelevant fields for fill_blank and permits optional word_order tokens', () => {
    const data = { ...base, acceptedAnswers: ['other'], options: ['the', ' apple ', ''] };
    expect(validateQuestionPayload({ ...data, questionType: 'fill_blank' })).toMatchObject({
      ok: true, data: { options: null, acceptedAnswers: null },
    });
    const wordOrder = { ...data, questionType: 'word_order' };
    expect(validateQuestionPayload(wordOrder)).toMatchObject({
      ok: true, data: { options: ['the', 'apple'], acceptedAnswers: null },
    });
    for (const options of [undefined, null, [], ['  ']]) {
      expect(validateQuestionPayload({ ...wordOrder, options })).toMatchObject({
        ok: true, data: { options: null, acceptedAnswers: null },
      });
    }
    for (const options of ['apple', ['apple'], ['apple', '  ']]) {
      expect(validateQuestionPayload({ ...wordOrder, options }).ok).toBe(false);
    }
  });
});

describe('Question row mapping', () => {
  it('reads JSONB and JSON strings safely and never generates tiles for typing', () => {
    const row = { question_type: 'typing', correct_answer: 'apple', options: ['a', 'b'] };
    for (const value of [null, undefined, [], '[]', 'bad JSON', '{}', [null, 3, ' ']]) {
      expect(mapQuestionRow({ ...row, accepted_answers: value }, true).acceptedAnswers).toBeNull();
    }
    const answers = [' Quả táo ', '', null, 42, 'trái táo'];
    for (const value of [answers, JSON.stringify(answers)]) {
      const item = mapQuestionRow({ ...row, accepted_answers: value }, true);
      expect(item.acceptedAnswers).toEqual(['Quả táo', 'trái táo']);
      expect(item.options).toBeNull();
      expect(item).not.toHaveProperty('letterTiles');
      expect(item).not.toHaveProperty('wordTokens');
      expect(isAnswerCorrect(item, 'QUẢ   TÁO')).toBe(true);
    }
  });
});

describe('Word / Excel / JSON Import Parser', () => {
  it('honors explicit typing and normalizes both JSON spellings for alternatives', () => {
    const more = Array.from({ length: 12 }, (_, i) => `variant ${i}`);
    const base = { questionType: 'typing', prompt: 'Fruit?', correctAnswer: 'Apple', options: ['a', 'b'] };
    const parsed = parseImportedQuestions(JSON.stringify({ questions: [
      { ...base, acceptedAnswers: ['apple', ' Quả táo ', 'QUẢ  TÁO', '', ...more] },
      { ...base, accepted_answers: ['  táo  ', 'Táo', 'tao'] },
      { ...base, acceptedAnswers: ['  ', ' APPLE '] },
    ] }));
    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toMatchObject({
      questionType: 'typing', options: null, acceptedAnswers: ['Quả táo', ...more.slice(0, 9)],
    });
    expect(parsed[1].acceptedAnswers).toEqual(['táo', 'tao']);
    expect(parsed[2].acceptedAnswers).toBeNull();
    expect(parseImportedQuestions(JSON.stringify([{ ...base, acceptedAnswers: 'wrong' }]))).toEqual([]);
  });

  it('keeps word_order and fill_blank inference for Word and tab-separated prompts', () => {
    const word = 'Câu 1: Sắp xếp câu sau.\nĐáp án: I walk to school';
    const excel = 'She eats an ___.\tapple\nRearrange these words.\tI walk to school';
    expect(parseImportedQuestions(word).map((q) => q.questionType)).toEqual(['word_order']);
    expect(parseImportedQuestions(excel).map((q) => q.questionType)).toEqual(['fill_blank', 'word_order']);
  });

  it('parses 4-column Excel TSV rows', () => {
    const tsv = [
      'prompt\tcorrectAnswer\toptions\texplanationVi',
      'We ___ judo after school.\tdo\tdo|play|have|study\tDùng do với võ thuật.',
      'My mother is cooking in the ___.\tkitchen\t\tKitchen là nhà bếp.',
    ].join('\n');

    const parsed = parseImportedQuestions(tsv);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].questionType).toBe('multiple_choice');
    expect(parsed[0].correctAnswer).toBe('do');
    expect(parsed[0].options).toEqual(['do', 'play', 'have', 'study']);
    expect(parsed[1].questionType).toBe('fill_blank');
    expect(parsed[1].correctAnswer).toBe('kitchen');
  });

  it('auto-converts 2-column Excel vocabulary into alternating multiple_choice and fill_blank', () => {
    const vocabPaste = [
      'calculator\tmáy tính bỏ túi',
      'wardrobe\ttủ quần áo',
      'confident\ttự tin',
      'waterfall\tthác nước',
    ].join('\n');

    const parsed = parseImportedQuestions(vocabPaste);
    expect(parsed).toHaveLength(4);
    expect(parsed[0].questionType).toBe('multiple_choice');
    expect(parsed[0].options).toHaveLength(4);
    expect(parsed[0].options).toContain('calculator');
    expect(parsed[1].questionType).toBe('fill_blank');
    expect(parsed[1].correctAnswer).toBe('wardrobe');
    expect(parsed[2].questionType).toBe('multiple_choice');
    expect(parsed[3].questionType).toBe('fill_blank');
  });

  it('parses numbered Microsoft Word blocks with letter answer keys', () => {
    const wordText = `
Câu 1: Listen! Someone ___ the piano in the music room.
A. plays
B. is playing
C. play
D. are playing
Đáp án: B
Giải thích: Có Listen! nên dùng hiện tại tiếp diễn.

Câu 2: My brother ___ cartoons every evening. A. watch B. watches C. watching D. watched Đáp án: B
    `;

    const parsed = parseImportedQuestions(wordText);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].questionType).toBe('multiple_choice');
    expect(parsed[0].correctAnswer).toBe('is playing');
    expect(parsed[0].explanationVi).toContain('Listen!');
    expect(parsed[1].correctAnswer).toBe('watches');
  });

  it('parses JSON array imports', () => {
    const jsonText = JSON.stringify([
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp câu:',
        correctAnswer: 'She has brown curly hair',
        explanationVi: 'Miêu tả tóc dùng has.',
      },
    ]);
    const parsed = parseImportedQuestions(jsonText);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].questionType).toBe('word_order');
    expect(parsed[0].correctAnswer).toBe('She has brown curly hair');
  });
});

describe('Typing in teacher APIs and AI services', () => {
  const request = {
    topic: 'apple: quả táo\npear: quả lê\nplum: quả mận',
    stageTitle: 'Fruit', monsterName: 'Fruit', monsterSprite: 'chalk-golem', questionCount: 5,
  };

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function mockSql(rows: Record<string, unknown>[] = []) {
    const sql = vi.fn().mockResolvedValue(rows);
    vi.spyOn(client, 'getSql').mockReturnValue(sql as unknown as ReturnType<typeof client.getSql>);
    return sql;
  }

  function mockAi(content: string) {
    vi.stubEnv('DATABASE_URL', 'offline');
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('OPENAI_API_KEY', 'offline');
    vi.spyOn(settingsService, 'getKingdomSettings').mockRejectedValue(new Error('offline'));
    const fetchMock = vi.fn().mockImplementation(async () =>
      Response.json({ choices: [{ message: { content } }] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  function post(body: unknown) {
    return new NextRequest('http://localhost/', {
      method: 'POST', body: JSON.stringify(body),
    });
  }

  it('rejects invalid question types with HTTP 400 before any question writes', async () => {
    vi.spyOn(teacherGuard, 'requireTeacherAuth').mockResolvedValue(null);
    vi.spyOn(bootstrap, 'ensureSchemaAndSeed').mockResolvedValue(undefined);
    const sql = mockSql();
    for (const action of ['add_question', 'update_question']) {
      const question = { questionType: 'invalid', prompt: 'Fruit?', correctAnswer: 'apple' };
      const response = await saveQuestion(post({ action, stageId: 'fruit', question }));
      expect(response.status).toBe(400);
      expect((await response.json()).error).toContain('Loại câu hỏi');
    }
    for (const questionTypes of [null, [], 'typing', ['typing', 'unknown']]) {
      const response = await generateStage(post({ ...request, questionTypes }));
      expect(response.status).toBe(400);
    }
    expect(sql).not.toHaveBeenCalled();
  });

  it('writes normalized JSONB for both teacher actions and clears the cache on update', async () => {
    vi.spyOn(teacherGuard, 'requireTeacherAuth').mockResolvedValue(null);
    vi.spyOn(bootstrap, 'ensureSchemaAndSeed').mockResolvedValue(undefined);
    const questionId = '12345678-1234-4567-8123-123456789abc';
    const sql = mockSql([{ id: questionId, question_type: 'typing', accepted_answers: ['Quả táo'] }]);
    for (const action of ['add_question', 'update_question']) {
      const question = {
        questionType: 'typing', prompt: 'Fruit?', correctAnswer: 'apple',
        acceptedAnswers: [' Apple ', ' Quả táo ', 'QUẢ   TÁO'],
      };
      const response = await saveQuestion(post({ action, stageId: 'fruit', questionId, question }));
      expect(response.status).toBe(200);
      expect((await response.json()).question.acceptedAnswers).toEqual(['Quả táo']);
    const [strings, ...params] = sql.mock.calls.at(-1)!;
    expect(strings.join('')).toContain('accepted_answers');
    expect(params).toContain('["Quả táo"]');
    if (action === 'update_question') expect(strings.join('')).toContain('DELETE FROM ai_explanation_cache');
    }
  });

  it('guards unpublished stages in GET /api/stages/[stageId]/questions and POST /api/battle/complete', async () => {
    vi.spyOn(bootstrap, 'ensureSchemaAndSeed').mockResolvedValue(undefined);
    vi.spyOn(settingsService, 'getKingdomSettings').mockResolvedValue({
      id: 1,
      active_session_id: '11111111-1111-4111-8111-111111111111',
      session_name: 'Phiên test',
      npc_name: 'Cô Giáo',
      npc_greeting: 'Xin chào',
      npc_avatar_id: 'teacher-mage',
      ai_provider: 'auto',
      ai_api_key: null,
      ai_base_url: null,
      ai_model: null,
      teacher_pin: '2026',
    });
    vi.spyOn(questionsService, 'getPublishedRegularQuestionCount').mockResolvedValue(10);

    // 1. GET /api/stages/[stageId]/questions returns 404 when unpublished
    const sqlUnpublishedGet = vi.fn().mockResolvedValueOnce([
      {
        id: 'hidden-stage',
        slug: 'hidden-stage',
        title: 'Hidden',
        monster_name: 'Golem',
        monster_sprite: 'chalk-golem',
        description: '',
        is_royal_arena: false,
        is_published: false,
        sort_order: 7,
        question_count: 2,
      },
    ]);
    vi.spyOn(client, 'getSql').mockReturnValue(
      sqlUnpublishedGet as unknown as ReturnType<typeof client.getSql>,
    );
    const getRes = await getStageQuestions(
      new NextRequest('http://localhost/api/stages/hidden-stage/questions'),
      { params: Promise.resolve({ stageId: 'hidden-stage' }) },
    );
    expect(getRes.status).toBe(404);
    expect(sqlUnpublishedGet.mock.calls[0][0].join('')).toContain(
      's.is_published = TRUE',
    );

    // 2. POST /api/battle/complete returns 404 for unpublished stage
    const sqlUnpublishedComplete = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: '22222222-2222-4222-8222-222222222222',
          session_id: '11111111-1111-4111-8111-111111111111',
        },
      ])
      .mockResolvedValueOnce([
        { id: 'hidden-stage', is_royal_arena: false, is_published: false },
      ]);
    vi.spyOn(client, 'getSql').mockReturnValue(
      sqlUnpublishedComplete as unknown as ReturnType<typeof client.getSql>,
    );
    const completeHiddenRes = await completeBattle(
      post({
        playerToken: 'tok-1',
        stageId: 'hidden-stage',
        answers: [],
        heartsLeft: 5,
        maxCombo: 0,
      }),
    );
    expect(completeHiddenRes.status).toBe(404);
    expect(sqlUnpublishedComplete.mock.calls[1][0].join('')).toContain(
      'is_published = TRUE',
    );

    // 3. POST /api/battle/complete Royal Arena question query filters s.is_published = TRUE
    const qUuid = '12345678-1234-4567-8123-123456789abc';
    const sqlRoyalComplete = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: '22222222-2222-4222-8222-222222222222',
          session_id: '11111111-1111-4111-8111-111111111111',
        },
      ])
      .mockResolvedValueOnce([
        { id: 'royal-arena-boss', is_royal_arena: true, is_published: true },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ best_score: 0 }])
      .mockResolvedValueOnce([{ best_score: 0, stars: 0, cleared: false }])
      .mockResolvedValueOnce([{ total_score: 0 }]);
    vi.spyOn(client, 'getSql').mockReturnValue(
      sqlRoyalComplete as unknown as ReturnType<typeof client.getSql>,
    );
    vi.spyOn(leaderboardService, 'getSessionLeaderboardEntries').mockResolvedValue([]);
    const royalRes = await completeBattle(
      post({
        playerToken: 'tok-1',
        stageId: 'royal-arena-boss',
        answers: [{ questionId: qUuid, answer: 'apple' }],
        heartsLeft: 0,
        maxCombo: 0,
      }),
    );
    expect(royalRes.status).toBe(200);
    expect(sqlRoyalComplete.mock.calls[2][0].join('')).toContain(
      's.is_published = TRUE',
    );
  });

  it('passes typing through both bulk APIs and inserts its normalized alternatives', async () => {
    vi.spyOn(teacherGuard, 'requireTeacherAuth').mockResolvedValue(null);
    vi.spyOn(bootstrap, 'ensureSchemaAndSeed').mockResolvedValue(undefined);
    const sql = mockSql([{ id: 'fruit', question_type: 'typing', accepted_answers: ['Quả táo'] }]);
    const questions = ['Fruit?', 'Fruit 2?', 'Fruit 3?'].map((prompt) => ({
      prompt, questionType: 'typing', correctAnswer: 'apple', acceptedAnswers: [' Quả táo ', 'Apple'],
    }));
    mockAi(JSON.stringify({ questions }));
    const imported = await importQuestions(post({ stageId: 'fruit', rawText: JSON.stringify(questions) }));
    const generated = await generateStage(post({ ...request, questionCount: 3, questionTypes: ['typing'] }));
    expect(imported.status).toBe(200);
    expect(generated.status).toBe(200);
    expect((await generated.json()).source).toBe('ai');
    const inserts = sql.mock.calls.filter(([strings]) => strings.join('').includes('INSERT INTO questions'));
    expect(inserts).toHaveLength(6);
    for (const [strings, ...params] of inserts) {
      expect(strings.join('')).toContain('accepted_answers');
      expect(params).toContain('typing');
      expect(params).toContain('["Quả táo"]');
    }
  });

  it('keeps the legacy default and honors requested types throughout the fallback bank', () => {
    expect(generateFallbackQuestionsForTopic(request).some((q) => q.questionType === 'typing')).toBe(false);
    const typed = generateFallbackQuestionsForTopic({
      ...request, questionTypes: ['typing'], questionCount: 15,
    });
    expect(typed).toHaveLength(15);
    expect(typed.slice(0, 3).map((q) => q.correctAnswer)).toEqual(['apple', 'pear', 'plum']);
    expect(typed.every((q) => q.questionType === 'typing' && q.options === null)).toBe(true);
    const mixed = generateFallbackQuestionsForTopic({ ...request, questionTypes: ['word_order', 'typing'] });
    expect(mixed.map((q) => q.questionType)).toEqual(['word_order', 'typing', 'word_order', 'typing', 'word_order']);
  });

  it('filters AI output, preserves punctuation and pads with requested typing questions', async () => {
    const questions = ['apple!', 'pear', 'plum'].map((correctAnswer) => ({
      questionType: 'typing', prompt: 'Fruit?', correctAnswer, options: ['a', 'b'],
      acceptedAnswers: [correctAnswer, ' Quả táo ', 'QUẢ   TÁO', ''],
    }));
    const fetchMock = mockAi(JSON.stringify({ questions: [
      { ...questions[0], questionType: 'fill_blank' }, ...questions,
    ] }));
    const generated = await generateStageQuestionsWithAi({ ...request, questionTypes: ['typing'] });
    expect(generated.source).toBe('ai');
    expect(generated.questions).toHaveLength(5);
    expect(generated.questions[0]).toMatchObject({ correctAnswer: 'apple!', acceptedAnswers: ['Quả táo'] });
    expect(generated.questions.every((q) => q.questionType === 'typing' && q.options === null)).toBe(true);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).messages[0].content).toContain('acceptedAnswers');
  });

  it('keeps accents distinct in typing cache keys and normalizes the explanation prompt', async () => {
    const sql = mockSql();
    const fetchMock = mockAi(JSON.stringify({
      encouragementVi: 'Em thử lại nhé!',
      mistakeExplanationVi: 'Đáp án đúng là ô tô.',
      memoryTipVi: 'Nhớ giữ nguyên dấu thanh tiếng Việt nhé.',
      flaggedOffTopicOrInjection: false,
    }));
    const question = mapQuestionRow({
      id: '12345678-1234-4567-8123-123456789abc', question_type: 'typing',
      correct_answer: 'Ô  TÔ', accepted_answers: ['XE  HƠI'],
    });
    for (const wrongAnswer of [' Quả   Táo '.normalize('NFD'), 'qua tao']) {
      await explainWrongAnswer({ question, wrongAnswer });
    }
    expect(sql.mock.calls.map((call) => call[2])).toEqual([
      'typing:quả táo', 'typing:quả táo', 'typing:qua tao', 'typing:qua tao',
    ]);
    const prompt = JSON.parse(fetchMock.mock.calls[0][1].body).messages[1].content;
    expect(prompt).toContain('quả táo');
    expect(prompt).toContain('ô tô');
    expect(prompt).toContain('xe hơi');
  });
});

describe('Keyless AI Fallback Engine & Teacher Auth Signing', () => {
  it('generates rich Grade-6 mixed questions from custom vocab and unit topics offline', () => {
    const custom = generateFallbackQuestionsForTopic({
      topic: 'cathedral: nhà thờ lớn\npagoda: ngôi chùa\nsquare: quảng trường',
      stageTitle: 'Unit 4 Vocab',
      monsterName: 'Golem Khu Phố',
      monsterSprite: 'chalk-golem',
      questionCount: 6,
    });

    expect(custom).toHaveLength(6);
    const types = new Set(custom.map((q) => q.questionType));
    expect(types.has('multiple_choice')).toBe(true);
    expect(types.has('fill_blank')).toBe(true);
    expect(types.has('word_order')).toBe(true);

    const comparativeQuestions = generateFallbackQuestionsForTopic({
      topic: 'So sánh hơn của tính từ ngắn Lớp 6',
      stageTitle: 'Ải So Sánh Hơn',
      monsterName: 'Rồng Ngữ Pháp',
      monsterSprite: 'present-simple-dragon',
      questionCount: 8,
    });
    expect(comparativeQuestions).toHaveLength(8);

    const mentorReply = buildFallbackWrongAnswerReply(
      {
        questionType: 'multiple_choice',
        prompt: 'We ___ judo on Fridays.',
        correctAnswer: 'do',
        explanationVi: 'Ta dùng "do judo" với các môn võ.',
      },
      'play',
    );
    expect(mentorReply).toContain('play');
    expect(mentorReply).toContain('do');
    expect(mentorReply).toContain('Mẹo nhớ nhanh');
  });

  it('signs and verifies teacher PIN session tokens safely', () => {
    expect(safeComparePin('2026', '2026')).toBe(true);
    expect(safeComparePin('9999', '2026')).toBe(false);

    const token = createTeacherSessionToken('2026');
    expect(verifyTeacherSessionToken(token, '2026')).toBe(true);
    // Invalidated automatically if PIN changes
    expect(verifyTeacherSessionToken(token, '2027')).toBe(false);
  });
});

describe.runIf(Boolean(process.env.DATABASE_URL?.trim()))(
  'Live Neon Postgres Schema & Grade-6 Seed Verification',
  () => {
  it('seeds all 6 Grade-6 Global Success stages and >= 50 curated questions in Neon', async () => {
    await bootstrap.ensureSchemaAndSeed();
    const settings = await settingsService.getKingdomSettings();
    expect(settings.npc_name.length).toBeGreaterThan(0);
    expect(settings.active_session_id).toMatch(/^[0-9a-f-]{36}$/i);

    const sql = client.getSql();
    const stageRows = await sql`
      SELECT id, title, is_royal_arena, is_published
      FROM stages
      ORDER BY sort_order ASC
    `;
    const stageIds = stageRows.map((r) => String(r.id));

    expect(stageIds).toEqual(
      expect.arrayContaining([
        'unit-1-my-new-school',
        'unit-2-my-house',
        'unit-3-my-friends',
        'boss-present-simple',
        'boss-present-continuous',
        'royal-arena-boss',
      ]),
    );

    const questionCountRows = await sql`
      SELECT COUNT(*)::int AS cnt FROM questions
    `;
    const totalSeededQuestions = Number(questionCountRows[0]?.cnt ?? 0);
    expect(totalSeededQuestions).toBeGreaterThanOrEqual(50);
  }, 30000);
});
