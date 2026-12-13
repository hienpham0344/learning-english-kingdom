'use client';

import React from 'react';
import { Award, Crown, Heart, Shield, Star, Swords } from 'lucide-react';
import { playClick } from '@/lib/sound-8bit';
import type { RoyalRankInfo } from '@/types/kingdom';

export type PixelFrameVariant = 'royal' | 'wood' | 'gold' | 'emerald' | 'crimson';

interface PixelFrameProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: PixelFrameVariant;
  glowBoss?: boolean;
  withCorners?: boolean;
}

const FRAME_CLASSES: Record<PixelFrameVariant, string> = {
  royal: 'border-slate-700/80 bg-[#151c2c]',
  wood: 'border-slate-700/80 bg-[#151c2c]',
  gold: 'border-amber-500/40 bg-[#151c2c]',
  emerald: 'border-emerald-500/35 bg-[#151c2c]',
  crimson: 'border-rose-500/35 bg-[#151c2c]',
};

export function PixelFrame({
  variant = 'royal',
  glowBoss = false,
  withCorners: _withCorners = false,
  className = '',
  children,
  ...rest
}: PixelFrameProps) {
  return (
    <div
      className={`relative rounded-xl border ${FRAME_CLASSES[variant]} ${
        glowBoss ? 'border-amber-500/50' : ''
      } ${className}`}
      {...rest}
    >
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
  | 'slate';

export type PixelButtonSize = 'sm' | 'md' | 'lg' | 'xl';

interface PixelButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: PixelButtonVariant;
  size?: PixelButtonSize;
  silent?: boolean;
}

const BUTTON_VARIANTS: Record<PixelButtonVariant, string> = {
  gold: 'bg-amber-500 text-slate-950 hover:bg-amber-400 border border-amber-500',
  emerald:
    'bg-emerald-600 text-white hover:bg-emerald-500 border border-emerald-500/80',
  royal:
    'border border-slate-700 bg-slate-800/80 text-slate-100 hover:border-slate-600 hover:bg-slate-700/80',
  wood: 'border border-slate-700 bg-slate-800/80 text-slate-100 hover:border-slate-600 hover:bg-slate-700/80',
  crimson:
    'border border-rose-500/40 bg-rose-950/60 text-rose-200 hover:bg-rose-900/60',
  slate:
    'border border-slate-700 bg-slate-800/70 text-slate-200 hover:border-slate-600 hover:bg-slate-800',
};

const BUTTON_SIZES: Record<PixelButtonSize, string> = {
  sm: 'h-9 px-3 text-xs font-semibold',
  md: 'h-10 px-4 text-sm font-semibold',
  lg: 'h-11 px-5 text-sm font-bold',
  xl: 'h-12 px-6 text-base font-bold',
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
      className={`pixel-arcade-btn inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg select-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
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
    return <Crown className={className} strokeWidth={2} aria-hidden="true" />;
  }
  if (rankId === 'prime_minister' || rankId === 'duke') {
    return <Award className={className} strokeWidth={2} aria-hidden="true" />;
  }
  if (rankId === 'general') {
    return <Swords className={className} strokeWidth={2} aria-hidden="true" />;
  }
  return <Shield className={className} strokeWidth={2} aria-hidden="true" />;
}

export function RoyalRankBadge({
  rank,
  position,
  size = 'md',
}: RoyalRankBadgeProps) {
  const isKing = rank.id === 'king';
  const sizeClass =
    size === 'sm'
      ? 'px-2 py-0.5 text-xs'
      : size === 'lg'
        ? 'px-3 py-1 text-sm'
        : 'px-2.5 py-0.5 text-xs';
  const iconSize = size === 'lg' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  return (
    <span
      title={rank.subtitleVi}
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${
        isKing
          ? 'border-amber-500/45 bg-amber-500/10 text-amber-300'
          : 'border-slate-700/80 bg-slate-800/80 text-slate-200'
      } ${sizeClass}`}
    >
      <RankIcon rankId={rank.id} className={iconSize} />
      <span>{rank.titleVi}</span>
      {position != null && position > 0 && (
        <span className="text-slate-400">#{position}</span>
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
            strokeWidth={2}
            aria-hidden="true"
            className={`h-4 w-4 ${
              filled
                ? 'fill-rose-500 text-rose-500'
                : 'fill-slate-800 text-slate-700'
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
            strokeWidth={2}
            aria-hidden="true"
            className={`${dim} ${
              earned
                ? 'fill-amber-400 text-amber-400'
                : 'fill-slate-800 text-slate-700'
            }`}
          />
        );
      })}
    </div>
  );
}
