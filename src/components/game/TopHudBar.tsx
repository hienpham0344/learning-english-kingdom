'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  GraduationCap,
  HelpCircle,
  Shield,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RoyalAppHeader } from '@/components/layout/RoyalAppHeader';
import { PixelBadge, PixelButton, PixelCoinIcon } from '@/components/pixel/PixelFrame';
import { DEFAULT_SESSION_NAME, KINGDOM_TITLE, getAvatarSpriteUrl } from '@/lib/constants';
import {
  SOUND_MUTE_EVENT,
  isSoundMuted,
  playClick,
  toggleSoundMuted,
} from '@/lib/audio/sound-8bit';
import type { PlayerProfile } from '@/types/kingdom';

interface TopHudBarProps {
  sessionName?: string;
  player: PlayerProfile | null;
  inBattle?: boolean;
  onReturnMap?: () => void;
  onOpenRules: () => void;
  onSwitchKnight: () => void;
}

export function RoyalCrest() {
  return (
    <span
      aria-hidden="true"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border-2 border-[#1b120c] bg-[#fbbf24] shadow-[inset_2px_2px_0_#fef08a,inset_-2px_-2px_0_#b45309] sm:h-8 sm:w-8"
    >
      <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="size-5">
        <path fill="#472817" d="M1 3h2v2h2v1h1V4h1V2h2v2h1v2h1V5h2V3h2v5h-1v5H2V8H1z" />
        <path fill="#fff1a6" d="M3 7h1v1h3V6h2v2h3V7h1v3H3zm0 4h10v1H3z" />
        <path fill="#ae2740" d="M7 8h2v2H7z" />
      </svg>
    </span>
  );
}

const linkStyle =
  'pixel-arcade-btn inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[2px] px-2 font-heading text-[13px] leading-[1.35] font-extrabold whitespace-nowrap';
const menuStyle = 'min-h-11 min-w-11 gap-1.5! px-2! tracking-normal';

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

  if (inBattle) return null;

  const handleSoundToggle = () => {
    setMuted(toggleSoundMuted());
  };

  const soundLabel = muted ? 'Âm thanh: Tắt' : 'Âm thanh: Bật';

  return (
    <RoyalAppHeader
      key={player?.id ?? 'gate'}
      position="sticky"
      maxWidth="standard"
      className="max-sm:[&>div]:gap-1! max-sm:[&>div]:px-3! [&_.font-heading.truncate]:whitespace-normal max-sm:[&_.font-heading.truncate]:text-[13px] max-sm:[&_.font-heading.truncate]:tracking-tight sm:[&_.text-xs.truncate]:text-[13px]"
      leftSlot={<RoyalCrest />}
      title={KINGDOM_TITLE}
      subtitle={sessionName}
      sessionBadge={
        player && (
          <div className="flex min-w-0 items-center gap-1.5 text-sm leading-[1.4] sm:max-w-[190px] lg:max-w-[214px] xl:max-w-[256px]">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border-2 border-[#e9af46] bg-[#1b120c]">
              {actorImgFailed ? (
                <Shield className="size-4 text-[#fcd34d]" aria-hidden="true" />
              ) : (
                <img
                  src={
                    /^knight-\d+$/.test(player.avatarId)
                      ? `/world/actors/${player.avatarId}.png`
                      : player.avatarUrl || getAvatarSpriteUrl(player.avatarId)
                  }
                  onError={() => setActorImgFailed(true)}
                  alt=""
                  draggable={false}
                  className="pixel-art h-full w-full object-contain"
                />
              )}
            </span>
            <span
              className="max-w-[160px] truncate font-bold text-[#fff8e7] sm:max-w-[220px]"
              title={player.displayName}
            >
              {player.displayName}
            </span>
            <PixelBadge
              variant="gold"
              size="sm"
              icon={<PixelCoinIcon className="size-3.5" />}
              className="shrink-0 text-[13px]! tabular-nums"
              title="Tổng điểm"
            >
              {player.totalScore.toLocaleString('vi-VN')}
            </PixelBadge>
          </div>
        )
      }
      primaryActions={
        <Link
          href="/leaderboard"
          onClick={() => playClick()}
          className={`${linkStyle} rpg-btn-gold max-sm:gap-1 max-sm:px-1.5`}
        >
          <Trophy className="size-3.5 shrink-0 sm:size-4" aria-hidden="true" />
          Bảng Vàng
        </Link>
      }
      overflowActions={
        <>
          <PixelButton
            variant="wood"
            size="sm"
            className={menuStyle}
            onClick={onOpenRules}
            title="Cách Chơi"
            aria-label="Cách Chơi"
          >
            <HelpCircle className="size-4" aria-hidden="true" />
            <span className="md:max-lg:hidden">Cách Chơi</span>
          </PixelButton>
          <PixelButton
            variant="wood"
            size="sm"
            className={menuStyle}
            silent
            onClick={handleSoundToggle}
            title={soundLabel}
            aria-label={soundLabel}
            aria-pressed={!muted}
          >
            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            <span className="md:max-xl:hidden">{soundLabel}</span>
          </PixelButton>
          {player && (
            <PixelButton
              variant="wood"
              size="sm"
              className={menuStyle}
              onClick={onSwitchKnight}
              title="Đổi Hiệp Sĩ"
              aria-label="Đổi Hiệp Sĩ"
            >
              <Swords className="size-4" aria-hidden="true" />
              <span className="md:max-lg:hidden">Đổi Hiệp Sĩ</span>
            </PixelButton>
          )}
          <Link
            href="/teacher"
            onClick={() => playClick()}
            className={`${linkStyle} rpg-btn-wood min-w-11`}
            title="Cổng Giáo Viên"
            aria-label="Cổng Giáo Viên"
          >
            <GraduationCap className="size-4" aria-hidden="true" />
            <span className="md:max-lg:hidden">Cổng Giáo Viên</span>
          </Link>
        </>
      }
    />
  );
}
