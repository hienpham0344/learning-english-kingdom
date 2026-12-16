import { isQuestionType, normalizeAcceptedAnswers } from '@/lib/question-validation';
import { normalizeEnglishAnswer } from '@/lib/ranking';
import type { QuestionType } from '@/types/kingdom';

export interface ParsedImportQuestion {
  questionType: QuestionType;
  prompt: string;
  ttsText: string | null;
  options: string[] | null;
  correctAnswer: string;
  acceptedAnswers?: string[] | null;
  explanationVi: string;
  points: number;
}

const GRADE6_DISTRACTOR_POOL = [
  'calculator',
  'compass',
  'uniform',
  'wardrobe',
  'dishwasher',
  'confident',
  'creative',
  'hard-working',
  'talkative',
  'friendly',
  'notebook',
  'library',
];

function inferTtsFromPromptAndAnswer(prompt: string, correctAnswer: string): string {
  const cleanedPrompt = prompt.trim();
  if (/_{2,}|\.{3,}/.test(cleanedPrompt)) {
    return cleanedPrompt
      .replace(/^(?:Ghép chữ cái|Điền từ|Complete|Fill in the blank)\s*:\s*/i, '')
      .replace(/_{2,}|\.{3,}/g, correctAnswer)
      .replace(/\s*\([^)]*[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ][^)]*\)\s*$/iu, '')
      .trim();
  }
  // If prompt is mostly Vietnamese, read the English correct answer
  if (/[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/iu.test(cleanedPrompt)) {
    return correctAnswer.trim();
  }
  return cleanedPrompt;
}

function resolveLetterChoice(rawAnswer: string, options: string[]): string {
  const trimmed = rawAnswer.trim();
  const letterMatch = trimmed.match(/^([A-Da-d])(?:\s*[.):-]\s*(.*))?$/);
  if (letterMatch) {
    const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
    if (idx >= 0 && idx < options.length) {
      return options[idx];
    }
  }

  const norm = normalizeEnglishAnswer(trimmed);
  const direct = options.find((opt) => normalizeEnglishAnswer(opt) === norm);
  return direct ?? trimmed;
}

function ensureFourOptions(correctAnswer: string, provided: string[]): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();

  for (const opt of provided) {
    const clean = opt.trim();
    const norm = normalizeEnglishAnswer(clean);
    if (clean && !seen.has(norm)) {
      seen.add(norm);
      unique.push(clean);
    }
  }

  const answerNorm = normalizeEnglishAnswer(correctAnswer);
  if (!seen.has(answerNorm)) {
    unique.unshift(correctAnswer.trim());
    seen.add(answerNorm);
  }

  for (const fallback of GRADE6_DISTRACTOR_POOL) {
    if (unique.length >= 4) {
      break;
    }
    const norm = normalizeEnglishAnswer(fallback);
    if (!seen.has(norm)) {
      seen.add(norm);
      unique.push(fallback);
    }
  }

  return unique.slice(0, 4);
}

function parseJsonImport(rawText: string): ParsedImportQuestion[] {
  const parsed = JSON.parse(rawText);
  const items: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.questions)
      ? parsed.questions
      : [];

  const results: ParsedImportQuestion[] = [];

  for (const item of items) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const rec = item as Record<string, unknown>;
    const prompt = String(rec.prompt ?? rec.question ?? '').trim();
    let correctAnswer = String(
      rec.correctAnswer ?? rec.correct_answer ?? rec.answer ?? '',
    ).trim();

    if (!prompt || !correctAnswer) {
      continue;
    }

    const rawOptions = Array.isArray(rec.options)
      ? rec.options.map((o) => String(o).trim()).filter(Boolean)
      : null;

    const rawType = rec.questionType ?? rec.question_type ?? rec.type;

    let questionType: QuestionType;
    if (rawType != null) {
      const type = typeof rawType === 'string' ? rawType.trim() : rawType;
      if (!isQuestionType(type)) continue;
      questionType = type;
    } else if (rawOptions && rawOptions.length >= 2) {
      questionType = 'multiple_choice';
    } else if (correctAnswer.split(/\s+/).length >= 4) {
      questionType = 'word_order';
    } else {
      questionType = 'fill_blank';
    }

    let options: string[] | null = null;
    let acceptedAnswers: string[] | null = null;
    if (questionType === 'multiple_choice') {
      if (rawOptions && rawOptions.length > 0) {
        correctAnswer = resolveLetterChoice(correctAnswer, rawOptions);
        options = ensureFourOptions(correctAnswer, rawOptions);
      } else {
        options = ensureFourOptions(correctAnswer, [correctAnswer]);
      }
    } else if (questionType === 'word_order' && rawOptions && rawOptions.length > 1) {
      options = rawOptions;
    } else if (questionType === 'typing') {
      const result = normalizeAcceptedAnswers(
        rec.acceptedAnswers ?? rec.accepted_answers,
        correctAnswer,
      );
      if (!result.ok) continue;
      acceptedAnswers = result.value;
    }

    const explanationVi =
      String(
        rec.explanationVi ??
          rec.explanation_vi ??
          rec.explanation ??
          `Đáp án đúng là "${correctAnswer}".`,
      ).trim() || `Đáp án đúng là "${correctAnswer}".`;

    const ttsText =
      rec.ttsText != null || rec.tts_text != null
        ? String(rec.ttsText ?? rec.tts_text)
        : inferTtsFromPromptAndAnswer(prompt, correctAnswer);

    results.push({
      questionType,
      prompt,
      ttsText,
      options,
      correctAnswer,
      ...(questionType === 'typing' ? { acceptedAnswers } : {}),
      explanationVi,
      points: Math.max(10, Number(rec.points ?? 100) || 100),
    });
  }

  return results;
}

