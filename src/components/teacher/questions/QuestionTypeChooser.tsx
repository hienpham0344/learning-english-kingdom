'use client';

import { Keyboard, ListChecks, X } from 'lucide-react';
import type { QuestionType } from '@/types/kingdom';

export interface QuestionTypeChooserProps {
  stageTitle?: string;
  titleId?: string;
  onSelect: (type: QuestionType) => void;
  onClose?: () => void;
}

export function QuestionTypeChooser({
  titleId,
  onSelect,
  onClose,
}: QuestionTypeChooserProps) {
  return (
    <div>
      <div className="flex items-start justify-between gap-4 border-b border-stone-100 px-6 py-5">
        <div>
          <h2 id={titleId} className="text-lg font-semibold text-stone-900">
            Chọn dạng câu hỏi
          </h2>
          <p className="mt-1 text-sm text-stone-500">
            Chọn loại câu hỏi bạn muốn thêm vào ải
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="space-y-4 p-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => onSelect('multiple_choice')}
            className="group flex flex-col items-start rounded-xl border border-stone-200 bg-white p-5 text-left transition hover:border-stone-900 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
          >
            <div className="mb-3.5 flex h-10 w-10 items-center justify-center rounded-lg bg-stone-100 text-stone-800">
              <ListChecks className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-base font-semibold text-stone-900">
              Trắc nghiệm (A / B / C / D)
            </span>
            <span className="mt-1.5 text-sm leading-relaxed text-stone-500">
              4 đáp án A, B, C, D — học sinh chọn 1 đáp án đúng.
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelect('typing')}
            className="group flex flex-col items-start rounded-xl border border-stone-200 bg-white p-5 text-left transition hover:border-stone-900 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
          >
            <div className="mb-3.5 flex h-10 w-10 items-center justify-center rounded-lg bg-stone-100 text-stone-800">
              <Keyboard className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-base font-semibold text-stone-900">
              Điền chữ (Gõ đáp án)
            </span>
            <span className="mt-1.5 text-sm leading-relaxed text-stone-500">
              Học sinh tự gõ đúng từ hoặc cụm từ (ví dụ: apple).
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-stone-500">
          <span>Dạng khác:</span>
          <button
            type="button"
            onClick={() => onSelect('word_order')}
            className="rounded-full border border-stone-200 bg-white px-3 py-1 text-xs font-medium text-stone-600 transition hover:border-stone-900 hover:bg-stone-50 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
          >
            Sắp xếp câu
          </button>
          <button
            type="button"
            onClick={() => onSelect('fill_blank')}
            className="rounded-full border border-stone-200 bg-white px-3 py-1 text-xs font-medium text-stone-600 transition hover:border-stone-900 hover:bg-stone-50 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
          >
            Ghép chữ
          </button>
        </div>
      </div>
    </div>
  );
}
