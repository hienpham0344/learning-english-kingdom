'use client';

import { RefreshCw } from 'lucide-react';
import { playClick } from '@/lib/audio/sound-8bit';

export interface LiveUpdateStatusProps {
  autoUpdateEnabled: boolean;
  isRefreshing: boolean;
  pollError: string | null;
  lastFetchedTime: string;
  onToggleAutoUpdate: () => void;
  onManualRefresh: () => void;
  compact?: boolean;
}

/**
 * Compact RPG status indicator for real-time updates.
 * Clicking the indicator toggles auto-refresh; the adjacent icon button triggers immediate refresh.
 */
export function LiveUpdateStatus({
  autoUpdateEnabled,
  isRefreshing,
  pollError,
  lastFetchedTime,
  onToggleAutoUpdate,
  onManualRefresh,
  compact = false,
}: LiveUpdateStatusProps) {
  const statusDotColor = pollError
    ? '#E4C992'
    : autoUpdateEnabled
      ? '#5FA692'
      : '#6B7A94';

  const statusText = pollError
    ? pollError
    : isRefreshing
      ? 'Đang cập nhật…'
      : autoUpdateEnabled
        ? 'Tự động cập nhật'
        : 'Tạm dừng cập nhật';

  return (
    <div
      className={`inline-flex items-center rounded-[2px] border border-[#303B52] bg-[#161F33] text-xs font-medium text-[#A0ACC2] ${
        compact ? 'w-full justify-between px-2.5 py-2' : 'h-9'
      }`}
    >
      <button
        type="button"
        onClick={() => {
          playClick();
          onToggleAutoUpdate();
        }}
        aria-pressed={autoUpdateEnabled}
        title={
          autoUpdateEnabled
            ? 'Nhấn để tạm dừng tự động cập nhật (3 giây/lần)'
            : 'Nhấn để bật lại tự động cập nhật'
        }
        className="royal-focus-ring inline-flex cursor-pointer items-center gap-2 px-2.5 py-1.5 text-left transition-colors hover:text-[#F1ECE2]"
      >
        <span className="relative flex size-2 shrink-0 items-center justify-center">
          {autoUpdateEnabled && !pollError && (
            <span
              className="absolute inset-0 rounded-[1px] opacity-45 motion-safe:animate-ping"
              style={{ backgroundColor: statusDotColor, animationDuration: '2.4s' }}
            />
          )}
          <span
            className="relative block size-2 rounded-[1px]"
            style={{ backgroundColor: statusDotColor }}
          />
        </span>
        <span
          role="status"
          className="font-heading text-xs font-semibold whitespace-nowrap"
          style={{
            color: pollError
              ? '#E4C992'
              : autoUpdateEnabled
                ? '#F1ECE2'
                : '#A0ACC2',
          }}
        >
          {statusText}
        </span>
      </button>

      <button
        type="button"
        onClick={() => {
          playClick();
          onManualRefresh();
        }}
        disabled={isRefreshing}
        aria-label="Làm mới bảng xếp hạng ngay"
        title={lastFetchedTime ? `Cập nhật lúc ${lastFetchedTime} — Nhấn để làm mới` : 'Làm mới ngay'}
        className="royal-focus-ring inline-flex h-full cursor-pointer items-center justify-center border-l border-[#303B52] px-2 text-[#A0ACC2] transition-colors hover:bg-[#252F45] hover:text-[#F1ECE2] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <RefreshCw
          aria-hidden="true"
          className={`size-3.5 ${
            isRefreshing ? 'motion-safe:animate-[spin_1s_steps(8,end)_infinite]' : ''
          }`}
        />
      </button>
    </div>
  );
}

