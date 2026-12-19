import {
  buildLetterTiles,
  buildWordTokens,
  computeAntiFarmBestScore,
  isAnswerCorrect,
  resolveRoyalRank,
  scoreBattleRun,
} from '@/lib/ranking';
import {
  computeSpeedRaidBonus,
  type CompleteStageGameRoomResponse,
  type RoomLeaderboardEntry,
  type RoomPlayerProfile,
  type StageGameRoomDetail,
} from '@/types/game-room';
import type { BattleAnswerSubmission, QuestionItem, QuestionType } from '@/types/kingdom';

export const SPEED_ARENA_MAX_HEARTS = 3 as const;
export const SPEED_ARENA_QUESTION_MS = 15_000 as const;

export type SpeedQuestionInputMode =
  | 'options'
  | 'word_tokens'
  | 'letter_tiles'
  | 'typing';

export interface ResolvedSpeedQuestionMode {
  mode: SpeedQuestionInputMode;
  options: string[];
  wordTokens: string[];
  letterTiles: string[];
  wordSlotLengths: number[];
  totalLetterCount: number;
}

/**
 * Determines the primary interactive input mode for any `QuestionItem` in a teacher bank
 * (`multiple_choice`, `true_false`, `fill_blank`, `word_order`, `spelling`, `typing`)
 * so 100% of bank questions are playable in `SpeedArenaGame`.
 */
