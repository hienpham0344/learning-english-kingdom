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
      {/* Top row: Crisp dark-espresso question prompt + tactile brass Nghe button */}
      <div className="flex items-start justify-between gap-3">
        <p className="text-base leading-snug font-extrabold text-[#2d190b] sm:text-xl">
          {question.prompt}
        </p>

        <button
          type="button"
          onClick={() => {
            playClick();
            speakEnglish(question.ttsText || question.prompt);
          }}
          className="rpg-btn-gold inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold"
        >
          <Volume2 className="h-3.5 w-3.5" strokeWidth={2.3} />
          <span>Nghe</span>
        </button>
      </div>

      {/* 2x2 Tactile 3D Cream-Stone Answer Tiles with Brass Keycaps */}
      <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {options.map((opt, idx) => {
          const label = OPTION_LABELS[idx] ?? String(idx + 1);
          const isChosen = selectedIndex === idx;
          const isTrueOption = evaluateStudentAnswer(question, opt, idx).isCorrect;

          let cardStyle =
            'border-[#cbb084] bg-[#fffdf7] text-[#2d190b] shadow-[0_4px_0_#b59668] hover:border-[#d97706] hover:bg-[#fffbeb] active:translate-y-[3px] active:shadow-[0_1px_0_#b59668]';
          let keycapStyle =
            'border-[#92400e] bg-gradient-to-b from-[#fef08a] to-[#f59e0b] text-[#3b1704] shadow-[0_2px_0_#78350f]';

          if (locked) {
            if (isTrueOption) {
              cardStyle =
                'border-[#059669] bg-[#ecfdf5] text-[#064e3b] shadow-[0_3px_0_#047857]';
              keycapStyle =
                'border-[#047857] bg-[#10b981] text-white shadow-[0_2px_0_#065f46]';
            } else if (isChosen && !isTrueOption) {
              cardStyle =
                'border-[#e11d48] bg-[#fff1f2] text-[#881337] shadow-[0_3px_0_#be123c]';
              keycapStyle =
                'border-[#be123c] bg-[#f43f5e] text-white shadow-[0_2px_0_#9f1239]';
            } else {
              cardStyle =
                'border-[#dfd0b5] bg-[#f6ebd7]/70 text-[#8c6b43] opacity-70 shadow-[0_2px_0_#d5c09b]';
              keycapStyle =
                'border-[#cbb084] bg-[#efe0c2] text-[#7c5c3b]';
            }
          }

          return (
            <button
              key={`${question.id}-opt-${idx}`}
              type="button"
              disabled={locked}
              onClick={() => handleChoose(opt, idx)}
              className={`flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 text-left font-bold transition-all select-none ${cardStyle} disabled:cursor-default`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-extrabold ${keycapStyle}`}
              >
                {label}
              </span>
              <span className="flex-1 text-sm leading-snug font-bold sm:text-base">
                {opt}
              </span>
              {locked && isTrueOption && (
                <Check
                  className="h-4 w-4 shrink-0 text-[#059669]"
                  strokeWidth={2.6}
                />
              )}
              {locked && isChosen && !isTrueOption && (
                <X
                  className="h-4 w-4 shrink-0 text-[#e11d48]"
                  strokeWidth={2.6}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
