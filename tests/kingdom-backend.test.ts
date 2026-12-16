import { describe, expect, it } from 'vitest';
import {
  buildFallbackWrongAnswerReply,
  generateFallbackQuestionsForTopic,
} from '@/lib/server/ai-service';
import { ensureSchemaAndSeed, getKingdomSettings, getSql } from '@/lib/server/db';
import { parseImportedQuestions } from '@/lib/import-parser';
import {
  assignLeaderboardRanks,
  buildLetterTiles,
  buildWordTokens,
  computeAntiFarmBestScore,
  isAnswerCorrect,
  normalizeEnglishAnswer,
  resolveRoyalRank,
  scoreBattleRun,
} from '@/lib/ranking';
import {
  createTeacherSessionToken,
  safeComparePin,
  verifyTeacherSessionToken,
} from '@/lib/server/teacher-auth';

describe('6-Tier Royal Rank System', () => {
  it('assigns King, Prime Minister, General only when score > 0 and falls back by score outside Top 6', () => {
    expect(resolveRoyalRank(0, 1).id).toBe('citizen');
    expect(resolveRoyalRank(250, 1).id).toBe('king');
    expect(resolveRoyalRank(250, 2).id).toBe('prime_minister');
    expect(resolveRoyalRank(250, 3).id).toBe('prime_minister');
    expect(resolveRoyalRank(180, 4).id).toBe('general');
    expect(resolveRoyalRank(180, 6).id).toBe('general');

    // Outside Top 6: threshold-based ranks
    expect(resolveRoyalRank(1500, 7).id).toBe('knight');
    expect(resolveRoyalRank(1200, 10).id).toBe('knight');
    expect(resolveRoyalRank(850, 8).id).toBe('scholar');
    expect(resolveRoyalRank(400, 12).id).toBe('scholar');
    expect(resolveRoyalRank(399, 9).id).toBe('citizen');

    const roster = assignLeaderboardRanks([
      { name: 'A', totalScore: 2400 },
      { name: 'B', totalScore: 2100 },
      { name: 'C', totalScore: 1900 },
      { name: 'D', totalScore: 1700 },
      { name: 'E', totalScore: 1600 },
      { name: 'F', totalScore: 1500 },
      { name: 'G', totalScore: 1300 },
      { name: 'H', totalScore: 600 },
      { name: 'I', totalScore: 100 },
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

  it('calculates runScore, combo/heart bonuses, and 1-3 stars accurately', () => {
    // Perfect 10/10 with 5 hearts and 10 combo -> 1000 + 10*25 + 5*40 = 1450, 3 stars
    expect(
      scoreBattleRun({
        correctPoints: 1000,
        correctCount: 10,
        totalQuestions: 10,
        heartsLeft: 5,
        maxCombo: 10,
      }),
    ).toEqual({ cleared: true, runScore: 1450, stars: 3 });

    // 7/10 (>= 70%) with 2 hearts and 5 combo -> 700 + 125 + 80 = 905, 2 stars
    expect(
      scoreBattleRun({
        correctPoints: 700,
        correctCount: 7,
        totalQuestions: 10,
        heartsLeft: 2,
        maxCombo: 5,
      }),
    ).toEqual({ cleared: true, runScore: 905, stars: 2 });

    // 5/10 (< 70%) with 1 heart and 2 combo -> 500 + 50 + 40 = 590, 1 star
    expect(
      scoreBattleRun({
        correctPoints: 500,
        correctCount: 5,
        totalQuestions: 10,
        heartsLeft: 1,
        maxCombo: 2,
      }),
    ).toEqual({ cleared: true, runScore: 590, stars: 1 });
  });

  it('prevents infinite replay farming by keeping GREATEST bestScore', () => {
    const firstClear = computeAntiFarmBestScore(0, 905);
    expect(firstClear).toEqual({
      bestScore: 905,
      isNewRecord: true,
      scoreDelta: 905,
    });

    // Replaying with equal or lower score adds 0 to totalScore
    const lowerReplay = computeAntiFarmBestScore(firstClear.bestScore, 750);
    expect(lowerReplay).toEqual({
      bestScore: 905,
      isNewRecord: false,
      scoreDelta: 0,
    });

    // Beating previous record adds only the positive delta
    const recordReplay = computeAntiFarmBestScore(lowerReplay.bestScore, 1450);
    expect(recordReplay).toEqual({
      bestScore: 1450,
      isNewRecord: true,
      scoreDelta: 545,
    });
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

describe('Word / Excel / JSON Import Parser', () => {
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

describe('Live Neon Postgres Schema & Grade-6 Seed Verification', () => {
  it('seeds all 6 Grade-6 Global Success stages and >= 50 curated questions in Neon', async () => {
    await ensureSchemaAndSeed();
    const settings = await getKingdomSettings();
    expect(settings.npc_name.length).toBeGreaterThan(0);
    expect(settings.active_session_id).toMatch(/^[0-9a-f-]{36}$/i);

    const sql = getSql();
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
