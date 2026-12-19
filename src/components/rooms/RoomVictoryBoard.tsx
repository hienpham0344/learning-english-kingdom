'use client';

import React from 'react';
import {
  Crown,
  Flame,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Timer,
  Trophy,
  UserPen,
} from 'lucide-react';
import { getAvatarSpriteUrl, getMonsterSpriteUrl } from '@/lib/constants';
import { formatScore10 } from '@/lib/ranking';
import {
  PixelBadge,
  PixelButton,
  PixelFrame,
  PixelStars,
  RoyalRankBadge,
} from '@/components/pixel/PixelFrame';
import {
  GAME_ROOM_MODE_META,
  type CompleteStageGameRoomResponse,
  type RoomLeaderboardEntry,
  type RoomPlayerProfile,
  type StageGameRoomDetail,
} from '@/types/game-room';

export interface RoomVictoryBoardProps {
  room: StageGameRoomDetail;
  player?: RoomPlayerProfile | null;
  leaderboard: RoomLeaderboardEntry[];
  lastRun?: CompleteStageGameRoomResponse | null;
  isClosed?: boolean;
  refreshing?: boolean;
  onPlayAgain?: () => void;
  onSwitchIdentity?: () => void;
  onRefreshBoard?: () => void;
}

export function formatRunDurationVi(timeMs?: number | null): string | null {
  if (typeof timeMs !== 'number' || !Number.isFinite(timeMs) || timeMs <= 0) {
    return null;
  }
  const totalSeconds = timeMs / 1000;
  if (totalSeconds < 60) {
    return `${totalSeconds.toFixed(1)}s`;
  }
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.round(totalSeconds % 60);
  return `${mins}p ${secs.toString().padStart(2, '0')}s`;
}

