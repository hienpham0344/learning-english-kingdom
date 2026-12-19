'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { QrCode } from 'lucide-react';
import { playClick } from '@/lib/audio/sound-8bit';
import { DEFAULT_SESSION_NAME } from '@/lib/constants';
import type {
  KingdomStateResponse,
  LeaderboardEntry,
  LeaderboardResponse,
} from '@/types/kingdom';
import { ChampionPodium } from '@/components/leaderboard/ChampionPodium';
import { ClassroomQrModal } from '@/components/leaderboard/ClassroomQrModal';
import { GameNavigationHUD } from '@/components/leaderboard/GameNavigationHUD';
import { LeaderboardRoster } from '@/components/leaderboard/LeaderboardRoster';
import { LeaderboardState } from '@/components/leaderboard/LeaderboardState';
import { RoyalHallBackground } from '@/components/leaderboard/RoyalHallBackground';
import {
  formatTimeVi,
  ROYAL_HALL_COLORS,
  ROYAL_HALL_TIMING,
} from '@/components/leaderboard/royal-hall-tokens';
import { useLeaderboardMotion } from '@/components/leaderboard/useLeaderboardMotion';

const PLAYER_TOKEN_STORAGE_KEY = 'pt_player_token';

export type ArchiveLeaderboardSessionStatus = 'active' | 'archived';

export interface ArchiveLeaderboardCohort {
  schoolYear: string | null;
  semester: string | null;
  gradeLabel: string | null;
}

export interface ArchiveAwareLeaderboardResponse extends LeaderboardResponse {
  sessionStatus?: ArchiveLeaderboardSessionStatus;
  archivedAt?: string | null;
  cohort?: ArchiveLeaderboardCohort;
}

export interface ArchiveLookupError {
  status: number;
  message: string;
}

export interface RoyalLeaderboardProps {
  archiveSessionId?: string;
  initialData?: ArchiveAwareLeaderboardResponse | null;
  initialArchiveError?: ArchiveLookupError | null;
  initialCurrentPlayer?: { id: string; sessionId: string } | null;
}

export function normalizeArchiveSessionId(value?: string | string[]) {
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
}

export function buildLeaderboardApiUrl(archiveSessionId?: string) {
  const sessionId = normalizeArchiveSessionId(archiveSessionId);
  return sessionId
    ? `/api/leaderboard?sessionId=${encodeURIComponent(sessionId)}`
    : '/api/leaderboard';
}

