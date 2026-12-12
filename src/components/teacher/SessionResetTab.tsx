'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Crown,
  Plus,
  RefreshCw,
  RotateCcw,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  LeaderboardResponse,
  TeacherSettingsPublic,
} from '@/types/kingdom';
import { DEFAULT_SESSION_NAME, getAvatarSpriteUrl } from '@/lib/constants';
import {
  type ResetLeaderboardResponse,
  parseApiError,
} from '@/components/teacher/types';

const QUICK_SESSION_NAMES = [
  'Lớp 6A1 — Đấu Trường Hoàng Gia',
  'Lớp 6A2 — Chinh Phục Unit 1-3',
  'Lớp 6A3 — Thử Thách Ngữ Pháp',
  'Chuyên Đề Tiếng Anh 6 — THCS Phước Tân',
];

interface SessionResetTabProps {
  leaderboard: LeaderboardResponse | null;
  settings: TeacherSettingsPublic | null;
  isLoadingLeaderboard: boolean;
  onRefreshAll: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function SessionResetTab({
  leaderboard,
  settings,
  isLoadingLeaderboard,
  onRefreshAll,
  onNotify,
}: SessionResetTabProps) {
  const activeSessionName =
    leaderboard?.sessionName || settings?.sessionName || DEFAULT_SESSION_NAME;
  const activePlayers = leaderboard?.entries ?? [];

  const [sessionNameInput, setSessionNameInput] =
    useState<string>(activeSessionName);
  const [isRenaming, setIsRenaming] = useState<boolean>(false);
  const [isCreatingSession, setIsCreatingSession] = useState<boolean>(false);
  const [showResetConfirm, setShowResetConfirm] = useState<boolean>(false);
  const [isResetting, setIsResetting] = useState<boolean>(false);

  useEffect(() => {
    setSessionNameInput(activeSessionName);
  }, [activeSessionName]);

  const handleRenameCurrentSession = async () => {
    const trimmed = sessionNameInput.trim();
    if (!trimmed) {
      onNotify('error', 'Vui lòng nhập tên ca học / lớp học.');
      return;
    }

    setIsRenaming(true);
    try {
      const res = await fetch('/api/teacher/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionName: trimmed }),
      });

      if (!res.ok) {
        const msg = await parseApiError(
          res,
          'Không thể đổi tên ca học hiện tại.',
        );
        onNotify('error', msg);
        return;
      }

      await onRefreshAll();
      onNotify('success', `Đã đổi tên ca học thành "${trimmed}"!`);
    } catch {
      onNotify('error', 'Lỗi kết nối khi đổi tên ca học.');
    } finally {
      setIsRenaming(false);
    }
  };

