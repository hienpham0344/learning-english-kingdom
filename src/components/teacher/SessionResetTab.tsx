'use client';

import React, { useEffect, useState } from 'react';
import type { LeaderboardResponse, TeacherSettingsPublic } from '@/types/kingdom';
import { DEFAULT_SESSION_NAME } from '@/lib/constants';
import { parseApiError } from './types';
import { ActiveSessionCard } from './archive/ActiveSessionCard';
import { ArchiveAndOpenClassCard } from './archive/ArchiveAndOpenClassCard';
import { ArchiveConfirmDialogs } from './archive/ArchiveConfirmDialogs';
import { ClassroomVaultSection, sessionListUrl } from './archive/ClassroomVaultSection';
import { HistoricalClassInspector } from './archive/HistoricalClassInspector';
import { downloadBlob, fetchGradebookExport } from './archive/csv-export';
import {
  sessionPath, type ArchiveAction, type ClassroomCohortInput, type ClassroomProfile, type ClassroomSessionDetailResponse,
  type ClassroomSessionListQuery, type ClassroomSessionListResponse, type ClassroomSessionSummary,
  type ExportFormat, type ReactivateSessionRequest, type ReactivateSessionResponse,
  type ResetOrArchiveSessionRequest, type ResetOrArchiveSessionResponse,
} from './archive/types';

interface SessionResetTabProps {
  leaderboard: LeaderboardResponse | null;
  settings: TeacherSettingsPublic | null;
  isLoadingLeaderboard: boolean;
  onRefreshAll: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

async function readVault(url: string, signal?: AbortSignal): Promise<ClassroomSessionListResponse> {
  const response = await fetch(url, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error(await parseApiError(response, 'Không thể tải kho lưu trữ.'));
  const data: ClassroomSessionListResponse = await response.json();
  if (!Array.isArray(data?.items) || !Array.isArray(data.filterOptions?.schoolYears) ||
      !Array.isArray(data.filterOptions.gradeLabels) || !(data.pageSize > 0)) {
    throw new Error('Dữ liệu kho lưu trữ không hợp lệ.');
  }
  return data;
}

async function readDetail(url: string, signal: AbortSignal): Promise<ClassroomSessionDetailResponse> {
  const response = await fetch(url, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error(await parseApiError(response, 'Không thể tải sổ điểm.'));
  const data: ClassroomSessionDetailResponse = await response.json();
  if (!data?.session || sessionPath(data.session.id) !== url || !Array.isArray(data.students) ||
      !Array.isArray(data.stagesCatalog) || !Array.isArray(data.auditLogs)) {
    throw new Error('Dữ liệu sổ điểm không hợp lệ.');
  }
  return data;
}

function useArchiveResource<T>(url: string | null, read: (url: string, signal: AbortSignal) => Promise<T>) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{
    url: string; version: number; data: T | null; error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!url) {
      setResult(null);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    read(url, signal).then(data => {
      if (!signal.aborted) setResult({ url, version, data, error: null });
    }).catch(error => {
      if (!signal.aborted) setResult({ url, version, data: null, error: errorMessage(error) });
    });
    return () => controller.abort();
  }, [url, read, version]);

  const loading = !!url && (result?.url !== url || result.version !== version);
  return {
    data: result?.data ?? null,
    loading,
    error: loading ? null : result?.error ?? null,
    reload: () => setVersion(previous => previous + 1),
  };
}

function errorMessage(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError)
    ? error.message : 'Không thể kết nối máy chủ. Vui lòng thử lại.';
}

