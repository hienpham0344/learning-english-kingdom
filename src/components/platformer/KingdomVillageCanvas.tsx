'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DEFAULT_NPC_NAME } from '@/lib/constants';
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
import { PixelStars } from '@/components/pixel/PixelFrame';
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

const SHORT_STAGE_LABELS: Record<string, string> = {
  'unit-1-my-new-school': 'Unit 1',
  'unit-2-my-house': 'Unit 2',
  'unit-3-my-friends': 'Unit 3',
  'boss-present-simple': 'Hiện Tại Đơn',
  'boss-present-continuous': 'Tiếp Diễn',
  'royal-arena-boss': 'Đấu Trường',
};

function getShortStageLabel(stage: StageSummary): string {
  const mapped = SHORT_STAGE_LABELS[stage.slug] ?? SHORT_STAGE_LABELS[stage.id];
  if (mapped) return mapped;
  return stage.title.replace(/^Ải\s*\d+\s*:\s*/i, '').trim();
}

export function KingdomVillageCanvas({
  player,
  stages,
  npcName = DEFAULT_NPC_NAME,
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

  const [topKingName, setTopKingName] = useState<string | null>(null);
  const [nearbyPortalStage, setNearbyPortalStage] =
    useState<StageSummary | null>(null);
  const [nearTeacherNpc, setNearTeacherNpc] = useState(false);
  const [nearLeaderboardMonument, setNearLeaderboardMonument] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<ReturnType<typeof createVillageWorld> | null>(null);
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
        setTopKingName(king ? king.displayName : null);
      } catch {
        // Ignore transient fetch errors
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

  const stagesSignature = useMemo(
    () =>
      publishedStages
        .map((s) => `${s.id}:${s.stars}:${s.bestScore}:${s.cleared ? 1 : 0}`)
        .join('|'),
    [publishedStages],
  );

  useEffect(() => {
    portalEnterLockRef.current = false;
    worldRef.current = createVillageWorld({
      stages: publishedStages,
      playerAvatarId: player.avatarId,
      playerName: player.displayName,
      npcName,
      topKingName,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.avatarId, player.displayName, npcName]);

  useEffect(() => {
    if (!worldRef.current) return;
    worldRef.current.stages = publishedStages;
    worldRef.current.topKingName = topKingName;
  }, [topKingName, publishedStages, stagesSignature]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isModalOpenRef.current || isEditableElement(e.target)) return;

      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault();
        keysRef.current.left = true;
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        keysRef.current.right = true;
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
      } else if (code === 'ArrowUp') {
        e.preventDefault();
        if (!e.repeat) {
          if (nearbyPortalRef.current) {
            keysRef.current.interactQueued = true;
          } else {
            keysRef.current.jumpQueued = true;
            keysRef.current.jumpHeld = true;
          }
        } else if (!nearbyPortalRef.current) {
          keysRef.current.jumpHeld = true;
        }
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

  useEffect(() => {
    const canvas = canvasRef.current;
    const viewport = viewportRef.current;
    if (!canvas || !viewport) return;

    let viewW = Math.max(320, viewport.clientWidth || 960);
    let viewH = Math.max(480, viewport.clientHeight || 560);

    const syncCanvasSize = () => {
      if (!canvas || !viewport) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewW = Math.max(320, viewport.clientWidth || 960);
      viewH = Math.max(480, viewport.clientHeight || 560);
      canvas.width = Math.floor(viewW * dpr);
      canvas.height = Math.floor(viewH * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;
        if (worldRef.current) {
          renderVillageWorld(ctx, worldRef.current, viewW, viewH);
        }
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

  const interactAction = useMemo(() => {
    if (nearbyPortalStage) {
      return {
        label: 'Vào màn',
        variant: 'portal' as const,
        run: () => enterStageOnce(nearbyPortalStage),
      };
    }
    if (nearTeacherNpc) {
      return {
        label: 'Hướng dẫn',
        variant: 'npc' as const,
        run: () => {
          playClick();
          onOpenRules();
        },
      };
    }
    if (nearLeaderboardMonument) {
      return {
        label: 'Bảng xếp hạng',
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
  }, []);

  const handleRightChange = useCallback((pressed: boolean) => {
    touchRef.current.right = pressed;
  }, []);

  const handleJumpPress = useCallback(() => {
    touchRef.current.jumpHeld = true;
    touchRef.current.jumpQueued = true;
  }, []);

  const handleJumpRelease = useCallback(() => {
    touchRef.current.jumpHeld = false;
  }, []);

  return (
    <section className="mx-auto w-full max-w-6xl px-3 py-3 sm:px-5 sm:py-4">
      {/* Generous full-screen spacious 2D Village Canvas */}
      <div
        ref={viewportRef}
        className="relative h-[520px] w-full overflow-hidden rounded-xl border border-slate-800 bg-[#0d121d] sm:h-[580px]"
      >
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="pixel-art block h-full w-full cursor-pointer"
        />

        {/* Sleek compact bottom-center Contextual Interaction Pill */}
        {nearbyPortalStage && (
          <div className="absolute bottom-14 left-1/2 z-20 flex max-w-[92%] -translate-x-1/2 items-center gap-3 rounded-xl border border-slate-700 bg-slate-900/95 px-4 py-2.5 shadow-xl backdrop-blur-sm md:bottom-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold text-slate-100">
                  {nearbyPortalStage.title}
                </span>
                <PixelStars stars={nearbyPortalStage.stars || 0} size="sm" />
              </div>
              {nearbyPortalStage.bestScore > 0 && (
                <p className="text-xs text-slate-400">
                  Kỷ lục: {nearbyPortalStage.bestScore.toLocaleString('vi-VN')} đ
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => enterStageOnce(nearbyPortalStage)}
              className="h-8 shrink-0 cursor-pointer rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400"
            >
              Vào màn [E]
            </button>
          </div>
        )}

        {!nearbyPortalStage && nearTeacherNpc && (
          <div className="absolute bottom-14 left-1/2 z-20 flex max-w-[92%] -translate-x-1/2 items-center gap-3 rounded-xl border border-slate-700 bg-slate-900/95 px-4 py-2.5 shadow-xl backdrop-blur-sm md:bottom-4">
            <span className="truncate text-sm font-medium text-slate-200">
              {npcName}
            </span>
            <button
              type="button"
              onClick={() => {
                playClick();
                onOpenRules();
              }}
              className="h-8 shrink-0 cursor-pointer rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400"
            >
              Luật chơi [E]
            </button>
          </div>
        )}

        {!nearbyPortalStage && !nearTeacherNpc && nearLeaderboardMonument && (
          <div className="absolute bottom-14 left-1/2 z-20 flex max-w-[92%] -translate-x-1/2 items-center gap-3 rounded-xl border border-slate-700 bg-slate-900/95 px-4 py-2.5 shadow-xl backdrop-blur-sm md:bottom-4">
            <span className="truncate text-sm font-medium text-slate-200">
              {topKingName
                ? `Bảng xếp hạng · Dẫn đầu: ${topKingName}`
                : 'Bảng xếp hạng lớp'}
            </span>
            <button
              type="button"
              onClick={() => {
                playClick();
                router.push('/leaderboard');
              }}
              className="h-8 shrink-0 cursor-pointer rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400"
            >
              Xem bảng [E]
            </button>
          </div>
        )}

        {/* Mobile Touch Gamepad (hidden on desktop md:hidden) */}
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
          />
        </div>
      </div>

      {/* Quiet single-line controls & quick-warp strip below canvas */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-1 text-xs text-slate-400">
        <span className="hidden md:inline">
          Di chuyển: A/D hoặc Phím mũi tên · Nhảy: Space · Tương tác: E
        </span>

        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          {publishedStages.map((stage, index) => (
            <React.Fragment key={stage.id}>
              {index > 0 && (
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
              )}
              <button
                type="button"
                onClick={() => enterStageOnce(stage)}
                className={`cursor-pointer transition-colors hover:text-amber-400 ${
                  nearbyPortalStage?.id === stage.id
                    ? 'font-semibold text-amber-400'
                    : stage.cleared
                      ? 'text-slate-300'
                      : 'text-slate-400'
                }`}
              >
                {getShortStageLabel(stage)}
              </button>
            </React.Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}
