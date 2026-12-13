'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Crown, Play } from 'lucide-react';
import {
  AVATAR_OPTIONS,
  DEFAULT_NPC_NAME,
  KINGDOM_TITLE,
  NPC_TEACHER_SPRITE,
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

function ActorTokenSprite({
  actorId,
  fallbackUrl,
  alt,
  className,
}: {
  actorId: string;
  fallbackUrl: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [actorId, fallbackUrl]);

  const src = !failed ? `/world/actors/${actorId}.png` : fallbackUrl;

  return (
    <img
      src={src}
      alt={alt}
      onError={() => {
        if (!failed) setFailed(true);
      }}
      className={className}
    />
  );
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
  npcAvatarUrl = NPC_TEACHER_SPRITE,
  existingToken = null,
  previousPlayer = null,
  onCancelSwitch,
  onJoined,
}: KingdomGateProps) {
  const [displayName, setDisplayName] = useState('');
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>(
    previousPlayer?.avatarId ?? AVATAR_OPTIONS[0].id,
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [teacherActorFailed, setTeacherActorFailed] = useState(false);

  const containerRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const selectedAvatarRef = useRef<string>(selectedAvatarId);
  selectedAvatarRef.current = selectedAvatarId;

  useEffect(() => {
    setTeacherActorFailed(false);
  }, [npcAvatarUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let logicalW = Math.max(320, container.clientWidth || 960);
    let logicalH = Math.max(320, container.clientHeight || 620);

    const syncSize = () => {
      if (!canvas || !container) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      logicalW = Math.max(320, container.clientWidth || 960);
      logicalH = Math.max(320, container.clientHeight || 620);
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

  const useWorldTeacher =
    (!npcAvatarUrl || npcAvatarUrl === NPC_TEACHER_SPRITE) &&
    !teacherActorFailed;
  const teacherSrc = useWorldTeacher
    ? '/world/actors/teacher.png'
    : npcAvatarUrl || NPC_TEACHER_SPRITE;

  return (
    <section
      ref={containerRef}
      className="relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#7cc7f7] via-[#d6f1ff] to-[#dcfce7] px-3 pt-14 pb-3 sm:px-6 sm:pt-16 sm:pb-6"
    >
      {/* Calm flat-pastel Mario canvas background */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pixel-art pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Clean, compact white/cream card */}
      <div className="animate-scroll-rise relative z-10 max-h-full w-full max-w-md overflow-y-auto rounded-2xl border-2 border-sky-200 bg-white/95 p-5 shadow-[0_8px_0_rgba(14,165,233,0.18)] sm:p-6">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-0.5 text-xs font-extrabold text-sky-700">
            <Crown className="h-3.5 w-3.5 text-amber-500" strokeWidth={2.4} />
            <span>THCS Phước Tân</span>
          </span>
          <h1 className="mt-1.5 text-xl leading-tight font-extrabold text-slate-900 sm:text-2xl">
            {KINGDOM_TITLE}
          </h1>
        </div>

        {/* 1 short welcoming line with Cô Giáo avatar */}
        <div className="mt-3.5 flex items-center gap-3 rounded-xl border-2 border-sky-100 bg-[#fffdf8] px-3 py-2.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-amber-200 bg-amber-50 p-1">
            <img
              src={teacherSrc}
              onError={() => {
                if (!teacherActorFailed) setTeacherActorFailed(true);
              }}
              alt={npcName}
              className="pixel-art h-full w-full object-contain"
            />
          </div>
          <p className="text-xs leading-snug font-bold text-slate-700 sm:text-sm">
            Chào em! Nhập tên và chọn nhân vật để nhảy húc khối đáp án Tiếng Anh 6 nhé!
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="student-display-name"
              className="block text-xs font-extrabold text-slate-700 sm:text-sm"
            >
              Tên của em
            </label>
            <input
              id="student-display-name"
              type="text"
              value={displayName}
              maxLength={32}
              autoComplete="off"
              placeholder="Ví dụ: Minh Khôi 6A1"
              onChange={(e) => {
                setDisplayName(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              className="mt-1.5 h-11 w-full rounded-xl border-2 border-slate-200 bg-[#fffdf8] px-3.5 text-sm font-bold text-slate-900 placeholder:font-semibold placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-2 focus:ring-sky-200 focus:outline-none"
            />
          </div>

          <div>
            <p className="text-xs font-extrabold text-slate-700 sm:text-sm">
              Chọn nhân vật
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2">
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
                    className={`group flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 px-2 py-2 text-center transition select-none ${
                      isSelected
                        ? '-translate-y-0.5 border-emerald-500 bg-emerald-50 shadow-[0_3px_0_#059669]'
                        : 'border-slate-200 bg-white shadow-[0_3px_0_#cbd5e1] hover:border-sky-300 hover:bg-sky-50/50'
                    }`}
                  >
                    <ActorTokenSprite
                      actorId={avatar.id}
                      fallbackUrl={avatar.spriteUrl}
                      alt={avatar.nameVi}
                      className={`pixel-art h-11 w-11 object-contain transition-transform ${
                        isSelected ? 'scale-110' : 'group-hover:scale-105'
                      }`}
                    />
                    <span
                      className={`mt-1 text-[11px] leading-tight font-extrabold sm:text-xs ${
                        isSelected ? 'text-emerald-800' : 'text-slate-700'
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
            <p
              role="alert"
              className="rounded-xl border-2 border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700"
            >
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-emerald-600 bg-emerald-500 text-base font-extrabold text-white shadow-[0_4px_0_#059669] transition hover:bg-emerald-400 active:translate-y-[3px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Play className="h-5 w-5 shrink-0 fill-current" strokeWidth={2.3} />
            <span>
              {submitting ? 'Đang mở bản đồ...' : 'Vào bản đồ chọn ải'}
            </span>
          </button>

          {previousPlayer && onCancelSwitch && (
            <button
              type="button"
              onClick={() => {
                playClick();
                onCancelSwitch();
              }}
              className="flex h-10 w-full cursor-pointer items-center justify-center rounded-xl border-2 border-slate-200 bg-white text-xs font-extrabold text-slate-700 shadow-[0_3px_0_#cbd5e1] transition hover:bg-slate-50 active:translate-y-[2px] active:shadow-none"
            >
              Giữ nguyên {previousPlayer.displayName}
            </button>
          )}
        </form>
      </div>
    </section>
  );
}
