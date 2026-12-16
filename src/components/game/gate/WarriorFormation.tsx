'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AVATAR_OPTIONS } from '@/lib/constants';
import { SelectableWarriorSprite } from '@/components/game/gate/SelectableWarriorSprite';

export interface WarriorFormationProps {
  selectedAvatarId: string;
  playerNamePreview?: string;
  reducedMotion?: boolean;
  onSelectAvatar: (avatarId: string) => void;
}

interface CourtyardSlot {
  leftPct: number;
  bottomPct: number;
  facing: 1 | -1;
  zIndex: number;
  scaleFactor: number;
}

// Shallow curved courtyard formation anchored onto the flat castle paving stones.
// Side warriors sit slightly higher up the courtyard flagstones so labels never collide
// with the center protagonist or Cô Giáo Dẫn Đường on either Desktop or Tablet.
const DESKTOP_SLOTS: readonly CourtyardSlot[] = [
  { leftPct: 10, bottomPct: 17, facing: 1, zIndex: 14, scaleFactor: 0.98 },
  { leftPct: 22.5, bottomPct: 24, facing: 1, zIndex: 12, scaleFactor: 0.95 },
  { leftPct: 35, bottomPct: 30, facing: 1, zIndex: 10, scaleFactor: 0.92 },
  { leftPct: 65, bottomPct: 30, facing: -1, zIndex: 10, scaleFactor: 0.92 },
  { leftPct: 75.5, bottomPct: 22, facing: -1, zIndex: 13, scaleFactor: 0.95 },
];

const TABLET_SLOTS: readonly CourtyardSlot[] = [
  { leftPct: 10, bottomPct: 16, facing: 1, zIndex: 14, scaleFactor: 0.98 },
  { leftPct: 24.5, bottomPct: 27, facing: 1, zIndex: 12, scaleFactor: 0.95 },
  { leftPct: 37.5, bottomPct: 35, facing: 1, zIndex: 10, scaleFactor: 0.92 },
  { leftPct: 64.5, bottomPct: 35, facing: -1, zIndex: 10, scaleFactor: 0.92 },
  { leftPct: 84, bottomPct: 20, facing: -1, zIndex: 13, scaleFactor: 0.96 },
];

const CENTER_HERO_SLOT: CourtyardSlot = {
  leftPct: 50,
  bottomPct: 3,
  facing: 1,
  zIndex: 30,
  scaleFactor: 1,
};

type ViewportTier = 'desktop' | 'tablet' | 'mobile';

function getViewportTier(): ViewportTier {
  if (typeof window === 'undefined') return 'desktop';
  if (window.innerWidth >= 1024) return 'desktop';
  if (window.innerWidth >= 640) return 'tablet';
  return 'mobile';
}

/**
 * Full-width curved courtyard warrior lineup on Desktop/Tablet, and swipeable
 * character carousel on Mobile (never a rectangular card grid).
 * Uses stable keys per avatar.id so sprites glide smoothly without remounting.
 */
