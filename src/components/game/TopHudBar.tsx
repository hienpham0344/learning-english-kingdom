'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, HelpCircle, Volume2, VolumeX } from 'lucide-react';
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
    <header className="sticky top-0 z-40 h-12 border-b border-slate-800 bg-[#0d121d]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-3 px-3 sm:px-5">
        {/* Left: Back to village or clean Kingdom title */}
        <div className="flex min-w-0 items-center gap-2.5">
          {inBattle && onReturnMap ? (
            <button
              type="button"
              onClick={() => {
                playClick();
                onReturnMap();
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-slate-300 transition-colors hover:text-white"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={2} />
              <span>Về làng</span>
            </button>
          ) : (
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-sm font-semibold text-slate-100">
                {KINGDOM_TITLE}
              </span>
              <span
                className="hidden h-1 w-1 shrink-0 rounded-full bg-slate-600 md:inline-block"
                aria-hidden="true"
              />
              <span className="hidden truncate text-xs text-slate-400 md:inline">
                {sessionName}
              </span>
            </div>
          )}
        </div>

        {/* Right: Quiet single-line player info & utility links */}
        <nav
          aria-label="Điều hướng"
          className="flex shrink-0 items-center gap-2.5 text-sm text-slate-300 sm:gap-4"
        >
          {player && (
            <div className="flex items-center gap-2 border-r border-slate-800 pr-2.5 sm:pr-4">
              <img
                src={player.avatarUrl || getAvatarSpriteUrl(player.avatarId)}
                alt={player.displayName}
                className="pixel-art h-6 w-6 shrink-0 object-contain"
              />
              <span className="max-w-[92px] truncate text-xs font-medium text-slate-100 sm:max-w-[140px] sm:text-sm">
                {player.displayName}
              </span>
              <span className="text-xs font-semibold text-amber-400 tabular-nums">
                {player.totalScore.toLocaleString('vi-VN')} đ
              </span>
              <button
                type="button"
                onClick={() => {
                  playClick();
                  onSwitchKnight();
                }}
                className="cursor-pointer text-xs text-slate-400 transition-colors hover:text-white"
                title="Đổi nhân vật"
              >
                Đổi
              </button>
            </div>
          )}

          <Link
            href="/leaderboard"
            onClick={() => playClick()}
            className="whitespace-nowrap text-xs font-medium text-slate-300 transition-colors hover:text-white sm:text-sm"
          >
            Bảng xếp hạng
          </Link>

          <Link
            href="/teacher"
            onClick={() => playClick()}
            className="whitespace-nowrap text-xs font-medium text-slate-300 transition-colors hover:text-white sm:text-sm"
          >
            Giáo viên
          </Link>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                playClick();
                onOpenRules();
              }}
              aria-label="Luật chơi"
              title="Luật chơi"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800/70 hover:text-white"
            >
              <HelpCircle className="h-[17px] w-[17px]" strokeWidth={2} />
            </button>

            <button
              type="button"
              onClick={handleSoundToggle}
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800/70 hover:text-white"
            >
              {muted ? (
                <VolumeX className="h-[17px] w-[17px]" strokeWidth={2} />
              ) : (
                <Volume2 className="h-[17px] w-[17px]" strokeWidth={2} />
              )}
            </button>
          </div>
        </nav>
      </div>
    </header>
  );
}
