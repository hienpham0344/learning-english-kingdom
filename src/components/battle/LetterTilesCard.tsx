'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Volume2 } from 'lucide-react';
import { playClick } from '@/lib/sound-8bit';
import { speakEnglish } from '@/lib/tts';
import type { QuestionItem } from '@/types/kingdom';
import { prepareLetterTilesData } from '@/components/battle/answer-utils';

interface LetterTilesCardProps {
  question: QuestionItem;
  locked: boolean;
  onSubmitAnswer: (rawAnswer: string) => void;
}

export function LetterTilesCard({
  question,
  locked,
  onSubmitAnswer,
}: LetterTilesCardProps) {
  const { slots, pool } = useMemo(
    () => prepareLetterTilesData(question.correctAnswer, question.letterTiles),
    [question.correctAnswer, question.letterTiles],
  );

  const [slotAssignments, setSlotAssignments] = useState<Record<number, string>>(
    {},
  );
  const [typingMode, setTypingMode] = useState(false);
  const [typedText, setTypedText] = useState('');

  useEffect(() => {
    setSlotAssignments({});
    setTypedText('');
  }, [question.id]);

  const fillableSlots = useMemo(
    () => slots.filter((s) => !s.isFixed),
    [slots],
  );

  const usedTileIds = useMemo(
    () => new Set(Object.values(slotAssignments)),
    [slotAssignments],
  );

  const tileById = useMemo(
    () => new Map(pool.map((tile) => [tile.id, tile])),
    [pool],
  );

  const allSlotsFilled = fillableSlots.every(
    (s) => Boolean(slotAssignments[s.slotIndex]),
  );

  const buildAnswerFromSlots = (): string =>
    slots
      .map((slot) => {
        if (slot.isFixed) return slot.fixedChar;
        const tileId = slotAssignments[slot.slotIndex];
        return tileId ? tileById.get(tileId)?.char ?? '' : '';
      })
      .join('');

  const handleTapTile = (tileId: string) => {
    if (locked || usedTileIds.has(tileId)) return;
    const nextEmptySlot = fillableSlots.find(
      (s) => !slotAssignments[s.slotIndex],
    );
    if (!nextEmptySlot) return;

    playClick();
    setSlotAssignments((prev) => ({
      ...prev,
      [nextEmptySlot.slotIndex]: tileId,
    }));
  };

  const handleRemoveFromSlot = (slotIndex: number) => {
    if (locked || !slotAssignments[slotIndex]) return;
    playClick();
    setSlotAssignments((prev) => {
      const next = { ...prev };
      delete next[slotIndex];
      return next;
    });
  };

  const handleBackspace = () => {
    if (locked) return;
    const filled = [...fillableSlots]
      .reverse()
      .find((s) => Boolean(slotAssignments[s.slotIndex]));
    if (!filled) return;
    handleRemoveFromSlot(filled.slotIndex);
  };

  const handleClearAll = () => {
    if (locked) return;
    playClick();
    setSlotAssignments({});
  };

  const handleSubmit = () => {
    if (locked) return;
    if (typingMode) {
      const val = typedText.trim();
      if (!val) return;
      onSubmitAnswer(val);
      return;
    }
    if (!allSlotsFilled) return;
    onSubmitAnswer(buildAnswerFromSlots());
  };

  useEffect(() => {
    if (locked || typingMode) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
        return;
      }

      if (e.key === 'Enter' && allSlotsFilled) {
        e.preventDefault();
        onSubmitAnswer(buildAnswerFromSlots());
        return;
      }

      if (e.key.length === 1 && /^[a-zA-Z0-9]$/.test(e.key)) {
        const upper = e.key.toUpperCase();
        const availableTile = pool.find(
          (t) => t.char === upper && !usedTileIds.has(t.id),
        );
        if (availableTile) {
          e.preventDefault();
          handleTapTile(availableTile.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked, typingMode, allSlotsFilled, pool, usedTileIds, slotAssignments]);

  const wordGroups = useMemo(() => {
    const groups: Array<typeof slots> = [];
    let currentGroup: typeof slots = [];
    for (const slot of slots) {
      if (slot.isFixed && slot.fixedChar === ' ') {
        if (currentGroup.length > 0) {
          groups.push(currentGroup);
          currentGroup = [];
        }
      } else {
        currentGroup.push(slot);
      }
    }
    if (currentGroup.length > 0) {
      groups.push(currentGroup);
    }
    return groups;
  }, [slots]);

  return (
    <div>
      {/* Top row: Clean question sentence + mode switch & speaker */}
      <div className="flex items-start justify-between gap-3">
        <p className="text-lg leading-snug font-bold text-slate-50 sm:text-xl">
          {question.prompt}
        </p>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              playClick();
              setTypingMode((prev) => !prev);
            }}
            className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white disabled:opacity-50"
          >
            {typingMode ? 'Ghép chữ' : 'Gõ phím'}
          </button>

          <button
            type="button"
            onClick={() => {
              playClick();
              speakEnglish(question.ttsText || question.prompt);
            }}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
          >
            <Volume2 className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Nghe</span>
          </button>
        </div>
      </div>

      {!typingMode ? (
        <div className="mt-4 space-y-3.5">
          {/* Answer slots */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-700/80 bg-slate-900/60 px-3.5 py-3">
            {wordGroups.map((group, gIdx) => (
              <div
                key={`word-group-${gIdx}`}
                className="flex flex-wrap items-center gap-1.5"
              >
                {group.map((slot) => {
                  if (slot.isFixed) {
                    return (
                      <span
                        key={slot.slotIndex}
                        className="inline-flex h-10 min-w-[30px] items-center justify-center rounded-md border border-slate-700 bg-slate-800/60 px-2 text-base font-bold text-slate-300"
                      >
                        {slot.fixedChar}
                      </span>
                    );
                  }

                  const assignedTileId = slotAssignments[slot.slotIndex];
                  const char = assignedTileId
                    ? tileById.get(assignedTileId)?.char ?? ''
                    : '';

                  return (
                    <button
                      key={slot.slotIndex}
                      type="button"
                      disabled={locked || !assignedTileId}
                      onClick={() => handleRemoveFromSlot(slot.slotIndex)}
                      aria-label={
                        char
                          ? `Gỡ chữ ${char}`
                          : `Ô trống thứ ${slot.slotIndex + 1}`
                      }
                      className={`flex h-10 w-9 items-center justify-center rounded-md border text-base font-bold transition-colors sm:h-11 sm:w-10 sm:text-lg ${
                        char
                          ? 'cursor-pointer border-amber-400/80 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                          : 'border-dashed border-slate-700 bg-slate-950/60 text-slate-600'
                      }`}
                    >
                      {char || '_'}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Available letter tiles */}
          <div className="flex flex-wrap items-center gap-2">
            {pool.map((tile) => {
              const isUsed = usedTileIds.has(tile.id);
              return (
                <button
                  key={tile.id}
                  type="button"
                  disabled={locked || isUsed}
                  onClick={() => handleTapTile(tile.id)}
                  className={`flex h-10 min-w-[40px] items-center justify-center rounded-lg border px-2.5 text-base font-bold transition-colors ${
                    isUsed
                      ? 'cursor-default border-slate-800 bg-slate-900/40 text-slate-600 opacity-40'
                      : 'cursor-pointer border-slate-700 bg-slate-800/70 text-slate-100 hover:border-amber-400/70 hover:bg-slate-800'
                  }`}
                >
                  {tile.char}
                </button>
              );
            })}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={locked || usedTileIds.size === 0}
                onClick={handleBackspace}
                className="h-9 cursor-pointer rounded-lg border border-slate-700 bg-slate-800/70 px-3 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                Xóa 1 chữ
              </button>
              <button
                type="button"
                disabled={locked || usedTileIds.size === 0}
                onClick={handleClearAll}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Đặt lại</span>
              </button>
            </div>

            <button
              type="button"
              disabled={locked || !allSlotsFilled}
              onClick={handleSubmit}
              className="h-10 cursor-pointer rounded-lg bg-amber-500 px-5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Tung chiêu
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
          className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <input
            id={`type-input-${question.id}`}
            type="text"
            value={typedText}
            disabled={locked}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            placeholder={`Nhập đáp án (${fillableSlots.length} ký tự)...`}
            onChange={(e) => setTypedText(e.target.value)}
            className="h-10 flex-1 rounded-lg border border-slate-700 bg-slate-900/80 px-3.5 text-sm font-semibold text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={locked || typedText.trim().length === 0}
            className="h-10 shrink-0 cursor-pointer rounded-lg bg-amber-500 px-5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Tung chiêu
          </button>
        </form>
      )}
    </div>
  );
}
