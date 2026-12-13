'use client';

import React, { useEffect, useState } from 'react';

export interface TouchGamepadProps {
  onLeftChange: (pressed: boolean) => void;
  onRightChange: (pressed: boolean) => void;
  onJumpPress: () => void;
  onJumpRelease: () => void;
  onInteract?: () => void;
  interactLabel?: string | null;
  interactVariant?: 'portal' | 'npc' | 'monument';
  disabled?: boolean;
  compact?: boolean;
  keyboardHint?: string;
}

export function TouchGamepad({
  onLeftChange,
  onRightChange,
  onJumpPress,
  onJumpRelease,
  onInteract,
  interactLabel = null,
  interactVariant = 'portal',
  disabled = false,
  compact = false,
  keyboardHint = '⬅️➡️ Di chuyển • Space/⬆️ Nhảy đúp • E Vào cổng',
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

  const interactStyles =
    interactVariant === 'npc'
      ? 'border-sky-300 bg-gradient-to-b from-sky-400/90 to-indigo-700/95 text-white shadow-[0_0_20px_rgba(56,189,248,0.55)]'
      : interactVariant === 'monument'
        ? 'border-amber-200 bg-gradient-to-b from-amber-400/95 to-amber-700/95 text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.65)]'
        : 'border-emerald-200 bg-gradient-to-b from-emerald-400/95 to-emerald-700/95 text-slate-950 shadow-[0_0_22px_rgba(52,211,153,0.65)]';

  const dpadSize = compact
    ? 'h-12 w-14 sm:h-13 sm:w-16 text-xl'
    : 'h-14 w-16 sm:h-15 sm:w-18 text-2xl';

  const jumpSize = compact
    ? 'h-12 px-4 text-sm sm:h-13 sm:px-5 sm:text-base'
    : 'h-14 px-4 text-base sm:h-15 sm:px-6 sm:text-lg';

  return (
    <div
      className={`pointer-events-none flex w-full items-end justify-between gap-2 select-none ${
        compact ? 'px-2 py-2 sm:px-3' : 'px-2.5 py-2.5 sm:px-4 sm:py-3'
      }`}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Left Cluster: D-Pad ◀ ▶ */}
      <div className="pointer-events-auto flex items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          disabled={disabled}
          aria-label="Sang trái"
          style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
          onPointerDown={(e) => {
            e.preventDefault();
            setLeft(true);
          }}
          onPointerUp={() => setLeft(false)}
          onPointerCancel={() => setLeft(false)}
          onPointerLeave={() => {
            if (leftActive) setLeft(false);
          }}
          className={`flex ${dpadSize} cursor-pointer items-center justify-center rounded-xl border-3 font-extrabold transition-transform select-none ${
            leftActive
              ? 'translate-y-0.5 border-amber-300 bg-amber-400/90 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.6)]'
              : 'border-indigo-300/75 bg-slate-950/75 text-white shadow-[0_4px_0_rgba(15,23,42,0.9)] backdrop-blur-xs hover:border-amber-300/90 hover:bg-slate-900/85'
          } disabled:opacity-40`}
        >
          ◀
        </button>

        <button
          type="button"
          disabled={disabled}
          aria-label="Sang phải"
          style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
          onPointerDown={(e) => {
            e.preventDefault();
            setRight(true);
          }}
          onPointerUp={() => setRight(false)}
          onPointerCancel={() => setRight(false)}
          onPointerLeave={() => {
            if (rightActive) setRight(false);
          }}
          className={`flex ${dpadSize} cursor-pointer items-center justify-center rounded-xl border-3 font-extrabold transition-transform select-none ${
            rightActive
              ? 'translate-y-0.5 border-amber-300 bg-amber-400/90 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.6)]'
              : 'border-indigo-300/75 bg-slate-950/75 text-white shadow-[0_4px_0_rgba(15,23,42,0.9)] backdrop-blur-xs hover:border-amber-300/90 hover:bg-slate-900/85'
          } disabled:opacity-40`}
        >
          ▶
        </button>
      </div>

      {/* Desktop Keyboard Legend Pill */}
      <div className="hidden items-center rounded-full border border-indigo-300/45 bg-slate-950/75 px-3.5 py-1.5 text-xs font-bold tracking-wide text-indigo-100 shadow-md backdrop-blur-xs lg:flex">
        <span>🎮 {keyboardHint}</span>
      </div>

      {/* Right Cluster: Context-Sensitive Interact + Jump (x2) */}
      <div className="pointer-events-auto flex items-center gap-2 sm:gap-2.5">
        {interactLabel && onInteract && (
          <button
            type="button"
            disabled={disabled}
            style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
            onPointerDown={(e) => {
              e.preventDefault();
              if (!disabled) onInteract();
            }}
            className={`flex ${jumpSize} animate-pulse cursor-pointer items-center justify-center gap-1.5 rounded-xl border-3 font-extrabold tracking-wide uppercase transition-transform select-none active:translate-y-0.5 ${interactStyles} disabled:opacity-40`}
          >
            <span>{interactLabel}</span>
          </button>
        )}

        <button
          type="button"
          disabled={disabled}
          aria-label="Nhảy đúp"
          style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
          onPointerDown={(e) => {
            e.preventDefault();
            setJump(true);
          }}
          onPointerUp={() => setJump(false)}
          onPointerCancel={() => setJump(false)}
          onPointerLeave={() => {
            if (jumpActive) setJump(false);
          }}
          className={`flex ${jumpSize} cursor-pointer items-center justify-center gap-1.5 rounded-xl border-3 font-extrabold tracking-wide uppercase transition-transform select-none ${
            jumpActive
              ? 'translate-y-0.5 border-amber-200 bg-amber-300 text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.75)]'
              : 'border-amber-300/85 bg-gradient-to-b from-amber-400/90 to-orange-600/90 text-slate-950 shadow-[0_4px_0_rgba(120,53,15,0.95)] hover:from-amber-300 hover:to-orange-500'
          } disabled:opacity-40`}
        >
          <span>⬆️ NHẢY (x2)</span>
        </button>
      </div>
    </div>
  );
}
