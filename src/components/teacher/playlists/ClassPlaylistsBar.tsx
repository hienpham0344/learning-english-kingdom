'use client';

import React, { useState, type FormEvent } from 'react';
import {
  Check,
  ExternalLink,
  ListMusic,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import type { ClassroomSessionSummary } from '@/types/archive';
import type { TeacherStageWithQuestions } from '../types';
import {
  countPlaylistStages,
  resolveOrderedPlaylistStageIds,
  sortPlaylistsActiveFirst,
} from './playlist-helpers';

export interface ClassPlaylistsBarProps {
  playlists: readonly ClassroomSessionSummary[];
  stages: readonly TeacherStageWithQuestions[];
  activePlaylistId: string | null;
  viewingPlaylistId: string | null;
  loading?: boolean;
  error?: string | null;
  savingStages?: boolean;
  activatingPlaylistId?: string | null;
  creatingPlaylist?: boolean;
  renamingPlaylist?: boolean;
  onRefresh: () => void;
  onSelectPlaylist: (sessionId: string) => void;
  onActivatePlaylist: (sessionId: string) => void;
  onCreatePlaylist: (input: {
    name: string;
    gradeLabel: string | null;
    stageIds: string[];
    activate: boolean;
  }) => Promise<boolean> | boolean;
  onRenamePlaylist: (sessionId: string, name: string) => Promise<boolean> | boolean;
  onReplaceViewingStages: (stageIds: string[]) => void;
}

export function ClassPlaylistsBar({
  playlists,
  stages,
  activePlaylistId,
  viewingPlaylistId,
  loading = false,
  error = null,
  savingStages = false,
  activatingPlaylistId = null,
  creatingPlaylist = false,
  renamingPlaylist = false,
  onRefresh,
  onSelectPlaylist,
  onActivatePlaylist,
  onCreatePlaylist,
  onRenamePlaylist,
  onReplaceViewingStages,
}: ClassPlaylistsBarProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newGrade, setNewGrade] = useState('');
  const [starterMode, setStarterMode] = useState<'empty' | 'copy'>('copy');
  const [activateImmediately, setActivateImmediately] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');

  const orderedPlaylists = sortPlaylistsActiveFirst(playlists);
  const activePlaylist =
    orderedPlaylists.find((item) => item.id === activePlaylistId || item.isActive) ?? null;
  const viewingPlaylist =
    orderedPlaylists.find((item) => item.id === viewingPlaylistId) ?? activePlaylist ?? null;

  const viewingSelectedCount = viewingPlaylist
    ? countPlaylistStages(viewingPlaylist, stages)
    : 0;
  const busy =
    Boolean(activatingPlaylistId) || creatingPlaylist || renamingPlaylist || savingStages;

  async function handleCreateSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || creatingPlaylist) return;
    const starterStageIds =
      starterMode === 'copy'
        ? resolveOrderedPlaylistStageIds(viewingPlaylist, stages)
        : [];
    const ok = await onCreatePlaylist({
      name: trimmed,
      gradeLabel: newGrade.trim() || null,
      stageIds: starterStageIds,
      activate: activateImmediately,
    });
    if (ok) {
      setCreateOpen(false);
      setNewName('');
      setNewGrade('');
      setActivateImmediately(false);
    }
  }

  async function handleRenameSubmit(event: FormEvent) {
    event.preventDefault();
    if (!viewingPlaylist || renamingPlaylist) return;
    const trimmed = renameDraft.trim();
    if (!trimmed) return;
    const ok = await onRenamePlaylist(viewingPlaylist.id, trimmed);
    if (ok) {
      setEditingName(false);
    }
  }

  return (
    <section
      aria-label="Playlist theo lớp và điều khiển web chính"
      className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4 font-sans shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <ListMusic size={16} className="text-stone-700" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-stone-900">Playlist theo lớp</h2>
          {activePlaylist && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
              Web chính (/) đang mở: {activePlaylist.name}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50"
          >
            <span>Mở web học sinh</span>
            <ExternalLink size={12} aria-hidden="true" />
          </a>

          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            aria-label="Làm mới danh sách playlist"
            title="Làm mới danh sách playlist"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-600 transition-colors hover:bg-stone-50 hover:text-stone-900 disabled:opacity-50"
          >
            <RefreshCw size={13} aria-hidden="true" className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => setCreateOpen((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-stone-800 disabled:opacity-50"
          >
            <Plus size={14} aria-hidden="true" />
            <span>Tạo playlist lớp</span>
          </button>
        </div>
      </div>

      {createOpen && (
        <form
          onSubmit={handleCreateSubmit}
          className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/80 p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-stone-900">Tạo playlist mới cho lớp</p>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              aria-label="Đóng biểu mẫu tạo playlist"
              className="cursor-pointer rounded-lg p-1 text-stone-400 hover:bg-stone-200/60 hover:text-stone-700"
            >
              <X size={14} />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-stone-700">Tên playlist / lớp</span>
              <input
                type="text"
                required
                maxLength={80}
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="VD: Lớp 6A1 — Tuần 5"
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-400"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-stone-700">Khối (tùy chọn)</span>
              <input
                type="text"
                maxLength={32}
                value={newGrade}
                onChange={(event) => setNewGrade(event.target.value)}
                placeholder="VD: Khối 6"
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-400"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs text-stone-700">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="playlist-starter"
                  checked={starterMode === 'copy'}
                  onChange={() => setStarterMode('copy')}
                  className="accent-stone-900"
                />
                <span>Sao chép bộ ải đang chọn</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="playlist-starter"
                  checked={starterMode === 'empty'}
                  onChange={() => setStarterMode('empty')}
                  className="accent-stone-900"
                />
                <span>Bắt đầu trống để tự tick</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={activateImmediately}
                  onChange={(event) => setActivateImmediately(event.target.checked)}
                  className="accent-emerald-600"
                />
                <span>Kích hoạt lên web chính ngay</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={creatingPlaylist || !newName.trim()}
                className="cursor-pointer rounded-xl bg-stone-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
              >
                {creatingPlaylist ? 'Đang tạo…' : 'Lưu playlist'}
              </button>
            </div>
          </div>
        </form>
      )}

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs text-red-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="cursor-pointer rounded-lg border border-red-200 bg-white px-2.5 py-1 font-semibold text-red-700 transition-colors hover:bg-red-50"
          >
            Thử lại
          </button>
        </div>
      ) : loading && !orderedPlaylists.length ? (
        <p role="status" className="py-3 text-center text-xs text-stone-500">
          Đang tải danh sách playlist lớp…
        </p>
      ) : orderedPlaylists.length === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-200 bg-stone-50/70 px-3.5 py-3 text-center text-xs text-stone-500">
          Chưa có playlist nào — bấm <strong>+ Tạo playlist lớp</strong> để chia bộ câu hỏi cho từng lớp.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {orderedPlaylists.map((playlist) => {
            const isSelected = viewingPlaylist?.id === playlist.id;
            const isActivating = activatingPlaylistId === playlist.id;
            const stageCount = countPlaylistStages(playlist, stages);
            return (
              <div
                key={playlist.id}
                onClick={() => {
                  setEditingName(false);
                  onSelectPlaylist(playlist.id);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setEditingName(false);
                    onSelectPlaylist(playlist.id);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                className={`flex cursor-pointer flex-col justify-between gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                  isSelected
                    ? 'border-stone-900 bg-stone-50/90 ring-1 ring-stone-900/10'
                    : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-stone-900">
                        {playlist.name}
                      </span>
                      {playlist.gradeLabel && (
                        <span className="rounded-md bg-stone-100 px-1.5 py-0.5 text-[11px] font-medium text-stone-600">
                          {playlist.gradeLabel}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500 tabular-nums">
                      {stageCount} ải · {playlist.kpis.playerCount} học sinh
                    </p>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      playlist.isActive
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20'
                        : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    {playlist.isActive ? 'Đang mở trên web' : 'Đang chờ'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-stone-100 pt-2">
                  <span className="text-[11px] font-medium text-stone-500">
                    {isSelected ? 'Đang chọn chỉnh ải ↓' : 'Bấm để chỉnh bộ ải'}
                  </span>

                  {playlist.isActive ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <Check size={12} aria-hidden="true" />
                      Active
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={(event) => {
                        event.stopPropagation();
                        onActivatePlaylist(playlist.id);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Play size={11} aria-hidden="true" />
                      <span>{isActivating ? 'Đang bật…' : 'Kích hoạt'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewingPlaylist && (
        <div className="flex flex-col gap-2.5 rounded-xl border border-stone-200/80 bg-stone-50/70 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-0.5">
            {editingName ? (
              <form onSubmit={handleRenameSubmit} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={renameDraft}
                  onChange={(event) => setRenameDraft(event.target.value)}
                  aria-label="Tên mới cho playlist"
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-900 outline-none focus:border-stone-500"
                />
                <button
                  type="submit"
                  disabled={renamingPlaylist || !renameDraft.trim()}
                  className="cursor-pointer rounded-lg bg-stone-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  Lưu
                </button>
                <button
                  type="button"
                  onClick={() => setEditingName(false)}
                  className="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100"
                >
                  Hủy
                </button>
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-stone-900">
                  Đang chỉnh bộ ải: {viewingPlaylist.name} ({viewingSelectedCount}/{stages.length} ải)
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setRenameDraft(viewingPlaylist.name);
                    setEditingName(true);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-1.5 py-0.5 text-[11px] font-medium text-stone-600 hover:bg-stone-200/70 hover:text-stone-900 disabled:opacity-50"
                >
                  <Pencil size={11} aria-hidden="true" />
                  <span>Đổi tên</span>
                </button>
              </div>
            )}
            <p className="text-[11px] text-stone-500">
              Tick chọn các ải ở danh sách bên dưới. Điểm &amp; bảng xếp hạng tách riêng theo từng playlist — chuyển lớp không mất dữ liệu cũ.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={busy || stages.length === 0}
              onClick={() => onReplaceViewingStages(stages.map((stage) => stage.id))}
              className="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50"
            >
              Chọn tất cả
            </button>
            <button
              type="button"
              disabled={busy || viewingSelectedCount === 0}
              onClick={() => onReplaceViewingStages([])}
              className="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50"
            >
              Bỏ chọn hết
            </button>
            {!viewingPlaylist.isActive && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onActivatePlaylist(viewingPlaylist.id)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Play size={11} aria-hidden="true" />
                <span>
                  {activatingPlaylistId === viewingPlaylist.id
                    ? 'Đang kích hoạt…'
                    : 'Kích hoạt lên web chính'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