export function WarriorFormation({
  selectedAvatarId,
  playerNamePreview,
  reducedMotion = false,
  onSelectAvatar,
}: WarriorFormationProps) {
  const [viewportTier, setViewportTier] = useState<ViewportTier>('desktop');
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    const sync = () => setViewportTier(getViewportTier());
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  const selectedIndex = useMemo(() => {
    const idx = AVATAR_OPTIONS.findIndex((a) => a.id === selectedAvatarId);
    return idx >= 0 ? idx : 0;
  }, [selectedAvatarId]);

  const selectByOffset = (delta: number) => {
    const nextIdx =
      (selectedIndex + delta + AVATAR_OPTIONS.length) % AVATAR_OPTIONS.length;
    onSelectAvatar(AVATAR_OPTIONS[nextIdx].id);
  };

  // Assign each warrior a deterministic slot around the center protagonist
  const slotByAvatarId = useMemo(() => {
    const slots = viewportTier === 'tablet' ? TABLET_SLOTS : DESKTOP_SLOTS;
    const map = new Map<string, CourtyardSlot>();
    let bgCursor = 0;
    for (const avatar of AVATAR_OPTIONS) {
      if (avatar.id === selectedAvatarId) {
        map.set(avatar.id, CENTER_HERO_SLOT);
      } else {
        map.set(
          avatar.id,
          slots[bgCursor] ?? slots[slots.length - 1],
        );
        bgCursor += 1;
      }
    }
    return map;
  }, [selectedAvatarId, viewportTier]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      selectByOffset(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      selectByOffset(-1);
    }
  };

  const heroBaseSize = viewportTier === 'desktop' ? 182 : 144;
  const sideBaseSize = viewportTier === 'desktop' ? 128 : 94;

  // Mobile adjacent characters for swipe carousel
  const prevAvatar =
    AVATAR_OPTIONS[
      (selectedIndex - 1 + AVATAR_OPTIONS.length) % AVATAR_OPTIONS.length
    ];
  const currentAvatar = AVATAR_OPTIONS[selectedIndex];
  const nextAvatar =
    AVATAR_OPTIONS[(selectedIndex + 1) % AVATAR_OPTIONS.length];

  return (
    <div
      role="radiogroup"
      aria-label="Chọn chiến binh"
      onKeyDown={handleKeyDown}
      className="relative flex w-full min-w-0 flex-1 items-end"
    >
      {/* Desktop & Tablet: All 6 warriors grounded directly on the courtyard floor */}
      <div className="relative mx-auto hidden h-full min-h-[24rem] w-full max-w-[76rem] sm:block lg:min-h-[28.5rem]">
        {AVATAR_OPTIONS.map((avatar, index) => {
          const isSelected = avatar.id === selectedAvatarId;
          const slot = slotByAvatarId.get(avatar.id) ?? CENTER_HERO_SLOT;
          const size = isSelected
            ? heroBaseSize
            : Math.round(sideBaseSize * slot.scaleFactor);

          return (
            <div
              key={avatar.id}
              style={{
                left: `${slot.leftPct}%`,
                bottom: `${slot.bottomPct}%`,
                zIndex: slot.zIndex,
                transition: reducedMotion
                  ? 'none'
                  : 'left 300ms cubic-bezier(0.22, 1, 0.36, 1), bottom 300ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className="absolute -translate-x-1/2"
            >
              <SelectableWarriorSprite
                avatar={avatar}
                isSelected={isSelected}
                facing={slot.facing}
                spriteSize={size}
                phaseOffset={(index * 0.19) % 1}
                playerNamePreview={isSelected ? playerNamePreview : undefined}
                reducedMotion={reducedMotion}
                onSelect={() => onSelectAvatar(avatar.id)}
              />
            </div>
          );
        })}
      </div>

      {/* Mobile: Swipeable Character Carousel with adjacent heroes partially visible */}
      <div
        className="relative flex w-full flex-col items-center sm:hidden"
        onTouchStart={(e) => {
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const startX = touchStartXRef.current;
          const endX = e.changedTouches[0]?.clientX ?? null;
          touchStartXRef.current = null;
          if (startX === null || endX === null) return;
          const diff = endX - startX;
          if (Math.abs(diff) >= 40) {
            selectByOffset(diff < 0 ? 1 : -1);
          }
        }}
      >
        <div className="relative flex min-h-[15rem] w-full max-w-full items-end justify-center overflow-hidden px-2 pt-2 pb-1">
          {/* Previous hero peeking on left */}
          <div className="absolute bottom-8 left-1 z-10 -translate-x-[18%] opacity-75">
            <SelectableWarriorSprite
              key={`mob-prev-${prevAvatar.id}`}
              avatar={prevAvatar}
              isSelected={false}
              facing={1}
              spriteSize={88}
              phaseOffset={0.2}
              hideLabel
              reducedMotion={reducedMotion}
              onSelect={() => onSelectAvatar(prevAvatar.id)}
            />
          </div>

          {/* Selected center hero */}
          <div className="relative z-20">
            <SelectableWarriorSprite
              key={currentAvatar.id}
              avatar={currentAvatar}
              isSelected
              facing={1}
              spriteSize={148}
              phaseOffset={0}
              playerNamePreview={playerNamePreview}
              reducedMotion={reducedMotion}
              onSelect={() => onSelectAvatar(currentAvatar.id)}
            />
          </div>

          {/* Next hero peeking on right */}
          <div className="absolute right-1 bottom-8 z-10 translate-x-[18%] opacity-75">
            <SelectableWarriorSprite
              key={`mob-next-${nextAvatar.id}`}
              avatar={nextAvatar}
              isSelected={false}
              facing={-1}
              spriteSize={88}
              phaseOffset={0.6}
              hideLabel
              reducedMotion={reducedMotion}
              onSelect={() => onSelectAvatar(nextAvatar.id)}
            />
          </div>
        </div>

        {/* Accessible carousel controls & 6 warrior position indicators */}
        <div className="mt-1 flex items-center gap-3">
          <button
            type="button"
            onClick={() => selectByOffset(-1)}
            aria-label="Chiến binh trước"
            className="royal-hud-btn inline-flex size-9 cursor-pointer items-center justify-center rounded-[2px] text-[#F4EFE6]"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-2" aria-hidden="true">
            {AVATAR_OPTIONS.map((avatar) => {
              const active = avatar.id === selectedAvatarId;
              return (
                <span
                  key={avatar.id}
                  className={`block h-2 rounded-[1px] transition-all ${
                    active ? 'w-5 bg-[#D8B66E]' : 'w-2 bg-[#4A5875]'
                  }`}
                />
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => selectByOffset(1)}
            aria-label="Chiến binh tiếp theo"
            className="royal-hud-btn inline-flex size-9 cursor-pointer items-center justify-center rounded-[2px] text-[#F4EFE6]"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
