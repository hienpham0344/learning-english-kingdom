'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Crown, Shield, Swords } from 'lucide-react';
import { BrassCornerPins } from '@/components/pixel/PixelFrame';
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
      draggable={false}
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
  npcGreeting,
  npcAvatarUrl = NPC_TEACHER_SPRITE,
  existingToken = null,
  previousPlayer = null,
  onCancelSwitch,
  onJoined,
}: KingdomGateProps) {
  const [displayName, setDisplayName] = useState(
    previousPlayer?.displayName ?? '',
  );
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
      setErrorMsg('Vui lòng nhập tên Hiệp Sĩ của em (ít nhất 2 ký tự).');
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

  const selectedAvatar =
    AVATAR_OPTIONS.find((item) => item.id === selectedAvatarId) ??
    AVATAR_OPTIONS[0];

  return (
    <section
      ref={containerRef}
      className="relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-[#5fa8e8] px-3 pt-14 pb-3 sm:px-6 sm:pt-16 sm:pb-5"
    >
      {/* Live 16-bit Pixel Demo World Canvas Background */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pixel-art pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* 16-bit RPG Hero Guild Gate Window */}
      <div className="rpg-parchment animate-scroll-rise relative z-10 max-h-full w-full max-w-lg overflow-y-auto p-3.5 sm:p-5">
        <BrassCornerPins />

        {/* Carved Dark-Wood Royal Crest Header */}
        <div className="rpg-wood-slim relative px-3.5 py-2.5 text-center">
          <div className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#1b120c] bg-[#fbbf24] px-2.5 py-0.5 font-heading text-[11px] font-extrabold tracking-wider text-[#1b120c] uppercase shadow-[inset_1px_1px_0_#fef08a]">
            <Crown className="h-3.5 w-3.5 text-[#78350f]" strokeWidth={2.5} />
            <span>Cổng Hội Hiệp Sĩ · THCS Phước Tân</span>
          </div>
          <h1 className="mt-1.5 font-heading text-lg leading-tight font-extrabold text-[#fff8e7] sm:text-xl">
            {KINGDOM_TITLE}
          </h1>
        </div>

        {/* Guild Greeting + Live Stepped-Pixel Hero Pedestal */}
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_148px]">
          {/* Teacher NPC Scroll Greeting */}
          <div className="flex items-center gap-2.5 rounded-[2px] border-2 border-[#1b120c] bg-[#fffdf5] p-2.5 shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#e2cca8]">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[2px] border-2 border-[#1b120c] bg-[#fef3c7] p-1 shadow-[inset_1px_1px_0_#ffffff]">
              <img
                src={teacherSrc}
                onError={() => {
                  if (!teacherActorFailed) setTeacherActorFailed(true);
                }}
                alt={npcName}
                draggable={false}
                className="pixel-art h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="font-heading text-xs font-extrabold text-[#92400e]">
                {npcName}
              </p>
              <p className="mt-0.5 text-xs leading-snug font-bold text-[#2c1810]">
                {npcGreeting ||
                  'Chào Hiệp Sĩ nhí! Ghi danh và chọn chiến binh để chinh phục Tiếng Anh 6 nhé!'}
              </p>
            </div>
          </div>

          {/* Live Selected Knight Pedestal Preview */}
          <div className="rpg-wood-slim flex items-center justify-between gap-2 px-3 py-2 sm:flex-col sm:justify-center sm:py-2.5">
            <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#1b120c] bg-[#10b981] px-2 py-0.5 font-pixel text-sm leading-none tracking-wider text-white uppercase">
              ★ ĐANG CHỌN
            </span>
            <div className="relative flex flex-col items-center">
              <ActorTokenSprite
                actorId={selectedAvatar.id}
                fallbackUrl={selectedAvatar.spriteUrl}
                alt={selectedAvatar.nameVi}
                className="pixel-art animate-pixel-bob h-12 w-12 object-contain sm:h-14 sm:w-14"
              />
              {/* 16-bit Pixel Stone Plinth */}
              <div
                aria-hidden="true"
                className="-mt-1 h-2 w-12 rounded-[1px] border border-[#1b120c] bg-[#94a3b8] shadow-[inset_0_1px_0_#e2e8f0]"
              />
            </div>
            <span className="truncate font-heading text-xs font-extrabold text-[#fef08a]">
              {cleanClassName(selectedAvatar.nameVi)}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-3.5 space-y-3">
          {/* Carved Pixel Nameplate Input */}
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="student-display-name"
                className="flex items-center gap-1.5 font-heading text-xs font-extrabold text-[#2c1810] uppercase sm:text-sm"
              >
                <Shield className="h-3.5 w-3.5 text-[#b45309]" strokeWidth={2.5} />
                <span>Bảng Tên Hiệp Sĩ</span>
              </label>
              <span className="font-pixel text-base leading-none text-[#78472a]">
                {displayName.trim().length}/32
              </span>
            </div>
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
              className="pixel-carved-well mt-1.5 h-11 w-full px-3.5 font-sans text-sm font-extrabold text-[#1b120c] placeholder:font-semibold placeholder:text-[#8c6b48] focus:bg-[#fffdf7] focus:outline-3 focus:outline-offset-1 focus:outline-[#f59e0b]"
            />
          </div>

          {/* 6 Knight Avatar Cards with Stepped Pixel Frames & Gold Cursor */}
          <div>
            <div className="flex items-center justify-between">
              <p className="font-heading text-xs font-extrabold text-[#2c1810] uppercase sm:text-sm">
                Chọn Chiến Binh Hoàng Gia
              </p>
              <span className="font-pixel text-base leading-none text-[#92400e]">
                6 HIỆP SĨ
              </span>
            </div>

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
                    className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-[2px] border-2 border-[#1b120c] px-2 pt-3 pb-2 text-center select-none focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-[#f59e0b] ${
                      isSelected
                        ? '-translate-y-[2px] bg-[#fffbeb] shadow-[inset_2px_2px_0_#fef08a,inset_-2px_-2px_0_#d97706,0_4px_0_#1b120c]'
                        : 'bg-[#f4e5c9] shadow-[inset_2px_2px_0_#fffdf7,inset_-2px_-2px_0_#cbb084,0_3px_0_#1b120c] hover:bg-[#fff8e7]'
                    }`}
                  >
                    {/* Crisp Gold Selection Cursor / Badge */}
                    {isSelected && (
                      <span className="absolute -top-2 right-1 inline-flex items-center gap-0.5 rounded-[2px] border border-[#1b120c] bg-[#fbbf24] px-1.5 py-0.5 font-pixel text-xs leading-none font-bold text-[#1b120c] shadow-[0_2px_0_#1b120c]">
                        <span aria-hidden="true" className="animate-pixel-cursor inline-block">
                          ▶
                        </span>
                        <span>CHỌN</span>
                      </span>
                    )}

                    <ActorTokenSprite
                      actorId={avatar.id}
                      fallbackUrl={avatar.spriteUrl}
                      alt={avatar.nameVi}
                      className={`pixel-art h-11 w-11 object-contain sm:h-12 sm:w-12 ${
                        isSelected ? 'animate-pixel-bob' : ''
                      }`}
                    />
                    <span
                      className={`mt-1.5 font-heading text-[11px] leading-tight font-extrabold sm:text-xs ${
                        isSelected ? 'text-[#92400e]' : 'text-[#2c1810]'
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
              className="pixel-frame-crimson px-3 py-2 text-xs font-extrabold text-[#881337]"
            >
              {errorMsg}
            </p>
          )}

          {/* Juicy 3D Arcade CTA Button */}
          <button
            type="submit"
            disabled={submitting}
            className="rpg-btn-gold pixel-arcade-btn flex h-12 w-full cursor-pointer items-center justify-center gap-2 font-heading text-base font-extrabold tracking-wide uppercase disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Swords className="h-5 w-5 shrink-0 text-[#78350f]" strokeWidth={2.5} />
            <span>
              {submitting ? 'Đang Mở Cổng Vương Quốc...' : 'Bước Vào Vương Quốc'}
            </span>
          </button>

          {previousPlayer && onCancelSwitch && (
            <button
              type="button"
              onClick={() => {
                playClick();
                onCancelSwitch();
              }}
              className="rpg-btn-tile pixel-arcade-btn flex h-10 w-full cursor-pointer items-center justify-center font-heading text-xs font-extrabold"
            >
              Giữ nguyên Hiệp Sĩ {previousPlayer.displayName}
            </button>
          )}
        </form>
      </div>
    </section>
  );
}
