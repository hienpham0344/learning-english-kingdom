'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Crown,
  HelpCircle,
  Swords,
} from 'lucide-react';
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
import { BrassCornerPins, PixelStars } from '@/components/pixel/PixelFrame';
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
  const [quickMapOpen, setQuickMapOpen] = useState(true);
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
      const key = e.key;
      if (
        code === 'ArrowDown' ||
        key === 'ArrowDown'
      ) {
        e.preventDefault();
      }

      if (
        code === 'ArrowLeft' ||
        key === 'ArrowLeft' ||
        code === 'KeyA' ||
        key === 'a' ||
        key === 'A'
      ) {
        e.preventDefault();
        keysRef.current.left = true;
      } else if (
        code === 'ArrowRight' ||
        key === 'ArrowRight' ||
        code === 'KeyD' ||
        key === 'd' ||
        key === 'D'
      ) {
        e.preventDefault();
        keysRef.current.right = true;
      } else if (
        code === 'Space' ||
        key === ' ' ||
        code === 'KeyW' ||
        key === 'w' ||
        key === 'W'
      ) {
        if (
          (code === 'Space' || key === ' ') &&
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
      } else if (code === 'ArrowUp' || key === 'ArrowUp') {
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
      } else if (
        code === 'KeyE' ||
        key === 'e' ||
        key === 'E' ||
        code === 'Enter' ||
        key === 'Enter'
      ) {
        if (
          (code === 'Enter' || key === 'Enter') &&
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
      const key = e.key;
      if (
        code === 'ArrowLeft' ||
        key === 'ArrowLeft' ||
        code === 'KeyA' ||
        key === 'a' ||
        key === 'A'
      ) {
        keysRef.current.left = false;
      } else if (
        code === 'ArrowRight' ||
        key === 'ArrowRight' ||
        code === 'KeyD' ||
        key === 'd' ||
        key === 'D'
      ) {
        keysRef.current.right = false;
      } else if (
        code === 'Space' ||
        key === ' ' ||
        code === 'KeyW' ||
        key === 'w' ||
        key === 'W' ||
        code === 'ArrowUp' ||
        key === 'ArrowUp'
      ) {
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
    let viewH = Math.max(320, viewport.clientHeight || 560);

    const syncCanvasSize = () => {
      if (!canvas || !viewport) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewW = Math.max(320, viewport.clientWidth || 960);
      viewH = Math.max(320, viewport.clientHeight || 560);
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
    <section
      ref={viewportRef}
      className="relative h-dvh w-screen overflow-hidden bg-[#66b3ef]"
    >
      {/* Edge-to-Edge 100vw x 100dvh Living 5-Layer Parallax Village Canvas */}
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        className="pixel-art absolute inset-0 block h-full w-full cursor-pointer"
      />

      {/* Bottom-Center Floating Warm Parchment Portal / NPC / Monument Prompt Plaque */}
      {nearbyPortalStage && (
        <div className="rpg-parchment animate-scroll-rise absolute bottom-28 left-1/2 z-30 flex w-max max-w-[92vw] -translate-x-1/2 items-center gap-3.5 rounded-2xl px-4 py-2.5 md:bottom-16">
          <BrassCornerPins />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="max-w-[52vw] truncate text-sm font-extrabold text-[#2d190b] sm:max-w-xs sm:text-base">
                {nearbyPortalStage.title}
              </span>
              <PixelStars stars={nearbyPortalStage.stars || 0} size="sm" />
            </div>
            <p className="text-xs font-bold text-[#6b4c30]">
              {nearbyPortalStage.bestScore > 0
                ? `Kỷ lục: ${nearbyPortalStage.bestScore.toLocaleString('vi-VN')} đ`
                : 'Cổng dịch chuyển đã sẵn sàng'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => enterStageOnce(nearbyPortalStage)}
            className="rpg-btn-emerald inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold sm:h-10 sm:text-sm"
          >
            <Swords className="h-4 w-4 text-[#fef08a]" strokeWidth={2.3} />
            <span>Vào ải [E]</span>
          </button>
        </div>
      )}

      {!nearbyPortalStage && nearTeacherNpc && (
        <div className="rpg-parchment animate-scroll-rise absolute bottom-28 left-1/2 z-30 flex w-max max-w-[92vw] -translate-x-1/2 items-center gap-3.5 rounded-2xl px-4 py-2.5 md:bottom-16">
          <BrassCornerPins />
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-[#2d190b] sm:text-base">
              {npcName}
            </p>
            <p className="text-xs font-bold text-[#6b4c30]">
              Xem cẩm nang phiêu lưu & luật thi đấu
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              playClick();
              onOpenRules();
            }}
            className="rpg-btn-emerald inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold sm:h-10 sm:text-sm"
          >
            <HelpCircle className="h-4 w-4 text-[#fef08a]" strokeWidth={2.3} />
            <span>Hướng dẫn [E]</span>
          </button>
        </div>
      )}

      {!nearbyPortalStage && !nearTeacherNpc && nearLeaderboardMonument && (
        <div className="rpg-parchment animate-scroll-rise absolute bottom-28 left-1/2 z-30 flex w-max max-w-[92vw] -translate-x-1/2 items-center gap-3.5 rounded-2xl px-4 py-2.5 md:bottom-16">
          <BrassCornerPins />
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-[#2d190b] sm:text-base">
              Bia Đá Phong Thần
            </p>
            <p className="truncate text-xs font-bold text-[#6b4c30]">
              {topKingName
                ? `Quốc Vương dẫn đầu: ${topKingName}`
                : 'Bảng vàng vinh danh toàn lớp'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              playClick();
              router.push('/leaderboard');
            }}
            className="rpg-btn-gold inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold sm:h-10 sm:text-sm"
          >
            <Crown className="h-4 w-4" strokeWidth={2.3} />
            <span>Bảng vàng [E]</span>
          </button>
        </div>
      )}

      {/* Bottom-Left Floating Carved-Wood Quick-Map Bar */}
      {publishedStages.length > 0 && (
        <div className="rpg-wood-slim absolute bottom-[4.25rem] left-2.5 z-20 flex max-w-[calc(100vw-1.25rem)] flex-wrap items-center gap-1.5 rounded-2xl px-3 py-1.5 text-xs md:bottom-3 md:left-14 lg:left-16">
          <button
            type="button"
            onClick={() => {
              playClick();
              setQuickMapOpen((prev) => !prev);
            }}
            aria-expanded={quickMapOpen}
            className="inline-flex cursor-pointer items-center gap-1.5 font-extrabold text-[#fcd34d] transition-opacity hover:opacity-90"
          >
            <Compass className="h-3.5 w-3.5 shrink-0" strokeWidth={2.3} />
            <span>Chọn nhanh ải{quickMapOpen ? ':' : ''}</span>
            {quickMapOpen ? (
              <ChevronDown className="h-3.5 w-3.5 md:hidden" strokeWidth={2.3} />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" strokeWidth={2.3} />
            )}
          </button>

          {quickMapOpen && (
            <div className="flex flex-wrap items-center gap-1">
              {publishedStages.map((stage, index) => {
                const isNear = nearbyPortalStage?.id === stage.id;
                return (
                  <React.Fragment key={stage.id}>
                    {index > 0 && (
                      <span className="text-[#c99668]" aria-hidden="true">
                        ·
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => enterStageOnce(stage)}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 font-extrabold transition-all ${
                        isNear
                          ? 'bg-[#fbbf24] text-[#2d1604] shadow-[0_1.5px_0_#78350f] [text-shadow:none]'
                          : stage.cleared
                            ? 'bg-[#362010]/70 text-[#a7f3d0] hover:bg-[#fbbf24]/20 hover:text-[#fef3c7]'
                            : 'text-[#fdf3df] hover:bg-[#fbbf24]/20 hover:text-[#fef08a]'
                      }`}
                    >
                      {stage.cleared && (
                        <Check className="h-3 w-3 shrink-0" strokeWidth={2.6} />
                      )}
                      <span>{getShortStageLabel(stage)}</span>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Subtle Bottom-Right Desktop Carved-Wood Controls Pill */}
      <div className="rpg-wood-slim pointer-events-none absolute right-3 bottom-3 z-20 hidden items-center gap-2 rounded-2xl px-3 py-1.5 text-[11px] font-bold text-[#f5dec0] xl:flex">
        <span>A / D: Di chuyển</span>
        <span className="text-[#ab7446]" aria-hidden="true">
          ·
        </span>
        <span>Space: Nhảy</span>
        <span className="text-[#ab7446]" aria-hidden="true">
          ·
        </span>
        <span>E: Vào ải</span>
      </div>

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
    </section>
  );
}