export function RoomLeaderboardList({
  leaderboard,
  currentPlayerId,
  classNameLabel,
}: {
  leaderboard: RoomLeaderboardEntry[];
  currentPlayerId?: string | null;
  classNameLabel: string;
}) {
  if (leaderboard.length === 0) {
    return (
      <div className="rounded-[2px] border-2 border-dashed border-[#85583a] bg-[#fff8e7] px-4 py-6 text-center text-sm font-bold text-[#5c351f]">
        Chưa có hiệp sĩ nào ghi danh trên Bảng Vàng của {classNameLabel}. Hãy là người đầu tiên!
      </div>
    );
  }

  return (
    <div className="divide-y-2 divide-[#d4b483] overflow-hidden rounded-[2px] border-2 border-[#2a170e] bg-[#fffdf7]">
      {leaderboard.map((entry) => {
        const isMe = Boolean(currentPlayerId && entry.playerId === currentPlayerId);
        const formattedBestTime = formatRunDurationVi(entry.bestTimeMs);
        const podiumBg =
          entry.position === 1
            ? 'bg-[#fef3c7]'
            : entry.position === 2
              ? 'bg-[#f8fafc]'
              : entry.position === 3
                ? 'bg-[#fff7ed]'
                : 'bg-[#fffdf7]';

        return (
          <div
            key={entry.playerId}
            data-player-row={isMe ? 'self' : 'peer'}
            className={`flex flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 transition-colors sm:px-4 ${podiumBg} ${
              isMe ? 'ring-2 ring-inset ring-[#d97706] bg-[#fde68a]/55!' : ''
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <span
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-[2px] border-2 border-[#1b120c] font-heading text-xs font-black tabular-nums ${
                  entry.position === 1
                    ? 'bg-[#fbbf24] text-[#1b120c]'
                    : entry.position === 2
                      ? 'bg-[#cbd5e1] text-[#0f172a]'
                      : entry.position === 3
                        ? 'bg-[#fdba74] text-[#431407]'
                        : 'bg-[#e7d3b0] text-[#2a170e]'
                }`}
              >
                #{entry.position}
              </span>

              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[2px] border-2 border-[#2a170e] bg-[#1e293b] p-0.5">
                <img
                  src={entry.avatarUrl || getAvatarSpriteUrl(String(entry.avatarId))}
                  alt={entry.displayName}
                  width={34}
                  height={34}
                  className="h-8 w-8 object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate font-heading text-sm font-extrabold text-[#1c130c] sm:text-base">
                    {entry.displayName}
                  </span>
                  {isMe && (
                    <PixelBadge variant="gold" size="sm">
                      EM
                    </PixelBadge>
                  )}
                </div>

                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#5c351f]">
                  <RoyalRankBadge rank={entry.rank} size="sm" />
                  <PixelStars stars={entry.stars} size="sm" />
                  {entry.bestCombo >= 2 && (
                    <span className="inline-flex items-center gap-0.5 font-bold text-[#b45309]">
                      <Flame size={12} /> x{entry.bestCombo}
                    </span>
                  )}
                  {formattedBestTime && (
                    <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-bold text-[#0f766e]">
                      <Timer size={11} /> {formattedBestTime}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="text-right">
              <div className="font-heading text-base font-black text-[#1c130c] tabular-nums sm:text-lg">
                {formatScore10(entry.bestScore)}/10
              </div>
              <div className="text-[11px] font-bold text-[#6b442a]">
                {entry.bestCorrectCount}/{entry.totalQuestions} câu · {entry.attempts} lượt
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function RoomVictoryBoard({
  room,
  player = null,
  leaderboard,
  lastRun = null,
  isClosed = false,
  refreshing = false,
  onPlayAgain,
  onSwitchIdentity,
  onRefreshBoard,
}: RoomVictoryBoardProps) {
  const modeMeta = GAME_ROOM_MODE_META[room.gameMode] ?? GAME_ROOM_MODE_META.knight;
  const selfEntry = player
    ? leaderboard.find((item) => item.playerId === player.id) ?? null
    : null;

  const displayPosition = lastRun?.position ?? selfEntry?.position ?? player?.position ?? null;
  const displayRank = lastRun?.rank ?? selfEntry?.rank ?? player?.rank ?? null;
  const displayBestScore = lastRun?.bestScore ?? selfEntry?.bestScore ?? player?.bestScore ?? 0;
  const displayStars = lastRun?.stars ?? selfEntry?.stars ?? player?.stars ?? 0;
  const runDurationLabel = formatRunDurationVi(
    lastRun?.timeSpentMs ?? player?.bestTimeMs ?? null,
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      {/* 1. Run Celebration & Personal Rank Summary */}
      {player && (
        <PixelFrame
          variant="gold"
          glowBoss={Boolean(lastRun?.cleared)}
          className="p-4 text-[#1c130c] sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <PixelBadge variant="royal" size="sm">
                Lớp: {room.className}
              </PixelBadge>
              <PixelBadge
                variant={room.gameMode === 'speed' ? 'crimson' : 'emerald'}
                size="sm"
              >
                {modeMeta.shortLabelVi}
              </PixelBadge>
              <PixelBadge variant="wood" size="sm">
                Mã phòng: {room.roomCode}
              </PixelBadge>
            </div>

            {lastRun?.isNewRecord && (
              <PixelBadge variant="gold" size="sm" icon={<Sparkles size={13} />}>
                KỶ LỤC MỚI!
              </PixelBadge>
            )}
          </div>

          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5">
              <div className="grid h-16 w-16 shrink-0 place-items-center rounded-[2px] border-3 border-[#1b120c] bg-[#131b2e] p-1 shadow-[inset_2px_2px_0_#334155]">
                <img
                  src={player.avatarUrl || getAvatarSpriteUrl(String(player.avatarId))}
                  alt={player.displayName}
                  width={52}
                  height={52}
                  className="h-13 w-13 object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>

              <div>
                <p className="text-xs font-extrabold tracking-wider text-[#78350f] uppercase">
                  {lastRun
                    ? lastRun.cleared
                      ? '🎉 Chinh Phục Ải Thành Công!'
                      : '🛡️ Hoàn Thành Lượt Thử Sức'
                    : '🏰 Thành Tích Hiệp Sĩ Trong Phòng'}
                </p>
                <h1 className="font-heading text-xl font-black text-[#1c130c] sm:text-2xl">
                  {player.displayName}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {displayRank && (
                    <RoyalRankBadge
                      rank={displayRank}
                      position={displayPosition ?? undefined}
                      size="md"
                    />
                  )}
                  {displayPosition != null && displayPosition > 0 && (
                    <span className="text-xs font-extrabold text-[#5c351f]">
                      Hạng #{displayPosition} trong {room.className}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col items-start gap-1 sm:items-end">
              <PixelStars stars={displayStars} size="lg" />
              <span className="text-xs font-bold text-[#5c351f]">
                Ải: {room.stageTitle}
              </span>
            </div>
          </div>

          {/* Score & Speed Bonus KPI Tiles */}
          <div
            className={`mt-4 grid grid-cols-2 gap-2.5 ${
              room.gameMode === 'speed' ? 'sm:grid-cols-4' : 'sm:grid-cols-3'
            }`}
          >
            <div className="rounded-[2px] border-2 border-[#2a170e] bg-[#fff8e7] px-3 py-2">
              <div className="text-[11px] font-bold text-[#6b442a]">
                {lastRun ? 'Điểm lượt này' : 'Điểm gần nhất'}
              </div>
              <div className="font-heading text-lg font-black text-[#1c130c] tabular-nums">
                {formatScore10(lastRun?.runScore ?? player.lastScore)} / 10
              </div>
            </div>

            {room.gameMode === 'speed' && (
              <div className="rounded-[2px] border-2 border-[#9f1239] bg-[#fff1f2] px-3 py-2">
                <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9f1239]">
                  <Timer size={12} /> Thời gian hoàn thành
                </div>
                <div className="font-heading text-lg font-black text-[#be123c] tabular-nums">
                  {runDurationLabel ?? '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#881337]">
                  Phân hạng khi đồng điểm
                </div>
              </div>
            )}

            <div className="rounded-[2px] border-2 border-[#b45309] bg-[#fef3c7] px-3 py-2">
              <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#78350f]">
                <Crown size={12} /> Điểm cao nhất
              </div>
              <div className="font-heading text-lg font-black text-[#78350f] tabular-nums">
                {formatScore10(displayBestScore)} / 10
              </div>
            </div>

            <div className="rounded-[2px] border-2 border-[#2a170e] bg-[#fff8e7] px-3 py-2">
              <div className="text-[11px] font-bold text-[#6b442a]">Độ chính xác</div>
              <div className="font-heading text-lg font-black text-[#065f46] tabular-nums">
                {lastRun
                  ? `${lastRun.correctCount}/${lastRun.totalQuestions}`
                  : `${player.bestCorrectCount}/${player.totalQuestions || room.questionCount}`}{' '}
                câu
              </div>
            </div>
          </div>

          {/* Action Bar: Play Again + Switch Name / Knight */}
          {!isClosed && (
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              {onPlayAgain && (
                <PixelButton
                  variant="emerald"
                  size="lg"
                  onClick={onPlayAgain}
                  className="flex-1 sm:flex-none"
                >
                  <RotateCcw size={16} /> Chơi lại nâng điểm ↻
                </PixelButton>
              )}
              {onSwitchIdentity && (
                <PixelButton variant="wood" size="md" onClick={onSwitchIdentity}>
                  <UserPen size={15} /> Đổi tên / Hiệp sĩ
                </PixelButton>
              )}
            </div>
          )}
        </PixelFrame>
      )}

      {/* 2. Full Per-Room Leaderboard */}
      <PixelFrame variant="parchment" className="p-4 text-[#1c130c] sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[2px] border-2 border-[#1b120c] bg-[#1e293b] p-1">
              <img
                src={room.monsterSpriteUrl || getMonsterSpriteUrl(room.monsterSprite)}
                alt={room.monsterName}
                width={32}
                height={32}
                className="h-8 w-8 object-contain"
                style={{ imageRendering: 'pixelated' }}
              />
            </div>
            <div>
              <h2 className="inline-flex items-center gap-1.5 font-heading text-lg font-black text-[#1c130c]">
                <Trophy size={18} className="text-[#d97706]" />
                Bảng Vàng {room.className}
              </h2>
              <p className="text-xs font-semibold text-[#5c351f]">
                {room.stageTitle} · {leaderboard.length} hiệp sĩ tham gia
              </p>
            </div>
          </div>

          {onRefreshBoard && (
            <PixelButton
              variant="tile"
              size="sm"
              disabled={refreshing}
              onClick={onRefreshBoard}
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              {refreshing ? 'Đang tải...' : 'Cập nhật Bảng Vàng'}
            </PixelButton>
          )}
        </div>

        <RoomLeaderboardList
          leaderboard={leaderboard}
          currentPlayerId={player?.id ?? null}
          classNameLabel={room.className}
        />
      </PixelFrame>
    </div>
  );
}
