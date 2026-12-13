'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AVATAR_OPTIONS,
  DEFAULT_NPC_GREETING,
  DEFAULT_NPC_NAME,
  KINGDOM_TITLE,
  NPC_TEACHER_SPRITE,
  SCHOOL_NAME,
} from '@/lib/constants';
import { renderTitleBackgroundPreview } from '@/lib/platformer';
import { playClick, playComboUp } from '@/lib/sound-8bit';
import type { PlayerProfile } from '@/types/kingdom';

export const PLAYER_TOKEN_STORAGE_KEY = 'pt_player_token';
export const PLAYER_ID_STORAGE_KEY = 'pt_player_id';
export const PLAYER_PROFILE_STORAGE_KEY = 'pt_player_profile';

export function persistPlayerLocally(player: PlayerProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLAYER_TOKEN_STORAGE_KEY, player.playerToken);
    window.localStorage.setItem(PLAYER_ID_STORAGE_KEY, player.id);
    window.localStorage.setItem(
      PLAYER_PROFILE_STORAGE_KEY,
      JSON.stringify(player),
    );
  } catch {
    // Ignore storage issues
  }
}

export function clearStoredPlayer(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PLAYER_TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(PLAYER_ID_STORAGE_KEY);
    window.localStorage.removeItem(PLAYER_PROFILE_STORAGE_KEY);
  } catch {
    // Ignore storage issues
  }
}

function cleanClassName(label: string): string {
  return label
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/^Hiệp\s+Sĩ\s+/iu, '')
    .trim();
}

interface KingdomGateProps {
  npcName?: string;
  npcGreeting?: string;
  npcAvatarUrl?: string;
  existingToken?: string | null;
  previousPlayer?: PlayerProfile | null;
  onCancelSwitch?: () => void;
  onJoined: (player: PlayerProfile) => void;
}

export function KingdomGate({
  npcName = DEFAULT_NPC_NAME,
  npcGreeting = DEFAULT_NPC_GREETING,
  npcAvatarUrl = NPC_TEACHER_SPRITE,
  existingToken = null,
  previousPlayer = null,
  onCancelSwitch,
  onJoined,
}: KingdomGateProps) {
  const [displayName, setDisplayName] = useState('');
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>(
    AVATAR_OPTIONS[0].id,
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const containerRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const selectedAvatarRef = useRef<string>(selectedAvatarId);
  selectedAvatarRef.current = selectedAvatarId;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let logicalW = Math.max(320, container.clientWidth || 960);
    let logicalH = Math.max(460, container.clientHeight || 620);

    const syncSize = () => {
      if (!canvas || !container) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      logicalW = Math.max(320, container.clientWidth || 960);
      logicalH = Math.max(460, container.clientHeight || 620);
      canvas.width = Math.floor(logicalW * dpr);
      canvas.height = Math.floor(logicalH * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;
      }
    };

    syncSize();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => syncSize());
      resizeObserver.observe(container);
    } else {
      window.addEventListener('resize', syncSize);
    }

    let rafId = 0;
    const startMs = performance.now();

    const renderLoop = (nowMs: number) => {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        const timeSec = (nowMs - startMs) / 1000;
        renderTitleBackgroundPreview(
          ctx,
          timeSec,
          selectedAvatarRef.current,
          logicalW,
          logicalH,
        );
      }
      rafId = window.requestAnimationFrame(renderLoop);
    };

    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener('resize', syncSize);
      }
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      setErrorMsg('Vui lòng nhập tên của em (ít nhất 2 ký tự).');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const response = await fetch('/api/player/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: trimmed,
          avatarId: selectedAvatarId,
          ...(existingToken ? { playerToken: existingToken } : {}),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        player?: PlayerProfile;
        error?: string;
      };

      if (!response.ok || !data.player) {
        throw new Error(
          data.error || 'Không thể kết nối máy chủ. Em hãy thử lại.',
        );
      }

      persistPlayerLocally(data.player);
      playComboUp();
      onJoined(data.player);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Có lỗi kết nối mạng, vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      ref={containerRef}
      className="relative flex min-h-[calc(100dvh-3rem)] w-full items-center justify-center overflow-hidden px-4 py-8"
    >
      {/* Full-viewport 2D animated pixel canvas background */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pixel-art pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Gentle dark vignette */}
      <div className="pointer-events-none absolute inset-0 bg-slate-950/45" />

      {/* Single clean centered start card */}
      <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-700/90 bg-[#131a29]/95 p-6 shadow-2xl">
        <p className="text-xs font-semibold text-amber-400">{SCHOOL_NAME}</p>
        <h1 className="mt-1 text-xl font-bold text-slate-50 sm:text-2xl">
          {KINGDOM_TITLE}
        </h1>

        {/* Compact 1-line Cô Giáo greeting row */}
        <div className="mt-3.5 flex items-center gap-3">
          <img
            src={npcAvatarUrl || NPC_TEACHER_SPRITE}
            alt={npcName}
            className="pixel-art h-9 w-9 shrink-0 rounded-lg bg-slate-800/80 p-0.5 object-contain"
          />
          <p className="line-clamp-2 text-sm leading-snug text-slate-300">
            {npcGreeting}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="student-display-name"
              className="block text-xs font-medium text-slate-300"
            >
              Tên của em
            </label>
            <input
              id="student-display-name"
              type="text"
              value={displayName}
              maxLength={32}
              autoComplete="off"
              placeholder="Ví dụ: Minh Khôi"
              onChange={(e) => {
                setDisplayName(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-700 bg-slate-900/80 px-3.5 text-sm font-medium text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <p className="text-xs font-medium text-slate-300">Chọn nhân vật</p>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {AVATAR_OPTIONS.map((avatar) => {
                const isSelected = selectedAvatarId === avatar.id;
                return (
                  <button
                    key={avatar.id}
                    type="button"
                    onClick={() => {
                      playClick();
                      setSelectedAvatarId(avatar.id);
                    }}
                    aria-pressed={isSelected}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border px-2 py-2.5 text-center transition-colors ${
                      isSelected
                        ? 'border-amber-400 bg-amber-500/10 ring-1 ring-amber-400'
                        : 'border-slate-700/80 bg-slate-900/50 hover:border-slate-600 hover:bg-slate-800/60'
                    }`}
                  >
                    <img
                      src={avatar.spriteUrl}
                      alt={avatar.nameVi}
                      className="pixel-art h-9 w-9 object-contain"
                    />
                    <span
                      className={`mt-1.5 text-xs leading-tight font-medium ${
                        isSelected ? 'text-amber-300' : 'text-slate-200'
                      }`}
                    >
                      {cleanClassName(avatar.nameVi)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-rose-400">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="h-11 w-full cursor-pointer rounded-lg bg-amber-500 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Đang vào làng...' : 'Bắt đầu phiêu lưu'}
          </button>

          {previousPlayer && onCancelSwitch && (
            <button
              type="button"
              onClick={() => {
                playClick();
                onCancelSwitch();
              }}
              className="w-full cursor-pointer text-center text-xs text-slate-400 transition-colors hover:text-slate-200"
            >
              Tiếp tục với {previousPlayer.displayName}
            </button>
          )}
        </form>
      </div>
    </section>
  );
}
