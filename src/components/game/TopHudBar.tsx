'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Crown,
  GraduationCap,
  HelpCircle,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
   BrassCornerPins,
  PixelCoinIcon,
  RoyalRankBadge,
} from '@/components/pixel/PixelFrame';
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

  // SideScrollerLevel renders its own dedicated battle HUD at top-0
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
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-start justify-between gap-2 px-2.5 py-2 sm:px-4 sm:py-2.5">
      {/* Left: 16-bit RPG Hero Status Plaque or Kingdom Crest Plaque */}
      <div className="pointer-events-auto flex min-w-0 items-center">
        {player ? (
          <div className="rpg-wood-slim relative flex min-w-0 items-center gap-2 px-2.5 py-1.5 sm:gap-2.5 sm:px-3">
            <BrassCornerPins />

            {/* Stepped 16-bit Pixel Portrait Frame */}
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[2px] border-2 border-[#1b120c] bg-[#fff3d1] p-0.5 shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d97706]">
              <img
                src={heroAvatarSrc}
                onError={() => {
                  if (!actorImgFailed) setActorImgFailed(true);
                }}
                alt={player.displayName}
                draggable={false}
                className="pixel-art animate-pixel-bob h-full w-full object-contain"
              />
            </div>

            {/* Hero Name & Royal Rank Crest */}
            <div className="min-w-0">
              <p className="max-w-[92px] truncate font-heading text-xs leading-tight font-extrabold text-[#fff8e7] sm:max-w-[155px] sm:text-sm">
                {player.displayName}
              </p>
              <div className="mt-0.5 flex items-center">
                <RoyalRankBadge
                  rank={player.rank}
                  position={player.position}
                  size="sm"
                />
              </div>
            </div>

            {/* Carved Pixel Gold / XP Counter */}
            <div
              title="Tổng điểm tích lũy Hoàng Gia"
              className="pixel-carved-dark inline-flex h-9 shrink-0 items-center gap-1.5 px-2.5"
            >
              <PixelCoinIcon className="animate-pixel-glint h-4 w-4" />
              <span className="font-pixel text-lg leading-none tracking-wide text-[#fef08a] tabular-nums sm:text-xl">
                {player.totalScore.toLocaleString('vi-VN')}
              </span>
              <span className="hidden font-heading text-[10px] font-extrabold text-[#fbbf24] uppercase sm:inline">
                Đ
              </span>
            </div>

            {/* Tactile Switch Hero Arcade Button */}
            <button
              type="button"
              onClick={() => {
                playClick();
                onSwitchKnight();
              }}
              title="Đổi tên hoặc Hiệp Sĩ"
              aria-label="Đổi Hiệp Sĩ"
              className="rpg-btn-tile pixel-arcade-btn inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 px-2.5 font-heading text-xs font-extrabold"
            >
              <Swords className="h-3.5 w-3.5 shrink-0 text-[#92400e]" strokeWidth={2.4} />
              <span className="hidden md:inline">Đổi Hiệp Sĩ</span>
            </button>
          </div>
        ) : (
          <div className="rpg-wood-slim relative flex min-w-0 items-center gap-2 px-3.5 py-2">
            <BrassCornerPins />
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border-2 border-[#1b120c] bg-[#fbbf24] text-[#1b120c] shadow-[inset_1px_1px_0_#fef08a]">
              <Crown className="h-4 w-4" strokeWidth={2.5} />
            </span>
            <div className="min-w-0">
              <p className="truncate font-heading text-xs leading-tight font-extrabold text-[#fff8e7] sm:text-sm">
                {KINGDOM_TITLE}
              </p>
              <p className="hidden max-w-[200px] truncate text-[11px] leading-tight font-bold text-[#fcd34d] md:block">
                {sessionName}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Right: Tactile 16-bit Arcade Navigation Buttons */}
      <nav
        aria-label="Điều hướng Vương Quốc"
        className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2"
      >
        <Link
          href="/leaderboard"
          onClick={() => playClick()}
          title="Bảng Vàng Xếp Hạng"
          className="rpg-btn-gold pixel-arcade-btn inline-flex h-10 items-center gap-1.5 px-2.5 font-heading text-xs font-extrabold sm:px-3 sm:text-sm"
        >
          <Trophy className="h-4 w-4 shrink-0 text-[#78350f]" strokeWidth={2.4} />
          <span className="hidden sm:inline">Bảng Vàng</span>
        </Link>

        <Link
          href="/teacher"
          onClick={() => playClick()}
          title="Cổng Giáo Viên"
          className="rpg-btn-royal pixel-arcade-btn inline-flex h-10 items-center gap-1.5 px-2.5 font-heading text-xs font-extrabold sm:px-3 sm:text-sm"
        >
          <GraduationCap className="h-4 w-4 shrink-0 text-[#fef08a]" strokeWidth={2.3} />
          <span className="hidden lg:inline">Giáo Viên</span>
        </Link>

        <button
          type="button"
          onClick={() => {
            playClick();
            onOpenRules();
          }}
          aria-label="Cách chơi & Hướng dẫn"
          title="Cách chơi & Hướng dẫn"
          className="rpg-btn-emerald pixel-arcade-btn inline-flex h-10 cursor-pointer items-center gap-1.5 px-2.5 font-heading text-xs font-extrabold sm:px-3 sm:text-sm"
        >
          <HelpCircle className="h-4 w-4 shrink-0 text-[#fef9c3]" strokeWidth={2.4} />
          <span className="hidden md:inline">Cách Chơi</span>
        </button>

        <button
          type="button"
          onClick={handleSoundToggle}
          aria-label={muted ? 'Bật âm thanh 8-bit' : 'Tắt âm thanh 8-bit'}
          title={muted ? 'Bật âm thanh 8-bit' : 'Tắt âm thanh 8-bit'}
          className="rpg-btn-tile pixel-arcade-btn inline-flex h-10 w-10 cursor-pointer items-center justify-center font-heading text-xs font-extrabold sm:w-auto sm:gap-1.5 sm:px-2.5"
        >
          {muted ? (
            <VolumeX className="h-4 w-4 shrink-0 text-[#be123c]" strokeWidth={2.4} />
          ) : (
            <Volume2 className="h-4 w-4 shrink-0 text-[#047857]" strokeWidth={2.4} />
          )}
          <span className="hidden xl:inline">{muted ? 'Tắt tiếng' : 'Âm thanh'}</span>
        </button>
      </nav>
    </header>
  );
}
