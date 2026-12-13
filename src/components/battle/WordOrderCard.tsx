'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Swords, Volume2 } from 'lucide-react';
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

      <div className="mt-3.5 space-y-3">
        {/* Recessed Parchment Sentence Assembly Tray */}
        <div className="rpg-parchment-well flex min-h-[52px] flex-wrap items-center gap-2 rounded-xl px-3.5 py-2.5">
          {placedChipIds.length === 0 ? (
            <span className="text-xs font-semibold text-[#7c5c3b] sm:text-sm">
              Chạm vào các thẻ từ bên dưới để xếp thành câu...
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
                  className="cursor-pointer rounded-lg border-2 border-[#d97706] bg-gradient-to-b from-[#fffbeb] to-[#fde68a] px-3 py-1.5 text-sm font-extrabold text-[#2d190b] shadow-[0_3px_0_#b45309] transition-all select-none hover:brightness-105 active:translate-y-[2px] active:shadow-[0_1px_0_#b45309]"
                >
                  {chip.word}
                </button>
              );
            })
          )}
        </div>

        {/* Physical 3D Carved Ivory-Wood Word Chips */}
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => {
            const isPlaced = placedSet.has(chip.id);
            return (
              <button
                key={chip.id}
                type="button"
                disabled={locked || isPlaced}
                onClick={() => handleAddChip(chip.id)}
                className={`rounded-xl border-2 px-3.5 py-1.5 text-sm font-extrabold transition-all select-none ${
                  isPlaced
                    ? 'cursor-default border-[#d9c39e] bg-[#ead9bc]/55 text-[#a88a62] opacity-45'
                    : 'cursor-pointer border-[#c2a06f] bg-gradient-to-b from-[#fffefb] to-[#f6e6c7] text-[#2d190b] shadow-[inset_0_1.5px_0_#ffffff,0_3px_0_#9c7c52,0_5px_10px_rgba(45,25,11,0.12)] hover:border-[#d97706] hover:from-[#ffffff] hover:to-[#fef3c7] active:translate-y-[2px] active:shadow-[0_1px_0_#9c7c52]'
                }`}
              >
                {chip.word}
              </button>
            );
          })}
        </div>

        {/* Tactile Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={locked || placedChipIds.length === 0}
              onClick={handlePopLast}
              className="rpg-btn-wood h-9 cursor-pointer rounded-xl px-3 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
            >
              Xóa từ cuối
            </button>
            <button
              type="button"
              disabled={locked || placedChipIds.length === 0}
              onClick={handleReset}
              className="rpg-btn-wood inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#fcd34d]" strokeWidth={2.2} />
              <span>Đặt lại</span>
            </button>
          </div>

          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleSubmit}
            className="rpg-btn-emerald inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-5 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Swords className="h-4 w-4 text-[#fef08a]" strokeWidth={2.3} />
            <span>Tung chiêu</span>
          </button>
        </div>
      </div>
    </div>
  );
}
