'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface TouchGamepadProps {
  onLeftChange: (pressed: boolean) => void;
  onRightChange: (pressed: boolean) => void;
  onJumpPress: () => void;
  onJumpRelease: () => void;
  disabled?: boolean;
  hidden?: boolean;
  forceVisible?: boolean;
}

function PixelDpadArrow({
  direction,
  active,
}: {
  direction: 'left' | 'right';
  active: boolean;
}) {
  const fill = active ? '#1c1008' : '#f8fafc';
  const accent = active ? '#78350f' : '#94a3b8';

  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className="h-7 w-7 shrink-0"
    >
      {direction === 'left' ? (
        <>
          <rect x="9" y="3" width="2" height="10" fill={fill} />
          <rect x="7" y="5" width="2" height="6" fill={fill} />
          <rect x="5" y="7" width="2" height="2" fill={fill} />
          <rect x="12" y="5" width="1" height="6" fill={accent} />
        </>
      ) : (
        <>
          <rect x="5" y="3" width="2" height="10" fill={fill} />
          <rect x="7" y="5" width="2" height="6" fill={fill} />
          <rect x="9" y="7" width="2" height="2" fill={fill} />
          <rect x="3" y="5" width="1" height="6" fill={accent} />
        </>
      )}
    </svg>
  );
}

function PixelJumpArrow({ active }: { active: boolean }) {
  const fill = active ? '#1c1008' : '#fffbeb';

  return (
    <svg
      viewBox="0 0 16 12"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className="h-4 w-5 shrink-0"
    >
      <rect x="7" y="1" width="2" height="2" fill={fill} />
      <rect x="5" y="3" width="6" height="2" fill={fill} />
      <rect x="3" y="5" width="10" height="2" fill={fill} />
      <rect x="6" y="7" width="4" height="4" fill={fill} />
    </svg>
  );
}

