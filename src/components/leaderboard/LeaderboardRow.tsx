'use client';

import { useEffect, useRef, useState } from 'react';
import { playClick } from '@/lib/audio/sound-8bit';
import { formatScore10 } from '@/lib/ranking';
import type { LeaderboardEntry } from '@/types/kingdom';
import { CharacterSprite } from '@/components/leaderboard/CharacterSprite';
import { PlayerTitle } from '@/components/leaderboard/PlayerTitle';
import { ScoreDisplay } from '@/components/leaderboard/ScoreDisplay';

export const ROSTER_GRID_COLS =
  'grid w-full grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-2.5 px-3 sm:px-4 md:grid-cols-[3.75rem_minmax(0,1fr)_11.5rem_5.5rem_7rem] md:gap-3';

export interface LeaderboardRowProps {
  entry: LeaderboardEntry;
  isMe: boolean;
  isTied: boolean;
  rankDelta?: number;
  reducedMotion: boolean;
  rowRef?: (el: HTMLLIElement | null) => void;
}

/**
 * Compact RPG roster row (~56-62px desktop height, adaptive 2-line mobile layout).
 * Clicking/tapping a row triggers a subtle joyful hop on the knight sprite.
 */
export function LeaderboardRow({
  entry,
  isMe,
  isTied,
  rankDelta = 0,
  reducedMotion,
  rowRef,
}: LeaderboardRowProps) {
  const [hopNonce, setHopNonce] = useState(0);
  const lastRankDeltaRef = useRef(0);

  useEffect(() => {
    if (rankDelta > 0 && rankDelta !== lastRankDeltaRef.current) {
      lastRankDeltaRef.current = rankDelta;
      setHopNonce((n) => n + 1);
    } else if (rankDelta === 0) {
      lastRankDeltaRef.current = 0;
    }
  }, [rankDelta]);

  const handleRowCheer = () => {
    playClick();
    setHopNonce((n) => n + 1);
  };

  return (
    <li
      ref={rowRef}
      id={isMe ? 'current-player' : undefined}
      onClick={handleRowCheer}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleRowCheer();
        }
      }}
      tabIndex={0}
      aria-label={`Hạng ${entry.position}: ${entry.displayName}, ${entry.rank.titleVi}, vượt ${entry.stagesCleared} ải, ${formatScore10(entry.totalScore)}/10 điểm`}
      className={`${ROSTER_GRID_COLS} royal-focus-ring relative min-h-[3.625rem] cursor-pointer scroll-mt-20 py-2 transition-colors duration-150 ${
        isMe
          ? 'bg-[#303B52]/90 shadow-[inset_3px_0_0_#C5A36A]'
          : 'hover:bg-[#303B52]/65'
      } ${rankDelta > 0 && !reducedMotion ? 'animate-hall-rank-rise' : ''}`}
    >
      {/* Rank Column */}
      <div className="flex items-center justify-center gap-1">
        <span
          className={`font-pixel text-xl leading-none tabular-nums ${
            isMe ? 'text-[#E4C992]' : 'text-[#ABB8CC]'
          }`}
        >
          #{entry.position}
        </span>
        {rankDelta > 0 && (
          <span
            aria-label={`Tăng ${rankDelta} hạng`}
            className="font-pixel text-xs leading-none text-[#9CD3C2] tabular-nums"
          >
            +{rankDelta}
          </span>
        )}
      </div>

      {/* Knight Sprite + Vietnamese Display Name (no square avatar box; 3.375rem slot clears wide right-hand weapons) */}
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <div className="flex w-[3.375rem] shrink-0 items-center justify-start">
          <CharacterSprite
            avatarId={entry.avatarId}
            avatarUrl={entry.avatarUrl}
            size={38}
            phaseOffset={(entry.position * 0.23) % 1}
            animated={!reducedMotion}
            emoteNonce={hopNonce}
            emoteKind="hop"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              title={entry.displayName}
              className="min-w-0 truncate font-sans text-sm leading-snug font-bold text-[#F1ECE2]"
            >
              {entry.displayName}
            </span>
            {isMe && (
              <span className="shrink-0 rounded-[2px] border border-[#C5A36A]/55 bg-[#C5A36A]/18 px-1.5 py-0.5 font-heading text-[10px] leading-none font-bold text-[#E4C992]">
                Em
              </span>
            )}
          </div>
          {/* Mobile secondary title line */}
          <div className="mt-0.5 flex items-center gap-2 md:hidden">
            <PlayerTitle rank={entry.rank} size="sm" />
            {isTied && (
              <span className="text-[11px] text-[#A0ACC2]">• Đồng điểm</span>
            )}
          </div>
        </div>
      </div>

      {/* Desktop Title Column */}
      <div className="hidden min-w-0 items-center md:flex">
        <PlayerTitle rank={entry.rank} size="md" />
      </div>

      {/* Desktop Stages Cleared Column */}
      <div className="hidden text-right md:block">
        <span className="font-pixel text-xl leading-none text-[#D4DFEE] tabular-nums">
          {entry.stagesCleared}
        </span>
        <span className="ml-1 text-xs text-[#A0ACC2]">ải</span>
      </div>

      {/* Total Score Column (Desktop + Mobile) */}
      <div className="flex flex-col items-end justify-center text-right">
        <ScoreDisplay
          score={entry.totalScore}
          tone={isMe ? 'gold' : 'default'}
          size="md"
        />
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#A0ACC2] md:hidden">
          <span className="tabular-nums">{entry.stagesCleared} ải</span>
        </div>
        {isTied && (
          <span className="hidden text-[10px] leading-tight text-[#A0ACC2] md:block">
            Đồng điểm
          </span>
        )}
      </div>
    </li>
  );
}

