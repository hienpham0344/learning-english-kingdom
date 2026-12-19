import {
  ROYAL_RANKS,
  ROYAL_RANK_LIST,
  calculateRoyalRank,
  resolveRoyalRank,
} from '@/lib/constants';
import type { QuestionItem, QuestionType, RoyalRankInfo } from '@/types/kingdom';

export { ROYAL_RANKS, ROYAL_RANK_LIST, calculateRoyalRank, resolveRoyalRank };

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const VIETNAMESE_CHAR_FOLD_MAP: Record<string, string> = {
  đ: 'd',
  Đ: 'd',
  ơ: 'o',
  Ơ: 'o',
  ư: 'u',
  Ư: 'u',
  ă: 'a',
  Ă: 'a',
  â: 'a',
  Â: 'a',
  ê: 'e',
  Ê: 'e',
  ô: 'o',
  Ô: 'o',
};

/**
 * Normalizes an English answer from a Grade-6 student:
 * - normalizes smart quotes/apostrophes
 * - folds Vietnamese characters (đ->d, ư->u, ơ->o, etc.) and strips NFD diacritics
 * - strips leading/trailing punctuation and collapses internal spaces
 * - lowercases
 */
export function normalizeEnglishAnswer(raw: string): string {
  if (typeof raw !== 'string') {
    return '';
  }

  let text = raw
    .replace(/[’‘‛`´]/g, "'")
    .replace(/[“”]/g, '"')
    .trim();

  if (!text) {
    return '';
  }

  text = text.replace(/[đĐơƠưƯăĂâÂêÊôÔ]/g, (ch) => {
    // Strip tones first via NFD if needed, handled right after
    return VIETNAMESE_CHAR_FOLD_MAP[ch] ?? ch;
  });

  text = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

  // Remove punctuation around words while preserving internal apostrophes/hyphens (e.g. don't, hard-working, Nam's)
  text = text
    .replace(/^[.,!?;:"()[\]{}]+|[.,!?;:"()[\]{}]+$/g, '')
    .replace(/\s+([.,!?;:])/g, '$1')
    .replace(/[.,!?;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

/**
 * Reconstructs possible English strings when a Vietnamese student accidentally
 * leaves Unikey (Telex) turned on while typing English (e.g. "ưardrobe" -> "wardrobe",
 * "schôl" -> "school", "nơ" -> "now", "alưays" -> "always").
 */
export function buildUnikeyTelexCandidates(raw: string): string[] {
  if (typeof raw !== 'string' || !raw.trim()) {
    return [];
  }

  const baseNorm = normalizeEnglishAnswer(raw);
  const candidates = new Set<string>([baseNorm]);

  const lowered = raw
    .replace(/[’‘‛`´]/g, "'")
    .toLowerCase()
    .trim();

  // Decompose tone marks (s, f, r, x, j) while preserving base Vietnamese vowels (ă, â, ê, ô, ơ, ư, đ)
  // First strip only tone combining marks (\u0300 grave, \u0301 acute, \u0303 tilde, \u0309 hook, \u0323 dot below)
  const nfd = lowered.normalize('NFD');
  const toneStrippedNfc = nfd
    .replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '')
    .normalize('NFC');

  // Variant 1: ư -> w, ơ -> ow, ô -> oo, ă -> aw, â -> aa, ê -> ee
  const telexExpanded = toneStrippedNfc
    .replace(/đ/g, 'd')
    .replace(/ư/g, 'w')
    .replace(/ơ/g, 'ow')
    .replace(/ô/g, 'oo')
    .replace(/ă/g, 'aw')
    .replace(/â/g, 'aa')
    .replace(/ê/g, 'ee');
  candidates.add(normalizeEnglishAnswer(telexExpanded));

  // Variant 2: only ư -> w (for words like wardrobe, window, watch, homework, always)
  const wOnly = toneStrippedNfc.replace(/ư/g, 'w');
  candidates.add(normalizeEnglishAnswer(wOnly));

  // Variant 3: ư -> uw and ơ -> ow
  const uwVariant = toneStrippedNfc
    .replace(/ư/g, 'uw')
    .replace(/ơ/g, 'ow');
  candidates.add(normalizeEnglishAnswer(uwVariant));

  return Array.from(candidates).filter(Boolean);
}

