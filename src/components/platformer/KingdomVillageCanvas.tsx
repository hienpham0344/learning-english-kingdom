'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
  getMonsterSpriteUrl,
} from '@/lib/constants';
import {
  createVillageWorld,
  handleVillageCanvasTap,
  playPortalSfx,
  renderVillageWorld,
  stepVillageWorld,
} from '@/lib/platformer';
import { playClick } from '@/lib/sound-8bit';
import type {
  LeaderboardResponse,
  PlayerProfile,
  StageSummary,
} from '@/types/kingdom';
import {
  PixelButton,
  PixelFrame,
  PixelStars,
} from '@/components/pixel/PixelFrame';
import { TouchGamepad } from '@/components/platformer/TouchGamepad';

export interface KingdomVillageCanvasProps {
  player: PlayerProfile;
  stages: StageSummary[];
  sessionName: string;
  npcName?: string;
  npcGreeting?: string;
  npcAvatarUrl?: string;
  isModalOpen?: boolean;
  onSelectStage: (stage: StageSummary) => void;
  onOpenRules: () => void;
}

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

export function KingdomVillageCanvas({
  player,
  stages,
  sessionName,
  npcName = DEFAULT_NPC_NAME,
  npcAvatarUrl = NPC_TEACHER_SPRITE,
  isModalOpen = false,
  onSelectStage,
  onOpenRules,
}: KingdomVillageCanvasProps) {
  const router = useRouter();

  const publishedStages = useMemo(
    () =>
      stages
        .filter((st) => st.isPublished !== false)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [stages],
  );

  const totalEarnedStars = useMemo(
    () => publishedStages.reduce((acc, st) => acc + (st.stars || 0), 0),
    [publishedStages],
  );
  const maxPossibleStars = publishedStages.length * 3;
  const clearedCount = useMemo(
    () => publishedStages.filter((st) => st.cleared).length,
    [publishedStages],
  );

  const [topKingName, setTopKingName] = useState<string | null>(null);
  const [villageCoins, setVillageCoins] = useState(0);
  const [nearbyPortalStage, setNearbyPortalStage] =
    useState<StageSummary | null>(null);
  const [nearTeacherNpc, setNearTeacherNpc] = useState(false);
  const [nearLeaderboardMonument, setNearLeaderboardMonument] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<ReturnType<typeof createVillageWorld> | null>(null);
  const hasPlayerMovedRef = useRef(false);
  const portalEnterLockRef = useRef(false);

  const nearbyPortalRef = useRef<StageSummary | null>(null);
  const nearTeacherRef = useRef(false);
  const nearMonumentRef = useRef(false);

  const onSelectStageRef = useRef(onSelectStage);
  onSelectStageRef.current = onSelectStage;
  const onOpenRulesRef = useRef(onOpenRules);
  onOpenRulesRef.current = onOpenRules;
  const isModalOpenRef = useRef(isModalOpen);
  isModalOpenRef.current = isModalOpen;

  // Combined keyboard + touch input state
  const keysRef = useRef({
    left: false,
    right: false,
    jumpHeld: false,
    jumpQueued: false,
    interactQueued: false,
  });
  const touchRef = useRef({
    left: false,
    right: false,
    jumpHeld: false,
    jumpQueued: false,
    interactQueued: false,
  });

  const enterStageOnce = useCallback(
    (stage: StageSummary, skipSfx = false) => {
      if (portalEnterLockRef.current) return;
      portalEnterLockRef.current = true;
      if (!skipSfx) {
        playPortalSfx();
      }
      onSelectStageRef.current(stage);
    },
    [],
  );

  // Poll GET /api/leaderboard every 5s for live Top 1 Quốc Vương on Bia Đá Phong Thần
  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;

    const loadLeaderboard = async () => {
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
        const king =
          data.entries.find((e) => e.position === 1) ?? data.entries[0] ?? null;
        const nextKingName = king ? king.displayName : null;
        setTopKingName(nextKingName);
      } catch {
        // Ignore aborted or transient fetch errors
      }
    };

    loadLeaderboard();
    const timer = window.setInterval(loadLeaderboard, 5000);

    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(timer);
    };
  }, []);

  // Build Village World when stages / knight identity changes
  const stagesSignature = useMemo(
    () =>
      publishedStages
        .map((s) => `${s.id}:${s.stars}:${s.bestScore}:${s.cleared ? 1 : 0}`)
        .join('|'),
    [publishedStages],
  );

  useEffect(() => {
    portalEnterLockRef.current = false;
    hasPlayerMovedRef.current = false;
    worldRef.current = createVillageWorld({
      stages: publishedStages,
      playerAvatarId: player.avatarId,
      playerName: player.displayName,
      npcName,
      topKingName,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.avatarId, player.displayName, npcName]);

  // Live-patch stages & topKingName on existing VillageWorldState without resetting walking player position
  useEffect(() => {
    if (!worldRef.current) return;
    worldRef.current.stages = publishedStages;
    worldRef.current.topKingName = topKingName;
  }, [topKingName, publishedStages, stagesSignature]);

  // Physical Keyboard Listeners (A/D, ArrowLeft/Right, W/Space/ArrowUp, E/Enter)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isModalOpenRef.current || isEditableElement(e.target)) return;

      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault();
        keysRef.current.left = true;
        hasPlayerMovedRef.current = true;
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        keysRef.current.right = true;
        hasPlayerMovedRef.current = true;
      } else if (code === 'Space' || code === 'KeyW') {
        if (
          code === 'Space' &&
          e.target instanceof HTMLElement &&
          (e.target.tagName === 'BUTTON' || e.target.tagName === 'A')
        ) {
          return;
        }
        e.preventDefault();
        if (!e.repeat) {
          keysRef.current.jumpQueued = true;
        }
        keysRef.current.jumpHeld = true;
        hasPlayerMovedRef.current = true;
      } else if (code === 'ArrowUp') {
        e.preventDefault();
        if (!e.repeat) {
          // MapleStory feel: pressing ArrowUp right on a Stage Portal warps inside; otherwise jumps!
          if (nearbyPortalRef.current) {
            keysRef.current.interactQueued = true;
          } else {
            keysRef.current.jumpQueued = true;
            keysRef.current.jumpHeld = true;
          }
        } else if (!nearbyPortalRef.current) {
          keysRef.current.jumpHeld = true;
        }
        hasPlayerMovedRef.current = true;
      } else if (code === 'KeyE' || code === 'Enter') {
        if (
          code === 'Enter' &&
          e.target instanceof HTMLElement &&
          (e.target.tagName === 'BUTTON' || e.target.tagName === 'A')
        ) {
          return;
        }
        e.preventDefault();
        if (!e.repeat) {
          keysRef.current.interactQueued = true;
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') {
        keysRef.current.left = false;
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        keysRef.current.right = false;
      } else if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        keysRef.current.jumpHeld = false;
      }
    };

    const clearAllKeys = () => {
      keysRef.current.left = false;
      keysRef.current.right = false;
      keysRef.current.jumpHeld = false;
      keysRef.current.jumpQueued = false;
      keysRef.current.interactQueued = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearAllKeys);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearAllKeys);
    };
  }, []);

  // Main 60fps Village Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const viewport = viewportRef.current;
    if (!canvas || !viewport) return;

    let viewW = Math.max(320, viewport.clientWidth || 960);
    let viewH = Math.max(460, viewport.clientHeight || 530);

    const syncCanvasSize = () => {
      if (!canvas || !viewport) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewW = Math.max(320, viewport.clientWidth || 960);
      viewH = Math.max(460, viewport.clientHeight || 530);
      canvas.width = Math.floor(viewW * dpr);
      canvas.height = Math.floor(viewH * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;
      }
    };

    syncCanvasSize();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => syncCanvasSize());
      resizeObserver.observe(viewport);
    } else {
      window.addEventListener('resize', syncCanvasSize);
    }

    let rafId = 0;
    let lastMs = performance.now();

    const frame = (nowMs: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      const world = worldRef.current;
      if (world) {
        const paused = isModalOpenRef.current;
        const jumpJustPressed =
          !paused && (keysRef.current.jumpQueued || touchRef.current.jumpQueued);
        const interactJustPressed =
          !paused &&
          (keysRef.current.interactQueued || touchRef.current.interactQueued);

        keysRef.current.jumpQueued = false;
        touchRef.current.jumpQueued = false;
        keysRef.current.interactQueued = false;
        touchRef.current.interactQueued = false;

        const input = {
          left: !paused && (keysRef.current.left || touchRef.current.left),
          right: !paused && (keysRef.current.right || touchRef.current.right),
          jumpHeld:
            !paused && (keysRef.current.jumpHeld || touchRef.current.jumpHeld),
          jumpJustPressed,
          interactJustPressed,
        };

        const events = stepVillageWorld(world, input, dtSec);

        if (events.coinsCollectedDelta > 0) {
          setVillageCoins((c) => c + events.coinsCollectedDelta);
        }

        // Sync proximity HUD without 60fps re-renders
        const nextPortalId = events.nearbyPortalStage?.id ?? null;
        const prevPortalId = nearbyPortalRef.current?.id ?? null;
        if (nextPortalId !== prevPortalId) {
          nearbyPortalRef.current = events.nearbyPortalStage;
          setNearbyPortalStage(events.nearbyPortalStage);
        }
        if (events.nearTeacherNpc !== nearTeacherRef.current) {
          nearTeacherRef.current = events.nearTeacherNpc;
          setNearTeacherNpc(events.nearTeacherNpc);
        }
        if (events.nearLeaderboardMonument !== nearMonumentRef.current) {
          nearMonumentRef.current = events.nearLeaderboardMonument;
          setNearLeaderboardMonument(events.nearLeaderboardMonument);
        }

        // Handle World Triggers (Portal / NPC Cô Giáo / Bia Đá Phong Thần)
        if (events.triggeredStage) {
          enterStageOnce(events.triggeredStage, true);
        } else if (interactJustPressed && events.nearbyPortalStage) {
          enterStageOnce(events.nearbyPortalStage);
        } else if (
          events.triggeredTeacherNpc ||
          (interactJustPressed && events.nearTeacherNpc)
        ) {
          playClick();
          onOpenRulesRef.current();
        } else if (
          events.triggeredLeaderboard ||
          (interactJustPressed && events.nearLeaderboardMonument)
        ) {
          playClick();
          router.push('/leaderboard');
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          renderVillageWorld(ctx, world, viewW, viewH);
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener('resize', syncCanvasSize);
      }
    };
  }, [enterStageOnce, router]);

  // Direct Canvas Click / Tap Handler for Portals, NPC Cô Giáo, and Bia Đá Phong Thần
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    const canvas = canvasRef.current;
    if (!world || !canvas) return;

    const rect = canvas.getBoundingClientRect();
    const canvasX = e.clientX - rect.left;
    const canvasY = e.clientY - rect.top;

    const hit = handleVillageCanvasTap(
      world,
      canvasX,
      canvasY,
      rect.width,
      rect.height,
    );

    if (hit.clickedStage) {
      enterStageOnce(hit.clickedStage);
    } else if (hit.clickedTeacherNpc) {
      playClick();
      onOpenRules();
    } else if (hit.clickedLeaderboard) {
      playClick();
      router.push('/leaderboard');
    }
  };

  // Context-Sensitive TouchGamepad Interact Label
  const interactAction = useMemo(() => {
    if (nearbyPortalStage) {
      return {
        label: '⚡ VÀO CỔNG',
        variant: 'portal' as const,
        run: () => enterStageOnce(nearbyPortalStage),
      };
    }
    if (nearTeacherNpc) {
      return {
        label: '👩‍🏫 NÓI CHUYỆN',
        variant: 'npc' as const,
        run: () => {
          playClick();
          onOpenRules();
        },
      };
    }
    if (nearLeaderboardMonument) {
      return {
        label: '🏆 BẢNG VÀNG',
        variant: 'monument' as const,
        run: () => {
          playClick();
          router.push('/leaderboard');
        },
      };
    }
    return null;
  }, [
    nearbyPortalStage,
    nearTeacherNpc,
    nearLeaderboardMonument,
    enterStageOnce,
    onOpenRules,
    router,
  ]);

  const handleLeftChange = useCallback((pressed: boolean) => {
    touchRef.current.left = pressed;
    if (pressed) hasPlayerMovedRef.current = true;
  }, []);

  const handleRightChange = useCallback((pressed: boolean) => {
    touchRef.current.right = pressed;
    if (pressed) hasPlayerMovedRef.current = true;
  }, []);

  const handleJumpPress = useCallback(() => {
    touchRef.current.jumpHeld = true;
    touchRef.current.jumpQueued = true;
    hasPlayerMovedRef.current = true;
  }, []);

  const handleJumpRelease = useCallback(() => {
    touchRef.current.jumpHeld = false;
  }, []);

  return (
    <section className="mx-auto w-full max-w-6xl px-2.5 pt-3 pb-6 sm:px-5 sm:pt-4">
      {/* Quick Teleport Strip + Village Progress Summary */}
      <PixelFrame variant="royal" className="mb-3 p-2.5 sm:p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-400/25 pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-amber-300/70 bg-amber-400/15 px-2.5 py-0.5 font-pixel text-base tracking-wider text-amber-200 uppercase">
              🏘️ LÀNG PHƯỚC TÂN • {sessionName}
            </span>
            <span className="text-xs font-bold text-slate-200 sm:text-sm">
              ⭐ {totalEarnedStars}/{maxPossibleStars} Sao • 🏰 Đã qua{' '}
              {clearedCount}/{publishedStages.length} Ải
              {villageCoins > 0 ? ` • 🪙 +${villageCoins} Xu làng` : ''}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold text-indigo-200">
            <button
              type="button"
              onClick={() => {
                playClick();
                onOpenRules();
              }}
              className="cursor-pointer rounded-lg border border-sky-300/60 bg-sky-500/20 px-2.5 py-1 font-extrabold text-sky-100 transition hover:bg-sky-500/35"
            >
              👩‍🏫 Hỏi Cô Giáo
            </button>
          </div>
        </div>

        {/* 1-Click Quick Stage Warp Pills */}
        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="shrink-0 text-xs font-extrabold text-amber-300 sm:text-sm">
            🗺️ Dịch chuyển nhanh:
          </span>
          {publishedStages.map((stage, index) => {
            const shortTitle = stage.title.replace(/^Ải\s*\d+\s*:\s*/i, '');
            const isNearby = nearbyPortalStage?.id === stage.id;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => enterStageOnce(stage)}
                className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-extrabold transition sm:text-sm ${
                  stage.isRoyalArena
                    ? 'border-amber-300/90 bg-gradient-to-r from-amber-500/30 to-rose-600/35 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.3)] hover:from-amber-400/45 hover:to-rose-500/45'
                    : isNearby
                      ? 'border-emerald-300 bg-emerald-500/30 text-emerald-100'
                      : 'border-indigo-400/55 bg-[#101836] text-slate-100 hover:border-amber-300/80 hover:bg-[#17234d]'
                }`}
              >
                <span>
                  {stage.isRoyalArena ? '👑' : `${index + 1}.`} {shortTitle}
                </span>
                {stage.stars > 0 && (
                  <span className="rounded bg-amber-400/20 px-1 text-[11px] text-amber-300">
                    {'⭐'.repeat(Math.min(3, stage.stars))}
                  </span>
                )}
                {stage.cleared && stage.stars === 0 && (
                  <span className="text-emerald-300">✓</span>
                )}
              </button>
            );
          })}
        </div>
      </PixelFrame>

      {/* Main 2D Side-Scrolling Village Viewport */}
      <PixelFrame
        variant="gold"
        className="relative overflow-hidden bg-[#0b132b] p-1 sm:p-1.5"
      >
        <div
          ref={viewportRef}
          className="relative h-[490px] w-full overflow-hidden rounded-lg border-2 border-amber-300/45 bg-[#162447] sm:h-[545px]"
        >
          {/* Live 60fps 2D Village World Canvas */}
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            className="pixel-art block h-full w-full cursor-pointer"
          />

          {/* Top-Left Village Adventure Guide Pill */}
          <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 hidden max-w-md items-center gap-2 rounded-xl border-2 border-indigo-300/60 bg-slate-950/80 px-3 py-1.5 text-xs font-bold text-slate-100 shadow-lg backdrop-blur-xs md:flex">
            <span>🏃 Điều khiển Hiệp Sĩ chạy qua Làng &amp; nhảy vào Cổng Ải!</span>
          </div>

          {/* Top-Right Live Quốc Vương & Leaderboard Mini Pill */}
          <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-2 rounded-xl border-2 border-amber-300/80 bg-slate-950/85 px-3 py-1.5 text-xs font-extrabold text-amber-200 shadow-lg backdrop-blur-xs sm:text-sm">
            <span>
              👑 Vua hiện tại:{' '}
              <strong className="text-white">
                {topKingName || 'Đang chờ Hiệp Sĩ #1'}
              </strong>
            </span>
            <span className="text-amber-400/50">|</span>
            <Link
              href="/leaderboard"
              onClick={() => playClick()}
              className="rounded-md bg-amber-400/20 px-2 py-0.5 text-amber-200 underline-offset-2 transition hover:bg-amber-400/35 hover:underline"
            >
              🏆 Xem Bảng Phong Thần
            </Link>
          </div>

          {/* Contextual HUD Banner: Standing at a MapleStory Stage Portal */}
          {nearbyPortalStage && (
            <div className="animate-rpg-float absolute top-14 left-1/2 z-20 w-[94%] max-w-lg -translate-x-1/2 sm:top-16">
              <div
                className={`rounded-2xl border-3 p-3 shadow-[0_12px_35px_rgba(0,0,0,0.85)] backdrop-blur-xs sm:p-3.5 ${
                  nearbyPortalStage.isRoyalArena
                    ? 'border-amber-300 bg-gradient-to-r from-[#1f102e]/95 via-[#2a153d]/95 to-[#1b1130]/95'
                    : 'border-emerald-300 bg-[#0b132b]/95'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-amber-300/75 bg-slate-950/90 p-1.5">
                    <img
                      src={
                        nearbyPortalStage.monsterSpriteUrl ||
                        getMonsterSpriteUrl(nearbyPortalStage.monsterSprite)
                      }
                      alt={nearbyPortalStage.monsterName}
                      className="pixel-art h-11 w-11 object-contain"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-pixel text-xs tracking-wider text-amber-200 uppercase">
                        {nearbyPortalStage.isRoyalArena
                          ? '👑 ĐẤU TRƯỜNG TRÙM CUỐI'
                          : '🌀 CỔNG ẢI ĐI CẢNH'}
                      </span>
                      <PixelStars stars={nearbyPortalStage.stars || 0} size="sm" />
                      <span className="text-xs font-bold text-emerald-300">
                        Kỷ lục: {nearbyPortalStage.bestScore || 0} điểm
                      </span>
                    </div>

                    <h3 className="mt-0.5 truncate text-base font-extrabold text-white sm:text-lg">
                      {nearbyPortalStage.title}
                    </h3>
                    <p className="truncate text-xs font-bold text-amber-200 sm:text-sm">
                      👾 Quái canh cổng: {nearbyPortalStage.monsterName} •{' '}
                      {nearbyPortalStage.questionCount} câu hỏi
                    </p>
                  </div>

                  <div className="shrink-0">
                    <PixelButton
                      variant={
                        nearbyPortalStage.isRoyalArena ? 'gold' : 'emerald'
                      }
                      size="md"
                      onClick={() => enterStageOnce(nearbyPortalStage)}
                      className="whitespace-nowrap shadow-[0_0_20px_rgba(52,211,153,0.45)]"
                    >
                      ⚔️ VÀO MÀN ĐI CẢNH [E]
                    </PixelButton>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Contextual HUD Banner: Standing near NPC Cô Giáo */}
          {!nearbyPortalStage && nearTeacherNpc && (
            <div className="absolute top-14 left-1/2 z-20 w-[92%] max-w-md -translate-x-1/2 sm:top-16">
              <div className="flex items-center justify-between gap-3 rounded-2xl border-3 border-sky-300 bg-[#0b1530]/95 px-3.5 py-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.8)] backdrop-blur-xs">
                <div className="flex items-center gap-2.5">
                  <img
                    src={npcAvatarUrl}
                    alt={npcName}
                    className="pixel-art h-10 w-10 rounded-lg border border-amber-300/70 bg-slate-950 p-0.5 object-contain"
                  />
                  <p className="text-xs font-extrabold text-sky-100 sm:text-sm">
                    👩‍🏫 Nhấn <span className="text-amber-300">[E]</span> hoặc bấm
                    vào Cô Giáo để xem hướng dẫn!
                  </p>
                </div>
                <PixelButton
                  variant="royal"
                  size="sm"
                  onClick={() => onOpenRules()}
                  className="shrink-0"
                >
                  📖 Xem [E]
                </PixelButton>
              </div>
            </div>
          )}

          {/* Contextual HUD Banner: Standing near Bia Đá Phong Thần */}
          {!nearbyPortalStage && !nearTeacherNpc && nearLeaderboardMonument && (
            <div className="absolute top-14 left-1/2 z-20 w-[92%] max-w-md -translate-x-1/2 sm:top-16">
              <div className="flex items-center justify-between gap-3 rounded-2xl border-3 border-amber-300 bg-[#1a1307]/95 px-3.5 py-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.8)] backdrop-blur-xs">
                <p className="text-xs font-extrabold text-amber-100 sm:text-sm">
                  🏆 Bia Đá Phong Thần • Quốc Vương:{' '}
                  <span className="text-amber-300">
                    {topKingName || 'Chưa có Vua'}
                  </span>
                </p>
                <PixelButton
                  variant="gold"
                  size="sm"
                  onClick={() => router.push('/leaderboard')}
                  className="shrink-0"
                >
                  👑 Xem Bảng [E]
                </PixelButton>
              </div>
            </div>
          )}

          {/* Bottom Tactile On-Screen Arcade Controls + Desktop Keyboard Legend */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
            <TouchGamepad
              disabled={isModalOpen}
              onLeftChange={handleLeftChange}
              onRightChange={handleRightChange}
              onJumpPress={handleJumpPress}
              onJumpRelease={handleJumpRelease}
              onInteract={interactAction?.run}
              interactLabel={interactAction?.label ?? null}
              interactVariant={interactAction?.variant ?? 'portal'}
              keyboardHint="⬅️➡️ Di chuyển • Space/W Nhảy đúp • ⬆️/E Vào cổng"
            />
          </div>
        </div>
      </PixelFrame>
    </section>
  );
}
