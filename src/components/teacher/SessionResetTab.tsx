'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, RefreshCw, RotateCcw } from 'lucide-react';
import type {
  LeaderboardResponse,
  TeacherSettingsPublic,
} from '@/types/kingdom';
import { DEFAULT_SESSION_NAME, getAvatarSpriteUrl } from '@/lib/constants';
import {
  TEACHER_UI,
  parseApiError,
  type ResetLeaderboardResponse,
} from '@/components/teacher/types';

const QUICK_SESSION_PRESETS = [
  'Lớp 6A1 · Tiết Tiếng Anh',
  'Lớp 6A2 · Tiết Tiếng Anh',
  'Lớp 6A3 · Tiết Tiếng Anh',
  'Ôn tập Giữa kỳ Khối 6',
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

  const [renameInput, setRenameInput] = useState<string>(activeSessionName);
  const [newSessionInput, setNewSessionInput] = useState<string>('');
  const [isRenaming, setIsRenaming] = useState<boolean>(false);
  const [isCreatingSession, setIsCreatingSession] = useState<boolean>(false);
  const [showResetConfirm, setShowResetConfirm] = useState<boolean>(false);
  const [isResetting, setIsResetting] = useState<boolean>(false);

  useEffect(() => {
    setRenameInput(activeSessionName);
  }, [activeSessionName]);

  const handleRenameCurrentSession = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = renameInput.trim();
    if (!trimmed) {
      onNotify('error', 'Vui lòng nhập tên hiển thị của ca học.');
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
          'Không thể cập nhật tên ca học hiện tại.',
        );
        onNotify('error', msg);
        return;
      }

      await onRefreshAll();
      onNotify('success', `Đã đổi tên ca học thành “${trimmed}”.`);
    } catch {
      onNotify('error', 'Lỗi kết nối khi đổi tên ca học.');
    } finally {
      setIsRenaming(false);
    }
  };

  const handleCreateNewSession = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newSessionInput.trim();
    if (!trimmed) {
      onNotify('error', 'Vui lòng nhập hoặc chọn tên ca học mới cho lớp kế tiếp.');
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
      setNewSessionInput('');
      setShowResetConfirm(false);
      await onRefreshAll();
      onNotify('success', `Đã mở ca học mới “${result.sessionName}”.`);
    } catch {
      onNotify('error', 'Lỗi kết nối khi mở ca học mới.');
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
          'Không thể đặt lại điểm số lúc này.',
        );
        onNotify('error', msg);
        return;
      }

      setShowResetConfirm(false);
      await onRefreshAll();
      onNotify(
        'success',
        `Đã đặt lại bảng điểm của ca “${activeSessionName}” về 0.`,
      );
    } catch {
      onNotify('error', 'Lỗi kết nối khi đặt lại điểm số.');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E2DA] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7A756B]">
            Tổ chức thi đua theo tiết dạy
          </p>
          <h1 className="mt-1 font-heading text-[24px] font-bold tracking-tight text-[#18181B]">
            Ca học &amp; Bảng điểm lớp
          </h1>
          <p className="mt-1 text-[13.5px] text-[#52525B]">
            Quản lý tên lớp đang thi đua, chuyển sang lớp mới khi sang tiết tiếp
            theo hoặc đặt lại bảng xếp hạng.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onRefreshAll()}
          disabled={isLoadingLeaderboard}
          className={TEACHER_UI.btnSecondary}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoadingLeaderboard ? 'animate-spin' : ''}`}
          />
          <span>Cập nhật điểm</span>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left Card: Active Classroom Session */}
        <section className={`flex flex-col justify-between p-6 ${TEACHER_UI.sheet}`}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#065F46]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                Ca đang diễn ra
              </span>

              <Link
                href="/leaderboard"
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#1D4ED8] hover:underline"
              >
                <span>Trình chiếu Bảng Vàng &amp; QR</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <h2 className="mt-3 font-heading text-[20px] font-bold text-[#18181B]">
              {activeSessionName}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#6B675E]">
              {activePlayers.length > 0
                ? `Đã có ${activePlayers.length} học sinh tham gia ghi điểm trong ca này.`
                : 'Chưa có học sinh nào đăng nhập vào ca học này.'}
            </p>

            {/* Top 3 Leaderboard Snapshot */}
            <div className="mt-4 rounded-lg border border-[#ECE9E1] bg-[#FAF9F5] p-3.5">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#78736A]">
                Top dẫn đầu hiện tại
              </p>
              {activePlayers.length === 0 ? (
                <p className="mt-2 text-[13px] text-[#71717A]">
                  Chiếu mã QR ở trang Bảng Vàng để học sinh quét vào lớp.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-[#ECE9E1]">
                  {activePlayers.slice(0, 3).map((entry) => (
                    <li
                      key={entry.playerId}
                      className="flex items-center justify-between gap-2 py-1.5 text-[13px]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="w-5 font-mono text-[12px] font-bold text-[#78736A]">
                          #{entry.position}
                        </span>
                        <img
                          src={
                            entry.avatarUrl || getAvatarSpriteUrl(entry.avatarId)
                          }
                          alt={entry.displayName}
                          className="h-6 w-6 rounded border border-[#E5E2DA] bg-white object-contain p-0.5 [image-rendering:pixelated]"
                        />
                        <span className="truncate font-semibold text-[#18181B]">
                          {entry.displayName}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[12.5px] font-semibold text-[#047857]">
                        {entry.totalScore.toLocaleString('vi-VN')} đ
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <form
            onSubmit={handleRenameCurrentSession}
            className="mt-5 border-t border-[#ECEAE3] pt-4"
          >
            <label htmlFor="rename-session-input" className={TEACHER_UI.label}>
              Đổi tên hiển thị ca hiện tại (giữ nguyên điểm học sinh)
            </label>
            <div className="flex gap-2">
              <input
                id="rename-session-input"
                type="text"
                value={renameInput}
                onChange={(e) => setRenameInput(e.target.value)}
                className={TEACHER_UI.input}
              />
              <button
                type="submit"
                disabled={
                  isRenaming ||
                  !renameInput.trim() ||
                  renameInput.trim() === activeSessionName
                }
                className={`${TEACHER_UI.btnSecondary} shrink-0`}
              >
                {isRenaming ? 'Đang lưu…' : 'Lưu tên'}
              </button>
            </div>
          </form>
        </section>

        {/* Right Card: Switch Class / Start New Session */}
        <section className={`flex flex-col justify-between p-6 ${TEACHER_UI.sheet}`}>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7A756B]">
              Chuyển tiết dạy
            </p>
            <h2 className="mt-1 font-heading text-[19px] font-bold text-[#18181B]">
              Mở ca học mới cho lớp tiếp theo
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-[#52525B]">
              Tạo bảng xếp hạng mới tinh cho lớp kế tiếp. Toàn bộ danh sách ải
              và ngân hàng câu hỏi vẫn được giữ nguyên 100%.
            </p>

            <div className="mt-4">
              <span className="text-[12px] font-semibold text-[#52504A]">
                Chọn nhanh tên lớp gợi ý
              </span>
              <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {QUICK_SESSION_PRESETS.map((preset) => {
                  const selected = newSessionInput === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setNewSessionInput(preset)}
                      className={`cursor-pointer rounded-lg border px-3 py-2 text-left text-[12.5px] transition-colors ${
                        selected
                          ? 'border-[#18181B] bg-[#18181B] font-semibold text-white'
                          : 'border-[#E2DFD7] bg-[#FAF9F5] font-medium text-[#27272A] hover:border-[#BDB8AA] hover:bg-white'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <form
            onSubmit={handleCreateNewSession}
            className="mt-5 space-y-3 border-t border-[#ECEAE3] pt-4"
          >
            <div>
              <label htmlFor="new-session-input" className={TEACHER_UI.label}>
                Tên ca học / lớp mới
              </label>
              <input
                id="new-session-input"
                type="text"
                value={newSessionInput}
                onChange={(e) => setNewSessionInput(e.target.value)}
                placeholder="Ví dụ: Lớp 6A2 · Tiết 3 Sáng Thứ Hai"
                className={TEACHER_UI.input}
              />
            </div>

            <button
              type="submit"
              disabled={isCreatingSession || !newSessionInput.trim()}
              className={`${TEACHER_UI.btnPrimary} w-full`}
            >
              {isCreatingSession
                ? 'Đang khởi tạo ca học mới…'
                : 'Bắt đầu ca học mới'}
            </button>
          </form>
        </section>
      </div>

      {/* Separated Reset Current Scores Strip */}
      <section className="rounded-xl border border-[#F1D2D2] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <h3 className="font-heading text-[16px] font-bold text-[#7F1D1D]">
              Đặt lại điểm số của ca hiện tại về 0
            </h3>
            <p className="mt-1 text-[13px] leading-relaxed text-[#5C584F]">
              Xóa danh sách người chơi và điểm của ca{' '}
              <strong>“{activeSessionName}”</strong> để cả lớp thi đấu lại từ
              đầu. Thao tác này không ảnh hưởng tới kho câu hỏi.
            </p>
          </div>

          <div className="shrink-0">
            {showResetConfirm ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => void handleConfirmResetZero()}
                  className={TEACHER_UI.btnDangerSolid}
                >
                  {isResetting
                    ? 'Đang xóa điểm…'
                    : `Xác nhận xóa điểm (${activePlayers.length} HS)`}
                </button>
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => setShowResetConfirm(false)}
                  className={TEACHER_UI.btnSmallSecondary}
                >
                  Hủy
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#EEBABA] bg-[#FEF2F2] px-3.5 text-[13px] font-semibold text-[#B91C1C] transition-colors hover:border-[#E29494] hover:bg-[#FEE2E2]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Đặt lại bảng điểm về 0</span>
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
