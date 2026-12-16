'use client';

import { useLayoutEffect, useRef } from 'react';
import type { LeaderboardEntry } from '@/types/kingdom';
import {
  LeaderboardRow,
  ROSTER_GRID_COLS,
} from '@/components/leaderboard/LeaderboardRow';
import { ROYAL_HALL_TIMING } from '@/components/leaderboard/royal-hall-tokens';

export interface LeaderboardRosterProps {
  entries: LeaderboardEntry[];
  currentPlayerId: string | null;
  improvedPositions: Record<string, number>;
  tiedPlayerIds: Set<string>;
  reducedMotion: boolean;
}

/**
 * Compact RPG player roster for ranks #4 and below.
 * Uses lightweight FLIP transitions when rows reorder during live polling,
 * without restarting sprite animations or forcing horizontal scroll on mobile.
 */
export function LeaderboardRoster({
  entries,
  currentPlayerId,
  improvedPositions,
  tiedPlayerIds,
  reducedMotion,
}: LeaderboardRosterProps) {
  const rowElementsRef = useRef<Map<string, HTMLLIElement>>(new Map());
  const prevTopsRef = useRef<Map<string, number>>(new Map());

  // Smooth GPU-accelerated FLIP transition on ranking order changes
  useLayoutEffect(() => {
    const currentTops = new Map<string, number>();

    for (const entry of entries) {
      const el = rowElementsRef.current.get(entry.playerId);
      if (!el) continue;
      const nextTop = el.getBoundingClientRect().top;
      currentTops.set(entry.playerId, nextTop);

      if (!reducedMotion) {
        const prevTop = prevTopsRef.current.get(entry.playerId);
        if (prevTop !== undefined) {
          const deltaY = prevTop - nextTop;
          if (Math.abs(deltaY) > 1 && Math.abs(deltaY) < 600) {
            el.style.transition = 'none';
            el.style.transform = `translateY(${deltaY}px)`;
            // Force reflow once before animating smoothly to identity
            void el.getBoundingClientRect();
            el.style.transition = `transform ${ROYAL_HALL_TIMING.rowFlipMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
            el.style.transform = 'translateY(0)';
          }
        }
      }
    }

    prevTopsRef.current = currentTops;
  }, [entries, reducedMotion]);

  return (
    <section
      aria-label="Danh sách hiệp sĩ từ hạng 4 trở đi"
      className="overflow-hidden rounded-[2px] border border-[#303B52] bg-[#1E273D]/95 shadow-[0_8px_24px_rgba(6,10,20,0.35)]"
    >
      {/* Aligned RPG Roster Header */}
      <div
        aria-hidden="true"
        className={`${ROSTER_GRID_COLS} border-b border-[#ABB8CC]/18 bg-[#161E31] py-2.5 font-heading text-[11px] font-bold tracking-wider text-[#A0ACC2] uppercase`}
      >
        <span className="text-center">Hạng</span>
        <span>Hiệp sĩ</span>
        <span className="hidden md:block">Danh hiệu</span>
        <span className="hidden text-right md:block">Vượt ải</span>
        <span className="text-right">Tổng điểm</span>
      </div>

      {/* Subtle hairline-separated player rows */}
      <ul className="w-full divide-y divide-[#ABB8CC]/12">
        {entries.map((entry) => (
          <LeaderboardRow
            key={entry.playerId}
            entry={entry}
            isMe={entry.playerId === currentPlayerId}
            isTied={tiedPlayerIds.has(entry.playerId)}
            rankDelta={improvedPositions[entry.playerId] ?? 0}
            reducedMotion={reducedMotion}
            rowRef={(el) => {
              if (el) {
                rowElementsRef.current.set(entry.playerId, el);
              } else {
                rowElementsRef.current.delete(entry.playerId);
              }
            }}
          />
        ))}
      </ul>
    </section>
  );
}

