'use client';

import { useEffect, useRef, useState } from 'react';
import { playClick, playComboUp } from '@/lib/audio/sound-8bit';
import { formatScore10 } from '@/lib/ranking';
import type { LeaderboardEntry } from '@/types/kingdom';
import {
  CharacterSprite,
  type CharacterEmoteKind,
} from '@/components/leaderboard/CharacterSprite';
import { PlayerTitle } from '@/components/leaderboard/PlayerTitle';
import { PixelCrownEmblem } from '@/components/leaderboard/RankInsignia';
import { ScoreDisplay } from '@/components/leaderboard/ScoreDisplay';
import {
  getHeroEmoteLine,
  PODIUM_TIERS,
  ROYAL_HALL_TIMING,
} from '@/components/leaderboard/royal-hall-tokens';

export interface PodiumPlayerProps {
  entry: LeaderboardEntry;
  place: 1 | 2 | 3;
  isMe: boolean;
  isTied: boolean;
  rankDelta?: number;
  isCoronation?: boolean;
  coronationNonce?: number;
  reducedMotion?: boolean;
  compactMobile?: boolean;
}

/**
 * Dimensional medieval stone pedestal with grounded character, oversized carved
 * rank numeral (42-56px), and compact RPG nameplate for readable player identity.
 */