export async function requestLeaderboard(
  value?: string,
  signal?: AbortSignal,
): Promise<ArchiveAwareLeaderboardResponse | ArchiveLookupError> {
  const archiveSessionId = normalizeArchiveSessionId(value);
  const res = await fetch(buildLeaderboardApiUrl(archiveSessionId), { cache: 'no-store', signal });
  if (archiveSessionId && (res.status === 400 || res.status === 404)) {
    await res.json().catch(() => null);
    return {
      status: res.status,
      message: res.status === 400
        ? 'Mã hồ sơ Bảng Vàng lưu trữ không hợp lệ.'
        : 'Không tìm thấy hồ sơ Bảng Vàng lưu trữ cho ca học này.',
    };
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const payload = (await res.json()) as ArchiveAwareLeaderboardResponse;
  // An older endpoint may ignore sessionId and return the active classroom instead.
  if (archiveSessionId && payload.sessionId.toLowerCase() !== archiveSessionId.toLowerCase()) {
    throw new Error('Leaderboard session mismatch');
  }
  return payload;
}

export function shouldEnableLeaderboardPolling({
  autoUpdateEnabled,
  isArchivedSession,
  hasArchiveError,
  isPendingSessionLookup,
}: {
  autoUpdateEnabled: boolean;
  isArchivedSession: boolean;
  hasArchiveError: boolean;
  isPendingSessionLookup: boolean;
}) {
  return autoUpdateEnabled && !isArchivedSession && !hasArchiveError && !isPendingSessionLookup;
}

export function resolveHighlightedPlayerId({
  player,
  leaderboardSessionId,
  isArchived,
}: {
  player: RoyalLeaderboardProps['initialCurrentPlayer'];
  leaderboardSessionId: string | null;
  isArchived: boolean;
}) {
  if (isArchived || !player || !leaderboardSessionId || player.sessionId !== leaderboardSessionId) {
    return null;
  }
  return player.id;
}

export function formatArchivedTimestampVi(archivedAt?: string | null) {
  if (!archivedAt) return null;
  const date = new Date(archivedAt);
  if (Number.isNaN(date.getTime())) return null;

  const formatter = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  // Keep the date first even on runtimes where vi-VN puts the time first.
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return `${parts.day}/${parts.month}/${parts.year}, ${parts.hour}:${parts.minute}`;
}

function useOptionalRouter() {
  try {
    return useRouter();
  } catch {
    return null;
  }
}

export function RoyalLeaderboard({ archiveSessionId, ...props }: RoyalLeaderboardProps) {
  const normalizedArchiveSessionId = normalizeArchiveSessionId(archiveSessionId);
  // Reset data, modal, requests and motion together before painting a different session.
  return (
    <SessionLeaderboard
      key={normalizedArchiveSessionId}
      archiveSessionId={normalizedArchiveSessionId}
      {...props}
    />
  );
}

function SessionLeaderboard({
  archiveSessionId: normalizedArchiveSessionId,
  initialData = null,
  initialArchiveError = null,
  initialCurrentPlayer = null,
}: RoyalLeaderboardProps) {
  const router = useOptionalRouter();
  const [archiveError, setArchiveError] = useState(initialArchiveError);
  const [data, setData] = useState(initialArchiveError ? null : initialData);
  const [isLoading, setIsLoading] = useState(!initialData && !initialArchiveError);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [autoUpdateEnabled, setAutoUpdateEnabled] = useState<boolean>(true);
  const [pollError, setPollError] = useState<string | null>(null);
  const [lastFetchedTime, setLastFetchedTime] = useState<string>('');
  const [currentPlayer, setCurrentPlayer] = useState(initialCurrentPlayer);
  const [isQrOpen, setIsQrOpen] = useState<boolean>(false);

  const inFlightRef = useRef<AbortController | null>(null);
  const isArchivedSession = data?.sessionStatus === 'archived';
  const isPendingSessionLookup = Boolean(normalizedArchiveSessionId) && !data;
  const suppressLiveAndQr = isArchivedSession || Boolean(archiveError) || isPendingSessionLookup;
  const pollingEnabled = shouldEnableLeaderboardPolling({
    autoUpdateEnabled,
    isArchivedSession,
    hasArchiveError: Boolean(archiveError),
    isPendingSessionLookup,
  });

  // Only look up the local student once a deep link is known to be live.
  useEffect(() => {
    if (suppressLiveAndQr || typeof window === 'undefined') return;

    let token: string | null;
    try {
      token = window.localStorage.getItem(PLAYER_TOKEN_STORAGE_KEY);
    } catch {
      return;
    }
    if (!token) return;

    const controller = new AbortController();
    fetch(`/api/kingdom/state?playerToken=${encodeURIComponent(token)}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as KingdomStateResponse;
      })
      .then((state) => {
        if (!controller.signal.aborted && state?.player?.id && state.player.sessionId) {
          const { id, sessionId } = state.player;
          setCurrentPlayer({ id, sessionId });
        }
      })
      .catch(() => {
        // Non-fatal: student can still view full public leaderboard
      });

    return () => controller.abort();
  }, [suppressLiveAndQr]);

  const fetchLeaderboard = useCallback(async (manual = false) => {
    if (inFlightRef.current && !manual) {
      return;
    }
    inFlightRef.current?.abort();
    const controller = new AbortController();
    inFlightRef.current = controller;
    if (manual) {
      setIsRefreshing(true);
    }

    try {
      const result = await requestLeaderboard(normalizedArchiveSessionId, controller.signal);
      if (controller.signal.aborted) return;
      setPollError(null);
      if ('status' in result) {
        setArchiveError(result);
        setData(null);
        setIsQrOpen(false);
        return;
      }
      setArchiveError(null);
      setData(result);
      setLastFetchedTime(formatTimeVi(result.updatedAt));
      if (result.sessionStatus === 'archived') setIsQrOpen(false);
    } catch {
      if (controller.signal.aborted) return;
      setPollError('Đang kết nối lại…');
    } finally {
      if (!controller.signal.aborted) {
        inFlightRef.current = null;
        setIsLoading(false);
        if (manual) setIsRefreshing(false);
      }
    }
  }, [normalizedArchiveSessionId]);

  useEffect(() => {
    if (!initialData && !initialArchiveError) void fetchLeaderboard();
    return () => {
      inFlightRef.current?.abort();
      inFlightRef.current = null;
    };
  }, [fetchLeaderboard, initialData, initialArchiveError]);

  useEffect(() => {
    if (!pollingEnabled) return;
    const timer = window.setInterval(() => {
      void fetchLeaderboard(false);
    }, ROYAL_HALL_TIMING.pollIntervalMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [pollingEnabled, fetchLeaderboard]);

  const entries = useMemo<LeaderboardEntry[]>(
    () => data?.entries ?? [],
    [data],
  );

  const sessionName = data?.sessionName || (
    isPendingSessionLookup || archiveError ? 'Chưa xác định' : DEFAULT_SESSION_NAME
  );
  const podiumEntries = useMemo(() => entries.slice(0, 3), [entries]);
  const rosterEntries = useMemo(() => entries.slice(3), [entries]);

  const effectiveCurrentPlayerId = resolveHighlightedPlayerId({
    player: currentPlayer,
    leaderboardSessionId: data?.sessionId ?? null,
    isArchived: isArchivedSession,
  });
  const currentStudentEntry = useMemo(() => {
    if (!effectiveCurrentPlayerId) return null;
    return entries.find((item) => item.playerId === effectiveCurrentPlayerId) ?? null;
  }, [entries, effectiveCurrentPlayerId]);

  const {
    improvedPositions,
    coronationPlayerId,
    coronationNonce,
    tiedPlayerIds,
    prefersReducedMotion,
  } = useLeaderboardMotion(entries);

  const openQr = () => setIsQrOpen(true);
  const navigate = (href: string) => {
    if (router) router.push(href);
    else if (typeof window !== 'undefined') window.location.assign(href);
  };

  return (
    <>
      <div
        inert={isQrOpen && !suppressLiveAndQr}
        className="royal-hall-root flex min-h-dvh flex-col"
      >
        <GameNavigationHUD
          sessionName={sessionName}
          isLoading={isLoading}
          autoUpdateEnabled={autoUpdateEnabled}
          isRefreshing={isRefreshing}
          pollError={pollError}
          lastFetchedTime={lastFetchedTime}
          isArchivedView={isArchivedSession}
          hideLiveControls={suppressLiveAndQr}
          hideQrButton={suppressLiveAndQr}
          onOpenQr={openQr}
          onGoKingdom={() => navigate('/')}
          onGoTeacher={() => navigate('/teacher')}
          onToggleAutoUpdate={() => setAutoUpdateEnabled((prev) => !prev)}
          onManualRefresh={() => void fetchLeaderboard(true)}
        />

        <main className="mx-auto flex w-full max-w-[72rem] flex-1 flex-col gap-4 px-3 py-4 sm:gap-5 sm:px-5 sm:py-5">
          {isArchivedSession && data && <ArchiveSeal data={data} />}
          {archiveError ? (
            <ArchiveNotice error={archiveError} reducedMotion={prefersReducedMotion} />
          ) : isLoading ? (
            <LeaderboardState
              kind="loading"
              reducedMotion={prefersReducedMotion}
            />
          ) : !data && pollError ? (
            <LeaderboardState
              kind="error"
              errorMessage="Không thể tải dữ liệu từ máy chủ Sảnh Hoàng Gia."
              reducedMotion={prefersReducedMotion}
              onRetry={() => {
                setIsLoading(true);
                void fetchLeaderboard(true);
              }}
            />
          ) : isArchivedSession && entries.length === 0 ? (
            <ArchiveNotice reducedMotion={prefersReducedMotion} />
          ) : entries.length === 0 ? (
            <LeaderboardState
              kind="empty"
              reducedMotion={prefersReducedMotion}
              onOpenQr={openQr}
            />
          ) : (
            <>
              <ChampionPodium
                entries={podiumEntries}
                totalPlayers={entries.length}
                currentStudentEntry={currentStudentEntry}
                lastFetchedTime={isArchivedSession ? '' : lastFetchedTime}
                improvedPositions={improvedPositions}
                coronationPlayerId={coronationPlayerId}
                coronationNonce={coronationNonce}
                tiedPlayerIds={tiedPlayerIds}
                reducedMotion={prefersReducedMotion}
              />

              {rosterEntries.length > 0 ? (
                <LeaderboardRoster
                  entries={rosterEntries}
                  currentPlayerId={effectiveCurrentPlayerId}
                  improvedPositions={improvedPositions}
                  tiedPlayerIds={tiedPlayerIds}
                  reducedMotion={prefersReducedMotion}
                />
              ) : isArchivedSession ? (
                <p className="rounded-[2px] border border-[#C5A36A]/45 bg-[#1A2338] px-4 py-3 text-center text-sm leading-relaxed text-[#D4DFEE]">
                  Đây là toàn bộ danh sách hiệp sĩ khi ca học khép lại.
                </p>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-2.5 rounded-[2px] border border-[#303B52] bg-[#1D263C]/80 px-4 py-3 text-xs font-semibold text-[#A0ACC2]">
                  <span>Mời thêm hiệp sĩ tham gia ca học bằng</span>
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      openQr();
                    }}
                    aria-haspopup="dialog"
                    className="royal-hud-btn-gold inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[2px] px-3 font-heading text-xs font-bold"
                  >
                    <QrCode className="size-3.5" aria-hidden="true" />
                    Mã QR Lớp
                  </button>
                </div>
              )}
            </>
          )}
        </main>

        {/* Compact mobile reconnect banner when data exists but background poll drops */}
        {data && pollError && (
          <div
            aria-live="polite"
            className="pointer-events-none fixed right-3 bottom-3 z-40 lg:hidden"
          >
            <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#C5A36A]/55 bg-[#1B243A] px-3 py-1.5 font-heading text-xs font-semibold text-[#E4C992] shadow-lg">
              {pollError}
            </span>
          </div>
        )}
      </div>

      {!suppressLiveAndQr && (
        <ClassroomQrModal
          isOpen={isQrOpen}
          onClose={() => setIsQrOpen(false)}
          sessionName={sessionName}
        />
      )}
    </>
  );
}

const ARCHIVE_FRAME = 'rounded-[2px] border-2 border-[#C5A36A] bg-[#1D263C]';
const ARCHIVE_BEVEL = {
  boxShadow: `inset 2px 2px 0 rgba(228, 201, 146, 0.24), inset -2px -2px 0 rgba(13, 19, 34, 0.82), 0 0 0 2px ${ROYAL_HALL_COLORS.bgDeep}, 0 4px 0 #090E1A`,
};

function LiveSessionLink() {
  return (
    <Link
      href="/leaderboard"
      className="royal-hud-btn-gold inline-flex min-h-11 items-center justify-center rounded-[2px] px-4 py-2 text-center font-heading text-sm leading-snug font-bold"
    >
      Xem ca học đang diễn ra →
    </Link>
  );
}

function ArchiveSeal({ data }: { data: ArchiveAwareLeaderboardResponse }) {
  const { cohort } = data;
  const schoolYear = cohort?.schoolYear?.trim();
  const archivedAt = formatArchivedTimestampVi(data.archivedAt);
  const chips = [
    cohort?.gradeLabel?.trim(),
    cohort?.semester?.trim(),
    schoolYear && (/^năm học\b/i.test(schoolYear) ? schoolYear : `Năm học ${schoolYear}`),
    archivedAt && `Lưu trữ: ${archivedAt}`,
  ].filter(Boolean);

  return (
    <section
      aria-labelledby="archive-seal-title"
      className={`${ARCHIVE_FRAME} flex flex-wrap items-center justify-between gap-4 p-4 sm:px-5`}
      style={ARCHIVE_BEVEL}
    >
      <div className="min-w-0 break-words">
        <h2
          id="archive-seal-title"
          className="font-heading text-base leading-snug font-bold tracking-wide text-[#E4C992]"
        >
          📜 BẢNG VÀNG LƯU TRỮ · ĐÃ KHÉP LẠI
        </h2>
        <p className="mt-1 text-lg leading-snug font-bold text-[#F1ECE2] sm:text-xl">
          {data.sessionName}
        </p>
        {chips.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-2">
            {chips.map((chip, index) => (
              <li
                key={index}
                className="min-w-0 rounded-[2px] border border-[#C5A36A]/45 bg-[#1A2338] px-2.5 py-1 text-sm leading-relaxed font-semibold text-[#D4DFEE]"
              >
                {chip}
              </li>
            ))}
          </ul>
        )}
      </div>
      <LiveSessionLink />
    </section>
  );
}

function ArchiveNotice({
  error,
  reducedMotion,
}: {
  error?: ArchiveLookupError;
  reducedMotion: boolean;
}) {
  return (
    <section
      role={error ? 'alert' : undefined}
      className={`${ARCHIVE_FRAME} relative overflow-hidden`}
      style={ARCHIVE_BEVEL}
    >
      <RoyalHallBackground reducedMotion={reducedMotion} />
      <div className="relative mx-auto flex min-h-80 max-w-lg flex-col items-center justify-center gap-4 px-5 py-10 text-center">
        <h2 className="font-heading text-xl leading-snug font-bold text-[#E4C992]">
          {error ? 'Không thể mở Bảng Vàng lưu trữ' : 'Ca học lưu trữ chưa ghi nhận điểm số'}
        </h2>
        <p className="text-base leading-relaxed text-[#F1ECE2]">
          {error?.message ?? 'Hồ sơ lớp học này đã khép lại mà chưa có hiệp sĩ nào ghi danh trên Bảng Vàng.'}
        </p>
        <LiveSessionLink />
      </div>
    </section>
  );
}
