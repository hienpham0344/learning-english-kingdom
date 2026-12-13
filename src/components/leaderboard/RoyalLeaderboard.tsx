'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Crown, GraduationCap, QrCode, RefreshCw, Trophy } from 'lucide-react';
import { PageShell } from '@/components/layout/PageShell';
import { RoyalAppHeader } from '@/components/layout/RoyalAppHeader';
import { ClassroomQrModal } from '@/components/leaderboard/ClassroomQrModal';
import {
  PixelBadge,
  PixelButton,
  PixelCoinIcon,
  PixelFrame,
  RoyalRankBadge,
} from '@/components/pixel/PixelFrame';
import { DEFAULT_SESSION_NAME, getAvatarSpriteUrl } from '@/lib/constants';
import type { KingdomStateResponse, LeaderboardEntry, LeaderboardResponse } from '@/types/kingdom';

const POLL_INTERVAL_MS = 3000;
const PLAYER_TOKEN_STORAGE_KEY = 'pt_player_token';

const ROSTER_GRID_COLS =
  'grid w-full grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-2.5 px-3.5 sm:px-5 md:grid-cols-[4rem_minmax(0,1fr)_12.5rem_6.5rem_7.5rem] md:gap-3';
const ROSTER_SCORE_COL = 'w-[5.5rem] text-right md:w-auto';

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
  const router = useRouter();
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
  const podium = entries.slice(0, 3);
  const rosterEntries = useMemo(() => entries.slice(3), [entries]);

  const currentStudentEntry = useMemo(() => {
    if (!currentPlayerId) return null;
    return entries.find((item) => item.playerId === currentPlayerId) ?? null;
  }, [entries, currentPlayerId]);

  const openQr = () => setIsQrOpen(true);
  const header = (
    <RoyalAppHeader
      position="sticky"
      maxWidth="standard"
      title="Bảng Vàng Hoàng Gia"
      sessionBadge={
        <PixelBadge
          variant="gold"
          size="md"
          className="max-w-full sm:max-w-40 md:max-w-32 lg:max-w-40 xl:max-w-60"
        >
          <span className="truncate" title={sessionName}>
            Ca học: {isLoading ? 'Đang tải…' : sessionName}
          </span>
        </PixelBadge>
      }
      primaryActions={
        <>
          <PixelButton
            variant="gold"
            size="sm"
            className="min-h-11 min-w-11 px-2.5!"
            onClick={openQr}
            title="Mã QR Lớp"
            aria-haspopup="dialog"
          >
            <QrCode className="size-5" aria-hidden="true" />
            <span className="sr-only min-[460px]:not-sr-only">Mã QR Lớp</span>
          </PixelButton>
          <PixelButton
            variant="wood"
            size="sm"
            className="min-h-11 min-w-11 px-2.5!"
            onClick={() => router.push('/')}
            title="Về Vương Quốc"
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
            <span className="sr-only lg:not-sr-only">Về Vương Quốc</span>
          </PixelButton>
        </>
      }
      overflowActions={
        <>
          <PixelButton
            variant="wood"
            size="sm"
            className="min-h-11"
            onClick={() => void fetchLeaderboard(true)}
            disabled={isRefreshing}
            aria-label="Làm mới bảng xếp hạng"
            title={lastFetchedTime ? `Cập nhật lúc ${lastFetchedTime}` : 'Làm mới'}
          >
            <RefreshCw
              aria-hidden="true"
              className={`size-4 ${isRefreshing ? 'motion-safe:animate-[spin_1s_steps(8,end)_infinite]' : ''}`}
            />
            <span role="status" className={pollError ? 'text-[#fcd34d]' : 'text-[#a7f3d0]'}>
              {pollError || (isRefreshing ? 'Đang cập nhật…' : 'Tự động cập nhật')}
            </span>
          </PixelButton>
          <PixelButton
            variant="wood"
            size="sm"
            className="min-h-11 min-w-11"
            onClick={() => router.push('/teacher')}
            title="Cổng Giáo Viên"
          >
            <GraduationCap className="size-5" aria-hidden="true" />
            <span className="md:sr-only lg:not-sr-only">Cổng Giáo Viên</span>
          </PixelButton>
        </>
      }
    />
  );

  return (
    <>
      <div inert={isQrOpen}>
        <PageShell
        variant="hall"
        maxWidth="standard"
        header={header}
        mainClassName="space-y-6 text-sm leading-[1.35]"
        toast={
          pollError && (
            <PixelBadge variant="crimson" size="md" className="md:hidden">
              {pollError}
            </PixelBadge>
          )
        }
      >
        {isLoading ? (
          <PixelFrame role="status" className="mx-auto mt-10 w-fit px-6 py-4 font-bold">
            Đang mở sổ vàng Phong Thần…
          </PixelFrame>
        ) : entries.length === 0 ? (
          <PixelFrame className="mx-auto mt-6 max-w-xl p-6 text-center sm:p-10">
            <Trophy className="mx-auto mb-3 size-9 text-[#92400e]" aria-hidden="true" />
            <h2 className="text-xl leading-[1.35] font-bold">Ngai vàng đang chờ chủ nhân</h2>
            <p className="mt-2 font-semibold text-[#6b4c30]">
              Quét mã QR lớp học để tiến vào Tiểu Vương Quốc Phước Tân và ghi điểm đầu tiên!
            </p>
            <PixelButton variant="gold" className="mt-5" onClick={openQr} aria-haspopup="dialog">
              <QrCode className="size-4" aria-hidden="true" />
              Hiện mã QR vào lớp
            </PixelButton>
          </PixelFrame>
        ) : (
          <>
            <section
              id={currentStudentEntry && currentStudentEntry.position <= 3 ? 'current-player' : undefined}
              aria-label="Ba học sinh dẫn đầu"
              className="scroll-mt-20"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-lg leading-[1.35] font-bold text-[#fef3c7]">
                  <Trophy className="size-5 text-[#fbbf24]" aria-hidden="true" />
                  Tam Đại Ngai Vàng
                </h2>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-bold text-[#e9d5b5]">
                  {currentStudentEntry && (
                    <a href="#current-player" className="hover:underline">
                      <PixelBadge variant="gold" size="md">
                        Hạng của em
                        <span className="font-pixel text-lg leading-none tabular-nums">
                          #{currentStudentEntry.position}
                        </span>
                      </PixelBadge>
                    </a>
                  )}
                  <span>{entries.length} hiệp sĩ</span>
                  {lastFetchedTime && <span className="tabular-nums">Cập nhật lúc {lastFetchedTime}</span>}
                </div>
              </div>

              <div className="hidden md:grid md:grid-cols-3 md:items-end md:gap-4">
                {[2, 1, 3].map((place) => {
                  const entry = podium[place - 1];
                  return entry && (
                    <PodiumCard
                      key={entry.playerId}
                      entry={entry}
                      isMe={entry.playerId === currentPlayerId}
                    />
                  );
                })}
              </div>
              <div className="grid gap-2.5 md:hidden">
                {podium.map((entry) => (
                  <MobilePodiumCard
                    key={entry.playerId}
                    entry={entry}
                    isMe={entry.playerId === currentPlayerId}
                  />
                ))}
              </div>
              {podium.some((entry) => entry.totalScore <= 0) && (
                <p className="mt-4 text-center font-semibold text-[#e9d5b5]">
                  Cần ghi điểm để chính thức đăng quang
                </p>
              )}
            </section>

            {rosterEntries.length > 0 ? (
              <Roster entries={rosterEntries} currentPlayerId={currentPlayerId} />
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2 font-semibold">
                Mời thêm hiệp sĩ tham gia bằng
                <PixelButton variant="gold" size="sm" onClick={openQr} aria-haspopup="dialog">
                  <QrCode className="size-4" aria-hidden="true" />
                  Mã QR Lớp
                </PixelButton>
              </div>
            )}
          </>
        )}
        </PageShell>
      </div>
      <ClassroomQrModal
        isOpen={isQrOpen}
        onClose={() => setIsQrOpen(false)}
        sessionName={sessionName}
      />
    </>
  );
}

function KnightPortrait({ entry, className }: { entry: LeaderboardEntry; className: string }) {
  const { avatarId, avatarUrl } = entry;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const fallback = avatarUrl || getAvatarSpriteUrl(avatarId);
  const sprite = /^knight-\d+$/.test(avatarId) ? `/world/actors/${avatarId}.png` : fallback;

  return (
    <div className={`pixel-carved-well aspect-square shrink-0 rounded-[2px] ${className}`}>
      <img
        src={failedSrc === sprite ? fallback : sprite}
        alt=""
        onError={() => setFailedSrc(sprite)}
        className="pixel-art h-full w-full object-contain [image-rendering:pixelated]"
      />
    </div>
  );
}

interface StudentProps {
  entry: LeaderboardEntry;
  isMe: boolean;
}

function PlaceBadge({ position }: { position: number }) {
  return (
    <PixelBadge
      variant={position === 1 ? 'gold' : position === 2 ? 'slate' : 'wood'}
      size="md"
      className="justify-center px-2!"
    >
      <span className="font-pixel text-2xl leading-none tabular-nums">#{position}</span>
    </PixelBadge>
  );
}

function StudentBadge() {
  return (
    <PixelBadge variant="emerald" size="md" className="shrink-0 px-1.5!">
      Em
    </PixelBadge>
  );
}

function PodiumCard({ entry, isMe }: StudentProps) {
  const first = entry.position === 1;
  return (
    <PixelFrame
      variant={first ? 'gold' : 'parchment'}
      className={`grid min-w-0 grid-cols-1 justify-items-center gap-3 px-4 pb-4 text-center ${
        first ? 'col-start-2 pt-8' : 'pt-4'
      }`}
    >
      <div className="flex items-center justify-center gap-2">
        {first && <Crown className="size-6 text-[#92400e]" aria-hidden="true" />}
        <PlaceBadge position={entry.position} />
        {isMe && <StudentBadge />}
      </div>
      <KnightPortrait entry={entry} className="size-20 p-1.5" />
      <h3
        title={entry.displayName}
        className="line-clamp-2 min-h-[2.75rem] w-full text-base leading-[1.35] font-bold break-words"
      >
        {entry.displayName}
      </h3>
      <RoyalRankBadge rank={entry.rank} size="lg" />
      <dl className="pixel-carved-well grid w-full grid-cols-2 divide-x-2 divide-[#c8a064] rounded-[2px] py-2 text-[13px] leading-[1.35] font-bold">
        <div>
          <dt className="flex items-center justify-center gap-1">
            <PixelCoinIcon />
            Điểm
          </dt>
          <dd className="font-pixel text-2xl leading-none text-[#9a3412] tabular-nums">
            {formatScore(entry.totalScore)}
          </dd>
        </div>
        <div>
          <dt>Vượt ải</dt>
          <dd className="font-pixel text-2xl leading-none tabular-nums">{entry.stagesCleared}</dd>
        </div>
      </dl>
    </PixelFrame>
  );
}

function StudentDetails({ entry, isMe }: StudentProps) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <span
          title={entry.displayName}
          className="line-clamp-2 min-w-0 text-[15px] leading-[1.35] font-bold break-words"
        >
          {entry.displayName}
        </span>
        {isMe && <StudentBadge />}
      </div>
      <div className="mt-1 text-[13px] leading-[1.35] font-bold text-[#78472a] md:hidden">
        {entry.rank.titleVi}
      </div>
    </div>
  );
}

