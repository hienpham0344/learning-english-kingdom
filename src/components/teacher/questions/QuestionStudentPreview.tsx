'use client';

import React, { useState } from 'react';
import { assembleDemoAnswer, buildDemoTokens, checkDemoAnswer, demoPrompt } from '@/lib/ai-studio/student-demo';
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
  interactive?: boolean;
  onEditQuestion?: () => void;
}

const MC_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function QuestionStudentPreview(props: QuestionStudentPreviewProps) {
  if (props.interactive) {
    const { questionType, prompt, correctAnswer, options, acceptedAnswers, explanationVi } = props;
    const key = JSON.stringify([questionType, prompt, correctAnswer, options, acceptedAnswers, explanationVi]);
    return <StudentAttempt key={key} {...props} />;
  }
  return <ReadOnlyPreview {...props} />;
}

function ReadOnlyPreview({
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
                className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm ${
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
        <div className="mt-3 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-700">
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

function StudentAttempt(props: QuestionStudentPreviewProps) {
  const [text, setText] = useState('');
  const [tray, setTray] = useState<number[]>([]);
  const [submitted, setSubmitted] = useState<string>();
  const { questionType, correctOptionIndex, options, onEditQuestion } = props;
  const multiple = questionType === 'multiple_choice';
  const ordered = questionType === 'word_order';
  const correctAnswer = multiple && correctOptionIndex !== null
    ? options[correctOptionIndex] ?? props.correctAnswer : props.correctAnswer;
  const question = { ...props, correctAnswer, explanationVi: props.explanationVi ?? '' };
  const tokens = ordered ? buildDemoTokens(correctAnswer, options) : [];
  const answer = ordered ? assembleDemoAnswer(tokens, tray) : text;
  const result = checkDemoAnswer(question, submitted);
  const ready = answer.trim() && correctAnswer.trim() && (!ordered || tray.length === tokens.length);

  return (
    <form
      className="space-y-4 rounded-xl border border-stone-200 bg-stone-50/70 p-4 text-sm leading-relaxed text-stone-900 wrap-anywhere"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !result) setSubmitted(answer);
      }}
    >
      <h4 className="whitespace-pre-line text-base leading-relaxed font-semibold text-stone-900">
        {demoPrompt(question) || 'Chưa nhập nội dung câu hỏi.'}
      </h4>

      {multiple ? (
        <div className="grid gap-2">
          {options.map((option, i) => {
            const selected = Boolean(text && text === option);
            return (
              <button
                key={i}
                type="button"
                disabled={!!result || !option.trim()}
                aria-pressed={selected}
                onClick={() => setText(option)}
                className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  selected
                    ? 'border-stone-900 bg-stone-900 text-white shadow-xs'
                    : 'border-stone-200 bg-white text-stone-800 hover:border-stone-300 hover:bg-stone-50'
                }`}
              >
                <span
                  className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${
                    selected ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-700'
                  }`}
                >
                  {MC_LETTERS[i]}
                </span>
                <span>{option}</span>
              </button>
            );
          })}
        </div>
      ) : ordered && !tokens.length ? (
        <p
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-sm text-amber-900"
        >
          Hãy sửa câu thành 3–10 từ có thể đảo thứ tự trước khi chơi thử.
        </p>
      ) : ordered ? (
        <div className="space-y-3">
          <p className="text-xs font-medium text-stone-600">
            Chọn từ để ghép câu. Chọn lại từ trong khay để bỏ.
          </p>
          <div
            aria-label="Khay ghép câu"
            role="group"
            aria-live="polite"
            className="flex min-h-14 flex-wrap items-center gap-2 rounded-xl border border-dashed border-stone-300 bg-white p-3"
          >
            {!tray.length && <span className="text-sm text-stone-400">Câu của em…</span>}
            {tray.map((id) => (
              <button
                key={id}
                type="button"
                disabled={!!result}
                aria-label={`Bỏ từ ${tokens[id]}`}
                onClick={() => setTray(tray.filter((i) => i !== id))}
                className="inline-flex cursor-pointer items-center rounded-xl border border-stone-900 bg-stone-900 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {tokens[id]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {tokens.map((word, id) => (
              <button
                key={id}
                type="button"
                disabled={!!result || tray.includes(id)}
                onClick={() => setTray([...tray, id])}
                className="inline-flex cursor-pointer items-center rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-sm font-medium text-stone-800 transition hover:border-stone-300 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {word}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!!result || !tray.length}
            onClick={() => setTray([])}
            className="inline-flex cursor-pointer items-center rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Xóa hết từ đã chọn
          </button>
        </div>
      ) : (
        <label className="block space-y-1.5 text-sm font-medium text-stone-700">
          <span>Đáp án của em</span>
          <input
            type="text"
            value={text}
            disabled={!!result}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setText(event.target.value)}
            placeholder="Nhập đáp án…"
            className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-normal text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 disabled:bg-stone-100 disabled:text-stone-500"
          />
        </label>
      )}

      {result ? (
        <div
          role="status"
          className={`space-y-3 rounded-xl border p-4 ${
            result.correct
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
              : 'border-rose-200 bg-rose-50 text-rose-950'
          }`}
        >
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                result.correct
                  ? 'border border-emerald-200 bg-emerald-100/80 text-emerald-800'
                  : 'border border-rose-200 bg-rose-100/80 text-rose-800'
              }`}
            >
              {result.correct ? 'CHÍNH XÁC!' : 'CHƯA ĐÚNG'}
            </span>
          </div>
          <p className="text-sm">
            Đáp án đúng là <strong className="font-semibold">{result.correctAnswer}</strong>.
          </p>
          {result.explanationVi && (
            <p className="whitespace-pre-line text-sm opacity-90">{result.explanationVi}</p>
          )}
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setText('');
                setTray([]);
                setSubmitted(undefined);
              }}
              className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
            >
              Chơi thử lại
            </button>
            {onEditQuestion && (
              <button
                type="button"
                onClick={onEditQuestion}
                className="inline-flex cursor-pointer items-center justify-center rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-stone-800"
              >
                Sửa ngay câu này
              </button>
            )}
          </div>
        </div>
      ) : (
        <button
          type="submit"
          disabled={!ready}
          className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {ordered ? 'Chấm thử câu' : 'Chấm thử đáp án'}
        </button>
      )}
    </form>
  );
}
