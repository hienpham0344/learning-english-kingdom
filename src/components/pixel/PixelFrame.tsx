'use client';

import React from 'react';
import { playClick } from '@/lib/sound-8bit';
import type { RoyalRankInfo } from '@/types/kingdom';

export type PixelFrameVariant = 'royal' | 'wood' | 'gold' | 'emerald' | 'crimson';

interface PixelFrameProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: PixelFrameVariant;
  glowBoss?: boolean;
  withCorners?: boolean;
}

const FRAME_CLASSES: Record<PixelFrameVariant, string> = {
  royal: 'pixel-frame-royal',
  wood: 'pixel-frame-wood',
  gold: 'pixel-frame-gold',
  emerald: 'pixel-frame-emerald',
  crimson: 'pixel-frame-crimson',
};

const CORNER_COLORS: Record<PixelFrameVariant, string> = {
  royal: 'bg-indigo-300',
  wood: 'bg-amber-300',
  gold: 'bg-yellow-200',
  emerald: 'bg-emerald-300',
  crimson: 'bg-rose-300',
};

export function PixelFrame({
  variant = 'royal',
  glowBoss = false,
  withCorners = true,
  className = '',
  children,
  ...rest
}: PixelFrameProps) {
  const cornerColor = CORNER_COLORS[variant];

  return (
    <div
      className={`relative rounded-xl ${FRAME_CLASSES[variant]} ${
        glowBoss ? 'animate-boss-glow' : ''
      } ${className}`}
      {...rest}
    >
      {withCorners && (
        <>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-1.5 left-1.5 h-1.5 w-1.5 ${cornerColor} opacity-75`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-1.5 right-1.5 h-1.5 w-1.5 ${cornerColor} opacity-75`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-1.5 left-1.5 h-1.5 w-1.5 ${cornerColor} opacity-75`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute right-1.5 bottom-1.5 h-1.5 w-1.5 ${cornerColor} opacity-75`}
          />
        </>
      )}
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
  emerald:
    'border-2 border-emerald-300 bg-gradient-to-b from-emerald-500 to-emerald-700 text-white hover:from-emerald-400 hover:to-emerald-600',
  gold:
    'border-2 border-yellow-200 bg-gradient-to-b from-amber-400 to-amber-600 text-slate-950 hover:from-amber-300 hover:to-amber-500',
  royal:
    'border-2 border-indigo-300 bg-gradient-to-b from-indigo-600 to-indigo-800 text-white hover:from-indigo-500 hover:to-indigo-700',
  wood:
    'border-2 border-amber-400 bg-gradient-to-b from-[#6b4423] to-[#472b15] text-amber-100 hover:from-[#7d502a] hover:to-[#56351a]',
  crimson:
    'border-2 border-rose-300 bg-gradient-to-b from-rose-600 to-rose-800 text-white hover:from-rose-500 hover:to-rose-700',
  slate:
    'border-2 border-slate-500 bg-gradient-to-b from-slate-700 to-slate-800 text-slate-100 hover:from-slate-600 hover:to-slate-700',
};

const BUTTON_SIZES: Record<PixelButtonSize, string> = {
  sm: 'min-h-[44px] px-3.5 py-2 text-sm font-bold',
  md: 'min-h-[46px] px-4 py-2.5 text-base font-bold',
  lg: 'min-h-[52px] px-6 py-3 text-lg font-extrabold',
  xl: 'min-h-[60px] px-8 py-4 text-xl font-extrabold tracking-wide',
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
      className={`pixel-arcade-btn inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg select-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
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

export function RoyalRankBadge({
  rank,
  position,
  size = 'md',
}: RoyalRankBadgeProps) {
  const sizeClass =
    size === 'sm'
      ? 'px-2.5 py-0.5 text-xs'
      : size === 'lg'
        ? 'px-4 py-1.5 text-base'
        : 'px-3 py-1 text-sm';

  return (
    <span
      title={rank.subtitleVi}
      className={`inline-flex items-center gap-1.5 rounded-lg border-2 font-heading font-bold tracking-wide shadow-sm ${rank.badgeBg} ${rank.badgeBorder} ${rank.textColor} ${sizeClass}`}
    >
      <span aria-hidden="true">{rank.emoji}</span>
      <span>{rank.titleVi}</span>
      {position != null && position > 0 && (
        <span className="rounded bg-black/30 px-1.5 py-0.5 font-pixel text-sm leading-none">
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
      className={`inline-flex items-center gap-1.5 ${
        shaking ? 'animate-hurt-shake' : ''
      }`}
    >
      {Array.from({ length: maxHearts }, (_, idx) => {
        const filled = idx < clamped;
        return (
          <svg
            key={idx}
            viewBox="0 0 16 14"
            className={`h-6 w-6 sm:h-7 sm:w-7 ${
              filled
                ? 'drop-shadow-[0_2px_6px_rgba(244,63,94,0.65)]'
                : 'opacity-35'
            }`}
            aria-hidden="true"
          >
            {/* 16-bit pixel heart shape */}
            <path
              d="M2 1h4v1h1v1h2V2h1V1h4v1h1v4h-1v2h-1v1h-1v1h-1v1H9v1H7v-1H5v-1H4V9H3V8H2V6H1V2h1V1z"
              fill={filled ? '#fb7185' : '#334155'}
            />
            <path
              d="M3 2h3v1h1v1h2V3h1V2h3v3h-1v2h-1v1h-1v1H9v1H7V9H6V8H5V7H4V5H3V2z"
              fill={filled ? '#e11d48' : '#1e293b'}
            />
            {filled && <rect x="3" y="2" width="2" height="2" fill="#ffe4e6" />}
          </svg>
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
      ? 'h-5 w-5'
      : size === 'lg'
        ? 'h-9 w-9 sm:h-11 sm:w-11'
        : 'h-6 w-6';

  return (
    <div
      aria-label={`${clamped} trên ${maxStars} sao`}
      className="inline-flex items-center gap-1"
    >
      {Array.from({ length: maxStars }, (_, idx) => {
        const earned = idx < clamped;
        return (
          <svg
            key={idx}
            viewBox="0 0 16 16"
            className={`${dim} ${
              earned
                ? 'drop-shadow-[0_0_8px_rgba(251,191,36,0.75)]'
                : 'opacity-30'
            }`}
            aria-hidden="true"
          >
            <path
              d="M7 1h2v3h3v1h3v2h-2v2h-1v3h1v3h-2v-1H9v-1H7v1H5v1H3v-3h1V9H3V7H1V5h3V4h3V1z"
              fill={earned ? '#fbbf24' : '#475569'}
            />
            {earned && (
              <path
                d="M7 2h2v3h4v1h-2v2h-1v3H8V9H6v2H5V8H4V6H3V5h4V2z"
                fill="#fef08a"
              />
            )}
          </svg>
        );
      })}
    </div>
  );
}
