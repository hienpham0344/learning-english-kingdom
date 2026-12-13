'use client';

import { useEffect, useState } from 'react';
import type { QuestionItem } from '@/types/kingdom';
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
  const [creatingQuestion, setCreatingQuestion] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(mode === 'import');
  const selectedStage = stages.find((stage) => stage.id === selectedStageId) ?? stages[0];

  useEffect(() => {
    if (preselectedStageId) setSelectedStageId(preselectedStageId);
    setBulkImportOpen(mode === 'import');
  }, [mode, preselectedStageId]);

  function closeQuestion() {
    setEditingQuestion(null);
    setCreatingQuestion(false);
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
        onAddQuestion={() => setCreatingQuestion(true)}
        onEditQuestion={setEditingQuestion}
        onImport={() => {
          onRequestImportForStage?.(selectedStage?.id);
          setBulkImportOpen(true);
        }}
        onRequestAiGenerate={onRequestAiGenerate}
      />
      {selectedStage && (creatingQuestion || editingQuestion) && (
        <QuestionEditorDrawer
          {...actions}
          stage={selectedStage}
          question={editingQuestion}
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