function writeJson(url: string, method: 'PATCH' | 'POST', body: object) {
  return fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

export function resolveActiveClassroom(
  active: ClassroomSessionSummary | null | undefined,
  leaderboard: LeaderboardResponse | null,
  settings: Pick<TeacherSettingsPublic, 'sessionId' | 'sessionName'> | null,
) {
  const activeId = active?.id || leaderboard?.sessionId || settings?.sessionId;
  const activeName = active?.name || leaderboard?.sessionName || settings?.sessionName || DEFAULT_SESSION_NAME;
  const activePlayers = leaderboard && leaderboard.sessionId === activeId ? leaderboard.entries : [];
  return { activeId, activeName, activePlayers };
}

export async function saveClassroomProfile(id: string | undefined, profile: ClassroomProfile, unloadedActive: boolean) {
  const payload: ClassroomCohortInput = { name: profile.name.trim() };
  for (const field of ['schoolYear', 'semester', 'gradeLabel', 'notes'] as const) {
    const value = profile[field]?.trim() || null;
    // Only a loaded profile can distinguish an intentional clear from an unknown value.
    if (!unloadedActive || value) payload[field] = value;
  }
  const response = id ? await writeJson(sessionPath(id), 'PATCH', payload) : null;
  if (unloadedActive && (!response || response.status === 404)) {
    const fallback = await writeJson('/api/teacher/settings', 'PATCH', { sessionName: payload.name });
    if (!fallback.ok) throw new Error(await parseApiError(fallback, 'Không thể cập nhật tên lớp.'));
    return null;
  }
  if (!response) throw new Error('Không xác định được lớp cần cập nhật.');
  if (!response.ok) throw new Error(await parseApiError(response, 'Không thể cập nhật hồ sơ lớp.'));
  const data: ClassroomSessionSummary | { session: ClassroomSessionSummary } = await response.json();
  const updated = 'session' in data ? data.session : data;
  if (updated?.id !== id) throw new Error('Phản hồi cập nhật hồ sơ không khớp với lớp đã chọn.');
  return updated;
}

interface PendingArchive {
  action: ArchiveAction;
  activeId: string;
  activeName: string;
  playerCount: number;
}

export async function confirmArchive(pending: PendingArchive, reason: string | null) {
  // Legacy clear_current deletes players. Verify the vault API and the class shown at confirmation first.
  const vault = await readVault(sessionListUrl({ status: 'active' }));
  const current = vault.activeSession ?? vault.items.find(item => item.id === vault.activeSessionId);
  if (!current?.isActive || current.status !== 'active' || current.id !== vault.activeSessionId ||
      current.id !== pending.activeId || current.name !== pending.activeName ||
      (pending.action.mode === 'reactivate_session' && current.id === pending.action.target.id)) {
    throw new Error('Lớp đang mở đã thay đổi. Hãy cập nhật bảng điểm và xác nhận lại.');
  }
  const { action } = pending;
  const note = reason?.trim() || null;
  if (action.mode === 'reactivate_session') {
    const input: ReactivateSessionRequest = { reason: note };
    const response = await writeJson(`${sessionPath(action.target.id)}/activate`, 'POST', input);
    if (!response.ok) throw new Error(await parseApiError(response, 'Không thể kích hoạt lại lớp học.'));
    const result: ReactivateSessionResponse = await response.json();
    return result.session.name;
  }
  const { schoolYear, semester, gradeLabel, notes } = current;
  const input: ResetOrArchiveSessionRequest = action.mode === 'replay_from_zero'
    ? { mode: 'clear_current', schoolYear, semester, gradeLabel, notes, reason: note }
    : {
        mode: 'new_session', ...action.profile, name: action.profile.name.trim(),
        newSessionName: action.profile.name.trim(), reason: note,
      };
  const response = await writeJson('/api/teacher/reset-leaderboard', 'POST', input);
  if (!response.ok) throw new Error(await parseApiError(response, 'Không thể lưu trữ và mở lớp.'));
  const result: ResetOrArchiveSessionResponse = await response.json();
  return result.sessionName;
}

export function SessionResetTab({
  leaderboard, settings, isLoadingLeaderboard, onRefreshAll, onNotify,
}: SessionResetTabProps) {
  const [query, setQuery] = useState<ClassroomSessionListQuery>({});
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingArchive | null>(null);
  const [working, setWorking] = useState(false);
  const [formVersion, setFormVersion] = useState(0);
  const vault = useArchiveResource(sessionListUrl(query), readVault);
  const inspector = useArchiveResource(inspectedId ? sessionPath(inspectedId) : null, readDetail);
  const detail = inspector.data?.session.id === inspectedId ? inspector.data : null;
  const active = vault.data?.activeSession ?? vault.data?.items.find(session => session.isActive);
  const { activeId, activeName, activePlayers } = resolveActiveClassroom(active, leaderboard, settings);
  const playerCount = active?.kpis.playerCount ?? activePlayers.length;
  const busy = working || isLoadingLeaderboard;

  async function refresh(includeDashboard: boolean, successMessage?: string) {
    vault.reload();
    if (inspectedId) inspector.reload();
    if (includeDashboard) {
      try {
        await onRefreshAll();
      } catch {
        const warning = 'Chưa tải lại được bảng điểm. Vui lòng cập nhật lại.';
        onNotify('error', successMessage ? `${successMessage} ${warning}` : warning);
        return;
      }
    }
    if (successMessage) onNotify('success', successMessage);
  }

  async function saveProfile(profile: ClassroomProfile, target?: ClassroomSessionSummary) {
    if (working) return false;
    setWorking(true);
    try {
      const updated = await saveClassroomProfile(target?.id ?? activeId, profile, !target && !active);
      await refresh(!target || updated?.status === 'active', updated
        ? 'Đã cập nhật thông tin hồ sơ lớp.'
        : 'Đã lưu tên lớp. Máy chủ chỉ hỗ trợ cập nhật tên.');
      return true;
    } catch (error) {
      onNotify('error', errorMessage(error));
      return false;
    } finally {
      setWorking(false);
    }
  }

  function requestArchive(action: ArchiveAction) {
    if (!activeId) {
      onNotify('error', 'Chưa xác định được lớp đang mở. Hãy cập nhật bảng điểm.');
      return;
    }
    setPending({ action, activeId, activeName, playerCount: Math.max(playerCount, activePlayers.length) });
  }

  async function submitArchive(reason: string | null) {
    if (!pending || working) return;
    setWorking(true);
    try {
      const name = await confirmArchive(pending, reason);
      setPending(null);
      if (pending.action.mode === 'switch_and_archive') setFormVersion(previous => previous + 1);
      await refresh(true, `Đã lưu trữ “${pending.activeName}” và mở “${name}”.`);
    } catch (error) {
      onNotify('error', errorMessage(error));
    } finally {
      setWorking(false);
    }
  }

  async function exportGradebook(session: ClassroomSessionSummary, format: ExportFormat) {
    if (working) return;
    setWorking(true);
    try {
      const file = await fetchGradebookExport(session, format, detail);
      downloadBlob(file.blob, file.filename);
      if (file.local) onNotify('success', 'Đã xuất CSV từ sổ điểm đang xem do máy chủ chưa thể xuất tệp.');
      else if (inspectedId) inspector.reload();
    } catch (error) {
      onNotify('error', errorMessage(error));
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <ActiveSessionCard key={activeId} profile={active ?? {
          name: activeName, schoolYear: null, semester: null, gradeLabel: null, notes: null,
        }} activePlayers={activePlayers} playerCount={playerCount}
          busy={busy || (vault.loading && !active)} isLoadingLeaderboard={isLoadingLeaderboard}
          onSave={profile => saveProfile(profile)} onRefresh={() => void refresh(true)}
          onView={() => activeId && setInspectedId(activeId)}
          onReplay={() => requestArchive({ mode: 'replay_from_zero' })} />
        <ArchiveAndOpenClassCard key={formVersion} busy={busy}
          onRequest={profile => requestArchive({ mode: 'switch_and_archive', profile })} />
      </div>
      <ClassroomVaultSection query={query} onQueryChange={setQuery} data={vault.data}
        loading={vault.loading} error={vault.error} busy={working} onRetry={vault.reload}
        onView={setInspectedId} onExport={session => void exportGradebook(session, 'csv')} />
      {inspectedId && (
        <HistoricalClassInspector key={inspectedId} isOpen detail={detail} busy={working} covered={!!pending}
          error={inspector.error} onRetry={inspector.reload} onClose={() => setInspectedId(null)}
          onSave={profile => detail ? saveProfile(profile, detail.session) : Promise.resolve(false)}
          onExport={format => detail && void exportGradebook(detail.session, format)}
          onReactivate={() => detail && requestArchive({ mode: 'reactivate_session', target: detail.session })} />
      )}
      {pending && (
        <ArchiveConfirmDialogs action={pending.action} activeSessionName={pending.activeName}
          activePlayerCount={pending.playerCount} busy={working} onClose={() => setPending(null)}
          onConfirm={reason => void submitArchive(reason)} />
      )}
    </div>
  );
}
