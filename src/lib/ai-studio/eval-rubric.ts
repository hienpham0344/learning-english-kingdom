import { retrieveCurriculumContext } from '@/lib/curriculum';
import { validateAndRepairStageDraft } from '@/lib/ai-studio/harness';
import { normalizeEnglishAnswer, normalizeTypingAnswer } from '@/lib/ranking';
import type { DraftQuestion, HarnessReport, StageDraft } from '@/types/ai-studio';

export type EvalGrade = 'A' | 'B' | 'C' | 'D' | 'F';

export type EvalDimensionKey =
  | 'structuralValidity'
  | 'antiSpoilerIntegrity'
  | 'curriculumAlignment'
  | 'cefrGrade6Readability'
  | 'distractorQuality'
  | 'explanationPedagogy';

export interface EvalDimensionScore {
  score: number;
  maxScore: number;
  notes: string[];
}

export interface StageEvalScorecard {
  overallScore: number;
  grade: EvalGrade;
  passed: boolean;
  dimensions: Record<EvalDimensionKey, EvalDimensionScore> & Record<string, EvalDimensionScore>;
  findings: string[];
}

export interface EvaluateStageDraftOptions {
  harnessReport?: HarnessReport;
}

const GENERIC_BRIEF_STOPWORDS = new Set([
  'unit',
  'bai',
  'lop',
  'grade',
  'global',
  'success',
  'sgk',
  'tieng',
  'anh',
  'english',
  'cau',
  'hoi',
  'question',
  'questions',
  'soan',
  'tao',
  'luyen',
  'tap',
  'trac',
  'nghiem',
  'dien',
  'sap',
  'xep',
  'chon',
  'dap',
  'ung',
  'theo',
  'cho',
  'hoc',
  'sinh',
  'voi',
  'cac',
  'dang',
  'muc',
  'easy',
  'medium',
  'hard',
  'vocabulary',
  'grammar',
  'communication',
  'mixed',
  'multiple',
  'choice',
  'fill',
  'blank',
  'word',
  'order',
  'typing',
  'the',
  'and',
  'for',
  'are',
  'was',
  'were',
  'has',
  'have',
  'had',
  'with',
  'from',
  'that',
  'this',
  'these',
  'those',
  'which',
  'into',
  'onto',
  'upon',
  'within',
  'across',
  'throughout',
  'during',
  'about',
  'they',
  'their',
  'them',
  'you',
  'your',
  'our',
  'his',
  'her',
  'its',
  'she',
  'him',
  'not',
  'most',
  'more',
  'very',
  'cua',
  'trong',
  'nhung',
  'mot',
]);

const GRADE6_ALLOWED_LONG_WORDS = new Set([
  'neighbourhood',
  'neighborhood',
  'communication',
  'international',
  'grandparents',
  'skateboarding',
  'entertainment',
  'congratulations',
  'environmental',
  'supermarkets',
  'personalities',
  'uncountable',
  'prepositions',
  'conjunctions',
  'imperatives',
  'exclamations',
  'possessives',
  'superlatives',
  'comparatives',
  'conditional',
  'documentary',
  'traditional',
  'celebration',
  'comfortable',
  'interesting',
  'intelligent',
  'hardworking',
  'environment',
  'temperature',
  'electricity',
  'dishwasher',
  'refrigerator',
  'countryside',
]);

const VIETNAMESE_DIACRITIC_RE = /[\u00C0-\u024F\u1E00-\u1EFFđĐ]/u;
const VIETNAMESE_PEDAGOGY_WORDS_RE =
  /\b(vi|nen|dung|thi|nghia|la|cau|tu|sau|truoc|chu ngu|dong tu|danh tu|tinh tu|trang tu|gioi tu|mao tu|cau truc|cong thuc|dap an|hien tai|qua khu|tuong lai|so it|so nhieu|so sanh|so huu|menh de|khuyen|bat buoc)\b/i;

const PLACEHOLDER_EXPLANATION_RE =
  /^(?:ok|okay|good|correct|right|yes|no|todo|tbd|n\/a|none|null|test|placeholder|giai thich|loi giai|dap an|dap an dung|xem dap an)\.?$/i;

