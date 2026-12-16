'use client';

import React from 'react';
import { Award, Crown, Shield, Swords } from 'lucide-react';
import { playClick } from '@/lib/audio/sound-8bit';
import type { RoyalRankInfo } from '@/types/kingdom';

export type PixelFrameVariant =
  | 'royal'
  | 'wood'
  | 'parchment'
  | 'gold'
  | 'emerald'
  | 'crimson';

export interface PixelFrameProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: PixelFrameVariant;
  glowBoss?: boolean;
  withCorners?: boolean;
  /** Overrides withCorners when both are supplied. */
  pins?: boolean;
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
      <span aria-hidden="true" className="rpg-brass-pin top-1.5 left-1.5" />
      <span aria-hidden="true" className="rpg-brass-pin top-1.5 right-1.5" />
      <span aria-hidden="true" className="rpg-brass-pin right-1.5 bottom-1.5" />
      <span aria-hidden="true" className="rpg-brass-pin bottom-1.5 left-1.5" />
    </>
  );
}

export function PixelFrame({
  variant = 'royal',
  glowBoss = false,
  withCorners = true,
  pins = withCorners,
  className = '',
  children,
  ...rest
}: PixelFrameProps) {
  return (
    <div
      className={`rounded-[2px] ${FRAME_CLASSES[variant]} ${
        glowBoss ? 'outline-2 outline-offset-2 outline-amber-400' : ''
      } ${className}`}
      {...rest}
    >
      {pins && <BrassCornerPins />}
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

export interface PixelButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: PixelButtonVariant;
  size?: PixelButtonSize;
  silent?: boolean;
}

const BUTTON_VARIANTS: Record<PixelButtonVariant, string> = {
  gold: 'rpg-btn-gold',
  emerald: 'rpg-btn-emerald',
  royal: 'rpg-btn-royal',
  wood: 'rpg-btn-wood',
  crimson: 'rpg-btn-crimson',
  slate: 'rpg-btn-tile',
  tile: 'rpg-btn-tile',
};

const BUTTON_SIZES: Record<PixelButtonSize, string> = {
  sm: 'min-h-10 px-3 text-[13px] leading-[1.35]',
  md: 'min-h-11 px-4 text-sm leading-[1.35]',
  lg: 'min-h-12 px-5 text-sm leading-[1.35]',
  xl: 'min-h-13 px-6 text-base leading-[1.35]',
};

export const PixelButton = React.forwardRef<HTMLButtonElement, PixelButtonProps>(
  function PixelButton(
    {
      variant = 'royal',
      size = 'md',
      silent = false,
      className = '',
      onClick,
      disabled,
      children,
      type = 'button',
      ...rest
    },
    ref,
  ) {
    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (disabled) return;
      if (!silent) {
        playClick();
      }
      onClick?.(e);
    };

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled}
        onClick={handleClick}
        className={`pixel-arcade-btn inline-flex cursor-pointer items-center justify-center gap-2 rounded-[2px] font-heading font-extrabold tracking-wide select-none disabled:cursor-not-allowed disabled:opacity-55 ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
        {...rest}
      >
        {children}
      </button>
    );
  },
);

export type PixelBadgeVariant =
  | 'gold'
  | 'wood'
  | 'emerald'
  | 'crimson'
  | 'royal'
  | 'slate'
  | 'parchment';

export type PixelBadgeSize = 'sm' | 'md';

export interface PixelBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: PixelBadgeVariant;
  size?: PixelBadgeSize;
  icon?: React.ReactNode;
}

const BADGE_VARIANTS: Record<PixelBadgeVariant, string> = {
  gold: 'bg-[#fbbf24] text-[#2a170e] shadow-[inset_2px_2px_0_#fef08a,inset_-2px_-2px_0_#b45309]',
  wood: 'bg-[#5c351f] text-[#fff8e7] shadow-[inset_2px_2px_0_#99603d,inset_-2px_-2px_0_#2a170e]',
  emerald: 'bg-[#065f46] text-[#ecfdf5] shadow-[inset_2px_2px_0_#10b981,inset_-2px_-2px_0_#022c22]',
  crimson: 'bg-[#9f1239] text-[#fff1f2] shadow-[inset_2px_2px_0_#f43f5e,inset_-2px_-2px_0_#4c0519]',
  royal: 'bg-[#1e40af] text-[#eff6ff] shadow-[inset_2px_2px_0_#60a5fa,inset_-2px_-2px_0_#172554]',
  slate: 'bg-[#334155] text-[#f8fafc] shadow-[inset_2px_2px_0_#64748b,inset_-2px_-2px_0_#0f172a]',
  parchment: 'bg-[#fff8e7] text-[#2a170e] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d4b483]',
};

const BADGE_SIZES: Record<PixelBadgeSize, string> = {
  sm: 'text-xs leading-[1.35] py-0.5 px-2',
  md: 'text-[13px] leading-[1.35] py-1 px-2.5',
};

export function PixelBadge({
  variant = 'parchment',
  size = 'md',
  icon,
  className = '',
  children,
  ...rest
}: PixelBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#1b120c] font-heading font-bold ${BADGE_VARIANTS[variant]} ${BADGE_SIZES[size]} ${className}`}
      {...rest}
    >
      {icon != null && <span className="shrink-0">{icon}</span>}
      {children}
    </span>
  );
}

