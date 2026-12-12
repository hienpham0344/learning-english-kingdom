'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { playClick } from '@/lib/sound-8bit';
import { speakEnglish } from '@/lib/tts';
import type { QuestionItem } from '@/types/kingdom';
import { PixelButton } from '@/components/pixel/PixelFrame';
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

  // Maps fillable slotIndex -> tile.id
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

  // Keyboard support in Tile Mode (A-Z, Backspace, Enter)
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

  // Group slots by word (split on space fixed slots) so multi-word answers wrap cleanly!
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
    <div className="space-y-4">
      {/* Mode Header + Toggle + TTS */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/50 bg-emerald-500/15 px-3 py-1 font-heading text-xs font-extrabold tracking-wide text-emerald-200 uppercase sm:text-sm">
          🧩 Ghép Chữ Cái 16-Bit ({fillableSlots.length} chữ cái)
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              playClick();
              setTypingMode((prev) => !prev);
            }}
            className="pixel-arcade-btn inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border-2 border-indigo-400/70 bg-indigo-950/80 px-3 py-1.5 text-xs font-extrabold text-indigo-100 hover:border-amber-300 sm:text-sm"
          >
            {typingMode ? '🧩 Đổi sang Ghép Thẻ Chữ' : '⌨️ Đổi sang Gõ Bàn Phím'}
          </button>

          <button
            type="button"
            onClick={() => {
              playClick();
              speakEnglish(question.ttsText || question.prompt);
            }}
            className="pixel-arcade-btn inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border-2 border-amber-300 bg-amber-500/20 px-3.5 py-1.5 text-sm font-extrabold text-amber-200 hover:bg-amber-500/30"
          >
            <span aria-hidden="true">🔊</span>
            <span>Nghe đọc</span>
          </button>
        </div>
      </div>

      {/* Question Prompt */}
      <div className="rounded-xl border-2 border-indigo-400/40 bg-[#0c1226] p-4 sm:p-5">
        <p className="text-xl leading-relaxed font-extrabold text-white sm:text-2xl">
          {question.prompt}
        </p>
      </div>

      {!typingMode ? (
        <>
          {/* 16-Bit Answer Slots Tray (supports multi-word gaps automatically) */}
          <div className="rounded-xl border-3 border-amber-400/60 bg-[#121936] p-4">
            <div className="mb-2 flex items-center justify-between text-xs font-bold text-amber-200/90 sm:text-sm">
              <span>✨ Chạm vào thẻ chữ bên dưới để lấp đầy ô trống (chạm ô đã điền để gỡ):</span>
              {wordGroups.length > 1 && (
                <span className="rounded bg-amber-400/20 px-2 py-0.5 text-amber-300">
                  {wordGroups.length} từ (đã tách sẵn khoảng trắng)
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 py-2">
              {wordGroups.map((group, gIdx) => (
                <div
                  key={`word-group-${gIdx}`}
                  className="flex flex-wrap items-center gap-1.5 sm:gap-2"
                >
                  {group.map((slot) => {
                    if (slot.isFixed) {
                      return (
                        <span
                          key={slot.slotIndex}
                          className="inline-flex h-12 min-w-[36px] items-center justify-center rounded-lg border-2 border-amber-400/40 bg-amber-500/10 px-2 font-heading text-xl font-extrabold text-amber-300"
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
                          char ? `Gỡ chữ ${char}` : `Ô trống thứ ${slot.slotIndex + 1}`
                        }
                        className={`flex h-12 w-11 items-center justify-center rounded-lg border-3 font-heading text-xl font-extrabold transition sm:h-13 sm:w-12 sm:text-2xl ${
                          char
                            ? 'cursor-pointer border-amber-300 bg-gradient-to-b from-amber-400 to-amber-600 text-slate-950 shadow-[0_3px_0_#78350f] hover:brightness-110'
                            : 'border-dashed border-indigo-400/60 bg-[#0a0f22] text-slate-500'
                        }`}
                      >
                        {char || '_'}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Clickable 16-Bit Letter Tile Bank */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 rounded-xl border-2 border-indigo-400/35 bg-[#0d1328] p-4">
            {pool.map((tile) => {
              const isUsed = usedTileIds.has(tile.id);
              return (
                <button
                  key={tile.id}
                  type="button"
                  disabled={locked || isUsed}
                  onClick={() => handleTapTile(tile.id)}
                  className={`pixel-arcade-btn flex min-h-[50px] min-w-[50px] items-center justify-center rounded-lg border-2 px-3 font-heading text-xl font-extrabold transition sm:min-h-[54px] sm:min-w-[54px] sm:text-2xl ${
                    isUsed
                      ? 'cursor-default border-slate-700 bg-slate-900/50 text-slate-600 opacity-35 shadow-none'
                      : 'cursor-pointer border-indigo-300 bg-gradient-to-b from-indigo-500 to-indigo-700 text-white hover:border-amber-300 hover:from-indigo-400 hover:to-indigo-600'
                  }`}
                >
                  {tile.char}
                </button>
              );
            })}
          </div>

          {/* Action Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <PixelButton
                variant="slate"
                size="sm"
                disabled={locked || usedTileIds.size === 0}
                onClick={handleBackspace}
              >
                ↩️ Xóa 1 chữ
              </PixelButton>
              <PixelButton
                variant="slate"
                size="sm"
                disabled={locked || usedTileIds.size === 0}
                onClick={handleClearAll}
              >
                🔄 Xếp lại
              </PixelButton>
            </div>

            <PixelButton
              variant="emerald"
              size="lg"
              disabled={locked || !allSlotsFilled}
              onClick={handleSubmit}
              className="flex-1 sm:flex-none"
            >
              ⚡ TUNG CHIÊU!
            </PixelButton>
          </div>
        </>
      ) : (
        /* Optional Unikey-Safe Keyboard Typing Mode */
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
          className="space-y-3 rounded-xl border-3 border-amber-400/60 bg-[#121936] p-4 sm:p-5"
        >
          <label
            htmlFor={`type-input-${question.id}`}
            className="block text-base font-bold text-amber-200"
          >
            ⌨️ Nhập đáp án tiếng Anh của em ({fillableSlots.length} chữ cái):
          </label>
          <input
            id={`type-input-${question.id}`}
            type="text"
            value={typedText}
            disabled={locked}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            placeholder="Gõ đáp án tại đây..."
            onChange={(e) => setTypedText(e.target.value)}
            className="min-h-[54px] w-full rounded-xl border-3 border-indigo-400 bg-[#090e1f] px-4 py-3 text-xl font-extrabold text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
          />
          <p className="text-sm font-semibold text-emerald-300">
            💡 Mẹo thân thiện: Dù máy đang bật Unikey lỡ dính dấu tiếng Việt, hệ thống vẫn tự nhận diện chuẩn cho em!
          </p>
          <div className="flex justify-end pt-1">
            <PixelButton
              type="submit"
              variant="emerald"
              size="lg"
              disabled={locked || typedText.trim().length === 0}
            >
              ⚡ TUNG CHIÊU!
            </PixelButton>
          </div>
        </form>
      )}
    </div>
  );
}