function StudentScore({ entry }: { entry: LeaderboardEntry }) {
  return (
    <div className="text-right text-[13px] leading-[1.35] font-bold text-[#5c351f]">
      <div className="flex items-center justify-end gap-1">
        <PixelCoinIcon className="size-4 md:hidden" />
        <span className="font-pixel text-2xl leading-none text-[#9a3412] tabular-nums">
          {formatScore(entry.totalScore)}
        </span>
        <span className="sr-only">điểm</span>
      </div>
      <div className="md:hidden">
        <span className="font-pixel text-lg leading-none tabular-nums">{entry.stagesCleared}</span> ải
      </div>
    </div>
  );
}

function MobilePodiumCard({ entry, isMe }: StudentProps) {
  return (
    <PixelFrame
      variant={entry.position === 1 ? 'gold' : 'parchment'}
      pins={false}
      className="grid grid-cols-[3rem_3.25rem_minmax(0,1fr)_auto] items-center gap-2.5 p-3"
    >
      <PlaceBadge position={entry.position} />
      <KnightPortrait entry={entry} className="size-[3.25rem] p-1" />
      <StudentDetails entry={entry} isMe={isMe} />
      <StudentScore entry={entry} />
    </PixelFrame>
  );
}

function Roster({
  entries,
  currentPlayerId,
}: {
  entries: LeaderboardEntry[];
  currentPlayerId: string | null;
}) {
  return (
    <section aria-label="Từ hạng 4 trở đi">
      <PixelFrame variant="parchment" pins={false} className="overflow-hidden p-0">
        <div
          aria-hidden="true"
          className={`${ROSTER_GRID_COLS} rpg-wood-slim border-x-0 border-t-0 py-3 text-[13px] leading-[1.35] font-bold text-[#fde68a] uppercase`}
        >
          <span className="text-center">Hạng</span>
          <span>Hiệp sĩ</span>
          <span className="hidden md:block">Danh hiệu</span>
          <span className="hidden text-right md:block">Vượt ải</span>
          <span className={ROSTER_SCORE_COL}>Tổng điểm</span>
        </div>
        <ul className="w-full divide-y-2 divide-[#dfc69e]">
          {entries.map((entry) => {
            const isMe = entry.playerId === currentPlayerId;
            return (
              <li
                key={entry.playerId}
                id={isMe ? 'current-player' : undefined}
                className={`${ROSTER_GRID_COLS} scroll-mt-20 py-3 ${isMe ? 'bg-[#fef08a]' : ''}`}
              >
                <PixelBadge variant="wood" size="md" className="justify-center px-1!">
                  <span className="font-pixel text-lg leading-none tabular-nums">#{entry.position}</span>
                </PixelBadge>
                <div className="flex min-w-0 items-center gap-2.5">
                  <KnightPortrait entry={entry} className="hidden size-10 p-0.5 lg:block" />
                  <StudentDetails entry={entry} isMe={isMe} />
                </div>
                <div className="hidden md:flex">
                  <RoyalRankBadge rank={entry.rank} size="lg" />
                </div>
                <div className="hidden text-right md:block">
                  <span className="font-pixel text-xl leading-none tabular-nums">
                    {entry.stagesCleared}
                  </span>
                  <span className="sr-only"> ải</span>
                </div>
                <div className={ROSTER_SCORE_COL}>
                  <StudentScore entry={entry} />
                </div>
              </li>
            );
          })}
        </ul>
      </PixelFrame>
    </section>
  );
}
