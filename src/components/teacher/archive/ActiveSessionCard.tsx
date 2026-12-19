import React, { useState } from 'react';
import Link from 'next/link';
import { Archive, ArrowUpRight, Pencil, QrCode, RefreshCw } from 'lucide-react';
import { getAvatarSpriteUrl } from '@/lib/constants';
import { formatScore10 } from '@/lib/ranking';
import { CohortChips, SessionMetadataEditor } from './ArchiveAndOpenClassCard';
import { buttonClass, primaryClass, type ClassroomProfile, type LeaderboardEntry, type SaveProfile } from './types';

interface ActiveSessionCardProps {
  profile: ClassroomProfile;
  activePlayers: LeaderboardEntry[];
  playerCount?: number;
  busy: boolean;
  isLoadingLeaderboard: boolean;
  onSave: SaveProfile;
  onRefresh: () => void;
  onView: () => void;
  onReplay: () => void;
}

export function ActiveSessionCard({
  profile, activePlayers, playerCount, busy, isLoadingLeaderboard, onSave, onRefresh, onView, onReplay,
}: ActiveSessionCardProps) {
  const [editing, setEditing] = useState(false);
  const totalPlayers = Math.max(playerCount ?? 0, activePlayers.length);
  return (
    <section className="min-w-0 space-y-5 rounded-2xl border border-stone-200/90 bg-white p-5 font-sans shadow-[0_1px_3px_rgba(28,25,23,0.04)] sm:p-6 lg:col-span-7">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
          Đang mở cho học sinh
        </span>
        <div className="flex items-center gap-1.5">
          <button type="button" className={buttonClass} disabled={busy} aria-expanded={editing}
            onClick={() => setEditing(!editing)}>
            <Pencil size={13} aria-hidden="true" /> Cập nhật
          </button>
          <button type="button" className={`${buttonClass} w-8 px-0`} disabled={busy}
            aria-label="Tải lại bảng điểm" title="Tải lại bảng điểm" onClick={onRefresh}>
            <RefreshCw size={13} aria-hidden="true" className={isLoadingLeaderboard ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="font-sans text-xl font-bold tracking-[-0.015em] text-stone-900 wrap-anywhere">{profile.name}</h2>
            {!editing && <CohortChips profile={profile} />}
            {!editing && profile.notes && (
              <p className="whitespace-pre-wrap wrap-anywhere pt-0.5 text-sm text-stone-600">{profile.notes}</p>
            )}
          </div>
          <Link href="/leaderboard" target="_blank" rel="noopener noreferrer"
            className={`${primaryClass} shrink-0`}>
            <QrCode size={16} aria-hidden="true" />
            <span>Chiếu Mã QR &amp; Bảng xếp hạng</span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
        {editing && (
          <SessionMetadataEditor profile={profile} busy={busy} onSave={onSave} onClose={() => setEditing(false)} />
        )}
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <h3 className="font-sans text-xs font-semibold text-stone-500">Bảng điểm hiện tại</h3>
          {totalPlayers > 0 && (
            <span className="font-medium text-stone-600 tabular-nums">{totalPlayers} học sinh đã tham gia</span>
          )}
        </div>
        {totalPlayers === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50/50 px-4 py-7 text-center text-sm text-stone-500">
            {isLoadingLeaderboard ? 'Đang tải bảng điểm…' : (
              <>
                <p className="mb-1 font-medium text-stone-800">Bảng điểm đang trống</p>
                Chiếu mã QR để học sinh quét mã và vào lớp.
              </>
            )}
          </div>
        ) : (
          <>
            {activePlayers.length > 0 ? (
              <ol className="divide-y divide-stone-200/80 overflow-hidden rounded-xl border border-stone-200 bg-white">
                {activePlayers.slice(0, 5).map(entry => (
                  <li key={entry.playerId} className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm transition-colors hover:bg-stone-50/60 sm:gap-3">
                    <span className="w-6 shrink-0 text-xs font-semibold text-stone-500 tabular-nums">#{entry.position}</span>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-stone-200/80 bg-stone-50 p-0.5">
                      <img src={entry.avatarUrl || getAvatarSpriteUrl(entry.avatarId)} alt=""
                        className="size-full object-contain [image-rendering:pixelated]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-stone-900">{entry.displayName}</p>
                      <p className="truncate text-xs text-stone-500">{entry.rank.titleVi}</p>
                    </div>
                    <span className="shrink-0 font-semibold text-stone-900 tabular-nums">
                      {formatScore10(entry.totalScore)} / 10 điểm
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p role="status" className="rounded-xl border border-stone-200 bg-stone-50/80 p-3.5 text-sm text-stone-600">
                Bảng xếp hạng chưa đồng bộ. Bạn có thể xem sổ điểm đầy đủ bên dưới.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3 text-xs">
              <div className="flex flex-wrap items-center gap-3 font-medium">
                <button type="button" className="cursor-pointer text-stone-900 underline-offset-4 hover:underline"
                  aria-haspopup="dialog" onClick={onView}>
                  Xem đầy đủ cả {totalPlayers} học sinh
                </button>
                <span aria-hidden="true" className="text-stone-300">·</span>
                <Link className="inline-flex items-center gap-1 text-stone-600 underline-offset-4 hover:text-stone-900 hover:underline"
                  href="/leaderboard" target="_blank" rel="noopener noreferrer">
                  Bảng xếp hạng <ArrowUpRight size={12} aria-hidden="true" />
                </Link>
              </div>
              <button type="button" disabled={busy} className={buttonClass} onClick={onReplay}>
                <Archive size={13} aria-hidden="true" /> Lưu trữ &amp; mở lượt thi mới từ 0
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
