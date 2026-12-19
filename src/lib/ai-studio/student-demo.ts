import { normalizeAcceptedAnswers } from '@/lib/question-validation';
import { redactAnswers } from './question-tools';
import { isAnswerCorrect } from '@/lib/ranking';
import type { QuestionItem } from '@/types/kingdom';

type DemoQuestion = Pick<QuestionItem,
  'questionType' | 'prompt' | 'options' | 'correctAnswer' | 'acceptedAnswers' | 'explanationVi'>;

export { orderedTokens as buildDemoTokens } from './question-tools';

export function assembleDemoAnswer(tokens: string[], selected: number[]) {
  return [...new Set(selected)].map((index) => tokens[index]).filter(Boolean).join(' ');
}

export function demoPrompt(question: DemoQuestion): string {
  return redactAnswers(question.prompt, question);
}

export function checkDemoAnswer(question: DemoQuestion, submitted?: string) {
  if (!submitted?.trim()) return null;
  const correctAnswer = question.correctAnswer.trim();
  const alternatives = normalizeAcceptedAnswers(question.acceptedAnswers, correctAnswer);
  const acceptedAnswers = alternatives.ok ? alternatives.value : null;
  return {
    correct: isAnswerCorrect(question.questionType, submitted.trim(), correctAnswer, acceptedAnswers),
    correctAnswer,
    explanationVi: question.explanationVi,
  };
}
