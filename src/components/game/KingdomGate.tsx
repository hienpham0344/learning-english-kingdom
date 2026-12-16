'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Swords } from 'lucide-react';
import { RoyalCrest } from '@/components/game/TopHudBar';
import { TeacherGreeting } from '@/components/npc/TeacherNpcDialog';
import { PixelButton, PixelField, PixelFrame, PixelInput } from '@/components/pixel/PixelFrame';
import {
  AVATAR_OPTIONS,
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
} from '@/lib/constants';
import { renderTitleBackgroundPreview } from '@/lib/platformer';
import { playClick, playComboUp } from '@/lib/audio/sound-8bit';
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

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const selectedAvatarRef = useRef<string>(selectedAvatarId);
  selectedAvatarRef.current = selectedAvatarId;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const start = performance.now();
    const draw = () => {
      const time = reducedMotion.matches ? 0 : (performance.now() - start) / 1000;
      renderTitleBackgroundPreview(
        ctx,
        time,
        selectedAvatarRef.current,
        canvas.width,
        canvas.height,
      );
    };
    const resize = () => {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
      ctx.imageSmoothingEnabled = false;
      draw();
    };

    resize();
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (observer) observer.observe(canvas);
    else window.addEventListener('resize', resize);

    // Clouds advance one pixel step every half second. The rest of the scene is still.
    const timer = window.setInterval(() => {
      if (!reducedMotion.matches && !document.hidden) draw();
    }, 500);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      window.clearInterval(timer);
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
        throw new Error(data.error || 'Không thể kết nối máy chủ. Em hãy thử lại.');
      }

      persistPlayerLocally(data.player);
      playComboUp();
      onJoined(data.player);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Có lỗi kết nối mạng, vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pixel-art pointer-events-none fixed inset-0 h-full w-full"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[#120904]/55 bg-[radial-gradient(ellipse_at_center,transparent_45%,#12090455)]"
      />

      <PixelFrame variant="parchment" className="relative mx-auto w-full max-w-xl p-4">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <RoyalCrest />
            <h1 className="font-heading text-xl leading-[1.35] font-bold sm:text-2xl">
              {onCancelSwitch ? 'Đổi Hiệp Sĩ' : 'Cổng Hội Hiệp Sĩ'}
            </h1>
            <span aria-hidden="true" className="h-1 flex-1 border-y border-[#c8a064]" />
            {onCancelSwitch && (
              <PixelButton variant="wood" size="sm" onClick={onCancelSwitch}>
                Hủy đổi
              </PixelButton>
            )}
          </div>

          <TeacherGreeting npcName={npcName} npcSpriteUrl={npcAvatarUrl}>
            <p className="line-clamp-2 text-sm leading-[1.4]" title={npcGreeting}>
              {npcGreeting ||
                'Chào Hiệp Sĩ nhí! Ghi tên và chọn nhân vật để cùng cô chinh phục Tiếng Anh 6 nhé!'}
            </p>
          </TeacherGreeting>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <PixelField
            htmlFor="student-display-name"
            label="Tên Hiệp Sĩ"
            error={errorMsg}
            badge={
              <span className="text-sm leading-[1.4] text-[#78472a] tabular-nums">
                {displayName.trim().length}/32
              </span>
            }
          >
            <PixelInput
              id="student-display-name"
              type="text"
              value={displayName}
              maxLength={32}
              autoComplete="off"
              placeholder="Ví dụ: Minh Khôi 6A1"
              hasError={Boolean(errorMsg)}
              onChange={(e) => {
                setDisplayName(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              className="min-h-12 text-base! font-bold placeholder:font-normal"
            />
          </PixelField>

          <fieldset className="min-w-0">
            <legend className="mb-2 font-heading text-sm leading-[1.35] font-bold">
              Chọn chiến binh
            </legend>
            <div className="grid auto-rows-fr grid-cols-3 gap-2.5 sm:gap-3">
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
                    className={`relative flex min-w-0 cursor-pointer flex-col items-center gap-1 rounded-[2px] border-2 px-1 py-2 text-center select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#92400e] active:translate-y-0.5 ${
                      isSelected
                        ? 'border-[#78400d] bg-[#ffedaa] shadow-[inset_0_0_0_3px_#fbbf24,inset_0_0_0_5px_#fff6c7,0_2px_0_#78400d]'
                        : 'border-[#58381e] bg-[#f4e5c9] shadow-[inset_2px_2px_0_#fffdf7,inset_-2px_-2px_0_#cbb084,0_2px_0_#58381e] hover:bg-[#fffbeb]'
                    }`}
                  >
                    {isSelected && (
                      <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-[2px] border-2 border-[#472817] bg-[#fbbf24]">
                        <Check
                          className="size-3.5"
                          strokeWidth={3.5}
                          aria-hidden="true"
                        />
                      </span>
                    )}
                    <ActorTokenSprite
                      actorId={avatar.id}
                      fallbackUrl={avatar.spriteUrl}
                      alt=""
                      className="pixel-art size-12 object-contain sm:size-16"
                    />
                    <span className="my-auto font-heading text-[13px] leading-[1.35] font-bold text-balance sm:text-sm">
                      {cleanClassName(avatar.nameVi)}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <PixelButton
            type="submit"
            variant="gold"
            size="xl"
            className="w-full"
            disabled={submitting}
            silent
          >
            <Swords className="size-5 shrink-0" aria-hidden="true" />
            {submitting ? 'Đang mở cổng…' : 'Bước Vào Vương Quốc'}
          </PixelButton>
        </form>
      </PixelFrame>
    </>
  );
}
