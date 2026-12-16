'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { DEFAULT_NPC_GREETING, DEFAULT_NPC_NAME } from '@/lib/constants';

export interface GameDialogueProps {
  npcName?: string;
  npcGreeting?: string;
}

const SHORT_PROMPT = 'Hãy chọn chiến binh của em!';

/**
 * Compact pixel-art RPG speech bubble anchored directly above/beside
 * Cô Giáo Dẫn Đường with a directional tail toward her sprite.
 */
export function GameDialogue({
  npcName = DEFAULT_NPC_NAME,
  npcGreeting,
}: GameDialogueProps) {
  const fullGreeting = (npcGreeting || DEFAULT_NPC_GREETING).trim();
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="relative max-w-[14rem] rounded-[2px] border border-[#D8B66E]/45 bg-[#141B2D]/94 px-3 py-2 text-left shadow-[0_6px_18px_rgba(6,10,20,0.65)] lg:max-w-[15.5rem]">
      <p className="font-heading text-[11px] font-bold tracking-wide text-[#D8B66E]">
        {npcName}
      </p>
      <p className="mt-0.5 text-[13px] leading-[1.4] font-semibold text-[#F4EFE6] sm:text-[14px]">
        {expanded ? fullGreeting : SHORT_PROMPT}
      </p>
      {fullGreeting && fullGreeting !== SHORT_PROMPT && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="royal-focus-ring mt-1 inline-flex cursor-pointer items-center gap-1 rounded-[2px] font-heading text-[11px] font-semibold text-[#A8B2C4] transition-colors hover:text-[#D8B66E]"
        >
          {expanded ? (
            <>
              Thu gọn <ChevronUp className="size-3" aria-hidden="true" />
            </>
          ) : (
            <>
              Lời dặn của cô <ChevronDown className="size-3" aria-hidden="true" />
            </>
          )}
        </button>
      )}

      {/* Pixel speech-bubble pointer pointing toward NPC sprite */}
      <span
        aria-hidden="true"
        className="hidden lg:block absolute -bottom-2 right-10 size-3 rotate-45 border-r border-b border-[#D8B66E]/45 bg-[#141B2D]"
      />
    </div>
  );
}
