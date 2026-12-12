'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Crown,
  GraduationCap,
  QrCode,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  KingdomStateResponse,
  LeaderboardEntry,
  LeaderboardResponse,
} from '@/types/kingdom';
import {
  DEFAULT_SESSION_NAME,
  KINGDOM_TITLE,
  NPC_TEACHER_SPRITE,
  ROYAL_RANK_LIST,
  ROYAL_RANKS,
  SCHOOL_NAME,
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
      setPollError('Đang kết nối lại Đại Điện Phong Thần...');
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
  const top1 = entries[0] ?? null;
  const top2 = entries[1] ?? null;
  const top3 = entries[2] ?? null;
  const rosterEntries = useMemo(() => entries.slice(3), [entries]);

  const currentStudentEntry = useMemo(() => {
    if (!currentPlayerId) return null;
    return entries.find((item) => item.playerId === currentPlayerId) ?? null;
  }, [entries, currentPlayerId]);

  return (
    <div
      className="min-h-screen bg-gradient-to-b from-[#0f172a] via-[#17163b] to-[#1e1b4b] text-slate-100"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 0%, rgba(251, 191, 36, 0.16), transparent 55%), linear-gradient(180deg, #0f172a 0%, #161838 50%, #1e1b4b 100%)',
      }}
    >
      {/* Top Royal Throne Room Header Bar */}
      <header className="border-b-4 border-amber-500/80 bg-[#0b1120]/90 shadow-[0_6px_0_0_rgba(120,53,15,0.55)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Kingdom Title & Session Crest */}
          <div className="flex items-start gap-3 sm:items-center">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center border-4 border-amber-400 bg-gradient-to-br from-amber-500/30 to-amber-900/50 shadow-[0_4px_0_0_#78350f]">
              <Crown className="h-8 w-8 text-amber-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="border-2 border-amber-400/70 bg-amber-500/15 px-2 py-0.5 font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase">
                  🏰 {SCHOOL_NAME}
                </span>
                <span className="border-2 border-indigo-400/60 bg-indigo-500/20 px-2.5 py-0.5 font-[family-name:var(--font-heading)] text-xs font-bold text-indigo-200">
                  Ca học: {sessionName}
                </span>
              </div>
              <h1 className="mt-1 font-[family-name:var(--font-heading)] text-2xl font-bold tracking-tight text-amber-200 sm:text-3xl">
                🏆 Bảng Phong Thần — {KINGDOM_TITLE}
              </h1>
            </div>
          </div>

          {/* Action Buttons: QR Modal + Arena + Teacher Portal */}
          <nav
            aria-label="Điều hướng Vương Quốc"
            className="flex flex-wrap items-center gap-2.5"
          >
            <button
              type="button"
              onClick={() => setIsQrOpen(true)}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 border-2 border-amber-300 bg-amber-400 px-3.5 py-2 font-[family-name:var(--font-heading)] text-sm font-bold text-slate-950 shadow-[0_4px_0_0_#92400e] transition hover:bg-amber-300 active:translate-y-1"
            >
              <QrCode className="h-4 w-4" />
              <span>📱 Mã QR Vào Chơi</span>
            </button>

            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 border-2 border-emerald-400 bg-emerald-600/90 px-3.5 py-2 font-[family-name:var(--font-heading)] text-sm font-bold text-white shadow-[0_4px_0_0_#064e3b] transition hover:bg-emerald-500 active:translate-y-1"
            >
              <Swords className="h-4 w-4" />
              <span>⚔️ Vào Đấu Trường</span>
            </Link>

            <Link
              href="/teacher"
              className="inline-flex min-h-[44px] items-center gap-2 border-2 border-indigo-300/80 bg-indigo-900/90 px-3.5 py-2 font-[family-name:var(--font-heading)] text-sm font-bold text-indigo-100 shadow-[0_4px_0_0_#1e1b4b] transition hover:border-amber-300 hover:bg-indigo-800 active:translate-y-1"
            >
              <GraduationCap className="h-4 w-4" />
              <span>👩‍🏫 Trang Giáo Viên</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:py-8">
        {/* Live 3s Status Strip & Manual Refresh */}
        <section
          aria-label="Trạng thái cập nhật trực tiếp"
          className="flex flex-wrap items-center justify-between gap-3 border-4 border-[#92400e] bg-[#161f38]/95 px-4 py-3 shadow-[0_5px_0_0_#451a03]"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-2 border-2 px-3 py-1 text-xs font-bold ${
                pollError
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                  : 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-none ${
                  pollError
                    ? 'bg-amber-400'
                    : 'animate-pulse bg-emerald-400 shadow-[0_0_8px_#34d399]'
                }`}
              />
              <span>
                {pollError
                  ? pollError
                  : 'TRỰC TIẾP • Tự động cập nhật mỗi 3 giây'}
              </span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-200">
              <Users className="h-4 w-4 text-amber-300" />
              <span>
                <strong className="text-amber-300">{entries.length}</strong> Hiệp
                sĩ đang tranh tài
              </span>
            </span>

            {lastFetchedTime && (
              <span className="font-[family-name:var(--font-pixel)] text-base tracking-wider text-slate-400">
                Cập nhật: {lastFetchedTime}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => void fetchLeaderboard(true)}
            disabled={isRefreshing}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 border-2 border-amber-400/70 bg-slate-900 px-3.5 py-1.5 font-[family-name:var(--font-heading)] text-xs font-bold text-amber-200 shadow-[0_3px_0_0_#451a03] transition hover:border-amber-300 hover:bg-slate-800 active:translate-y-0.5 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
            />
            <span>{isRefreshing ? 'Đang làm mới...' : 'Làm mới ngay'}</span>
          </button>
        </section>

        {/* Current Student Highlight Banner (when student views leaderboard on their device) */}
        {currentStudentEntry && (
          <section
            aria-label="Thứ hạng hiện tại của em"
            className="flex flex-wrap items-center justify-between gap-4 border-4 border-emerald-400 bg-gradient-to-r from-emerald-950/90 via-teal-950/85 to-indigo-950/90 px-4 py-3.5 shadow-[0_6px_0_0_#064e3b]"
          >
            <div className="flex items-center gap-3.5">
              <div className="relative h-14 w-14 shrink-0 border-2 border-emerald-300 bg-slate-950 p-1">
                <img
                  src={
                    currentStudentEntry.avatarUrl ||
                    getAvatarSpriteUrl(currentStudentEntry.avatarId)
                  }
                  alt={currentStudentEntry.displayName}
                  className="h-full w-full object-contain [image-rendering:pixelated]"
                />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="border border-emerald-300 bg-emerald-400 px-2 py-0.5 font-[family-name:var(--font-heading)] text-xs font-extrabold text-slate-950 uppercase">
                    ⭐ Vị Trí Của Em: Hạng #{currentStudentEntry.position}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 border px-2.5 py-0.5 font-[family-name:var(--font-heading)] text-xs font-bold ${currentStudentEntry.rank.badgeBg} ${currentStudentEntry.rank.badgeBorder} ${currentStudentEntry.rank.textColor}`}
                  >
                    <span>{currentStudentEntry.rank.emoji}</span>
                    <span>{currentStudentEntry.rank.titleVi}</span>
                  </span>
                </div>
                <p className="mt-1 font-[family-name:var(--font-heading)] text-lg font-bold text-white">
                  {currentStudentEntry.displayName}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-5">
              <div className="text-right">
                <div className="text-xs font-semibold text-emerald-200 uppercase">
                  Ải đã chinh phục
                </div>
                <div className="font-[family-name:var(--font-pixel)] text-2xl font-bold text-white">
                  ⚔️ {currentStudentEntry.stagesCleared} ải
                </div>
              </div>
              <div className="border-l-2 border-emerald-500/40 pl-5 text-right">
                <div className="text-xs font-semibold text-amber-200 uppercase">
                  Tổng điểm tích lũy
                </div>
                <div className="font-[family-name:var(--font-pixel)] text-3xl font-bold text-amber-300">
                  {formatScore(currentStudentEntry.totalScore)} Đ
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 6-Tier Royal Rank Legend */}
        <section
          aria-label="Hệ thống 6 tước hiệu Hoàng Gia"
          className="border-2 border-indigo-400/40 bg-[#11182d]/90 p-3.5"
        >
          <div className="mb-2.5 flex items-center gap-2 text-xs font-bold tracking-wider text-amber-300 uppercase">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Hệ Thống 6 Bậc Tước Hiệu Hoàng Gia Phước Tân</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {ROYAL_RANK_LIST.map((tier) => (
              <div
                key={tier.id}
                className={`flex flex-col justify-between border-2 p-2 ${tier.badgeBg} ${tier.badgeBorder}`}
              >
                <div
                  className={`font-[family-name:var(--font-heading)] text-xs font-bold ${tier.textColor}`}
                >
                  {tier.emoji} {tier.titleVi}
                </div>
                <div className="mt-1 text-[11px] leading-snug text-slate-200/90">
                  {tier.subtitleVi}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Loading Skeleton */}
        {isLoading ? (
          <section className="border-4 border-amber-500/60 bg-[#151c36]/95 p-10 text-center shadow-[0_8px_0_0_#451a03]">
            <Trophy className="mx-auto h-12 w-12 animate-bounce text-amber-300" />
            <p className="mt-3 font-[family-name:var(--font-heading)] text-xl font-bold text-amber-200">
              Đang mở Đại Điện Phong Thần Tiểu Vương Quốc Phước Tân...
            </p>
          </section>
        ) : entries.length === 0 ? (
          /* Empty State when class session has 0 players yet */
          <section className="border-4 border-amber-400 bg-gradient-to-b from-[#1e1b4b] to-[#111827] p-8 text-center shadow-[0_8px_0_0_#78350f]">
            <div className="mx-auto flex h-24 w-24 items-center justify-center border-4 border-amber-300 bg-slate-900 p-2 shadow-[0_4px_0_0_#78350f]">
              <img
                src={NPC_TEACHER_SPRITE}
                alt="NPC Cô Giáo Dẫn Đường"
                className="h-full w-full object-contain [image-rendering:pixelated]"
              />
            </div>
            <h2 className="mt-4 font-[family-name:var(--font-heading)] text-2xl font-bold text-amber-200">
              👑 Ngai Vàng Quốc Vương Đang Chờ Chủ Nhân Đầu Tiên!
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-base text-slate-300">
              Hiện chưa có hiệp sĩ nào ghi danh trong ca học{' '}
              <strong className="text-amber-300">{sessionName}</strong>. Thầy cô
              hãy bấm <strong>📱 Mã QR Vào Chơi</strong> để chiếu lên màn hình
              cho cả lớp cùng quét mã tham chiến nhé!
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setIsQrOpen(true)}
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 border-2 border-amber-200 bg-amber-400 px-5 py-2.5 font-[family-name:var(--font-heading)] text-base font-bold text-slate-950 shadow-[0_4px_0_0_#92400e] transition hover:bg-amber-300 active:translate-y-1"
              >
                <QrCode className="h-5 w-5" />
                <span>📱 Chiếu Mã QR Cho Lớp Vào Chơi</span>
              </button>
              <Link
                href="/"
                className="inline-flex min-h-[48px] items-center gap-2 border-2 border-emerald-300 bg-emerald-600 px-5 py-2.5 font-[family-name:var(--font-heading)] text-base font-bold text-white shadow-[0_4px_0_0_#064e3b] transition hover:bg-emerald-500 active:translate-y-1"
              >
                <Swords className="h-5 w-5" />
                <span>⚔️ Bước Vào Đấu Trường Ngay</span>
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* GRAND ROYAL THRONE PODIUM (TOP 3) */}
            <section aria-label="Ngai Vàng Quốc Vương và Bệ Tể Tướng Top 3">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-[family-name:var(--font-heading)] text-xl font-bold text-amber-300 sm:text-2xl">
                  <Crown className="h-6 w-6 text-amber-400" />
                  <span>Đại Điện Hoàng Gia — Top 3 Đỉnh Cao</span>
                </h2>
                <span className="font-[family-name:var(--font-pixel)] text-lg text-amber-200/80">
                  ★ ROYAL THRONE ROOM ★
                </span>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:items-end">
                {/* TOP 2: LEFT ROYAL PEDESTAL (TỂ TƯỚNG) */}
                <div className="order-2 md:order-1">
                  <PodiumCard
                    slotPosition={2}
                    entry={top2}
                    isCurrentStudent={
                      Boolean(top2 && top2.playerId === currentPlayerId)
                    }
                    onOpenQr={() => setIsQrOpen(true)}
                  />
                </div>

                {/* TOP 1: CENTER ELEVATED GOLDEN THRONE (QUỐC VƯƠNG) */}
                <div className="order-1 md:order-2">
                  <PodiumCard
                    slotPosition={1}
                    entry={top1}
                    isCurrentStudent={
                      Boolean(top1 && top1.playerId === currentPlayerId)
                    }
                    onOpenQr={() => setIsQrOpen(true)}
                  />
                </div>

                {/* TOP 3: RIGHT ROYAL PEDESTAL (TỂ TƯỚNG) */}
                <div className="order-3">
                  <PodiumCard
                    slotPosition={3}
                    entry={top3}
                    isCurrentStudent={
                      Boolean(top3 && top3.playerId === currentPlayerId)
                    }
                    onOpenQr={() => setIsQrOpen(true)}
                  />
                </div>
              </div>
            </section>

            {/* FULL KINGDOM ROSTER (RANK #4+) */}
            <section
              aria-label="Danh sách quần thần và hiệp sĩ toàn vương quốc"
              className="border-4 border-[#92400e] bg-[#131b33]/95 shadow-[0_8px_0_0_#451a03]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-4 border-[#78350f] bg-gradient-to-r from-[#271c19] via-[#322116] to-[#271c19] px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <Shield className="h-5 w-5 text-amber-300" />
                  <h2 className="font-[family-name:var(--font-heading)] text-lg font-bold text-amber-200 sm:text-xl">
                    📜 Bảng Phong Thần Quần Thần &amp; Hiệp Sĩ (Hạng #4+)
                  </h2>
                </div>
                <span className="text-xs font-semibold text-amber-200/80">
                  {rosterEntries.length > 0
                    ? `Hiển thị ${rosterEntries.length} hiệp sĩ tiếp theo`
                    : 'Đang chờ thêm hiệp sĩ vượt ải lên bảng'}
                </span>
              </div>

              {rosterEntries.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-300">
                  Hiện có <strong>{entries.length}</strong> hiệp sĩ và tất cả
                  đều đang đứng trên Đại Điện Top 3! Mời thêm các bạn cùng quét{' '}
                  <button
                    type="button"
                    onClick={() => setIsQrOpen(true)}
                    className="cursor-pointer font-bold text-amber-300 underline hover:text-amber-200"
                  >
                    Mã QR Vào Chơi
                  </button>{' '}
                  để tranh ngôi Đại Tướng Quân và Hiệp Sĩ Hoàng Gia!
                </div>
              ) : (
                <div className="divide-y-2 divide-indigo-900/70">
                  {rosterEntries.map((entry) => {
                    const isMe = entry.playerId === currentPlayerId;
                    const avatarSrc =
                      entry.avatarUrl || getAvatarSpriteUrl(entry.avatarId);

                    return (
                      <div
                        key={entry.playerId}
                        className={`flex flex-col gap-3 px-4 py-3.5 transition sm:flex-row sm:items-center sm:justify-between sm:px-5 ${
                          isMe
                            ? 'bg-emerald-950/60 ring-2 ring-emerald-400 ring-inset'
                            : 'hover:bg-indigo-950/45'
                        }`}
                      >
                        {/* Left: Position + Avatar + Name + Exact 6-Tier Royal Badge */}
                        <div className="flex items-center gap-3.5">
                          <div
                            className={`flex h-11 w-12 shrink-0 items-center justify-center border-2 font-[family-name:var(--font-pixel)] text-2xl font-bold ${
                              entry.position <= 6 && entry.totalScore > 0
                                ? 'border-rose-400 bg-rose-950/70 text-rose-200'
                                : 'border-slate-600 bg-slate-900 text-slate-200'
                            }`}
                          >
                            #{entry.position}
                          </div>

                          <div className="h-12 w-12 shrink-0 border-2 border-amber-500/60 bg-slate-950 p-1">
                            <img
                              src={avatarSrc}
                              alt={entry.displayName}
                              className="h-full w-full object-contain [image-rendering:pixelated]"
                            />
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate font-[family-name:var(--font-heading)] text-base font-bold text-white sm:text-lg">
                                {entry.displayName}
                              </span>
                              {isMe && (
                                <span className="border border-emerald-300 bg-emerald-400 px-2 py-0.5 font-[family-name:var(--font-heading)] text-[11px] font-extrabold text-slate-950 uppercase">
                                  ⭐ Em
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 border px-2.5 py-0.5 font-[family-name:var(--font-heading)] text-xs font-bold ${entry.rank.badgeBg} ${entry.rank.badgeBorder} ${entry.rank.textColor}`}
                              >
                                <span>{entry.rank.emoji}</span>
                                <span>{entry.rank.titleVi}</span>
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Right: Stages Cleared + Total Score */}
                        <div className="flex items-center justify-between gap-4 border-t border-indigo-900/60 pt-2 sm:justify-end sm:border-t-0 sm:pt-0">
                          <div className="inline-flex items-center gap-1.5 border border-indigo-400/40 bg-indigo-950/70 px-3 py-1 text-xs font-bold text-indigo-200">
                            <span>⚔️ Đã phá:</span>
                            <span className="font-[family-name:var(--font-pixel)] text-lg text-amber-200">
                              {entry.stagesCleared} ải
                            </span>
                          </div>

                          <div className="min-w-[110px] text-right">
                            <div className="font-[family-name:var(--font-pixel)] text-2xl font-bold tracking-wide text-amber-300 sm:text-3xl">
                              {formatScore(entry.totalScore)}{' '}
                              <span className="text-base text-amber-200/80">
                                Đ
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Classroom Share QR Modal */}
      <ClassroomQrModal
        isOpen={isQrOpen}
        onClose={() => setIsQrOpen(false)}
        sessionName={sessionName}
      />
    </div>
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

  if (!entry) {
    return (
      <div
        className={`flex flex-col items-center justify-between border-4 border-dashed p-5 text-center ${
          isKingSlot
            ? 'min-h-[330px] border-amber-500/50 bg-amber-950/20'
            : 'min-h-[280px] border-purple-400/40 bg-indigo-950/30'
        }`}
      >
        <div className="font-[family-name:var(--font-pixel)] text-2xl text-slate-400">
          HẠNG #{slotPosition}
        </div>
        <div className="my-4">
          <div className="text-4xl">{throneTargetRank.emoji}</div>
          <div className="mt-2 font-[family-name:var(--font-heading)] text-lg font-bold text-slate-200">
            {isKingSlot ? '👑 QUỐC VƯƠNG' : '📜 TỂ TƯỚNG'}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Bệ danh dự đang chờ hiệp sĩ chinh phục!
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenQr}
          className="cursor-pointer border-2 border-amber-400/60 bg-slate-900 px-3 py-1.5 font-[family-name:var(--font-heading)] text-xs font-bold text-amber-200 hover:border-amber-300"
        >
          📱 Quét QR Tham Chiến
        </button>
      </div>
    );
  }

  const avatarSrc = entry.avatarUrl || getAvatarSpriteUrl(entry.avatarId);
  const hasEarnedRoyalSeat = entry.totalScore > 0;

  return (
    <div
      className={`relative flex flex-col items-center border-4 p-5 text-center transition ${
        isKingSlot
          ? 'min-h-[360px] border-amber-300 bg-gradient-to-b from-[#3b2507] via-[#231942] to-[#141833] shadow-[0_10px_0_0_#78350f,0_0_38px_rgba(251,191,36,0.28)]'
          : 'min-h-[305px] border-purple-400 bg-gradient-to-b from-[#2b1a4a] via-[#1b1b3a] to-[#13182e] shadow-[0_8px_0_0_#3b0764]'
      } ${isCurrentStudent ? 'ring-4 ring-emerald-400' : ''}`}
    >
      {/* Top Podium Ribbon */}
      <div
        className={`inline-flex items-center gap-1.5 border-2 px-3.5 py-1 font-[family-name:var(--font-heading)] text-xs font-extrabold tracking-wider uppercase shadow-[0_3px_0_0_rgba(0,0,0,0.45)] ${
          isKingSlot
            ? 'border-amber-200 bg-amber-400 text-slate-950'
            : 'border-purple-200 bg-purple-400 text-slate-950'
        }`}
      >
        <span>
          {isKingSlot
            ? '👑 QUỐC VƯƠNG • HẠNG #1'
            : `📜 TỂ TƯỚNG • HẠNG #${slotPosition}`}
        </span>
      </div>

      {isCurrentStudent && (
        <span className="mt-2 border border-emerald-200 bg-emerald-400 px-2.5 py-0.5 font-[family-name:var(--font-heading)] text-[11px] font-extrabold text-slate-950 uppercase">
          ⭐ Hiệp Sĩ Của Em
        </span>
      )}

      {/* Pixel Avatar Portrait with Golden Crown / Pedestal Frame */}
      <div className="relative mt-4">
        {isKingSlot && (
          <div
            aria-hidden="true"
            className="-top-5 left-1/2 -translate-x-1/2 absolute text-3xl drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
          >
            👑
          </div>
        )}
        <div
          className={`flex items-center justify-center bg-[#0b1022] p-2 ${
            isKingSlot
              ? 'h-28 w-28 border-4 border-amber-300 shadow-[0_0_0_4px_#92400e,0_6px_18px_rgba(251,191,36,0.35)]'
              : 'h-24 w-24 border-4 border-purple-300 shadow-[0_0_0_3px_#581c87]'
          }`}
        >
          <img
            src={avatarSrc}
            alt={entry.displayName}
            className="h-full w-full object-contain [image-rendering:pixelated]"
          />
        </div>
      </div>

      {/* Student Display Name */}
      <h3
        className={`mt-4 max-w-full truncate font-[family-name:var(--font-heading)] font-bold ${
          isKingSlot ? 'text-2xl text-amber-200' : 'text-xl text-purple-100'
        }`}
      >
        {entry.displayName}
      </h3>

      {/* Active Earned Rank Pill */}
      <div className="mt-1.5">
        <span
          className={`inline-flex items-center gap-1 border px-2.5 py-0.5 font-[family-name:var(--font-heading)] text-xs font-bold ${entry.rank.badgeBg} ${entry.rank.badgeBorder} ${entry.rank.textColor}`}
        >
          <span>{entry.rank.emoji}</span>
          <span>
            {hasEarnedRoyalSeat
              ? entry.rank.titleVi
              : `${entry.rank.titleVi} (Cần ghi điểm để đăng quang)`}
          </span>
        </span>
      </div>

      {/* Score & Stages Cleared Pedestal Footer */}
      <div
        className={`mt-auto w-full border-t-2 pt-3 ${
          isKingSlot ? 'border-amber-400/40' : 'border-purple-400/30'
        }`}
      >
        <div
          className={`font-[family-name:var(--font-pixel)] font-bold leading-none ${
            isKingSlot
              ? 'text-4xl text-amber-300'
              : 'text-3xl text-purple-200'
          }`}
        >
          {formatScore(entry.totalScore)} ĐIỂM
        </div>
        <div className="mt-1.5 text-xs font-bold text-slate-300">
          ⚔️ Đã chinh phục:{' '}
          <span className="text-amber-200">{entry.stagesCleared} ải</span>
        </div>
      </div>
    </div>
  );
}
