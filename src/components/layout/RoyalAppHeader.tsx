'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { BrassCornerPins, PixelButton, PixelFrame } from '@/components/pixel/PixelFrame';

export type RoyalAppHeaderMaxWidth = 'standard' | 'admin' | 'full';
export type RoyalAppHeaderPosition = 'sticky' | 'fixed' | 'static';

export interface RoyalAppHeaderProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  sessionBadge?: ReactNode;
  brandHref?: string;
  leftSlot?: ReactNode;
  primaryActions?: ReactNode;
  overflowActions?: ReactNode;
  maxWidth?: RoyalAppHeaderMaxWidth;
  position?: RoyalAppHeaderPosition;
  className?: string;
}

const WIDTHS: Record<RoyalAppHeaderMaxWidth, string> = {
  standard: 'max-w-[var(--shell-max-w)]',
  admin: 'max-w-[var(--admin-max-w)]',
  full: 'max-w-none',
};

const POSITIONS: Record<RoyalAppHeaderPosition, string> = {
  sticky: 'sticky top-0 z-40',
  fixed: 'fixed inset-x-0 top-0 z-40',
  static: 'relative z-30',
};

function isMenuAction(target: EventTarget) {
  return target instanceof Element && target.closest('button:enabled, a[href]');
}

function MobileMenu({
  sessionBadge,
  overflowActions,
}: Pick<RoyalAppHeaderProps, 'sessionBadge' | 'overflowActions'>) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    function dismissOutside(event: Event) {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
      }
    }

    function handleResize() {
      if (window.innerWidth >= 768) setOpen(false);
    }

    document.addEventListener('pointerdown', dismissOutside, true);
    document.addEventListener('click', dismissOutside, true);
    document.addEventListener('focusin', dismissOutside, true);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true);
      document.removeEventListener('click', dismissOutside, true);
      document.removeEventListener('focusin', dismissOutside, true);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResize);
    };
  }, [open]);

  return (
    <div ref={menuRef} className="flex shrink-0 md:hidden">
      <PixelButton
        ref={toggleRef}
        variant="wood"
        size="sm"
        className="min-h-11 min-w-11 px-2.5!"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Menu điều hướng"
        onClick={() => setOpen((previous) => !previous)}
      >
        <svg
          viewBox="0 0 10 10"
          className="size-5"
          shapeRendering="crispEdges"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            d={open
              ? 'M1 1h2v1h1v1h2V2h1V1h2v2H8v1H7v2h1v1h1v2H7V8H6V7H4v1H3v1H1V7h1V6h1V4H2V3H1z'
              : 'M0 1h10v2H0zM0 4h10v2H0zM0 7h10v2H0z'}
          />
        </svg>
      </PixelButton>
      {open && (
        <PixelFrame
          id={menuId}
          variant="wood"
          pins={false}
          className="absolute right-3 top-[calc(100%+0.375rem)] z-50 w-[min(19rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-var(--hud-height)-1.125rem)] overflow-y-auto overscroll-contain p-3 shadow-2xl"
        >
          {sessionBadge && <div className="mb-2 sm:hidden">{sessionBadge}</div>}
          <div
            className="flex flex-col gap-2 [&>*]:w-full"
            onClickCapture={(event) => {
              if (!isMenuAction(event.target)) return;
              // A dialog opened by the action should restore focus to the persistent toggle.
              const toggle = toggleRef.current;
              if (toggle?.isConnected && toggle.getClientRects().length) {
                toggle.focus({ preventScroll: true });
              }
            }}
            onClick={(event) => {
              // Keep the item mounted until its own click handler has run.
              if (isMenuAction(event.target)) setOpen(false);
            }}
          >
            {overflowActions}
          </div>
        </PixelFrame>
      )}
    </div>
  );
}

export function RoyalAppHeader({
  title,
  subtitle,
  sessionBadge,
  brandHref,
  leftSlot,
  primaryActions,
  overflowActions,
  maxWidth = 'standard',
  position = 'sticky',
  className = '',
}: RoyalAppHeaderProps) {
  const brand = (
    <>
      {title && (
        <div className="truncate font-heading text-sm font-bold leading-[1.35] text-[#fff8e7] sm:text-base">
          {title}
        </div>
      )}
      {subtitle && (
        <div className="hidden truncate text-xs leading-[1.35] text-[#e6ccb2] sm:block">
          {subtitle}
        </div>
      )}
    </>
  );

  return (
    <header
      className={`rpg-wood-slim flex min-h-[var(--hud-height)] items-center border-x-0 border-t-0 border-b-4 border-[#1b0d06] text-[#fff8e7] ${POSITIONS[position]} ${className}`}
    >
      <BrassCornerPins />
      <div className={`mx-auto flex w-full min-w-0 items-center gap-2 px-4 sm:px-5 ${WIDTHS[maxWidth]}`}>
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
          {leftSlot && <div className="shrink-0">{leftSlot}</div>}
          {(title || subtitle) && (
            brandHref ? (
              <Link href={brandHref} className="min-w-0">{brand}</Link>
            ) : (
              <div className="min-w-0">{brand}</div>
            )
          )}
          {sessionBadge && (
            <div className={overflowActions ? 'hidden shrink-0 sm:inline-flex' : 'inline-flex shrink-0'}>
              {sessionBadge}
            </div>
          )}
        </div>
        {primaryActions && <div className="flex shrink-0 items-center gap-2">{primaryActions}</div>}
        {overflowActions && (
          <>
            <div className="hidden shrink-0 items-center gap-2 md:flex">{overflowActions}</div>
            <MobileMenu sessionBadge={sessionBadge} overflowActions={overflowActions} />
          </>
        )}
      </div>
    </header>
  );
}