export function PodiumPlayer({
  entry,
  place,
  isMe,
  isTied,
  rankDelta = 0,
  isCoronation = false,
  coronationNonce = 0,
  reducedMotion = false,
  compactMobile = false,
}: PodiumPlayerProps) {
  const tier = PODIUM_TIERS[place];
  const isFirst = place === 1;
  const isCrowned = isFirst && entry.totalScore > 0;
  const activeAccent = isCrowned || !isFirst ? tier.accent : '#5B6882';
  const activeBright = isCrowned || !isFirst ? tier.accentBright : '#ABB8CC';
  const scoreTone = place === 1 ? 'gold' : place === 2 ? 'silver' : 'bronze';

  const [emoteNonce, setEmoteNonce] = useState(0);
  const [emoteKind, setEmoteKind] = useState<CharacterEmoteKind>('salute');
  const [speechText, setSpeechText] = useState<string | null>(null);
  const [hovered, setHovered] = useState(false);

  const speechTimerRef = useRef<number | null>(null);
  const lastRankDeltaRef = useRef<number>(0);
  const lastCoronationRef = useRef<number>(0);

  // Trigger coronation animation when a new #1 takes the throne
  useEffect(() => {
    if (isFirst && coronationNonce > 0 && coronationNonce !== lastCoronationRef.current) {
      lastCoronationRef.current = coronationNonce;
      setEmoteKind('coronation');
      setEmoteNonce((n) => n + 1);
      setSpeechText('Đăng quang Quốc Vương!');
      if (speechTimerRef.current) window.clearTimeout(speechTimerRef.current);
      speechTimerRef.current = window.setTimeout(
        () => setSpeechText(null),
        ROYAL_HALL_TIMING.coronationMs,
      );
    }
  }, [isFirst, coronationNonce]);

  // Trigger joyful hop when rank improves on live poll
  useEffect(() => {
    if (rankDelta > 0 && rankDelta !== lastRankDeltaRef.current) {
      lastRankDeltaRef.current = rankDelta;
      setEmoteKind('hop');
      setEmoteNonce((n) => n + 1);
    } else if (rankDelta === 0) {
      lastRankDeltaRef.current = 0;
    }
  }, [rankDelta]);

  useEffect(() => {
    return () => {
      if (speechTimerRef.current) {
        window.clearTimeout(speechTimerRef.current);
      }
    };
  }, []);

  const handleInteract = () => {
    if (isCrowned) {
      playComboUp();
    } else {
      playClick();
    }
    setEmoteKind('salute');
    setEmoteNonce((n) => n + 1);
    setSpeechText(
      getHeroEmoteLine(entry.position, entry.totalScore, entry.stagesCleared),
    );
    if (speechTimerRef.current) {
      window.clearTimeout(speechTimerRef.current);
    }
    speechTimerRef.current = window.setTimeout(() => {
      setSpeechText(null);
    }, ROYAL_HALL_TIMING.emoteSpeechMs);
  };

  // Clear ceremonial height hierarchy: 1st prominently elevated > 2nd > 3rd
  const frontalHeightClass = isFirst
    ? compactMobile
      ? 'h-[4.75rem]'
      : 'h-[5.75rem] sm:h-[6.75rem]'
    : place === 2
      ? compactMobile
        ? 'h-[3.75rem]'
        : 'h-[4.25rem] sm:h-[4.75rem]'
      : compactMobile
        ? 'h-[3.125rem]'
        : 'h-[3.375rem] sm:h-[3.75rem]';

  // Oversized 42-56px carved rank numerals with strong contrast
  const rankNumberSizeClass = isFirst
    ? compactMobile
      ? 'text-[46px]'
      : 'text-[50px] sm:text-[56px]'
    : place === 2
      ? compactMobile
        ? 'text-[42px]'
        : 'text-[44px] sm:text-[48px]'
      : compactMobile
        ? 'text-[40px]'
        : 'text-[42px] sm:text-[44px]';

  // Prominent 20-24px bold Vietnamese player name typography
  const nameSizeClass = isFirst
    ? compactMobile
      ? 'text-[20px]'
      : 'text-[21px] sm:text-[24px]'
    : compactMobile
      ? 'text-[17px]'
      : 'text-[19px] sm:text-[21px]';

  const spriteSize = compactMobile ? tier.spriteSizeMobile : tier.spriteSizeDesktop;
  const defaultFacing: 1 | -1 = place === 3 ? -1 : 1;

  return (
    <div
      id={isMe ? 'current-player' : undefined}
      className={`group relative flex w-full max-w-[16.5rem] min-w-0 flex-col items-center scroll-mt-20 ${
        isFirst ? 'z-20' : 'z-10'
      }`}
    >
      {/* Interactive Hero Stage — grounded directly onto top stone surface */}
      <div className="relative z-20 -mb-3 flex flex-col items-center sm:-mb-3.5">
        {/* Restrained warm spotlight directly behind #1 champion */}
        {isCrowned && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-1 left-1/2 -z-10 h-36 w-40 -translate-x-1/2 rounded-full ${
              isCoronation && !reducedMotion ? 'animate-hall-coronation-aura' : ''
            }`}
            style={{
              background:
                'radial-gradient(ellipse 62% 68% at 50% 56%, rgba(228, 201, 146, 0.28) 0%, rgba(197, 163, 106, 0.12) 48%, rgba(20, 27, 45, 0) 78%)',
            }}
          />
        )}

        {/* Transient RPG emote speech bubble on click/coronation */}
        {speechText && (
          <div
            role="status"
            className="animate-hall-emote pointer-events-none absolute -top-9 left-1/2 z-30 whitespace-nowrap rounded-[2px] border border-[#C5A36A]/65 bg-[#12192B]/95 px-2.5 py-1 font-heading text-xs font-bold text-[#F1ECE2] shadow-[0_4px_12px_rgba(6,10,20,0.65)]"
          >
            {speechText}
          </div>
        )}

        {/* Rank-up delta indicator */}
        {rankDelta > 0 && (
          <span
            aria-label={`Tăng ${rankDelta} hạng`}
            className="pointer-events-none absolute -top-2 -right-2 z-20 rounded-[2px] border border-[#C5A36A]/65 bg-[#161F33] px-1.5 py-0.5 font-pixel text-base leading-none text-[#E4C992] tabular-nums"
          >
            +{rankDelta}
          </span>
        )}

        {/* Crown floating gently above #1 ONLY when earned (totalScore > 0) */}
        {isCrowned && (
          <div
            className={`mb-0.5 ${
              isCoronation && !reducedMotion
                ? 'animate-hall-coronation-crown'
                : !reducedMotion
                  ? 'animate-hall-crown'
                  : ''
            }`}
          >
            <PixelCrownEmblem size={compactMobile ? 26 : 32} />
          </div>
        )}

        {/* Clickable / Keyboard-accessible Character Sprite */}
        <button
          type="button"
          onClick={handleInteract}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocus={() => setHovered(true)}
          onBlur={() => setHovered(false)}
          aria-label={`Hạng ${entry.position}: ${entry.displayName}, ${formatScore10(entry.totalScore)}/10 điểm. Nhấn để cổ vũ nhân vật.`}
          className="royal-focus-ring relative flex cursor-pointer items-end justify-center rounded-[2px] bg-transparent p-0 focus:outline-none"
        >
          {/* Grounded contact shadow anchoring character boots onto the top stone surface */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/2 h-3 w-[74%] -translate-x-1/2 rounded-full transition-opacity duration-200"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(6, 10, 20, 0.85) 0%, rgba(6, 10, 20, 0.45) 56%, transparent 78%)',
              opacity: hovered ? 1 : 0.9,
            }}
          />
          <CharacterSprite
            avatarId={entry.avatarId}
            avatarUrl={entry.avatarUrl}
            size={spriteSize}
            facing={defaultFacing}
            phaseOffset={tier.phaseOffset}
            animated={!reducedMotion}
            emoteNonce={emoteNonce}
            emoteKind={emoteKind}
            shadowColor="rgba(6, 10, 20, 0.65)"
          />
        </button>
      </div>

      {/* Dimensional Medieval Stone Pedestal */}
      <div className="relative z-10 w-full">
        {/* Top Stone Surface (trapezoidal 2.5D top plane with beveled leading edge) */}
        <div
          className="relative mx-auto h-4 w-[94%] sm:h-[1.25rem]"
          style={{
            clipPath: 'polygon(6% 0%, 94% 0%, 100% 100%, 0% 100%)',
            background: `linear-gradient(180deg, ${tier.plinthTopEdge} 0%, ${tier.plinthTop} 75%, ${tier.plinthFront} 100%)`,
          }}
        >
          {/* Subtle top stone highlight band */}
          <span
            aria-hidden="true"
            className="absolute inset-x-[7%] top-0 h-[2px] opacity-85"
            style={{ backgroundColor: activeBright }}
          />
          {/* Subtle material reflection under boots on hover */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-[22%] bottom-0.5 h-2 rounded-full transition-opacity duration-200"
            style={{
              background: `radial-gradient(ellipse at center, ${activeAccent}45 0%, transparent 75%)`,
              opacity: hovered || isCrowned ? 0.85 : 0.25,
            }}
          />
        </div>

        {/* Carved Stone Trim Lip separating top surface and frontal face */}
        <div
          className="relative h-1.5 w-full"
          style={{
            backgroundColor: activeAccent,
            boxShadow: `inset 0 1px 0 ${activeBright}, inset 0 -1px 0 ${tier.accentDeep}, 0 2px 0 #0B101D`,
          }}
        />

        {/* Frontal Carved Stone Face with Oversized Integrated Rank Numeral */}
        <div
          className={`relative flex w-full items-center justify-center overflow-hidden border-x-2 border-b-2 ${frontalHeightClass}`}
          style={{
            background: `linear-gradient(180deg, ${tier.plinthFront} 0%, ${tier.plinthFrontMid} 58%, ${tier.plinthShadow} 100%)`,
            borderColor: '#0D1322',
            boxShadow: `inset 2px 2px 0 rgba(241, 236, 226, 0.08), inset -2px -2px 0 rgba(7, 11, 22, 0.65)`,
          }}
        >
          {/* Pixel-art carved masonry stone seams */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 h-[2px] bg-[#0D1322]/45"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-1/2 left-[22%] w-[2px] bg-[#0D1322]/35"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 bottom-0 right-[24%] w-[2px] bg-[#0D1322]/35"
          />

          {/* Metallic vertical edge pilasters & pixel corner accents */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-2 left-2 w-[3px] opacity-45"
            style={{ backgroundColor: activeAccent }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-2 right-2 w-[3px] opacity-45"
            style={{ backgroundColor: activeAccent }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 left-1.5 size-1.5"
            style={{ backgroundColor: activeBright, opacity: 0.7 }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 right-1.5 size-1.5"
            style={{ backgroundColor: activeBright, opacity: 0.7 }}
          />

          {/* Oversized Carved Rank Numeral (42-56px) */}
          <span
            className={`relative z-10 font-pixel leading-none tracking-wider tabular-nums select-none ${rankNumberSizeClass}`}
            style={{
              color: activeBright,
              textShadow: `0 3px 0 #0B101D, 0 0 12px ${activeAccent}30`,
            }}
          >
            #{entry.position}
          </span>
        </div>

        {/* Stepped Stone Base Plinth */}
        <div
          className="mx-auto h-2 w-[103%] -translate-x-[1.5%] border-x-2 border-b-2 border-[#0B101D]"
          style={{
            background: `linear-gradient(180deg, ${tier.plinthTop} 0%, ${tier.plinthShadow} 100%)`,
            boxShadow: `inset 0 1px 0 ${tier.stoneSeam}`,
          }}
        />

        {/* Grounded Podium Contact Shadow on Hall Floor */}
        <div
          aria-hidden="true"
          className="mx-auto -mt-0.5 h-2.5 w-[106%] -translate-x-[3%] rounded-full"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(6, 10, 20, 0.78) 0%, rgba(6, 10, 20, 0.35) 58%, transparent 80%)',
          }}
        />
      </div>

      {/* Compact RPG Nameplate beneath Pedestal — cleanly separated from background */}
      <div
        className={`relative z-10 mt-1.5 flex w-full flex-col items-center rounded-[2px] border-x border-b border-[#303B52]/80 bg-[#12192B]/94 px-2.5 py-2 text-center shadow-[0_6px_16px_rgba(6,10,20,0.45)] sm:px-3 sm:py-2.5 ${
          rankDelta > 0 ? 'animate-hall-rank-rise' : ''
        }`}
        style={{
          borderTop: `2px solid ${activeAccent}`,
        }}
      >
        <div className="flex max-w-full items-center justify-center gap-1.5">
          <h3
            title={entry.displayName}
            className={`line-clamp-2 min-w-0 font-sans leading-tight font-bold break-words text-[#F1ECE2] ${nameSizeClass}`}
          >
            {entry.displayName}
          </h3>
          {isMe && (
            <span className="shrink-0 rounded-[2px] border border-[#C5A36A]/60 bg-[#C5A36A]/20 px-1.5 py-0.5 font-heading text-[10px] leading-none font-bold text-[#E4C992]">
              Em
            </span>
          )}
        </div>

        <PlayerTitle
          rank={entry.rank}
          size="sm"
          className="mt-1 max-w-full justify-center"
        />

        <div className="mt-1.5 flex flex-wrap items-baseline justify-center gap-x-2.5 gap-y-0.5">
          <ScoreDisplay
            score={entry.totalScore}
            tone={isCrowned || !isFirst ? scoreTone : 'default'}
            size={isFirst ? 'xl' : 'lg'}
            showCoin={isFirst && entry.totalScore > 0}
          />
          <span className="text-xs font-semibold text-[#A0ACC2] tabular-nums">
            {entry.stagesCleared} ải
          </span>
        </div>

        {isTied && (
          <span className="mt-0.5 text-[11px] font-medium text-[#A0ACC2]">
            Đồng điểm
          </span>
        )}
      </div>
    </div>
  );
}
