'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Crown,
  HelpCircle,
  Lock,
  Sparkles,
  Swords,
  Trophy,
  Unlock,
} from 'lucide-react';
import {
  BrassCornerPins,
  PixelCoinIcon,
  PixelStars,
} from '@/components/pixel/PixelFrame';
import {
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
  getAvatarSpriteUrl,
  getMonsterSpriteUrl,
} from '@/lib/constants';
import { playPortalSfx } from '@/lib/platformer';
import { playClick } from '@/lib/sound-8bit';
import type {
  LeaderboardEntry,
  LeaderboardResponse,
  PlayerProfile,
  StageSummary,
} from '@/types/kingdom';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function resolveMonsterSlug(stage: StageSummary): string {
  if (stage.monsterSprite) {
    return stage.monsterSprite.replace(/\.png$/i, '');
  }
  const match = stage.monsterSpriteUrl?.match(/\/([^/]+)\.png$/i);
  return match ? match[1] : '';
}

function StageMonsterThumb({
  stage,
  locked,
}: {
  stage: StageSummary;
  locked: boolean;
}) {
  const [worldFailed, setWorldFailed] = useState(false);

  useEffect(() => {
    setWorldFailed(false);
  }, [stage.monsterSprite, stage.monsterSpriteUrl]);

  const slug = resolveMonsterSlug(stage);
  const fallbackSrc =
    stage.monsterSpriteUrl || getMonsterSpriteUrl(stage.monsterSprite);
  const src =
    !worldFailed && slug ? `/world/monsters/${slug}.png` : fallbackSrc;

  return (
    <img
      src={src}
      alt={stage.monsterName}
      draggable={false}
      onError={() => {
        if (!worldFailed) setWorldFailed(true);
      }}
      className={`pixel-art h-14 w-14 shrink-0 object-contain sm:h-16 sm:w-16 ${
        locked ? ' opacity-45 brightness-50 grayscale' : 'animate-pixel-bob'
      }`}
    />
  );
}

function PlayerOverworldToken({ player }: { player: PlayerProfile }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [player.avatarId, player.avatarUrl]);

  const fallback = player.avatarUrl || getAvatarSpriteUrl(player.avatarId);
  const src =
    !failed && /^knight-\d+$/.test(player.avatarId)
      ? `/world/actors/${player.avatarId}.png`
      : fallback;

  return (
    <div
      aria-label={`Vị trí của ${player.displayName}`}
      className="pointer-events-none absolute -top-12 right-20 z-20 flex items-end gap-1"
    >
      <div className="relative flex flex-col items-center">
        {/* Stepped Floating Quest Marker */}
        <span className="animate-pixel-quest mb-0.5 inline-flex items-center rounded-[2px] border border-[#1b120c] bg-[#fbbf24] px-1.5 py-0.5 font-pixel text-xs leading-none font-bold text-[#1b120c] shadow-[0_2px_0_#1b120c]">
          ▼ HIỆP SĨ
        </span>
        <div className="flex h-10 w-10 items-center justify-center rounded-[2px] border-2 border-[#1b120c] bg-[#fffbeb] p-0.5 shadow-[inset_1px_1px_0_#ffffff,0_3px_0_#1b120c]">
          <img
            src={src}
            alt={player.displayName}
            draggable={false}
            onError={() => {
              if (!failed) setFailed(true);
            }}
            className="pixel-art animate-pixel-bob h-full w-full object-contain"
          />
        </div>
      </div>
    </div>
  );
}

function LeaderMiniAvatar({ entry }: { entry: LeaderboardEntry }) {
  const [failed, setFailed] = useState(false);
  const fallback = entry.avatarUrl || getAvatarSpriteUrl(entry.avatarId);
  const src =
    !failed && /^knight-\d+$/.test(entry.avatarId)
      ? `/world/actors/${entry.avatarId}.png`
      : fallback;

  return (
    <img
      src={src}
      alt={entry.displayName}
      draggable={false}
      onError={() => {
        if (!failed) setFailed(true);
      }}
      className="pixel-art h-6 w-6 shrink-0 object-contain"
    />
  );
}

