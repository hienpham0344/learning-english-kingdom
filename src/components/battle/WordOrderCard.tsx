'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Volume2 } from 'lucide-react';
import { playClick } from '@/lib/sound-8bit';
import { speakEnglish } from '@/lib/tts';
import type { QuestionItem } from '@/types/kingdom';
import { prepareWordOrderTokens } from '@/components/battle/answer-utils';

interface WordOrderCardProps {
  question: QuestionItem;
  locked: boolean;
  onSubmitAnswer: (rawAnswer: string) => void;
}

export function WordOrderCard({
  question,
  locked,
  onSubmitAnswer,
}: WordOrderCardProps) {
  const chips = useMemo(
    () => prepareWordOrderTokens(question.correctAnswer, question.wordTokens),
    [question.correctAnswer, question.wordTokens],
  );

  const [placedChipIds, setPlacedChipIds] = useState<string[]>([]);

  useEffect(() => {
    setPlacedChipIds([]);
  }, [question.id]);

  const placedSet = useMemo(() => new Set(placedChipIds), [placedChipIds]);
  const chipById = useMemo(
    () => new Map(chips.map((c) => [c.id, c])),
    [chips],
  );

  const handleAddChip = (chipId: string) => {
    if (locked || placedSet.has(chipId)) return;
    playClick();
    setPlacedChipIds((prev) => [...prev, chipId]);
  };

  const handleRemoveChip = (chipId: string) => {
    if (locked) return;
    playClick();
    setPlacedChipIds((prev) => prev.filter((id) => id !== chipId));
  };

  const handlePopLast = () => {
    if (locked || placedChipIds.length === 0) return;
    playClick();
    setPlacedChipIds((prev) => prev.slice(0, -1));
  };

  const handleReset = () => {
    if (locked || placedChipIds.length === 0) return;
    playClick();
    setPlacedChipIds([]);
  };

  const constructedSentence = placedChipIds
    .map((id) => chipById.get(id)?.word ?? '')
    .filter(Boolean)
    .join(' ');

  const canSubmit = !locked && placedChipIds.length > 0;

  const handleSubmit = () => {
    if (!canSubmit) return;
    onSubmitAnswer(constructedSentence);
  };

  useEffect(() => {
    if (locked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Backspace' && placedChipIds.length > 0) {
        e.preventDefault();
        handlePopLast();
      } else if (e.key === 'Enter' && placedChipIds.length === chips.length) {
        e.preventDefault();
        onSubmitAnswer(constructedSentence);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked, placedChipIds, chips.length, constructedSentence]);

  return (
    <div>
      {/* Top row: Clean question sentence + quiet speaker */}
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

      <div className="mt-4 space-y-3.5">
        {/* Clean flat sentence assembly strip */}
        <div className="flex min-h-[48px] flex-wrap items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/60 px-3 py-2.5">
          {placedChipIds.length === 0 ? (
            <span className="text-xs text-slate-500 sm:text-sm">
              Chọn các từ bên dưới để ghép thành câu...
            </span>
          ) : (
            placedChipIds.map((chipId) => {
              const chip = chipById.get(chipId);
              if (!chip) return null;
              return (
                <button
                  key={`placed-${chip.id}`}
                  type="button"
                  disabled={locked}
                  onClick={() => handleRemoveChip(chip.id)}
                  className="cursor-pointer rounded-md border border-amber-400/70 bg-amber-500/15 px-3 py-1.5 text-sm font-semibold text-amber-200 transition-colors hover:bg-amber-500/25"
                >
                  {chip.word}
                </button>
              );
            })
          )}
        </div>

        {/* Clean clickable word tokens */}
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => {
            const isPlaced = placedSet.has(chip.id);
            return (
              <button
                key={chip.id}
                type="button"
                disabled={locked || isPlaced}
                onClick={() => handleAddChip(chip.id)}
                className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
                  isPlaced
                    ? 'cursor-default border-slate-800 bg-slate-900/40 text-slate-600 opacity-40'
                    : 'cursor-pointer border-slate-700 bg-slate-800/70 text-slate-100 hover:border-amber-400/70 hover:bg-slate-800'
                }`}
              >
                {chip.word}
              </button>
            );
          })}
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={locked || placedChipIds.length === 0}
              onClick={handlePopLast}
              className="h-9 cursor-pointer rounded-lg border border-slate-700 bg-slate-800/70 px-3 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Xóa từ cuối
            </button>
            <button
              type="button"
              disabled={locked || placedChipIds.length === 0}
              onClick={handleReset}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Đặt lại</span>
            </button>
          </div>

          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleSubmit}
            className="h-10 cursor-pointer rounded-lg bg-amber-500 px-5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Tung chiêu
          </button>
        </div>
      </div>
    </div>
  );
}
