'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Crown, HelpCircle, Lock, Star, Swords, Trophy } from 'lucide-react';
import { ModalShell } from '@/components/layout/ModalShell';
import { TeacherPortrait } from '@/components/npc/TeacherNpcDialog';
import {
  PixelBadge,
  PixelButton,
  PixelCoinIcon,
  PixelFrame,
  PixelStars,
  RoyalRankBadge,
} from '@/components/pixel/PixelFrame';
import {
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
  getAvatarSpriteUrl,
  getMonsterSpriteUrl,
} from '@/lib/constants';
import { playPortalSfx } from '@/lib/platformer';
import { playClick } from '@/lib/audio/sound-8bit';
import type {
  LeaderboardEntry,
  LeaderboardResponse,
  PlayerProfile,
  StageSummary,
} from '@/types/kingdom';

function isEditableTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || !!target.closest('input, textarea, select, [contenteditable="true"]'))
  );
}

function resolveMonsterSlug(stage: StageSummary): string {
  if (stage.monsterSprite) {
    return stage.monsterSprite.replace(/\.png$/i, '');
  }
  const match = stage.monsterSpriteUrl?.match(/\/([^/]+)\.png$/i);
  return match ? match[1] : '';
}

function StageMonsterThumb({ stage, locked }: { stage: StageSummary; locked: boolean }) {
  const [worldFailed, setWorldFailed] = useState(false);

  useEffect(() => {
    setWorldFailed(false);
  }, [stage.monsterSprite, stage.monsterSpriteUrl]);

  const slug = resolveMonsterSlug(stage);
  const fallbackSrc = stage.monsterSpriteUrl || getMonsterSpriteUrl(stage.monsterSprite);
  const src = !worldFailed && slug ? `/world/monsters/${slug}.png` : fallbackSrc;

  return (
    <img
      src={src}
      alt={stage.monsterName}
      draggable={false}
      onError={() => {
        if (!worldFailed) setWorldFailed(true);
      }}
      className={`pixel-art size-14 shrink-0 object-contain ${
        locked ? 'opacity-60 grayscale' : ''
      }`}
    />
  );
}

function KnightPortrait({
  knight,
  current = false,
}: {
  knight: PlayerProfile | LeaderboardEntry;
  current?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [knight.avatarId, knight.avatarUrl]);

  const fallback = knight.avatarUrl || getAvatarSpriteUrl(knight.avatarId);
  const src =
    !failed && /^knight-\d+$/.test(knight.avatarId)
      ? `/world/actors/${knight.avatarId}.png`
      : fallback;

  return (
    <img
      src={src}
      alt={current ? `Vị trí của ${knight.displayName}` : ''}
      draggable={false}
      onError={() => setFailed(true)}
      className={`pixel-art shrink-0 rounded-[2px] border-2 border-[#472817] object-contain ${
        current ? 'ml-auto size-7 bg-[#fcd34d]' : 'size-10 bg-[#f6e7c8]'
      }`}
    />
  );
}

