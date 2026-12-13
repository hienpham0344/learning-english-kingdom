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
import { PixelButton, PixelFrame } from '@/components/pixel/PixelFrame';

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

  // Full-bleed 60fps 16-bit Side-Scrolling Preview Canvas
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
      setErrorMsg(
        'Em hãy nhập tên của mình (ít nhất 2 ký tự) trước khi vào Vương Quốc nhé!',
      );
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
          data.error || 'Không thể kết nối Cổng Vương Quốc. Em thử lại nhé!',
        );
      }

      persistPlayerLocally(data.player);
      playComboUp();
      onJoined(data.player);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Có lỗi kết nối mạng, em hãy bấm thử lại nhé!',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      ref={containerRef}
      className="relative flex min-h-[calc(100vh-88px)] w-full flex-col items-center justify-start overflow-hidden px-3 pt-3 pb-24 sm:justify-center sm:px-6 sm:pt-4 sm:pb-28"
    >
      {/* Full-Bleed Animated 60fps 2D Side-Scrolling Background Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pixel-art pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Soft top sky contrast gradient — keeps bottom 2D running knight & hills clearly visible! */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#070b1a]/65 via-[#070b1a]/30 to-[#070b1a]/45" />

      {/* Crisp 16-Bit RPG Arcade Title Window (fits comfortably above the fold!) */}
      <div className="relative z-10 mx-auto w-full max-w-3xl">
        <PixelFrame
          variant="gold"
          className="bg-[#0b1024]/88 p-3.5 shadow-[0_16px_50px_rgba(0,0,0,0.75)] backdrop-blur-xs sm:p-5"
        >
          {/* Arcade Header Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-amber-300/30 pb-2.5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-block rounded border border-amber-300/80 bg-amber-400/15 px-2 py-0.5 font-pixel text-sm tracking-widest text-amber-200 uppercase">
                  🏫 {SCHOOL_NAME}
                </span>
                <span className="inline-block rounded border border-emerald-300/70 bg-emerald-500/20 px-2 py-0.5 font-pixel text-sm tracking-wider text-emerald-200 uppercase">
                  🎮 2D SIDE-SCROLLING RPG
                </span>
              </div>
              <h1 className="mt-1 text-lg font-extrabold tracking-tight text-amber-300 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] sm:text-2xl">
                🏰 {KINGDOM_TITLE.toUpperCase()} — PHIÊU LƯU ĐI CẢNH 16-BIT
              </h1>
            </div>

            {previousPlayer && onCancelSwitch && (
              <PixelButton variant="slate" size="sm" onClick={onCancelSwitch}>
                ◀ Giữ {previousPlayer.displayName}
              </PixelButton>
            )}
          </div>

          {/* Compact Welcoming Speech Strip from NPC Cô Giáo */}
          <div className="mt-2.5 flex items-center gap-3 rounded-xl border-2 border-indigo-400/50 bg-[#101836]/90 px-3 py-2">
            <img
              src={npcAvatarUrl}
              alt={npcName}
              className="pixel-art h-11 w-11 shrink-0 rounded-lg border border-amber-300/70 bg-[#090e20] p-0.5 object-contain sm:h-12 sm:w-12"
            />
            <div className="min-w-0 flex-1 text-xs sm:text-sm">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-amber-300">
                  👩‍🏫 {npcName}
                </span>
                <span className="rounded bg-indigo-500/30 px-1.5 py-0.5 font-pixel text-xs text-indigo-200">
                  NPC DẪN ĐƯỜNG
                </span>
              </div>
              <p className="mt-0.5 line-clamp-2 font-semibold text-slate-100">
                &ldquo;{npcGreeting}&rdquo;
              </p>
            </div>
          </div>

          {/* Character Creation & Start Game Form */}
          <form onSubmit={handleSubmit} className="mt-3 space-y-3">
            {/* Name Input */}
            <div>
              <label
                htmlFor="student-display-name"
                className="block text-sm font-extrabold text-white sm:text-base"
              >
                1. Nhập tên Hiệp Sĩ lớp 6 của em (kèm lớp nếu thích):
              </label>
              <input
                id="student-display-name"
                type="text"
                value={displayName}
                maxLength={32}
                autoComplete="off"
                placeholder="Ví dụ: Minh Khôi 6A1, Bảo Ngọc 6A2..."
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                className="mt-1.5 min-h-[46px] w-full rounded-xl border-2 border-indigo-400/75 bg-[#080d1e]/95 px-3.5 py-2 text-base font-extrabold text-white placeholder:font-semibold placeholder:text-slate-400 focus:border-amber-300 focus:ring-2 focus:ring-amber-300/40 focus:outline-none sm:text-lg"
              />
            </div>

            {/* 6 Glowing Knight Class Selector Tiles */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-extrabold text-white sm:text-base">
                  2. Chọn Hiệp Sĩ Đi Cảnh (xem nhân vật chạy trực tiếp bên dưới!):
                </p>
                <span className="hidden font-pixel text-sm tracking-wider text-amber-300 sm:inline">
                  ✨ 6 LỚP NHÂN VẬT 16-BIT
                </span>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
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
                      className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 px-1.5 py-2 text-center transition-all ${
                        isSelected
                          ? ' -translate-y-0.5 border-amber-300 bg-gradient-to-b from-amber-400/30 to-indigo-900/85 shadow-[0_0_18px_rgba(251,191,36,0.5)]'
                          : 'border-indigo-400/40 bg-[#0e1630]/90 hover:border-amber-200/70 hover:bg-[#152044]'
                      }`}
                    >
                      {isSelected && (
                        <span className="absolute -top-2 right-1 rounded bg-amber-400 px-1.5 py-0.2 font-pixel text-xs font-bold text-slate-950 shadow">
                          CHỌN
                        </span>
                      )}
                      <img
                        src={avatar.spriteUrl}
                        alt={avatar.nameVi}
                        className={`pixel-art h-11 w-11 object-contain sm:h-12 sm:w-12 ${
                          isSelected ? 'animate-rpg-float' : ''
                        }`}
                      />
                      <span
                        className={`mt-1 line-clamp-1 text-[11px] leading-tight font-extrabold sm:text-xs ${
                          isSelected ? 'text-amber-200' : 'text-slate-200'
                        }`}
                      >
                        {avatar.nameVi}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border-2 border-rose-400 bg-rose-950/90 px-3.5 py-2 text-sm font-bold text-rose-100"
              >
                ⚠️ {errorMsg}
              </div>
            )}

            {/* Giant Arcade START GAME Button */}
            <div className="pt-0.5">
              <PixelButton
                type="submit"
                variant="emerald"
                size="lg"
                disabled={submitting}
                className="w-full py-3 text-lg tracking-wide sm:text-xl"
              >
                {submitting
                  ? '⏳ ĐANG MỞ CỔNG LÀNG PHƯỚC TÂN...'
                  : '▶ BẮT ĐẦU PHIÊU LƯU (START GAME)'}
              </PixelButton>
            </div>
          </form>
        </PixelFrame>
      </div>
    </section>
  );
}
