'use client';

import React, { useEffect, useState } from 'react';
import { Check, Volume2, X } from 'lucide-react';
import { playClick } from '@/lib/sound-8bit';
import { speakEnglish } from '@/lib/tts';
import type { QuestionItem } from '@/types/kingdom';
import { evaluateStudentAnswer } from '@/components/battle/answer-utils';

interface MultipleChoiceCardProps {
  question: QuestionItem;
  locked: boolean;
  onSubmitAnswer: (rawAnswer: string, optionIndex: number) => void;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'];

export function MultipleChoiceCard({
  question,
  locked,
  onSubmitAnswer,
}: MultipleChoiceCardProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const options =
    question.options && question.options.length > 0
      ? question.options
      : [question.correctAnswer];

  useEffect(() => {
    setSelectedIndex(null);
  }, [question.id]);

  useEffect(() => {
    if (locked) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const num = Number.parseInt(e.key, 10);
      if (num >= 1 && num <= options.length) {
        e.preventDefault();
        const idx = num - 1;
        playClick();
        setSelectedIndex(idx);
        onSubmitAnswer(options[idx], idx);
        return;
      }

      const letterIdx = OPTION_LABELS.indexOf(e.key.toUpperCase());
      if (letterIdx >= 0 && letterIdx < options.length) {
        e.preventDefault();
        playClick();
        setSelectedIndex(letterIdx);
        onSubmitAnswer(options[letterIdx], letterIdx);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [locked, options, onSubmitAnswer]);

  const handleChoose = (opt: string, idx: number) => {
    if (locked) return;
    playClick();
    setSelectedIndex(idx);
    onSubmitAnswer(opt, idx);
  };

  return (
    <div>
      {/* Top row: Clean readable question sentence + quiet speaker button */}
      <div className="flex items-start justify-between gap-3">
        <p className="text-lg leading-snug font-bold text-slate-50 sm:text-xl">
          {question.prompt}
        </p>

        <button
          type="button"
          onClick={() => {
            playClick();
            speakEnglish(question.ttsText || question.prompt);
          }}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
        >
          <Volume2 className="h-3.5 w-3.5" strokeWidth={2} />
          <span>Nghe</span>
        </button>
      </div>

      {/* Directly below: Clean 2x2 A/B/C/D options */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {options.map((opt, idx) => {
          const label = OPTION_LABELS[idx] ?? String(idx + 1);
          const isChosen = selectedIndex === idx;
          const isTrueOption = evaluateStudentAnswer(question, opt, idx).isCorrect;

          let cardStyle =
            'border-slate-700 bg-slate-800/60 text-slate-100 hover:border-amber-400/70 hover:bg-slate-800';
          let keycapStyle =
            'border-slate-600/80 bg-slate-900/80 text-slate-300';

          if (locked) {
            if (isTrueOption) {
              cardStyle =
                'border-emerald-500/70 bg-emerald-950/45 text-emerald-100';
              keycapStyle =
                'border-emerald-500/60 bg-emerald-900/60 text-emerald-200';
            } else if (isChosen && !isTrueOption) {
              cardStyle = 'border-rose-500/70 bg-rose-950/45 text-rose-100';
              keycapStyle = 'border-rose-500/60 bg-rose-900/60 text-rose-200';
            } else {
              cardStyle =
                'border-slate-800 bg-slate-900/40 text-slate-500 opacity-65';
              keycapStyle = 'border-slate-800 bg-slate-900/60 text-slate-500';
            }
          }

          return (
            <button
              key={`${question.id}-opt-${idx}`}
              type="button"
              disabled={locked}
              onClick={() => handleChoose(opt, idx)}
              className={`flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${cardStyle} disabled:cursor-default`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border text-xs font-semibold ${keycapStyle}`}
              >
                {label}
              </span>
              <span className="flex-1 text-sm leading-snug font-semibold sm:text-base">
                {opt}
              </span>
              {locked && isTrueOption && (
                <Check
                  className="h-4 w-4 shrink-0 text-emerald-400"
                  strokeWidth={2}
                />
              )}
              {locked && isChosen && !isTrueOption && (
                <X
                  className="h-4 w-4 shrink-0 text-rose-400"
                  strokeWidth={2}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
