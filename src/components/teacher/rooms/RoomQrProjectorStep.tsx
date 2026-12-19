'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, RefreshCw, Users } from 'lucide-react';
import { getAvatarSpriteUrl } from '@/lib/constants';
import { formatScore10 } from '@/lib/ranking';
import { GAME_ROOM_MODE_META, type StageGameRoomDetail } from '@/types/game-room';
import {
  buildFullRoomJoinUrl,
  fetchLiveRoomScoreboard,
  generateRoomQrDataUrl,
  resolveRoomJoinPath,
} from './room-helpers';

export interface RoomQrProjectorStepProps {
  room: StageGameRoomDetail;
  reusedExisting?: boolean;
  canLaunchAnotherClass?: boolean;
  initialQrDataUrl?: string;
  origin?: string;
  onSwitchClass: () => void;
  onRoomSnapshotUpdated?: (room: StageGameRoomDetail) => void;
}

export function RoomQrProjectorStep({
  room: initialRoom,
  reusedExisting = false,
  canLaunchAnotherClass = true,
  initialQrDataUrl = '',
  origin,
  onSwitchClass,
  onRoomSnapshotUpdated,
}: RoomQrProjectorStepProps) {
  const [liveRoom, setLiveRoom] = useState<StageGameRoomDetail>(initialRoom);
  const [qrState, setQrState] = useState<{ url: string; dataUrl: string; error: boolean }>({
    url: initialQrDataUrl ? buildFullRoomJoinUrl(initialRoom, origin) : '',
    dataUrl: initialQrDataUrl,
    error: false,
  });
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLiveRoom(initialRoom);
  }, [initialRoom]);

  const joinPath = resolveRoomJoinPath(liveRoom);
  const fullJoinUrl = buildFullRoomJoinUrl(liveRoom, origin);
  const modeMeta = GAME_ROOM_MODE_META[liveRoom.gameMode];
  const qrDataUrl =
    initialQrDataUrl || (qrState.url === fullJoinUrl ? qrState.dataUrl : '');
  const qrError = !initialQrDataUrl && qrState.url === fullJoinUrl && qrState.error;

  useEffect(() => {
    if (!fullJoinUrl || initialQrDataUrl) return;
    let cancelled = false;
    generateRoomQrDataUrl(fullJoinUrl)
      .then((dataUrl) => {
        if (!cancelled) {
          setQrState({ url: fullJoinUrl, dataUrl, error: false });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrState({ url: fullJoinUrl, dataUrl: '', error: true });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [fullJoinUrl, initialQrDataUrl]);

  useEffect(() => {
    if (copyStatus !== 'copied') return;
    const timer = window.setTimeout(() => setCopyStatus('idle'), 2200);
    return () => window.clearTimeout(timer);
  }, [copyStatus]);

  const refreshScoreboard = useCallback(async () => {
    setRefreshing(true);
    try {
      const snapshot = await fetchLiveRoomScoreboard(liveRoom.roomCode);
      setLiveRoom(snapshot.room);
      setRefreshError(null);
      onRoomSnapshotUpdated?.(snapshot.room);
    } catch (err) {
      setRefreshError(
        err instanceof Error && !(err instanceof TypeError)
          ? err.message
          : 'Không thể làm mới bảng điểm lúc này.',
      );
    } finally {
      setRefreshing(false);
    }
  }, [liveRoom.roomCode, onRoomSnapshotUpdated]);

  useEffect(() => {
    void refreshScoreboard();
    if (liveRoom.status !== 'open') return;
    const interval = window.setInterval(() => {
      void refreshScoreboard();
    }, 6000);
    return () => window.clearInterval(interval);
  }, [liveRoom.roomCode, liveRoom.status, refreshScoreboard]);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(fullJoinUrl);
    } catch {
      const input = linkInputRef.current;
      if (!input) return;
      input.focus();
      input.select();
      try {
        if (!document.execCommand('copy')) {
          setCopyStatus('manual');
          return;
        }
      } catch {
        setCopyStatus('manual');
        return;
      }
    }
    setCopyStatus('copied');
  }

  const copied = copyStatus === 'copied';
  const topPlayers = liveRoom.leaderboard.slice(0, 6);

  return (
    <div className="space-y-5">
      {reusedExisting && (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs font-medium text-emerald-900"
        >
          Đang chiếu phòng đang mở sẵn của <strong>{liveRoom.className}</strong> — điểm học sinh
          được giữ nguyên.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900 ring-1 ring-inset ring-emerald-600/25">
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${
              liveRoom.status === 'open' ? 'bg-emerald-500' : 'bg-stone-400'
            }`}
          />
          {liveRoom.className}
        </span>

        <span className="inline-flex items-center rounded-full border border-amber-300/80 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-950">
          {modeMeta.shortLabelVi}
        </span>

        <span className="inline-flex items-center rounded-full border border-stone-300 bg-stone-100 px-3 py-1 font-mono text-xs font-semibold tracking-wide text-stone-900">
          Mã phòng: {liveRoom.roomCode}
        </span>

        {liveRoom.status === 'closed' && (
          <span className="inline-flex items-center rounded-full border border-stone-200 bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">
            Đã đóng nhận bài · Chỉ xem điểm
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
        <div className="space-y-3.5 md:col-span-6">
          <div className="mx-auto flex aspect-square w-full max-w-[16.5rem] items-center justify-center rounded-2xl border-2 border-stone-900 bg-white p-3.5 text-center shadow-xs">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Mã QR vào thẳng phòng chơi ${liveRoom.className} (${liveRoom.roomCode})`}
                className="size-full object-contain [image-rendering:pixelated]"
              />
            ) : qrError ? (
              <p role="alert" className="px-2 text-xs font-medium text-red-600">
                Không thể tạo ảnh mã QR lúc này. Hãy dùng đường dẫn trực tiếp bên dưới.
              </p>
            ) : (
              <p role="status" className="text-xs font-medium text-stone-500">
                Đang tạo mã QR sắc nét…
              </p>
            )}
          </div>

          <p className="text-center text-xs text-stone-500">
            Quét mã QR để vào thẳng phần <strong>{liveRoom.stageTitle}</strong> ({liveRoom.questionCount}{' '}
            câu hỏi).
          </p>

          <div className="space-y-1.5">
            <label htmlFor="room-direct-join-url" className="sr-only">
              Đường dẫn vào thẳng phòng chơi
            </label>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <input
                ref={linkInputRef}
                id="room-direct-join-url"
                aria-label="Đường dẫn vào thẳng phòng chơi"
                readOnly
                value={fullJoinUrl}
                onFocus={(event) => event.currentTarget.select()}
                className="h-9 min-w-0 rounded-xl border border-stone-200 bg-stone-50 px-3 font-mono text-xs text-stone-800 focus:border-stone-900 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                aria-live="polite"
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-800 transition-colors hover:bg-stone-50"
              >
                {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                {copied ? 'Đã chép' : 'Sao chép link'}
              </button>
            </div>
            {copyStatus === 'manual' && (
              <p role="status" className="text-xs font-medium text-amber-800">
                Đã bôi đen đường dẫn — bấm Ctrl+C để sao chép.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <a
              href={joinPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 transition-colors hover:bg-stone-50"
            >
              <span>Mở thử trang Học sinh ↗</span>
              <ExternalLink size={13} aria-hidden="true" className="sr-only" />
            </a>

            {canLaunchAnotherClass && (
              <button
                type="button"
                onClick={onSwitchClass}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100"
              >
                Phát tiếp cho lớp khác
              </button>
            )}
          </div>
        </div>

        <section
          aria-label={`Bảng điểm trực tiếp của ${liveRoom.className}`}
          className="flex min-w-0 flex-col rounded-2xl border border-stone-200 bg-stone-50/70 p-4 md:col-span-6"
        >
          <div className="flex items-center justify-between gap-2 border-b border-stone-200/80 pb-3">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-stone-900">
                Bảng điểm phòng · {liveRoom.className}
              </h3>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-stone-500 tabular-nums">
                <Users size={13} aria-hidden="true" />
                <span>{liveRoom.playerCount} học sinh tham gia</span>
                {liveRoom.completedCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{liveRoom.completedCount} hoàn thành</span>
                  </>
                )}
              </p>
            </div>

            <button
              type="button"
              disabled={refreshing}
              onClick={() => void refreshScoreboard()}
              aria-label="Làm mới bảng điểm phòng"
              title="Làm mới bảng điểm phòng"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
            >
              <RefreshCw
                size={13}
                aria-hidden="true"
                className={refreshing ? 'animate-spin' : ''}
              />
              <span>Làm mới</span>
            </button>
          </div>

          {refreshError && (
            <p role="alert" className="mt-2.5 text-xs font-medium text-red-600">
              {refreshError}
            </p>
          )}

          <div className="mt-3 flex-1">
            {topPlayers.length > 0 ? (
              <ol className="divide-y divide-stone-200/80 overflow-hidden rounded-xl border border-stone-200 bg-white">
                {topPlayers.map((entry) => (
                  <li
                    key={entry.playerId}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm"
                  >
                    <span className="w-6 shrink-0 text-xs font-semibold text-stone-500 tabular-nums">
                      #{entry.position}
                    </span>
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-stone-200/80 bg-stone-50 p-0.5">
                      <img
                        src={entry.avatarUrl || getAvatarSpriteUrl(String(entry.avatarId))}
                        alt=""
                        className="size-full object-contain [image-rendering:pixelated]"
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-stone-900">{entry.displayName}</p>
                      {entry.stars > 0 && (
                        <p className="text-[11px] text-amber-600" aria-label={`${entry.stars} sao`}>
                          {'★'.repeat(entry.stars)}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 font-semibold text-stone-900 tabular-nums">
                      {formatScore10(entry.bestScore)}/10
                    </span>
                  </li>
                ))}
              </ol>
            ) : liveRoom.playerCount > 0 && liveRoom.topPlayerName ? (
              <div className="rounded-xl border border-stone-200 bg-white p-3.5 text-xs text-stone-700">
                <p className="font-medium text-stone-900">
                  Dẫn đầu: {liveRoom.topPlayerName} ({formatScore10(liveRoom.topScore)}/10)
                </p>
                <p className="mt-1 text-stone-500">
                  Đang đồng bộ danh sách chi tiết {liveRoom.playerCount} học sinh…
                </p>
              </div>
            ) : (
              <div className="flex h-full min-h-36 flex-col items-center justify-center rounded-xl border border-dashed border-stone-200 bg-white/80 px-4 py-6 text-center">
                <p className="text-xs font-semibold text-stone-800">
                  Chưa có học sinh nào vào phòng
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-stone-500">
                  Chiếu mã QR lên màn hình để học sinh {liveRoom.className} quét mã và vào thẳng
                  trò chơi.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