function isWordBlockFormat(text: string): boolean {
  const hasNumberedHeader =
    /(?:^|\n)\s*(?:Câu\s*\d+|Question\s*\d+|\d+\s*[.)])\s*/i.test(text);
  const hasOptionsOrAnswerKey =
    /(?:^|\s)[A-D][.)]\s+\S/.test(text) ||
    /(?:Đáp\s*án|Answer|Key)\s*[:=-]/i.test(text);
  return hasNumberedHeader && hasOptionsOrAnswerKey;
}

function parseWordNumberedBlocks(rawText: string): ParsedImportQuestion[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  const blocks = normalized
    .split(/(?=^\s*(?:Câu\s*\d+|Question\s*\d+|\d+\s*[.)])(?:\s*[:.)-]|\s+))/im)
    .map((b) => b.trim())
    .filter(Boolean);

  const results: ParsedImportQuestion[] = [];

  for (const block of blocks) {
    let working = block.replace(
      /^\s*(?:Câu\s*\d+|Question\s*\d+|\d+)\s*[:.)-]\s*/i,
      '',
    );

    let explanationVi = '';
    const explMatch = working.match(
      /(?:^|\n|\s)(?:Giải\s*thích|Explanation|Hướng\s*dẫn)\s*[:=-]\s*([\s\S]+)$/i,
    );
    if (explMatch && explMatch.index !== undefined) {
      explanationVi = explMatch[1].trim();
      working = working.slice(0, explMatch.index).trim();
    }

    let rawAnswer = '';
    const ansMatch = working.match(
      /(?:^|\n|\s)(?:Đáp\s*án(?:\s*đúng)?|Answer|Key)\s*[:=-]\s*([^\n]+)$/i,
    );
    if (ansMatch && ansMatch.index !== undefined) {
      rawAnswer = ansMatch[1].trim();
      working = working.slice(0, ansMatch.index).trim();
    }

    // Extract inline or multiline A. ... B. ... C. ... D. ...
    const optionRegex = /(?:^|\n|\s{1,})(\*?[A-D])[.)]\s+/g;
    const matches = Array.from(working.matchAll(optionRegex));

    let prompt = working;
    const extractedOptions: string[] = [];
    let starredOption = '';

    if (matches.length >= 2 && matches[0].index !== undefined) {
      prompt = working.slice(0, matches[0].index).trim();
      for (let i = 0; i < matches.length; i += 1) {
        const current = matches[i];
        const next = matches[i + 1];
        const start = (current.index ?? 0) + current[0].length;
        const end = next?.index ?? working.length;
        const optText = working.slice(start, end).trim();
        if (optText) {
          extractedOptions.push(optText);
          if (current[1].startsWith('*')) {
            starredOption = optText;
          }
        }
      }
    }

    if (!rawAnswer && starredOption) {
      rawAnswer = starredOption;
    }

    if (!prompt || !rawAnswer) {
      continue;
    }

    if (extractedOptions.length >= 2) {
      const correctAnswer = resolveLetterChoice(rawAnswer, extractedOptions);
      const options = ensureFourOptions(correctAnswer, extractedOptions);
      results.push({
        questionType: 'multiple_choice',
        prompt,
        ttsText: inferTtsFromPromptAndAnswer(prompt, correctAnswer),
        options,
        correctAnswer,
        explanationVi:
          explanationVi ||
          `Đáp án chính xác là "${correctAnswer}". Hãy ghi nhớ cấu trúc/từ vựng này nhé!`,
        points: 100,
      });
    } else {
      const cleanAnswer = rawAnswer.replace(/^[A-D][.)]\s*/i, '').trim();
      const wordCount = cleanAnswer.split(/\s+/).filter(Boolean).length;
      const isRearrange =
        /sắp\s*xếp|rearrange|order\s+the\s+words/i.test(prompt) || wordCount >= 4;
      const questionType: QuestionType = isRearrange ? 'word_order' : 'fill_blank';

      results.push({
        questionType,
        prompt,
        ttsText: inferTtsFromPromptAndAnswer(prompt, cleanAnswer),
        options: null,
        correctAnswer: cleanAnswer,
        explanationVi:
          explanationVi || `Đáp án chính xác là "${cleanAnswer}".`,
        points: 100,
      });
    }
  }

  return results;
}

