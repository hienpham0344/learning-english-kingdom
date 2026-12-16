import type { ParsedImportQuestion } from '@/lib/import-parser';
import { isQuestionType, normalizeAcceptedAnswers } from '@/lib/question-validation';
import { normalizeEnglishAnswer, normalizeTypingAnswer } from '@/lib/ranking';
import type { QuestionType } from '@/types/kingdom';

export function uniqueQuestions(questions: ParsedImportQuestion[]) {
  const seen = new Set<string>();
  return questions.filter(({ questionType, prompt, correctAnswer }) => {
    const key = JSON.stringify([
      questionType, normalizeTypingAnswer(prompt), normalizeTypingAnswer(correctAnswer),
    ]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function sanitizeAiGeneratedQuestions(
  rawJsonText: string,
  questionTypes: QuestionType[],
): ParsedImportQuestion[] {
  const fenced = rawJsonText.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const parsed = JSON.parse(fenced?.[1] ?? rawJsonText.trim());
  const arr: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.questions)
      ? parsed.questions
      : [];

  const valid: ParsedImportQuestion[] = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const rec = item as Record<string, unknown>;
    const rawType = rec.questionType ?? rec.question_type;
    const questionType = typeof rawType === 'string' ? rawType.trim() : rawType;
    if (!isQuestionType(questionType) || !questionTypes.includes(questionType)) {
      continue;
    }
    const prompt = String(rec.prompt ?? '').trim();
    let correctAnswer = String(rec.correctAnswer ?? rec.correct_answer ?? '').trim();
    const explanationVi = String(
      rec.explanationVi ?? rec.explanation_vi ?? '',
    ).trim();

    if (!prompt || !correctAnswer) {
      continue;
    }

    let options: string[] | null = null;
    let acceptedAnswers: string[] | null = null;
    if (questionType === 'multiple_choice') {
      const rawOpts = Array.isArray(rec.options)
        ? rec.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 4)
        : [];
      if (rawOpts.length < 2) {
        continue;
      }
      if (
        !rawOpts.some(
          (o) => normalizeEnglishAnswer(o) === normalizeEnglishAnswer(correctAnswer),
        )
      ) {
        rawOpts[0] = correctAnswer;
      }
      options = rawOpts;
    } else if (questionType === 'fill_blank') {
      // Keep fill_blank concise (1-2 words max)
      correctAnswer = correctAnswer.replace(/[.?!]+$/, '').trim();
      if (correctAnswer.split(/\s+/).length > 2) {
        continue;
      }
    } else if (questionType === 'word_order') {
      correctAnswer = correctAnswer.replace(/[.?!]+$/, '').trim();
      if (correctAnswer.split(/\s+/).length < 3) {
        continue;
      }
    } else if (questionType === 'typing') {
      const result = normalizeAcceptedAnswers(
        rec.acceptedAnswers ?? rec.accepted_answers,
        correctAnswer,
      );
      if (!result.ok) continue;
      acceptedAnswers = result.value;
    }

    valid.push({
      questionType,
      prompt,
      ttsText: rec.ttsText ? String(rec.ttsText) : correctAnswer,
      options,
      correctAnswer,
      ...(questionType === 'typing' ? { acceptedAnswers } : {}),
      explanationVi:
        explanationVi || `Đáp án chính xác là "${correctAnswer}".`,
      points: 100,
    });
  }

  return uniqueQuestions(valid);
}
