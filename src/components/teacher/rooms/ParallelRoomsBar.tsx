'use client';

import React, { useState } from 'react';
import { Bookmark, QrCode, RefreshCw, Trash2 } from 'lucide-react';
import {
  GAME_ROOM_MODE_META,
  type SavedRoomPreset,
  type StageGameRoomSummary,
} from '@/types/game-room';
import {
  countRoomsByStatus,
  filterParallelRooms,
  formatRoomTopPlayerSummary,
  type RoomBarStatusFilter,
} from './room-helpers';

export interface ParallelRoomsBarProps {
  rooms: readonly StageGameRoomSummary[];
  presets: readonly SavedRoomPreset[];
  loading?: boolean;
  error?: string | null;
  defaultFilter?: RoomBarStatusFilter;
  busyRoomId?: string | null;
  busyPresetId?: string | null;
  onRefresh: () => void;
  onProjectRoom: (room: StageGameRoomSummary) => void;
  onToggleRoomStatus: (room: StageGameRoomSummary) => void;
  onLaunchPreset: (preset: SavedRoomPreset) => void;
  onDeletePreset: (preset: SavedRoomPreset) => void;
}

export function ParallelRoomsBar({
  rooms,
  presets,
  loading = false,
  error = null,
  defaultFilter = 'open',
  busyRoomId = null,
  busyPresetId = null,
  onRefresh,
  onProjectRoom,
  onToggleRoomStatus,
  onLaunchPreset,
  onDeletePreset,
}: ParallelRoomsBarProps) {
  const [filter, setFilter] = useState<RoomBarStatusFilter>(defaultFilter);
  const { openCount, closedCount, totalCount } = countRoomsByStatus(rooms);
  const visibleRooms = filterParallelRooms(rooms, filter);

  return (
    <section
      aria-label="Phòng lớp đang mở song song và gói mẫu tái sử dụng"
      className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4 font-sans shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-stone-900">Phòng lớp đang mở song song</h2>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20 tabular-nums">
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full ${
                openCount > 0 ? 'bg-emerald-500' : 'bg-stone-300'
              }`}
            />
            {openCount} đang mở
          </span>
          {closedCount > 0 && (
            <span className="text-xs text-stone-400 tabular-nums">· {totalCount} tổng cộng</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <div
            role="group"
            aria-label="Lọc trạng thái phòng lớp"
            className="inline-flex rounded-xl bg-stone-100 p-0.5"
          >
            <button
              type="button"
              aria-pressed={filter === 'open'}
              onClick={() => setFilter('open')}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs transition-colors ${
                filter === 'open'
                  ? 'bg-white font-semibold text-stone-900 shadow-xs'
                  : 'font-medium text-stone-600 hover:text-stone-900'
              }`}
            >
              Đang mở
            </button>
            <button
              type="button"
              aria-pressed={filter === 'all'}
              onClick={() => setFilter('all')}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs transition-colors ${
                filter === 'all'
                  ? 'bg-white font-semibold text-stone-900 shadow-xs'
                  : 'font-medium text-stone-600 hover:text-stone-900'
              }`}
            >
              Tất cả
            </button>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            aria-label="Làm mới danh sách phòng song song"
            title="Làm mới danh sách phòng song song"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-600 transition-colors hover:bg-stone-50 hover:text-stone-900 disabled:opacity-50"
          >
            <RefreshCw size={13} aria-hidden="true" className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/80 px-3.5 py-2.5 text-xs text-red-700"
        >
          <span className="font-medium">{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="cursor-pointer rounded-lg border border-red-200 bg-white px-2.5 py-1 font-semibold text-red-700 hover:bg-red-50"
          >
            Thử lại
          </button>
        </div>
      ) : loading && rooms.length === 0 ? (
        <p role="status" className="py-2 text-xs text-stone-500">
          Đang tải danh sách phòng lớp song song…
        </p>
      ) : visibleRooms.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50/60 px-4 py-3 text-xs text-stone-500">
          {filter === 'open' && closedCount > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>Hiện không có phòng nào đang mở ({closedCount} phòng đã đóng).</span>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="cursor-pointer font-semibold text-stone-800 underline underline-offset-2 hover:text-stone-950"
              >
                Xem tất cả phòng
              </button>
            </div>
          ) : (
            <span>
              Chưa có phòng lớp nào đang mở — chọn một phần câu hỏi bên dưới và bấm{' '}
              <strong className="font-semibold text-stone-800">▶ Cho lớp chơi &amp; Lấy QR</strong>{' '}
              để mở song song cho từng lớp.
            </span>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-2.5 xl:grid-cols-2">
          {visibleRooms.map((room) => {
            const isOpen = room.status === 'open';
            const modeMeta = GAME_ROOM_MODE_META[room.gameMode];
            const isRoomBusy = busyRoomId === room.id;

            return (
              <li
                key={room.id}
                className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 transition-colors sm:flex-row sm:items-center ${
                  isOpen
                    ? 'border-stone-200 bg-stone-50/50 hover:border-stone-300'
                    : 'border-stone-200/80 bg-stone-50/30 text-stone-500'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      title={isOpen ? 'Phòng đang mở' : 'Phòng đã đóng'}
                      className={`size-2 shrink-0 rounded-full ${
                        isOpen ? 'bg-emerald-500' : 'bg-stone-300'
                      }`}
                    />
                    <span className="text-sm font-semibold text-stone-900">{room.className}</span>
                    <span className="rounded-md border border-stone-200 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-stone-700">
                      {room.roomCode}
                    </span>
                    <span className="rounded-full border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-950">
                      {modeMeta.shortLabelVi}
                    </span>
                    {!isOpen && (
                      <span className="rounded-full bg-stone-200/70 px-2 py-0.5 text-[11px] font-medium text-stone-600">
                        Đã đóng
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500">
                    <span className="truncate font-medium text-stone-700">{room.stageTitle}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{room.playerCount} học sinh</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-stone-700 tabular-nums">
                      {formatRoomTopPlayerSummary(room)}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onProjectRoom(room)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                  >
                    <QrCode size={13} aria-hidden="true" />
                    <span>Chiếu QR &amp; Điểm</span>
                  </button>

                  <button
                    type="button"
                    disabled={isRoomBusy}
                    onClick={() => onToggleRoomStatus(room)}
                    className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-100 hover:text-stone-900 disabled:opacity-50"
                  >
                    {isRoomBusy ? 'Đang xử lý…' : isOpen ? 'Đóng phòng' : 'Mở lại'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {presets.length > 0 && (
        <div className="space-y-2 border-t border-stone-100 pt-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-700">
            <Bookmark size={13} className="text-amber-600" aria-hidden="true" />
            <h3>Gói mẫu tái sử dụng</h3>
            <span className="font-normal text-stone-400 tabular-nums">({presets.length})</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => {
              const modeMeta = GAME_ROOM_MODE_META[preset.gameMode];
              const isDeleting = busyPresetId === preset.id;

              return (
                <div
                  key={preset.id}
                  className="inline-flex max-w-full items-center overflow-hidden rounded-xl border border-stone-200 bg-stone-50/80 text-xs transition-colors hover:border-stone-300"
                >
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => onLaunchPreset(preset)}
                    title="Mở hộp thoại tạo mã QR từ gói mẫu này"
                    className="flex min-w-0 cursor-pointer items-center gap-1.5 px-3 py-1.5 text-left transition-colors hover:bg-stone-100/80 disabled:opacity-50"
                  >
                    <span className="truncate font-semibold text-stone-900">{preset.name}</span>
                    <span aria-hidden="true" className="text-stone-300">
                      ·
                    </span>
                    <span className="shrink-0 font-medium text-emerald-800">
                      {preset.className}
                    </span>
                    <span className="shrink-0 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900 ring-1 ring-inset ring-amber-300/70">
                      {modeMeta.shortLabelVi}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => onDeletePreset(preset)}
                    aria-label={`Xóa gói mẫu ${preset.name}`}
                    title="Xóa gói mẫu"
                    className="flex h-full cursor-pointer items-center border-l border-stone-200 px-2 py-1.5 text-stone-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
