'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  DEFAULT_SESSION_NAME,
  KINGDOM_TITLE,
  getAvatarSpriteUrl,
} from '@/lib/constants';
import {
  SOUND_MUTE_EVENT,
  isSoundMuted,
  playClick,
  toggleSoundMuted,
} from '@/lib/sound-8bit';
import type { PlayerProfile } from '@/types/kingdom';
import { RoyalRankBadge } from '@/components/pixel/PixelFrame';

interface TopHudBarProps {
  sessionName?: string;
  player: PlayerProfile | null;
  inBattle?: boolean;
  onReturnMap?: () => void;
  onOpenRules: () => void;
  onSwitchKnight: () => void;
}

export function TopHudBar({
  sessionName = DEFAULT_SESSION_NAME,
  player,
  inBattle = false,
  onReturnMap,
  onOpenRules,
  onSwitchKnight,
}: TopHudBarProps) {
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setMuted(isSoundMuted());
    const onMuteChange = (event: Event) => {
      const custom = event as CustomEvent<boolean>;
      setMuted(Boolean(custom.detail));
    };
    window.addEventListener(SOUND_MUTE_EVENT, onMuteChange);
    return () => window.removeEventListener(SOUND_MUTE_EVENT, onMuteChange);
  }, []);

  const handleSoundToggle = () => {
    const nextMuted = toggleSoundMuted();
    setMuted(nextMuted);
  };

  return (
    <header className="sticky top-0 z-40 border-b-3 border-amber-400/50 bg-[#0b1021]/95 shadow-[0_6px_20px_rgba(0,0,0,0.55)] backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:px-5">
        {/* Left: Kingdom Crest & Classroom Session Pill */}
        <div className="flex flex-wrap items-center gap-2.5">
          {inBattle && onReturnMap ? (
            <button
              type="button"
              onClick={() => {
                playClick();
                onReturnMap();
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border-2 border-amber-400/70 bg-amber-500/15 px-3 py-1.5 text-left transition hover:bg-amber-500/25"
              title="Quay về Bản Đồ Vương Quốc"
            >
              <span className="text-xl" aria-hidden="true">
                🏰
              </span>
              <span className="font-heading text-base font-extrabold tracking-wide text-amber-200 sm:text-lg">
                {KINGDOM_TITLE}
              </span>
            </button>
          ) : (
            <div className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border-2 border-amber-400/60 bg-[#141c36] px-3 py-1.5">
              <span className="text-xl" aria-hidden="true">
                🏰
              </span>
              <span className="font-heading text-base font-extrabold tracking-wide text-amber-200 sm:text-lg">
                {KINGDOM_TITLE}
              </span>
            </div>
          )}

          <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200 sm:text-sm">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            <span>{sessionName}</span>
          </span>
        </div>

        {/* Center/Right: Active Student Knight Profile */}
        {player && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-indigo-400/50 bg-[#151d38] px-3 py-1.5">
            <img
              src={player.avatarUrl || getAvatarSpriteUrl(player.avatarId)}
              alt={player.displayName}
              className="pixel-art h-10 w-10 rounded-lg border-2 border-amber-300/80 bg-[#0d1226] object-contain p-0.5"
            />
            <div className="flex flex-col">
              <div className="flex flex-wrap items-center gap-2">
                <span className="max-w-[140px] truncate text-sm font-extrabold text-white sm:max-w-[200px] sm:text-base">
                  {player.displayName}
                </span>
                <RoyalRankBadge
                  rank={player.rank}
                  position={player.position}
                  size="sm"
                />
              </div>
              <div className="flex items-center gap-3 font-heading text-xs font-bold text-amber-300 sm:text-sm">
                <span>⭐ {player.totalScore.toLocaleString('vi-VN')} điểm</span>
                <span className="text-slate-400">•</span>
                <span className="text-sky-300">
                  🗺️ {player.stagesCleared} ải đã qua
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Right: Utility & Navigation Controls (all >= 44x44px touch targets) */}
        <nav
          aria-label="Điều hướng Vương Quốc"
          className="flex flex-wrap items-center gap-1.5 sm:gap-2"
        >
          <button
            type="button"
            onClick={handleSoundToggle}
            aria-label={muted ? 'Bật âm thanh 8-bit' : 'Tắt âm thanh 8-bit'}
            title={muted ? 'Đang tắt tiếng — Bấm để bật' : 'Đang bật âm thanh 8-bit'}
            className="pixel-arcade-btn inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-lg border-2 border-slate-500 bg-slate-800 px-2.5 text-lg text-slate-100 hover:border-amber-300"
          >
            {muted ? '🔇' : '🔊'}
          </button>

          <button
            type="button"
            onClick={() => {
              playClick();
              onOpenRules();
            }}
            className="pixel-arcade-btn inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border-2 border-sky-400/70 bg-sky-900/60 px-3 py-1.5 text-sm font-bold text-sky-100 hover:bg-sky-800/75"
          >
            <span aria-hidden="true">❓</span>
            <span>Luật chơi</span>
          </button>

          <Link
            href="/leaderboard"
            onClick={() => playClick()}
            className="pixel-arcade-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border-2 border-amber-300 bg-gradient-to-b from-amber-400 to-amber-600 px-3 py-1.5 text-sm font-extrabold text-slate-950"
          >
            <span aria-hidden="true">🏆</span>
            <span>Bảng Phong Thần</span>
          </Link>

          <Link
            href="/teacher"
            onClick={() => playClick()}
            className="pixel-arcade-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border-2 border-purple-400/75 bg-purple-900/60 px-3 py-1.5 text-sm font-bold text-purple-100 hover:bg-purple-800/75"
          >
            <span aria-hidden="true">👩‍🏫</span>
            <span>Giáo Viên</span>
          </Link>

          {player && (
            <button
              type="button"
              onClick={() => {
                playClick();
                onSwitchKnight();
              }}
              className="pixel-arcade-btn inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border-2 border-rose-400/60 bg-rose-950/70 px-3 py-1.5 text-sm font-bold text-rose-200 hover:bg-rose-900/80"
              title="Đổi tên hoặc chọn hiệp sĩ khác"
            >
              <span aria-hidden="true">🛡️</span>
              <span>Đổi hiệp sĩ</span>
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
