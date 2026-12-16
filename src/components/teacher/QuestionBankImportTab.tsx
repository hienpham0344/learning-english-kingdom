'use client';

import { useEffect, useState } from 'react';
import type { QuestionItem, QuestionType } from '@/types/kingdom';
import type { QuestionBankActions, TeacherStageWithQuestions } from './types';
import { StageQuestionManager } from './questions/StageQuestionManager';
import { QuestionEditorDrawer } from './questions/QuestionEditorDrawer';
import { BulkQuestionImportModal } from './questions/BulkQuestionImportModal';

interface QuestionBankImportTabProps extends QuestionBankActions {
  mode?: 'library' | 'import';
  stages: TeacherStageWithQuestions[];
  isLoadingStages: boolean;
  preselectedStageId?: string | null;
  onRequestImportForStage?: (stageId?: string) => void;
  onRequestAiGenerate?: () => void;
  onOpenStageLibrary?: () => void;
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
  ...actions
}: QuestionBankImportTabProps) {
  const [selectedStageId, setSelectedStageId] = useState(preselectedStageId);
  const [editingQuestion, setEditingQuestion] = useState<QuestionItem | null>(null);
  const [createRequest, setCreateRequest] = useState<CreateQuestionRequest | null>(null);
  const [bulkImportOpen, setBulkImportOpen] = useState(mode === 'import');
  const selectedStage = stages.find((stage) => stage.id === selectedStageId) ?? stages[0];

  useEffect(() => {
    if (preselectedStageId) setSelectedStageId(preselectedStageId);
    setBulkImportOpen(mode === 'import');
  }, [mode, preselectedStageId]);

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

  return (
    <>
      <StageQuestionManager
        {...actions}
        stages={stages}
        isLoadingStages={isLoadingStages}
        selectedStage={selectedStage}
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
          {...actions}
          stage={selectedStage}
          question={editingQuestion}
          initialType={createRequest?.initialType ?? null}
          onClose={closeQuestion}
        />
      )}
      {bulkImportOpen && (
        <BulkQuestionImportModal
          {...actions}
          stages={stages}
          selectedStageId={selectedStage?.id}
          onClose={closeImport}
          onImported={(stageId) => {
            setSelectedStageId(stageId);
            closeImport();
          }}
        />
      )}
    </>
  );
}