const AUTO_FILLED_BARE_EXPLANATION_RE =
  /^(?:Đáp án đúng là|Câu hoàn chỉnh là)\s+[“"'][^”"']+[”"']\.?$/u;

const TRIVIAL_OPTION_LABEL_RE =
  /^(?:(?:option|choice|dap an|lua chon)\s*[a-d1-4]|n\/a|none|null|todo|tbd|placeholder|\?+|\.{2,})$/i;

function clampScore(value: number, maxScore: number): number {
  return Math.max(0, Math.min(maxScore, Math.round(value)));
}

function foldVi(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd');
}

function tokenizeWords(value: string): string[] {
  return foldVi(value)
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function wordBoundaryText(value: string): string {
  return normalizeTypingAnswer(value)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function leaksAnswer(text: string | undefined, answer: string): boolean {
  if (!text || !answer) return false;
  const key = wordBoundaryText(answer);
  if (!key) return false;
  const hay = wordBoundaryText(text);
  return Boolean(hay && ` ${hay} `.includes(` ${key} `));
}

function hasUnderscoreHintLeak(prompt: string): boolean {
  return /_[^_\n]*[\p{L}\p{N}][^_\n]*_/u.test(prompt.replace(/_{3,}/g, ' '));
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function computeGrade(score: number): EvalGrade {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

function scoreStructuralValidity(
  draft: StageDraft,
  harnessReport: HarnessReport,
): EvalDimensionScore {
  const maxScore = 25;
  const notes: string[] = [];
  const total = draft.questions.length;

  if (total === 0) {
    return {
      score: 0,
      maxScore,
      notes: ['Đề nháp chưa có câu hỏi nào.'],
    };
  }

  let score = maxScore;

  if (harnessReport.invalidCount > 0) {
    const ratioPenalty = (harnessReport.invalidCount / Math.max(1, total)) * 18;
    const countPenalty = harnessReport.invalidCount * 4;
    score -= ratioPenalty + countPenalty;
    notes.push(`Có ${harnessReport.invalidCount}/${total} câu không đạt kiểm định cấu trúc.`);
  }

  if (harnessReport.autoRepairedCount > 0) {
    const repairPenalty = Math.min(6, harnessReport.autoRepairedCount * 1.5);
    score -= repairPenalty;
    notes.push(`Harness phải tự động sửa nhẹ ${harnessReport.autoRepairedCount} câu.`);
  }

  for (const warning of harnessReport.warnings) {
    if (warning === 'Đã chuẩn hóa thông tin ải.') {
      score -= 1;
    } else {
      score -= 4;
      notes.push(`Cảnh báo cấu trúc: ${warning}`);
    }
  }

  if (!harnessReport.valid) {
    score = Math.min(score, 12);
    if (!notes.length) {
      notes.push('Bản nháp chưa vượt qua kiểm định harness tổng thể.');
    }
  } else if (!notes.length) {
    notes.push('100% câu hỏi hợp lệ cấu trúc, không có lỗi schema.');
  }

  return {
    score: clampScore(score, maxScore),
    maxScore,
    notes,
  };
}

function scoreAntiSpoilerIntegrity(
  draft: StageDraft,
  harnessReport: HarnessReport,
): EvalDimensionScore {
  const maxScore = 20;
  const notes: string[] = [];
  if (!draft.questions.length) {
    return { score: 0, maxScore, notes: ['Không có câu hỏi để kiểm tra chống lộ đáp án.'] };
  }

  let score = maxScore;
  const seenPrompts = new Set<string>();
  let promptLeakCount = 0;
  let ttsLeakCount = 0;
  let duplicatePromptCount = 0;
  let unshuffledOrderCount = 0;

  draft.questions.forEach((q, idx) => {
    const check = harnessReport.perQuestion[idx];
    const answers = [q.correctAnswer, ...(q.acceptedAnswers ?? [])].filter(Boolean);
    const promptKey = normalizeEnglishAnswer(q.prompt);

    if (promptKey && seenPrompts.has(promptKey)) {
      duplicatePromptCount += 1;
      score -= 7;
    } else if (promptKey) {
      seenPrompts.add(promptKey);
    }

    if (q.type === 'fill_blank') {
      if (!q.prompt.includes('___')) {
        score -= 5;
        notes.push(`Câu ${idx + 1} (fill_blank) thiếu ký hiệu chỗ trống ___.`);
      }
      if (answers.some((ans) => leaksAnswer(q.prompt, ans)) || hasUnderscoreHintLeak(q.prompt)) {
        promptLeakCount += 1;
        score -= 9;
      }
      if (answers.some((ans) => leaksAnswer(q.hintVi, ans))) {
        promptLeakCount += 1;
        score -= 6;
      }
    } else if (q.type === 'typing') {
      if (answers.some((ans) => leaksAnswer(q.prompt, ans))) {
        promptLeakCount += 1;
        score -= 7;
      }
    }

    const rawTtsLeak = answers.some((ans) => leaksAnswer(q.ttsText, ans));
    const repairedTtsLeak = check?.repairs.includes('Xóa nội dung đọc làm lộ đáp án.') ?? false;
    if (rawTtsLeak) {
      ttsLeakCount += 1;
      score -= 6;
    } else if (repairedTtsLeak) {
      ttsLeakCount += 1;
      score -= 3;
    }

    if (q.type === 'word_order') {
      const tokens = q.wordBank?.length ? q.wordBank : q.options;
      const joinedRaw = tokens.join(' ').trim();
      const repairedOrder = check?.repairs.includes('Tạo lại các thẻ từ đã đảo thứ tự.') ?? false;
      if (
        tokens.length < 3 ||
        !joinedRaw ||
        joinedRaw === q.correctAnswer.trim() ||
        normalizeEnglishAnswer(joinedRaw) === normalizeEnglishAnswer(q.correctAnswer)
      ) {
        unshuffledOrderCount += 1;
        score -= 8;
      } else if (repairedOrder) {
        unshuffledOrderCount += 1;
        score -= 3;
      }
    }
  });

  if (promptLeakCount > 0) {
    notes.push(`Phát hiện ${promptLeakCount} lỗi lộ đáp án trực tiếp trong đề bài/gợi ý.`);
  }
  if (ttsLeakCount > 0) {
    notes.push(`Phát hiện ${ttsLeakCount} trường hợp ttsText làm lộ đáp án.`);
  }
  if (duplicatePromptCount > 0) {
    notes.push(`Có ${duplicatePromptCount} câu hỏi bị trùng lặp nội dung đề.`);
  }
  if (unshuffledOrderCount > 0) {
    notes.push(`Có ${unshuffledOrderCount} câu word_order chưa xáo trộn thẻ từ hợp lệ.`);
  }
  if (!notes.length) {
    notes.push('Không lộ đáp án, không trùng đề, các thẻ word_order đã xáo trộn tốt.');
  }

  return {
    score: clampScore(score, maxScore),
    maxScore,
    notes,
  };
}

function buildCurriculumTargetTokens(draft: StageDraft) {
  const rag = retrieveCurriculumContext({
    topic: draft.brief.topic,
    rawNotes: draft.brief.rawNotes,
    knowledgeFocus: draft.brief.knowledgeFocus,
    difficultyLevel: draft.brief.difficultyLevel,
    questionCount: draft.brief.questionCount,
    preferredTypes: draft.brief.preferredTypes,
  });

  const phrases = new Set<string>();
  const tokens = new Set<string>();

  const addText = (text: string | undefined, keepPhrase = false) => {
    if (!text) return;
    const folded = foldVi(text).trim();
    if (keepPhrase && folded.length >= 3 && folded.length <= 48) {
      phrases.add(folded);
    }
    for (const token of tokenizeWords(text)) {
      if (token.length >= 3 && !GENERIC_BRIEF_STOPWORDS.has(token) && !/^\d+$/.test(token)) {
        tokens.add(token);
      }
    }
  };

  for (const unit of rag.units) {
    addText(unit.titleEn, true);
    addText(unit.titleVi, true);
    for (const kw of unit.keywords) addText(kw, true);
    for (const vocab of unit.vocabulary) {
      addText(vocab.word, true);
      addText(vocab.meaningVi, true);
      addText(vocab.exampleEn, false);
    }
    for (const gp of unit.grammarPoints) {
      addText(gp.nameVi, false);
      addText(gp.formula, false);
      for (const ex of gp.examplesEn) addText(ex, false);
    }
    for (const pattern of unit.communicationPatterns) {
      addText(pattern, false);
    }
  }

  addText(draft.brief.topic, false);
  addText(draft.brief.rawNotes, false);

  return { rag, phrases, tokens };
}

function scoreCurriculumAlignment(draft: StageDraft): EvalDimensionScore {
  const maxScore = 20;
  const notes: string[] = [];
  const total = draft.questions.length;
  if (!total) {
    return { score: 0, maxScore, notes: ['Chưa có câu hỏi để đối chiếu chuẩn SGK.'] };
  }

  const { rag, phrases, tokens } = buildCurriculumTargetTokens(draft);
  const topMatch = rag.grounding.matchedUnits[0];

  // 1) SGK Unit & Topic Resolution (0-7)
  let unitScore = 0;
  if (topMatch && topMatch.score >= 0.25) {
    unitScore = 7;
  } else if (topMatch && topMatch.score > 0) {
    unitScore = 5;
  } else if (tokens.size > 0) {
    unitScore = 4;
  } else {
    notes.push('Đề bài chưa khớp rõ với Unit nào trong SGK Tiếng Anh 6 Global Success.');
  }

  // 2) Question-level lexical/grammar/notes grounding (0-8)
  let alignedQuestions = 0;
  const matchedSignals = new Set<string>();

  for (const q of draft.questions) {
    const combined = [
      q.prompt,
      q.correctAnswer,
      q.options.join(' '),
      q.explanationVi,
    ].join(' ');
    const qTokens = tokenizeWords(combined);
    const boundedWords = ` ${qTokens.join(' ')} `;

    let hit = false;
    for (const phrase of phrases) {
      const phraseWords = tokenizeWords(phrase).join(' ');
      if (phraseWords && boundedWords.includes(` ${phraseWords} `)) {
        hit = true;
        matchedSignals.add(phrase);
      }
    }
    for (const qt of qTokens) {
      if (tokens.has(qt)) {
        hit = true;
        matchedSignals.add(qt);
      }
    }
    if (hit) alignedQuestions += 1;
  }

  const hitRatio = alignedQuestions / total;
  if (alignedQuestions === 0) {
    unitScore = Math.min(unitScore, 2);
  }
  let lexicalScore = Math.round(hitRatio * 6);
  if (matchedSignals.size >= 4) lexicalScore += 2;
  else if (matchedSignals.size >= 2) lexicalScore += 1;
  lexicalScore = Math.min(8, lexicalScore);

  if (hitRatio < 0.6) {
    notes.push(
      `Chỉ ${alignedQuestions}/${total} câu bám sát từ vựng/ngữ pháp mục tiêu của Unit & ghi chú giáo viên.`,
    );
  }

  // 3) Target question-type & count alignment (0-5)
  let formatScore = 0;
  const preferred = draft.brief.preferredTypes ?? [];
  if (!preferred.length) {
    formatScore += 3;
  } else {
    const matchingTypes = draft.questions.filter((q) => preferred.includes(q.type)).length;
    formatScore += Math.round((matchingTypes / total) * 3);
    if (matchingTypes < total) {
      notes.push(`Có ${total - matchingTypes} câu không thuộc dạng câu hỏi giáo viên ưu tiên.`);
    }
  }

  if (total === draft.brief.questionCount) {
    formatScore += 2;
  } else {
    notes.push(`Số lượng câu (${total}) lệch so với yêu cầu (${draft.brief.questionCount}).`);
  }

  const finalScore = clampScore(unitScore + lexicalScore + formatScore, maxScore);
  if (!notes.length) {
    const unitLabel = topMatch
      ? `Unit ${topMatch.unitNumber} (${topMatch.titleEn})`
      : 'chủ đề giáo viên yêu cầu';
    notes.push(`Bám sát chuẩn SGK Global Success 6 — ${unitLabel} (${alignedQuestions}/${total} câu).`);
  }

  return {
    score: finalScore,
    maxScore,
    notes,
  };
}

function countComplexNonGrade6Words(question: DraftQuestion): string[] {
  const englishSurface = [question.prompt, question.correctAnswer, ...question.options].join(' ');
  // Extract pure ASCII English words to avoid flagging Vietnamese instructional text
  const asciiWords = englishSurface.match(/\b[A-Za-z]{13,}\b/g) ?? [];
  return asciiWords
    .map((w) => w.toLowerCase())
    .filter((w) => !GRADE6_ALLOWED_LONG_WORDS.has(w));
}

function scoreCefrGrade6Readability(draft: StageDraft): EvalDimensionScore {
  const maxScore = 15;
  const notes: string[] = [];
  const total = draft.questions.length;
  if (!total) {
    return { score: 0, maxScore, notes: ['Chưa có câu hỏi để đánh giá độ vừa sức CEFR A1–A2.'] };
  }

  let score = maxScore;
  let longPromptCount = 0;
  let complexVocabCount = 0;
  let longTypingAnswerCount = 0;
  let invalidBlankCount = 0;

  for (const q of draft.questions) {
    const promptTrimmed = q.prompt.trim();
    const promptWords = promptTrimmed.split(/\s+/).filter(Boolean);

    if (promptTrimmed.length < 6 || promptWords.length < 2) {
      score -= 4;
      notes.push('Có câu hỏi quá ngắn hoặc thiếu ngữ cảnh rõ ràng.');
    } else if (promptWords.length > 36) {
      longPromptCount += 1;
      score -= 5;
    } else if (promptWords.length > 28) {
      longPromptCount += 1;
      score -= 2.5;
    }

    const complexWords = countComplexNonGrade6Words(q);
    if (complexWords.length >= 2) {
      complexVocabCount += 1;
      score -= 5;
    } else if (complexWords.length === 1) {
      complexVocabCount += 1;
      score -= 2;
    }

    if (q.type === 'typing' && q.correctAnswer.trim().length > 40) {
      longTypingAnswerCount += 1;
      score -= 5;
    }

    if (q.type === 'fill_blank' && q.correctAnswer.trim().split(/\s+/).filter(Boolean).length > 3) {
      invalidBlankCount += 1;
      score -= 3;
    }

    if (q.type === 'word_order') {
      const tokenCount = (q.wordBank?.length ? q.wordBank : q.options).length;
      if (tokenCount > 12) {
        score -= 3;
        notes.push('Câu sắp xếp từ vượt quá 12 thẻ từ, quá tải với học sinh lớp 6.');
      }
    }
  }

  if (longPromptCount > 0) {
    notes.push(`Có ${longPromptCount} câu quá dài so với chuẩn đọc hiểu lớp 6 (CEFR A1–A2).`);
  }
  if (complexVocabCount > 0) {
    notes.push(`Phát hiện từ vựng học thuật phức tạp vượt ngưỡng CEFR A1–A2 ở ${complexVocabCount} câu.`);
  }
  if (longTypingAnswerCount > 0) {
    notes.push(`Có ${longTypingAnswerCount} câu typing có đáp án vượt quá 40 ký tự.`);
  }
  if (invalidBlankCount > 0) {
    notes.push(`Có ${invalidBlankCount} câu điền từ yêu cầu đáp án dài hơn 3 từ.`);
  }
  if (!notes.length) {
    notes.push('Độ dài câu và từ vựng vừa sức chuẩn Tiếng Anh lớp 6 (CEFR A1–A2).');
  }

  return {
    score: clampScore(score, maxScore),
    maxScore,
    notes,
  };
}

function hasPlaceholderOptions(options: string[]): boolean {
  const trimmed = options.map((opt) => opt.trim()).filter(Boolean);
  const singleLetterLabels = trimmed.filter((opt) => /^[A-Da-d1-4]$/u.test(opt));
  // Guard against false positive on Unit 11 articles ('a', 'an', 'the'): require >= 2 single-letter A-D/1-4 tokens
  if (singleLetterLabels.length >= 2) return true;
  return trimmed.some((opt) => TRIVIAL_OPTION_LABEL_RE.test(opt));
}

function scoreDistractorQuality(draft: StageDraft): EvalDimensionScore {
  const maxScore = 10;
  const notes: string[] = [];
  const mcqs = draft.questions.filter((q) => q.type === 'multiple_choice');

  if (!draft.questions.length) {
    return { score: 0, maxScore, notes: ['Chưa có câu hỏi nào trong đề.'] };
  }
  if (!mcqs.length) {
    return {
      score: maxScore,
      maxScore,
      notes: ['Đề không dùng câu trắc nghiệm; không có lỗi phương án nhiễu.'],
    };
  }

  let penalty = 0;
  let wrongCountQuestions = 0;
  let duplicateOptionQuestions = 0;
  let placeholderOptionQuestions = 0;
  let outlierLengthQuestions = 0;

  for (const q of mcqs) {
    const opts = q.options.map((o) => o.trim());
    const nonEmpty = opts.filter(Boolean);

    if (opts.length !== 4 || nonEmpty.length !== 4) {
      wrongCountQuestions += 1;
      penalty += 4;
    }

    const distinct = new Set(nonEmpty.map((o) => normalizeTypingAnswer(o)));
    if (distinct.size !== nonEmpty.length) {
      duplicateOptionQuestions += 1;
      penalty += 5;
    }

    if (hasPlaceholderOptions(nonEmpty)) {
      placeholderOptionQuestions += 1;
      penalty += 5;
    }

    const answerNorm = normalizeTypingAnswer(q.correctAnswer);
    const distractors = nonEmpty.filter((o) => normalizeTypingAnswer(o) !== answerNorm);
    if (distractors.length >= 2) {
      const distractorLengths = distractors.map((d) => d.length);
      const medLen = Math.max(2, median(distractorLengths));
      const longestOptionLen = Math.max(...nonEmpty.map((o) => o.length));
      if (longestOptionLen > medLen * 3 && longestOptionLen - medLen >= 12) {
        outlierLengthQuestions += 1;
        penalty += 4;
      }
    }
  }

  if (wrongCountQuestions > 0) {
    notes.push(`Có ${wrongCountQuestions} câu trắc nghiệm không đủ 4 phương án khác rỗng.`);
  }
  if (duplicateOptionQuestions > 0) {
    notes.push(`Có ${duplicateOptionQuestions} câu trắc nghiệm bị trùng phương án lựa chọn.`);
  }
  if (placeholderOptionQuestions > 0) {
    notes.push(`Có ${placeholderOptionQuestions} câu trắc nghiệm dùng phương án giả ("A"/"B"/"C").`);
  }
  if (outlierLengthQuestions > 0) {
    notes.push(
      `Có ${outlierLengthQuestions} câu trắc nghiệm có phương án dài bất thường (>3x độ dài trung vị phương án nhiễu).`,
    );
  }
  if (!notes.length) {
    notes.push('Tất cả câu trắc nghiệm đều có 4 lựa chọn phân biệt, cân đối và hợp lý.');
  }

  return {
    score: clampScore(maxScore - penalty, maxScore),
    maxScore,
    notes,
  };
}

function scoreExplanationPedagogy(
  draft: StageDraft,
  harnessReport: HarnessReport,
): EvalDimensionScore {
  const maxScore = 10;
  const notes: string[] = [];
  const total = draft.questions.length;
  if (!total) {
    return { score: 0, maxScore, notes: ['Chưa có câu hỏi để chấm giải thích sư phạm.'] };
  }

  let defectiveQuestions = 0;
  let shortCount = 0;
  let nonVietnameseCount = 0;
  let placeholderCount = 0;

  draft.questions.forEach((q, idx) => {
    const exp = (q.explanationVi ?? '').trim();
    const folded = foldVi(exp);
    const autoFilled =
      (harnessReport.perQuestion[idx]?.repairs.includes('Bổ sung lời giải tiếng Việt.') ?? false) ||
      AUTO_FILLED_BARE_EXPLANATION_RE.test(exp);

    let questionDefective = false;

    if (exp.length < 15) {
      shortCount += 1;
      questionDefective = true;
    }

    if (PLACEHOLDER_EXPLANATION_RE.test(folded) || autoFilled) {
      placeholderCount += 1;
      questionDefective = true;
    }

    const hasViSignal =
      VIETNAMESE_DIACRITIC_RE.test(exp) || VIETNAMESE_PEDAGOGY_WORDS_RE.test(folded);
    if (exp.length > 0 && !hasViSignal) {
      nonVietnameseCount += 1;
      questionDefective = true;
    }

    if (questionDefective) {
      defectiveQuestions += 1;
    }
  });

  const validRatio = (total - defectiveQuestions) / total;
  let score = validRatio * maxScore;
  if (defectiveQuestions > 0 && defectiveQuestions === total) {
    score = 0;
  } else if (placeholderCount > 0 || shortCount > 0) {
    score = Math.min(score, maxScore - Math.min(maxScore, defectiveQuestions * 3));
  }

  if (shortCount > 0) {
    notes.push(`Có ${shortCount}/${total} lời giải quá ngắn (< 15 ký tự) hoặc để trống.`);
  }
  if (placeholderCount > 0) {
    notes.push(`Có ${placeholderCount}/${total} lời giải mang tính đối phó/placeholder, thiếu hướng dẫn sư phạm.`);
  }
  if (nonVietnameseCount > 0) {
    notes.push(`Có ${nonVietnameseCount}/${total} lời giải chưa viết bằng tiếng Việt rõ ràng.`);
  }
  if (!notes.length) {
    notes.push('Lời giải tiếng Việt đầy đủ (>= 15 ký tự), nêu rõ quy tắc ngữ pháp/nghĩa từ vựng.');
  }

  return {
    score: clampScore(score, maxScore),
    maxScore,
    notes,
  };
}

export function evaluateStageDraft(
  draft: StageDraft,
  options?: EvaluateStageDraftOptions,
): StageEvalScorecard {
  const computed = validateAndRepairStageDraft(draft);
  const harnessReport = options?.harnessReport ?? computed.harnessReport;

  const structuralValidity = scoreStructuralValidity(draft, harnessReport);
  const antiSpoilerIntegrity = scoreAntiSpoilerIntegrity(draft, harnessReport);
  const curriculumAlignment = scoreCurriculumAlignment(draft);
  const cefrGrade6Readability = scoreCefrGrade6Readability(draft);
  const distractorQuality = scoreDistractorQuality(draft);
  const explanationPedagogy = scoreExplanationPedagogy(draft, harnessReport);

  const dimensions: StageEvalScorecard['dimensions'] = {
    structuralValidity,
    antiSpoilerIntegrity,
    curriculumAlignment,
    cefrGrade6Readability,
    distractorQuality,
    explanationPedagogy,
  };

  const overallScore =
    structuralValidity.score +
    antiSpoilerIntegrity.score +
    curriculumAlignment.score +
    cefrGrade6Readability.score +
    distractorQuality.score +
    explanationPedagogy.score;

  const grade = computeGrade(overallScore);
  const passed = harnessReport.valid === true && overallScore >= 75;

  const findings: string[] = [];
  const pushFinding = (msg: string) => {
    if (msg && !findings.includes(msg)) {
      findings.push(msg);
    }
  };

  for (const [key, dim] of Object.entries(dimensions) as Array<[EvalDimensionKey, EvalDimensionScore]>) {
    if (dim.score < dim.maxScore) {
      for (const note of dim.notes) {
        pushFinding(`[${key}] ${note}`);
      }
    }
  }

  for (const check of harnessReport.perQuestion) {
    for (const err of check.errors) {
      pushFinding(`[harness:Q${check.index + 1}] ${err}`);
    }
  }

  return {
    overallScore,
    grade,
    passed,
    dimensions,
    findings,
  };
}