  const handleCreateNewSession = async () => {
    const trimmed = sessionNameInput.trim();
    if (!trimmed) {
      onNotify('error', 'Vui lòng nhập tên ca học mới cho lớp tiếp theo.');
      return;
    }

    setIsCreatingSession(true);
    try {
      const res = await fetch('/api/teacher/reset-leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newSessionName: trimmed,
          mode: 'new_session',
        }),
      });

      if (!res.ok) {
        const msg = await parseApiError(res, 'Không thể khởi tạo ca học mới.');
        onNotify('error', msg);
        return;
      }

      const result = (await res.json()) as ResetLeaderboardResponse;
      setShowResetConfirm(false);
      await onRefreshAll();
      onNotify(
        'success',
        `Đã mở ca học mới "${result.sessionName}" với Bảng Phong Thần tinh khôi!`,
      );
    } catch {
      onNotify('error', 'Lỗi kết nối khi khởi tạo ca học mới.');
    } finally {
      setIsCreatingSession(false);
    }
  };

  const handleConfirmResetZero = async () => {
    setIsResetting(true);
    try {
      const res = await fetch('/api/teacher/reset-leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'clear_current',
          newSessionName: activeSessionName,
        }),
      });

      if (!res.ok) {
        const msg = await parseApiError(
          res,
          'Không thể reset Bảng Xếp Hạng lúc này.',
        );
        onNotify('error', msg);
        return;
      }

      setShowResetConfirm(false);
      await onRefreshAll();
      onNotify(
        'success',
        'Đã Reset Bảng Phong Thần về 0 thành công! Cả lớp có thể bắt đầu lượt đua mới.',
      );
    } catch {
      onNotify('error', 'Lỗi kết nối khi Reset Bảng Xếp Hạng.');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* LIVE CLASSROOM SESSION SUMMARY */}
      <section className="border-4 border-amber-400/80 bg-[#141c36]/95 p-5 shadow-[0_6px_0_0_#78350f] sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 border border-amber-400/70 bg-amber-500/15 px-2.5 py-0.5 font-[family-name:var(--font-heading)] text-xs font-bold text-amber-300 uppercase">
              👑 Trạng Thái Ca Học Đang Diễn Ra
            </span>
            <h2 className="mt-2 font-[family-name:var(--font-heading)] text-2xl font-bold text-white">
              {activeSessionName}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isLoadingLeaderboard}
              onClick={() => void onRefreshAll()}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 border-2 border-indigo-400/60 bg-slate-900 px-3.5 py-1.5 font-[family-name:var(--font-heading)] text-xs font-bold text-indigo-100 hover:border-amber-300 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingLeaderboard ? 'animate-spin' : ''}`}
              />
              <span>Cập nhật sĩ số</span>
            </button>

            <Link
              href="/leaderboard"
              className="inline-flex min-h-[40px] items-center gap-1.5 border-2 border-amber-300 bg-amber-400 px-3.5 py-1.5 font-[family-name:var(--font-heading)] text-xs font-extrabold text-slate-950 shadow-[0_3px_0_0_#92400e] hover:bg-amber-300"
            >
              <Trophy className="h-4 w-4" />
              <span>Chiếu Bảng Phong Thần</span>
            </Link>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="flex items-center gap-4 border-2 border-indigo-400/50 bg-slate-950/85 p-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center border-2 border-emerald-400 bg-emerald-500/20 text-emerald-300">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-bold tracking-wider text-slate-400 uppercase">
                Hiệp sĩ đang tham gia ca học
              </div>
              <div className="font-[family-name:var(--font-pixel)] text-3xl font-bold text-emerald-300">
                {activePlayers.length} HỌC SINH
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 border-2 border-amber-400/50 bg-slate-950/85 p-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center border-2 border-amber-400 bg-amber-500/20 text-amber-300">
              <Crown className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold tracking-wider text-slate-400 uppercase">
                Đương kim Quốc Vương Hạng #1
              </div>
              {activePlayers[0] && activePlayers[0].totalScore > 0 ? (
                <div className="mt-0.5 flex items-center gap-2">
                  <img
                    src={
                      activePlayers[0].avatarUrl ||
                      getAvatarSpriteUrl(activePlayers[0].avatarId)
                    }
                    alt={activePlayers[0].displayName}
                    className="h-7 w-7 object-contain [image-rendering:pixelated]"
                  />
                  <span className="truncate font-[family-name:var(--font-heading)] text-base font-bold text-amber-200">
                    {activePlayers[0].displayName} (
                    {activePlayers[0].totalScore.toLocaleString('vi-VN')} đ)
                  </span>
                </div>
              ) : (
                <div className="font-[family-name:var(--font-heading)] text-sm font-semibold text-slate-300">
                  Chưa có học sinh ghi điểm
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* RENAME OR CREATE NEW CLASS SESSION */}
      <section className="border-4 border-[#92400e] bg-[#131b33]/95 p-5 shadow-[0_6px_0_0_#451a03] sm:p-6">
        <h3 className="font-[family-name:var(--font-heading)] text-lg font-bold text-amber-200">
          🏫 Đổi Tên Ca Học Hoặc Chuyển Sang Lớp Khác
        </h3>
        <p className="mt-1 text-xs text-slate-300">
          Khi dạy sang tiết lớp mới (VD: từ 6A1 sang 6A2), thầy cô có thể mở ca
          học mới để học sinh lớp sau có Bảng Phong Thần riêng ngay lập tức.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK_SESSION_NAMES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setSessionNameInput(sample)}
              className="cursor-pointer border border-indigo-400/50 bg-indigo-950/70 px-2.5 py-1 text-xs font-semibold text-indigo-200 hover:border-amber-300 hover:text-amber-200"
            >
              {sample}
            </button>
          ))}
        </div>

        <div className="mt-4">
          <label
            htmlFor="session-name-manage-input"
            className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
          >
            Tên Ca Học / Lớp Học
          </label>
          <input
            id="session-name-manage-input"
            type="text"
            value={sessionNameInput}
            onChange={(e) => setSessionNameInput(e.target.value)}
            placeholder="VD: Lớp 6A1 — Tiết Ôn Tập Giữa Kỳ"
            className="min-h-[46px] w-full border-2 border-indigo-400/60 bg-slate-950 px-3.5 py-2 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={isRenaming || isCreatingSession}
            onClick={() => void handleRenameCurrentSession()}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 border-2 border-indigo-300 bg-indigo-800 px-4 py-2 font-[family-name:var(--font-heading)] text-xs font-bold text-white shadow-[0_3px_0_0_#1e1b4b] hover:bg-indigo-700 active:translate-y-0.5 disabled:opacity-50"
          >
            <span>
              {isRenaming
                ? 'Đang đổi tên...'
                : '✏️ Chỉ đổi tên ca hiện tại (Giữ nguyên điểm)'}
            </span>
          </button>

          <button
            type="button"
            disabled={isRenaming || isCreatingSession}
            onClick={() => void handleCreateNewSession()}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 border-2 border-emerald-300 bg-emerald-500 px-4 py-2 font-[family-name:var(--font-heading)] text-xs font-extrabold text-slate-950 shadow-[0_3px_0_0_#064e3b] hover:bg-emerald-400 active:translate-y-0.5 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>
              {isCreatingSession
                ? 'Đang mở ca mới...'
                : '🆕 Mở Ca Học Lớp Mới (Bảng điểm mới từ 0)'}
            </span>
          </button>
        </div>
      </section>

      {/* 1-CLICK RESET LEADERBOARD TO ZERO (WITH CONFIRMATION) */}
      <section className="border-4 border-rose-500/70 bg-gradient-to-b from-[#2a121d] to-[#191124] p-5 shadow-[0_6px_0_0_#4c0519] sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 font-[family-name:var(--font-heading)] text-lg font-bold text-rose-200">
              <RotateCcw className="h-5 w-5 text-rose-300" />
              <span>🔄 Reset Bảng Xếp Hạng Về 0</span>
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-rose-100/85">
              Dùng khi bắt đầu một vòng thi đấu mới ngay tại lớp: xóa toàn bộ
              điểm số và danh sách xếp hạng của ca học hiện tại về 0, giữ nguyên
              tất cả các ải câu hỏi.
            </p>
          </div>

          {!showResetConfirm && (
            <button
              type="button"
              onClick={() => setShowResetConfirm(true)}
              className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 border-2 border-rose-200 bg-rose-500 px-5 py-2.5 font-[family-name:var(--font-heading)] text-sm font-extrabold text-white shadow-[0_4px_0_0_#881337] transition hover:bg-rose-400 active:translate-y-1"
            >
              <RotateCcw className="h-4 w-4" />
              <span>🔄 Reset Bảng Xếp Hạng Về 0</span>
            </button>
          )}
        </div>

        {showResetConfirm && (
          <div
            role="alertdialog"
            aria-label="Xác nhận Reset Bảng Xếp Hạng về 0"
            className="mt-4 border-2 border-amber-300 bg-slate-950/95 p-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <div className="flex-1">
                <p className="font-[family-name:var(--font-heading)] text-sm font-bold text-amber-200">
                  Xác nhận làm mới toàn bộ điểm Bảng Phong Thần về 0?
                </p>
                <p className="mt-1 text-xs text-slate-300">
                  Toàn bộ <strong>{activePlayers.length} học sinh</strong> trong
                  ca học <strong>{activeSessionName}</strong> sẽ được xóa điểm để
                  thi đấu lại từ đầu. Các ải câu hỏi của thầy cô vẫn được giữ
                  nguyên 100%.
                </p>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={isResetting}
                    onClick={() => void handleConfirmResetZero()}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 border-2 border-rose-200 bg-rose-500 px-4 py-1.5 font-[family-name:var(--font-heading)] text-xs font-extrabold text-white hover:bg-rose-400 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>
                      {isResetting
                        ? 'Đang Reset...'
                        : '✅ Đồng ý, Reset Bảng Xếp Hạng Về 0'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isResetting}
                    onClick={() => setShowResetConfirm(false)}
                    className="inline-flex min-h-[40px] cursor-pointer items-center border-2 border-slate-500 bg-slate-800 px-4 py-1.5 font-[family-name:var(--font-heading)] text-xs font-bold text-slate-200 hover:bg-slate-700"
                  >
                    Hủy bỏ
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
