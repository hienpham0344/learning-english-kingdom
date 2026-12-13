'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Keyboard, RotateCcw, Swords, Volume2 } from 'lucide-react';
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
      {/* Top row: Crisp dark-espresso question sentence + mode switch & brass speaker */}
      <div className="flex items-start justify-between gap-3">
        <p className="text-base leading-snug font-extrabold text-[#2d190b] sm:text-xl">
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
            className="rpg-btn-wood inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-extrabold disabled:opacity-50"
          >
            <Keyboard className="h-3.5 w-3.5 text-[#fcd34d]" strokeWidth={2.2} />
            <span>{typingMode ? 'Ghép chữ' : 'Gõ phím'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playClick();
              speakEnglish(question.ttsText || question.prompt);
            }}
            className="rpg-btn-gold inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold"
          >
            <Volume2 className="h-3.5 w-3.5" strokeWidth={2.3} />
            <span>Nghe</span>
          </button>
        </div>
      </div>

      {!typingMode ? (
        <div className="mt-3.5 space-y-3">
          {/* Recessed Parchment Answer Slots Well */}
          <div className="rpg-parchment-well flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-3.5 py-3">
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
                        className="inline-flex h-10 min-w-[30px] items-center justify-center rounded-lg border-2 border-[#b89768] bg-[#f3e3c6] px-2 text-base font-extrabold text-[#4a2e16] shadow-[0_2px_0_#a38254]"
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
                      className={`flex h-10 w-9 items-center justify-center rounded-lg border-2 text-base font-extrabold transition-all select-none sm:h-11 sm:w-10 sm:text-lg ${
                        char
                          ? 'cursor-pointer border-[#d97706] bg-gradient-to-b from-[#fffbeb] to-[#fde68a] text-[#2d190b] shadow-[0_3px_0_#b45309] hover:brightness-105 active:translate-y-[2px] active:shadow-[0_1px_0_#b45309]'
                          : 'border-dashed border-[#bfa074] bg-[#e9d7b7]/80 text-[#8c6b43] shadow-[inset_0_2px_3px_rgba(74,42,18,0.12)]'
                      }`}
                    >
                      {char || '_'}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Physical 3D Scrabble / Ivory-Wood Letter Tiles */}
          <div className="flex flex-wrap items-center gap-2">
            {pool.map((tile) => {
              const isUsed = usedTileIds.has(tile.id);
              return (
                <button
                  key={tile.id}
                  type="button"
                  disabled={locked || isUsed}
                  onClick={() => handleTapTile(tile.id)}
                  className={`flex h-10 min-w-[42px] items-center justify-center rounded-xl border-2 px-2.5 text-base font-extrabold transition-all select-none ${
                    isUsed
                      ? 'cursor-default border-[#d9c39e] bg-[#ead9bc]/55 text-[#a88a62] opacity-45'
                      : 'cursor-pointer border-[#c2a06f] bg-gradient-to-b from-[#fffefb] to-[#f6e6c7] text-[#2d190b] shadow-[inset_0_1.5px_0_#ffffff,0_3px_0_#9c7c52,0_5px_10px_rgba(45,25,11,0.12)] hover:border-[#d97706] hover:from-[#ffffff] hover:to-[#fef3c7] active:translate-y-[2px] active:shadow-[0_1px_0_#9c7c52]'
                  }`}
                >
                  {tile.char}
                </button>
              );
            })}
          </div>

          {/* Tactile Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={locked || usedTileIds.size === 0}
                onClick={handleBackspace}
                className="rpg-btn-wood h-9 cursor-pointer rounded-xl px-3 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
              >
                Xóa 1 chữ
              </button>
              <button
                type="button"
                disabled={locked || usedTileIds.size === 0}
                onClick={handleClearAll}
                className="rpg-btn-wood inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#fcd34d]" strokeWidth={2.2} />
                <span>Đặt lại</span>
              </button>
            </div>

            <button
              type="button"
              disabled={locked || !allSlotsFilled}
              onClick={handleSubmit}
              className="rpg-btn-emerald inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-5 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Swords className="h-4 w-4 text-[#fef08a]" strokeWidth={2.3} />
              <span>Tung chiêu</span>
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
          className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center"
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
            className="h-11 flex-1 rounded-xl border-2 border-[#cbb084] bg-[#fffaf0] px-3.5 text-sm font-extrabold text-[#2d190b] shadow-[inset_0_2px_4px_rgba(74,42,18,0.14)] placeholder:font-semibold placeholder:text-[#9c7c52] focus:border-[#d97706] focus:ring-2 focus:ring-[#f59e0b]/30 focus:outline-none"
          />
          <button
            type="submit"
            disabled={locked || typedText.trim().length === 0}
            className="rpg-btn-emerald inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-5 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Swords className="h-4 w-4 text-[#fef08a]" strokeWidth={2.3} />
            <span>Tung chiêu</span>
          </button>
        </form>
      )}
    </div>
  );
}
