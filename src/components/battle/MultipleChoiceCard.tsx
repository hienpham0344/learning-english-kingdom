'use client';

import React, { useEffect, useState } from 'react';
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
  const options = question.options && question.options.length > 0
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
    <div className="space-y-4">
      {/* Mode Badge & English TTS Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-400/50 bg-sky-500/15 px-3 py-1 font-heading text-xs font-extrabold tracking-wide text-sky-200 uppercase sm:text-sm">
          🎯 Trắc Nghiệm Chọn Đòn Đánh (Phím 1–4)
        </span>

        <button
          type="button"
          onClick={() => {
            playClick();
            speakEnglish(question.ttsText || question.prompt);
          }}
          className="pixel-arcade-btn inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border-2 border-amber-300 bg-amber-500/20 px-3.5 py-1.5 text-sm font-extrabold text-amber-200 hover:bg-amber-500/30"
        >
          <span aria-hidden="true">🔊</span>
          <span>Nghe đọc</span>
        </button>
      </div>

      {/* High-contrast Grade 6 Question Prompt (Nunito >= 20px bold) */}
      <div className="rounded-xl border-2 border-indigo-400/40 bg-[#0c1226] p-4 sm:p-5">
        <p className="text-xl leading-relaxed font-extrabold text-white sm:text-2xl">
          {question.prompt}
        </p>
      </div>

      {/* 4 Chunky A/B/C/D RPG Option Buttons */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {options.map((opt, idx) => {
          const label = OPTION_LABELS[idx] ?? String(idx + 1);
          const isChosen = selectedIndex === idx;
          const isTrueOption = evaluateStudentAnswer(question, opt, idx).isCorrect;

          let cardStyle =
            'border-indigo-400/55 bg-gradient-to-b from-[#1a2448] to-[#121a36] text-white hover:border-amber-300 hover:from-[#222f5c] hover:to-[#172142]';

          if (locked) {
            if (isTrueOption) {
              cardStyle =
                'border-emerald-300 bg-gradient-to-b from-emerald-600/80 to-emerald-800/90 text-white shadow-[0_0_18px_rgba(52,211,153,0.45)]';
            } else if (isChosen && !isTrueOption) {
              cardStyle =
                'border-rose-400 bg-gradient-to-b from-rose-700/80 to-rose-900/90 text-rose-100';
            } else {
              cardStyle =
                'border-slate-700 bg-[#0f152a] text-slate-400 opacity-65';
            }
          }

          return (
            <button
              key={`${question.id}-opt-${idx}`}
              type="button"
              disabled={locked}
              onClick={() => handleChoose(opt, idx)}
              className={`pixel-arcade-btn flex min-h-[60px] w-full cursor-pointer items-center gap-3.5 rounded-xl border-3 px-4 py-3 text-left transition ${cardStyle} disabled:cursor-default`}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-amber-300/80 bg-slate-950/75 font-heading text-lg font-extrabold text-amber-300">
                {label}
              </span>
              <span className="flex-1 text-lg leading-snug font-extrabold sm:text-xl">
                {opt}
              </span>
              {locked && isTrueOption && (
                <span className="shrink-0 text-xl font-extrabold text-emerald-200">
                  ✓
                </span>
              )}
              {locked && isChosen && !isTrueOption && (
                <span className="shrink-0 text-xl font-extrabold text-rose-200">
                  ✗
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
