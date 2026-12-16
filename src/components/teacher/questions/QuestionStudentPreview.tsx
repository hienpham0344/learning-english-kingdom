'use client';

import { useState, type KeyboardEvent } from 'react';
import {
  CheckCircle2,
  Eye,
  Keyboard,
  RotateCcw,
  Volume2,
  XCircle,
} from 'lucide-react';
import { PixelBadge, PixelButton, PixelCoinIcon } from '@/components/pixel/PixelFrame';
import { isAnswerCorrect } from '@/lib/ranking';
import type { QuestionType } from '@/types/kingdom';
import {
  getMcChoiceStyle,
  getQuestionTypeBadgeVariant,
  getQuestionTypeLabelVi,
} from '../types';

export interface QuestionStudentPreviewProps {
  questionType: QuestionType;
  prompt: string;
  points: number;
  options: string[];
  correctOptionIndex: number | null;
  correctAnswer: string;
  acceptedAnswers: string[];
  ttsText?: string;
  explanationVi?: string;
}

export function QuestionStudentPreview({
  questionType,
  prompt,
  points,
  options,
  correctOptionIndex,
  correctAnswer,
  acceptedAnswers,
  ttsText,
  explanationVi,
}: QuestionStudentPreviewProps) {
  const [selectedPreviewIdx, setSelectedPreviewIdx] = useState<number | null>(null);
  const [typedSample, setTypedSample] = useState('');
  const [testedValue, setTestedValue] = useState<string | null>(null);

  const trimmedAnswer = correctAnswer.trim();
  const displayPrompt =
    prompt.trim() ||
    (questionType === 'typing'
      ? 'Quả táo trong tiếng Anh là gì?'
      : questionType === 'multiple_choice'
        ? 'Nhập nội dung câu hỏi để xem thử hiển thị của học sinh…'
        : questionType === 'word_order'
          ? 'Sắp xếp các từ sau thành câu đúng thứ tự.'
          : 'Nhập nội dung câu hỏi từ vựng…');

  const safePoints = Number.isFinite(points) && points > 0 ? points : 100;

  const checkedSample =
    testedValue !== null && trimmedAnswer
      ? {
          value: testedValue,
          correct: isAnswerCorrect('typing', testedValue, trimmedAnswer, acceptedAnswers),
        }
      : null;

  function testTypingAnswer() {
    if (!trimmedAnswer || !typedSample.trim()) return;
    setTestedValue(typedSample);
  }

  function handleTypingKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      testTypingAnswer();
    }
  }

  const typingWordCount = trimmedAnswer ? trimmedAnswer.split(/\s+/).filter(Boolean).length : 0;
  const typingCharCount = trimmedAnswer.replace(/\s+/g, '').length;

  const wordOrderChunks = trimmedAnswer
    ? trimmedAnswer.split(/\s+/).filter(Boolean)
    : ['I', 'love', 'my', 'school.'];

  return (
    <div className="space-y-3 rounded-[2px] border-[3px] border-[#1b120c] bg-[#182235] p-3.5 text-[#f8fafc] shadow-[inset_2px_2px_0_#334155,inset_-2px_-2px_0_#0b1120,0_4px_0_#1b120c]">
      {/* Top Miniature Game HUD Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#334155] pb-2.5">
        <span className="inline-flex items-center gap-1.5 font-heading text-xs font-extrabold uppercase tracking-wider text-[#fde68a]">
          <Eye size={14} aria-hidden="true" />
          Xem trước màn hình học sinh
        </span>
        <div className="flex items-center gap-1.5">
          <PixelBadge variant={getQuestionTypeBadgeVariant(questionType)} size="sm">
            {getQuestionTypeLabelVi(questionType)}
          </PixelBadge>
          <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#1b120c] bg-[#0f172a] px-2 py-0.5 font-heading text-xs font-extrabold text-[#fde047]">
            <PixelCoinIcon className="size-3.5" />+{safePoints}
          </span>
        </div>
      </div>

      {/* Prompt Parchment Banner */}
      <div className="rounded-[2px] border-2 border-[#1b120c] bg-[#fff8e7] p-3 text-[#1c130d] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d4b483]">
        <div className="flex items-start justify-between gap-2">
          <p
            className={`whitespace-pre-wrap wrap-anywhere text-[15px] font-bold leading-[1.45] ${
              prompt.trim() ? 'text-[#1c130d]' : 'italic text-[#785a3a]'
            }`}
          >
            {displayPrompt}
          </p>
          {ttsText?.trim() && (
            <span
              title={`Đọc phát âm: ${ttsText.trim()}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-[#1b120c] bg-[#fef3c7] px-2 py-1 font-heading text-[11px] font-bold text-[#78350f]"
            >
              <Volume2 size={13} aria-hidden="true" />
              Nghe
            </span>
          )}
        </div>
      </div>

      {/* Mode 1: Blooket 4-color A/B/C/D Tiles */}
      {questionType === 'multiple_choice' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {options.map((rawOpt, index) => {
              const style = getMcChoiceStyle(index);
              const text = rawOpt.trim();
              const isMarkedCorrect = correctOptionIndex === index && Boolean(text);
              const isPicked = selectedPreviewIdx === index;

              return (
                <button
                  key={index}
                  type="button"
                  disabled={!text}
                  onClick={() => setSelectedPreviewIdx(index)}
                  className={`relative flex min-h-[3.25rem] cursor-pointer items-center gap-2 rounded-[2px] border-2 border-[#1b120c] px-2.5 py-2 text-left transition-transform duration-75 active:translate-y-[1px] disabled:cursor-default disabled:opacity-45 ${style.previewTileBg} ${
                    isPicked ? 'ring-2 ring-[#fef08a] ring-offset-1 ring-offset-[#182235]' : ''
                  }`}
                >
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-[2px] border border-[#1b120c] font-heading text-xs font-extrabold ${style.letterBg}`}
                  >
                    {style.letter}
                  </span>
                  <span className="min-w-0 flex-1 wrap-anywhere text-sm font-bold leading-[1.35]">
                    {text || `Phương án ${style.letter} (trống)`}
                  </span>
                  {isMarkedCorrect && (
                    <span
                      title="Đáp án đúng đã chọn"
                      className="shrink-0 rounded-[2px] border border-[#1b120c] bg-[#ecfdf5] px-1.5 py-0.5 font-heading text-[11px] font-black text-[#065f46]"
                    >
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {selectedPreviewIdx !== null && options[selectedPreviewIdx]?.trim() ? (
            <div
              className={`flex items-center justify-between gap-2 rounded-[2px] border-2 border-[#1b120c] px-3 py-2 text-sm font-bold ${
                selectedPreviewIdx === correctOptionIndex
                  ? 'bg-[#065f46] text-[#ecfdf5]'
                  : 'bg-[#9f1239] text-[#fff1f2]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                {selectedPreviewIdx === correctOptionIndex ? (
                  <>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    Học sinh chọn {getMcChoiceStyle(selectedPreviewIdx).letter} → Chính xác!
                  </>
                ) : (
                  <>
                    <XCircle size={16} aria-hidden="true" />
                    Học sinh chọn {getMcChoiceStyle(selectedPreviewIdx).letter} → Chưa đúng
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={() => setSelectedPreviewIdx(null)}
                className="cursor-pointer rounded-[2px] border border-white/40 px-2 py-0.5 text-xs font-bold hover:bg-white/15"
              >
                Thử lại
              </button>
            </div>
          ) : (
            <p className="text-xs leading-[1.4] text-[#cbd5e1]">
              Bấm thử một ô A/B/C/D để kiểm tra phản hồi khi học sinh chọn đáp án.
            </p>
          )}
        </div>
      )}

      {/* Mode 2: Interactive Live Typing Sandbox powered by shared isAnswerCorrect */}
      {questionType === 'typing' && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-bold text-[#93c5fd]">
            <span className="inline-flex items-center gap-1">
              <Keyboard size={14} aria-hidden="true" />
              Gõ thử như học sinh (VD: {trimmedAnswer || 'apple'})
            </span>
            {trimmedAnswer && (
              <span className="rounded-[2px] border border-[#334155] bg-[#0f172a] px-2 py-0.5 text-[#fde68a]">
                {typingWordCount} từ · {typingCharCount} ký tự
              </span>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={typedSample}
              onChange={(e) => {
                setTypedSample(e.target.value);
                setTestedValue(null);
              }}
              onKeyDown={handleTypingKeyDown}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              disabled={!trimmedAnswer}
              placeholder={
                trimmedAnswer
                  ? `Nhập thử "${trimmedAnswer}" hoặc chữ sai...`
                  : 'Nhập đáp án chính xác bên trái trước…'
              }
              aria-label="Ô nhập thử đáp án học sinh"
              className="min-h-11 min-w-0 flex-1 rounded-[2px] border-2 border-[#1b120c] bg-[#fff8e7] px-3 py-2 font-sans text-base font-bold text-[#1c130d] placeholder:font-normal placeholder:text-[#8c6b47] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] disabled:opacity-55"
            />
            <PixelButton
              variant="emerald"
              size="sm"
              disabled={!trimmedAnswer || !typedSample.trim()}
              onClick={testTypingAnswer}
              className="shrink-0"
            >
              Kiểm tra
            </PixelButton>
          </div>

          {checkedSample && (
            <div
              role="status"
              className={`flex items-center justify-between gap-2 rounded-[2px] border-2 border-[#1b120c] px-3 py-2 text-sm font-bold leading-[1.4] ${
                checkedSample.correct
                  ? 'bg-[#065f46] text-[#ecfdf5] shadow-[inset_2px_2px_0_#10b981]'
                  : 'bg-[#9f1239] text-[#fff1f2] shadow-[inset_2px_2px_0_#f43f5e]'
              }`}
            >
              <span className="inline-flex min-w-0 items-center gap-1.5 wrap-anywhere">
                {checkedSample.correct ? (
                  <>
                    <CheckCircle2 size={17} className="shrink-0" aria-hidden="true" />
                    Khớp đáp án! (“{checkedSample.value.trim()}” → +{safePoints} điểm)
                  </>
                ) : (
                  <>
                    <XCircle size={17} className="shrink-0" aria-hidden="true" />
                    Chưa khớp! Học sinh phải gõ chính xác từng chữ.
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  setTypedSample('');
                  setTestedValue(null);
                }}
                aria-label="Xóa chữ đang thử"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[2px] border border-white/40 px-2 py-0.5 text-xs font-bold hover:bg-white/15"
              >
                <RotateCcw size={12} aria-hidden="true" />
                Xóa
              </button>
            </div>
          )}

          {acceptedAnswers.length > 0 && (
            <div className="rounded-[2px] border border-[#334155] bg-[#0f172a]/80 px-2.5 py-2 text-xs text-[#cbd5e1]">
              <span className="font-bold text-[#6ee7b7]">Các đáp án hợp lệ: </span>
              {[trimmedAnswer, ...acceptedAnswers].filter(Boolean).join(' · ')}
            </div>
          )}
        </div>
      )}

      {/* Mode 3: Word Order Chunks Preview */}
      {questionType === 'word_order' && (
        <div className="space-y-2">
          <div className="rounded-[2px] border-2 border-dashed border-[#475569] bg-[#0f172a]/70 px-3 py-2 text-center font-mono text-sm text-[#fde68a]">
            {wordOrderChunks.map((_, idx) => (
              <span key={idx} className="mx-1 inline-block">
                ____
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {wordOrderChunks.map((chunk, idx) => (
              <span
                key={`${chunk}-${idx}`}
                className="rounded-[2px] border-2 border-[#1b120c] bg-[#fbbf24] px-2.5 py-1 font-heading text-xs font-extrabold text-[#1c130d] shadow-[inset_1px_1px_0_#fef08a,0_2px_0_#1b120c]"
              >
                {chunk}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Mode 4: Fill Blank 4-Block Preview */}
      {questionType === 'fill_blank' && (
        <div className="grid grid-cols-2 gap-2">
          {[
            trimmedAnswer || 'calculator',
            'Phương án nhiễu 1',
            'Phương án nhiễu 2',
            'Phương án nhiễu 3',
          ].map((label, idx) => (
            <div
              key={idx}
              className={`rounded-[2px] border-2 border-[#1b120c] px-2.5 py-2 text-center font-heading text-xs font-extrabold ${
                idx === 0
                  ? 'bg-[#047857] text-[#ecfdf5] shadow-[inset_1px_1px_0_#34d399]'
                  : 'bg-[#334155] text-[#cbd5e1] shadow-[inset_1px_1px_0_#64748b]'
              }`}
            >
              {label}
              {idx === 0 ? ' ✓' : ''}
            </div>
          ))}
        </div>
      )}

      {/* Optional Vietnamese Explanation Preview */}
      {explanationVi?.trim() && (
        <div className="rounded-[2px] border border-[#475569] bg-[#0f172a] px-3 py-2 text-xs leading-[1.45] text-[#e2e8f0]">
          <span className="font-heading font-bold text-[#fde68a]">Giải thích: </span>
          {explanationVi.trim()}
        </div>
      )}
    </div>
  );
}
