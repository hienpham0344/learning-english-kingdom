'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Swords } from 'lucide-react';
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
import { BrassCornerPins } from '@/components/pixel/PixelFrame';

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
      setErrorMsg('Vui lòng nhập tên hiệp sĩ của em (ít nhất 2 ký tự).');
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
      className="relative flex h-dvh w-screen items-center justify-center overflow-hidden px-3 pt-14 pb-3 sm:px-6 sm:pt-16 sm:pb-6"
    >
      {/* Full-bleed 100vw x 100dvh 5-layer living parallax pixel world */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pixel-art pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Light sunlit edge vignette so castle & sky stay bright and vivid */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(28,15,6,0.03)_0%,rgba(28,15,6,0.28)_100%)]" />

      {/* Center floating Carved Wood & Warm Parchment Royal Invitation Scroll */}
      <div className="animate-scroll-rise relative z-10 flex max-h-full w-full max-w-lg flex-col">
        {/* Embossed Carved Walnut-Oak Ribbon Banner at Top */}
        <div className="rpg-wood relative z-20 mx-auto -mb-3.5 w-[92%] shrink-0 rounded-2xl px-4 py-2.5 text-center">
          <BrassCornerPins />
          <p className="text-[11px] font-extrabold tracking-wider text-[#fcd34d] uppercase">
            {SCHOOL_NAME}
          </p>
          <h1 className="mt-0.5 text-lg leading-tight font-extrabold text-[#fffbeb] sm:text-2xl">
            {KINGDOM_TITLE}
          </h1>
        </div>

        {/* Warm Cream Adventure Parchment Scroll */}
        <div className="rpg-parchment overflow-y-auto rounded-2xl px-4 pt-6 pb-4 sm:px-6 sm:pt-7 sm:pb-5">
          <BrassCornerPins />

          {/* Warm Cô Giáo Portrait Medallion + Speech Ribbon */}
          <div className="flex items-center gap-3 rounded-xl border-2 border-[#d9be91] bg-[#fffaf0]/90 p-2.5 shadow-[inset_0_1px_0_#ffffff]">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-[#854d0e] bg-gradient-to-b from-[#fef3c7] to-[#fde68a] p-1 shadow-[0_3px_0_#713f12]">
              <img
                src={teacherSrc}
                onError={() => {
                  if (!teacherActorFailed) setTeacherActorFailed(true);
                }}
                alt={npcName}
                className="pixel-art h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold text-[#9a3412]">{npcName}</p>
              <p className="mt-0.5 line-clamp-2 text-xs leading-snug font-semibold text-[#4a2e16] sm:text-[13px]">
                {npcGreeting}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label
                htmlFor="student-display-name"
                className="block text-xs font-extrabold text-[#2d190b] sm:text-sm"
              >
                Tên hiệp sĩ của em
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
                className="mt-1.5 h-11 w-full rounded-xl border-2 border-[#cbb084] bg-[#fffaf0] px-3.5 text-sm font-bold text-[#2d190b] shadow-[inset_0_2px_4px_rgba(74,42,18,0.14)] placeholder:font-semibold placeholder:text-[#9c7c52] focus:border-[#d97706] focus:ring-2 focus:ring-[#f59e0b]/35 focus:outline-none"
              />
            </div>

            <div>
              <p className="text-xs font-extrabold text-[#2d190b] sm:text-sm">
                Chọn hiệp sĩ đồng hành
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2.5">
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
                      className={`group flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 px-2 py-2 text-center transition-all select-none ${
                        isSelected
                          ? '-translate-y-0.5 border-[#d97706] bg-gradient-to-b from-[#fffbeb] via-[#fef3c7] to-[#fde68a] ring-2 ring-[#fbbf24]/70 shadow-[0_5px_0_#b45309,0_10px_18px_rgba(180,83,9,0.22)]'
                          : 'border-[#cbb084] bg-[#fffdf7] shadow-[0_3px_0_#b59668] hover:-translate-y-0.5 hover:border-[#d97706] hover:bg-[#fffbeb]'
                      }`}
                    >
                      <div className="relative flex flex-col items-center">
                        <ActorTokenSprite
                          actorId={avatar.id}
                          fallbackUrl={avatar.spriteUrl}
                          alt={avatar.nameVi}
                          className={`pixel-art h-11 w-11 object-contain transition-transform ${
                            isSelected
                              ? 'scale-110'
                              : 'group-hover:scale-105'
                          }`}
                        />
                        {/* Mini grassy plinth under Knight's boots */}
                        <span
                          aria-hidden="true"
                          className="-mt-1 h-2 w-11 rounded-full border border-[#14532d] bg-gradient-to-b from-[#4ade80] via-[#22c55e] to-[#15803d] shadow-[0_1.5px_0_#3a200e]"
                        />
                      </div>

                      <span
                        className={`mt-1.5 text-[11px] leading-tight font-extrabold sm:text-xs ${
                          isSelected ? 'text-[#78350f]' : 'text-[#3d2310]'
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
                className="rounded-lg border border-[#be123c]/40 bg-[#fff1f2] px-3 py-1.5 text-xs font-bold text-[#9f1239]"
              >
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="rpg-btn-emerald mt-1 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-base font-extrabold tracking-wide disabled:cursor-not-allowed disabled:opacity-55"
            >
              <Swords className="h-5 w-5 shrink-0 text-[#fef08a]" strokeWidth={2.3} />
              <span>
                {submitting ? 'Đang tiến vào làng...' : 'Bắt đầu phiêu lưu'}
              </span>
            </button>

            {previousPlayer && onCancelSwitch && (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  onCancelSwitch();
                }}
                className="w-full cursor-pointer pt-0.5 text-center text-xs font-extrabold text-[#6b4c30] underline decoration-[#cbb084] underline-offset-4 transition-colors hover:text-[#2d190b]"
              >
                Tiếp tục với hiệp sĩ {previousPlayer.displayName}
              </button>
            )}
          </form>
        </div>
      </div>
    </section>
  );
}
