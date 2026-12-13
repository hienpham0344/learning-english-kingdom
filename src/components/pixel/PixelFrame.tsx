'use client';

import React from 'react';
import { Award, Crown, Heart, Shield, Star, Swords } from 'lucide-react';
import { playClick } from '@/lib/sound-8bit';
import type { RoyalRankInfo } from '@/types/kingdom';

export type PixelFrameVariant =
  | 'royal'
  | 'wood'
  | 'parchment'
  | 'gold'
  | 'emerald'
  | 'crimson';

interface PixelFrameProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: PixelFrameVariant;
  glowBoss?: boolean;
  withCorners?: boolean;
}

const FRAME_CLASSES: Record<PixelFrameVariant, string> = {
  royal: 'rpg-parchment',
  parchment: 'rpg-parchment',
  wood: 'rpg-wood',
  gold: 'rpg-parchment-gold',
  emerald: 'pixel-frame-emerald',
  crimson: 'pixel-frame-crimson',
};

export function BrassCornerPins() {
  return (
    <>
      <span aria-hidden="true" className="rpg-brass-pin top-2.5 left-2.5" />
      <span aria-hidden="true" className="rpg-brass-pin top-2.5 right-2.5" />
      <span aria-hidden="true" className="rpg-brass-pin right-2.5 bottom-2.5" />
      <span aria-hidden="true" className="rpg-brass-pin bottom-2.5 left-2.5" />
    </>
  );
}

export function PixelFrame({
  variant = 'royal',
  glowBoss = false,
  withCorners = true,
  className = '',
  children,
  ...rest
}: PixelFrameProps) {
  return (
    <div
      className={`relative rounded-2xl ${FRAME_CLASSES[variant]} ${
        glowBoss ? 'ring-2 ring-amber-400/70' : ''
      } ${className}`}
      {...rest}
    >
      {withCorners && <BrassCornerPins />}
      {children}
    </div>
  );
}

export type PixelButtonVariant =
  | 'emerald'
  | 'gold'
  | 'royal'
  | 'wood'
  | 'crimson'
  | 'slate'
  | 'tile';

export type PixelButtonSize = 'sm' | 'md' | 'lg' | 'xl';

interface PixelButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: PixelButtonVariant;
  size?: PixelButtonSize;
  silent?: boolean;
}

const BUTTON_VARIANTS: Record<PixelButtonVariant, string> = {
  gold: 'rpg-btn-gold',
  emerald: 'rpg-btn-emerald',
  royal: 'rpg-btn-wood',
  wood: 'rpg-btn-wood',
  crimson: 'rpg-btn-crimson',
  slate: 'rpg-btn-wood',
  tile: 'rpg-btn-tile',
};

const BUTTON_SIZES: Record<PixelButtonSize, string> = {
  sm: 'h-9 px-3 text-xs font-extrabold',
  md: 'h-10 px-4 text-sm font-extrabold',
  lg: 'h-11 px-5 text-sm font-extrabold',
  xl: 'h-12 px-6 text-base font-extrabold',
};

export function PixelButton({
  variant = 'royal',
  size = 'md',
  silent = false,
  className = '',
  onClick,
  disabled,
  children,
  type = 'button',
  ...rest
}: PixelButtonProps) {
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!silent) {
      playClick();
    }
    onClick?.(e);
  };

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={handleClick}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl select-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

interface RoyalRankBadgeProps {
  rank: RoyalRankInfo;
  position?: number;
  size?: 'sm' | 'md' | 'lg';
}

function RankIcon({ rankId, className }: { rankId: string; className: string }) {
  if (rankId === 'king') {
    return <Crown className={className} strokeWidth={2.2} aria-hidden="true" />;
  }
  if (rankId === 'prime_minister' || rankId === 'duke') {
    return <Award className={className} strokeWidth={2.2} aria-hidden="true" />;
  }
  if (rankId === 'general') {
    return <Swords className={className} strokeWidth={2.2} aria-hidden="true" />;
  }
  return <Shield className={className} strokeWidth={2.2} aria-hidden="true" />;
}

