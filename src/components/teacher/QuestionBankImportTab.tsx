'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ClassroomSessionSummary } from '@/types/archive';
import type { QuestionItem, QuestionType } from '@/types/kingdom';
import type { QuestionBankActions, TeacherStageWithQuestions } from './types';
import { StageQuestionManager } from './questions/StageQuestionManager';
import { QuestionEditorDrawer } from './questions/QuestionEditorDrawer';
import { BulkQuestionImportModal } from './questions/BulkQuestionImportModal';
import { ClassPlaylistsBar } from './playlists/ClassPlaylistsBar';
import {
  activateTeacherPlaylist,
  createTeacherPlaylist,
  fetchTeacherPlaylists,
  renameTeacherPlaylist,
  resolveOrderedPlaylistStageIds,
  resolvePlaylistStageIdSet,
  toggleStageIdInPlaylist,
  updateTeacherPlaylistStages,
} from './playlists/playlist-helpers';

interface QuestionBankImportTabProps extends QuestionBankActions {
  mode?: 'library' | 'import';
  stages: TeacherStageWithQuestions[];
  isLoadingStages: boolean;
  preselectedStageId?: string | null;
  onRequestImportForStage?: (stageId?: string) => void;
  onRequestAiGenerate?: () => void;
  onOpenStageLibrary?: () => void;
  onSessionChanged?: () => void;
}

interface CreateQuestionRequest {
  initialType: QuestionType | null;
}

