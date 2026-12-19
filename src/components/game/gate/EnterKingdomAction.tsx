'use client';

import { Swords } from 'lucide-react';

export interface EnterKingdomActionProps {
  submitting: boolean;
  entering?: boolean;
  label?: string;
}

/**
 * Ceremonial antique-gold RPG action button positioned directly beside/below
 * the player name input — compact, authoritative, never a full-width generic submit bar.
 */
export function EnterKingdomAction({
  submitting,
  entering = false,
  label = 'Bước Vào Vương Quốc',
}: EnterKingdomActionProps) {
  return (
    <button
      type="submit"
      disabled={submitting || entering}
      className="royal-hud-btn-gold relative flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[2px] px-6 font-heading text-[15px] font-extrabold tracking-wide whitespace-nowrap text-[#141B2D] shadow-[0_6px_18px_rgba(6,10,20,0.55)] select-none disabled:cursor-not-allowed disabled:opacity-65 sm:col-start-2 sm:row-start-2 sm:w-auto sm:text-base"
    >
      {/* Restrained medieval pixel corner accents */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 left-1 size-1.5 bg-[#FFF6DC]/80"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 right-1 size-1.5 bg-[#FFF6DC]/80"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1 left-1 size-1.5 bg-[#8E6F38]/85"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-1 bottom-1 size-1.5 bg-[#8E6F38]/85"
      />

      <Swords className="size-5 shrink-0" aria-hidden="true" />
      <span>
        {entering
          ? 'Đang tiến vào…'
          : submitting
            ? 'Đang mở cổng…'
            : label}
      </span>
    </button>
  );
}

