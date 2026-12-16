'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Volume2 } from 'lucide-react';
import type { QuestionItem } from '@/types/kingdom';
import {
  PixelBadge,
  PixelButton,
  PixelFrame,
} from '@/components/pixel/PixelFrame';

export interface TypingWrongFeedback {
  wrongAnswer: string;
  shakeSeq: number;
  aiReply: string | null;
  loadingAi: boolean;
}

export interface TypingAnswerPanelProps {
  open: boolean;
  question: QuestionItem | null;
  questionNumber: number;
  totalQuestions: number;
  isBoss?: boolean;
  heartsLeft: number;
  feedback: TypingWrongFeedback | null;
  onSubmit: (answer: string) => void;
  onClose: () => void;
  onSpeakPrompt?: () => void;
  onAskAi?: () => void;
}

function PixelKeyboardGlyph() {
  return (
    <svg
      viewBox="0 0 18 12"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className="h-3.5 w-5 shrink-0"
    >
      <rect x="0" y="0" width="18" height="12" fill="#180c06" />
      <rect x="1" y="1" width="16" height="10" fill="#1e293b" />
      <rect x="2" y="2" width="2" height="2" fill="#fde68a" />
      <rect x="5" y="2" width="2" height="2" fill="#f8fafc" />
      <rect x="8" y="2" width="2" height="2" fill="#f8fafc" />
      <rect x="11" y="2" width="2" height="2" fill="#f8fafc" />
      <rect x="14" y="2" width="2" height="2" fill="#f8fafc" />
      <rect x="3" y="5" width="2" height="2" fill="#e2e8f0" />
      <rect x="6" y="5" width="2" height="2" fill="#e2e8f0" />
      <rect x="9" y="5" width="2" height="2" fill="#e2e8f0" />
      <rect x="12" y="5" width="2" height="2" fill="#e2e8f0" />
      <rect x="4" y="8" width="8" height="2" fill="#6ee7b7" />
      <rect x="13" y="8" width="3" height="2" fill="#fbbf24" />
    </svg>
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildLengthCue(question: QuestionItem): string | null {
  const candidates = [question.correctAnswer, ...(question.acceptedAnswers ?? [])]
    .map((entry) => entry.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
  if (candidates.length === 0) return null;

  const primary = candidates[0];
  const wordCount = primary.split(' ').length;
  const charCount = primary.replace(/\s+/g, '').length;
  if (charCount <= 0) return null;

  const allSameShape = candidates.every((entry) => {
    const words = entry.split(' ').length;
    const chars = entry.replace(/\s+/g, '').length;
    return words === wordCount && chars === charCount;
  });

  if (allSameShape) {
    return `${wordCount} từ · ${charCount} ký tự`;
  }
  const allSameWords = candidates.every((entry) => entry.split(' ').length === wordCount);
  return allSameWords ? `${wordCount} từ` : 'Gõ đáp án chính xác';
}

function redactLeakedAnswers(text: string, question: QuestionItem): string {
  const targets = [question.correctAnswer, ...(question.acceptedAnswers ?? [])]
    .map((entry) => entry.trim().replace(/\s+/g, ' '))
    .filter((entry) => entry.length >= 2)
    .sort((a, b) => b.length - a.length);

  let sanitized = text;
  for (const target of targets) {
    const escaped = escapeRegExp(target);
    const isAsciiWord = /^[A-Za-z0-9'\s-]+$/.test(target);
    const pattern = isAsciiWord
      ? new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'gi')
      : new RegExp(escaped, 'gi');
    sanitized = sanitized.replace(pattern, '___');
  }
  return sanitized;
}

function buildSafeInlineTip(question: QuestionItem, aiReply: string | null): string {
  if (aiReply && aiReply.trim()) {
    return redactLeakedAnswers(aiReply.trim(), question);
  }
  const rawExplanation = (question.explanationVi || '').trim();
  if (rawExplanation) {
    const redacted = redactLeakedAnswers(rawExplanation, question);
    if (redacted === rawExplanation) {
      return rawExplanation;
    }
  }
  return 'Kiểm tra lại chính tả từng chữ cái rồi thử gõ lại nhé!';
}

export function TypingAnswerPanel({
  open,
  question,
  questionNumber,
  totalQuestions,
  isBoss = false,
  heartsLeft,
  feedback,
  onSubmit,
  onClose,
  onSpeakPrompt,
  onAskAi,
}: TypingAnswerPanelProps) {
  const [inputValue, setInputValue] = useState('');
  const [emptyNotice, setEmptyNotice] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const composingRef = useRef<boolean>(false);

  const questionId = question?.id ?? '';

  // Clear input when switching to a different question
  useEffect(() => {
    setInputValue('');
    setEmptyNotice(false);
  }, [questionId]);

  // Auto-focus when panel opens
  useEffect(() => {
    if (!open) return;
    setEmptyNotice(false);
    const frameId = window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [open, questionId]);

  // Refocus and highlight text on wrong attempt so student can fix immediately
  useEffect(() => {
    if (!open || !feedback?.shakeSeq) return;
    const frameId = window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [open, feedback?.shakeSeq]);

  const lengthCue = useMemo(
    () => (question ? buildLengthCue(question) : null),
    [question],
  );

  const safeTip = useMemo(
    () => (question && feedback ? buildSafeInlineTip(question, feedback.aiReply) : null),
    [question, feedback],
  );

  if (!open || !question) return null;

  const handleFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (composingRef.current) return;
    const trimmed = inputValue.trim();
    if (!trimmed) {
      setEmptyNotice(true);
      inputRef.current?.focus({ preventScroll: true });
      return;
    }
    setEmptyNotice(false);
    onSubmit(trimmed);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const isImeComposing =
      e.nativeEvent.isComposing || composingRef.current || e.keyCode === 229;

    if (e.key === 'Enter' && isImeComposing) {
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape' && !isImeComposing) {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  const handlePanelKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const isImeComposing =
      e.nativeEvent.isComposing || composingRef.current || e.keyCode === 229;
    if (e.key === 'Escape' && !isImeComposing) {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="typing-answer-prompt"
      onKeyDown={handlePanelKeyDown}
      className="pointer-events-none fixed inset-x-0 bottom-3 z-40 flex justify-center px-2.5 sm:bottom-6 sm:px-4"
    >
      <style>{`
        @keyframes typingPanelStepShakeA {
          0% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(4px); }
          100% { transform: translateX(0); }
        }
        @keyframes typingPanelStepShakeB {
          0% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(4px); }
          100% { transform: translateX(0); }
        }
        .typing-panel-shake-a {
          animation: typingPanelStepShakeA 260ms steps(2, end);
        }
        .typing-panel-shake-b {
          animation: typingPanelStepShakeB 260ms steps(2, end);
        }
        @media (prefers-reduced-motion: reduce) {
          .typing-panel-shake-a,
          .typing-panel-shake-b {
            animation: none;
          }
        }
      `}</style>

      <div
        className={`pointer-events-auto w-full max-w-lg max-h-[calc(100dvh-6.25rem)] overflow-y-auto ${
          feedback
            ? feedback.shakeSeq % 2 === 1
              ? 'typing-panel-shake-a'
              : 'typing-panel-shake-b'
            : ''
        }`}
      >
        <PixelFrame
          variant="parchment"
          withCorners
          className="relative px-3.5 py-3 sm:px-5 sm:py-4"
        >
          {/* Header Row: Mode badge + length cue + TTS button */}
          <div className="flex flex-wrap items-center gap-1.5">
            <PixelBadge
              variant="royal"
              size="sm"
              icon={<PixelKeyboardGlyph />}
            >
              NHẬP ĐÁP ÁN · GÕ CHỮ
            </PixelBadge>

            {isBoss && (
              <PixelBadge variant="crimson" size="sm">
                TRÙM
              </PixelBadge>
            )}

            {totalQuestions > 0 && (
              <PixelBadge variant="wood" size="sm">
                Câu {questionNumber}/{totalQuestions}
              </PixelBadge>
            )}

            {lengthCue && (
              <span className="inline-flex items-center rounded-[2px] border-2 border-[#b45309] bg-[#fef3c7] px-2 py-0.5 text-xs font-extrabold text-[#78350f]">
                {lengthCue}
              </span>
            )}

            {onSpeakPrompt && (
              <button
                type="button"
                onClick={() => {
                  onSpeakPrompt();
                  inputRef.current?.focus({ preventScroll: true });
                }}
                aria-label="Nghe đọc câu hỏi"
                className="rpg-btn-royal ml-auto inline-flex h-8 cursor-pointer items-center gap-1 rounded-[2px] px-2.5 text-xs font-extrabold"
              >
                <Volume2 size={15} strokeWidth={2.5} />
                <span className="hidden sm:inline">Nghe đọc</span>
              </button>
            )}
          </div>

          {/* Question Prompt (>= 18px VN-safe typography, line-height >= 1.35) */}
          <p
            id="typing-answer-prompt"
            className="mt-2.5 text-[18px] leading-[1.4] font-extrabold wrap-anywhere text-[#1b120c] sm:text-[20px]"
          >
            {question.prompt}
          </p>

          {/* Form with auto-focused text input */}
          <form onSubmit={handleFormSubmit} className="mt-3 space-y-2.5">
            <div>
              <label htmlFor="student-typing-answer-input" className="sr-only">
                Nhập đáp án của em
              </label>
              <input
                ref={inputRef}
                id="student-typing-answer-input"
                type="text"
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  if (emptyNotice) setEmptyNotice(false);
                }}
                onCompositionStart={() => {
                  composingRef.current = true;
                }}
                onCompositionEnd={() => {
                  composingRef.current = false;
                }}
                onKeyDown={handleInputKeyDown}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="send"
                placeholder="Gõ đáp án (VD: apple) rồi nhấn Enter..."
                className="w-full rounded-[2px] border-[3px] border-[#1b120c] bg-white px-3.5 py-2.5 text-[18px] leading-[1.35] font-bold text-[#1b120c] shadow-[inset_2px_2px_0_#d4b483] placeholder:text-[#78716c] focus:border-[#2563eb] focus:shadow-[inset_2px_2px_0_#bfdbfe,0_0_0_2px_#fbbf24] focus:outline-none sm:text-[20px]"
              />
              <p className="mt-1 text-xs font-bold text-[#6b4220]">
                Không phân biệt chữ hoa/thường · Tự động bỏ khoảng trắng thừa
              </p>
            </div>

            {emptyNotice && (
              <div
                role="alert"
                className="rounded-[2px] border-2 border-[#b45309] bg-[#fef3c7] px-3 py-1.5 text-xs font-extrabold text-[#78350f]"
              >
                Em hãy gõ đáp án vào ô trống trước khi nhấn Trả lời nhé!
              </div>
            )}

            {/* Inline error feedback on wrong attempt (NEVER reveals exact answer while hearts > 0) */}
            {feedback && heartsLeft > 0 && (
              <div
                role="alert"
                aria-live="polite"
                className="space-y-1.5 rounded-[2px] border-[2px] border-[#881337] bg-[#fff1f2] px-3 py-2 text-sm text-[#4c0519] shadow-[inset_1px_1px_0_#fecdd3]"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-extrabold text-[#9f1239]">
                    Chưa khớp &ldquo;{feedback.wrongAnswer}&rdquo; · -1 tim
                  </span>
                  <span className="rounded-[2px] border border-[#be123c] bg-[#ffe4e6] px-1.5 py-0.5 text-xs font-extrabold text-[#9f1239] tabular-nums">
                    Còn {heartsLeft} tim
                  </span>
                </div>

                {safeTip && (
                  <p className="text-[14px] leading-[1.45] font-semibold wrap-anywhere text-[#2e1d12]">
                    {safeTip}
                  </p>
                )}

                {onAskAi && !feedback.aiReply && (
                  <div className="pt-0.5">
                    <PixelButton
                      type="button"
                      silent
                      variant="royal"
                      size="sm"
                      disabled={feedback.loadingAi}
                      onClick={() => {
                        onAskAi();
                        inputRef.current?.focus({ preventScroll: true });
                      }}
                    >
                      <Sparkles size={14} />
                      {feedback.loadingAi
                        ? 'Cô Giáo AI đang gợi ý...'
                        : 'Hỏi Cô Giáo AI'}
                    </PixelButton>
                  </div>
                )}
              </div>
            )}

            {/* Primary & Secondary Action Row */}
            <div className="flex items-center gap-2 pt-0.5">
              <PixelButton
                type="submit"
                silent
                variant="emerald"
                size="md"
                className="flex-1"
              >
                <span>Trả lời</span>
                <kbd className="hidden text-xs opacity-90 sm:inline">
                  [Enter]
                </kbd>
              </PixelButton>
              <PixelButton
                type="button"
                variant="wood"
                size="md"
                onClick={onClose}
              >
                <span>Đóng</span>
                <kbd className="hidden text-xs opacity-90 sm:inline">
                  [Esc]
                </kbd>
              </PixelButton>
            </div>
          </form>
        </PixelFrame>
      </div>
    </div>
  );
}
