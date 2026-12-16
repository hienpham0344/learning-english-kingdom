'use client';

import { useState } from 'react';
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
  const [showOtherTypes, setShowOtherTypes] = useState(false);

  return (
    <div>
      <div className="flex items-center justify-between gap-3 border-b border-stone-100 px-5 py-3.5">
        <h2 id={titleId} className="text-base font-semibold text-stone-900">
          Chọn dạng câu hỏi
        </h2>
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

      <div className="space-y-3 p-5">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onSelect('multiple_choice')}
            className="group flex flex-col items-center justify-center gap-2.5 rounded-xl border border-stone-200 bg-white px-4 py-5 text-center transition hover:border-stone-900 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-stone-100 text-stone-800">
              <ListChecks className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-sm font-semibold text-stone-900">Trắc nghiệm</span>
          </button>

          <button
            type="button"
            onClick={() => onSelect('typing')}
            className="group flex flex-col items-center justify-center gap-2.5 rounded-xl border border-stone-200 bg-white px-4 py-5 text-center transition hover:border-stone-900 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-stone-100 text-stone-800">
              <Keyboard className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-sm font-semibold text-stone-900">Điền chữ</span>
          </button>
        </div>

        <div className="flex justify-center pt-0.5">
          {!showOtherTypes ? (
            <button
              type="button"
              onClick={() => setShowOtherTypes(true)}
              aria-expanded={false}
              className="text-xs text-stone-400 transition hover:text-stone-600 focus-visible:outline-none focus-visible:underline"
            >
              Dạng khác
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2">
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
          )}
        </div>
      </div>
    </div>
  );
}
