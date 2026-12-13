'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Crown,
  GraduationCap,
  HelpCircle,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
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
  onOpenRules,
  onSwitchKnight,
}: TopHudBarProps) {
  const [muted, setMuted] = useState(false);
  const [actorImgFailed, setActorImgFailed] = useState(false);

  useEffect(() => {
    setActorImgFailed(false);
  }, [player?.avatarId, player?.avatarUrl]);

  useEffect(() => {
    setMuted(isSoundMuted());
    const onMuteChange = (event: Event) => {
      const custom = event as CustomEvent<boolean>;
      setMuted(Boolean(custom.detail));
    };
    window.addEventListener(SOUND_MUTE_EVENT, onMuteChange);
    return () => window.removeEventListener(SOUND_MUTE_EVENT, onMuteChange);
  }, []);

  // SideScrollerLevel renders its own dedicated minimal battle HUD at top-0
  if (inBattle) {
    return null;
  }

  const handleSoundToggle = () => {
    const nextMuted = toggleSoundMuted();
    setMuted(nextMuted);
  };

  const fallbackAvatarSrc = player
    ? player.avatarUrl || getAvatarSpriteUrl(player.avatarId)
    : '';
  const heroAvatarSrc =
    player && !actorImgFailed && /^knight-\d+$/.test(player.avatarId)
      ? `/world/actors/${player.avatarId}.png`
      : fallbackAvatarSrc;

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-2 px-3 py-2.5 sm:px-5 sm:py-3">
      {/* Left: Player avatar + Name + Rank + Total Score + Đổi tên */}
      <div className="pointer-events-auto flex min-w-0 items-center gap-2">
        {player ? (
          <div className="flex min-w-0 items-center gap-2 rounded-2xl border-2 border-sky-200 bg-white/95 px-2.5 py-1.5 shadow-[0_3px_0_#bae6fd]">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-sky-100 bg-sky-50 p-0.5">
              <img
                src={heroAvatarSrc}
                onError={() => {
                  if (!actorImgFailed) setActorImgFailed(true);
                }}
                alt={player.displayName}
                className="pixel-art h-full w-full object-contain"
              />
            </div>

            <div className="min-w-0">
              <p className="max-w-[96px] truncate text-xs leading-tight font-extrabold text-slate-900 sm:max-w-[150px] sm:text-sm">
                {player.displayName}
              </p>
              <p className="truncate text-[11px] leading-tight font-bold text-sky-700">
                {player.rank.titleVi}
              </p>
            </div>

            <span className="inline-flex shrink-0 items-center rounded-xl border-2 border-amber-300 bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-950 tabular-nums">
              {player.totalScore.toLocaleString('vi-VN')} đ
            </span>

            <button
              type="button"
              onClick={() => {
                playClick();
                onSwitchKnight();
              }}
              title="Đổi tên hoặc nhân vật"
              className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-xl border-2 border-slate-200 bg-slate-50 px-2 text-xs font-extrabold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 active:translate-y-[1px]"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" strokeWidth={2.3} />
              <span className="hidden md:inline">Đổi tên</span>
            </button>
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-2 rounded-2xl border-2 border-sky-200 bg-white/95 px-3.5 py-2 shadow-[0_3px_0_#bae6fd]">
            <Crown className="h-4 w-4 shrink-0 text-amber-500" strokeWidth={2.4} />
            <span className="truncate text-xs font-extrabold text-slate-900 sm:text-sm">
              {KINGDOM_TITLE}
            </span>
            <span
              className="hidden h-1 w-1 shrink-0 rounded-full bg-slate-300 md:inline-block"
              aria-hidden="true"
            />
            <span className="hidden max-w-[180px] truncate text-xs font-bold text-sky-700 md:inline">
              {sessionName}
            </span>
          </div>
        )}
      </div>

      {/* Right: Bảng xếp hạng, Giáo viên, Cách chơi, Âm thanh */}
      <nav
        aria-label="Điều hướng"
        className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2"
      >
        <Link
          href="/leaderboard"
          onClick={() => playClick()}
          title="Bảng xếp hạng"
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border-2 border-amber-500 bg-amber-400 px-2.5 text-xs font-extrabold text-slate-900 shadow-[0_3px_0_#d97706] transition hover:bg-amber-300 active:translate-y-[2px] active:shadow-none sm:px-3 sm:text-sm"
        >
          <Trophy className="h-4 w-4 shrink-0" strokeWidth={2.3} />
          <span className="hidden sm:inline">Bảng xếp hạng</span>
        </Link>

        <Link
          href="/teacher"
          onClick={() => playClick()}
          title="Giáo viên"
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border-2 border-slate-200 bg-white px-2.5 text-xs font-extrabold text-slate-700 shadow-[0_3px_0_#cbd5e1] transition hover:bg-sky-50 active:translate-y-[2px] active:shadow-none sm:px-3 sm:text-sm"
        >
          <GraduationCap className="h-4 w-4 shrink-0 text-sky-600" strokeWidth={2.2} />
          <span className="hidden lg:inline">Giáo viên</span>
        </Link>

        <button
          type="button"
          onClick={() => {
            playClick();
            onOpenRules();
          }}
          aria-label="Cách chơi"
          title="Cách chơi"
          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-slate-200 bg-white px-2.5 text-xs font-extrabold text-slate-700 shadow-[0_3px_0_#cbd5e1] transition hover:bg-sky-50 active:translate-y-[2px] active:shadow-none sm:px-3 sm:text-sm"
        >
          <HelpCircle className="h-4 w-4 shrink-0 text-emerald-600" strokeWidth={2.3} />
          <span className="hidden md:inline">Cách chơi</span>
        </button>

        <button
          type="button"
          onClick={handleSoundToggle}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-slate-200 bg-white px-2.5 text-xs font-extrabold text-slate-700 shadow-[0_3px_0_#cbd5e1] transition hover:bg-sky-50 active:translate-y-[2px] active:shadow-none sm:px-3 sm:text-sm"
        >
          {muted ? (
            <VolumeX className="h-4 w-4 shrink-0 text-rose-500" strokeWidth={2.3} />
          ) : (
            <Volume2 className="h-4 w-4 shrink-0 text-sky-600" strokeWidth={2.3} />
          )}
          <span className="hidden xl:inline">Âm thanh</span>
        </button>
      </nav>
    </header>
  );
}
