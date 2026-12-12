'use client';

import React, { useState } from 'react';
import {
  AVATAR_OPTIONS,
  DEFAULT_NPC_GREETING,
  DEFAULT_NPC_NAME,
  KINGDOM_BANNER_SPRITE,
  KINGDOM_TITLE,
  NPC_TEACHER_SPRITE,
  SCHOOL_NAME,
} from '@/lib/constants';
import { playClick, playComboUp } from '@/lib/sound-8bit';
import type { PlayerProfile } from '@/types/kingdom';
import { PixelButton, PixelFrame } from '@/components/pixel/PixelFrame';
import { NpcSpeechBox } from '@/components/npc/TeacherNpcDialog';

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      setErrorMsg('Em hãy nhập tên của mình (ít nhất 2 ký tự) trước khi vào Vương Quốc nhé!');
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
    <section className="mx-auto w-full max-w-4xl px-3 py-6 sm:px-6 sm:py-8">
      {/* 16-Bit Kingdom Hero Banner */}
      <PixelFrame variant="gold" className="overflow-hidden p-2 sm:p-3">
        <div className="relative overflow-hidden rounded-lg border-2 border-amber-300/60 bg-[#0d1226]">
          <img
            src={KINGDOM_BANNER_SPRITE}
            alt={KINGDOM_TITLE}
            className="pixel-art h-44 w-full object-cover sm:h-60 md:h-68"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b0f22] via-[#0b0f22]/40 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4 text-center sm:p-6">
            <span className="inline-block rounded-md border border-amber-300/70 bg-slate-950/80 px-3 py-0.5 font-pixel text-lg tracking-widest text-amber-300 uppercase">
              🏫 {SCHOOL_NAME}
            </span>
            <h1 className="mt-1.5 text-2xl font-extrabold text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.95)] sm:text-4xl">
              🏰 {KINGDOM_TITLE}
            </h1>
            <p className="mt-1 text-base font-bold text-amber-200 drop-shadow sm:text-lg">
              Đấu Trường RPG 16-Bit Chinh Phục Tiếng Anh Lớp 6
            </p>
          </div>
        </div>
      </PixelFrame>

      {/* Welcoming NPC Cô Giáo Dialogue */}
      <div className="mt-5">
        <NpcSpeechBox
          npcName={npcName}
          npcSpriteUrl={npcAvatarUrl}
          badgeText="Cô Giáo"
        >
          <p>&ldquo;{npcGreeting}&rdquo;</p>
        </NpcSpeechBox>
      </div>

      {/* 1-Tap Grade-6 Knight Registration Card */}
      <PixelFrame variant="royal" className="mt-5 p-5 sm:p-7">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-extrabold text-amber-300 sm:text-2xl">
                🛡️ Ghi Danh Hiệp Sĩ Lớp 6
              </h2>
              <p className="mt-0.5 text-base font-semibold text-slate-300">
                Chỉ cần nhập tên và chọn Hiệp Sĩ yêu thích — không cần mật khẩu!
              </p>
            </div>

            {previousPlayer && onCancelSwitch && (
              <PixelButton
                variant="slate"
                size="sm"
                onClick={onCancelSwitch}
              >
                ◀ Giữ hiệp sĩ {previousPlayer.displayName}
              </PixelButton>
            )}
          </div>

          {/* Step 1: Student Name */}
          <div>
            <label
              htmlFor="student-display-name"
              className="block text-lg font-extrabold text-white"
            >
              1. Nhập tên của em (kèm lớp nếu thích):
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
              className="mt-2 min-h-[54px] w-full rounded-xl border-3 border-indigo-400/70 bg-[#0b1022] px-4 py-3 text-xl font-extrabold text-white placeholder:font-semibold placeholder:text-slate-500 focus:border-amber-300 focus:ring-2 focus:ring-amber-300/40 focus:outline-none"
            />
          </div>

          {/* Step 2: Choose 1 of 6 Glowing Pixel Knights */}
          <div>
            <p className="text-lg font-extrabold text-white">
              2. Chọn Hiệp Sĩ Đại Diện Của Em:
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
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
                    className={`group relative flex min-h-[136px] cursor-pointer flex-col items-center justify-center rounded-xl border-3 p-3 text-center transition-all ${
                      isSelected
                        ? 'border-amber-300 bg-gradient-to-b from-amber-500/25 to-indigo-900/70 shadow-[0_0_22px_rgba(251,191,36,0.4)]'
                        : 'border-indigo-500/40 bg-[#101730] hover:border-indigo-300 hover:bg-[#162042]'
                    }`}
                  >
                    {isSelected && (
                      <span className="absolute top-2 right-2 rounded-md bg-amber-400 px-2 py-0.5 font-pixel text-sm font-bold text-slate-950">
                        ✓ ĐÃ CHỌN
                      </span>
                    )}
                    <div
                      className={`rounded-xl border-2 p-2 transition ${
                        isSelected
                          ? 'border-amber-300 bg-[#0b1024]'
                          : 'border-slate-700 bg-[#0b1020] group-hover:border-indigo-400'
                      }`}
                    >
                      <img
                        src={avatar.spriteUrl}
                        alt={avatar.nameVi}
                        className={`pixel-art h-16 w-16 object-contain sm:h-20 sm:w-20 ${
                          isSelected ? 'animate-rpg-float' : ''
                        }`}
                      />
                    </div>
                    <span
                      className={`mt-2 text-base font-extrabold ${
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
              className="rounded-xl border-2 border-rose-400 bg-rose-950/80 px-4 py-3 text-base font-bold text-rose-100"
            >
              ⚠️ {errorMsg}
            </div>
          )}

          {/* Giant Green Pixel CTA */}
          <div className="pt-1">
            <PixelButton
              type="submit"
              variant="emerald"
              size="xl"
              disabled={submitting}
              className="w-full text-xl sm:text-2xl"
            >
              {submitting
                ? '⏳ ĐANG MỞ CỔNG VƯƠNG QUỐC...'
                : '⚔️ BƯỚC VÀO VƯƠNG QUỐC!'}
            </PixelButton>
          </div>
        </form>
      </PixelFrame>
    </section>
  );
}
