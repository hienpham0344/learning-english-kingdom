'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Award,
  Crown,
  GraduationCap,
  QrCode,
  RefreshCw,
  Shield,
  Swords,
  Trophy,
  User,
} from 'lucide-react';
import type {
  KingdomStateResponse,
  LeaderboardEntry,
  LeaderboardResponse,
  RoyalRankInfo,
} from '@/types/kingdom';
import {
  DEFAULT_SESSION_NAME,
  ROYAL_RANKS,
  getAvatarSpriteUrl,
} from '@/lib/constants';
import { ClassroomQrModal } from '@/components/leaderboard/ClassroomQrModal';

const POLL_INTERVAL_MS = 3000;
const PLAYER_TOKEN_STORAGE_KEY = 'pt_player_token';

function formatScore(score: number): string {
  return score.toLocaleString('vi-VN');
}

function formatTimeVi(isoOrDate?: string | null): string {
  const date = isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(date.getTime())) {
    return new Date().toLocaleTimeString('vi-VN');
  }
  return date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function RoyalLeaderboard() {
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [pollError, setPollError] = useState<string | null>(null);
  const [lastFetchedTime, setLastFetchedTime] = useState<string>('');
  const [currentPlayerId, setCurrentPlayerId] = useState<string | null>(null);
  const [isQrOpen, setIsQrOpen] = useState<boolean>(false);

  const inFlightRef = useRef<boolean>(false);

  // Resolve local student profile (if logged in on this browser)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;

    const token = window.localStorage.getItem(PLAYER_TOKEN_STORAGE_KEY);
    if (!token) return;

    fetch(`/api/kingdom/state?playerToken=${encodeURIComponent(token)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as KingdomStateResponse;
      })
      .then((state) => {
        if (!cancelled && state?.player?.id) {
          setCurrentPlayerId(state.player.id);
        }
      })
      .catch(() => {
        // Non-fatal: student can still view full public leaderboard
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const fetchLeaderboard = useCallback(async (manual = false) => {
    if (inFlightRef.current && !manual) {
      return;
    }
    inFlightRef.current = true;
    if (manual) {
      setIsRefreshing(true);
    }

    try {
      const res = await fetch('/api/leaderboard', {
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const payload = (await res.json()) as LeaderboardResponse;
      setData(payload);
      setPollError(null);
      setLastFetchedTime(formatTimeVi(payload.updatedAt));
    } catch {
      setPollError('Đang kết nối lại…');
    } finally {
      inFlightRef.current = false;
      setIsLoading(false);
      if (manual) {
        setIsRefreshing(false);
      }
    }
  }, []);

  // Initial load + 3-second real-time classroom polling
  useEffect(() => {
    void fetchLeaderboard(false);
    const timer = window.setInterval(() => {
      void fetchLeaderboard(false);
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [fetchLeaderboard]);

  const entries = useMemo<LeaderboardEntry[]>(
    () => data?.entries ?? [],
    [data],
  );

  const sessionName = data?.sessionName || DEFAULT_SESSION_NAME;
  const rosterEntries = useMemo(() => entries.slice(3), [entries]);

  const currentStudentEntry = useMemo(() => {
    if (!currentPlayerId) return null;
    return entries.find((item) => item.playerId === currentPlayerId) ?? null;
  }, [entries, currentPlayerId]);

  return (
    <div className="min-h-screen bg-[#0d121d] text-slate-100">
      <header inert={isQrOpen} className="border-b border-slate-800">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white sm:border-r sm:border-slate-700 sm:pr-4"
            >
              <ArrowLeft className="h-4 w-4" />
              Quay lại game
            </Link>
            <h1 className="font-sans text-xl font-bold tracking-tight">Bảng xếp hạng</h1>
            <span
              title={sessionName}
              className="max-w-full truncate rounded-full bg-slate-800/80 px-3 py-1 text-xs text-slate-300 sm:max-w-60"
            >
              Ca học: {sessionName}
            </span>
          </div>

          <nav aria-label="Điều hướng lớp học" className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <div className="mr-1 flex items-center gap-2 text-xs text-slate-400">
              <span
                className={`h-1.5 w-1.5 rounded-full ${pollError ? 'bg-amber-400' : 'bg-emerald-400'}`}
              />
              <span role="status">{pollError || 'Tự động cập nhật'}</span>
              <button
                type="button"
                onClick={() => void fetchLeaderboard(true)}
                disabled={isRefreshing}
                aria-label="Làm mới bảng xếp hạng"
                title={lastFetchedTime ? `Cập nhật lúc ${lastFetchedTime}` : 'Làm mới'}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg hover:bg-slate-800 hover:text-slate-100 disabled:cursor-wait"
              >
                <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setIsQrOpen(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400"
            >
              <QrCode className="h-4 w-4" />
              Mã QR lớp học
            </button>
            <Link
              href="/teacher"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800"
            >
              <GraduationCap className="h-4 w-4" />
              Giáo viên
            </Link>
          </nav>
        </div>
      </header>

      <main inert={isQrOpen} className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {isLoading ? (
          <p role="status" className="py-12 text-center text-sm text-slate-400">
            Đang tải bảng xếp hạng…
          </p>
        ) : entries.length === 0 ? (
          <section className="mx-auto max-w-xl rounded-xl border border-slate-800 bg-[#141b2b] p-10 text-center sm:mt-12">
            <Trophy className="mx-auto mb-3 h-[18px] w-[18px] text-amber-300" />
            <h2 className="font-sans text-xl font-semibold">Chưa có học sinh ghi điểm</h2>
            <p className="mt-2 text-sm text-slate-400">
              Quét mã QR để vào lớp và bắt đầu chơi.
            </p>
            <button
              type="button"
              onClick={() => setIsQrOpen(true)}
              className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400"
            >
              <QrCode className="h-4 w-4" />
              Hiện mã QR vào lớp
            </button>
          </section>
        ) : (
          <>
            <section aria-label="Ba học sinh dẫn đầu">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-400">
                <h2 className="flex items-center gap-2 font-sans text-base font-semibold text-slate-100">
                  <Trophy className="h-[18px] w-[18px] text-amber-400" />
                  Dẫn đầu
                </h2>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                  {currentStudentEntry && (
                    <a href="#current-player" className="font-semibold text-amber-300 hover:underline">
                      Bạn xếp hạng #{currentStudentEntry.position}
                    </a>
                  )}
                  <span>{entries.length} học sinh</span>
                  {lastFetchedTime && <span>Cập nhật lúc {lastFetchedTime}</span>}
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                {([1, 2, 3] as const).map((slotPosition) => {
                  const entry = entries[slotPosition - 1] ?? null;
                  return (
                    <PodiumCard
                      key={slotPosition}
                      slotPosition={slotPosition}
                      entry={entry}
                      isCurrentStudent={Boolean(entry && entry.playerId === currentPlayerId)}
                      onOpenQr={() => setIsQrOpen(true)}
                    />
                  );
                })}
              </div>
            </section>

            {rosterEntries.length > 0 ? (
              <section
                aria-label="Từ hạng 4 trở đi"
                className="overflow-hidden rounded-xl border border-slate-800 bg-[#141b2b]"
              >
                <div
                  aria-hidden="true"
                  className="hidden grid-cols-[3.5rem_minmax(0,1fr)_12rem_6rem_7rem] items-center gap-3 border-b border-slate-800 px-4 py-3 text-xs font-medium text-slate-400 md:grid"
                >
                  <span>Hạng</span>
                  <span>Học sinh</span>
                  <span>Danh hiệu</span>
                  <span className="text-right">Vượt ải</span>
                  <span className="text-right">Điểm</span>
                </div>
                <ol start={4} className="divide-y divide-slate-800">
                  {rosterEntries.map((entry) => {
                    const isMe = entry.playerId === currentPlayerId;
                    return (
                      <li
                        key={entry.playerId}
                        id={isMe ? 'current-player' : undefined}
                        className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 text-sm md:grid-cols-[3.5rem_minmax(0,1fr)_12rem_6rem_7rem] ${
                          isMe ? 'bg-amber-500/5' : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <span className="row-span-2 text-slate-400 tabular-nums md:row-span-1">
                          #{entry.position}
                        </span>
                        <div className="flex min-w-0 items-center gap-3">
                          <img
                            src={entry.avatarUrl || getAvatarSpriteUrl(entry.avatarId)}
                            alt=""
                            className="hidden h-10 w-10 rounded-lg border border-slate-800 bg-slate-900 object-contain p-1 [image-rendering:pixelated] sm:block"
                          />
                          <span className="truncate font-semibold" title={entry.displayName}>
                            {entry.displayName}
                          </span>
                          {isMe && <span className="text-xs text-amber-300">Bạn</span>}
                        </div>
                        <div className="col-start-2 row-start-2 md:col-auto md:row-auto">
                          <RankBadge rank={entry.rank} />
                        </div>
                        <span className="col-start-3 row-start-2 text-right text-xs text-slate-400 tabular-nums md:col-auto md:row-auto md:text-sm">
                          {entry.stagesCleared} ải
                        </span>
                        <span className="col-start-3 row-start-1 text-right text-base font-semibold tabular-nums md:col-auto md:row-auto">
                          {formatScore(entry.totalScore)}<span className="sr-only"> điểm</span>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ) : (
              <p className="text-center text-sm text-slate-400">
                Mời thêm học sinh bằng{' '}
                <button
                  type="button"
                  onClick={() => setIsQrOpen(true)}
                  className="cursor-pointer font-medium text-amber-300 hover:underline"
                >
                  mã QR lớp học
                </button>
              </p>
            )}
          </>
        )}
      </main>

      <ClassroomQrModal
        isOpen={isQrOpen}
        onClose={() => setIsQrOpen(false)}
        sessionName={sessionName}
      />
    </div>
  );
}

const RANK_STYLES = {
  king: { icon: Crown, color: 'border-amber-500/40 bg-amber-500/10 text-amber-300' },
  prime_minister: { icon: Award, color: 'border-slate-600 bg-slate-800 text-slate-200' },
  general: { icon: Swords, color: 'border-slate-700 bg-slate-800/70 text-slate-300' },
  knight: { icon: Shield, color: 'border-slate-700 bg-slate-800/70 text-slate-300' },
  scholar: { icon: GraduationCap, color: 'border-slate-800 bg-slate-900/70 text-slate-400' },
  citizen: { icon: User, color: 'border-slate-800 bg-slate-900/70 text-slate-400' },
};

function RankBadge({ rank }: { rank: RoyalRankInfo }) {
  const { icon: Icon, color } = RANK_STYLES[rank.id];
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${color}`}>
      <Icon className="h-4 w-4 shrink-0" />
      {rank.titleVi}
    </span>
  );
}

