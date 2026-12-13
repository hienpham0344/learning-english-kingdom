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
import { BrassCornerPins } from '@/components/pixel/PixelFrame';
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

function KnightPortrait({
  avatarId,
  avatarUrl,
  alt,
  className,
}: {
  avatarId: string;
  avatarUrl?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [avatarId, avatarUrl]);

  const fallback = avatarUrl || getAvatarSpriteUrl(avatarId);
  const src =
    !failed && /^knight-\d+$/.test(avatarId)
      ? `/world/actors/${avatarId}.png`
      : fallback;

  return (
    <img
      src={src}
      alt={alt}
      onError={() => {
        if (!failed) setFailed(true);
      }}
      className={className}
    />
  );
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
    <div className="rpg-tapestry-bg min-h-dvh text-[#fdf3df]">
      {/* Carved Walnut-Oak Royal Great Hall Header */}
      <header
        inert={isQrOpen}
        className="rpg-wood-slim sticky top-0 z-30 border-x-0 border-t-0"
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:gap-3.5">
            <Link
              href="/"
              className="rpg-btn-wood inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold sm:h-10 sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4 text-[#fcd34d]" strokeWidth={2.4} />
              <span>Về vương quốc</span>
            </Link>

            <div className="flex min-w-0 items-center gap-2">
              <Crown className="h-5 w-5 shrink-0 text-[#fcd34d]" strokeWidth={2.3} />
              <h1 className="truncate text-lg font-extrabold tracking-tight text-[#fffbeb] sm:text-xl">
                Đại Điện Bảng Vàng
              </h1>
            </div>

            <span
              title={sessionName}
              className="max-w-full truncate rounded-full border border-[#ab7446]/60 bg-[#3a200e]/85 px-3 py-1 text-xs font-bold text-[#fde68a] sm:max-w-60"
            >
              Ca học: {sessionName}
            </span>
          </div>

          <nav
            aria-label="Điều hướng lớp học"
            className="flex flex-wrap items-center gap-2"
          >
            <div className="mr-1 flex items-center gap-2 rounded-xl border border-[#ab7446]/40 bg-[#3a200e]/70 px-2.5 py-1 text-xs font-bold text-[#f5dec0]">
              <span
                className={`h-2 w-2 rounded-full ${
                  pollError ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
              />
              <span role="status">{pollError || 'Tự động cập nhật'}</span>
              <button
                type="button"
                onClick={() => void fetchLeaderboard(true)}
                disabled={isRefreshing}
                aria-label="Làm mới bảng xếp hạng"
                title={
                  lastFetchedTime
                    ? `Cập nhật lúc ${lastFetchedTime}`
                    : 'Làm mới'
                }
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#fcd34d] transition-colors hover:bg-[#5c351b] disabled:cursor-wait"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                  strokeWidth={2.3}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsQrOpen(true)}
              className="rpg-btn-gold inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold sm:h-10 sm:px-3.5 sm:text-sm"
            >
              <QrCode className="h-4 w-4" strokeWidth={2.3} />
              <span>Mã QR lớp học</span>
            </button>

            <Link
              href="/teacher"
              className="rpg-btn-wood inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold sm:h-10 sm:px-3.5 sm:text-sm"
            >
              <GraduationCap
                className="h-4 w-4 text-[#fcd34d]"
                strokeWidth={2.2}
              />
              <span>Giáo viên</span>
            </Link>
          </nav>
        </div>
      </header>

      <main
        inert={isQrOpen}
        className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
      >
        {isLoading ? (
          <div className="flex justify-center py-14">
            <div className="rpg-parchment rounded-2xl px-6 py-4 text-sm font-extrabold text-[#2d190b]">
              <BrassCornerPins />
              <span role="status">Đang mở sổ vàng Phong Thần…</span>
            </div>
          </div>
        ) : entries.length === 0 ? (
          <section className="rpg-parchment mx-auto max-w-xl rounded-2xl p-8 text-center sm:mt-10 sm:p-10">
            <BrassCornerPins />
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#b45309] bg-gradient-to-b from-[#fef08a] to-[#f59e0b] shadow-[0_3px_0_#78350f]">
              <Trophy className="h-6 w-6 text-[#3b1704]" strokeWidth={2.3} />
            </div>
            <h2 className="text-xl font-extrabold text-[#2d190b]">
              Ngai vàng đang chờ chủ nhân
            </h2>
            <p className="mt-2 text-sm font-semibold text-[#6b4c30]">
              Quét mã QR lớp học để tiến vào Tiểu Vương Quốc Phước Tân và ghi
              điểm đầu tiên!
            </p>
            <button
              type="button"
              onClick={() => setIsQrOpen(true)}
              className="rpg-btn-gold mt-6 inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl px-5 text-sm font-extrabold"
            >
              <QrCode className="h-4 w-4" strokeWidth={2.3} />
              <span>Hiện mã QR vào lớp</span>
            </button>
          </section>
        ) : (
          <>
            <section aria-label="Ba học sinh dẫn đầu">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-[#fef3c7] sm:text-lg">
                  <Trophy
                    className="h-5 w-5 text-[#fbbf24]"
                    strokeWidth={2.3}
                  />
                  <span>Tam Đại Ngai Vàng</span>
                </h2>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-[#e9d5b5] tabular-nums">
                  {currentStudentEntry && (
                    <a
                      href="#current-player"
                      className="rounded-full border border-[#f59e0b]/60 bg-[#f59e0b]/20 px-3 py-0.5 font-extrabold text-[#fde047] hover:bg-[#f59e0b]/30"
                    >
                      Hạng của em: #{currentStudentEntry.position}
                    </a>
                  )}
                  <span>{entries.length} hiệp sĩ</span>
                  {lastFetchedTime && (
                    <span>Cập nhật lúc {lastFetchedTime}</span>
                  )}
                </div>
              </div>

              <div className="grid items-stretch gap-5 pt-2 md:grid-cols-3">
                {([1, 2, 3] as const).map((slotPosition) => {
                  const entry = entries[slotPosition - 1] ?? null;
                  return (
                    <PodiumCard
                      key={slotPosition}
                      slotPosition={slotPosition}
                      entry={entry}
                      isCurrentStudent={Boolean(
                        entry && entry.playerId === currentPlayerId,
                      )}
                      onOpenQr={() => setIsQrOpen(true)}
                    />
                  );
                })}
              </div>
            </section>

            {rosterEntries.length > 0 ? (
              <section aria-label="Từ hạng 4 trở đi" className="pt-1">
                {/* Carved Oak Scroll Top Bar */}
                <div className="rpg-wood-slim relative z-10 mx-auto -mb-2 w-[98%] rounded-t-2xl px-4 pt-2.5 pb-4">
                  <div
                    aria-hidden="true"
                    className="hidden grid-cols-[4rem_minmax(0,1fr)_12.5rem_6rem_7.5rem] items-center gap-3 text-xs font-extrabold tracking-wide text-[#fde68a] uppercase md:grid"
                  >
                    <span>Hạng</span>
                    <span>Hiệp sĩ</span>
                    <span>Danh hiệu</span>
                    <span className="text-right">Vượt ải</span>
                    <span className="text-right">Tổng điểm</span>
                  </div>
                  <p className="text-xs font-extrabold tracking-wide text-[#fde68a] uppercase md:hidden">
                    Danh sách hiệp sĩ (Hạng #4 trở đi)
                  </p>
                </div>

                {/* Warm Cream Parchment Roster Scroll */}
                <div className="rpg-parchment relative z-20 overflow-hidden rounded-2xl">
                  <BrassCornerPins />
                  <ol start={4} className="divide-y-2 divide-[#dfc69e]">
                    {rosterEntries.map((entry) => {
                      const isMe = entry.playerId === currentPlayerId;
                      return (
                        <li
                          key={entry.playerId}
                          id={isMe ? 'current-player' : undefined}
                          className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-4 py-3 text-sm transition-colors sm:px-5 md:grid-cols-[4rem_minmax(0,1fr)_12.5rem_6rem_7.5rem] ${
                            isMe
                              ? 'bg-[#fef08a]/55'
                              : 'hover:bg-[#fffaf0]/65'
                          }`}
                        >
                          <span className="row-span-2 inline-flex h-7 w-9 items-center justify-center rounded-lg border border-[#cbb084] bg-[#efe0c2] text-xs font-extrabold text-[#5a3d24] tabular-nums md:row-span-1">
                            #{entry.position}
                          </span>

                          <div className="flex min-w-0 items-center gap-3">
                            <div className="hidden h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-[#cbb084] bg-[#fffdf7] p-1 shadow-[0_2px_0_#b59668] sm:flex">
                              <KnightPortrait
                                avatarId={entry.avatarId}
                                avatarUrl={entry.avatarUrl}
                                alt=""
                                className="pixel-art h-full w-full object-contain"
                              />
                            </div>
                            <span
                              className="truncate font-extrabold text-[#2d190b]"
                              title={entry.displayName}
                            >
                              {entry.displayName}
                            </span>
                            {isMe && (
                              <span className="rounded-md border border-[#b45309] bg-[#fde68a] px-2 py-0.5 text-[11px] font-extrabold text-[#78350f]">
                                Em
                              </span>
                            )}
                          </div>

                          <div className="col-start-2 row-start-2 md:col-auto md:row-auto">
                            <RankBadge rank={entry.rank} />
                          </div>

                          <span className="col-start-3 row-start-2 text-right text-xs font-bold text-[#6b4c30] tabular-nums md:col-auto md:row-auto md:text-sm">
                            {entry.stagesCleared} ải
                          </span>

                          <span className="col-start-3 row-start-1 text-right text-base font-extrabold text-[#9a3412] tabular-nums md:col-auto md:row-auto">
                            {formatScore(entry.totalScore)}
                            <span className="text-xs font-bold text-[#6b4c30]">
                              {' '}
                              đ
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </section>
            ) : (
              <p className="text-center text-sm font-semibold text-[#e9d5b5]">
                Mời thêm hiệp sĩ tham gia bằng{' '}
                <button
                  type="button"
                  onClick={() => setIsQrOpen(true)}
                  className="cursor-pointer font-extrabold text-[#fde047] underline decoration-[#f59e0b] underline-offset-4 hover:text-[#fffbeb]"
                >
                  chiếu chỉ mã QR lớp học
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

const RANK_STYLES: Record<
  RoyalRankInfo['id'],
  { icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; color: string }
> = {
  king: {
    icon: Crown,
    color:
      'border-[#b45309] bg-gradient-to-b from-[#fef08a] to-[#f59e0b] text-[#3b1704] shadow-[0_2px_0_#78350f]',
  },
  prime_minister: {
    icon: Award,
    color:
      'border-[#9a3412] bg-gradient-to-b from-[#ffedd5] to-[#fdba74] text-[#431407] shadow-[0_2px_0_#7c2d12]',
  },
  general: {
    icon: Swords,
    color:
      'border-[#047857] bg-gradient-to-b from-[#d1fae5] to-[#6ee7b7] text-[#064e3b] shadow-[0_2px_0_#065f46]',
  },
  knight: {
    icon: Shield,
    color:
      'border-[#854d0e] bg-gradient-to-b from-[#fef9c3] to-[#fde047] text-[#422006] shadow-[0_2px_0_#713f12]',
  },
  scholar: {
    icon: GraduationCap,
    color:
      'border-[#8c6b43] bg-gradient-to-b from-[#fffaf0] to-[#ebd9b9] text-[#3d2310] shadow-[0_2px_0_#7c5c3b]',
  },
  citizen: {
    icon: User,
    color:
      'border-[#a88a62] bg-[#f5e7cb] text-[#5a3d24] shadow-[0_1.5px_0_#8c6b43]',
  },
};

function RankBadge({ rank }: { rank: RoyalRankInfo }) {
  const { icon: Icon, color } = RANK_STYLES[rank.id];
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border-2 px-2.5 py-0.5 text-xs font-extrabold ${color}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.3} />
      <span className="truncate">{rank.titleVi}</span>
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

  const gridPlacement =
    slotPosition === 1
      ? 'md:col-start-2 md:row-start-1 md:-translate-y-2'
      : slotPosition === 2
        ? 'md:col-start-1 md:row-start-1'
        : 'md:col-start-3 md:row-start-1';

  const ribbonLabel = isKingSlot
    ? '#1 · Ngôi Quốc Vương'
    : `#${slotPosition} · Ngôi Tể Tướng`;

  return (
    <article
      id={isCurrentStudent ? 'current-player' : undefined}
      className={`relative flex min-w-0 flex-col ${gridPlacement}`}
    >
      {/* Carved Oak & Brass Throne Header Ribbon */}
      <div
        className={`rpg-wood relative z-20 mx-auto -mb-3 flex w-[88%] items-center justify-center gap-2 rounded-2xl px-3.5 py-2 text-center ${
          isKingSlot ? 'ring-2 ring-[#fbbf24]' : ''
        }`}
      >
        {isKingSlot ? (
          <Crown className="h-4 w-4 shrink-0 text-[#fde047]" strokeWidth={2.5} />
        ) : (
          <Award className="h-4 w-4 shrink-0 text-[#fdba74]" strokeWidth={2.3} />
        )}
        <span className="truncate text-xs font-extrabold tracking-wide text-[#fffbeb] uppercase">
          {ribbonLabel}
        </span>
      </div>

      {/* Warm Parchment Throne Body */}
      <div
        className={`relative z-10 flex flex-1 flex-col items-center justify-between rounded-2xl px-5 pt-6 pb-5 text-center ${
          isKingSlot ? 'rpg-parchment-gold' : 'rpg-parchment'
        } ${isCurrentStudent ? 'ring-2 ring-[#fbbf24]' : ''}`}
      >
        <BrassCornerPins />

        {isCurrentStudent && (
          <span className="absolute top-4 right-4 rounded-md border border-[#b45309] bg-[#fde68a] px-2 py-0.5 text-[11px] font-extrabold text-[#78350f]">
            Em
          </span>
        )}

        {entry ? (
          <>
            <div className="flex w-full flex-col items-center">
              {/* Sculpted Portrait Plinth */}
              <div
                className={`relative flex h-24 w-24 flex-col items-center justify-center rounded-2xl border-2 p-2 ${
                  isKingSlot
                    ? 'border-[#d97706] bg-gradient-to-b from-[#fffbeb] via-[#fef3c7] to-[#fde68a] shadow-[0_4px_0_#b45309]'
                    : 'border-[#cbb084] bg-[#fffdf7] shadow-[0_4px_0_#b59668]'
                }`}
              >
                <KnightPortrait
                  avatarId={entry.avatarId}
                  avatarUrl={entry.avatarUrl}
                  alt=""
                  className="pixel-art h-16 w-16 object-contain"
                />
                <span
                  aria-hidden="true"
                  className="-mt-1 h-2.5 w-14 rounded-full border border-[#14532d] bg-gradient-to-b from-[#4ade80] via-[#22c55e] to-[#15803d] shadow-[0_1.5px_0_#3a200e]"
                />
              </div>

              <h3
                title={entry.displayName}
                className="mt-3 mb-2 max-w-full truncate text-lg font-extrabold text-[#2d190b]"
              >
                {entry.displayName}
              </h3>

              <RankBadge rank={entry.rank} />

              {entry.totalScore <= 0 && (
                <p className="mt-1.5 text-xs font-bold text-[#7c5c3b]">
                  Cần ghi điểm để chính thức đăng quang
                </p>
              )}
            </div>

            <div className="rpg-parchment-well mt-4 flex w-full items-baseline justify-between gap-2 rounded-xl px-3.5 py-2.5 tabular-nums">
              <span className="text-xs font-extrabold text-[#6b4c30]">
                {entry.stagesCleared} ải đã vượt
              </span>
              <span
                className={`text-xl font-extrabold sm:text-2xl ${
                  isKingSlot ? 'text-[#b45309]' : 'text-[#2d190b]'
                }`}
              >
                {formatScore(entry.totalScore)}{' '}
                <span className="text-xs font-bold text-[#6b4c30]">điểm</span>
              </span>
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-4">
            <RankBadge rank={throneTargetRank} />
            <p className="text-sm font-bold text-[#6b4c30]">
              Ngai vị còn trống
            </p>
            <button
              type="button"
              onClick={onOpenQr}
              className="rpg-btn-wood inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold"
            >
              <QrCode className="h-3.5 w-3.5 text-[#fcd34d]" strokeWidth={2.3} />
              <span>Mời hiệp sĩ</span>
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
