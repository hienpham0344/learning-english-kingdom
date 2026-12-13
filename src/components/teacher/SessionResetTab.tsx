'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, RefreshCw, RotateCcw } from 'lucide-react';
import { ModalShell } from '@/components/layout/ModalShell';
import {
  PixelBadge,
  PixelButton,
  PixelField,
  PixelFrame,
  PixelInput,
  PixelSectionHeader,
} from '@/components/pixel/PixelFrame';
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
    <div className="grid grid-cols-1 @[820px]/workspace:grid-cols-12 gap-5 items-start">
      <PixelFrame
        variant="parchment"
        className="@[820px]/workspace:col-span-6 min-w-0 space-y-4 p-4 text-[#241307] sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PixelBadge variant="emerald">Ca đang mở</PixelBadge>
          <PixelButton variant="tile" size="sm" disabled={busy} onClick={() => void onRefreshAll()}>
            <RefreshCw size={16} /> Cập nhật điểm
          </PixelButton>
        </div>
        <PixelSectionHeader
          className="wrap-anywhere"
          title={activeSessionName}
          description={
            activePlayers.length
              ? `${activePlayers.length} học sinh tham gia.`
              : 'Chiếu mã QR trên Bảng Vàng để học sinh vào lớp.'
          }
        />
        {activePlayers.length > 0 && (
          <section>
            <h3 className="font-bold">Học sinh dẫn đầu</h3>
            <ol className="divide-y-2 divide-[#c8a97e]/50">
              {activePlayers.slice(0, 3).map((entry) => (
                <li key={entry.playerId} className="flex flex-wrap items-center gap-2 py-2">
                  <PixelBadge variant="gold">#{entry.position}</PixelBadge>
                  <img
                    src={entry.avatarUrl || getAvatarSpriteUrl(entry.avatarId)}
                    alt=""
                    className="size-10 object-contain [image-rendering:pixelated]"
                  />
                  <span className="min-w-0 flex-1 wrap-anywhere">{entry.displayName}</span>
                  <strong>{entry.totalScore.toLocaleString('vi-VN')} đ</strong>
                </li>
              ))}
            </ol>
          </section>
        )}
        <Link
          href="/leaderboard"
          className="rpg-btn-wood inline-flex min-h-11 w-full items-center justify-center gap-2 px-2 font-heading font-bold"
        >
          Trình chiếu Bảng Vàng &amp; QR <ArrowUpRight size={16} />
        </Link>
        <form onSubmit={handleRenameCurrentSession} className="space-y-3">
          <PixelField
            htmlFor="rename-session-input"
            label="Đổi tên ca hiện tại"
            hint="Điểm của học sinh được giữ nguyên."
          >
            <PixelInput
              id="rename-session-input"
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
            />
          </PixelField>
          <PixelButton
            type="submit"
            variant="gold"
            disabled={busy || !renameInput.trim() || renameInput.trim() === activeSessionName}
          >
            {isRenaming ? 'Đang lưu…' : 'Lưu tên'}
          </PixelButton>
        </form>
      </PixelFrame>
      <PixelFrame
        variant="parchment"
        className="@[820px]/workspace:col-span-6 min-w-0 space-y-4 p-4 text-[#241307] sm:p-5"
      >
        <PixelSectionHeader
          title="Mở ca học mới"
          description="Tạo bảng điểm mới cho lớp tiếp theo. Các ải và ngân hàng đề được giữ nguyên."
        />
        <div className="flex flex-wrap gap-2">
          {QUICK_SESSION_PRESETS.map((preset) => (
            <PixelButton
              key={preset}
              variant={newSessionInput === preset ? 'gold' : 'tile'}
              size="sm"
              aria-pressed={newSessionInput === preset}
              onClick={() => setNewSessionInput(preset)}
            >
              {preset}
            </PixelButton>
          ))}
        </div>
        <form onSubmit={handleCreateNewSession} className="space-y-4">
          <PixelField label="Tên ca học hoặc lớp mới" htmlFor="new-session-input">
            <PixelInput
              id="new-session-input"
              value={newSessionInput}
              onChange={(e) => setNewSessionInput(e.target.value)}
              placeholder="Lớp 6A2 · Tiết 3 sáng thứ Hai"
            />
          </PixelField>
          <PixelButton
            type="submit"
            variant="gold"
            className="w-full"
            disabled={busy || !newSessionInput.trim()}
          >
            {isCreatingSession ? 'Đang khởi tạo ca học mới…' : 'Bắt đầu ca học mới'}
          </PixelButton>
        </form>
      </PixelFrame>
      <PixelFrame
        variant="parchment"
        className="@[820px]/workspace:col-span-12 min-w-0 space-y-4 p-4 text-[#241307] sm:p-5"
      >
        <PixelSectionHeader
          title="Đặt lại bảng điểm"
          description="Xóa danh sách người chơi và điểm của ca hiện tại để cả lớp thi đấu lại từ đầu."
        />
        <PixelButton variant="crimson" disabled={busy} onClick={() => setShowResetConfirm(true)}>
          <RotateCcw size={16} /> Đặt lại bảng điểm về 0
        </PixelButton>
      </PixelFrame>
      <ModalShell
        open={showResetConfirm}
        size="sm"
        variant="parchment"
        title="Xóa điểm của ca hiện tại?"
        className="text-sm leading-[1.45] text-[#241307] [&_.font-heading]:leading-[1.4]"
        onClose={isResetting ? undefined : () => setShowResetConfirm(false)}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <PixelButton
              variant="wood"
              disabled={isResetting}
              onClick={() => setShowResetConfirm(false)}
            >
              Hủy
            </PixelButton>
            <PixelButton
              variant="crimson"
              disabled={busy}
              onClick={() => void handleConfirmResetZero()}
            >
              {isResetting ? 'Đang xóa điểm…' : 'Xác nhận xóa điểm'}
            </PixelButton>
          </div>
        }
      >
        <p className="wrap-anywhere">
          Toàn bộ điểm của {activePlayers.length} học sinh trong ca{' '}
          <strong>“{activeSessionName}”</strong> sẽ bị xóa. Kho câu hỏi vẫn được giữ nguyên.
        </p>
      </ModalShell>
    </div>
  );
}
