import type { QuestionItem } from '@/types/kingdom';

/**
 * Normalizes an English answer string while stripping Vietnamese accents/diacritics
 * so Grade 6 students with Unikey enabled are never penalized unfairly.
 */
export function normalizeEnglishClient(raw: string): string {
  return raw
    .trim()
    .replace(/[\u2018\u2019\u02BC`]/g, "'")
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.?!,;]+$/g, '')
    .trim()
    .toLowerCase();
}

/**
 * Reconstructs candidate English strings when Unikey Telex turns oo->ô, ow->ơ, aw->ă, ee->ê, w->ư, dd->đ.
 */
function buildTelexCandidatesClient(raw: string): string[] {
  const base = normalizeEnglishClient(raw);
  const candidates = new Set<string>([base]);

  const lowered = raw
    .replace(/[\u2018\u2019\u02BC`´]/g, "'")
    .toLowerCase()
    .trim();

  // Strip only Vietnamese tone marks (grave, acute, tilde, hook, dot-below) while keeping circumflex/horn/breve
  const toneStripped = lowered
    .normalize('NFD')
    .replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '')
    .normalize('NFC');

  const telexExpanded = toneStripped
    .replace(/đ/g, 'd')
    .replace(/ư/g, 'w')
    .replace(/ơ/g, 'ow')
    .replace(/ô/g, 'oo')
    .replace(/ă/g, 'aw')
    .replace(/â/g, 'aa')
    .replace(/ê/g, 'ee');
  candidates.add(normalizeEnglishClient(telexExpanded));

  candidates.add(normalizeEnglishClient(toneStripped.replace(/ư/g, 'w')));
  candidates.add(
    normalizeEnglishClient(
      toneStripped.replace(/ư/g, 'uw').replace(/ơ/g, 'ow'),
    ),
  );

  return Array.from(candidates).filter(Boolean);
}

function stripOptionLetterPrefix(text: string): string {
  return text.replace(/^[A-Da-d]\s*[.):-]\s*/, '').trim();
}

export interface AnswerCheckOutcome {
  isCorrect: boolean;
  /** Answer string safe to submit to server anti-cheat endpoint */
  submissionAnswer: string;
}

export function evaluateStudentAnswer(
  question: QuestionItem,
  studentRaw: string,
  chosenOptionIndex?: number,
): AnswerCheckOutcome {
  const trimmedStudent = studentRaw.trim();
  const targetRaw = question.correctAnswer.trim();

  if (question.questionType === 'multiple_choice') {
    const options = question.options ?? [];
    const upperTarget = targetRaw.toUpperCase();

    // Case 1: correctAnswer stored as letter A/B/C/D while options are text
    if (
      ['A', 'B', 'C', 'D'].includes(upperTarget) &&
      !options.some((opt) => opt.trim().toUpperCase() === upperTarget)
    ) {
      const expectedIdx = upperTarget.charCodeAt(0) - 65;
      const isRight = chosenOptionIndex === expectedIdx;
      return {
        isCorrect: isRight,
        submissionAnswer: isRight ? targetRaw : trimmedStudent,
      };
    }

    // Case 2: standard full-option string match (with or without "A. " prefix)
    const normStudent = normalizeEnglishClient(trimmedStudent);
    const normTarget = normalizeEnglishClient(targetRaw);
    const normStudentStripped = normalizeEnglishClient(
      stripOptionLetterPrefix(trimmedStudent),
    );
    const normTargetStripped = normalizeEnglishClient(
      stripOptionLetterPrefix(targetRaw),
    );

    const isRight =
      normStudent === normTarget ||
      (normStudentStripped.length > 0 &&
        normStudentStripped === normTargetStripped);

    return {
      isCorrect: isRight,
      submissionAnswer: isRight ? targetRaw : trimmedStudent,
    };
  }

  // fill_blank and word_order: Unikey diacritic + full Telex expansion check
  const normTarget = normalizeEnglishClient(targetRaw);
  const telexCandidates = buildTelexCandidatesClient(trimmedStudent);
  const matchedCandidate = telexCandidates.find((c) => c === normTarget);

  if (matchedCandidate !== undefined) {
    return {
      isCorrect: true,
      submissionAnswer: matchedCandidate,
    };
  }

  return {
    isCorrect: false,
    submissionAnswer: trimmedStudent,
  };
}

