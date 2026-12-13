'use client';

import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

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
  forceVisible?: boolean;
}

export function TouchGamepad({
  onLeftChange,
  onRightChange,
  onJumpPress,
  onJumpRelease,
  onInteract,
  interactLabel = null,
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
      } pointer-events-none w-full items-center justify-between gap-2 px-3 py-2.5 select-none`}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Left: Minimal translucent circular left/right D-pad */}
      <div className="pointer-events-auto flex items-center gap-2">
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
          className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border backdrop-blur-sm transition-colors select-none ${
            leftActive
              ? 'border-amber-400 bg-amber-500 text-slate-950'
              : 'border-slate-700/80 bg-slate-900/75 text-slate-200'
          } disabled:opacity-40`}
        >
          <ChevronLeft className="h-5 w-5" strokeWidth={2} />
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
          className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border backdrop-blur-sm transition-colors select-none ${
            rightActive
              ? 'border-amber-400 bg-amber-500 text-slate-950'
              : 'border-slate-700/80 bg-slate-900/75 text-slate-200'
          } disabled:opacity-40`}
        >
          <ChevronRight className="h-5 w-5" strokeWidth={2} />
        </button>
      </div>

      {/* Right: Optional contextual interact + minimal circular Jump */}
      <div className="pointer-events-auto flex items-center gap-2">
        {interactLabel && onInteract && (
          <button
            type="button"
            disabled={disabled}
            style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
            onPointerDown={(e) => {
              e.preventDefault();
              if (!disabled) onInteract();
            }}
            className="flex h-10 cursor-pointer items-center justify-center rounded-full bg-amber-500 px-3.5 text-xs font-bold text-slate-950 shadow-md transition-colors select-none active:bg-amber-400 disabled:opacity-40"
          >
            <span>{interactLabel.replace(/[^\p{L}\p{N}\s[\]/:-]+/gu, '').trim()}</span>
          </button>
        )}

        <button
          type="button"
          disabled={disabled}
          aria-label="Nhảy"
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
          className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border backdrop-blur-sm transition-colors select-none ${
            jumpActive
              ? 'border-amber-400 bg-amber-500 text-slate-950'
              : 'border-slate-700/80 bg-slate-900/75 text-slate-200'
          } disabled:opacity-40`}
        >
          <ChevronUp className="h-5 w-5" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
