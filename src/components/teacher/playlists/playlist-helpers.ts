import type {
  ClassroomSessionListResponse,
  ClassroomSessionSummary,
  ReactivateSessionResponse,
  ResetOrArchiveSessionResponse,
  UpdateSessionStagesResponse,
} from '@/types/archive';
import { parseApiError, type TeacherStageWithQuestions } from '../types';

export function resolveOrderedPlaylistStageIds(
  playlist: ClassroomSessionSummary | null | undefined,
  stages: readonly TeacherStageWithQuestions[],
): string[] {
  const existingIds = new Set(stages.map((stage) => stage.id));
  if (playlist?.usesCustomPlaylist) {
    const seen = new Set<string>();
    const ordered: string[] = [];
    for (const rawId of playlist.stageIds ?? []) {
      const id = String(rawId);
      if (existingIds.has(id) && !seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    }
    return ordered;
  }
  return stages.filter((stage) => stage.isPublished).map((stage) => stage.id);
}

export function resolvePlaylistStageIdSet(
  playlist: ClassroomSessionSummary | null | undefined,
  stages: readonly TeacherStageWithQuestions[],
): Set<string> {
  return new Set(resolveOrderedPlaylistStageIds(playlist, stages));
}

export function toggleStageIdInPlaylist(
  currentIds: readonly string[],
  stageId: string,
  stages: readonly TeacherStageWithQuestions[],
): string[] {
  const currentSet = new Set(currentIds);
  if (currentSet.has(stageId)) {
    return currentIds.filter((id) => id !== stageId);
  }
  currentSet.add(stageId);
  const inBankOrder = stages.filter((stage) => currentSet.has(stage.id)).map((stage) => stage.id);
  const known = new Set(inBankOrder);
  const trailing = Array.from(currentSet).filter((id) => !known.has(id));
  return [...inBankOrder, ...trailing];
}

export function countPlaylistStages(
  playlist: ClassroomSessionSummary,
  stages: readonly TeacherStageWithQuestions[],
): number {
  return resolvePlaylistStageIdSet(playlist, stages).size;
}

export function sortPlaylistsActiveFirst(
  playlists: readonly ClassroomSessionSummary[],
): ClassroomSessionSummary[] {
  return [...playlists].sort((a, b) => Number(b.isActive) - Number(a.isActive));
}

export async function fetchTeacherPlaylists(): Promise<ClassroomSessionListResponse> {
  const res = await fetch('/api/teacher/sessions?pageSize=50&sort=recent', {
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Không thể tải danh sách playlist theo lớp.'));
  }
  return (await res.json()) as ClassroomSessionListResponse;
}

export async function createTeacherPlaylist(input: {
  name: string;
  gradeLabel?: string | null;
  stageIds?: string[];
  activate?: boolean;
}): Promise<ResetOrArchiveSessionResponse> {
  const res = await fetch('/api/teacher/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'new_session',
      name: input.name,
      gradeLabel: input.gradeLabel ?? null,
      stageIds: input.stageIds,
      activate: input.activate,
    }),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Không thể tạo playlist lớp mới.'));
  }
  return (await res.json()) as ResetOrArchiveSessionResponse;
}

export async function activateTeacherPlaylist(
  sessionId: string,
): Promise<ReactivateSessionResponse> {
  const res = await fetch(`/api/teacher/sessions/${encodeURIComponent(sessionId)}/activate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Không thể kích hoạt playlist lên web chính.'));
  }
  return (await res.json()) as ReactivateSessionResponse;
}

export async function updateTeacherPlaylistStages(
  sessionId: string,
  stageIds: string[],
): Promise<UpdateSessionStagesResponse> {
  const res = await fetch(`/api/teacher/sessions/${encodeURIComponent(sessionId)}/stages`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stageIds }),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Không thể cập nhật bộ ải của playlist.'));
  }
  return (await res.json()) as UpdateSessionStagesResponse;
}

export async function renameTeacherPlaylist(
  sessionId: string,
  name: string,
  gradeLabel?: string | null,
): Promise<ClassroomSessionSummary> {
  const res = await fetch(`/api/teacher/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      ...(gradeLabel !== undefined ? { gradeLabel } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Không thể cập nhật tên playlist.'));
  }
  const raw = (await res.json()) as ClassroomSessionSummary | { session: ClassroomSessionSummary };
  return 'session' in raw ? raw.session : raw;
}
