'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import {
  GraduationCap,
  HelpCircle,
  Menu,
  MessagesSquare,
  Shield,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { RoyalAppHeader } from '@/components/layout/RoyalAppHeader';
import { PixelCrownEmblem } from '@/components/leaderboard/RankInsignia';
import { PixelBadge, PixelButton, PixelCoinIcon } from '@/components/pixel/PixelFrame';
import { DEFAULT_SESSION_NAME, KINGDOM_TITLE, getAvatarSpriteUrl } from '@/lib/constants';
import { formatScore10 } from '@/lib/ranking';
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
  theme?: 'default' | 'royal';
  onReturnMap?: () => void;
  onOpenRules: () => void;
  onOpenStudy?: () => void;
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
  theme = 'default',
  onOpenRules,
  onOpenStudy,
  onSwitchKnight,
}: TopHudBarProps) {
  const [muted, setMuted] = useState(false);
  const [actorImgFailed, setActorImgFailed] = useState(false);
  const [royalMenuOpen, setRoyalMenuOpen] = useState(false);
  const royalMenuId = useId();
  const royalMenuRef = useRef<HTMLDivElement>(null);
  const royalToggleRef = useRef<HTMLButtonElement>(null);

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

  useEffect(() => {
    if (!royalMenuOpen) return;

    function handleOutside(event: Event) {
      if (event.target instanceof Node && !royalMenuRef.current?.contains(event.target)) {
        setRoyalMenuOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setRoyalMenuOpen(false);
        royalToggleRef.current?.focus();
      }
    }
    function handleResize() {
      if (window.innerWidth >= 768) {
        setRoyalMenuOpen(false);
      }
    }

    document.addEventListener('pointerdown', handleOutside, true);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResize);
    };
  }, [royalMenuOpen]);

  if (inBattle) return null;

  const handleSoundToggle = () => {
    setMuted(toggleSoundMuted());
  };

  const studyButton = onOpenStudy && (
    <PixelButton type="button" variant="royal" size="sm" aria-haspopup="dialog"
      title="Hỏi Bài Cô Giáo" aria-label="Hỏi Bài Cô Giáo" onClick={onOpenStudy}
      className={`${menuStyle} text-sm! leading-relaxed!`}>
      <MessagesSquare className="size-4" aria-hidden="true" />
      <span className={theme === 'royal' ? 'hidden lg:inline' : 'md:max-xl:hidden'}>Hỏi Bài Cô Giáo</span>
    </PixelButton>
  );

  const soundLabel = muted ? 'Âm thanh: Tắt' : 'Âm thanh: Bật';

  if (theme === 'royal') {
    return (
      <header className="royal-hud-bar sticky top-0 z-40 w-full">
        <div className="mx-auto flex min-h-[3.375rem] w-full max-w-[74rem] items-center justify-between gap-2 px-3 sm:px-5">
          {/* Left: Royal Emblem + Kingdom Title & Subtitle */}
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <div className="flex shrink-0 items-center justify-center rounded-[2px] border border-[#D8B66E]/45 bg-[#202A40] p-1.5">
              <PixelCrownEmblem size={18} />
            </div>
            <div className="min-w-0">
              <div className="truncate font-heading text-sm leading-tight font-bold tracking-wide text-[#F4EFE6] sm:text-base">
                {KINGDOM_TITLE}
              </div>
              <div className="truncate text-xs leading-tight text-[#A8B2C4]">
                {sessionName}
              </div>
            </div>
          </div>

          {/* Right: Consistent Royal HUD Actions */}
          <div className="flex shrink-0 items-center gap-2">
            {studyButton}
            <Link
              href="/leaderboard"
              onClick={() => playClick()}
              className="royal-hud-btn-gold inline-flex h-9 items-center gap-1.5 rounded-[2px] px-3 font-heading text-xs font-bold tracking-wide whitespace-nowrap"
            >
              <Trophy className="size-4 shrink-0" aria-hidden="true" />
              <span>Bảng Vàng</span>
            </Link>

            <button
              type="button"
              onClick={() => {
                playClick();
                onOpenRules();
              }}
              title="Cách Chơi"
              aria-label="Cách Chơi"
              className="royal-hud-btn hidden h-9 cursor-pointer items-center gap-1.5 rounded-[2px] px-2.5 font-heading text-xs font-semibold text-[#F4EFE6] md:inline-flex"
            >
              <HelpCircle className="size-4 shrink-0 text-[#BACBE2]" aria-hidden="true" />
              <span className="hidden lg:inline">Cách Chơi</span>
            </button>

            <button
              type="button"
              onClick={handleSoundToggle}
              title={soundLabel}
              aria-label={soundLabel}
              aria-pressed={!muted}
              className="royal-hud-btn hidden h-9 cursor-pointer items-center gap-1.5 rounded-[2px] px-2.5 font-heading text-xs font-semibold text-[#F4EFE6] md:inline-flex"
            >
              {muted ? (
                <VolumeX className="size-4 shrink-0 text-[#A8B2C4]" aria-hidden="true" />
              ) : (
                <Volume2 className="size-4 shrink-0 text-[#D8B66E]" aria-hidden="true" />
              )}
              <span className="hidden xl:inline">{soundLabel}</span>
            </button>

            <Link
              href="/teacher"
              onClick={() => playClick()}
              title="Cổng Giáo Viên"
              aria-label="Cổng Giáo Viên"
              className="royal-hud-btn hidden h-9 items-center gap-1.5 rounded-[2px] px-2.5 font-heading text-xs font-semibold text-[#A8B2C4] hover:text-[#F4EFE6] md:inline-flex"
            >
              <GraduationCap className="size-4 shrink-0 text-[#BACBE2]" aria-hidden="true" />
              <span className="hidden lg:inline">Cổng Giáo Viên</span>
            </Link>

            {/* Mobile compact menu */}
            <div ref={royalMenuRef} className="relative md:hidden">
              <button
                ref={royalToggleRef}
                type="button"
                onClick={() => {
                  playClick();
                  setRoyalMenuOpen((prev) => !prev);
                }}
                aria-expanded={royalMenuOpen}
                aria-controls={royalMenuId}
                aria-label="Menu điều hướng"
                className="royal-hud-btn inline-flex size-9 cursor-pointer items-center justify-center rounded-[2px] text-[#F4EFE6]"
              >
                {royalMenuOpen ? (
                  <X className="size-4" aria-hidden="true" />
                ) : (
                  <Menu className="size-4" aria-hidden="true" />
                )}
              </button>

              {royalMenuOpen && (
                <div
                  id={royalMenuId}
                  className="absolute top-[calc(100%+0.5rem)] right-0 z-50 w-[min(16.5rem,calc(100vw-1.5rem))] rounded-[2px] border border-[#303B52] bg-[#182136] p-3 shadow-[0_12px_28px_rgba(6,10,20,0.68)]"
                >
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        playClick();
                        setRoyalMenuOpen(false);
                        onOpenRules();
                      }}
                      className="royal-hud-btn inline-flex h-10 w-full cursor-pointer items-center gap-2 rounded-[2px] px-3 font-heading text-xs font-semibold"
                    >
                      <HelpCircle className="size-4 text-[#BACBE2]" aria-hidden="true" />
                      Cách Chơi
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleSoundToggle();
                      }}
                      aria-pressed={!muted}
                      className="royal-hud-btn inline-flex h-10 w-full cursor-pointer items-center gap-2 rounded-[2px] px-3 font-heading text-xs font-semibold"
                    >
                      {muted ? (
                        <VolumeX className="size-4 text-[#A8B2C4]" aria-hidden="true" />
                      ) : (
                        <Volume2 className="size-4 text-[#D8B66E]" aria-hidden="true" />
                      )}
                      {soundLabel}
                    </button>
                    <Link
                      href="/teacher"
                      onClick={() => {
                        playClick();
                        setRoyalMenuOpen(false);
                      }}
                      className="royal-hud-btn inline-flex h-10 w-full items-center gap-2 rounded-[2px] px-3 font-heading text-xs font-semibold"
                    >
                      <GraduationCap className="size-4 text-[#BACBE2]" aria-hidden="true" />
                      Cổng Giáo Viên
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
    );
  }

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
              title="Điểm trung bình (thang 10)"
            >
              {formatScore10(player.totalScore)}/10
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
          {studyButton}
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
