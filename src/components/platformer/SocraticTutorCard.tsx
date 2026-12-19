'use client';

import React, { useState } from 'react';
import { Lightbulb } from 'lucide-react';
import { PixelBadge, PixelButton } from '@/components/pixel/PixelFrame';
import { getTutorSourceBadge } from '@/lib/ai-studio/tutor-badge';
import type { SocraticTutorResponse } from '@/types/npc-tutor';

export function SocraticTutorCard({ data }: { data: SocraticTutorResponse }) {
  const [selection, setSelection] = useState<string | null>(null);
  const badge = getTutorSourceBadge(data.source);
  const choice = data.choices.find((item) => item.id === selection);
  return (
    <section aria-label="Cùng cô tìm manh mối"
      className="space-y-3 border-2 border-[#b78a42] bg-[#fff8e7] p-3 text-sm leading-relaxed wrap-anywhere text-[#2a170e]">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="font-heading text-base text-[#85400e]">{data.npcName}</strong>
        <PixelBadge variant={badge.isLiveAi ? 'royal' : 'wood'} className="text-sm! leading-relaxed!">
          {badge.labelVi}
        </PixelBadge>
      </div>
      <p className="font-bold">{data.guidingQuestionVi}</p>
      <div className="grid gap-2" role="group" aria-label="Chọn cách suy nghĩ">
        {data.choices.map((item, i) => (
          <PixelButton type="button" key={item.id} aria-pressed={item.id === selection}
            variant={item.id === selection ? 'royal' : 'tile'} onClick={() => setSelection(item.id)}
            className="min-h-[44px] justify-start! px-3! py-2 text-left text-sm! leading-relaxed! whitespace-normal">
            <span aria-hidden className="font-bold">{i + 1}.</span> {item.label}
          </PixelButton>
        ))}
      </div>
      {selection === null && <PixelButton type="button" variant="gold" className="min-h-[44px] w-full text-sm!"
        onClick={() => setSelection('')}>
        <Lightbulb size={18} aria-hidden /> Xem giải thích luôn
      </PixelButton>}
      <div aria-live="polite" aria-atomic="true" className="space-y-2">
        {choice && <p className="border-l-4 border-emerald-700 bg-emerald-50 p-2 font-semibold text-emerald-950">
          {choice.feedbackVi}
        </p>}
        {selection !== null && <>
          <p>{data.explanationVi}</p>
          <p className="border-l-4 border-amber-700 bg-[#ffefbd] p-2">
            <strong>Mẹo ghi nhớ</strong> · {data.memoryTipVi}
          </p>
        </>}
      </div>
    </section>
  );
}