export interface LetterSlotSpec {
  slotIndex: number;
  isFixed: boolean;
  fixedChar: string;
}

export interface LetterTileSpec {
  id: string;
  char: string;
}

/**
 * Prepares answer slots (auto-handling spaces and fixed punctuation) and clickable 16-bit letter tiles.
 */
export function prepareLetterTilesData(
  correctAnswer: string,
  providedTiles?: string[] | null,
): { slots: LetterSlotSpec[]; pool: LetterTileSpec[] } {
  const cleanTarget = correctAnswer.trim().replace(/\s+/g, ' ');
  const upperChars = Array.from(cleanTarget.toUpperCase());

  // Filter out empty / space tiles from server pool because space gaps are auto-filled visually
  const rawPool = (providedTiles ?? [])
    .map((t) => t.trim().toUpperCase())
    .filter((t) => t.length > 0);

  const slots: LetterSlotSpec[] = upperChars.map((ch, idx) => {
    // Space is always an automatic word separator slot
    if (ch === ' ') {
      return { slotIndex: idx, isFixed: true, fixedChar: ' ' };
    }
    // Punctuation like apostrophe or hyphen is auto-filled unless explicitly in tile pool
    const isAlphaNum = /^[A-Z0-9]$/.test(ch);
    if (!isAlphaNum && !rawPool.includes(ch)) {
      return { slotIndex: idx, isFixed: true, fixedChar: ch };
    }
    return { slotIndex: idx, isFixed: false, fixedChar: '' };
  });

  // Guarantee every fillable character exists in our tile pool
  const requiredChars = upperChars.filter((_, idx) => !slots[idx].isFixed);
  const finalChars = [...rawPool];

  const availableCounts = new Map<string, number>();
  for (const ch of finalChars) {
    availableCounts.set(ch, (availableCounts.get(ch) ?? 0) + 1);
  }

  for (const req of requiredChars) {
    const count = availableCounts.get(req) ?? 0;
    if (count > 0) {
      availableCounts.set(req, count - 1);
    } else {
      finalChars.push(req);
    }
  }

  // If server did not provide tiles at all, add 2 deterministic distractor letters & scramble
  if (rawPool.length === 0) {
    const distractors = ['E', 'S', 'T', 'R', 'N', 'L', 'A', 'O'];
    let added = 0;
    for (const d of distractors) {
      if (!finalChars.includes(d)) {
        finalChars.push(d);
        added += 1;
        if (added >= 2) break;
      }
    }
    // Deterministic Fisher-Yates seeded by target length + char codes
    let seed = upperChars.reduce((acc, c, i) => acc + c.charCodeAt(0) * (i + 3), 17);
    for (let i = finalChars.length - 1; i > 0; i -= 1) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const j = seed % (i + 1);
      [finalChars[i], finalChars[j]] = [finalChars[j], finalChars[i]];
    }
  }

  const pool: LetterTileSpec[] = finalChars.map((char, index) => ({
    id: `tile-${index}-${char}`,
    char,
  }));

  return { slots, pool };
}

export interface WordChipSpec {
  id: string;
  word: string;
}

export function prepareWordOrderTokens(
  correctAnswer: string,
  providedTokens?: string[] | null,
): WordChipSpec[] {
  let words =
    providedTokens && providedTokens.length > 0
      ? [...providedTokens]
      : correctAnswer
          .trim()
          .replace(/[.?!]+$/g, '')
          .split(/\s+/)
          .filter(Boolean);

  if ((!providedTokens || providedTokens.length === 0) && words.length > 1) {
    const original = words.join(' ');
    let seed = words.reduce((acc, w, i) => acc + w.length * (i + 7), 29);
    const shuffled = [...words];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const j = seed % (i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (shuffled.join(' ') === original) {
      [shuffled[0], shuffled[shuffled.length - 1]] = [
        shuffled[shuffled.length - 1],
        shuffled[0],
      ];
    }
    words = shuffled;
  }

  return words.map((word, idx) => ({
    id: `word-${idx}-${word}`,
    word,
  }));
}