function isHeaderRow(cols: string[]): boolean {
  const first = normalizeEnglishAnswer(cols[0] ?? '');
  const second = normalizeEnglishAnswer(cols[1] ?? '');
  const headerKeywords = new Set([
    'prompt',
    'question',
    'cau hoi',
    'english',
    'english_word',
    'english word',
    'word',
    'tu vung',
    'vocabulary',
  ]);
  const secondKeywords = new Set([
    'correctanswer',
    'correct_answer',
    'answer',
    'dap an',
    'meaning',
    'nghia',
    'nghia tieng viet',
    'vietnamese',
  ]);
  return headerKeywords.has(first) && secondKeywords.has(second);
}

function looksLikeSentencePrompt(col1: string): boolean {
  const t = col1.trim();
  if (/_{2,}|\.{3,}|\?$/.test(t)) {
    return true;
  }
  if (/^(?:sắp xếp|điền từ|ghép chữ|choose|complete|fill|rearrange|put the words)/i.test(t)) {
    return true;
  }
  return t.split(/\s+/).length >= 5;
}

function splitDelimitedLine(line: string): string[] {
  if (line.includes('\t')) {
    return line.split('\t').map((c) => c.trim());
  }
  // Support CSV with quotes when there are >= 3 columns or clear delimiter
  if (line.includes(';')) {
    return line.split(';').map((c) => c.trim());
  }
  if (line.includes(',')) {
    const cols: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cols.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cols.push(current.trim());
    if (cols.length >= 2) {
      return cols;
    }
  }
  // Support "word : meaning" or "word - meaning" 2-column vocab shorthand
  const pairMatch = line.match(/^([^:–—-]{1,40})\s*(?::|–|—|\s-\s)\s*(.+)$/);
  if (pairMatch) {
    return [pairMatch[1].trim(), pairMatch[2].trim()];
  }
  return [line.trim()];
}

