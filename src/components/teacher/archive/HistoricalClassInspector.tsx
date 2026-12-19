import React, { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ChevronDown, Lock, Search, Star, X } from 'lucide-react';
import { getAvatarSpriteUrl } from '@/lib/constants';
import { formatScore10 } from '@/lib/ranking';
import { CohortChips, SessionMetadataEditor } from './ArchiveAndOpenClassCard';
import { ArchiveOverlay } from './ArchiveConfirmDialogs';
import { StudentStageBreakdown } from './StudentStageBreakdown';
import {
  buttonClass, EMPTY_CSV_TITLE, fieldClass, formatClassroomTime, leaderboardHref, selectClass,
  type ClassroomAuditAction, type ClassroomAuditLogItem, type ClassroomSessionDetailResponse,
  type ExportFormat, type HistoricalStudentGradebookRow, type SaveProfile,
} from './types';

const auditLabels: Record<ClassroomAuditAction, string> = {
  'session.archive_and_create': 'Lưu trữ và mở lớp mới',
  'session.archive_and_replay': 'Lưu trữ và mở lượt thi mới từ 0',
  'session.reactivate': 'Kích hoạt lại lớp học',
  'session.metadata_update': 'Cập nhật thông tin hồ sơ',
  'session.export': 'Xuất sổ điểm',
};

const studentSorts = {
  position: 'Thứ hạng chuẩn',
  score: 'Điểm cao → thấp',
  stages: 'Số ải vượt',
  stars: 'Tổng sao',
  name: 'Tên A → Z',
};
type StudentSort = keyof typeof studentSorts;

export function selectStudents(students: HistoricalStudentGradebookRow[], search: string, sort: StudentSort) {
  const q = search.trim().toLocaleLowerCase('vi');
  return students.filter(student => student.displayName.toLocaleLowerCase('vi').includes(q))
    .sort((a, b) => {
      const position = a.position - b.position;
      switch (sort) {
        case 'name': return a.displayName.localeCompare(b.displayName, 'vi') || position;
        case 'score': return b.totalScore - a.totalScore || position;
        case 'stars': return b.totalStars - a.totalStars || position;
        case 'stages': return b.stagesCleared - a.stagesCleared || position;
        default: return position;
      }
    });
}

function AuditLog({ logs, defaultOpen }: { logs: ClassroomAuditLogItem[]; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="overflow-hidden rounded-xl border border-stone-200 bg-white">
      <button type="button"
        className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-50"
        aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>Nhật ký kiểm toán lớp học</span>
        <ChevronDown className={`text-stone-400 transition-transform ${open ? 'rotate-180' : ''}`} size={16} aria-hidden="true" />
      </button>
      {open && (logs.length ? (
        <ol className="divide-y divide-stone-100 border-t border-stone-100 px-4 text-sm">
          {logs.map(log => (
            <li key={log.id} className="space-y-1 py-3 wrap-anywhere">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="font-medium text-stone-900">{auditLabels[log.action]}</span>
                <time className="text-xs text-stone-500 tabular-nums" dateTime={log.createdAt}>
                  {formatClassroomTime(log.createdAt)}
                </time>
              </div>
              {log.relatedSessionName && <p className="text-xs text-stone-500">Lớp liên quan: {log.relatedSessionName}</p>}
              {log.reason && <p className="whitespace-pre-wrap text-xs text-stone-600">{log.reason}</p>}
            </li>
          ))}
        </ol>
      ) : <p className="border-t border-stone-100 px-4 py-3.5 text-sm text-stone-500">Chưa có hoạt động.</p>)}
    </section>
  );
}

