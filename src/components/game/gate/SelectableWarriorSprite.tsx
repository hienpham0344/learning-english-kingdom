'use client';

import { useEffect, useRef, useState } from 'react';
import type { AvatarOption } from '@/types/kingdom';
import {
  CharacterSprite,
  type CharacterEmoteKind,
} from '@/components/leaderboard/CharacterSprite';
import {
  SelectedFloorSeal,
  SelectionChevron,
} from '@/components/game/gate/SelectedWarriorEffect';

export interface SelectableWarriorSpriteProps {
  avatar: AvatarOption;
  isSelected: boolean;
  facing: 1 | -1;
  spriteSize: number;
  phaseOffset: number;
  playerNamePreview?: string;
  hideLabel?: boolean;
  reducedMotion?: boolean;
  onSelect: () => void;
}

/**
 * Directly interactive warrior sprite standing on the courtyard floor.
 * Zero card frames, zero portrait boxes, zero podiums.
 */
export function SelectableWarriorSprite({
  avatar,
  isSelected,
  facing,
  spriteSize,
  phaseOffset,
  playerNamePreview,
  hideLabel = false,
  reducedMotion = false,
  onSelect,
}: SelectableWarriorSpriteProps) {
  const [emoteNonce, setEmoteNonce] = useState(0);
  const [emoteKind, setEmoteKind] = useState<CharacterEmoteKind>('hop');
  const prevSelectedRef = useRef(isSelected);

  // Brief celebratory hop when this warrior becomes the selected protagonist
  useEffect(() => {
    if (isSelected && !prevSelectedRef.current) {
      setEmoteKind('hop');
      setEmoteNonce((n) => n + 1);
    }
    prevSelectedRef.current = isSelected;
  }, [isSelected]);

  const handleClick = () => {
    if (isSelected) {
      setEmoteKind('salute');
      setEmoteNonce((n) => n + 1);
    }
    onSelect();
  };

  const trimmedPreview = playerNamePreview?.trim() ?? '';

  return (
    <button
      type="button"
      role="radio"
      aria-checked={isSelected}
      aria-label={`Chọn chiến binh ${avatar.nameVi}${isSelected ? ' (đang chọn)' : ''}`}
      onClick={handleClick}
      className="royal-focus-ring group relative flex cursor-pointer flex-col items-center rounded-[2px] bg-transparent px-2 py-1 text-center focus:outline-none"
    >
      {/* Glowing antique-gold chevron above selected protagonist */}
      {isSelected && <SelectionChevron reducedMotion={reducedMotion} />}

      {/* Sprite grounded directly on courtyard flagstones */}
      <div
        className={`relative flex items-end justify-center transition-transform duration-200 ${
          isSelected
            ? 'brightness-[1.06]'
            : 'brightness-[0.94] group-hover:-translate-y-1 group-hover:brightness-[1.06]'
        }`}
      >
        {isSelected ? (
          <SelectedFloorSeal reducedMotion={reducedMotion} />
        ) : (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1 left-1/2 -z-10 h-3 w-[68%] -translate-x-1/2 rounded-full"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(6, 10, 20, 0.82) 0%, rgba(6, 10, 20, 0.38) 58%, transparent 82%)',
            }}
          />
        )}

        <CharacterSprite
          avatarId={avatar.id}
          avatarUrl={avatar.spriteUrl}
          size={spriteSize}
          facing={facing}
          phaseOffset={phaseOffset}
          animated={!reducedMotion}
          emoteNonce={emoteNonce}
          emoteKind={emoteKind}
          shadowColor="rgba(6, 10, 20, 0.62)"
        />
      </div>

      {/* Warrior Class Name (+ optional live player name preview for selected hero) */}
      {!hideLabel && (
        <div className={isSelected ? 'mt-2.5 flex flex-col items-center' : 'mt-1.5'}>
          <span
            className={`block font-heading leading-tight font-bold drop-shadow-[0_2px_5px_rgba(6,10,20,0.95)] transition-colors ${
              isSelected
                ? 'whitespace-nowrap text-[22px] tracking-wide text-[#F4EFE6] sm:text-[26px] lg:text-[28px]'
                : 'max-w-[6.75rem] text-center text-[12px] text-[#DCE4F2] group-hover:text-[#F4EFE6] lg:max-w-none lg:whitespace-nowrap lg:text-[15px]'
            }`}
          >
            {avatar.nameVi}
          </span>

          {isSelected && (
            <span
              aria-hidden={trimmedPreview.length === 0 || undefined}
              className="mt-0.5 block h-5 max-w-[16rem] truncate font-sans text-sm leading-5 font-bold text-[#D8B66E] drop-shadow-[0_2px_4px_rgba(6,10,20,0.95)]"
            >
              {trimmedPreview}
            </span>
          )}
        </div>
      )}
    </button>
  );
}

