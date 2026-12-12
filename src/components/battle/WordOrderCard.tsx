'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { playClick } from '@/lib/sound-8bit';
import { speakEnglish } from '@/lib/tts';
import type { QuestionItem } from '@/types/kingdom';
import { PixelButton } from '@/components/pixel/PixelFrame';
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
    <div className="space-y-4">
      {/* Header Badge & TTS */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-purple-400/50 bg-purple-500/15 px-3 py-1 font-heading text-xs font-extrabold tracking-wide text-purple-200 uppercase sm:text-sm">
          📜 Sắp Xếp Từ Thành Câu Hoàn Chỉnh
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

      {/* Prompt */}
      <div className="rounded-xl border-2 border-indigo-400/40 bg-[#0c1226] p-4 sm:p-5">
        <p className="text-xl leading-relaxed font-extrabold text-white sm:text-2xl">
          {question.prompt}
        </p>
      </div>

      {/* Sentence Assembly Tray */}
      <div className="min-h-[96px] rounded-xl border-3 border-amber-400/60 bg-[#121936] p-4">
        <div className="mb-2.5 flex items-center justify-between text-xs font-bold text-amber-200 sm:text-sm">
          <span>✍️ Khay Ghép Câu (chạm vào từ đã đặt để trả về kho):</span>
          <span>
            Đã chọn {placedChipIds.length}/{chips.length} từ
          </span>
        </div>

        {placedChipIds.length === 0 ? (
          <div className="flex min-h-[52px] items-center justify-center rounded-lg border-2 border-dashed border-indigo-400/40 px-3 py-2 text-base font-semibold text-slate-400">
            Hãy chạm lần lượt các thẻ từ bên dưới để ghép thành câu đúng...
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {placedChipIds.map((chipId) => {
              const chip = chipById.get(chipId);
              if (!chip) return null;
              return (
                <button
                  key={`placed-${chip.id}`}
                  type="button"
                  disabled={locked}
                  onClick={() => handleRemoveChip(chip.id)}
                  className="pixel-arcade-btn inline-flex min-h-[46px] cursor-pointer items-center rounded-lg border-2 border-yellow-200 bg-gradient-to-b from-amber-300 to-amber-500 px-3.5 py-2 text-lg font-extrabold text-slate-950"
                >
                  {chip.word}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Scrambled Word Bank */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 rounded-xl border-2 border-indigo-400/35 bg-[#0d1328] p-4">
        {chips.map((chip) => {
          const isPlaced = placedSet.has(chip.id);
          return (
            <button
              key={chip.id}
              type="button"
              disabled={locked || isPlaced}
              onClick={() => handleAddChip(chip.id)}
              className={`pixel-arcade-btn inline-flex min-h-[48px] items-center rounded-lg border-2 px-4 py-2 text-lg font-extrabold transition ${
                isPlaced
                  ? 'cursor-default border-slate-700 bg-slate-900/50 text-slate-600 opacity-35 shadow-none'
                  : 'cursor-pointer border-indigo-300 bg-gradient-to-b from-indigo-600 to-indigo-800 text-white hover:border-amber-300 hover:from-indigo-500 hover:to-indigo-700'
              }`}
            >
              {chip.word}
            </button>
          );
        })}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <PixelButton
            variant="slate"
            size="sm"
            disabled={locked || placedChipIds.length === 0}
            onClick={handlePopLast}
          >
            ↩️ Xóa từ cuối
          </PixelButton>
          <PixelButton
            variant="slate"
            size="sm"
            disabled={locked || placedChipIds.length === 0}
            onClick={handleReset}
          >
            🔄 Xếp lại
          </PixelButton>
        </div>

        <PixelButton
          variant="emerald"
          size="lg"
          disabled={!canSubmit}
          onClick={handleSubmit}
          className="flex-1 sm:flex-none"
        >
          ⚡ TUNG CHIÊU!
        </PixelButton>
      </div>
    </div>
  );
}
