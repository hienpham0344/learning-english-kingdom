'use client';

import React, { useEffect, useRef, useState } from 'react';
import { EnterKingdomAction } from '@/components/game/gate/EnterKingdomAction';
import { GuideNPC } from '@/components/game/gate/GuideNPC';
import { KingdomEntranceScene } from '@/components/game/gate/KingdomEntranceScene';
import { KnightIdentityControl } from '@/components/game/gate/KnightIdentityControl';
import { WarriorFormation } from '@/components/game/gate/WarriorFormation';
import {
  AVATAR_OPTIONS,
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
} from '@/lib/constants';
import { playClick, playComboUp } from '@/lib/audio/sound-8bit';
import type { PlayerProfile } from '@/types/kingdom';

export const PLAYER_TOKEN_STORAGE_KEY = 'pt_player_token';
export const PLAYER_ID_STORAGE_KEY = 'pt_player_id';
export const PLAYER_PROFILE_STORAGE_KEY = 'pt_player_profile';
export const PLAYER_TOKENS_BY_SESSION_KEY = 'pt_player_tokens_by_session';

export function getStoredTokenForSession(sessionId: string): string | null {
  if (typeof window === 'undefined' || !sessionId) return null;
  try {
    const raw = window.localStorage.getItem(PLAYER_TOKENS_BY_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const token = parsed?.[sessionId];
    return typeof token === 'string' && token.trim() ? token : null;
  } catch {
    return null;
  }
}

export function persistPlayerLocally(player: PlayerProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLAYER_TOKEN_STORAGE_KEY, player.playerToken);
    window.localStorage.setItem(PLAYER_ID_STORAGE_KEY, player.id);
    window.localStorage.setItem(
      PLAYER_PROFILE_STORAGE_KEY,
      JSON.stringify(player),
    );
    if (player.sessionId) {
      let map: Record<string, string> = {};
      try {
        const raw = window.localStorage.getItem(PLAYER_TOKENS_BY_SESSION_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          if (parsed && typeof parsed === 'object') {
            for (const [key, val] of Object.entries(parsed)) {
              if (typeof val === 'string') map[key] = val;
            }
          }
        }
      } catch {
        map = {};
      }
      map[player.sessionId] = player.playerToken;
      window.localStorage.setItem(PLAYER_TOKENS_BY_SESSION_KEY, JSON.stringify(map));
    }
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

/**
 * Full-screen "Assemble Your Hero" RPG opening scene.
 * Wraps both the courtyard background and interactive layers inside a unified
 * isolated stage covering the full playable area beneath the navigation HUD.
 */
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
  const [entering, setEntering] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const enteringTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (enteringTimerRef.current !== null) {
        window.clearTimeout(enteringTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const handleSelectAvatar = (avatarId: string) => {
    playClick();
    setSelectedAvatarId(avatarId);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || entering) return;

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

      if (!mountedRef.current) return;
      if (!response.ok || !data.player) {
        throw new Error(data.error || 'Không thể kết nối máy chủ. Em hãy thử lại.');
      }

      playComboUp();

      if (reducedMotion) {
        persistPlayerLocally(data.player);
        onJoined(data.player);
      } else {
        setEntering(true);
        const joinedPlayer = data.player;
        if (enteringTimerRef.current !== null) {
          window.clearTimeout(enteringTimerRef.current);
        }
        enteringTimerRef.current = window.setTimeout(() => {
          enteringTimerRef.current = null;
          if (!mountedRef.current) return;
          persistPlayerLocally(joinedPlayer);
          onJoined(joinedPlayer);
        }, 320);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorMsg(
        err instanceof Error ? err.message : 'Có lỗi kết nối mạng, vui lòng thử lại.',
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="relative isolate flex min-h-[calc(100dvh-3.375rem)] w-full max-w-full min-w-0 flex-1 flex-col overflow-hidden bg-[#141B2D]">
      <KingdomEntranceScene reducedMotion={reducedMotion} entering={entering} />

      <div
        className={`relative z-10 mx-auto flex w-full max-w-[78rem] min-w-0 flex-1 flex-col justify-between px-3 pt-3 pb-4 transition-opacity duration-300 sm:px-5 sm:pt-4 sm:pb-3 ${
          entering && !reducedMotion ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        {/* Top Region: Centered RPG Scene Heading integrated with the castle skyline */}
        <div className="relative z-20 flex flex-col items-center text-center">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="hidden h-[2px] w-12 bg-gradient-to-r from-transparent to-[#D8B66E]/85 sm:block"
            />
            <h1 className="font-heading text-[30px] leading-tight font-bold tracking-wide text-[#F4EFE6] drop-shadow-[0_3px_10px_rgba(6,10,20,0.95)] sm:text-[36px] lg:text-[42px]">
              {onCancelSwitch ? 'Đổi Chiến Binh' : 'Chọn chiến binh'}
            </h1>
            <span
              aria-hidden="true"
              className="hidden h-[2px] w-12 bg-gradient-to-l from-transparent to-[#D8B66E]/85 sm:block"
            />
          </div>

          {onCancelSwitch && (
            <button
              type="button"
              disabled={submitting || entering}
              onClick={() => {
                if (!submitting && !entering) onCancelSwitch();
              }}
              className="royal-hud-btn mt-1.5 cursor-pointer rounded-[2px] px-3 py-1 font-heading text-xs font-semibold text-[#F4EFE6] disabled:pointer-events-none disabled:opacity-50"
            >
              Hủy đổi
            </button>
          )}
        </div>

        {/* Central Courtyard Stage: 6 Warriors in Curved Formation + Cô Giáo Dẫn Đường */}
        <div className="relative flex w-full flex-1 flex-col justify-end pt-2">
          {/* Mobile & Tablet NPC dialogue compactly placed above formation to prevent overlapping warriors */}
          <div className="mb-2 flex w-full justify-center lg:hidden">
            <GuideNPC
              npcName={npcName}
              npcGreeting={npcGreeting}
              npcAvatarUrl={npcAvatarUrl}
            />
          </div>

          <WarriorFormation
            selectedAvatarId={selectedAvatarId}
            playerNamePreview={displayName}
            reducedMotion={reducedMotion}
            onSelectAvatar={handleSelectAvatar}
          />

          {/* Desktop GuideNPC standing directly on the right courtyard flank */}
          <div className="pointer-events-auto hidden lg:block lg:absolute lg:right-4 lg:bottom-6 z-[25]">
            <GuideNPC
              npcName={npcName}
              npcGreeting={npcGreeting}
              npcAvatarUrl={npcAvatarUrl}
            />
          </div>
        </div>

        {/* Bottom Region: Compact Player Identity Input + Ceremonial Primary Action */}
        <form
          onSubmit={handleSubmit}
          className="relative z-30 mx-auto flex w-full max-w-[38rem] flex-col items-stretch justify-center gap-3 pt-2 sm:grid sm:grid-cols-[minmax(0,19rem)_auto] sm:grid-rows-[auto_auto_minmax(1.875rem,auto)] sm:justify-center sm:gap-x-3.5 sm:gap-y-0 md:grid-cols-[minmax(0,21rem)_auto]"
        >
          <KnightIdentityControl
            value={displayName}
            error={errorMsg}
            disabled={submitting || entering}
            onChange={(nextValue) => {
              setDisplayName(nextValue);
              if (errorMsg) setErrorMsg(null);
            }}
          />

          <EnterKingdomAction submitting={submitting} entering={entering} />
        </form>
      </div>
    </div>
  );
}
