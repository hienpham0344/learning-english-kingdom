'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Crown,
  GraduationCap,
  HelpCircle,
  Trophy,
  Users,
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
  onReturnMap,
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
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-start justify-between gap-2 p-2.5 sm:p-3.5">
      {/* Top-Left: Tactile Back Button (in stage) + Warm Carved Wood Hero / Kingdom Plaque */}
      <div className="pointer-events-auto flex min-w-0 items-center gap-2">
        {inBattle && onReturnMap && (
          <button
            type="button"
            onClick={() => {
              playClick();
              onReturnMap();
            }}
            className="rpg-btn-wood inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4 shrink-0 text-[#fcd34d]" strokeWidth={2.4} />
            <span>Về làng</span>
          </button>
        )}

        {player ? (
          <div className="rpg-wood-slim flex min-w-0 items-center gap-2.5 rounded-2xl px-2.5 py-1.5 sm:px-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-[#eab308] bg-gradient-to-b from-[#432510] to-[#231005] p-0.5 shadow-inner">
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
              <p className="max-w-[92px] truncate text-xs leading-tight font-extrabold text-[#fdf3df] sm:max-w-[144px] sm:text-sm">
                {player.displayName}
              </p>
              <p className="truncate text-[11px] leading-tight font-bold text-[#fcd34d]">
                {player.rank.titleVi}
              </p>
            </div>

            <span className="inline-flex shrink-0 items-center rounded-xl border-2 border-[#78350f] bg-gradient-to-b from-[#fef08a] via-[#fbbf24] to-[#d97706] px-2.5 py-1 text-xs font-extrabold text-[#2d1604] shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_2px_0_#3a1904] tabular-nums [text-shadow:none]">
              {player.totalScore.toLocaleString('vi-VN')} đ
            </span>
          </div>
        ) : (
          <div className="rpg-wood-slim flex min-w-0 items-center gap-2 rounded-2xl px-3.5 py-2">
            <Crown className="h-4 w-4 shrink-0 text-[#fcd34d]" strokeWidth={2.3} />
            <span className="truncate text-xs font-extrabold text-[#fdf3df] sm:text-sm">
              {KINGDOM_TITLE}
            </span>
            <span
              className="hidden h-1 w-1 shrink-0 rounded-full bg-[#d69e6e] md:inline-block"
              aria-hidden="true"
            />
            <span className="hidden max-w-[180px] truncate text-xs font-semibold text-[#f5dec0] md:inline">
              {sessionName}
            </span>
          </div>
        )}
      </div>

      {/* Top-Right: Compact cluster of tactile 3D wooden & golden-brass game buttons */}
      <nav
        aria-label="Điều hướng"
        className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2"
      >
        <Link
          href="/leaderboard"
          onClick={() => playClick()}
          title="Bảng vàng"
          className="rpg-btn-gold inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-extrabold sm:h-10 sm:px-3"
        >
          <Trophy className="h-4 w-4 shrink-0" strokeWidth={2.3} />
          <span className="hidden sm:inline">Bảng vàng</span>
        </Link>

        {!inBattle && (
          <Link
            href="/teacher"
            onClick={() => playClick()}
            title="Giáo viên"
            className="rpg-btn-wood inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-extrabold sm:h-10 sm:px-3"
          >
            <GraduationCap className="h-4 w-4 shrink-0 text-[#fcd34d]" strokeWidth={2.2} />
            <span className="hidden lg:inline">Giáo viên</span>
          </Link>
        )}

        {!inBattle && player && (
          <button
            type="button"
            onClick={() => {
              playClick();
              onSwitchKnight();
            }}
            title="Đổi nhân vật"
            aria-label="Đổi nhân vật"
            className="rpg-btn-wood inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-extrabold sm:h-10 sm:px-3"
          >
            <Users className="h-4 w-4 shrink-0 text-[#fcd34d]" strokeWidth={2.2} />
            <span className="hidden xl:inline">Đổi nhân vật</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            playClick();
            onOpenRules();
          }}
          aria-label="Hướng dẫn"
          title="Hướng dẫn"
          className="rpg-btn-wood inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl sm:h-10 sm:w-10"
        >
          <HelpCircle className="h-4 w-4 text-[#fdf3df]" strokeWidth={2.2} />
        </button>

        <button
          type="button"
          onClick={handleSoundToggle}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          className="rpg-btn-wood inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl sm:h-10 sm:w-10"
        >
          {muted ? (
            <VolumeX className="h-4 w-4 text-[#fda4af]" strokeWidth={2.2} />
          ) : (
            <Volume2 className="h-4 w-4 text-[#fcd34d]" strokeWidth={2.2} />
          )}
        </button>
      </nav>
    </header>
  );
}
