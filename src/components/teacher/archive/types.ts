import type { ClassroomCohortInput, ClassroomSessionSummary } from '@/types/archive';

export * from '@/types/archive';

export type ClassroomProfile = Required<ClassroomCohortInput> & { name: string };
export type SaveProfile = (profile: ClassroomProfile) => Promise<boolean>;
export type ExportFormat = 'csv' | 'json';
export type ArchiveAction =
  | { mode: 'switch_and_archive'; profile: ClassroomProfile }
  | { mode: 'replay_from_zero' }
  | { mode: 'reactivate_session'; target: ClassroomSessionSummary };

export const EMPTY_CSV_TITLE = 'Lớp chưa có học sinh tham gia để xuất CSV';
export const SEMESTERS = ['Học kỳ 1', 'Học kỳ 2', 'Ôn tập / Hè'];

export function sessionPath(id: string) {
  return `/api/teacher/sessions/${encodeURIComponent(id)}`;
}

export function leaderboardHref(session: ClassroomSessionSummary) {
  return session.status === 'archived'
    ? `/leaderboard?sessionId=${encodeURIComponent(session.id)}`
    : '/leaderboard';
}

const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function formatClassroomTime(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date);
}

export const fieldClass =
  'h-9 w-full min-w-0 rounded-xl border border-stone-200/95 bg-white px-3 text-[13px] font-normal text-stone-900 shadow-[0_1px_2px_rgba(28,25,23,0.03)] placeholder:text-stone-400 transition-all hover:border-stone-300 focus-visible:border-stone-400 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-stone-900/[0.06] disabled:cursor-not-allowed disabled:bg-stone-50 disabled:text-stone-400';
export const textareaClass =
  'w-full min-w-0 rounded-xl border border-stone-200/95 bg-white px-3 py-2 text-[13px] font-normal text-stone-900 shadow-[0_1px_2px_rgba(28,25,23,0.03)] placeholder:text-stone-400 transition-all hover:border-stone-300 focus-visible:border-stone-400 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-stone-900/[0.06] disabled:cursor-not-allowed disabled:bg-stone-50 disabled:text-stone-400';
export const selectClass =
  'h-9 w-full min-w-0 cursor-pointer appearance-none rounded-xl border border-stone-200/95 bg-white pr-8 pl-3 text-[13px] font-medium text-stone-700 shadow-[0_1px_2px_rgba(28,25,23,0.03)] transition-all hover:border-stone-300 hover:bg-stone-50/60 hover:text-stone-900 focus-visible:border-stone-400 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-stone-900/[0.06] disabled:cursor-not-allowed disabled:opacity-50';
export const buttonClass =
  'inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-stone-200/95 bg-white px-3 text-xs font-medium text-stone-700 shadow-[0_1px_2px_rgba(28,25,23,0.04)] transition-all hover:border-stone-300 hover:bg-stone-50 hover:text-stone-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/15 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-stone-200/95 disabled:hover:bg-white';
export const primaryClass =
  'inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 text-[13px] font-semibold text-white shadow-[0_1px_2px_rgba(28,25,23,0.12)] transition-all hover:bg-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/20 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400 disabled:shadow-none';