function parseExcelTsvOrVocabRows(rawText: string): ParsedImportQuestion[] {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length === 0) {
    return [];
  }

  const parsedRows = lines.map(splitDelimitedLine).filter((cols) => cols.length >= 2);
  if (parsedRows.length === 0) {
    return [];
  }

  const rows = isHeaderRow(parsedRows[0]) ? parsedRows.slice(1) : parsedRows;

  // Collect all 2-col vocab English words first so multiple_choice can build realistic distractors
  const vocabPairs: Array<{ rowIdx: number; english: string; meaningVi: string }> = [];
  rows.forEach((cols, idx) => {
    const hasThirdCol = Boolean(cols[2] && cols[2].trim());
    if (!hasThirdCol && cols[0] && cols[1] && !looksLikeSentencePrompt(cols[0])) {
      vocabPairs.push({
        rowIdx: idx,
        english: cols[0].trim(),
        meaningVi: cols[1].trim(),
      });
    }
  });

  const vocabRowSet = new Map(vocabPairs.map((v, vocabIdx) => [v.rowIdx, { ...v, vocabIdx }]));
  const allVocabEnglish = vocabPairs.map((v) => v.english);

  const results: ParsedImportQuestion[] = [];

  rows.forEach((cols, idx) => {
    const col1 = (cols[0] ?? '').trim();
    const col2 = (cols[1] ?? '').trim();
    const col3 = (cols[2] ?? '').trim();
    const col4 = (cols[3] ?? '').trim();

    if (!col1 || !col2) {
      return;
    }

    // Case A: 2-column English word -> Vietnamese meaning (auto-alternating MC and fill_blank)
    const vocabInfo = vocabRowSet.get(idx);
    if (vocabInfo) {
      const { english, meaningVi, vocabIdx } = vocabInfo;
      const isMultipleChoiceTurn = vocabIdx % 2 === 0;

      if (isMultipleChoiceTurn) {
        const peerDistractors = allVocabEnglish.filter(
          (w) => normalizeEnglishAnswer(w) !== normalizeEnglishAnswer(english),
        );
        const options = ensureFourOptions(english, [english, ...peerDistractors]);
        results.push({
          questionType: 'multiple_choice',
          prompt: `Từ vựng Tiếng Anh nào có nghĩa là "${meaningVi}"?`,
          ttsText: english,
          options,
          correctAnswer: english,
          explanationVi: col4 || `"${english}" có nghĩa tiếng Việt là "${meaningVi}".`,
          points: 100,
        });
      } else {
        const wordCount = english.split(/\s+/).filter(Boolean).length;
        if (wordCount >= 4) {
          results.push({
            questionType: 'word_order',
            prompt: `Sắp xếp các từ để tạo thành cụm từ/câu có nghĩa "${meaningVi}":`,
            ttsText: english,
            options: null,
            correctAnswer: english,
            explanationVi: col4 || `Cụm từ đúng là "${english}" (${meaningVi}).`,
            points: 100,
          });
        } else {
          results.push({
            questionType: 'fill_blank',
            prompt: `Ghép chữ cái để viết từ Tiếng Anh có nghĩa là "${meaningVi}":`,
            ttsText: english,
            options: null,
            correctAnswer: english,
            explanationVi: col4 || `Từ cần điền là "${english}" — nghĩa là "${meaningVi}".`,
            points: 100,
          });
        }
      }
      return;
    }

    // Case B: Structured 3-4 column TSV/CSV (prompt | correctAnswer | optA|optB|optC|optD | explanationVi)
    if (col3) {
      const rawOptions = col3
        .split('|')
        .map((o) => o.trim())
        .filter(Boolean);

      if (rawOptions.length >= 2) {
        const isWordOrder = /sắp\s*xếp|rearrange|word_order/i.test(col1);
        if (isWordOrder) {
          results.push({
            questionType: 'word_order',
            prompt: col1,
            ttsText: col2,
            options: rawOptions,
            correctAnswer: col2,
            explanationVi: col4 || `Câu hoàn chỉnh đúng là: "${col2}".`,
            points: 100,
          });
        } else {
          const correctAnswer = resolveLetterChoice(col2, rawOptions);
          const options = ensureFourOptions(correctAnswer, rawOptions);
          results.push({
            questionType: 'multiple_choice',
            prompt: col1,
            ttsText: inferTtsFromPromptAndAnswer(col1, correctAnswer),
            options,
            correctAnswer,
            explanationVi: col4 || `Đáp án chính xác là "${correctAnswer}".`,
            points: 100,
          });
        }
        return;
      }
    }

    // Case C: 2-column prompt + answer (without options)
    const wordCount = col2.split(/\s+/).filter(Boolean).length;
    const questionType: QuestionType =
      /sắp\s*xếp|rearrange/i.test(col1) || wordCount >= 4
        ? 'word_order'
        : 'fill_blank';

    results.push({
      questionType,
      prompt: col1,
      ttsText: inferTtsFromPromptAndAnswer(col1, col2),
      options: null,
      correctAnswer: col2,
      explanationVi: col4 || `Đáp án chính xác là "${col2}".`,
      points: 100,
    });
  });

  return results;
}

export function parseImportedQuestions(rawText: string): ParsedImportQuestion[] {
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    return [];
  }

  // 1. JSON Array or { questions: [...] }
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      return parseJsonImport(trimmed);
    } catch {
      // Fall through to Word / TSV parsers
    }
  }

  // 2. Word numbered question blocks (Câu 1: ... A. ... B. ... Đáp án: A)
  if (isWordBlockFormat(trimmed)) {
    const wordParsed = parseWordNumberedBlocks(trimmed);
    if (wordParsed.length > 0) {
      return wordParsed;
    }
  }

  // 3. Excel TSV / CSV or 2-column vocabulary list
  const tsvParsed = parseExcelTsvOrVocabRows(trimmed);
  if (tsvParsed.length > 0) {
    return tsvParsed;
  }

  // Fallback attempt with Word parser if numbering lacked explicit keywords
  return parseWordNumberedBlocks(trimmed);
}
