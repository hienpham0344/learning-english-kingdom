'use client';

import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface TouchGamepadProps {
  onLeftChange: (pressed: boolean) => void;
  onRightChange: (pressed: boolean) => void;
  onJumpPress: () => void;
  onJumpRelease: () => void;
  disabled?: boolean;
  forceVisible?: boolean;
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
        forceVisible ? 'flex' : 'flex md:hidden'
      } pointer-events-none fixed inset-x-0 bottom-3 z-30 items-end justify-between px-4 select-none`}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Bottom-Left: Clean translucent flat circular ◀ and ▶ buttons */}
      <div className="pointer-events-auto flex items-center gap-3">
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
          className={`flex h-14 w-14 cursor-pointer items-center justify-center rounded-full border-2 backdrop-blur-xs transition select-none disabled:opacity-40 ${
            leftActive
              ? 'translate-y-[3px] border-sky-400 bg-sky-100/95 text-sky-900 shadow-none'
              : 'border-slate-300 bg-white/85 text-slate-800 shadow-[0_4px_0_rgba(148,163,184,0.75)]'
          }`}
        >
          <ChevronLeft className="h-7 w-7" strokeWidth={2.6} />
        </button>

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
          className={`flex h-14 w-14 cursor-pointer items-center justify-center rounded-full border-2 backdrop-blur-xs transition select-none disabled:opacity-40 ${
            rightActive
              ? 'translate-y-[3px] border-sky-400 bg-sky-100/95 text-sky-900 shadow-none'
              : 'border-slate-300 bg-white/85 text-slate-800 shadow-[0_4px_0_rgba(148,163,184,0.75)]'
          }`}
        >
          <ChevronRight className="h-7 w-7" strokeWidth={2.6} />
        </button>
      </div>

      {/* Bottom-Right: Big green circular NHẢY button */}
      <div className="pointer-events-auto">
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
          className={`flex h-16 w-16 cursor-pointer items-center justify-center rounded-full border-2 text-xs font-extrabold tracking-wide text-white backdrop-blur-xs transition select-none disabled:opacity-40 ${
            jumpActive
              ? 'translate-y-[3px] border-emerald-700 bg-emerald-600/95 shadow-none'
              : 'border-emerald-600 bg-emerald-500/90 shadow-[0_4px_0_#059669]'
          }`}
        >
          NHẢY
        </button>
      </div>
    </div>
  );
}
