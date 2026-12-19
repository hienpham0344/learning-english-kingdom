import { buildLetterTiles, buildWordTokens } from '@/lib/ranking';
import type { QuestionItem, QuestionType } from '@/types/kingdom';

export function serializeAcceptedAnswers(
  question: Pick<QuestionItem, 'questionType' | 'acceptedAnswers'>,
): string | null {
  return question.questionType === 'typing' && question.acceptedAnswers?.length
    ? JSON.stringify(question.acceptedAnswers)
    : null;
}

function parseArrayColumn(raw: unknown): unknown[] | null {
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return Array.isArray(raw) ? raw : null;
}

export function parseOptionsColumn(raw: unknown): string[] | null {
  return parseArrayColumn(raw)?.map(String) ?? null;
}

function parseAcceptedAnswersColumn(raw: unknown): string[] | null {
  const answers = parseArrayColumn(raw)
    ?.filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
  return answers?.length ? answers : null;
}

export function mapQuestionRow(
  row: Record<string, unknown>,
  includeTokens = false,
): QuestionItem {
  const questionType = String(row.question_type) as QuestionType;
  const correctAnswer = String(row.correct_answer ?? '');
  const options = questionType === 'typing' ? null : parseOptionsColumn(row.options);

  const item: QuestionItem = {
    id: String(row.id),
    stageId: String(row.stage_id),
    questionType,
    prompt: String(row.prompt ?? ''),
    ttsText: row.tts_text != null ? String(row.tts_text) : null,
    options,
    correctAnswer,
    acceptedAnswers:
      questionType === 'typing' ? parseAcceptedAnswersColumn(row.accepted_answers) : null,
    explanationVi: String(row.explanation_vi ?? ''),
    points: Number(row.points ?? 100),
  };

  if (includeTokens) {
    if (questionType === 'fill_blank') {
      item.letterTiles = buildLetterTiles(correctAnswer);
    } else if (questionType === 'word_order') {
      item.wordTokens = buildWordTokens(correctAnswer, options);
    }
  }

  return item;
}

// Gameplay grades aliases only for typing. Tutors also hide aliases on older non-typing rows.
export function mapTutorQuestion(row: Record<string, unknown>): QuestionItem {
  const question = mapQuestionRow(row);
  return { ...question, acceptedAnswers: question.acceptedAnswers ?? parseAcceptedAnswersColumn(row.accepted_answers) };
}
