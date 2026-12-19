import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  ArrowUpDown,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  Download,
  RotateCcw,
  Search,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { formatScore10 } from '@/lib/ranking';
import { CohortChips } from './ArchiveAndOpenClassCard';
import {
  buttonClass,
  EMPTY_CSV_TITLE,
  formatClassroomTime,
  leaderboardHref,
  SEMESTERS,
  type ClassroomSessionListQuery,
  type ClassroomSessionListResponse,
  type ClassroomSessionSummary,
} from './types';

const statuses = { all: 'Tất cả', archived: 'Đã lưu trữ', active: 'Đang mở' } as const;
const sorts = {
  recent: 'Mới nhất',
  oldest: 'Cũ nhất',
  students_desc: 'Đông học sinh nhất',
  top_score_desc: 'Điểm cao nhất',
};

export function sessionListUrl(query: ClassroomSessionListQuery) {
  const params = new URLSearchParams();
  for (const key of ['q', 'schoolYear', 'gradeLabel', 'semester'] as const) {
    const value = query[key]?.trim();
    if (value) params.set(key, value);
  }
  params.set('status', query.status ?? 'all');
  params.set('sort', query.sort ?? 'recent');
  params.set('page', String(Math.max(1, query.page ?? 1)));
  const rawPageSize = query.pageSize ?? 10;
  const pageSize = Number.isFinite(rawPageSize)
    ? Math.min(50, Math.max(1, Math.trunc(rawPageSize)))
    : 10;
  params.set('pageSize', String(pageSize));
  return `/api/teacher/sessions?${params}`;
}

interface VaultActions {
  busy: boolean;
  onView: (id: string) => void;
  onExport: (session: ClassroomSessionSummary) => void;
}