export interface PixelInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export interface PixelSelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export interface PixelTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

const CONTROL_CLASSES =
  'pixel-carved-well w-full rounded-[2px] px-3.5 py-2 font-sans text-[15px] leading-[1.45] text-[#1c130d] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] focus-visible:border-[#92400e] disabled:cursor-not-allowed disabled:opacity-60';

function controlProps<T extends PixelInputProps | PixelSelectProps | PixelTextareaProps>(
  { hasError, className = '', ...props }: T,
  sizing: string,
) {
  const error = hasError ? 'border-[#e11d48] ring-2 ring-[#e11d48]' : '';
  return {
    ...props,
    'aria-invalid': hasError || props['aria-invalid'],
    className: `${CONTROL_CLASSES} ${sizing} ${error} ${className}`,
  };
}

export const PixelInput = React.forwardRef<HTMLInputElement, PixelInputProps>(
  function PixelInput(props, ref) {
    return <input ref={ref} {...controlProps(props, 'min-h-11')} />;
  },
);

export const PixelSelect = React.forwardRef<HTMLSelectElement, PixelSelectProps>(
  function PixelSelect(props, ref) {
    return <select ref={ref} {...controlProps(props, 'min-h-11 pr-9')} />;
  },
);

export const PixelTextarea = React.forwardRef<HTMLTextAreaElement, PixelTextareaProps>(
  function PixelTextarea(props, ref) {
    return <textarea ref={ref} {...controlProps(props, 'min-h-24 resize-y')} />;
  },
);

export interface PixelFieldProps {
  label?: React.ReactNode;
  htmlFor?: string;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  badge?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export function PixelField({
  label,
  htmlFor,
  hint,
  error,
  badge,
  className = '',
  children,
}: PixelFieldProps) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {(label || badge) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {label && (
            <label
              htmlFor={htmlFor}
              className="font-heading text-sm font-bold leading-[1.35] text-[#2a170e]"
            >
              {label}
            </label>
          )}
          {badge}
        </div>
      )}
      {children}
      {error ? (
        <div role="alert" className="text-[13px] leading-[1.35] font-bold text-[#9f1239]">
          {error}
        </div>
      ) : hint ? (
        <div className="text-[13px] leading-[1.4] text-[#5c4028]">{hint}</div>
      ) : null}
    </div>
  );
}

