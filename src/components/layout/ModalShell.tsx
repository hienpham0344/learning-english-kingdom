'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { PixelButton, PixelFrame, type PixelFrameVariant } from '@/components/pixel/PixelFrame';

export type ModalShellSize = 'sm' | 'md' | 'lg' | 'xl';

export interface ModalShellProps {
  open: boolean;
  onClose?: () => void;
  closeOnBackdrop?: boolean;
  title: ReactNode;
  eyebrow?: ReactNode;
  icon?: ReactNode;
  footer?: ReactNode;
  size?: ModalShellSize;
  variant?: PixelFrameVariant;
  hideCloseButton?: boolean;
  closeLabel?: string;
  bodyClassName?: string;
  className?: string;
  children: ReactNode;
}

const MODAL_WIDTHS: Record<ModalShellSize, string> = {
  sm: '26rem',
  md: '34rem',
  lg: '46rem',
  xl: '60rem',
};

// A second dialog must not unlock the page or dismiss the dialog beneath it.
const openDialogs: HTMLElement[] = [];
let previousOverflow = '';

export function ModalShell({
  open,
  onClose,
  closeOnBackdrop = true,
  title,
  eyebrow,
  icon,
  footer,
  size = 'md',
  variant = 'parchment',
  hideCloseButton = false,
  closeLabel = 'Đóng hộp thoại',
  bodyClassName = '',
  className = '',
  children,
}: ModalShellProps) {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setPortalTarget(document.body);
  }, []);

  useEffect(() => {
    const heading = titleRef.current;
    if (!open || !portalTarget || !heading) return;

    const previousFocus = document.activeElement;
    if (openDialogs.length === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    openDialogs.push(heading);
    heading.focus({ preventScroll: true });

    return () => {
      const wasTop = openDialogs.at(-1) === heading;
      openDialogs.splice(openDialogs.indexOf(heading), 1);
      if (openDialogs.length === 0) document.body.style.overflow = previousOverflow;
      if (wasTop) {
        const restoreTarget =
          previousFocus instanceof HTMLElement && previousFocus.isConnected
            ? previousFocus
            : openDialogs.at(-1);
        if (restoreTarget?.isConnected) restoreTarget.focus({ preventScroll: true });
      }
    };
  }, [open, portalTarget]);

  useEffect(() => {
    if (!open || !onClose) return;

    function handleEscape(event: KeyboardEvent) {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        openDialogs.at(-1) === titleRef.current
      ) {
        event.preventDefault();
        onClose?.();
      }
    }

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [open, onClose]);

  function containFocus(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Tab' || openDialogs.at(-1) !== titleRef.current) return;

    const controls = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'a[href], button, input, textarea, select, [tabindex], [contenteditable="true"]',
      ),
    ).filter(
      (element) =>
        element.tabIndex >= 0 &&
        !element.matches(':disabled') &&
        element.getClientRects().length > 0,
    );
    const first = controls[0];
    const last = controls.at(-1);
    if (!first || !last) {
      event.preventDefault();
      titleRef.current?.focus();
    } else if (event.shiftKey && (event.target === first || event.target === titleRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && event.target === last) {
      event.preventDefault();
      first.focus();
    }
  }

  if (!open || !portalTarget) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e0603]/80 p-3 sm:p-4"
      onKeyDown={containFocus}
      onClick={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose?.();
      }}
    >
      <PixelFrame
        variant={variant}
        pins
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={{ '--modal-w': MODAL_WIDTHS[size] } as CSSProperties}
        className={`grid w-[min(100%,var(--modal-w))] max-h-[calc(100dvh-1.5rem)] grid-cols-1 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden p-0 sm:max-h-[calc(100dvh-2.5rem)] ${className}`}
      >
        <div className="rpg-wood-slim flex items-center justify-between gap-3 border-b-4 border-[#1b0d06] px-4 py-3 sm:px-5">
          {icon && <div className="shrink-0">{icon}</div>}
          <div className="min-w-0 flex-1 wrap-anywhere">
            {eyebrow && (
              <div className="font-heading text-[11px] font-bold uppercase tracking-wider text-[#fcd34d]">
                {eyebrow}
              </div>
            )}
            <h2
              id={titleId}
              ref={titleRef}
              tabIndex={-1}
              className="font-heading text-base leading-[1.35] font-bold text-[#fff8e7] outline-none sm:text-lg"
            >
              {title}
            </h2>
          </div>
          {!hideCloseButton && onClose && (
            <PixelButton
              variant="crimson"
              size="sm"
              aria-label={closeLabel}
              className="min-h-11 min-w-11 shrink-0 px-0!"
              onClick={() => onClose()}
            >
              <span aria-hidden="true" className="text-lg leading-none">✕</span>
            </PixelButton>
          )}
        </div>
        <div className={`min-h-0 min-w-0 overflow-y-auto overscroll-contain p-4 sm:p-5 ${bodyClassName}`}>
          {children}
        </div>
        {footer && (
          <div
            className={`border-t-2 px-4 py-3 sm:px-5 ${
              variant === 'wood'
                ? 'border-[#1b0d06] bg-[#2a170e]'
                : 'border-[#c8a064] bg-[#f6e7c8]'
            }`}
          >
            {footer}
          </div>
        )}
      </PixelFrame>
    </div>,
    portalTarget,
  );
}