export function RoyalRankBadge({
  rank,
  position,
  size = 'md',
}: RoyalRankBadgeProps) {
  const isKing = rank.id === 'king';
  const sizeClass =
    size === 'sm'
      ? 'px-2.5 py-0.5 text-xs'
      : size === 'lg'
        ? 'px-3.5 py-1 text-sm'
        : 'px-3 py-0.5 text-xs';
  const iconSize = size === 'lg' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  return (
    <span
      title={rank.subtitleVi}
      className={`inline-flex items-center gap-1.5 rounded-full border-2 font-extrabold shadow-xs ${
        isKing
          ? 'border-[#b45309] bg-gradient-to-b from-[#fef08a] to-[#f59e0b] text-[#3b1704] shadow-[0_2px_0_#78350f]'
          : 'border-[#8c6239] bg-gradient-to-b from-[#fffaf0] to-[#f1dfc0] text-[#3d2310] shadow-[0_2px_0_#8c6239]'
      } ${sizeClass}`}
    >
      <RankIcon
        rankId={rank.id}
        className={`${iconSize} ${isKing ? 'text-[#78350f]' : 'text-[#b45309]'}`}
      />
      <span>{rank.titleVi}</span>
      {position != null && position > 0 && (
        <span className={isKing ? 'text-[#78350f]' : 'text-[#7c5836]'}>
          #{position}
        </span>
      )}
    </span>
  );
}

interface PixelHeartsProps {
  heartsLeft: number;
  maxHearts?: number;
  shaking?: boolean;
}

export function PixelHearts({
  heartsLeft,
  maxHearts = 5,
  shaking = false,
}: PixelHeartsProps) {
  const clamped = Math.max(0, Math.min(maxHearts, heartsLeft));

  return (
    <div
      aria-label={`${clamped} trên ${maxHearts} tim`}
      className={`inline-flex items-center gap-1 ${
        shaking ? 'animate-hurt-shake' : ''
      }`}
    >
      {Array.from({ length: maxHearts }, (_, idx) => {
        const filled = idx < clamped;
        return (
          <Heart
            key={idx}
            strokeWidth={2.2}
            aria-hidden="true"
            className={`h-4 w-4 transition-transform sm:h-[18px] sm:w-[18px] ${
              filled
                ? 'scale-100 fill-[#f43f5e] text-[#881337] drop-shadow-[0_1.5px_0_rgba(42,10,18,0.85)]'
                : 'scale-95 fill-[#361d0f]/80 text-[#221006]'
            }`}
          />
        );
      })}
    </div>
  );
}

interface PixelStarsProps {
  stars: number;
  maxStars?: number;
  size?: 'sm' | 'md' | 'lg';
}

export function PixelStars({
  stars,
  maxStars = 3,
  size = 'md',
}: PixelStarsProps) {
  const clamped = Math.max(0, Math.min(maxStars, stars));
  const dim =
    size === 'sm'
      ? 'h-3.5 w-3.5'
      : size === 'lg'
        ? 'h-6 w-6'
        : 'h-4 w-4';

  return (
    <div
      aria-label={`${clamped} trên ${maxStars} sao`}
      className="inline-flex items-center gap-1"
    >
      {Array.from({ length: maxStars }, (_, idx) => {
        const earned = idx < clamped;
        return (
          <Star
            key={idx}
            strokeWidth={2.2}
            aria-hidden="true"
            className={`${dim} ${
              earned
                ? 'fill-[#fbbf24] text-[#92400e] drop-shadow-[0_1.5px_0_rgba(120,53,15,0.45)]'
                : 'fill-[#cbb084]/45 text-[#8c6b43]/70'
            }`}
          />
        );
      })}
    </div>
  );
}
