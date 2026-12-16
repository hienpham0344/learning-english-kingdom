'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { LeaderboardResponse, TeacherSettingsPublic } from '@/types/kingdom';
import { DEFAULT_SESSION_NAME, getAvatarSpriteUrl } from '@/lib/constants';
import { parseApiError, type ResetLeaderboardResponse } from '@/components/teacher/types';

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

  useEffect(() => {
    if (!showResetConfirm) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isResetting) {
        setShowResetConfirm(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showResetConfirm, isResetting]);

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
        const msg = await parseApiError(res, 'Không thể cập nhật tên ca học hiện tại.');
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
        const msg = await parseApiError(res, 'Không thể đặt lại điểm số lúc này.');
        setShowResetConfirm(false);
        onNotify('error', msg);
        return;
      }

      setShowResetConfirm(false);
      await onRefreshAll();
      onNotify('success', `Đã đặt lại bảng điểm của ca “${activeSessionName}” về 0.`);
    } catch {
      setShowResetConfirm(false);
      onNotify('error', 'Lỗi kết nối khi đặt lại điểm số.');
    } finally {
      setIsResetting(false);
    }
  };

  const busy = isCreatingSession || isRenaming || isResetting || isLoadingLeaderboard;

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <section className="space-y-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-900">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            Ca đang mở
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onRefreshAll()}
            className="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
          >
            Làm mới điểm
          </button>
        </div>

        <div>
          <h2 className="wrap-anywhere text-lg font-semibold tracking-tight text-stone-900">
            {activeSessionName}
          </h2>
          <p className="mt-1 text-sm text-stone-500">
            {activePlayers.length
              ? `${activePlayers.length} học sinh đã tham gia ca học này.`
              : 'Mở Bảng xếp hạng để chiếu mã QR cho học sinh vào lớp.'}
          </p>
        </div>

        {activePlayers.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-medium text-stone-500">Học sinh dẫn đầu</h3>
            <ol className="divide-y divide-stone-200/80 rounded-xl border border-stone-200 bg-stone-50/50">
              {activePlayers.slice(0, 3).map((entry) => (
                <li key={entry.playerId} className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
                  <span className="w-6 shrink-0 text-xs font-semibold text-stone-500">
                    #{entry.position}
                  </span>
                  <img
                    src={entry.avatarUrl || getAvatarSpriteUrl(entry.avatarId)}
                    alt=""
                    className="size-8 shrink-0 object-contain [image-rendering:pixelated]"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium text-stone-900">
                    {entry.displayName}
                  </span>
                  <span className="shrink-0 font-semibold text-stone-900">
                    {entry.totalScore.toLocaleString('vi-VN')}đ
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}

        <Link
          href="/leaderboard"
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50"
        >
          Mở Bảng xếp hạng &amp; mã QR <ArrowUpRight size={15} />
        </Link>

        <form onSubmit={handleRenameCurrentSession} className="space-y-3 border-t border-stone-100 pt-4">
          <div className="space-y-1.5">
            <label htmlFor="rename-session-input" className="block text-sm font-medium text-stone-700">
              Đổi tên ca hiện tại
            </label>
            <div className="flex gap-2">
              <input
                id="rename-session-input"
                value={renameInput}
                onChange={(e) => setRenameInput(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !renameInput.trim() || renameInput.trim() === activeSessionName}
                className="shrink-0 cursor-pointer rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isRenaming ? 'Đang lưu…' : 'Lưu tên'}
              </button>
            </div>
            <p className="text-xs text-stone-500">Điểm của học sinh trong ca hiện tại được giữ nguyên.</p>
          </div>
        </form>
      </section>

      <section className="space-y-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight text-stone-900">Mở ca học mới</h2>
          <p className="text-sm text-stone-500">
            Tạo bảng điểm mới cho lớp tiếp theo. Các ải và bộ câu hỏi được giữ nguyên.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_SESSION_PRESETS.map((preset) => {
            const selected = newSessionInput === preset;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={selected}
                onClick={() => setNewSessionInput(preset)}
                className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  selected
                    ? 'border-stone-900 bg-stone-100 text-stone-900'
                    : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleCreateNewSession} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-session-input" className="block text-sm font-medium text-stone-700">
              Tên ca học hoặc lớp mới
            </label>
            <input
              id="new-session-input"
              value={newSessionInput}
              onChange={(e) => setNewSessionInput(e.target.value)}
              placeholder="Ví dụ: Lớp 6A2 · Tiết 3 sáng thứ Hai"
              className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={busy || !newSessionInput.trim()}
            className="w-full cursor-pointer rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isCreatingSession ? 'Đang khởi tạo…' : 'Bắt đầu ca học mới'}
          </button>
        </form>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6 lg:col-span-2">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-stone-900">Đặt lại bảng điểm</h2>
          <p className="text-sm text-stone-500">
            Xóa danh sách người chơi và điểm của ca hiện tại để cả lớp thi đấu lại từ đầu.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => setShowResetConfirm(true)}
          className="shrink-0 cursor-pointer rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
        >
          Đặt lại bảng điểm về 0
        </button>
      </section>

      {showResetConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isResetting) setShowResetConfirm(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-confirm-title"
            className="w-full max-w-md space-y-4 rounded-2xl border border-stone-200 bg-white p-6 text-stone-900 shadow-xl"
          >
            <div className="space-y-1.5">
              <h2 id="reset-confirm-title" className="text-base font-semibold text-stone-900">
                Xóa điểm của ca hiện tại?
              </h2>
              <p className="wrap-anywhere text-sm leading-relaxed text-stone-600">
                Toàn bộ điểm của {activePlayers.length} học sinh trong ca{' '}
                <strong className="font-semibold text-stone-900">“{activeSessionName}”</strong> sẽ
                bị xóa. Bộ câu hỏi vẫn được giữ nguyên.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isResetting}
                onClick={() => setShowResetConfirm(false)}
                className="cursor-pointer rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmResetZero()}
                className="cursor-pointer rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
              >
                {isResetting ? 'Đang xóa điểm…' : 'Xác nhận xóa điểm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
