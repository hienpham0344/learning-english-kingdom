'use client';

import type { QuestionType } from '@/types/kingdom';

export interface QuestionStudentPreviewProps {
  questionType: QuestionType;
  prompt: string;
  points: number;
  options: string[];
  correctOptionIndex: number | null;
  correctAnswer: string;
  acceptedAnswers: string[];
  ttsText?: string;
  explanationVi?: string;
}

const MC_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function QuestionStudentPreview({
  questionType,
  prompt,
  options,
  correctOptionIndex,
  correctAnswer,
  acceptedAnswers,
}: QuestionStudentPreviewProps) {
  const displayPrompt = prompt.trim() || 'Chưa nhập nội dung câu hỏi...';
  const trimmedAnswer = correctAnswer.trim();

  return (
    <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-900">
      <p className="font-medium text-stone-900">{displayPrompt}</p>

      {questionType === 'multiple_choice' ? (
        <ul className="mt-3 space-y-1.5">
          {MC_LETTERS.map((letter, idx) => {
            const text = options[idx]?.trim() || `Đáp án ${letter}`;
            const isCorrect = correctOptionIndex === idx;
            return (
              <li
                key={letter}
                className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${
                  isCorrect
                    ? 'border-emerald-400 bg-emerald-50/50 font-medium text-stone-900'
                    : 'border-stone-200 bg-white text-stone-600'
                }`}
              >
                <span className="font-semibold">{letter}.</span>
                <span className="truncate">{text}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-3 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700">
          <span>Đáp án đúng: </span>
          <span className="font-semibold text-stone-900">{trimmedAnswer || '—'}</span>
          {questionType === 'typing' && acceptedAnswers.length > 0 && (
            <span className="ml-2 text-stone-500">
              (Chấp nhận thêm: {acceptedAnswers.join(', ')})
            </span>
          )}
        </div>
      )}
    </div>
  );
}
