'use client';

import { ArrowRight, Blocks, Keyboard, LayoutGrid, ListOrdered, Sparkles } from 'lucide-react';
import { PixelBadge } from '@/components/pixel/PixelFrame';
import { playClick } from '@/lib/audio/sound-8bit';
import type { QuestionType } from '@/types/kingdom';
import { QUESTION_TYPE_META } from '../types';

export interface QuestionTypeChooserProps {
  stageTitle?: string;
  onSelect: (type: QuestionType) => void;
}

function MiniAbcdGraphic() {
  return (
    <div
      aria-hidden="true"
      className="grid w-full max-w-[11.5rem] grid-cols-2 gap-1.5 rounded-[2px] border-2 border-[#1b120c] bg-[#1e293b] p-2 shadow-[inset_2px_2px_0_#334155,inset_-2px_-2px_0_#0f172a]"
    >
      <span className="flex items-center justify-between rounded-[2px] border border-[#1b120c] bg-[#b91c1c] px-2 py-1 font-heading text-xs font-extrabold text-[#fff5f5] shadow-[inset_1px_1px_0_#f87171]">
        <span>A</span>
        <span className="h-1.5 w-6 bg-[#fecaca]/80" />
      </span>
      <span className="flex items-center justify-between rounded-[2px] border border-[#1b120c] bg-[#1d4ed8] px-2 py-1 font-heading text-xs font-extrabold text-[#eff6ff] shadow-[inset_1px_1px_0_#60a5fa]">
        <span>B</span>
        <span className="h-1.5 w-6 bg-[#bfdbfe]/80" />
      </span>
      <span className="flex items-center justify-between rounded-[2px] border border-[#1b120c] bg-[#047857] px-2 py-1 font-heading text-xs font-extrabold text-[#ecfdf5] shadow-[inset_1px_1px_0_#34d399]">
        <span>C</span>
        <span className="font-heading text-[11px] font-black text-[#fef08a]">✓</span>
      </span>
      <span className="flex items-center justify-between rounded-[2px] border border-[#1b120c] bg-[#d97706] px-2 py-1 font-heading text-xs font-extrabold text-[#1c130d] shadow-[inset_1px_1px_0_#fde047]">
        <span>D</span>
        <span className="h-1.5 w-6 bg-[#fef3c7]/90" />
      </span>
    </div>
  );
}

function MiniTypingGraphic() {
  return (
    <div
      aria-hidden="true"
      className="flex w-full max-w-[11.5rem] flex-col gap-1.5 rounded-[2px] border-2 border-[#1b120c] bg-[#1e293b] p-2 shadow-[inset_2px_2px_0_#334155,inset_-2px_-2px_0_#0f172a]"
    >
      <div className="flex items-center justify-between rounded-[2px] border-2 border-[#1b120c] bg-[#fff8e7] px-2.5 py-1.5 font-mono text-sm font-extrabold tracking-widest text-[#1c130d] shadow-[inset_2px_2px_0_#e2c799]">
        <span>apple</span>
        <span className="inline-block h-4 w-1 bg-[#047857]" />
      </div>
      <div className="flex items-center justify-between px-0.5 font-heading text-[11px] font-bold text-[#6ee7b7]">
        <span>Gõ chữ chính xác</span>
        <span>✓</span>
      </div>
    </div>
  );
}

