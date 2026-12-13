'use client';

import React, { useEffect, useState } from 'react';

export interface TouchGamepadProps {
  onLeftChange: (pressed: boolean) => void;
  onRightChange: (pressed: boolean) => void;
  onJumpPress: () => void;
  onJumpRelease: () => void;
  disabled?: boolean;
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
  forceVisible = false,
}: TouchGamepadProps) {
  const [leftActive, setLeftActive] = useState(false);
  const [rightActive, setRightActive] = useState(false);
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

  useEffect(() => {
    if (disabled) {
      setLeftActive(false);
      setRightActive(false);
      setJumpActive(false);
      onLeftChange(false);
      onRightChange(false);
      onJumpRelease();
    }
  }, [disabled, onLeftChange, onRightChange, onJumpRelease]);

  const setLeft = (pressed: boolean) => {
    if (disabled && pressed) return;
    setLeftActive(pressed);
    onLeftChange(pressed);
  };

  const setRight = (pressed: boolean) => {
    if (disabled && pressed) return;
    setRightActive(pressed);
    onRightChange(pressed);
  };

  const setJump = (pressed: boolean) => {
    if (disabled && pressed) return;
    setJumpActive(pressed);
    if (pressed) {
      onJumpPress();
    } else {
      onJumpRelease();
    }
  };

  return (
    <div
      className={`${
        forceVisible || isTouchViewport
          ? 'flex'
          : 'hidden max-md:flex [@media(pointer:coarse)]:flex'
      } pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] z-30 items-end justify-between px-[max(0.875rem,env(safe-area-inset-left,0px))] select-none`}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Bottom-Left: 16-bit Retro Handheld Pixel D-Pad (◀ ▶) */}
      <div className="pointer-events-auto flex items-center gap-2.5 border-[3px] border-[#090d16] bg-[#141c2b]/95 p-1.5 shadow-[inset_2px_2px_0_#334155,inset_-2px_-2px_0_#090d16,0_4px_0_#090d16]">
        <button
          type="button"
          disabled={disabled}
          aria-label="Chạy sang trái"
          style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture?.(e.pointerId);
            setLeft(true);
          }}
          onPointerUp={() => setLeft(false)}
          onPointerCancel={() => setLeft(false)}
          onLostPointerCapture={() => setLeft(false)}
          className={`flex h-14 w-14 cursor-pointer items-center justify-center border-[3px] border-[#090d16] select-none disabled:opacity-40 sm:h-15 sm:w-15 ${
            leftActive
              ? 'translate-y-[3px] bg-[#fbbf24] text-[#1c1008] shadow-[inset_2px_2px_0_#fef08a,inset_-2px_-2px_0_#b45309,0_1px_0_#090d16]'
              : 'bg-[#273449] text-[#f8fafc] shadow-[inset_2px_2px_0_#64748b,inset_-2px_-2px_0_#0f172a,0_4px_0_#090d16]'
          }`}
        >
          <PixelDpadArrow direction="left" active={leftActive} />
        </button>

        <div
          aria-hidden="true"
          className="h-6 w-1.5 border border-[#090d16] bg-[#0f172a] shadow-[inset_0_1px_0_#334155]"
        />

        <button
          type="button"
          disabled={disabled}
          aria-label="Chạy sang phải"
          style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture?.(e.pointerId);
            setRight(true);
          }}
          onPointerUp={() => setRight(false)}
          onPointerCancel={() => setRight(false)}
          onLostPointerCapture={() => setRight(false)}
          className={`flex h-14 w-14 cursor-pointer items-center justify-center border-[3px] border-[#090d16] select-none disabled:opacity-40 sm:h-15 sm:w-15 ${
            rightActive
              ? 'translate-y-[3px] bg-[#fbbf24] text-[#1c1008] shadow-[inset_2px_2px_0_#fef08a,inset_-2px_-2px_0_#b45309,0_1px_0_#090d16]'
              : 'bg-[#273449] text-[#f8fafc] shadow-[inset_2px_2px_0_#64748b,inset_-2px_-2px_0_#0f172a,0_4px_0_#090d16]'
          }`}
        >
          <PixelDpadArrow direction="right" active={rightActive} />
        </button>
      </div>

      {/* Bottom-Right: Tactile Crimson & Gold 16-bit Arcade JUMP Plunger */}
      <div className="pointer-events-auto border-[3px] border-[#1e0f07] bg-[#4a2511]/95 p-1.5 shadow-[inset_2px_2px_0_#92400e,inset_-2px_-2px_0_#271206,0_4px_0_#1e0f07]">
        <button
          type="button"
          disabled={disabled}
          aria-label="Nhảy húc đáp án"
          style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture?.(e.pointerId);
            setJump(true);
          }}
          onPointerUp={() => setJump(false)}
          onPointerCancel={() => setJump(false)}
          onLostPointerCapture={() => setJump(false)}
          className={`flex h-15 min-w-[4.75rem] cursor-pointer flex-col items-center justify-center gap-0.5 border-[3px] border-[#1e0f07] px-3 select-none disabled:opacity-40 sm:h-16 sm:min-w-[5.25rem] ${
            jumpActive
              ? 'translate-y-[3px] bg-[#fbbf24] text-[#1c1008] shadow-[inset_2px_2px_0_#fef08a,inset_-2px_-2px_0_#b45309,0_1px_0_#1e0f07]'
              : 'bg-[#dc2626] text-[#fffbeb] shadow-[inset_2px_2px_0_#fca5a5,inset_-2px_-2px_0_#991b1b,0_4px_0_#450a0a]'
          }`}
        >
          <PixelJumpArrow active={jumpActive} />
          <span className="font-[var(--font-pixel)] text-[9px] leading-none font-bold tracking-wider uppercase">
            JUMP
          </span>
          <span className="text-[10px] leading-tight font-extrabold">
            NHẢY
          </span>
        </button>
      </div>
    </div>
  );
}
