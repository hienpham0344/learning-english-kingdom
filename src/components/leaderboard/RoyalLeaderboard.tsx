'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import {
  formatTimeVi,
  ROYAL_HALL_TIMING,
} from '@/components/leaderboard/royal-hall-tokens';
import { useLeaderboardMotion } from '@/components/leaderboard/useLeaderboardMotion';

const PLAYER_TOKEN_STORAGE_KEY = 'pt_player_token';

export function RoyalLeaderboard() {
  const router = useRouter();
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [autoUpdateEnabled, setAutoUpdateEnabled] = useState<boolean>(true);
  const [pollError, setPollError] = useState<string | null>(null);
  const [lastFetchedTime, setLastFetchedTime] = useState<string>('');
  const [currentPlayerId, setCurrentPlayerId] = useState<string | null>(null);
  const [isQrOpen, setIsQrOpen] = useState<boolean>(false);

  const inFlightRef = useRef<boolean>(false);
  const requestSeqRef = useRef(0);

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
    const requestSeq = ++requestSeqRef.current;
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
      if (requestSeq !== requestSeqRef.current) return;
      setData(payload);
      setPollError(null);
      setLastFetchedTime(formatTimeVi(payload.updatedAt));
    } catch {
      if (requestSeq !== requestSeqRef.current) return;
      setPollError('Đang kết nối lại…');
    } finally {
      if (requestSeq === requestSeqRef.current) {
        inFlightRef.current = false;
        setIsLoading(false);
        if (manual) setIsRefreshing(false);
      }
    }
  }, []);

  // Initial load once on mount
  useEffect(() => {
    void fetchLeaderboard(false);
    return () => {
      requestSeqRef.current += 1;
      inFlightRef.current = false;
    };
  }, [fetchLeaderboard]);

  // Real-time classroom polling (3s) when autoUpdateEnabled is on
  useEffect(() => {
    if (!autoUpdateEnabled) return;
    const timer = window.setInterval(() => {
      void fetchLeaderboard(false);
    }, ROYAL_HALL_TIMING.pollIntervalMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [autoUpdateEnabled, fetchLeaderboard]);

  const entries = useMemo<LeaderboardEntry[]>(
    () => data?.entries ?? [],
    [data],
  );

  const sessionName = data?.sessionName || DEFAULT_SESSION_NAME;
  const podiumEntries = useMemo(() => entries.slice(0, 3), [entries]);
  const rosterEntries = useMemo(() => entries.slice(3), [entries]);

  const currentStudentEntry = useMemo(() => {
    if (!currentPlayerId) return null;
    return entries.find((item) => item.playerId === currentPlayerId) ?? null;
  }, [entries, currentPlayerId]);

  const {
    improvedPositions,
    coronationPlayerId,
    coronationNonce,
    tiedPlayerIds,
    prefersReducedMotion,
  } = useLeaderboardMotion(entries);

  const openQr = () => setIsQrOpen(true);

  return (
    <>
      <div
        inert={isQrOpen}
        className="royal-hall-root flex min-h-dvh flex-col"
      >
        <GameNavigationHUD
          sessionName={sessionName}
          isLoading={isLoading}
          autoUpdateEnabled={autoUpdateEnabled}
          isRefreshing={isRefreshing}
          pollError={pollError}
          lastFetchedTime={lastFetchedTime}
          onOpenQr={openQr}
          onGoKingdom={() => router.push('/')}
          onGoTeacher={() => router.push('/teacher')}
          onToggleAutoUpdate={() => setAutoUpdateEnabled((prev) => !prev)}
          onManualRefresh={() => void fetchLeaderboard(true)}
        />

        <main className="mx-auto flex w-full max-w-[72rem] flex-1 flex-col gap-4 px-3 py-4 sm:gap-5 sm:px-5 sm:py-5">
          {isLoading ? (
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
                lastFetchedTime={lastFetchedTime}
                improvedPositions={improvedPositions}
                coronationPlayerId={coronationPlayerId}
                coronationNonce={coronationNonce}
                tiedPlayerIds={tiedPlayerIds}
                reducedMotion={prefersReducedMotion}
              />

              {rosterEntries.length > 0 ? (
                <LeaderboardRoster
                  entries={rosterEntries}
                  currentPlayerId={currentPlayerId}
                  improvedPositions={improvedPositions}
                  tiedPlayerIds={tiedPlayerIds}
                  reducedMotion={prefersReducedMotion}
                />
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

      <ClassroomQrModal
        isOpen={isQrOpen}
        onClose={() => setIsQrOpen(false)}
        sessionName={sessionName}
      />
    </>
  );
}
