'use client';

import type { LeaderboardEntry } from '@/types/kingdom';
import { PodiumPlayer } from '@/components/leaderboard/PodiumPlayer';
import { RoyalHallBackground } from '@/components/leaderboard/RoyalHallBackground';
import { PixelCrownEmblem } from '@/components/leaderboard/RankInsignia';

export interface ChampionPodiumProps {
  entries: LeaderboardEntry[];
  totalPlayers: number;
  currentStudentEntry: LeaderboardEntry | null;
  lastFetchedTime: string;
  improvedPositions: Record<string, number>;
  coronationPlayerId: string | null;
  coronationNonce: number;
  tiedPlayerIds: Set<string>;
  reducedMotion: boolean;
}

/**
 * Unified Royal Hall ceremonial podium scene.
 * Places #2 Left — #1 Center — #3 Right inside one continuous hall environment
 * occupying ~35-45% of desktop viewport height so the roster below remains visible.
 */
export function ChampionPodium({
  entries,
  totalPlayers,
  currentStudentEntry,
  lastFetchedTime,
  improvedPositions,
  coronationPlayerId,
  coronationNonce,
  tiedPlayerIds,
  reducedMotion,
}: ChampionPodiumProps) {
  const first = entries[0] ?? null;
  const second = entries[1] ?? null;
  const third = entries[2] ?? null;

  const hasCrownedLeader = Boolean(first && first.totalScore > 0);
  const isCoronation = Boolean(first && coronationPlayerId === first.playerId);
  const hasZeroScoreOnPodium = entries.some((entry) => entry.totalScore <= 0);

  return (
    <section
      aria-label="Tam Đại Ngai Vàng"
      className="relative overflow-hidden rounded-[2px] border border-[#303B52] bg-[#141B2D] shadow-[0_10px_28px_rgba(6,10,20,0.45)]"
    >
      <RoyalHallBackground
        hasCrownedLeader={hasCrownedLeader}
        isCoronation={isCoronation}
        reducedMotion={reducedMotion}
      />

      {/* Restrained Scene Header Strip */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#ABB8CC]/12 bg-[#0E1424]/55 px-3.5 py-2 sm:px-5">
        <div className="flex items-center gap-2">
          <PixelCrownEmblem size={18} />
          <h2 className="font-heading text-sm font-bold tracking-wide text-[#F1ECE2] sm:text-[15px]">
            Tam Đại Ngai Vàng
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs font-semibold text-[#A0ACC2]">
          {currentStudentEntry && (
            <a
              href="#current-player"
              className="royal-focus-ring inline-flex items-center gap-1.5 rounded-[2px] border border-[#C5A36A]/45 bg-[#252F45]/85 px-2 py-0.5 text-[#E4C992] transition-colors hover:bg-[#303B52]"
            >
              <span>Hạng của em</span>
              <span className="font-pixel text-base leading-none tabular-nums">
                #{currentStudentEntry.position}
              </span>
            </a>
          )}
          <span className="tabular-nums">{totalPlayers} hiệp sĩ</span>
          {lastFetchedTime && (
            <span className="hidden tabular-nums sm:inline">
              Cập nhật {lastFetchedTime}
            </span>
          )}
        </div>
      </div>

      {/* Desktop & Tablet Unified Three-Character Ceremonial Stage (#2 Left, #1 Center, #3 Right) */}
      <div className="relative z-10 hidden sm:grid sm:grid-cols-3 sm:items-end sm:gap-5 sm:px-6 sm:pt-7 sm:pb-5 lg:gap-7 lg:px-10 lg:pt-8 lg:pb-6">
        <div className="flex justify-center">
          {second ? (
            <PodiumPlayer
              key={second.playerId}
              entry={second}
              place={2}
              isMe={currentStudentEntry?.playerId === second.playerId}
              isTied={tiedPlayerIds.has(second.playerId)}
              rankDelta={improvedPositions[second.playerId] ?? 0}
              reducedMotion={reducedMotion}
            />
          ) : (
            <EmptyPedestal place={2} />
          )}
        </div>

        <div className="flex justify-center">
          {first && (
            <PodiumPlayer
              key={first.playerId}
              entry={first}
              place={1}
              isMe={currentStudentEntry?.playerId === first.playerId}
              isTied={tiedPlayerIds.has(first.playerId)}
              rankDelta={improvedPositions[first.playerId] ?? 0}
              isCoronation={isCoronation}
              coronationNonce={isCoronation ? coronationNonce : 0}
              reducedMotion={reducedMotion}
            />
          )}
        </div>

        <div className="flex justify-center">
          {third ? (
            <PodiumPlayer
              key={third.playerId}
              entry={third}
              place={3}
              isMe={currentStudentEntry?.playerId === third.playerId}
              isTied={tiedPlayerIds.has(third.playerId)}
              rankDelta={improvedPositions[third.playerId] ?? 0}
              reducedMotion={reducedMotion}
            />
          ) : (
            <EmptyPedestal place={3} />
          )}
        </div>
      </div>

      {/* Mobile Compact Stepped Arrangement (#1 Center Hero Top, #2 & #3 Side-by-Side Below) */}
      <div className="relative z-10 flex flex-col items-center gap-5 px-3 pt-6 pb-5 sm:hidden">
        {first && (
          <div className="w-full max-w-[15.5rem]">
            <PodiumPlayer
              key={first.playerId}
              entry={first}
              place={1}
              isMe={currentStudentEntry?.playerId === first.playerId}
              isTied={tiedPlayerIds.has(first.playerId)}
              rankDelta={improvedPositions[first.playerId] ?? 0}
              isCoronation={isCoronation}
              coronationNonce={isCoronation ? coronationNonce : 0}
              reducedMotion={reducedMotion}
              compactMobile
            />
          </div>
        )}

        {(second || third) && (
          <div className="grid w-full grid-cols-2 items-end gap-3">
            {second && (
              <PodiumPlayer
                key={second.playerId}
                entry={second}
                place={2}
                isMe={currentStudentEntry?.playerId === second.playerId}
                isTied={tiedPlayerIds.has(second.playerId)}
                rankDelta={improvedPositions[second.playerId] ?? 0}
                reducedMotion={reducedMotion}
                compactMobile
              />
            )}
            {third && (
              <PodiumPlayer
                key={third.playerId}
                entry={third}
                place={3}
                isMe={currentStudentEntry?.playerId === third.playerId}
                isTied={tiedPlayerIds.has(third.playerId)}
                rankDelta={improvedPositions[third.playerId] ?? 0}
                reducedMotion={reducedMotion}
                compactMobile
              />
            )}
          </div>
        )}
      </div>

      {/* Zero-score eligibility notice (preserves existing ranking rules) */}
      {hasZeroScoreOnPodium && (
        <div className="relative z-10 border-t border-[#ABB8CC]/12 bg-[#0E1424]/60 px-4 py-2 text-center text-xs font-semibold text-[#A0ACC2]">
          Cần ghi điểm để chính thức đăng quang
        </div>
      )}
    </section>
  );
}

function EmptyPedestal({ place }: { place: 2 | 3 }) {
  const heightClass =
    place === 2 ? 'h-[4.25rem] sm:h-[4.75rem]' : 'h-[3.375rem] sm:h-[3.75rem]';
  const numClass = place === 2 ? 'text-[44px] sm:text-[48px]' : 'text-[42px] sm:text-[44px]';
  return (
    <div
      aria-hidden="true"
      className="flex w-full max-w-[16.5rem] flex-col items-center opacity-45"
    >
      <div
        className="mx-auto h-4 w-[94%] bg-[#28334C] sm:h-[1.25rem]"
        style={{ clipPath: 'polygon(6% 0%, 94% 0%, 100% 100%, 0% 100%)' }}
      />
      <div className="h-1.5 w-full bg-[#3A4763]" />
      <div
        className={`flex w-full items-center justify-center border-x-2 border-b-2 border-[#0D1322] bg-[#1B2338] ${heightClass}`}
      >
        <span className={`font-pixel leading-none text-[#6B7A94] tabular-nums ${numClass}`}>
          #{place}
        </span>
      </div>
      <div className="mt-2.5 flex w-full items-center justify-center rounded-[2px] border border-[#303B52]/60 bg-[#12192B]/80 px-3 py-3 text-xs text-[#6B7A94]">
        Chờ hiệp sĩ
      </div>
    </div>
  );
}

