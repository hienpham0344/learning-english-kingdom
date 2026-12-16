'use client';

import { useEffect, useRef, useState } from 'react';
import { playClick, playComboUp } from '@/lib/audio/sound-8bit';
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
 * Single champion standing directly on a carved stone ceremonial pedestal.
 * Interactive: click/tap/keyboard triggers a smooth pixel emote + brief RPG cheer.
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

  // Pedestal heights create clear ceremonial hierarchy without oversized cards
  const plinthHeightClass = isFirst
    ? compactMobile
      ? 'h-10'
      : 'h-14 sm:h-16'
    : place === 2
      ? compactMobile
        ? 'h-8'
        : 'h-11 sm:h-12'
      : compactMobile
        ? 'h-7'
        : 'h-9 sm:h-10';

  const spriteSize = compactMobile ? tier.spriteSizeMobile : tier.spriteSizeDesktop;
  // Subtle natural facing: #2 faces slightly right (toward center), #3 faces left toward center
  const defaultFacing: 1 | -1 = place === 3 ? -1 : 1;

  return (
    <div
      id={isMe ? 'current-player' : undefined}
      className={`group relative flex min-w-0 flex-col items-center scroll-mt-20 ${
        isFirst ? 'z-20' : 'z-10'
      }`}
    >
      {/* Interactive Hero Stage Area */}
      <div className="relative flex flex-col items-center">
        {/* Transient RPG emote speech bubble on click/coronation */}
        {speechText && (
          <div
            role="status"
            className="animate-hall-emote pointer-events-none absolute -top-9 left-1/2 z-30 whitespace-nowrap rounded-[2px] border border-[#C5A36A]/60 bg-[#141B2D]/95 px-2.5 py-1 font-heading text-[11px] font-bold text-[#F1ECE2] shadow-[0_4px_12px_rgba(6,10,20,0.6)]"
          >
            {speechText}
          </div>
        )}

        {/* Rank-up delta badge */}
        {rankDelta > 0 && (
          <span
            aria-label={`Tăng ${rankDelta} hạng`}
            className="pointer-events-none absolute -top-2 right-0 z-20 rounded-[2px] border border-[#C5A36A]/60 bg-[#1B243A] px-1.5 py-0.5 font-pixel text-sm leading-none text-[#E4C992] tabular-nums"
          >
            +{rankDelta}
          </span>
        )}

        {/* Crown floating above #1 ONLY when earned (totalScore > 0) */}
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
            <PixelCrownEmblem size={compactMobile ? 24 : 30} />
          </div>
        )}

        {/* Clickable / Keyboard-accessible Character Sprite (no square avatar frame) */}
        <button
          type="button"
          onClick={handleInteract}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocus={() => setHovered(true)}
          onBlur={() => setHovered(false)}
          aria-label={`Hạng ${entry.position}: ${entry.displayName}, ${entry.totalScore.toLocaleString('vi-VN')} điểm. Nhấn để cổ vũ nhân vật.`}
          className="royal-focus-ring relative flex cursor-pointer items-end justify-center rounded-[2px] bg-transparent p-0 focus:outline-none"
        >
          {/* Subtle floor halo under feet when hovered or crowned */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/2 h-3 w-[76%] -translate-x-1/2 rounded-full transition-opacity duration-200"
            style={{
              background: `radial-gradient(ellipse at center, ${tier.accent}55 0%, transparent 72%)`,
              opacity: hovered || isCoronation ? 0.95 : isCrowned ? 0.55 : 0.2,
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
          />
        </button>
      </div>

      {/* Stepped Stone Ceremonial Pedestal with Integrated Rank Plinth */}
      <div className="w-full max-w-[14.5rem]">
        {/* Top stone lip */}
        <div
          className="mx-auto h-2 w-[96%] rounded-t-[2px]"
          style={{
            backgroundColor: tier.plinthTop,
            borderTop: `2px solid ${isCrowned || place !== 1 ? tier.accent : '#4B5770'}`,
            borderLeft: `1px solid ${tier.accentDeep}66`,
            borderRight: `1px solid ${tier.accentDeep}66`,
          }}
        />
        {/* Front stone riser with carved rank numeral */}
        <div
          className={`relative flex w-full items-center justify-center border-x border-b ${plinthHeightClass}`}
          style={{
            background: `linear-gradient(180deg, ${tier.plinthFront} 0%, ${tier.plinthShadow} 100%)`,
            borderColor: `${tier.accentDeep}88`,
            boxShadow: `inset 0 2px 0 rgba(241, 236, 226, 0.06), 0 6px 14px rgba(7, 11, 22, 0.45)`,
          }}
        >
          {/* Subtle engraved side lines */}
          <span
            aria-hidden="true"
            className="absolute inset-y-2 left-2 w-[2px] opacity-30"
            style={{ backgroundColor: tier.accent }}
          />
          <span
            aria-hidden="true"
            className="absolute inset-y-2 right-2 w-[2px] opacity-30"
            style={{ backgroundColor: tier.accent }}
          />
          <span
            className={`font-pixel leading-none tracking-wider tabular-nums ${
              isFirst ? 'text-3xl sm:text-4xl' : 'text-2xl sm:text-3xl'
            }`}
            style={{
              color: isCrowned || place !== 1 ? tier.accentBright : '#A0ACC2',
              textShadow: '0 2px 0 #0D1322',
            }}
          >
            #{entry.position}
          </span>
        </div>

        {/* Compact Player Readout anchored tightly below the pedestal */}
        <div
          className={`mt-2 flex flex-col items-center text-center ${
            rankDelta > 0 ? 'animate-hall-rank-rise rounded-[2px] px-1 py-0.5' : ''
          }`}
        >
          <div className="flex max-w-full items-center justify-center gap-1.5">
            <h3
              title={entry.displayName}
              className={`line-clamp-2 min-w-0 font-sans leading-snug font-bold break-words text-[#F1ECE2] ${
                isFirst ? 'text-sm sm:text-[15px]' : 'text-[13px] sm:text-sm'
              }`}
            >
              {entry.displayName}
            </h3>
            {isMe && (
              <span className="shrink-0 rounded-[2px] border border-[#C5A36A]/55 bg-[#C5A36A]/18 px-1.5 py-0.5 font-heading text-[10px] leading-none font-bold text-[#E4C992]">
                Em
              </span>
            )}
          </div>

          <PlayerTitle
            rank={entry.rank}
            size="sm"
            className="mt-0.5 max-w-full justify-center"
          />

          <div className="mt-1 flex flex-wrap items-baseline justify-center gap-x-2.5 gap-y-0.5">
            <ScoreDisplay
              score={entry.totalScore}
              tone={isCrowned || place !== 1 ? scoreTone : 'default'}
              size={isFirst ? 'lg' : 'md'}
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
    </div>
  );
}