export interface StageSelectMapProps {
  player: PlayerProfile;
  stages: StageSummary[];
  sessionName?: string;
  npcName?: string;
  npcGreeting?: string;
  npcAvatarUrl?: string;
  isModalOpen?: boolean;
  onSelectStage: (stage: StageSummary) => void;
  onOpenRules?: () => void;
}

export function StageSelectMap({
  player,
  stages,
  npcName = DEFAULT_NPC_NAME,
  npcGreeting,
  npcAvatarUrl = NPC_TEACHER_SPRITE,
  isModalOpen = false,
  onSelectStage,
  onOpenRules,
}: StageSelectMapProps) {
  const [teacherImgFailed, setTeacherImgFailed] = useState(false);
  const [topLeaders, setTopLeaders] = useState<LeaderboardEntry[]>([]);

  const orderedStages = useMemo(() => {
    return [...stages].sort((a, b) => a.sortOrder - b.sortOrder);
  }, [stages]);

  const anyPublished = useMemo(
    () => orderedStages.some((s) => s.isPublished !== false),
    [orderedStages],
  );

  // Recommended active stage where the player's knight token stands
  const activeStageId = useMemo(() => {
    const unlocked = orderedStages.filter(
      (s) => !anyPublished || s.isPublished !== false,
    );
    if (unlocked.length === 0) return orderedStages[0]?.id ?? null;
    const nextUncleared = unlocked.find((s) => !s.cleared);
    return (nextUncleared ?? unlocked[unlocked.length - 1]).id;
  }, [orderedStages, anyPublished]);

  const campaignStats = useMemo(() => {
    let clearedCount = 0;
    let totalStars = 0;
    for (const st of orderedStages) {
      if (st.cleared) clearedCount += 1;
      totalStars += Math.max(0, Math.min(3, st.stars || 0));
    }
    return {
      clearedCount,
      totalCount: orderedStages.length,
      totalStars,
      maxStars: orderedStages.length * 3,
    };
  }, [orderedStages]);

  useEffect(() => {
    setTeacherImgFailed(false);
  }, [npcAvatarUrl]);

  // Poll /api/leaderboard every 5s for live Top-3 Vua & Tể tướng strip
  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;

    const loadTopLeaders = async () => {
      try {
        controller?.abort();
        controller = new AbortController();
        const res = await fetch('/api/leaderboard', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as LeaderboardResponse;
        if (!active) return;
        setTopLeaders((data.entries ?? []).slice(0, 3));
      } catch {
        // Ignore transient network errors
      }
    };

    loadTopLeaders();
    const timer = window.setInterval(loadTopLeaders, 5000);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(timer);
    };
  }, []);

  // Press 1..6 to immediately launch unlocked stage
  useEffect(() => {
    if (isModalOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableElement(e.target)) return;

      let num = -1;
      if (/^[1-9]$/.test(e.key)) {
        num = Number(e.key);
      } else if (/^Digit([1-9])$/.test(e.code)) {
        num = Number(e.code.replace('Digit', ''));
      } else if (/^Numpad([1-9])$/.test(e.code)) {
        num = Number(e.code.replace('Numpad', ''));
      }

      if (num >= 1 && num <= orderedStages.length) {
        const target = orderedStages[num - 1];
        const locked = anyPublished && target.isPublished === false;
        if (!locked) {
          e.preventDefault();
          playPortalSfx();
          onSelectStage(target);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, orderedStages, anyPublished, onSelectStage]);

  const useWorldTeacher =
    (!npcAvatarUrl || npcAvatarUrl === NPC_TEACHER_SPRITE) && !teacherImgFailed;
  const teacherSrc = useWorldTeacher
    ? '/world/actors/teacher.png'
    : npcAvatarUrl || NPC_TEACHER_SPRITE;

  const handleLaunchStage = (stage: StageSummary, locked: boolean) => {
    if (locked) return;
    playPortalSfx();
    onSelectStage(stage);
  };

  return (
    <section
      aria-label="Bản đồ thế giới Tiểu Vương Quốc Phước Tân"
      className="relative flex h-dvh w-screen flex-col overflow-y-auto bg-[#4b9ce2] px-3 pt-16 pb-4 sm:px-5 sm:pt-20 sm:pb-5"
    >
      {/* 16-bit Scenic Pixel Overworld Sky, Hills & Landmarks Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <img
          src="/world/bg/village-sky.png"
          alt=""
          draggable={false}
          className="pixel-art absolute inset-0 h-full w-full object-cover opacity-90"
        />
        <img
          src="/world/bg/mid-hills.png"
          alt=""
          draggable={false}
          className="pixel-art absolute inset-x-0 bottom-0 h-[62%] w-full object-cover object-bottom"
        />
        {/* Pixel Overworld Meadow Ground Band */}
        <div className="absolute inset-x-0 bottom-0 h-28 border-t-4 border-[#1b120c] bg-[#2e7d32] opacity-85 shadow-[inset_0_6px_0_#66bb6a]" />
        {/* Scenic Overworld Props */}
        <img
          src="/world/props/cottage.png"
          alt=""
          draggable={false}
          className="pixel-art absolute bottom-12 left-4 hidden h-24 w-auto object-contain opacity-90 xl:block"
        />
        <img
          src="/world/props/oak-tree.png"
          alt=""
          draggable={false}
          className="pixel-art absolute bottom-14 left-36 hidden h-24 w-auto object-contain opacity-85 2xl:block"
        />
        <img
          src="/world/props/throne-statue.png"
          alt=""
          draggable={false}
          className="pixel-art absolute right-6 bottom-12 hidden h-28 w-auto object-contain opacity-90 xl:block"
        />
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-between gap-3.5">
        {/* 1. 16-bit Overworld Quest Signpost & Teacher Guide Banner */}
        <div className="rpg-parchment relative flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 sm:px-4">
          <BrassCornerPins />

          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[2px] border-2 border-[#1b120c] bg-[#fef3c7] p-1 shadow-[inset_1px_1px_0_#ffffff]">
              <img
                src={teacherSrc}
                onError={() => {
                  if (!teacherImgFailed) setTeacherImgFailed(true);
                }}
                alt={npcName}
                draggable={false}
                className="pixel-art h-full w-full object-contain"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-[2px] border border-[#1b120c] bg-[#472817] px-2 py-0.5 font-pixel text-sm leading-none tracking-wider text-[#fef08a] uppercase">
                  BẢN ĐỒ VIỄN CHINH
                </span>
                <span className="font-heading text-xs font-extrabold text-[#92400e]">
                  {npcName}
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-snug font-bold text-[#1b120c] sm:text-sm">
                {npcGreeting ? (
                  <>
                    <span className="font-extrabold text-[#b45309]">
                      {player.displayName}
                    </span>{' '}
                    ơi! Chọn 1 ải (hoặc bấm phím{' '}
                    <kbd className="pixel-keycap mx-0.5">1</kbd>–
                    <kbd className="pixel-keycap mx-0.5">
                      {Math.max(1, orderedStages.length)}
                    </kbd>
                    ) để nhảy đội khối đáp án hạ quái vật nhé!
                  </>
                ) : (
                  <>
                    Tiến lên nào Hiệp Sĩ{' '}
                    <span className="font-extrabold text-[#b45309]">
                      {player.displayName}
                    </span>
                    ! Bấm ngay nút <strong>Vào Ải</strong> để bắt đầu hành trình!
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Overworld Campaign Progress Counters */}
          <div className="flex shrink-0 items-center gap-2">
            <div className="pixel-carved-well flex items-center gap-2 px-2.5 py-1.5">
              <span className="font-heading text-[11px] font-extrabold text-[#472817] uppercase">
                Ải Vượt:
              </span>
              <span className="font-pixel text-lg leading-none font-bold text-[#065f46]">
                {campaignStats.clearedCount}/{campaignStats.totalCount}
              </span>
              <span aria-hidden="true" className="text-[#bda075]">
                |
              </span>
              <span className="font-pixel text-lg leading-none font-bold text-[#b45309]">
                ★ {campaignStats.totalStars}/{campaignStats.maxStars}
              </span>
            </div>

            {onOpenRules && (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  onOpenRules();
                }}
                title="Xem hướng dẫn điều khiển"
                className="rpg-btn-tile pixel-arcade-btn hidden h-9 cursor-pointer items-center gap-1.5 px-2.5 font-heading text-xs font-extrabold sm:inline-flex"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#047857]" strokeWidth={2.4} />
                <span>Phím tắt</span>
              </button>
            )}
          </div>
        </div>

        {/* 2. Super Mario World / 16-bit RPG Winding Path Overworld Board */}
        <div className="relative py-3">
          {/* Desktop Winding Pixel Cobblestone & Gold-Brick Overworld Trail SVG */}
          <svg
            viewBox="0 0 900 360"
            preserveAspectRatio="none"
            shapeRendering="crispEdges"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
          >
            {/* Dark Pixel Border Road Underlay */}
            <path
              d="M 140 92 H 760 V 180 H 140 V 268 H 760"
              fill="none"
              stroke="#1b120c"
              strokeWidth="22"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
            {/* Carved Cobblestone Path Base */}
            <path
              d="M 140 92 H 760 V 180 H 140 V 268 H 760"
              fill="none"
              stroke="#d6b47c"
              strokeWidth="14"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
            {/* Stepped Golden Brick Milestones Along Overworld Road */}
            <path
              d="M 140 92 H 760 V 180 H 140 V 268 H 760"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="6"
              strokeDasharray="12 14"
              strokeLinecap="square"
            />
          </svg>

          {/* Mobile/Tablet Vertical Pixel Trail Spine */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-6 bottom-6 left-1/2 w-4 -translate-x-1/2 border-x-3 border-[#1b120c] bg-[#d6b47c] lg:hidden"
          />

          <div className="relative z-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-6 lg:gap-y-7">
            {orderedStages.map((stage, idx) => {
              const stageNum = idx + 1;
              const isLocked = anyPublished && stage.isPublished === false;
              const isBossStage =
                stage.isRoyalArena || stageNum === orderedStages.length;
              const isRecommended = !isLocked && stage.id === activeStageId;
              const earnedStars = Math.max(0, Math.min(3, stage.stars || 0));

              const frameSurface = isLocked
                ? 'bg-[#d6d3d1] border-[#1b120c] shadow-[inset_2px_2px_0_#f5f5f4,inset_-2px_-2px_0_#78716c,0_5px_0_#1b120c]'
                : isBossStage
                  ? 'rpg-parchment-gold'
                  : stage.cleared
                    ? 'pixel-frame-emerald'
                    : 'rpg-parchment';

              return (
                <div
                  key={stage.id}
                  role="button"
                  tabIndex={isLocked ? -1 : 0}
                  aria-disabled={isLocked}
                  onClick={() => handleLaunchStage(stage, isLocked)}
                  onKeyDown={(e) => {
                    if (isLocked) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleLaunchStage(stage, isLocked);
                    }
                  }}
                  aria-label={`Ải ${stageNum}: ${stage.title}${
                    isLocked ? ' (Đang khóa)' : ''
                  }`}
                  className={`group relative flex flex-col justify-between rounded-[2px] border-3 border-[#1b120c] p-3.5 transition-transform select-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a] ${frameSurface} ${
                    isLocked
                      ? 'cursor-not-allowed opacity-85'
                      : 'cursor-pointer hover:-translate-y-[2px]'
                  } ${
                    isRecommended
                      ? 'outline-3 outline-offset-2 outline-[#fbbf24]'
                      : ''
                  }`}
                >
                  <BrassCornerPins />

                  {/* Stepped-Pixel Animated Player Knight Token on Active / Recommended Stage */}
                  {isRecommended && <PlayerOverworldToken player={player} />}

                  {/* Top Row: Stage Number + Status Badge + 3-Star Pixel Slots */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-[2px] border-2 border-[#1b120c] px-2 py-0.5 font-pixel text-base leading-none font-bold tracking-wider uppercase ${
                          isBossStage
                            ? 'bg-[#9f1239] text-[#fef08a]'
                            : 'bg-[#2a170e] text-[#fff8e7]'
                        }`}
                      >
                        {isBossStage && (
                          <Crown className="h-3.5 w-3.5 text-[#fbbf24]" strokeWidth={2.5} />
                        )}
                        <span>
                          {isBossStage ? `ẢI ${stageNum} · BOSS` : `ẢI 0${stageNum}`}
                        </span>
                      </span>

                      {/* Clear Locked / Unlocked / Active / Cleared Status Badge */}
                      {isLocked ? (
                        <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#1b120c] bg-[#57534e] px-1.5 py-0.5 font-heading text-[10px] font-extrabold text-white uppercase">
                          <Lock className="h-3 w-3" strokeWidth={2.5} />
                          <span>Đã Khóa</span>
                        </span>
                      ) : stage.cleared ? (
                        <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#1b120c] bg-[#10b981] px-1.5 py-0.5 font-heading text-[10px] font-extrabold text-white uppercase">
                          <CheckCircle2 className="h-3 w-3" strokeWidth={2.5} />
                          <span>Đã Vượt</span>
                        </span>
                      ) : isRecommended ? (
                        <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#1b120c] bg-[#fbbf24] px-1.5 py-0.5 font-heading text-[10px] font-extrabold text-[#1b120c] uppercase">
                          <Sparkles className="h-3 w-3 text-[#78350f]" strokeWidth={2.5} />
                          <span>Ải Tiếp Theo</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#1b120c] bg-[#e0f2fe] px-1.5 py-0.5 font-heading text-[10px] font-extrabold text-[#075985] uppercase">
                          <Unlock className="h-3 w-3" strokeWidth={2.5} />
                          <span>Mở Khóa</span>
                        </span>
                      )}
                    </div>

                    {/* 3-Star 16-bit Pixel Slots */}
                    <PixelStars stars={earnedStars} maxStars={3} size="md" />
                  </div>

                  {/* Middle Row: Crisp Pixelated Boss Monster Preview + Stage Quest Title */}
                  <div className="my-3 flex items-center gap-3">
                    <div
                      className={`relative flex h-16 w-16 shrink-0 items-center justify-center rounded-[2px] border-2 border-[#1b120c] p-1 sm:h-[68px] sm:w-[68px] ${
                        isLocked
                          ? 'bg-[#a8a29e]'
                          : isBossStage
                            ? 'bg-[#2a1215] shadow-[inset_2px_2px_0_#7f1d1d]'
                            : 'bg-[#e6f4ea] shadow-[inset_2px_2px_0_#ffffff]'
                      }`}
                    >
                      <StageMonsterThumb stage={stage} locked={isLocked} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <h2 className="line-clamp-2 font-heading text-sm leading-snug font-extrabold text-[#1b120c] sm:text-base">
                        {stage.title}
                      </h2>
                      <p className="mt-0.5 truncate text-xs font-extrabold text-[#78472a]">
                        Trùm ải: {stage.monsterName}
                      </p>
                      <p className="mt-0.5 font-pixel text-sm leading-none text-[#57361e]">
                        {stage.questionCount || 10} CÂU HỎI · PHÍM [{stageNum}]
                      </p>
                    </div>
                  </div>

                  {/* Bottom Row: Best Score Counter + Instant 1-Click "Vào Ải" Arcade Button */}
                  <div className="flex items-center justify-between gap-2 border-t-2 border-[#1b120c]/20 pt-2.5">
                    <div className="pixel-carved-well inline-flex items-center gap-1.5 px-2 py-1">
                      <PixelCoinIcon className="h-3.5 w-3.5" />
                      <span className="font-heading text-xs font-extrabold text-[#2c1810] tabular-nums">
                        {(stage.bestScore || 0).toLocaleString('vi-VN')} đ
                      </span>
                    </div>

                    {isLocked ? (
                      <span className="inline-flex h-9 items-center gap-1.5 rounded-[2px] border-2 border-[#1b120c] bg-[#78716c] px-3 font-heading text-xs font-extrabold text-[#f5f5f4]">
                        <Lock className="h-3.5 w-3.5" strokeWidth={2.4} />
                        <span>Chờ Mở Ải</span>
                      </span>
                    ) : (
                      <span
                        className={`pixel-arcade-btn inline-flex h-9 items-center gap-1.5 px-3.5 font-heading text-xs font-extrabold tracking-wide uppercase group-active:translate-y-[2px] ${
                          isBossStage
                            ? 'rpg-btn-crimson'
                            : isRecommended
                              ? 'rpg-btn-gold'
                              : 'rpg-btn-emerald'
                        }`}
                      >
                        <Swords className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
                        <span>Vào Ải</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. Live 16-bit Royal Court Top-3 Strip (Vua & Tể tướng) */}
        <div className="rpg-wood-slim relative flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 sm:px-4">
          <BrassCornerPins />

          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-[2px] border border-[#1b120c] bg-[#fbbf24] text-[#1b120c]">
              <Crown className="h-3.5 w-3.5" strokeWidth={2.5} />
            </span>
            <span className="font-heading text-xs font-extrabold text-[#fef08a] uppercase sm:text-sm">
              Bảng Phong Thần:
            </span>
          </div>

          {topLeaders.length > 0 ? (
            <div className="flex flex-1 flex-wrap items-center gap-2 sm:gap-2.5">
              {topLeaders.map((leader) => {
                const isKing = leader.position === 1 && leader.totalScore > 0;
                return (
                  <div
                    key={leader.playerId}
                    className={`inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#1b120c] px-2.5 py-1 text-xs ${
                      isKing
                        ? 'bg-[#fffbeb] text-[#1b120c] shadow-[inset_1px_1px_0_#fef08a]'
                        : 'bg-[#f5e7cb] text-[#1b120c]'
                    }`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] border border-[#1b120c] font-pixel text-sm leading-none font-bold ${
                        isKing
                          ? 'bg-[#fbbf24] text-[#1b120c]'
                          : 'bg-[#472817] text-[#fef3c7]'
                      }`}
                    >
                      #{leader.position}
                    </span>
                    <LeaderMiniAvatar entry={leader} />
                    <span className="max-w-[105px] truncate font-heading font-extrabold">
                      {leader.displayName}
                    </span>
                    <span className="hidden text-[11px] font-bold text-[#78472a] md:inline">
                      ({leader.rank.titleVi})
                    </span>
                    <span className="font-pixel text-base leading-none font-bold text-[#065f46] tabular-nums">
                      {leader.totalScore.toLocaleString('vi-VN')} đ
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-1 items-center gap-1.5 text-xs font-bold text-[#fef3c7]">
              <Sparkles className="h-3.5 w-3.5 text-[#fbbf24]" strokeWidth={2.4} />
              <span>Ngôi Quốc Vương đang chờ Hiệp Sĩ đầu tiên chinh phục!</span>
            </div>
          )}

          <Link
            href="/leaderboard"
            onClick={() => playClick()}
            className="rpg-btn-gold pixel-arcade-btn inline-flex h-8 items-center gap-1.5 px-2.5 font-heading text-xs font-extrabold"
          >
            <Trophy className="h-3.5 w-3.5 text-[#78350f]" strokeWidth={2.4} />
            <span>Bảng Vàng</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
