'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Crown,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trophy,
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

const secondaryButton =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:cursor-wait disabled:opacity-70';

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
      onNotify('success', `Đã đổi tên ca học thành “${trimmed}”.`);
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
        `Đã mở ca học mới “${result.sessionName}”.`,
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
          'Không thể đặt lại điểm lúc này.',
        );
        onNotify('error', msg);
        return;
      }

      setShowResetConfirm(false);
      await onRefreshAll();
      onNotify(
        'success',
        'Đã đặt lại điểm của ca học hiện tại.',
      );
    } catch {
      onNotify('error', 'Lỗi kết nối khi đặt lại điểm.');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-800 bg-[#141b2b] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm text-slate-400">Ca học hiện tại</p>
            <h2 className="mt-1 font-sans text-lg font-semibold break-words">{activeSessionName}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isLoadingLeaderboard}
              onClick={() => void onRefreshAll()}
              className={secondaryButton}
            >
              <RefreshCw className={`h-4 w-4 ${isLoadingLeaderboard ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
            <Link href="/leaderboard" className={secondaryButton}>
              <Trophy className="h-4 w-4" />
              Bảng xếp hạng
            </Link>
          </div>
        </div>
        <dl className="mt-5 grid gap-4 border-t border-slate-800 pt-4 sm:grid-cols-[1fr_2fr]">
          <div>
            <dt className="text-sm text-slate-400">Học sinh tham gia</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{activePlayers.length}</dd>
          </div>
          <div className="min-w-0">
            <dt className="flex items-center gap-2 text-sm text-slate-400">
              <Crown className="h-4 w-4 text-amber-300" />
              Học sinh dẫn đầu
            </dt>
            {activePlayers[0] && activePlayers[0].totalScore > 0 ? (
              <dd className="mt-1 flex items-center gap-3">
                <img
                  src={
                    activePlayers[0].avatarUrl ||
                    getAvatarSpriteUrl(activePlayers[0].avatarId)
                  }
                  alt=""
                  className="h-9 w-9 shrink-0 rounded-lg border border-slate-800 bg-slate-900 object-contain p-1 [image-rendering:pixelated]"
                />
                <span className="truncate font-semibold" title={activePlayers[0].displayName}>
                  {activePlayers[0].displayName}
                </span>
                <span className="shrink-0 text-sm text-amber-300 tabular-nums">
                  {activePlayers[0].totalScore.toLocaleString('vi-VN')} điểm
                </span>
              </dd>
            ) : (
              <dd className="mt-2 text-sm text-slate-300">Chưa có học sinh ghi điểm</dd>
            )}
          </div>
        </dl>
      </section>

      <section className="space-y-4 rounded-xl border border-slate-800 bg-[#141b2b] p-5 sm:p-6">
        <h2 className="font-sans text-lg font-semibold">Đổi tên hoặc mở ca học mới</h2>
        <div>
          <label
            htmlFor="session-name-manage-input"
            className="mb-2 block text-sm font-medium text-slate-200"
          >
            Tên ca học
          </label>
          <input
            id="session-name-manage-input"
            type="text"
            value={sessionNameInput}
            onChange={(e) => setSessionNameInput(e.target.value)}
            placeholder="Lớp 6A1 — Ôn tập giữa kỳ"
            className="w-full rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="text-slate-400">Tên gợi ý</span>
          {QUICK_SESSION_NAMES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setSessionNameInput(sample)}
              className="cursor-pointer text-left font-medium text-slate-300 underline decoration-slate-600 underline-offset-4 hover:text-slate-100"
            >
              {sample}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <p className="text-sm text-slate-400">Đổi tên giữ nguyên điểm. Ca mới có bảng điểm riêng.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isRenaming || isCreatingSession}
              onClick={() => void handleRenameCurrentSession()}
              className={secondaryButton}
            >
              <Pencil className="h-4 w-4" />
              {isRenaming ? 'Đang đổi tên…' : 'Đổi tên ca'}
            </button>
            <button
              type="button"
              disabled={isRenaming || isCreatingSession}
              onClick={() => void handleCreateNewSession()}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-wait disabled:opacity-70"
            >
              <Plus className="h-4 w-4" />
              {isCreatingSession ? 'Đang mở ca…' : 'Mở ca mới'}
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-[#141b2b] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-sans text-lg font-semibold">Đặt lại bảng xếp hạng</h2>
            <p className="mt-1 text-sm text-slate-400">
              Xóa điểm và thứ hạng của ca hiện tại, giữ nguyên các ải và câu hỏi.
            </p>
          </div>
          {!showResetConfirm && (
            <button
              type="button"
              onClick={() => setShowResetConfirm(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-rose-400/40 px-3 py-2 text-sm font-medium text-rose-300 hover:bg-rose-500/10"
            >
              <RotateCcw className="h-4 w-4" />
              Đặt lại điểm
            </button>
          )}
        </div>
        {showResetConfirm && (
          <div
            role="alertdialog"
            aria-labelledby="reset-confirm-title"
            aria-describedby="reset-confirm-description"
            className="mt-5 space-y-3 border-t border-slate-800 pt-5"
          >
            <h3 id="reset-confirm-title" className="flex items-center gap-2 font-sans font-semibold text-rose-300">
              <AlertCircle className="h-[18px] w-[18px] shrink-0" />
              Xác nhận xóa toàn bộ điểm?
            </h3>
            <p id="reset-confirm-description" className="text-sm break-words text-slate-300">
              Điểm của <strong>{activePlayers.length} học sinh</strong> trong ca{' '}
              <strong>{activeSessionName}</strong> sẽ về 0.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isResetting}
                onClick={() => void handleConfirmResetZero()}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:cursor-wait disabled:opacity-70"
              >
                <RotateCcw className="h-4 w-4" />
                {isResetting ? 'Đang đặt lại…' : 'Xác nhận xóa điểm'}
              </button>
              <button
                type="button"
                autoFocus
                disabled={isResetting}
                onClick={() => setShowResetConfirm(false)}
                className={secondaryButton}
              >
                Hủy
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