export interface PixelSectionHeaderProps {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PixelSectionHeader({
  eyebrow,
  title,
  description,
  actions,
  className = '',
}: PixelSectionHeaderProps) {
  return (
    <div
      className={`flex flex-col gap-2.5 border-b-2 border-[#c8a064]/80 pb-3 sm:flex-row sm:items-end sm:justify-between ${className}`}
    >
      <div className="min-w-0 space-y-1">
        {eyebrow && (
          <div className="font-heading text-xs font-bold uppercase tracking-wider text-[#78472a]">
            {eyebrow}
          </div>
        )}
        <h2 className="font-heading text-base font-bold leading-[1.35] text-[#1c130d] sm:text-lg">
          {title}
        </h2>
        {description && (
          <div className="text-sm leading-[1.45] text-[#4a3321]">{description}</div>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PixelCoinIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect x="3" y="1" width="6" height="1" fill="#1b120c" />
      <rect x="2" y="2" width="1" height="8" fill="#1b120c" />
      <rect x="9" y="2" width="1" height="8" fill="#1b120c" />
      <rect x="3" y="10" width="6" height="1" fill="#1b120c" />
      <rect x="3" y="2" width="6" height="8" fill="#f59e0b" />
      <rect x="3" y="2" width="5" height="2" fill="#fef08a" />
      <rect x="3" y="4" width="2" height="4" fill="#fef08a" />
      <rect x="5" y="4" width="2" height="4" fill="#b45309" />
      <rect x="5" y="3" width="2" height="1" fill="#d97706" />
      <rect x="4" y="8" width="5" height="2" fill="#d97706" />
    </svg>
  );
}

interface RoyalRankBadgeProps {
  rank: RoyalRankInfo;
  position?: number;
  size?: 'sm' | 'md' | 'lg';
}

function RankIcon({ rankId, className }: { rankId: string; className: string }) {
  if (rankId === 'king') {
    return <Crown className={className} strokeWidth={2.4} aria-hidden="true" />;
  }
  if (rankId === 'prime_minister' || rankId === 'duke') {
    return <Award className={className} strokeWidth={2.4} aria-hidden="true" />;
  }
  if (rankId === 'general') {
    return <Swords className={className} strokeWidth={2.4} aria-hidden="true" />;
  }
  return <Shield className={className} strokeWidth={2.4} aria-hidden="true" />;
}

export function RoyalRankBadge({
  rank,
  position,
  size = 'md',
}: RoyalRankBadgeProps) {
  const isKing = rank.id === 'king';
  const sizeClass =
    size === 'sm'
      ? 'px-2 py-0.5 text-[11px]'
      : size === 'lg'
        ? 'px-3 py-1 text-sm'
        : 'px-2.5 py-0.5 text-xs';
  const iconSize = size === 'lg' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  return (
    <span
      title={rank.subtitleVi}
      className={`inline-flex items-center gap-1 rounded-[2px] border-2 border-[#1b120c] font-heading leading-[1.35] font-extrabold ${
        isKing
          ? 'bg-[#fbbf24] text-[#1b120c] shadow-[inset_1px_1px_0_#fef08a,inset_-1px_-1px_0_#b45309,0_2px_0_#1b120c]'
          : 'bg-[#fff3d1] text-[#2c1810] shadow-[inset_1px_1px_0_#ffffff,inset_-1px_-1px_0_#cfa972,0_2px_0_#1b120c]'
      } ${sizeClass}`}
    >
      <RankIcon
        rankId={rank.id}
        className={`${iconSize} shrink-0 ${isKing ? 'text-[#78350f]' : 'text-[#b45309]'}`}
      />
      <span className="truncate">{rank.titleVi}</span>
      {position != null && position > 0 && (
        <span className="font-pixel text-sm leading-none text-[#78350f] tabular-nums">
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
          <svg
            key={idx}
            viewBox="0 0 11 10"
            shapeRendering="crispEdges"
            aria-hidden="true"
            className="h-4 w-4 shrink-0 sm:h-[18px] sm:w-[18px]"
          >
            {/* 16-bit Pixel Heart Outline */}
            <path
              d="M2 0h2v1h1v1h1V1h1V0h2v1h1v1h1v3h-1v1H9v1H8v1H7v1H6v1H5V9H4V8H3V7H2V6H1V5H0V2h1V1h1V0z"
              fill="#1b120c"
            />
            {filled ? (
              <>
                <path
                  d="M2 1h2v1h1v1h1V2h1V1h2v1h1v3H9v1H8v1H7v1H6v1H5V8H4V7H3V6H2V5H1V2h1V1z"
                  fill="#e11d48"
                />
                <rect x="2" y="2" width="2" height="1" fill="#ffe4e6" />
                <rect x="2" y="3" width="1" height="1" fill="#ffe4e6" />
                <path
                  d="M7 6h2V5h1V3H9v2H7v1zm-2 2h2V7H5v1z"
                  fill="#9f1239"
                />
              </>
            ) : (
              <path
                d="M2 1h2v1h1v1h1V2h1V1h2v1h1v3H9v1H8v1H7v1H6v1H5V8H4V7H3V6H2V5H1V2h1V1z"
                fill="#3b2316"
              />
            )}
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
      ? 'h-4 w-4'
      : size === 'lg'
        ? 'h-6 w-6'
        : 'h-[18px] w-[18px]';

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
            viewBox="0 0 11 11"
            shapeRendering="crispEdges"
            aria-hidden="true"
            className={`shrink-0 ${dim} ${earned ? 'animate-pixel-glint' : ''}`}
          >
            {/* 16-bit Pixel Star Socket & Silhouette */}
            <path
              d="M4 0h3v2h2v1h2v3H9v2h1v3H7v-1H4v1H1V8h1V6H0V3h2V2h2V0z"
              fill="#1b120c"
            />
            {earned ? (
              <>
                <path
                  d="M5 1h1v2h2v1h2v1H8v2h1v3H7V9H4v1H2V7h1V5H1V4h2V3h2V1z"
                  fill="#fbbf24"
                />
                <rect x="5" y="1" width="1" height="2" fill="#fef9c3" />
                <rect x="3" y="4" width="3" height="1" fill="#fef9c3" />
                <path
                  d="M7 7h1v2H7V7zM4 8h3v1H4V8zM8 4h2v1H8V4z"
                  fill="#d97706"
                />
              </>
            ) : (
              <>
                <path
                  d="M5 1h1v2h2v1h2v1H8v2h1v3H7V9H4v1H2V7h1V5H1V4h2V3h2V1z"
                  fill="#442918"
                />
                <rect x="4" y="4" width="3" height="2" fill="#2c1810" />
              </>
            )}
          </svg>
        );
      })}
    </div>
  );
}