export function QuestionTypeChooser({ stageTitle, onSelect }: QuestionTypeChooserProps) {
  const mcMeta = QUESTION_TYPE_META.multiple_choice;
  const typingMeta = QUESTION_TYPE_META.typing;
  const wordOrderMeta = QUESTION_TYPE_META.word_order;
  const fillBlankMeta = QUESTION_TYPE_META.fill_blank;

  function choose(type: QuestionType) {
    playClick();
    onSelect(type);
  }

  return (
    <div className="space-y-5 text-[#241307]">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border-2 border-[#c8a064] bg-[#fff8e7] px-4 py-3 shadow-[inset_2px_2px_0_#ffffff]">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <PixelBadge variant="gold" size="sm" icon={<Sparkles size={13} />}>
              Bước 1 / 2
            </PixelBadge>
            {stageTitle && (
              <span className="font-heading text-sm font-bold text-[#5c351f]">
                Ải: {stageTitle}
              </span>
            )}
          </div>
          <p className="text-base font-bold leading-[1.45] text-[#1c130d]">
            Chọn dạng câu hỏi trước, sau đó nhập nội dung và xem thử góc nhìn học sinh.
          </p>
        </div>
      </div>

      {/* Blooket-style Primary Hero Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Hero Card 1: Multiple Choice A/B/C/D */}
        <button
          type="button"
          onClick={() => choose('multiple_choice')}
          className="group flex cursor-pointer flex-col overflow-hidden rounded-[2px] border-[3px] border-[#1b120c] bg-[#fffaf0] text-left shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d4b483,0_4px_0_#1b120c] transition-transform duration-75 hover:-translate-y-0.5 hover:bg-[#fffef8] focus:outline-none focus-visible:ring-3 focus-visible:ring-[#f59e0b] active:translate-y-[2px] active:shadow-[inset_2px_2px_0_#ffffff,0_1px_0_#1b120c]"
        >
          <div className="flex items-center justify-between gap-2 border-b-[3px] border-[#1b120c] bg-[#1e40af] px-4 py-3 text-[#eff6ff] shadow-[inset_2px_2px_0_#60a5fa,inset_-2px_-2px_0_#172554]">
            <span className="inline-flex items-center gap-2 font-heading text-base font-extrabold leading-[1.35]">
              <LayoutGrid size={20} strokeWidth={2.4} aria-hidden="true" />
              A / B / C / D
            </span>
            <PixelBadge variant="gold" size="sm">
              {mcMeta.badgeText}
            </PixelBadge>
          </div>
          <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
            <div className="space-y-3">
              <MiniAbcdGraphic />
              <div className="space-y-1.5">
                <h3 className="font-heading text-lg font-extrabold leading-[1.35] text-[#1c130d]">
                  {mcMeta.chooserTitle}
                </h3>
                <p className="text-base leading-[1.45] text-[#3f2614]">{mcMeta.description}</p>
              </div>
              <p className="rounded-[2px] border border-[#c8a97e] bg-[#f9efd8] px-3 py-1.5 text-sm font-medium leading-[1.4] text-[#5c351f]">
                {mcMeta.exampleHint}
              </p>
            </div>
            <div className="flex items-center justify-between rounded-[2px] border-2 border-[#1b120c] bg-[#1d4ed8] px-3.5 py-2.5 font-heading text-sm font-extrabold text-[#eff6ff] shadow-[inset_2px_2px_0_#60a5fa,inset_-2px_-2px_0_#1e3a8a] group-hover:bg-[#2563eb]">
              <span>Soạn câu Trắc nghiệm A/B/C/D</span>
              <ArrowRight size={18} strokeWidth={2.5} aria-hidden="true" />
            </div>
          </div>
        </button>

        {/* Hero Card 2: Typing Answer */}
        <button
          type="button"
          onClick={() => choose('typing')}
          className="group flex cursor-pointer flex-col overflow-hidden rounded-[2px] border-[3px] border-[#1b120c] bg-[#fffaf0] text-left shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d4b483,0_4px_0_#1b120c] transition-transform duration-75 hover:-translate-y-0.5 hover:bg-[#fffef8] focus:outline-none focus-visible:ring-3 focus-visible:ring-[#f59e0b] active:translate-y-[2px] active:shadow-[inset_2px_2px_0_#ffffff,0_1px_0_#1b120c]"
        >
          <div className="flex items-center justify-between gap-2 border-b-[3px] border-[#1b120c] bg-[#065f46] px-4 py-3 text-[#ecfdf5] shadow-[inset_2px_2px_0_#34d399,inset_-2px_-2px_0_#022c22]">
            <span className="inline-flex items-center gap-2 font-heading text-base font-extrabold leading-[1.35]">
              <Keyboard size={20} strokeWidth={2.4} aria-hidden="true" />
              GÕ CHỮ · APPLE
            </span>
            <PixelBadge variant="gold" size="sm">
              {typingMeta.badgeText}
            </PixelBadge>
          </div>
          <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
            <div className="space-y-3">
              <MiniTypingGraphic />
              <div className="space-y-1.5">
                <h3 className="font-heading text-lg font-extrabold leading-[1.35] text-[#1c130d]">
                  {typingMeta.chooserTitle}
                </h3>
                <p className="text-base leading-[1.45] text-[#3f2614]">
                  {typingMeta.description}
                </p>
              </div>
              <p className="rounded-[2px] border border-[#c8a97e] bg-[#f9efd8] px-3 py-1.5 text-sm font-medium leading-[1.4] text-[#5c351f]">
                {typingMeta.exampleHint}
              </p>
            </div>
            <div className="flex items-center justify-between rounded-[2px] border-2 border-[#1b120c] bg-[#047857] px-3.5 py-2.5 font-heading text-sm font-extrabold text-[#ecfdf5] shadow-[inset_2px_2px_0_#34d399,inset_-2px_-2px_0_#064e3b] group-hover:bg-[#059669]">
              <span>Soạn câu Nhập đáp án (Gõ chữ)</span>
              <ArrowRight size={18} strokeWidth={2.5} aria-hidden="true" />
            </div>
          </div>
        </button>
      </div>

      {/* Compact Secondary Strip for Extra / Legacy Game Modes */}
      <div className="space-y-2.5 border-t-2 border-[#c8a064] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider text-[#6d4224]">
            Các dạng mở rộng khác (giữ tương thích với đề hiện có)
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => choose('word_order')}
            className="flex cursor-pointer items-center gap-3 rounded-[2px] border-2 border-[#1b120c] bg-[#fff8e7] p-3.5 text-left shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d4b483,0_2px_0_#1b120c] transition-transform duration-75 hover:bg-[#fef3c7] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] active:translate-y-[2px]"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-[2px] border-2 border-[#1b120c] bg-[#fbbf24] text-[#2a170e] shadow-[inset_2px_2px_0_#fef08a,inset_-2px_-2px_0_#b45309]">
              <ListOrdered size={20} strokeWidth={2.3} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 space-y-0.5">
              <span className="block font-heading text-[15px] font-extrabold leading-[1.35] text-[#1c130d]">
                {wordOrderMeta.chooserTitle}
              </span>
              <span className="block text-sm leading-[1.4] text-[#5c351f]">
                {wordOrderMeta.description}
              </span>
            </span>
            <ArrowRight size={17} className="shrink-0 text-[#78350f]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => choose('fill_blank')}
            className="flex cursor-pointer items-center gap-3 rounded-[2px] border-2 border-[#1b120c] bg-[#fff8e7] p-3.5 text-left shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d4b483,0_2px_0_#1b120c] transition-transform duration-75 hover:bg-[#fef3c7] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] active:translate-y-[2px]"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-[2px] border-2 border-[#1b120c] bg-[#5c351f] text-[#fff8e7] shadow-[inset_2px_2px_0_#99603d,inset_-2px_-2px_0_#2a170e]">
              <Blocks size={20} strokeWidth={2.3} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 space-y-0.5">
              <span className="block font-heading text-[15px] font-extrabold leading-[1.35] text-[#1c130d]">
                {fillBlankMeta.chooserTitle}
              </span>
              <span className="block text-sm leading-[1.4] text-[#5c351f]">
                {fillBlankMeta.description}
              </span>
            </span>
            <ArrowRight size={17} className="shrink-0 text-[#78350f]" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