function GradebookRoster({ detail, defaultExpandedPlayerIds }: {
  detail: ClassroomSessionDetailResponse;
  defaultExpandedPlayerIds?: string[];
}) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<StudentSort>('position');
  const [expanded, setExpanded] = useState(() => new Set(defaultExpandedPlayerIds));
  const students = useMemo(() => selectStudents(detail.students, search, sort), [detail.students, search, sort]);
  return (
    <section className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-[1fr_200px]">
        <label className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-400" size={15} aria-hidden="true" />
          <input type="search" className={`${fieldClass} pl-9`} placeholder="Tìm học sinh trong lớp…" aria-label="Tìm học sinh trong lớp"
            value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <div className="relative">
          <select aria-label="Sắp xếp học sinh" className={selectClass} value={sort}
            onChange={event => setSort(event.target.value as StudentSort)}>
            {Object.entries(studentSorts).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-stone-400" />
        </div>
      </div>
      {!students.length ? (
        <p className="rounded-xl border border-dashed border-stone-300 bg-white/70 p-8 text-center text-sm text-stone-500">
          {detail.students.length ? 'Không tìm thấy học sinh phù hợp' : 'Lớp học này chưa ghi nhận học sinh tham gia'}
        </p>
      ) : (
        <ol className="divide-y divide-stone-200/80 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {students.map(student => {
            const { playerId, rank } = student;
            const isExpanded = expanded.has(playerId);
            return (
              <li key={playerId}>
                <button type="button" aria-expanded={isExpanded}
                  className="flex w-full cursor-pointer flex-wrap items-center gap-2.5 px-3.5 py-3 text-left text-sm transition-colors hover:bg-stone-50/80 focus-visible:outline-offset-[-3px] sm:gap-3 sm:px-4"
                  onClick={() => {
                    const next = new Set(expanded);
                    if (isExpanded) next.delete(playerId);
                    else next.add(playerId);
                    setExpanded(next);
                  }}>
                  <span className="w-7 shrink-0 text-xs font-semibold text-stone-500 tabular-nums">#{student.position}</span>
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-stone-200/80 bg-stone-50 p-0.5">
                    <img alt="" src={getAvatarSpriteUrl(student.avatarId)} className="size-full object-contain [image-rendering:pixelated]" />
                  </span>
                  <span className="min-w-0 flex-1 basis-28 space-y-0.5">
                    <span className="block wrap-anywhere font-semibold text-stone-900">{student.displayName}</span>
                    <span className="block truncate text-xs font-medium text-stone-500">{rank.titleVi}</span>
                  </span>
                  <span className="flex grow items-center justify-end gap-3.5 tabular-nums">
                    <span className="text-xs text-stone-500">{student.stagesCleared} ải</span>
                    <span className="inline-flex items-center gap-1 text-xs text-stone-600">
                      <span>{student.totalStars}</span>
                      <Star size={12} aria-hidden="true" className="fill-amber-400 text-amber-500" />
                      <span className="sr-only">sao</span>
                    </span>
                    <strong className="min-w-20 text-right font-semibold text-stone-900">
                      {formatScore10(student.totalScore)} / 10 điểm
                    </strong>
                    <ChevronDown className={`text-stone-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} size={16} aria-hidden="true" />
                  </span>
                </button>
                {isExpanded && <StudentStageBreakdown stagesCatalog={detail.stagesCatalog} stageBreakdown={student.stageBreakdown} />}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

interface HistoricalClassInspectorProps {
  isOpen: boolean;
  detail: ClassroomSessionDetailResponse | null;
  error?: string | null;
  busy: boolean;
  covered?: boolean;
  onClose: () => void;
  onRetry: () => void;
  onSave: SaveProfile;
  onReactivate: () => void;
  onExport: (format: ExportFormat) => void;
  defaultExpandedPlayerIds?: string[];
  defaultAuditOpen?: boolean;
}

export function HistoricalClassInspector({
  isOpen, detail, error, busy, covered, onClose, onRetry, onSave, onReactivate, onExport,
  defaultExpandedPlayerIds, defaultAuditOpen = false,
}: HistoricalClassInspectorProps) {
  const titleId = useId();
  const [editing, setEditing] = useState(false);
  if (!isOpen) return null;
  const session = detail?.session;
  const archived = session?.status === 'archived';
  const kpis = session?.kpis;
  const metrics = kpis ? [
    ['Tổng học sinh', kpis.playerCount],
    ['Điểm trung bình', `${formatScore10(kpis.avgScore)} / 10`],
    ['Điểm cao nhất', `${formatScore10(kpis.topScore)} / 10`],
    ['Tổng lượt vượt ải', kpis.stagesClearedTotal],
  ] : [];

  return (
    <ArchiveOverlay drawer titleId={titleId} onClose={onClose} busy={busy} covered={covered}>
      <header className="sticky top-0 z-10 space-y-3 border-b border-stone-200 bg-white/95 px-4 py-4 backdrop-blur-xs sm:px-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={titleId} className="font-sans text-xl font-bold tracking-[-0.015em] text-stone-900 wrap-anywhere">
                {session?.name ?? 'Sổ điểm lớp học'}
              </h2>
              {session && (
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${archived
                  ? 'bg-stone-100 text-stone-600 ring-stone-200/80'
                  : 'bg-emerald-500/10 font-semibold text-emerald-800 ring-emerald-600/20'}`}>
                  {archived ? (
                    <Lock size={11} aria-hidden="true" className="text-stone-500" />
                  ) : (
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
                  )}
                  {archived ? 'Hồ sơ lưu trữ nguyên vẹn · Chỉ đọc' : 'Ca học đang mở trực tiếp cho học sinh'}
                </span>
              )}
            </div>
            {session && <CohortChips profile={session} />}
          </div>
          <button type="button" aria-label="Đóng sổ điểm" className={`${buttonClass} w-8 shrink-0 px-0`} disabled={busy} onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {detail && session && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-3">
            <button type="button" className={buttonClass} disabled={busy} aria-expanded={editing}
              onClick={() => setEditing(!editing)}>Chỉnh sửa thông tin hồ sơ</button>
            <button type="button" className={buttonClass} disabled={busy || !detail.students.length}
              title={!detail.students.length ? EMPTY_CSV_TITLE : undefined}
              onClick={() => onExport('csv')}>Xuất sổ điểm CSV (Excel)</button>
            <button type="button" className={buttonClass} disabled={busy} onClick={() => onExport('json')}>Xuất JSON</button>
            <Link href={leaderboardHref(session)} target="_blank" rel="noopener noreferrer" className={buttonClass}>
              <span>{archived ? 'Chiếu Bảng Vàng lưu trữ' : 'Chiếu Bảng Vàng'}</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
            {archived && (
              <button type="button"
                className="ml-auto inline-flex h-8 cursor-pointer items-center justify-center rounded-lg bg-stone-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={busy} onClick={onReactivate}>Kích hoạt lại lớp học</button>
            )}
          </div>
        )}
      </header>
      <div className="space-y-4 p-4 sm:p-6">
        {error ? (
          <div role="alert" className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900">
            <p>{error}</p>
            <button type="button" className={buttonClass} onClick={onRetry}>Thử lại</button>
          </div>
        ) : !detail || !session ? <p role="status" className="py-8 text-center text-sm text-stone-500">Đang tải sổ điểm…</p> : (
          <>
            {editing ? (
              <SessionMetadataEditor profile={session} busy={busy} onSave={onSave} onClose={() => setEditing(false)} />
            ) : session.notes && (
              <p className="whitespace-pre-wrap wrap-anywhere rounded-xl border border-stone-200/80 bg-white px-4 py-3 text-sm text-stone-600">
                {session.notes}
              </p>
            )}
            <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {metrics.map(([label, value]) => (
                <div key={label} className="rounded-xl border border-stone-200/90 bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(28,25,23,0.03)]">
                  <dt className="text-xs font-medium text-stone-500">{label}</dt>
                  <dd className="mt-1 text-lg font-bold tracking-tight text-stone-900 tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <GradebookRoster detail={detail} defaultExpandedPlayerIds={defaultExpandedPlayerIds} />
            <AuditLog logs={detail.auditLogs} defaultOpen={defaultAuditOpen} />
          </>
        )}
      </div>
    </ArchiveOverlay>
  );
}