export function resolveSpeedQuestionMode(
  question: QuestionItem,
): ResolvedSpeedQuestionMode {
  const rawType = String(question.questionType ?? '').trim().toLowerCase();
  const cleanOptions = (question.options ?? [])
    .map((item) => String(item ?? '').trim())
    .filter(Boolean);

  if (rawType === 'word_order') {
    const tokens =
      question.wordTokens && question.wordTokens.length > 0
        ? question.wordTokens.map((t) => String(t).trim()).filter(Boolean)
        : buildWordTokens(question.correctAnswer, cleanOptions);

    return {
      mode: tokens.length > 0 ? 'word_tokens' : 'typing',
      options: [],
      wordTokens: tokens,
      letterTiles: [],
      wordSlotLengths: [],
      totalLetterCount: 0,
    };
  }

  if (rawType === 'multiple_choice' || rawType === 'true_false') {
    const effectiveOptions =
      cleanOptions.length > 0
        ? cleanOptions
        : rawType === 'true_false'
          ? ['True', 'False']
          : [];

    return {
      mode: effectiveOptions.length > 0 ? 'options' : 'typing',
      options: effectiveOptions,
      wordTokens: [],
      letterTiles: [],
      wordSlotLengths: [],
      totalLetterCount: 0,
    };
  }

  if (rawType === 'fill_blank' || rawType === 'spelling') {
    // If a custom fill_blank bank supplied explicit multiple-choice options and no letterTiles, honor options
    if (
      cleanOptions.length >= 2 &&
      (!question.letterTiles || question.letterTiles.length === 0)
    ) {
      return {
        mode: 'options',
        options: cleanOptions,
        wordTokens: [],
        letterTiles: [],
        wordSlotLengths: [],
        totalLetterCount: 0,
      };
    }

    const tiles =
      question.letterTiles && question.letterTiles.length > 0
        ? question.letterTiles.map((ch) => String(ch).trim().toUpperCase()).filter(Boolean)
        : buildLetterTiles(question.correctAnswer);

    const words = String(question.correctAnswer ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const wordSlotLengths = words.map((w) => Array.from(w).length);
    const totalLetterCount = wordSlotLengths.reduce((acc, len) => acc + len, 0);

    return {
      mode: tiles.length > 0 ? 'letter_tiles' : 'typing',
      options: [],
      wordTokens: [],
      letterTiles: tiles,
      wordSlotLengths,
      totalLetterCount,
    };
  }

  // `typing` or unknown custom type: support options if explicitly present, else typing
  if (cleanOptions.length >= 2 && rawType !== 'typing') {
    return {
      mode: 'options',
      options: cleanOptions,
      wordTokens: [],
      letterTiles: [],
      wordSlotLengths: [],
      totalLetterCount: 0,
    };
  }

  return {
    mode: 'typing',
    options: [],
    wordTokens: [],
    letterTiles: [],
    wordSlotLengths: [],
    totalLetterCount: 0,
  };
}

/**
 * Assembles picked letter tiles back into an answer string, automatically reinserting spaces
 * at the exact word boundaries of `correctAnswer` (since `buildLetterTiles` strips whitespace).
 */
export function assembleLetterTilesAnswer(
  pickedLetters: readonly string[],
  correctAnswerTemplate: string,
): string {
  if (pickedLetters.length === 0) return '';
  const words = String(correctAnswerTemplate ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length <= 1) {
    return pickedLetters.join('');
  }

  const slotLengths = words.map((w) => Array.from(w).length);
  const chunks: string[] = [];
  let cursor = 0;

  for (let i = 0; i < slotLengths.length; i += 1) {
    if (cursor >= pickedLetters.length) break;
    const len = slotLengths[i];
    const isLastSlot = i === slotLengths.length - 1;
    const slice = isLastSlot
      ? pickedLetters.slice(cursor)
      : pickedLetters.slice(cursor, cursor + len);
    if (slice.length > 0) {
      chunks.push(slice.join(''));
    }
    cursor += len;
  }

  return chunks.join(' ');
}

/**
 * Assembles picked word tokens into a single space-separated sentence.
 */
export function assembleWordTokensAnswer(
  pickedTokens: readonly string[],
): string {
  return pickedTokens
    .map((token) => String(token ?? '').trim())
    .filter(Boolean)
    .join(' ');
}

/**
 * Grades any `QuestionItem` (including runtime `'true_false'` / `'spelling'` aliases)
 * consistently with server `isAnswerCorrect`.
 */
export function evaluateSpeedArenaAnswer(
  question: QuestionItem,
  submittedAnswer: string,
): boolean {
  const rawType = String(question.questionType ?? '').trim().toLowerCase();
  const normalizedType: QuestionType =
    rawType === 'true_false'
      ? 'multiple_choice'
      : rawType === 'spelling'
        ? 'fill_blank'
        : question.questionType;

  return isAnswerCorrect(
    {
      questionType: normalizedType,
      correctAnswer: question.correctAnswer,
      acceptedAnswers: question.acceptedAnswers,
    },
    submittedAnswer,
  );
}

export function computeBossHpState(
  totalQuestions: number,
  correctCount: number,
): { maxHp: number; currentHp: number; hpRatio: number } {
  const maxHp = Math.max(1, totalQuestions * 100);
  const damage = Math.min(maxHp, Math.max(0, correctCount) * 100);
  const currentHp = Math.max(0, maxHp - damage);
  return {
    maxHp,
    currentHp,
    hpRatio: maxHp > 0 ? currentHp / maxHp : 0,
  };
}

/**
 * Builds a deterministic local fallback `CompleteStageGameRoomResponse` if needed
 * and lets tests verify end-to-end Speed Raid scoring + speed bonus calculation.
 */
export function buildLocalSpeedRaidResult(input: {
  room: StageGameRoomDetail;
  player: RoomPlayerProfile;
  questions: readonly QuestionItem[];
  answers: readonly BattleAnswerSubmission[];
  heartsLeft: number;
  maxCombo: number;
  timeSpentMs: number;
}): CompleteStageGameRoomResponse {
  const { room, player, questions, answers, heartsLeft, maxCombo, timeSpentMs } =
    input;
  const answerByQuestionId = new Map<string, string>();
  for (const item of answers) {
    answerByQuestionId.set(item.questionId, item.answer);
  }

  let correctCount = 0;
  let correctPoints = 0;
  for (const q of questions) {
    const submitted = answerByQuestionId.get(q.id) ?? '';
    if (evaluateSpeedArenaAnswer(q, submitted)) {
      correctCount += 1;
      correctPoints += Math.max(0, q.points || 100);
    }
  }

  const baseScored = scoreBattleRun({
    correctPoints,
    correctCount,
    totalQuestions: questions.length,
    heartsLeft,
    maxCombo,
  });

  const clampedTimeMs = Math.max(1, Math.floor(timeSpentMs));
  const speedBonus = computeSpeedRaidBonus({
    gameMode: room.gameMode,
    cleared: baseScored.cleared,
    correctCount,
    totalQuestions: questions.length,
    timeSpentMs: clampedTimeMs,
  });

  const runScore = baseScored.cleared ? baseScored.runScore + speedBonus : 0;
  const antiFarm = computeAntiFarmBestScore(player.bestScore, runScore);
  const nextBestTimeMs =
    baseScored.cleared && runScore > 0
      ? antiFarm.isNewRecord || player.bestTimeMs == null
        ? clampedTimeMs
        : runScore === antiFarm.bestScore
          ? Math.min(player.bestTimeMs, clampedTimeMs)
          : player.bestTimeMs
      : player.bestTimeMs;

  const updatedPlayer: RoomPlayerProfile = {
    ...player,
    bestScore: antiFarm.bestScore,
    lastScore: runScore,
    stars: Math.max(player.stars, baseScored.stars),
    attempts: player.attempts + 1,
    cleared: player.cleared || baseScored.cleared,
    bestCorrectCount: Math.max(player.bestCorrectCount, correctCount),
    totalQuestions: questions.length,
    bestCombo: Math.max(player.bestCombo, maxCombo),
    bestHeartsLeft: Math.max(player.bestHeartsLeft, Math.max(0, heartsLeft)),
    bestTimeMs: nextBestTimeMs,
    updatedAt: new Date().toISOString(),
  };

  // Merge updated player into room leaderboard and sort by canonical room comparator
  const existingOthers = room.leaderboard.filter(
    (entry) => entry.playerId !== player.id,
  );
  const mergedRaw: RoomLeaderboardEntry[] = [
    ...existingOthers,
    {
      playerId: updatedPlayer.id,
      position: 1,
      displayName: updatedPlayer.displayName,
      avatarId: updatedPlayer.avatarId,
      avatarUrl: updatedPlayer.avatarUrl,
      bestScore: updatedPlayer.bestScore,
      stars: updatedPlayer.stars,
      attempts: updatedPlayer.attempts,
      cleared: updatedPlayer.cleared,
      bestCorrectCount: updatedPlayer.bestCorrectCount,
      totalQuestions: updatedPlayer.totalQuestions,
      bestCombo: updatedPlayer.bestCombo,
      bestTimeMs: updatedPlayer.bestTimeMs,
      rank: updatedPlayer.rank,
      updatedAt: updatedPlayer.updatedAt,
    },
  ];

  mergedRaw.sort((a, b) => {
    if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
    if (a.cleared !== b.cleared) return a.cleared ? -1 : 1;
    if (b.stars !== a.stars) return b.stars - a.stars;
    const aTime = a.bestTimeMs ?? 2147483647;
    const bTime = b.bestTimeMs ?? 2147483647;
    if (aTime !== bTime) return aTime - bTime;
    if (a.updatedAt !== b.updatedAt) return a.updatedAt.localeCompare(b.updatedAt);
    return a.playerId.localeCompare(b.playerId);
  });

  const sortedLeaderboard: RoomLeaderboardEntry[] = mergedRaw.map((row, idx) => {
    const position = idx + 1;
    return {
      ...row,
      position,
      rank: resolveRoyalRank(row.bestScore, position),
    };
  });

  const selfEntry = sortedLeaderboard.find((row) => row.playerId === player.id);
  const finalPosition = selfEntry?.position ?? 1;
  const finalRank = selfEntry?.rank ?? resolveRoyalRank(antiFarm.bestScore, finalPosition);

  updatedPlayer.position = finalPosition;
  updatedPlayer.rank = finalRank;

  return {
    roomId: room.id,
    roomCode: room.roomCode,
    gameMode: room.gameMode,
    cleared: baseScored.cleared,
    baseRunScore: baseScored.runScore,
    speedBonus,
    runScore,
    bestScore: antiFarm.bestScore,
    isNewRecord: antiFarm.isNewRecord,
    stars: baseScored.stars,
    correctCount,
    totalQuestions: questions.length,
    totalScore: antiFarm.bestScore,
    rank: finalRank,
    position: finalPosition,
    timeSpentMs: clampedTimeMs,
    attempts: updatedPlayer.attempts,
    player: updatedPlayer,
    leaderboard: sortedLeaderboard,
  };
}