export function QuestionBankImportTab({
  mode = 'library',
  stages,
  isLoadingStages,
  preselectedStageId,
  onRequestImportForStage,
  onRequestAiGenerate,
  onOpenStageLibrary,
  onSessionChanged,
  ...actions
}: QuestionBankImportTabProps) {
  const { onNotify, onRefreshStages } = actions;
  const [selectedStageId, setSelectedStageId] = useState(preselectedStageId);
  const [editingQuestion, setEditingQuestion] = useState<QuestionItem | null>(null);
  const [createRequest, setCreateRequest] = useState<CreateQuestionRequest | null>(null);
  const [bulkImportOpen, setBulkImportOpen] = useState(mode === 'import');

  const [playlists, setPlaylists] = useState<ClassroomSessionSummary[]>([]);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [viewingPlaylistId, setViewingPlaylistId] = useState<string | null>(null);
  const [loadingPlaylists, setLoadingPlaylists] = useState(false);
  const [playlistsError, setPlaylistsError] = useState<string | null>(null);
  const [savingStages, setSavingStages] = useState(false);
  const [activatingPlaylistId, setActivatingPlaylistId] = useState<string | null>(null);
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [renamingPlaylist, setRenamingPlaylist] = useState(false);

  const selectedStage = stages.find((stage) => stage.id === selectedStageId) ?? stages[0];
  const viewingPlaylist = useMemo(
    () =>
      playlists.find((item) => item.id === viewingPlaylistId) ??
      playlists.find((item) => item.id === activePlaylistId || item.isActive) ??
      playlists[0] ??
      null,
    [activePlaylistId, playlists, viewingPlaylistId],
  );
  const playlistStageIds = useMemo(
    () => (viewingPlaylist ? resolvePlaylistStageIdSet(viewingPlaylist, stages) : undefined),
    [stages, viewingPlaylist],
  );

  useEffect(() => {
    if (preselectedStageId) setSelectedStageId(preselectedStageId);
    setBulkImportOpen(mode === 'import');
  }, [mode, preselectedStageId]);

  const loadPlaylists = useCallback(async () => {
    setLoadingPlaylists(true);
    try {
      const data = await fetchTeacherPlaylists();
      const items = data.items.length
        ? data.items
        : data.activeSession
          ? [data.activeSession]
          : [];
      setPlaylists(items);
      setActivePlaylistId(data.activeSessionId);
      setViewingPlaylistId((prev) =>
        prev && items.some((item) => item.id === prev) ? prev : data.activeSessionId,
      );
      setPlaylistsError(null);
    } catch (error) {
      setPlaylistsError(
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : 'Không thể tải danh sách playlist theo lớp.',
      );
    } finally {
      setLoadingPlaylists(false);
    }
  }, []);

  useEffect(() => {
    void loadPlaylists();
  }, [loadPlaylists]);

  function openCreateQuestion(initialType?: QuestionType) {
    setEditingQuestion(null);
    setCreateRequest({ initialType: initialType ?? null });
  }

  function openEditQuestion(question: QuestionItem) {
    setCreateRequest(null);
    setEditingQuestion(question);
  }

  function closeQuestion() {
    setEditingQuestion(null);
    setCreateRequest(null);
  }

  function closeImport() {
    setBulkImportOpen(false);
    if (mode === 'import') onOpenStageLibrary?.();
  }

  async function applyViewingStages(nextStageIds: string[]) {
    if (!viewingPlaylist || savingStages) return;
    const targetId = viewingPlaylist.id;
    const snapshot = playlists;
    setSavingStages(true);
    setPlaylists((prev) =>
      prev.map((item) =>
        item.id === targetId
          ? { ...item, usesCustomPlaylist: true, stageIds: nextStageIds }
          : item,
      ),
    );
    try {
      const result = await updateTeacherPlaylistStages(targetId, nextStageIds);
      setPlaylists((prev) =>
        prev.map((item) => (item.id === targetId ? result.session : item)),
      );
    } catch (error) {
      setPlaylists(snapshot);
      onNotify(
        'error',
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : 'Không thể cập nhật bộ ải của playlist.',
      );
    } finally {
      setSavingStages(false);
    }
  }

  function handleToggleStageInPlaylist(stageId: string) {
    if (!viewingPlaylist || savingStages) return;
    const currentIds = resolveOrderedPlaylistStageIds(viewingPlaylist, stages);
    const nextIds = toggleStageIdInPlaylist(currentIds, stageId, stages);
    void applyViewingStages(nextIds);
  }

  async function handleActivatePlaylist(sessionId: string) {
    if (activatingPlaylistId) return;
    setActivatingPlaylistId(sessionId);
    try {
      const result = await activateTeacherPlaylist(sessionId);
      setActivePlaylistId(result.activeSessionId);
      setViewingPlaylistId(result.activeSessionId);
      await loadPlaylists();
      onSessionChanged?.();
      onNotify(
        'success',
        `Đã kích hoạt playlist “${result.session.name}” lên web chính (/).`,
      );
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : 'Không thể kích hoạt playlist lên web chính.',
      );
    } finally {
      setActivatingPlaylistId(null);
    }
  }

  async function handleCreatePlaylist(input: {
    name: string;
    gradeLabel: string | null;
    stageIds: string[];
    activate: boolean;
  }): Promise<boolean> {
    if (creatingPlaylist) return false;
    setCreatingPlaylist(true);
    try {
      const result = await createTeacherPlaylist(input);
      await loadPlaylists();
      setViewingPlaylistId(result.sessionId);
      if (input.activate) {
        setActivePlaylistId(result.sessionId);
        onSessionChanged?.();
      }
      onNotify(
        'success',
        input.activate
          ? `Đã tạo và kích hoạt playlist “${result.sessionName}” lên web chính (/).`
          : `Đã tạo playlist “${result.sessionName}”. Hãy tick chọn các ải bên dưới.`,
      );
      return true;
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : 'Không thể tạo playlist lớp mới.',
      );
      return false;
    } finally {
      setCreatingPlaylist(false);
    }
  }

  async function handleRenamePlaylist(sessionId: string, name: string): Promise<boolean> {
    if (renamingPlaylist) return false;
    setRenamingPlaylist(true);
    try {
      const updated = await renameTeacherPlaylist(sessionId, name);
      setPlaylists((prev) =>
        prev.map((item) => (item.id === sessionId ? updated : item)),
      );
      if (updated.isActive) onSessionChanged?.();
      onNotify('success', `Đã đổi tên playlist thành “${updated.name}”.`);
      return true;
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : 'Không thể đổi tên playlist.',
      );
      return false;
    } finally {
      setRenamingPlaylist(false);
    }
  }

  return (
    <div className="space-y-5">
      <ClassPlaylistsBar
        playlists={playlists}
        stages={stages}
        activePlaylistId={activePlaylistId}
        viewingPlaylistId={viewingPlaylist?.id ?? null}
        loading={loadingPlaylists}
        error={playlistsError}
        savingStages={savingStages}
        activatingPlaylistId={activatingPlaylistId}
        creatingPlaylist={creatingPlaylist}
        renamingPlaylist={renamingPlaylist}
        onRefresh={() => void loadPlaylists()}
        onSelectPlaylist={setViewingPlaylistId}
        onActivatePlaylist={(sessionId) => void handleActivatePlaylist(sessionId)}
        onCreatePlaylist={handleCreatePlaylist}
        onRenamePlaylist={handleRenamePlaylist}
        onReplaceViewingStages={(nextIds) => void applyViewingStages(nextIds)}
      />

      <StageQuestionManager
        onRefreshStages={onRefreshStages}
        onNotify={onNotify}
        stages={stages}
        isLoadingStages={isLoadingStages}
        selectedStage={selectedStage}
        viewingPlaylist={viewingPlaylist}
        playlistStageIds={playlistStageIds}
        savingPlaylistStages={savingStages}
        onToggleStageInPlaylist={handleToggleStageInPlaylist}
        onSelectStage={setSelectedStageId}
        onAddQuestion={openCreateQuestion}
        onEditQuestion={openEditQuestion}
        onImport={() => {
          onRequestImportForStage?.(selectedStage?.id);
          setBulkImportOpen(true);
        }}
        onRequestAiGenerate={onRequestAiGenerate}
      />

      {selectedStage && (createRequest || editingQuestion) && (
        <QuestionEditorDrawer
          key={
            editingQuestion
              ? `edit-${editingQuestion.id}`
              : `new-${selectedStage.id}-${createRequest?.initialType ?? 'chooser'}`
          }
          onRefreshStages={onRefreshStages}
          onNotify={onNotify}
          stage={selectedStage}
          question={editingQuestion}
          initialType={createRequest?.initialType ?? null}
          onClose={closeQuestion}
        />
      )}

      {bulkImportOpen && (
        <BulkQuestionImportModal
          onRefreshStages={onRefreshStages}
          onNotify={onNotify}
          stages={stages}
          selectedStageId={selectedStage?.id}
          onClose={closeImport}
          onImported={(stageId) => {
            setSelectedStageId(stageId);
            closeImport();
          }}
        />
      )}
    </div>
  );
}