interface PodiumCardProps {
  slotPosition: 1 | 2 | 3;
  entry: LeaderboardEntry | null;
  isCurrentStudent: boolean;
  onOpenQr: () => void;
}

function PodiumCard({
  slotPosition,
  entry,
  isCurrentStudent,
  onOpenQr,
}: PodiumCardProps) {
  const isKingSlot = slotPosition === 1;
  const throneTargetRank = isKingSlot
    ? ROYAL_RANKS.king
    : ROYAL_RANKS.prime_minister;

  return (
    <article
      id={isCurrentStudent ? 'current-player' : undefined}
      className={`relative flex min-w-0 flex-col items-center justify-center rounded-xl border bg-[#141b2b] p-5 text-center ${
        isKingSlot ? 'border-amber-500/50 md:col-start-2 md:row-start-1' : 'border-slate-800'
      } ${isCurrentStudent ? 'ring-1 ring-amber-300/40' : ''}`}
    >
      <span className={`absolute top-5 left-5 text-lg font-semibold tabular-nums ${isKingSlot ? 'text-amber-300' : 'text-slate-400'}`}>
        #{slotPosition}
      </span>
      {isCurrentStudent && (
        <span className="absolute top-5 right-5 text-xs font-medium text-amber-300">Bạn</span>
      )}
      {entry ? (
        <>
          <img
            src={entry.avatarUrl || getAvatarSpriteUrl(entry.avatarId)}
            alt=""
            className="h-20 w-20 rounded-lg border border-slate-800 bg-slate-900 object-contain p-2 [image-rendering:pixelated]"
          />
          <h3
            title={entry.displayName}
            className="mt-3 mb-2 max-w-full truncate font-sans text-lg font-semibold"
          >
            {entry.displayName}
          </h3>
          <RankBadge rank={entry.rank} />
          {entry.totalScore <= 0 && (
            <p className="mt-1 text-xs text-slate-400">Cần ghi điểm để nhận danh hiệu.</p>
          )}
          <div className="mt-auto flex w-full items-baseline justify-between gap-2 pt-5 tabular-nums">
            <span className="text-sm text-slate-400">{entry.stagesCleared} ải</span>
            <span className={`text-2xl font-bold ${isKingSlot ? 'text-amber-300' : 'text-slate-100'}`}>
              {formatScore(entry.totalScore)}{' '}
              <span className="text-xs font-medium text-slate-400">điểm</span>
            </span>
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center gap-3 py-3">
          <RankBadge rank={throneTargetRank} />
          <p className="text-sm text-slate-400">Chưa có học sinh</p>
          <button
            type="button"
            onClick={onOpenQr}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            <QrCode className="h-4 w-4" />
            Mời vào lớp
          </button>
        </div>
      )}
    </article>
  );
}