interface ClassroomVaultSectionProps extends VaultActions {
  query: ClassroomSessionListQuery;
  onQueryChange: React.Dispatch<React.SetStateAction<ClassroomSessionListQuery>>;
  data: ClassroomSessionListResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const ledgerGridClass =
  'lg:grid lg:grid-cols-[minmax(0,1.75fr)_128px_minmax(0,1.35fr)_152px_234px] lg:items-center lg:gap-3.5 xl:gap-5';

function SessionRow({ session, busy, onView, onExport }: VaultActions & { session: ClassroomSessionSummary }) {
  const { kpis } = session;
  const active = session.status === 'active';
  return (
    <li
      className={`group relative px-5 py-4 transition-colors sm:px-6 ${
        active ? 'bg-emerald-500/[0.02] hover:bg-emerald-500/[0.045]' : 'hover:bg-stone-50/80'
      } ${ledgerGridClass}`}
    >
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h3 className="font-sans text-[15px] leading-snug font-semibold tracking-[-0.01em] text-stone-900 wrap-anywhere">
            <button
              type="button"
              onClick={() => onView(session.id)}
              className="cursor-pointer text-left transition-colors hover:text-stone-600 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
            >
              {session.name}
            </button>
          </h3>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] leading-4 font-medium ring-1 ring-inset ${
              active
                ? 'bg-emerald-500/10 font-semibold text-emerald-800 ring-emerald-600/20'
                : 'bg-stone-100 text-stone-600 ring-stone-200/80'
            }`}
          >
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full ${active ? 'bg-emerald-500' : 'bg-stone-400'}`}
            />
            {active ? 'Đang mở cho học sinh' : 'Đã lưu trữ · Chỉ đọc'}
          </span>
        </div>
        <CohortChips profile={session} />
        {session.notes && (
          <p className="line-clamp-1 text-xs text-stone-500 wrap-anywhere">{session.notes}</p>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-stone-100 pt-3 sm:grid-cols-3 lg:contents">
        <div className="min-w-0 space-y-0.5 tabular-nums">
          <span className="block text-[11px] font-medium text-stone-400 lg:hidden">Quy mô &amp; tiến độ</span>
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-stone-900">
            <Users size={13} aria-hidden="true" className="shrink-0 text-stone-400" />
            <span>{kpis.playerCount} học sinh</span>
          </p>
          <p className="text-xs text-stone-500">{kpis.stagesClearedTotal} lượt vượt ải</p>
        </div>

        <div className="min-w-0 space-y-0.5 tabular-nums">
          <span className="block text-[11px] font-medium text-stone-400 lg:hidden">Kết quả</span>
          <p className="text-[13px] font-semibold text-stone-900">
            TB {formatScore10(kpis.avgScore)} · Cao nhất {formatScore10(kpis.topScore)} / 10
          </p>
          {kpis.topPlayerName ? (
            <p className="flex items-center gap-1.5 truncate text-xs text-stone-500">
              <Trophy size={12} aria-hidden="true" className="shrink-0 text-amber-500" />
              <span className="truncate font-medium text-stone-700">{kpis.topPlayerName}</span>
            </p>
          ) : (
            <p className="text-xs text-stone-400">Chưa có điểm</p>
          )}
        </div>

        <div className="col-span-2 min-w-0 space-y-0.5 text-xs text-stone-500 tabular-nums sm:col-span-1">
          <span className="block text-[11px] font-medium text-stone-400 lg:hidden">Thời gian</span>
          <p className="font-medium text-stone-600">Tạo {formatClassroomTime(session.createdAt)}</p>
          {session.archivedAt && (
            <p className="text-stone-400">Lưu trữ {formatClassroomTime(session.archivedAt)}</p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-stone-100 pt-3 lg:mt-0 lg:flex-nowrap lg:justify-end lg:border-t-0 lg:pt-0">
        <button
          type="button"
          className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-stone-200/95 bg-white px-2.5 text-xs font-semibold text-stone-900 shadow-[0_1px_2px_rgba(28,25,23,0.05)] transition-all hover:border-stone-300 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/15"
          onClick={() => onView(session.id)}
        >
          <BookOpen size={13} aria-hidden="true" className="text-stone-500" /> Xem sổ điểm
        </button>
        <button
          type="button"
          className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/15 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-stone-600"
          disabled={busy || !kpis.playerCount}
          title={!kpis.playerCount ? EMPTY_CSV_TITLE : undefined}
          onClick={() => onExport(session)}
        >
          <Download size={13} aria-hidden="true" /> Xuất CSV
        </button>
        <Link
          href={leaderboardHref(session)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chiếu Bảng Vàng"
          title="Chiếu Bảng Vàng"
          className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/15 lg:w-8 lg:px-0"
        >
          <span className="lg:sr-only">Chiếu Bảng Vàng</span>
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </li>
  );
}

export function ClassroomVaultSection({
  data,
  loading,
  error,
  onRetry,
  query,
  onQueryChange,
  ...actions
}: ClassroomVaultSectionProps) {
  const [search, setSearch] = useState(query.q ?? '');
  useEffect(() => {
    if (search.trim() === (query.q ?? '')) return;
    const timer = window.setTimeout(() => {
      onQueryChange(previous => ({ ...previous, q: search.trim(), page: 1 }));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search, query.q, onQueryChange]);

  function filter(changes: ClassroomSessionListQuery) {
    onQueryChange(previous => ({ ...previous, ...changes, page: 1 }));
  }

  function resetFilters() {
    setSearch('');
    onQueryChange({ pageSize: query.pageSize });
  }

  function filterSelect(key: 'schoolYear' | 'gradeLabel' | 'semester', label: string, options: string[]) {
    const activeValue = query[key] ?? '';
    return (
      <div className="relative min-w-0 sm:w-auto">
        <select
          aria-label={label}
          value={activeValue}
          onChange={event => filter({ [key]: event.target.value })}
          className={`h-9 w-full cursor-pointer appearance-none rounded-xl border pr-7 pl-3 text-xs transition-all focus-visible:border-stone-400 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-stone-900/[0.06] sm:w-auto sm:text-[13px] ${
            activeValue
              ? 'border-stone-900/25 bg-stone-900/[0.04] font-semibold text-stone-900'
              : 'border-stone-200/90 bg-white font-medium text-stone-600 hover:border-stone-300 hover:bg-stone-50/70 hover:text-stone-900'
          }`}
        >
          <option value="">Tất cả {label.toLowerCase()}</option>
          {options.map(option => (
            <option key={option}>{option}</option>
          ))}
        </select>
        <ChevronDown
          size={13}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-stone-400"
        />
      </div>
    );
  }

  const filtered = Boolean(
    query.q ||
      query.schoolYear ||
      query.gradeLabel ||
      query.semester ||
      (query.status && query.status !== 'all'),
  );
  const page = data?.page ?? 1;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  useEffect(() => {
    // Renaming or reactivating the last match on a filtered page can remove that page.
    if (!loading && data && (query.page ?? 1) > pages) {
      onQueryChange(previous => ({ ...previous, page: pages }));
    }
  }, [loading, data, pages, query.page, onQueryChange]);

  return (
    <section className="overflow-hidden rounded-2xl border border-stone-200/90 bg-white font-sans shadow-[0_1px_3px_rgba(28,25,23,0.04)]">
      <div className="space-y-3.5 px-5 pt-5 pb-4 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-sans text-[17px] font-bold tracking-[-0.015em] text-stone-900 sm:text-lg">
              Kho lưu trữ lớp học &amp; Sổ điểm lịch sử
            </h2>
            {data && !loading && (
              <span className="inline-flex items-center rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-600 tabular-nums">
                {data.total} lớp
              </span>
            )}
          </div>
          <div
            className="inline-flex self-start rounded-xl bg-stone-100/90 p-1 ring-1 ring-inset ring-stone-200/60 sm:self-auto"
            role="group"
            aria-label="Trạng thái lớp"
          >
            {(Object.keys(statuses) as (keyof typeof statuses)[]).map(status => (
              <button
                type="button"
                key={status}
                aria-pressed={(query.status ?? 'all') === status}
                className="cursor-pointer rounded-lg px-3 py-1 text-xs font-medium text-stone-500 transition-all hover:text-stone-800 aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-stone-950 aria-pressed:shadow-[0_1px_2px_rgba(28,25,23,0.08)]"
                onClick={() => filter({ status })}
              >
                {statuses[status]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <label className="relative w-full sm:w-64 lg:w-72">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-400"
                size={14}
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Tìm lớp học"
                placeholder="Tìm tên lớp, ghi chú, học sinh…"
                value={search}
                onChange={event => setSearch(event.target.value)}
                className="h-9 w-full min-w-0 rounded-xl border border-stone-200/90 bg-stone-50/75 pr-8 pl-8.5 text-[13px] text-stone-900 placeholder:text-stone-400 transition-all hover:border-stone-300 focus-visible:border-stone-400 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-stone-900/[0.06]"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa"
                  onClick={() => {
                    setSearch('');
                    filter({ q: '' });
                  }}
                  className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-md p-0.5 text-stone-400 transition-colors hover:bg-stone-200/70 hover:text-stone-700"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
            </label>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              {filterSelect('schoolYear', 'Năm học', data?.filterOptions.schoolYears ?? [])}
              {filterSelect('gradeLabel', 'Khối', data?.filterOptions.gradeLabels ?? [])}
              {filterSelect('semester', 'Học kỳ', SEMESTERS)}
            </div>

            {filtered && Boolean(data?.items.length) && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 self-start rounded-lg px-2.5 text-xs font-medium text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 sm:self-auto"
              >
                <RotateCcw size={12} aria-hidden="true" /> Đặt lại
              </button>
            )}
          </div>

          <div className="relative self-start sm:self-auto">
            <ArrowUpDown
              size={13}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-400"
            />
            <select
              aria-label="Sắp xếp lớp"
              value={query.sort ?? 'recent'}
              onChange={event => filter({ sort: event.target.value as ClassroomSessionListQuery['sort'] })}
              className="h-9 cursor-pointer appearance-none rounded-xl border border-stone-200/90 bg-white pr-7 pl-8 text-xs font-medium text-stone-600 transition-all hover:border-stone-300 hover:bg-stone-50/70 hover:text-stone-900 focus-visible:border-stone-400 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-stone-900/[0.06] sm:text-[13px]"
            >
              {Object.entries(sorts).map(([key, label]) => (
                <option value={key} key={key}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={13}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-stone-400"
            />
          </div>
        </div>
      </div>

      <div aria-live="polite" aria-busy={loading} className="border-t border-stone-100">
        {loading ? (
          <p className="px-6 py-14 text-center text-sm text-stone-500">Đang tải kho lưu trữ…</p>
        ) : error ? (
          <div className="space-y-3 px-6 py-12 text-center text-sm text-amber-900">
            <p>{error}</p>
            <button type="button" className={buttonClass} onClick={onRetry}>
              Thử lại
            </button>
          </div>
        ) : !data?.items.length ? (
          <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-14 text-center text-sm text-stone-500">
            <span className="flex size-10 items-center justify-center rounded-xl bg-stone-100 text-stone-400">
              <Archive size={18} aria-hidden="true" />
            </span>
            {filtered ? (
              <>
                <p className="font-medium text-stone-700">Không tìm thấy lớp phù hợp</p>
                <button type="button" className={buttonClass} onClick={resetFilters}>
                  Xóa bộ lọc
                </button>
              </>
            ) : (
              <p className="font-medium text-stone-600">Chưa có lớp lưu trữ nào</p>
            )}
          </div>
        ) : (
          <div>
            <div
              aria-hidden="true"
              className={`hidden border-b border-stone-100 bg-stone-50/45 px-6 py-2.5 text-xs font-medium text-stone-400 ${ledgerGridClass}`}
            >
              <span>Lớp học &amp; hồ sơ</span>
              <span>Quy mô &amp; tiến độ</span>
              <span>Kết quả &amp; dẫn đầu</span>
              <span>Thời gian</span>
              <span className="text-right">Thao tác</span>
            </div>
            <ul className="divide-y divide-stone-100">
              {data.items.map(session => (
                <SessionRow key={session.id} session={session} {...actions} />
              ))}
            </ul>
          </div>
        )}
      </div>

      {data && !error && !loading && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 px-5 py-3 text-xs text-stone-500 sm:px-6">
          <div className="relative flex items-center">
            <select
              className="h-7.5 cursor-pointer appearance-none rounded-lg border border-stone-200/85 bg-white pr-6 pl-2.5 text-xs font-medium text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-900 focus-visible:border-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/10"
              aria-label="Số lớp mỗi trang"
              value={query.pageSize ?? 10}
              onChange={event => filter({ pageSize: Number(event.target.value) })}
            >
              <option value={10}>10 lớp / trang</option>
              <option value={20}>20 lớp / trang</option>
            </select>
            <ChevronDown
              size={12}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-stone-400"
            />
          </div>
          <div className="flex items-center gap-1.5 tabular-nums">
            <button
              type="button"
              className="inline-flex h-7.5 cursor-pointer items-center justify-center rounded-lg px-2.5 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/15 disabled:cursor-not-allowed disabled:text-stone-300 disabled:hover:bg-transparent"
              disabled={page <= 1}
              onClick={() => onQueryChange({ ...query, page: page - 1 })}
            >
              Trước
            </button>
            <span className="px-1.5 font-medium text-stone-600">
              Trang {page} / {pages}
            </span>
            <button
              type="button"
              className="inline-flex h-7.5 cursor-pointer items-center justify-center rounded-lg px-2.5 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/15 disabled:cursor-not-allowed disabled:text-stone-300 disabled:hover:bg-transparent"
              disabled={page >= pages}
              onClick={() => onQueryChange({ ...query, page: page + 1 })}
            >
              Sau
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