function TopThreeKnights() {
  const [leaders, setLeaders] = useState<LeaderboardEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number;

    async function refresh() {
      try {
        const res = await fetch('/api/leaderboard', { cache: 'no-store', signal });
        if (!res.ok) throw new Error('Không thể tải Bảng Vàng');
        const data = (await res.json()) as LeaderboardResponse;
        if (!signal.aborted) {
          setLeaders((data.entries ?? []).slice(0, 3));
          setFailed(false);
        }
      } catch {
        if (!signal.aborted) setFailed(true);
      } finally {
        if (!signal.aborted) timer = window.setTimeout(refresh, 5000);
      }
    }

    refresh();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, []);

  if (!leaders) {
    return (
      <p role="status" className="text-sm leading-[1.4]">
        {failed ? 'Chưa tải được Bảng Vàng. Đang thử lại…' : 'Đang tải Bảng Vàng…'}
      </p>
    );
  }

  if (!leaders.length)
    return <p className="text-sm leading-[1.4]">Chưa có Hiệp Sĩ ghi điểm.</p>;

  return (
    <ol className="divide-y-2 divide-[#d4b483]">
      {leaders.map((knight) => (
        <li
          key={knight.playerId}
          className="flex items-center gap-2 py-3 first:pt-0 last:pb-0 sm:gap-3"
        >
          <KnightPortrait knight={knight} />
          <div className="min-w-0 flex-1 space-y-1 [&>span]:max-w-full">
            <p className="font-heading text-base leading-[1.35] font-bold wrap-anywhere">
              {knight.displayName}
            </p>
            <RoyalRankBadge rank={knight.rank} position={knight.position} size="lg" />
          </div>
          <PixelBadge
            variant="gold"
            icon={<PixelCoinIcon />}
            className="shrink-0 tabular-nums"
          >
            {knight.totalScore.toLocaleString('vi-VN')}
          </PixelBadge>
        </li>
      ))}
    </ol>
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
  onOpenRules,
}: StageSelectMapProps) {
  const [top3Open, setTop3Open] = useState(false);

  const orderedStages = useMemo(
    () =>
      [...stages].sort(
        (a, b) =>
          (Number(Boolean(a.isRoyalArena)) - Number(Boolean(b.isRoyalArena))) ||
          (a.sortOrder - b.sortOrder),
      ),
    [stages],
  );
  const unlocked = orderedStages.filter((stage) => stage.isPublished !== false);
  const target = unlocked.find((stage) => !stage.cleared) ?? unlocked.at(-1);
  const cleared = stages.filter((stage) => stage.cleared).length;
  const stars = stages.reduce(
    (total, stage) => total + Math.max(0, Math.min(3, stage.stars || 0)),
    0,
  );

  const launch = useCallback(
    (stage: StageSummary) => {
      if (isModalOpen || top3Open || stage.isPublished === false) return;
      playPortalSfx();
      onSelectStage(stage);
    },
    [isModalOpen, top3Open, onSelectStage],
  );

  useEffect(() => {
    if (isModalOpen || top3Open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      if (
        !/^[1-9]$/.test(event.key) ||
        isEditableTarget(document.activeElement) ||
        isEditableTarget(event.target) ||
        document.querySelector('[role="dialog"][aria-modal="true"]')
      )
        return;
      const stage = orderedStages[Number(event.key) - 1];
      if (!stage || stage.isPublished === false) return;
      event.preventDefault();
      launch(stage);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, top3Open, orderedStages, launch]);

  return (
    <section
      aria-label="Bản đồ viễn chinh"
      className="mx-auto w-full max-w-6xl space-y-5"
    >
      <PixelFrame
        variant="wood"
        className="grid grid-cols-1 items-center gap-4 p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_auto]"
      >
        <div className="flex min-w-0 items-center gap-3">
          <TeacherPortrait
            npcName={npcName}
            npcSpriteUrl={npcAvatarUrl}
            className="pixel-art hidden size-16 shrink-0 object-contain sm:block"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl leading-[1.35] font-bold text-[#fff8e7]">
                Bản đồ viễn chinh
              </h1>
              <RoyalRankBadge rank={player.rank} position={player.position} size="lg" />
            </div>
            {target && (
              <p className="text-sm leading-[1.4] wrap-anywhere text-[#f6e7c8]">
                {target.cleared ? (
                  'Đã vượt mọi ải đang mở!'
                ) : (
                  <>
                    Mục tiêu tiếp theo ·{' '}
                    <strong className="text-[#fef08a]">{target.title}</strong>
                  </>
                )}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 text-sm leading-[1.4] font-bold tabular-nums">
              <span>
                Đã vượt {cleared}/{stages.length} ải
              </span>
              <div
                aria-hidden="true"
                className="h-3 min-w-10 flex-1 border-2 border-[#1b120c] bg-[#2a170e] sm:max-w-44"
              >
                <div
                  className="h-full bg-[#fbbf24] shadow-[inset_0_2px_0_#fef08a]"
                  style={{
                    width: `${stages.length ? (cleared / stages.length) * 100 : 0}%`,
                  }}
                />
              </div>
              <span className="inline-flex items-center gap-1">
                <Star
                  className="size-4 fill-[#fbbf24] text-[#fef08a]"
                  aria-hidden="true"
                />
                {stars}/{stages.length * 3} sao
              </span>
            </div>
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <PixelButton
              variant="gold"
              size="sm"
              className="min-h-11"
              onClick={() => setTop3Open(true)}
            >
              <Trophy className="size-4" aria-hidden="true" />
              Top 3 Bảng Vàng
            </PixelButton>
            {onOpenRules && (
              <PixelButton
                variant="slate"
                size="sm"
                className="min-h-11"
                onClick={onOpenRules}
              >
                <HelpCircle className="size-4" aria-hidden="true" />
                Cách Chơi
              </PixelButton>
            )}
          </div>
          {stages.length > 0 && (
            <p className="text-[13px] leading-[1.4] text-[#f6e7c8] md:text-right">
              Phím <strong className="text-[#fef08a]">1–9</strong> để vào ải đang mở
            </p>
          )}
        </div>
      </PixelFrame>

      {stages.length === 0 ? (
        <PixelFrame
          variant="parchment"
          className="flex flex-col items-center gap-2 p-8 text-center"
        >
          <svg
            viewBox="0 0 16 16"
            shapeRendering="crispEdges"
            className="size-12"
            aria-hidden="true"
          >
            <path
              fill="#472817"
              d="M0 3h2V2h3V1h2v1h2v1h2V2h3V1h2v12h-2v1h-3v1H9v-1H7v-1H5v1H2v1H0z"
            />
            <path fill="#f6e7c8" d="M1 4h2V3h2v9H3v1H1zm10 0h2V3h2v9h-2v1h-2z" />
            <path fill="#d4b483" d="M5 3h2v1h2v1h2v8H9v-1H7v-1H5z" />
            <path fill="#92400e" d="M2 10h2v1H2zm3-2h2v1H5zm3 1h2v1H8z" />
            <path fill="#9f1239" d="M11 5h1v1h1V5h1v1h-1v1h1v1h-1V7h-1v1h-1V7h1V6h-1z" />
          </svg>
          <h2 className="text-lg leading-[1.35] font-bold">Chưa có ải nào được mở</h2>
          <p className="text-sm leading-[1.4]">
            Thầy cô chưa mở ải. Em hãy quay lại sau nhé!
          </p>
        </PixelFrame>
      ) : (
        <div className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {orderedStages.map((stage, index) => {
            const locked = stage.isPublished === false;
            const current = stage.id === target?.id;
            const boss = Boolean(stage.isRoyalArena);
            const action = locked
              ? 'Chưa Mở Khóa'
              : stage.cleared
                ? 'Chinh Phục Lại'
                : 'Xuất Kích';
            return (
              <PixelFrame
                key={stage.id}
                variant={current ? 'gold' : 'parchment'}
                aria-current={current ? 'step' : undefined}
                className={`grid min-w-0 grid-rows-[auto_minmax(0,1fr)_auto] gap-3 p-4 ${
                  current ? 'outline-2 outline-offset-2 outline-[#fbbf24]' : ''
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <PixelBadge variant="wood">Ải #{index + 1}</PixelBadge>
                  <PixelBadge
                    variant={locked ? 'slate' : stage.cleared ? 'emerald' : 'parchment'}
                  >
                    {locked ? 'Khóa' : stage.cleared ? 'Đã vượt' : 'Đang mở'}
                  </PixelBadge>
                  {boss && (
                    <PixelBadge variant="crimson" icon={<Crown className="size-3.5" />}>
                      Trùm
                    </PixelBadge>
                  )}
                  {current && <KnightPortrait knight={player} current />}
                </div>

                <div className="flex min-w-0 flex-col gap-2">
                  <h2 className="text-[18px] leading-[1.35] font-bold wrap-anywhere">
                    {stage.title}
                  </h2>
                  <div className="flex items-center gap-3">
                    <StageMonsterThumb stage={stage} locked={locked} />
                    <div className="min-w-0 text-sm leading-[1.4] wrap-anywhere text-[#5c4028]">
                      <p className="line-clamp-2">
                        {stage.description || stage.monsterName}
                      </p>
                      <p className="font-bold">{stage.questionCount} câu hỏi</p>
                    </div>
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2">
                    <PixelStars stars={stage.stars || 0} maxStars={3} />
                    <span className="inline-flex items-center gap-1 text-sm leading-[1.4] font-bold tabular-nums">
                      <PixelCoinIcon />
                      {(stage.bestScore || 0).toLocaleString('vi-VN')} điểm
                    </span>
                  </div>
                </div>

                <PixelButton
                  variant={locked ? 'slate' : current ? 'gold' : 'wood'}
                  className="static w-full after:absolute after:inset-0 active:transform-none"
                  disabled={locked}
                  silent
                  aria-label={`Ải ${index + 1}: ${stage.title} · ${action}`}
                  aria-keyshortcuts={!locked && index < 9 ? String(index + 1) : undefined}
                  onClick={() => launch(stage)}
                >
                  {locked ? <Lock className="size-4" /> : <Swords className="size-4" />}
                  {action}
                </PixelButton>
              </PixelFrame>
            );
          })}
        </div>
      )}

      <ModalShell
        open={top3Open}
        onClose={() => setTop3Open(false)}
        size="md"
        variant="parchment"
        icon={<Trophy className="size-6 text-[#fbbf24]" aria-hidden="true" />}
        title="Top 3 Bảng Vàng"
        footer={
          <Link
            href="/leaderboard"
            onClick={() => playClick()}
            className="pixel-arcade-btn rpg-btn-gold inline-flex min-h-11 w-full items-center justify-center rounded-[2px] px-3 font-heading text-sm leading-[1.35] font-bold"
          >
            Xem toàn bộ Bảng Vàng
          </Link>
        }
      >
        <TopThreeKnights />
      </ModalShell>
    </section>
  );
}
