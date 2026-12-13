'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Crown,
  Play,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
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

function StageMonsterThumb({ stage }: { stage: StageSummary }) {
  const [worldFailed, setWorldFailed] = useState(false);

  useEffect(() => {
    setWorldFailed(false);
  }, [stage.monsterSprite, stage.monsterSpriteUrl]);

  const fallbackSrc =
    stage.monsterSpriteUrl || getMonsterSpriteUrl(stage.monsterSprite);
  const src =
    !worldFailed && stage.monsterSprite
      ? `/world/monsters/${stage.monsterSprite}.png`
      : fallbackSrc;

  return (
    <img
      src={src}
      alt={stage.monsterName}
      onError={() => {
        if (!worldFailed) setWorldFailed(true);
      }}
      className="pixel-art h-14 w-14 shrink-0 object-contain transition-transform group-hover:scale-110"
    />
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
      onError={() => {
        if (!failed) setFailed(true);
      }}
      className="pixel-art h-7 w-7 shrink-0 object-contain"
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
  npcAvatarUrl = NPC_TEACHER_SPRITE,
  isModalOpen = false,
  onSelectStage,
}: StageSelectMapProps) {
  const [teacherImgFailed, setTeacherImgFailed] = useState(false);
  const [topLeaders, setTopLeaders] = useState<LeaderboardEntry[]>([]);

  const visibleStages = useMemo(() => {
    const published = stages.filter((s) => s.isPublished !== false);
    const list = published.length > 0 ? published : stages;
    return [...list].sort((a, b) => a.sortOrder - b.sortOrder);
  }, [stages]);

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

  // Press 1..6 to immediately launch stage in 0.1s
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

      if (num >= 1 && num <= visibleStages.length) {
        e.preventDefault();
        playPortalSfx();
        onSelectStage(visibleStages[num - 1]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, visibleStages, onSelectStage]);

  const useWorldTeacher =
    (!npcAvatarUrl || npcAvatarUrl === NPC_TEACHER_SPRITE) && !teacherImgFailed;
  const teacherSrc = useWorldTeacher
    ? '/world/actors/teacher.png'
    : npcAvatarUrl || NPC_TEACHER_SPRITE;

  const handleLaunchStage = (stage: StageSummary) => {
    playPortalSfx();
    onSelectStage(stage);
  };

  return (
    <section
      aria-label="Bản đồ chọn ải Tiểu Vương Quốc Phước Tân"
      className="relative flex h-dvh w-screen flex-col overflow-y-auto bg-gradient-to-b from-[#bae6fd] via-[#e0f2fe] to-[#dcfce7] px-3 pt-16 pb-4 sm:px-6 sm:pt-20 sm:pb-5"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between gap-3.5">
        {/* 1. Cô Giáo Welcome Banner (1 slim clean white pill at top) */}
        <div className="flex items-center gap-3 rounded-2xl border-2 border-sky-200 bg-white/95 px-3.5 py-2.5 shadow-[0_4px_0_#bae6fd] sm:px-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-amber-200 bg-amber-50 p-1">
            <img
              src={teacherSrc}
              onError={() => {
                if (!teacherImgFailed) setTeacherImgFailed(true);
              }}
              alt={npcName}
              className="pixel-art h-full w-full object-contain"
            />
          </div>
          <p className="text-xs leading-relaxed font-bold text-slate-700 sm:text-sm">
            Chào{' '}
            <span className="font-extrabold text-sky-700">
              {player.displayName}
            </span>
            ! Chọn 1 vùng đất bên dưới rồi dùng phím{' '}
            <kbd className="inline-flex items-center gap-0.5 rounded-md border border-slate-300 bg-slate-100 px-1.5 py-0.5 align-middle text-[11px] font-extrabold text-slate-800">
              <ArrowLeft className="h-3 w-3" strokeWidth={2.5} />
              <ArrowRight className="h-3 w-3" strokeWidth={2.5} />
            </kbd>{' '}
            +{' '}
            <kbd className="inline-flex items-center rounded-md border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[11px] font-extrabold text-slate-800">
              Space
            </kbd>{' '}
            nhảy húc khối đáp án đúng để đánh bay quái vật nhé!
          </p>
        </div>

        {/* 2. Clean 6-Node Adventure Path */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 sm:gap-4">
          {visibleStages.map((stage, idx) => {
            const stageNum = idx + 1;
            const isBossStage = stage.isRoyalArena || stageNum === 6;
            const earnedStars = Math.max(0, Math.min(3, stage.stars || 0));

            return (
              <div
                key={stage.id}
                role="button"
                tabIndex={0}
                onClick={() => handleLaunchStage(stage)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleLaunchStage(stage);
                  }
                }}
                aria-label={`Ải ${stageNum}: ${stage.title}`}
                className={`group flex cursor-pointer flex-col justify-between rounded-2xl border-2 p-4 transition select-none hover:-translate-y-0.5 ${
                  isBossStage
                    ? 'border-amber-300 bg-[#fffdf8] shadow-[0_4px_0_#fcd34d] hover:border-amber-400'
                    : stage.cleared
                      ? 'border-emerald-300 bg-white shadow-[0_4px_0_#a7f3d0] hover:border-emerald-400'
                      : 'border-sky-200 bg-white shadow-[0_4px_0_#bae6fd] hover:border-sky-400'
                }`}
              >
                {/* Top Row: Stage Badge + 3 Clean SVG Stars */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${
                      isBossStage
                        ? 'border-amber-300 bg-amber-100 text-amber-900'
                        : stage.cleared
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-sky-200 bg-sky-50 text-sky-800'
                    }`}
                  >
                    {isBossStage && (
                      <Crown className="h-3.5 w-3.5 text-amber-600" strokeWidth={2.4} />
                    )}
                    <span>
                      {isBossStage
                        ? `Ải ${stageNum} · Trùm Hoàng Gia`
                        : `Ải ${stageNum}`}
                    </span>
                  </span>

                  <div
                    className="flex items-center gap-1"
                    aria-label={`${earnedStars} trên 3 sao`}
                  >
                    {[0, 1, 2].map((starIdx) => {
                      const active = starIdx < earnedStars;
                      return (
                        <Star
                          key={starIdx}
                          className={`h-4 w-4 ${
                            active
                              ? 'fill-amber-400 text-amber-500'
                              : 'fill-slate-100 text-slate-300'
                          }`}
                          strokeWidth={2.2}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Middle Row: Crisp 56x56 Monster Sprite + Stage Title + Monster Name */}
                <div className="my-3 flex items-center gap-3.5">
                  <div
                    className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 p-1 ${
                      isBossStage
                        ? 'border-amber-200 bg-amber-50/80'
                        : 'border-sky-100 bg-sky-50/70'
                    }`}
                  >
                    <StageMonsterThumb stage={stage} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h2 className="line-clamp-2 text-sm leading-snug font-extrabold text-slate-900 sm:text-base">
                      {stage.title}
                    </h2>
                    <p className="mt-0.5 truncate text-xs font-bold text-slate-500">
                      {stage.monsterName}
                    </p>
                  </div>
                </div>

                {/* Bottom Row: Best Score + Clean Chơi ngay Button */}
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <span className="text-xs font-extrabold text-slate-600 tabular-nums">
                    Kỷ lục:{' '}
                    <strong className="text-slate-900">
                      {(stage.bestScore || 0).toLocaleString('vi-VN')} đ
                    </strong>
                  </span>

                  <span
                    className={`inline-flex h-9 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-extrabold transition group-active:translate-y-[2px] group-active:shadow-none ${
                      isBossStage
                        ? 'border-amber-500 bg-amber-400 text-slate-900 shadow-[0_3px_0_#d97706] group-hover:bg-amber-300'
                        : 'border-emerald-600 bg-emerald-500 text-white shadow-[0_3px_0_#059669] group-hover:bg-emerald-400'
                    }`}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" strokeWidth={2.3} />
                    <span>Chơi ngay</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* 3. Compact Top-3 Vua & Tể tướng Strip at Bottom */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-amber-200 bg-white/95 px-4 py-2.5 shadow-[0_4px_0_#fde68a]">
          <div className="flex items-center gap-2">
            <Crown className="h-4 w-4 shrink-0 text-amber-500" strokeWidth={2.4} />
            <span className="text-xs font-extrabold text-slate-800 sm:text-sm">
              Vua &amp; Tể tướng:
            </span>
          </div>

          {topLeaders.length > 0 ? (
            <div className="flex flex-1 flex-wrap items-center gap-2 sm:gap-3">
              {topLeaders.map((leader) => {
                const isKing = leader.position === 1 && leader.totalScore > 0;
                return (
                  <div
                    key={leader.playerId}
                    className={`inline-flex items-center gap-2 rounded-xl border px-2.5 py-1 text-xs ${
                      isKing
                        ? 'border-amber-300 bg-amber-50 text-amber-950'
                        : 'border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                        isKing
                          ? 'bg-amber-400 text-slate-900'
                          : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {leader.position}
                    </span>
                    <LeaderMiniAvatar entry={leader} />
                    <span className="max-w-[110px] truncate font-extrabold">
                      {leader.displayName}
                    </span>
                    <span className="hidden font-bold text-slate-500 md:inline">
                      ({leader.rank.titleVi})
                    </span>
                    <span className="font-extrabold text-emerald-700 tabular-nums">
                      {leader.totalScore.toLocaleString('vi-VN')} đ
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-1 items-center gap-1.5 text-xs font-bold text-slate-600">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" strokeWidth={2.3} />
              <span>Ngôi Quốc Vương đang chờ người đầu tiên chinh phục!</span>
            </div>
          )}

          <Link
            href="/leaderboard"
            onClick={() => playClick()}
            className="inline-flex items-center gap-1 text-xs font-extrabold text-sky-700 hover:text-sky-900"
          >
            <Trophy className="h-3.5 w-3.5 text-amber-500" strokeWidth={2.3} />
            <span>Xem tất cả</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
