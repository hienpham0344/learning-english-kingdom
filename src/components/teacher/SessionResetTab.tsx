'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Pencil, QrCode, RefreshCw, RotateCcw } from 'lucide-react';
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

  const [isEditingName, setIsEditingName] = useState<boolean>(false);
  const [renameInput, setRenameInput] = useState<string>(activeSessionName);
  const [newSessionInput, setNewSessionInput] = useState<string>('');
  const [isRenaming, setIsRenaming] = useState<boolean>(false);
  const [isCreatingSession, setIsCreatingSession] = useState<boolean>(false);
  const [pendingNewSessionName, setPendingNewSessionName] = useState<string | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState<boolean>(false);
  const [isResetting, setIsResetting] = useState<boolean>(false);

  useEffect(() => {
    setRenameInput(activeSessionName);
  }, [activeSessionName]);

  useEffect(() => {
    if (!showResetConfirm && !pendingNewSessionName) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isResetting && !isCreatingSession) {
        setShowResetConfirm(false);
        setPendingNewSessionName(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showResetConfirm, pendingNewSessionName, isResetting, isCreatingSession]);

  const handleCancelRename = () => {
    setRenameInput(activeSessionName);
    setIsEditingName(false);
  };

  const handleRenameCurrentSession = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = renameInput.trim();
    if (!trimmed) {
      onNotify('error', 'Vui lòng nhập tên hiển thị của lớp.');
      return;
    }

    if (trimmed === activeSessionName) {
      setIsEditingName(false);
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
        const msg = await parseApiError(res, 'Không thể cập nhật tên lớp hiện tại.');
        onNotify('error', msg);
        return;
      }

      setIsEditingName(false);
      await onRefreshAll();
      onNotify('success', `Đã đổi tên thành “${trimmed}”.`);
    } catch {
      onNotify('error', 'Lỗi kết nối khi đổi tên lớp.');
    } finally {
      setIsRenaming(false);
    }
  };

  const executeCreateNewSession = async (targetName: string) => {
    setIsCreatingSession(true);
    try {
      const res = await fetch('/api/teacher/reset-leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newSessionName: targetName,
          mode: 'new_session',
        }),
      });

      if (!res.ok) {
        const msg = await parseApiError(res, 'Không thể mở lớp mới lúc này.');
        onNotify('error', msg);
        return;
      }

      const result = (await res.json()) as ResetLeaderboardResponse;
      setNewSessionInput('');
      setPendingNewSessionName(null);
      setShowResetConfirm(false);
      await onRefreshAll();
      onNotify('success', `Đã chuyển sang “${result.sessionName}” với bảng điểm mới.`);
    } catch {
      onNotify('error', 'Lỗi kết nối khi chuyển sang lớp mới.');
    } finally {
      setIsCreatingSession(false);
    }
  };

  const handleSubmitNewSession = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newSessionInput.trim();
    if (!trimmed) {
      onNotify('error', 'Vui lòng nhập hoặc chọn tên lớp kế tiếp.');
      return;
    }

    if (activePlayers.length > 0) {
      setPendingNewSessionName(trimmed);
      return;
    }

    await executeCreateNewSession(trimmed);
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
        const msg = await parseApiError(res, 'Không thể xóa điểm lúc này.');
        setShowResetConfirm(false);
        onNotify('error', msg);
        return;
      }

      setShowResetConfirm(false);
      await onRefreshAll();
      onNotify('success', `Đã xóa điểm để “${activeSessionName}” thi đấu lại từ đầu.`);
    } catch {
      setShowResetConfirm(false);
      onNotify('error', 'Lỗi kết nối khi đặt lại điểm số.');
    } finally {
      setIsResetting(false);
    }
  };

  const busy = isCreatingSession || isRenaming || isResetting || isLoadingLeaderboard;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <section className="space-y-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-900">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            Đang mở cho học sinh
          </span>
          <button
            type="button"
            disabled={busy}
            aria-label="Cập nhật bảng điểm mới nhất"
            onClick={() => void onRefreshAll()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
          >
            <RefreshCw
              size={13}
              aria-hidden="true"
              className={isLoadingLeaderboard ? 'animate-spin' : ''}
            />
            Cập nhật
          </button>
        </div>

        {!isEditingName ? (
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="wrap-anywhere text-xl font-semibold tracking-tight text-stone-900">
              {activeSessionName}
            </h2>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setRenameInput(activeSessionName);
                setIsEditingName(true);
              }}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 disabled:opacity-50"
            >
              <Pencil size={13} aria-hidden="true" />
              Đổi tên
            </button>
          </div>
        ) : (
          <form onSubmit={handleRenameCurrentSession} className="space-y-2 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5">
            <label htmlFor="rename-session-input" className="block text-xs font-medium text-stone-700">
              Tên hiển thị của lớp đang dạy
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="rename-session-input"
                autoFocus
                value={renameInput}
                onChange={(e) => setRenameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && !isRenaming) {
                    e.preventDefault();
                    handleCancelRename();
                  }
                }}
                className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !renameInput.trim()}
                className="shrink-0 cursor-pointer rounded-xl bg-stone-900 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isRenaming ? 'Đang lưu…' : 'Lưu'}
              </button>
              <button
                type="button"
                disabled={isRenaming}
                onClick={handleCancelRename}
                className="shrink-0 cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
              >
                Hủy
              </button>
            </div>
            <p className="text-xs text-stone-500">
              Chỉ đổi tên hiển thị, điểm hiện tại của học sinh được giữ nguyên.
            </p>
          </form>
        )}

        <Link
          href="/leaderboard"
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-stone-800"
        >
          <QrCode size={17} aria-hidden="true" />
          Chiếu Mã QR &amp; Bảng xếp hạng
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <h3 className="font-semibold text-stone-700">Bảng điểm hiện tại</h3>
            <span className="text-stone-500">
              {activePlayers.length > 0
                ? `${activePlayers.length} học sinh đã tham gia`
                : 'Chưa có học sinh'}
            </span>
          </div>

          {activePlayers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50/60 px-4 py-5 text-center text-sm text-stone-500">
              Bảng điểm đang trống. Bấm “Chiếu Mã QR &amp; Bảng xếp hạng” ở trên để học sinh quét mã
              vào lớp.
            </div>
          ) : (
            <div className="space-y-2">
              <ol className="divide-y divide-stone-200/80 rounded-xl border border-stone-200 bg-stone-50/50">
                {activePlayers.slice(0, 5).map((entry) => (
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
                      {entry.totalScore.toLocaleString('vi-VN')} điểm
                    </span>
                  </li>
                ))}
              </ol>

              {activePlayers.length > 5 && (
                <div className="text-right">
                  <Link
                    href="/leaderboard"
                    className="inline-flex items-center gap-1 text-xs font-medium text-stone-600 transition-colors hover:text-stone-900"
                  >
                    Xem đầy đủ cả {activePlayers.length} học sinh →
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>

        {activePlayers.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-stone-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-stone-500">Muốn cả lớp hiện tại thi đấu lại từ đầu?</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => setShowResetConfirm(true)}
              className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
            >
              <RotateCcw size={13} aria-hidden="true" />
              Xóa điểm, chơi lại từ 0
            </button>
          </div>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="space-y-1">
          <h2 className="text-base font-semibold tracking-tight text-stone-900">
            Chuyển sang lớp tiếp theo
          </h2>
          <p className="text-sm text-stone-500">
            Dùng khi bắt đầu tiết dạy lớp khác: tạo bảng điểm mới trống cho lớp mới, giữ nguyên các
            ải và bộ câu hỏi.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_SESSION_PRESETS.map((preset) => {
            const selected = newSessionInput.trim() === preset;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={selected}
                onClick={() => setNewSessionInput(preset)}
                className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  selected
                    ? 'border-stone-900 bg-stone-900 text-white'
                    : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmitNewSession} className="space-y-2">
          <label htmlFor="new-session-input" className="block text-xs font-medium text-stone-700">
            Tên lớp hoặc tiết học mới
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="new-session-input"
              value={newSessionInput}
              onChange={(e) => setNewSessionInput(e.target.value)}
              placeholder="Ví dụ: Lớp 6A2 · Tiết 3 sáng thứ Hai"
              className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !newSessionInput.trim()}
              className="shrink-0 cursor-pointer rounded-xl border border-stone-900 bg-white px-4 py-2.5 text-sm font-semibold text-stone-900 transition-colors hover:bg-stone-900 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isCreatingSession ? 'Đang mở lớp…' : 'Bắt đầu lớp mới'}
            </button>
          </div>
        </form>
      </section>

      {pendingNewSessionName && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isCreatingSession) {
              setPendingNewSessionName(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="switch-class-confirm-title"
            className="w-full max-w-md space-y-4 rounded-2xl border border-stone-200 bg-white p-6 text-stone-900 shadow-xl"
          >
            <div className="space-y-1.5">
              <h2 id="switch-class-confirm-title" className="text-base font-semibold text-stone-900">
                Chuyển sang lớp mới?
              </h2>
              <p className="wrap-anywhere text-sm leading-relaxed text-stone-600">
                Bảng điểm hiện tại của {activePlayers.length} học sinh trong{' '}
                <strong className="font-semibold text-stone-900">“{activeSessionName}”</strong> sẽ
                khép lại để mở bảng điểm trống cho{' '}
                <strong className="font-semibold text-stone-900">“{pendingNewSessionName}”</strong>.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isCreatingSession}
                onClick={() => setPendingNewSessionName(null)}
                className="cursor-pointer rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void executeCreateNewSession(pendingNewSessionName)}
                className="cursor-pointer rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-stone-800 disabled:opacity-50"
              >
                {isCreatingSession ? 'Đang chuyển…' : 'Chuyển sang lớp mới'}
              </button>
            </div>
          </div>
        </div>
      )}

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
                Cho lớp hiện tại chơi lại từ 0?
              </h2>
              <p className="wrap-anywhere text-sm leading-relaxed text-stone-600">
                Điểm của {activePlayers.length} học sinh trong{' '}
                <strong className="font-semibold text-stone-900">“{activeSessionName}”</strong> sẽ
                bị xóa để cả lớp thi đấu lại từ đầu. Bộ câu hỏi vẫn giữ nguyên.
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