export function TouchGamepad({
  onLeftChange,
  onRightChange,
  onJumpPress,
  onJumpRelease,
  disabled = false,
  hidden = false,
  forceVisible = false,
}: TouchGamepadProps) {
  const isBlocked = disabled || hidden;
  type Direction = 'left' | 'right' | null;
  const dpadRef = useRef<HTMLDivElement>(null);
  const jumpRef = useRef<HTMLButtonElement>(null);
  const activeDpadPointerIdRef = useRef<number | null>(null);
  const activeJumpPointerIdRef = useRef<number | null>(null);
  const directionRef = useRef<Direction>(null);
  const [direction, setDirection] = useState<Direction>(null);
  const [jumpActive, setJumpActive] = useState(false);
  const [isTouchViewport, setIsTouchViewport] = useState(false);

  useEffect(() => {
    const updateTouchCapability = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      const touchHandheld =
        (navigator.maxTouchPoints > 0 || 'ontouchstart' in window) &&
        window.innerWidth <= 1024;
      setIsTouchViewport(coarse || touchHandheld);
    };
    updateTouchCapability();
    const mql = window.matchMedia?.('(pointer: coarse)');
    mql?.addEventListener?.('change', updateTouchCapability);
    window.addEventListener('resize', updateTouchCapability);
    return () => {
      mql?.removeEventListener?.('change', updateTouchCapability);
      window.removeEventListener('resize', updateTouchCapability);
    };
  }, []);

  // The level passes inline callbacks. A HUD update must not release a held thumb.
  const releases = useRef({ onLeftChange, onRightChange, onJumpRelease });
  useLayoutEffect(() => {
    releases.current = { onLeftChange, onRightChange, onJumpRelease };
  }, [onLeftChange, onRightChange, onJumpRelease]);

  const releaseDpad = useCallback((event?: React.PointerEvent<HTMLDivElement>) => {
    const id = activeDpadPointerIdRef.current;
    if (id === null || (event && event.pointerId !== id)) return;
    activeDpadPointerIdRef.current = null;
    if (dpadRef.current?.hasPointerCapture(id)) {
      dpadRef.current.releasePointerCapture(id);
    }
    directionRef.current = null;
    setDirection(null);
    releases.current.onLeftChange(false);
    releases.current.onRightChange(false);
  }, []);

  const releaseJump = useCallback((event?: React.PointerEvent<HTMLButtonElement>) => {
    const id = activeJumpPointerIdRef.current;
    if (id === null || (event && event.pointerId !== id)) return;
    activeJumpPointerIdRef.current = null;
    if (jumpRef.current?.hasPointerCapture(id)) {
      jumpRef.current.releasePointerCapture(id);
    }
    setJumpActive(false);
    releases.current.onJumpRelease();
  }, []);

  useLayoutEffect(() => {
    const releaseAll = () => {
      releaseDpad();
      releaseJump();
    };
    if (isBlocked) {
      releaseAll();
      return;
    }
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', releaseAll);
    return () => {
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', releaseAll);
      releaseAll();
    };
  }, [isBlocked, releaseDpad, releaseJump]);

  const trackDirection = (event: React.PointerEvent<HTMLDivElement>) => {
    if (isBlocked || activeDpadPointerIdRef.current !== event.pointerId) return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - left;
    const offset = x - width / 2;
    // The 4px center gap is neutral, even while the thumb is captured.
    const next =
      x < 0 || x > width || Math.abs(offset) <= 2
        ? null
        : offset < 0
          ? 'left'
          : 'right';
    if (directionRef.current === next) return;
    if (directionRef.current === 'left') onLeftChange(false);
    if (directionRef.current === 'right') onRightChange(false);
    directionRef.current = next;
    setDirection(next);
    if (next === 'left') onLeftChange(true);
    if (next === 'right') onRightChange(true);
  };

  return (
    <div
      aria-hidden={hidden || undefined}
      className={`${
        hidden
          ? 'hidden'
          : forceVisible || isTouchViewport
            ? 'flex'
            : 'hidden max-md:flex [@media(pointer:coarse)]:flex'
      } pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 items-end justify-between pl-[max(0.875rem,env(safe-area-inset-left))] pr-[max(0.875rem,env(safe-area-inset-right))] select-none`}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        ref={dpadRef}
        className="pointer-events-auto flex touch-none items-center gap-1 rounded-[2px] border-[3px] border-[#090d16] bg-[#141c2b] p-1.5 shadow-[inset_2px_2px_0_#334155,inset_-2px_-2px_0_#090d16,0_4px_0_#090d16]"
        onPointerDown={(e) => {
          if (isBlocked || e.button !== 0 || activeDpadPointerIdRef.current !== null) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          activeDpadPointerIdRef.current = e.pointerId;
          trackDirection(e);
        }}
        onPointerMove={trackDirection}
        onPointerUp={releaseDpad}
        onPointerCancel={releaseDpad}
        onLostPointerCapture={releaseDpad}
      >
        {(['left', 'right'] as const).map((side) => (
          <button
            key={side}
            type="button"
            disabled={isBlocked}
            aria-label={side === 'left' ? 'Chạy sang trái' : 'Chạy sang phải'}
            aria-pressed={direction === side}
            className={`flex h-14 w-14 cursor-pointer touch-none items-center justify-center rounded-[2px] border-[3px] border-[#090d16] select-none disabled:opacity-40 sm:h-16 sm:w-16 ${
              direction === side
                ? 'translate-y-[2px] bg-[#fbbf24] shadow-[inset_2px_2px_0_#fef08a,inset_-2px_-2px_0_#b45309,0_2px_0_#090d16]'
                : 'bg-[#273449] shadow-[inset_2px_2px_0_#64748b,inset_-2px_-2px_0_#0f172a,0_4px_0_#090d16]'
            }`}
          >
            <PixelDpadArrow direction={side} active={direction === side} />
          </button>
        ))}
      </div>

      <div className="pointer-events-auto rounded-[2px] border-[3px] border-[#1e0f07] bg-[#4a2511] p-1.5 shadow-[inset_2px_2px_0_#92400e,inset_-2px_-2px_0_#271206,0_4px_0_#1e0f07]">
        <button
          ref={jumpRef}
          type="button"
          disabled={isBlocked}
          aria-label="Nhảy húc đáp án"
          aria-pressed={jumpActive}
          onPointerDown={(e) => {
            if (isBlocked || e.button !== 0 || activeJumpPointerIdRef.current !== null) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            activeJumpPointerIdRef.current = e.pointerId;
            setJumpActive(true);
            onJumpPress();
          }}
          onPointerUp={releaseJump}
          onPointerCancel={releaseJump}
          onLostPointerCapture={releaseJump}
          className={`flex h-14 w-14 cursor-pointer touch-none flex-col items-center justify-center gap-0.5 rounded-[2px] border-[3px] border-[#1e0f07] select-none disabled:opacity-40 sm:h-16 sm:w-16 ${
            jumpActive
              ? 'translate-y-[2px] bg-[#fbbf24] text-[#1c1008] shadow-[inset_2px_2px_0_#fef08a,inset_-2px_-2px_0_#b45309,0_2px_0_#1e0f07]'
              : 'bg-[#dc2626] text-[#fffbeb] shadow-[inset_2px_2px_0_#fca5a5,inset_-2px_-2px_0_#991b1b,0_4px_0_#450a0a]'
          }`}
        >
          <PixelJumpArrow active={jumpActive} />
          <span className="font-heading text-xs leading-tight font-extrabold">NHẢY</span>
        </button>
      </div>
    </div>
  );
}