export function normalizeTypingAnswer(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

type GradingQuestion = Pick<QuestionItem, 'questionType' | 'correctAnswer' | 'acceptedAnswers'>;

export function isAnswerCorrect(question: GradingQuestion, submitted: string): boolean;
export function isAnswerCorrect(
  questionType: QuestionType,
  studentAnswer: string,
  correctAnswer: string,
  acceptedAnswers?: string[] | null,
): boolean;
export function isAnswerCorrect(
  questionOrType: GradingQuestion | QuestionType,
  submitted: string,
  correctAnswer = '',
  acceptedAnswers?: string[] | null,
): boolean {
  const question = typeof questionOrType === 'string'
    ? { questionType: questionOrType, correctAnswer, acceptedAnswers }
    : questionOrType;

  if (question.questionType === 'typing') {
    const answer = normalizeTypingAnswer(submitted);
    if (!answer) return false;
    return [question.correctAnswer, ...(question.acceptedAnswers ?? [])].some(
      (target) => normalizeTypingAnswer(target) === answer,
    );
  }

  const target = normalizeEnglishAnswer(question.correctAnswer);
  if (!target) {
    return false;
  }

  const submittedNorm = normalizeEnglishAnswer(submitted);
  if (!submittedNorm) {
    return false;
  }

  if (submittedNorm === target) {
    return true;
  }

  // For fill_blank and word_order, also tolerate Unikey Telex vowel transformations
  if (question.questionType === 'fill_blank' || question.questionType === 'word_order') {
    const candidates = buildUnikeyTelexCandidates(submitted);
    if (candidates.includes(target)) {
      return true;
    }
  }

  return false;
}

function deterministicSeedFromText(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function shuffleWithRandom<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates scrambled uppercase letter tiles for `fill_blank` questions,
 * stripping spaces (UI handles space slots automatically) and adding 2-3 distractor letters.
 */
export function buildLetterTiles(correctAnswer: string): string[] {
  const clean = (correctAnswer || '').trim().replace(/\s+/g, '').toUpperCase();
  const baseChars = Array.from(clean);
  if (baseChars.length === 0) {
    return ['A', 'B', 'C'];
  }

  const distractorCount = baseChars.length <= 7 ? 3 : 2;
  const present = new Set(baseChars);
  const pool = Array.from(ALPHABET).filter((ch) => !present.has(ch));
  const seed = deterministicSeedFromText(clean);

  const distractors: string[] = [];
  if (pool.length > 0) {
    for (let i = 0; i < distractorCount; i += 1) {
      const idx = (seed + i * 7) % pool.length;
      distractors.push(pool[idx]);
    }
  }

  const combined = [...baseChars, ...distractors];
  const shuffled = shuffleWithRandom(combined);

  // Ensure the leading prefix doesn't accidentally match exact unscrambled order
  if (
    baseChars.length > 1 &&
    shuffled.slice(0, baseChars.length).join('') === baseChars.join('')
  ) {
    const swapIdx = shuffled.findIndex((ch) => ch !== shuffled[0]);
    if (swapIdx > 0) {
      [shuffled[0], shuffled[swapIdx]] = [shuffled[swapIdx], shuffled[0]];
    }
  }

  return shuffled;
}

/**
 * Generates shuffled word tokens for `word_order` questions, guaranteed not to be
 * in exact solved order when there are at least 2 distinct tokens.
 */
export function buildWordTokens(
  correctAnswer: string,
  options?: string[] | null,
): string[] {
  const solvedTokens =
    options && options.length > 1
      ? options.map((item) => item.trim()).filter(Boolean)
      : (correctAnswer || '').trim().split(/\s+/).filter(Boolean);

  if (solvedTokens.length <= 1) {
    return [...solvedTokens];
  }

  const shuffled = shuffleWithRandom(solvedTokens);
  const solvedJoined = solvedTokens.join(' ');

  if (shuffled.join(' ') === solvedJoined) {
    // Find two distinct tokens to swap so it is guaranteed not in solved order
    for (let i = 0; i < shuffled.length - 1; i += 1) {
      for (let j = i + 1; j < shuffled.length; j += 1) {
        if (shuffled[i] !== shuffled[j]) {
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
          return shuffled;
        }
      }
    }
  }

  return shuffled;
}

export const MAX_SCORE_SCALE = 10 as const;

export function roundScore10(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.min(MAX_SCORE_SCALE, Math.max(0, value));
  const rounded = Math.round(clamped * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

export function computeScore10(correctCount: number, totalQuestions: number): number {
  if (
    !Number.isFinite(correctCount) ||
    !Number.isFinite(totalQuestions) ||
    correctCount <= 0 ||
    totalQuestions <= 0
  ) {
    return 0;
  }
  const ratio = Math.min(correctCount, totalQuestions) / totalQuestions;
  return roundScore10(ratio * MAX_SCORE_SCALE);
}

export function formatScore10(score: number): string {
  const normalized = Number.isFinite(score)
    ? Math.round(Math.max(0, score) * 100) / 100
    : 0;
  const safe = normalized === 0 ? 0 : normalized;
  return safe.toLocaleString('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export interface ScoreBattleRunInput {
  correctPoints: number;
  correctCount: number;
  totalQuestions: number;
  heartsLeft: number;
  maxCombo: number;
}

export interface ScoreBattleRunResult {
  cleared: boolean;
  runScore: number;
  stars: number;
}

export function scoreBattleRun(input: ScoreBattleRunInput): ScoreBattleRunResult {
  const { correctCount, totalQuestions, heartsLeft } = input;

  if (heartsLeft <= 0 || correctCount <= 0 || totalQuestions <= 0) {
    return {
      cleared: false,
      runScore: 0,
      stars: 0,
    };
  }

  const clampedHearts = Math.min(Math.max(0, Math.floor(heartsLeft)), 5);
  const runScore = computeScore10(correctCount, totalQuestions);

  let stars = 1;
  if (correctCount === totalQuestions && clampedHearts >= 4) {
    stars = 3;
  } else if (correctCount >= Math.ceil(totalQuestions * 0.7)) {
    stars = 2;
  }

  return {
    cleared: true,
    runScore,
    stars,
  };
}

export function computeAntiFarmBestScore(
  previousBestScore: number,
  runScore: number,
): { bestScore: number; isNewRecord: boolean; scoreDelta: number } {
  const prevRaw = Number.isFinite(previousBestScore)
    ? Math.round(Math.max(0, previousBestScore) * 100) / 100
    : 0;
  const prev = prevRaw === 0 ? 0 : prevRaw;
  const currRaw = Number.isFinite(runScore)
    ? Math.round(Math.max(0, runScore) * 100) / 100
    : 0;
  const current = currRaw === 0 ? 0 : currRaw;
  const bestScore = Math.max(prev, current);
  const deltaRaw = Math.round((bestScore - prev) * 100) / 100;
  return {
    bestScore,
    isNewRecord: current > prev,
    scoreDelta: deltaRaw === 0 ? 0 : deltaRaw,
  };
}

export function assignLeaderboardRanks<
  T extends { totalScore: number },
>(entries: readonly T[]): Array<T & { position: number; rank: RoyalRankInfo }> {
  return entries.map((entry, idx) => {
    const position = idx + 1;
    return {
      ...entry,
      position,
      rank: resolveRoyalRank(entry.totalScore, position),
    };
  });
}
