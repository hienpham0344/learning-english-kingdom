'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { MONSTER_SPRITE_LIST } from '@/lib/constants';
import { parseImportedQuestions } from '@/lib/import-parser';
import { normalizeEnglishAnswer } from '@/lib/ranking';
import type {
  ImportQuestionsRequest,
  MonsterSpriteId,
  QuestionItem,
  QuestionType,
} from '@/types/kingdom';
import {
  SEEDED_CORE_STAGE_IDS,
  TEACHER_UI,
  getFallbackMonsterSpriteUrl,
  getQuestionTypeBadgeStyle,
  getQuestionTypeLabelVi,
  getWorldMonsterSpriteUrl,
  parseApiError,
  type ImportQuestionsResponse,
  type TeacherStageWithQuestions,
} from '@/components/teacher/types';

const SAMPLE_EXCEL_TSV = [
  'calculator\tmáy tính bỏ túi',
  'compass\tcom-pa vẽ hình tròn',
  'school uniform\tđồng phục học sinh',
  'boarding school\ttrường nội trú',
  'friendly and creative\tthân thiện và sáng tạo',
].join('\n');

const SAMPLE_WORD_MCQ = [
  'Câu 1: Duy usually ______ to school with his best friend.',
  'A. walk',
  'B. walks',
  'C. walking',
  'D. to walk',
  'Đáp án: B',
  'Giải thích: Chủ ngữ số ít "Duy" đi với "usually" (Hiện tại đơn) nên động từ thêm -s.',
  '',
  'Câu 2: Listen! Someone ______ at the classroom door.',
  'A. knocks',
  'B. knock',
  'C. is knocking',
  'D. knocked',
  'Đáp án: C',
  'Giải thích: Có từ cảm thán "Listen!" chỉ hành động đang xảy ra → dùng Hiện tại tiếp diễn.',
].join('\n');

export function MonsterSpriteThumb({
  spriteId,
  alt,
  sizeClass = 'h-11 w-11',
}: {
  spriteId: string;
  alt: string;
  sizeClass?: string;
}) {
  const [fallback, setFallback] = useState<boolean>(false);

  useEffect(() => {
    setFallback(false);
  }, [spriteId]);

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-lg border border-[#E6E3DA] bg-[#F6F5F0] p-1.5 ${sizeClass}`}
    >
      <img
        src={
          fallback
            ? getFallbackMonsterSpriteUrl(spriteId)
            : getWorldMonsterSpriteUrl(spriteId)
        }
        alt={alt}
        onError={() => {
          if (!fallback) setFallback(true);
        }}
        className="h-full w-full object-contain [image-rendering:pixelated]"
      />
    </div>
  );
}

export function QuestionDetails({
  question,
  index,
  onDelete,
  isDeleting = false,
}: {
  question: QuestionItem;
  index: number;
  onDelete?: () => void;
  isDeleting?: boolean;
}) {
  const normalizedCorrect = normalizeEnglishAnswer(question.correctAnswer);

  return (
    <div className="py-4 first:pt-2 last:pb-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[12px] font-semibold text-[#78736A]">
              Câu {String(index + 1).padStart(2, '0')}
            </span>
            <span
              className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium ${getQuestionTypeBadgeStyle(
                question.questionType,
              )}`}
            >
              {getQuestionTypeLabelVi(question.questionType)}
            </span>
            <span className="text-[11.5px] text-[#8A857B]">
              {question.points} điểm
            </span>
          </div>

          <p className="mt-1.5 text-[14.5px] font-medium leading-relaxed text-[#18181B]">
            {question.prompt}
          </p>
        </div>

        {onDelete ? (
          <button
            type="button"
            disabled={isDeleting}
            onClick={onDelete}
            title="Xóa câu hỏi này"
            className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 text-[12px] font-medium text-[#8A857B] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {isDeleting ? 'Đang xóa…' : 'Xóa'}
            </span>
          </button>
        ) : null}
      </div>

      {question.questionType === 'multiple_choice' &&
      Array.isArray(question.options) &&
      question.options.length > 0 ? (
        <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
          {question.options.map((opt, optIdx) => {
            const letter = String.fromCharCode(65 + optIdx);
            const isCorrect = normalizeEnglishAnswer(opt) === normalizedCorrect;
            return (
              <div
                key={`${question.id}-opt-${optIdx}`}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-[13px] ${
                  isCorrect
                    ? 'border-[#A7F3D0] bg-[#ECFDF5] font-semibold text-[#065F46]'
                    : 'border-[#ECE9E1] bg-[#FAF9F5] text-[#3F3F46]'
                }`}
              >
                <span className="min-w-0 truncate">
                  <span className="mr-1.5 font-mono text-[12px] opacity-75">
                    {letter}.
                  </span>
                  {opt}
                </span>
                {isCorrect ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-[#71717A]">Đáp án chuẩn:</span>
          <span className="inline-flex items-center gap-1 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 font-semibold text-[#065F46]">
            <Check className="h-3.5 w-3.5 text-[#059669]" />
            {question.correctAnswer}
          </span>
        </div>
      )}

      {question.explanationVi ? (
        <p className="mt-2 text-[12.5px] leading-relaxed text-[#6B675E]">
          <span className="font-semibold text-[#52504A]">Giải thích:</span>{' '}
          {question.explanationVi}
        </p>
      ) : null}
    </div>
  );
}

interface QuestionBankImportTabProps {
  mode?: 'library' | 'import';
  stages: TeacherStageWithQuestions[];
  isLoadingStages: boolean;
  preselectedStageId?: string | null;
  onRefreshStages: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onRequestImportForStage?: (stageId?: string) => void;
  onRequestAiGenerate?: () => void;
  onOpenStageLibrary?: () => void;
}

export function QuestionBankImportTab({
  mode = 'library',
  stages,
  isLoadingStages,
  preselectedStageId = null,
  onRefreshStages,
  onNotify,
  onRequestImportForStage,
  onRequestAiGenerate,
  onOpenStageLibrary,
}: QuestionBankImportTabProps) {
  const [targetMode, setTargetMode] = useState<'existing' | 'new'>('existing');
  const [selectedStageId, setSelectedStageId] = useState<string>(
    preselectedStageId || stages[0]?.id || '',
  );
  const [newStageTitle, setNewStageTitle] = useState<string>('');
  const [newMonsterName, setNewMonsterName] = useState<string>(
    'Người Đá Phấn Trắng',
  );
  const [newMonsterSprite, setNewMonsterSprite] =
    useState<MonsterSpriteId>('chalk-golem');
  const [rawText, setRawText] = useState<string>('');
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [lastImportResult, setLastImportResult] =
    useState<ImportQuestionsResponse | null>(null);

  const [expandedStageId, setExpandedStageId] = useState<string | null>(null);
  const [busyStageId, setBusyStageId] = useState<string | null>(null);
  const [confirmDeleteStageId, setConfirmDeleteStageId] = useState<
    string | null
  >(null);
  const [busyQuestionId, setBusyQuestionId] = useState<string | null>(null);
  const [questionSearch, setQuestionSearch] = useState<string>('');
  const [questionTypeFilter, setQuestionTypeFilter] = useState<
    'all' | QuestionType
  >('all');

  const [addingForStageId, setAddingForStageId] = useState<string | null>(null);
  const [manualType, setManualType] =
    useState<QuestionType>('multiple_choice');
  const [manualPrompt, setManualPrompt] = useState<string>('');
  const [manualOptA, setManualOptA] = useState<string>('');
  const [manualOptB, setManualOptB] = useState<string>('');
  const [manualOptC, setManualOptC] = useState<string>('');
  const [manualOptD, setManualOptD] = useState<string>('');
  const [manualCorrect, setManualCorrect] = useState<string>('');
  const [manualExplanation, setManualExplanation] = useState<string>('');
  const [manualTts, setManualTts] = useState<string>('');
  const [manualPoints, setManualPoints] = useState<number>(100);
  const [isAddingManual, setIsAddingManual] = useState<boolean>(false);

  useEffect(() => {
    if (preselectedStageId) {
      setTargetMode('existing');
      setSelectedStageId(preselectedStageId);
      return;
    }
    if (!selectedStageId && stages.length > 0) {
      setSelectedStageId(stages[0].id);
    }
  }, [preselectedStageId, selectedStageId, stages]);

  const previewQuestions = useMemo(
    () => parseImportedQuestions(rawText),
    [rawText],
  );

  const totalQuestions = useMemo(
    () =>
      stages.reduce(
        (sum, st) => sum + (st.questions?.length ?? st.questionCount ?? 0),
        0,
      ),
    [stages],
  );

  const openStagesCount = useMemo(
    () => stages.filter((st) => st.isPublished).length,
    [stages],
  );

  const handleImportSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!rawText.trim()) {
      onNotify('error', 'Vui lòng dán nội dung câu hỏi từ Word hoặc Excel.');
      return;
    }

    if (targetMode === 'existing' && !selectedStageId) {
      onNotify('error', 'Vui lòng chọn ải đích để thêm câu hỏi.');
      return;
    }

    if (targetMode === 'new' && !newStageTitle.trim()) {
      onNotify('error', 'Vui lòng đặt tên cho ải mới.');
      return;
    }

    setIsImporting(true);
    try {
      const payload: ImportQuestionsRequest =
        targetMode === 'existing'
          ? {
              stageId: selectedStageId,
              rawText: rawText.trim(),
            }
          : {
              newStageTitle: newStageTitle.trim(),
              monsterName: newMonsterName.trim() || 'Thủ Lĩnh Đề Kiểm Tra',
              monsterSprite: newMonsterSprite,
              rawText: rawText.trim(),
            };

      const res = await fetch('/api/teacher/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const msg = await parseApiError(
          res,
          'Không nhận diện được câu hỏi hợp lệ. Vui lòng xem mẫu định dạng bên phải.',
        );
        onNotify('error', msg);
        return;
      }

      const result = (await res.json()) as ImportQuestionsResponse;
      setLastImportResult(result);
      setRawText('');
      if (targetMode === 'new') {
        setNewStageTitle('');
      }
      await onRefreshStages();
      onNotify(
        'success',
        `Đã lưu thành công ${result.importedCount} câu hỏi vào ngân hàng đề.`,
      );
    } catch {
      onNotify('error', 'Lỗi kết nối khi nạp đề từ Word / Excel.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleTogglePublish = async (stage: TeacherStageWithQuestions) => {
    setBusyStageId(stage.id);
    try {
      const nextPublished = !stage.isPublished;
      const res = await fetch('/api/teacher/stages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle_publish',
          stageId: stage.id,
          isPublished: nextPublished,
        }),
      });

      if (!res.ok) {
        const msg = await parseApiError(
          res,
          'Không thể thay đổi trạng thái hiển thị của ải.',
        );
        onNotify('error', msg);
        return;
      }

      await onRefreshStages();
      onNotify(
        'success',
        nextPublished
          ? `Đã mở ải “${stage.title}” cho học sinh.`
          : `Đã tạm ẩn ải “${stage.title}” khỏi bản đồ.`,
      );
    } catch {
      onNotify('error', 'Lỗi kết nối khi cập nhật trạng thái ải.');
    } finally {
      setBusyStageId(null);
    }
  };

  const handleDeleteStage = async (stage: TeacherStageWithQuestions) => {
    setBusyStageId(stage.id);
    try {
      const res = await fetch(
        `/api/teacher/stages?stageId=${encodeURIComponent(stage.id)}`,
        {
          method: 'DELETE',
        },
      );

      if (!res.ok) {
        const msg = await parseApiError(
          res,
          'Không thể xóa ải này (các ải cốt lõi mặc định được bảo vệ).',
        );
        onNotify('error', msg);
        setConfirmDeleteStageId(null);
        return;
      }

      setConfirmDeleteStageId(null);
      if (expandedStageId === stage.id) {
        setExpandedStageId(null);
      }
      await onRefreshStages();
      onNotify('success', `Đã xóa ải “${stage.title}” khỏi ngân hàng đề.`);
    } catch {
      onNotify('error', 'Lỗi kết nối khi xóa ải.');
    } finally {
      setBusyStageId(null);
    }
  };

  const handleAddManualQuestion = async (
    event: React.FormEvent,
    stageId: string,
  ) => {
    event.preventDefault();
    if (!manualPrompt.trim() || !manualCorrect.trim()) {
      onNotify('error', 'Vui lòng nhập nội dung câu hỏi và đáp án đúng.');
      return;
    }

    let options: string[] | null = null;
    if (manualType === 'multiple_choice') {
      options = [manualOptA, manualOptB, manualOptC, manualOptD]
        .map((s) => s.trim())
        .filter(Boolean);
      if (options.length < 2) {
        onNotify('error', 'Câu trắc nghiệm cần tối thiểu 2 phương án lựa chọn.');
        return;
      }
    }

    const questionPayload = {
      questionType: manualType,
      prompt: manualPrompt.trim(),
      ttsText: manualTts.trim() || null,
      options,
      correctAnswer: manualCorrect.trim(),
      explanationVi:
        manualExplanation.trim() ||
        `Đáp án chính xác là "${manualCorrect.trim()}".`,
      points:
        Number.isFinite(manualPoints) && manualPoints > 0 ? manualPoints : 100,
    };

    setIsAddingManual(true);
    try {
      const res = await fetch('/api/teacher/stages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_question',
          stageId,
          question: questionPayload,
          ...questionPayload,
        }),
      });

      if (!res.ok) {
        const msg = await parseApiError(res, 'Không thể lưu câu hỏi mới.');
        onNotify('error', msg);
        return;
      }

      setManualPrompt('');
      setManualOptA('');
      setManualOptB('');
      setManualOptC('');
      setManualOptD('');
      setManualCorrect('');
      setManualExplanation('');
      setManualTts('');
      setAddingForStageId(null);
      setExpandedStageId(stageId);
      await onRefreshStages();
      onNotify('success', 'Đã thêm câu hỏi mới vào ải.');
    } catch {
      onNotify('error', 'Lỗi kết nối khi lưu câu hỏi.');
    } finally {
      setIsAddingManual(false);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    setBusyQuestionId(questionId);
    try {
      const res = await fetch('/api/teacher/stages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete_question',
          questionId,
        }),
      });

      if (!res.ok) {
        const msg = await parseApiError(res, 'Không thể xóa câu hỏi này.');
        onNotify('error', msg);
        return;
      }

      await onRefreshStages();
      onNotify('success', 'Đã xóa câu hỏi khỏi ải.');
    } catch {
      onNotify('error', 'Lỗi kết nối khi xóa câu hỏi.');
    } finally {
      setBusyQuestionId(null);
    }
  };

  if (mode === 'import') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 border-b border-[#E5E2DA] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7A756B]">
              Nhập liệu nhanh từ tài liệu giảng dạy
            </p>
            <h1 className="mt-1 font-heading text-[24px] font-bold tracking-tight text-[#18181B]">
              Nạp đề từ Word hoặc Excel
            </h1>
            <p className="mt-1 text-[13.5px] text-[#52525B]">
              Sao chép bảng 2 cột từ Excel hoặc đề trắc nghiệm từ Word. Hệ thống
              tự nhận diện câu hỏi ở khung bên phải trước khi lưu.
            </p>
          </div>

          {onOpenStageLibrary ? (
            <button
              type="button"
              onClick={onOpenStageLibrary}
              className={`${TEACHER_UI.btnSecondary} shrink-0 whitespace-nowrap`}
            >
              Xem danh sách ải ({stages.length})
            </button>
          ) : null}
        </div>

        {lastImportResult ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-[13.5px] text-[#065F46]">
            <span>
              Đã lưu <strong>{lastImportResult.importedCount} câu hỏi</strong>{' '}
              vào ngân hàng đề.
            </span>
            {onOpenStageLibrary ? (
              <button
                type="button"
                onClick={onOpenStageLibrary}
                className="cursor-pointer font-semibold underline underline-offset-2 hover:text-[#047857]"
              >
                Mở danh sách ải để kiểm tra →
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column: Import Form */}
          <form
            onSubmit={handleImportSubmit}
            className={`space-y-5 p-6 lg:col-span-7 ${TEACHER_UI.sheet}`}
          >
            <div>
              <span className={TEACHER_UI.label}>Đích lưu câu hỏi</span>
              <div className="inline-grid grid-cols-2 rounded-lg border border-[#DFDCD2] bg-[#F2F0E8] p-1">
                <button
                  type="button"
                  onClick={() => setTargetMode('existing')}
                  className={`cursor-pointer rounded-md px-3.5 py-1.5 text-[13px] ${
                    targetMode === 'existing'
                      ? 'bg-white font-semibold text-[#18181B] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'font-medium text-[#5C584F] hover:text-[#18181B]'
                  }`}
                >
                  Thêm vào ải có sẵn
                </button>
                <button
                  type="button"
                  onClick={() => setTargetMode('new')}
                  className={`cursor-pointer rounded-md px-3.5 py-1.5 text-[13px] ${
                    targetMode === 'new'
                      ? 'bg-white font-semibold text-[#18181B] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'font-medium text-[#5C584F] hover:text-[#18181B]'
                  }`}
                >
                  Tạo thành ải mới
                </button>
              </div>
            </div>

            {targetMode === 'existing' ? (
              <div>
                <label htmlFor="import-stage-select" className={TEACHER_UI.label}>
                  Chọn ải trong chương trình
                </label>
                <select
                  id="import-stage-select"
                  value={selectedStageId}
                  onChange={(e) => setSelectedStageId(e.target.value)}
                  className={TEACHER_UI.input}
                >
                  {stages.map((st, idx) => {
                    const directCount = st.questions?.length ?? 0;
                    const countLabel =
                      directCount === 0 && st.isRoyalArena
                        ? `tổng hợp ${st.questionCount || 12} câu`
                        : `${directCount || st.questionCount || 0} câu`;
                    return (
                      <option key={st.id} value={st.id}>
                        Ải {String(idx + 1).padStart(2, '0')}: {st.title} (
                        {countLabel})
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : (
              <div className="space-y-4 rounded-lg border border-[#ECE9E1] bg-[#FAF9F5] p-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="import-new-stage-title"
                      className={TEACHER_UI.label}
                    >
                      Tên ải mới
                    </label>
                    <input
                      id="import-new-stage-title"
                      type="text"
                      value={newStageTitle}
                      onChange={(e) => setNewStageTitle(e.target.value)}
                      placeholder="Ví dụ: Kiểm tra 15 phút Unit 4"
                      className={TEACHER_UI.input}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="import-new-monster-name"
                      className={TEACHER_UI.label}
                    >
                      Tên linh vật canh ải
                    </label>
                    <input
                      id="import-new-monster-name"
                      type="text"
                      value={newMonsterName}
                      onChange={(e) => setNewMonsterName(e.target.value)}
                      placeholder="Ví dụ: Pháp Sư Từ Vựng"
                      className={TEACHER_UI.input}
                    />
                  </div>
                </div>

                <div>
                  <span className={TEACHER_UI.label}>Chọn hình linh vật</span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {MONSTER_SPRITE_LIST.map((m) => {
                      const selected = newMonsterSprite === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setNewMonsterSprite(m.id);
                            if (
                              !newMonsterName.trim() ||
                              MONSTER_SPRITE_LIST.some(
                                (item) => item.nameVi === newMonsterName,
                              )
                            ) {
                              setNewMonsterName(m.nameVi);
                            }
                          }}
                          className={`flex min-h-[62px] cursor-pointer items-center gap-2.5 rounded-lg border p-2 text-left transition-colors ${
                            selected
                              ? 'border-[#18181B] bg-white ring-1 ring-[#18181B]'
                              : 'border-[#E2DFD7] bg-white hover:border-[#BDB8AA]'
                          }`}
                        >
                          <MonsterSpriteThumb
                            spriteId={m.id}
                            alt={m.nameVi}
                            sizeClass="h-10 w-10"
                          />
                          <span className="line-clamp-2 text-[12px] font-medium leading-snug text-[#18181B]">
                            {m.nameVi}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="import-raw-textarea" className="text-[13px] font-semibold text-[#27272A]">
                  Nội dung câu hỏi dán từ máy tính
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRawText(SAMPLE_EXCEL_TSV)}
                    className={TEACHER_UI.btnSmallSecondary}
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[#047857]" />
                    <span>Chèn mẫu Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRawText(SAMPLE_WORD_MCQ)}
                    className={TEACHER_UI.btnSmallSecondary}
                  >
                    <FileText className="h-3.5 w-3.5 text-[#1D4ED8]" />
                    <span>Chèn mẫu Word</span>
                  </button>
                  {rawText ? (
                    <button
                      type="button"
                      onClick={() => setRawText('')}
                      className="cursor-pointer px-2 text-[12px] font-medium text-[#71717A] hover:text-[#18181B]"
                    >
                      Xóa trắng
                    </button>
                  ) : null}
                </div>
              </div>

              <textarea
                id="import-raw-textarea"
                rows={11}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Dán 2 cột Từ tiếng Anh — Nghĩa tiếng Việt từ Excel, hoặc các câu trắc nghiệm A/B/C/D kèm dòng 'Đáp án: ...' từ Word vào đây…"
                className={`${TEACHER_UI.input} font-mono text-[13px] leading-relaxed`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEAE3] pt-4">
              <span className="text-[12.5px] text-[#6B675E]">
                {previewQuestions.length > 0
                  ? `Sẵn sàng nạp ${previewQuestions.length} câu hỏi hợp lệ.`
                  : 'Dán nội dung để kiểm tra số câu nhận diện được.'}
              </span>
              <button
                type="submit"
                disabled={isImporting || !rawText.trim()}
                className={TEACHER_UI.btnPrimary}
              >
                {isImporting
                  ? 'Đang lưu vào ngân hàng đề…'
                  : previewQuestions.length > 0
                    ? `Lưu ${previewQuestions.length} câu vào ải`
                    : 'Lưu câu hỏi vào ải'}
              </button>
            </div>
          </form>

          {/* Right Column: Live Parsed Preview / Format Guide */}
          <aside className={`p-6 lg:col-span-5 ${TEACHER_UI.sheet}`}>
            {rawText.trim() ? (
              <div>
                <div className="flex items-center justify-between gap-2 border-b border-[#ECEAE3] pb-3">
                  <h2 className="font-heading text-[16px] font-bold text-[#18181B]">
                    Xem trước kết quả nhận diện
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                      previewQuestions.length > 0
                        ? 'bg-[#ECFDF5] text-[#065F46]'
                        : 'bg-[#FEF2F2] text-[#991B1B]'
                    }`}
                  >
                    {previewQuestions.length} câu
                  </span>
                </div>

                {previewQuestions.length === 0 ? (
                  <p className="mt-4 text-[13px] leading-relaxed text-[#71717A]">
                    Chưa nhận diện được cấu trúc câu hỏi. Thầy/Cô hãy đảm bảo
                    mỗi dòng Excel có 2 cột ngăn cách bằng phím Tab hoặc dấu{' '}
                    <code>-</code>, hoặc câu Word có dòng{' '}
                    <code>Đáp án: A</code>.
                  </p>
                ) : (
                  <div className="mt-3 max-h-[460px] divide-y divide-[#ECEAE3] overflow-y-auto pr-1">
                    {previewQuestions.map((item, idx) => (
                      <div key={`preview-${idx}`} className="py-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11.5px] font-semibold text-[#78736A]">
                            Câu {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10.5px] font-medium ${getQuestionTypeBadgeStyle(
                              item.questionType,
                            )}`}
                          >
                            {getQuestionTypeLabelVi(item.questionType)}
                          </span>
                        </div>
                        <p className="mt-1 text-[13.5px] font-medium text-[#18181B]">
                          {item.prompt}
                        </p>
                        <p className="mt-1 text-[12.5px] text-[#047857]">
                          Đáp án: <strong>{item.correctAnswer}</strong>
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="border-b border-[#ECEAE3] pb-3">
                  <h2 className="font-heading text-[16px] font-bold text-[#18181B]">
                    Hướng dẫn 2 định dạng hỗ trợ
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-[#6B675E]">
                    Không cần chỉnh sửa phức tạp — chỉ cần bôi đen và dán.
                  </p>
                </div>

                <div className="rounded-lg border border-[#ECE9E1] bg-[#FAF9F5] p-3.5">
                  <p className="text-[12.5px] font-semibold text-[#18181B]">
                    1. Bảng từ vựng 2 cột từ Excel / Google Sheets
                  </p>
                  <p className="mt-1 text-[12px] text-[#6B675E]">
                    Cột 1 là từ/cụm từ Tiếng Anh, cột 2 là nghĩa Tiếng Việt (tự
                    động chuyển thành bài ghép chữ hoặc sắp xếp câu):
                  </p>
                  <pre className="mt-2 overflow-x-auto rounded border border-[#E5E2DA] bg-white p-2.5 font-mono text-[11.5px] leading-relaxed text-[#27272A]">
                    {`calculator    máy tính bỏ túi\ncompass       com-pa vẽ hình`}
                  </pre>
                </div>

                <div className="rounded-lg border border-[#ECE9E1] bg-[#FAF9F5] p-3.5">
                  <p className="text-[12.5px] font-semibold text-[#18181B]">
                    2. Đề trắc nghiệm từ Microsoft Word
                  </p>
                  <p className="mt-1 text-[12px] text-[#6B675E]">
                    Gồm câu dẫn, các phương án A/B/C/D và dòng chỉ định đáp án:
                  </p>
                  <pre className="mt-2 overflow-x-auto rounded border border-[#E5E2DA] bg-white p-2.5 font-mono text-[11.5px] leading-relaxed text-[#27272A]">
                    {`Câu 1: She ______ to school every day.\nA. go   B. goes   C. going   D. went\nĐáp án: B`}
                  </pre>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    );
  }

  /* Default mode === 'library': Stage & Question Bank Ledger */
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E2DA] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7A756B]">
            Chương trình Tiếng Anh Lớp 6 · Global Success
          </p>
          <h1 className="mt-1 font-heading text-[24px] font-bold tracking-tight text-[#18181B]">
            Danh sách ải &amp; Ngân hàng đề
          </h1>
          <p className="mt-1 text-[13.5px] text-[#52525B]">
            Hiện có <strong>{stages.length} ải</strong> ({openStagesCount} ải
            đang mở trên bản đồ học sinh) với tổng cộng{' '}
            <strong>{totalQuestions} câu hỏi</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onRefreshStages()}
            disabled={isLoadingStages}
            title="Làm mới dữ liệu"
            className={TEACHER_UI.btnSecondary}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoadingStages ? 'animate-spin' : ''}`}
            />
            <span>Làm mới</span>
          </button>

          {onRequestImportForStage ? (
            <button
              type="button"
              onClick={() => onRequestImportForStage()}
              className={TEACHER_UI.btnSecondary}
            >
              <FileSpreadsheet className="h-4 w-4 text-[#047857]" />
              <span>Nạp Word / Excel</span>
            </button>
          ) : null}

          {onRequestAiGenerate ? (
            <button
              type="button"
              onClick={onRequestAiGenerate}
              className={TEACHER_UI.btnPrimary}
            >
              <Plus className="h-4 w-4" />
              <span>Soạn ải mới</span>
            </button>
          ) : null}
        </div>
      </div>

      {isLoadingStages && stages.length === 0 ? (
        <div className={`divide-y divide-[#ECEAE3] ${TEACHER_UI.sheet}`}>
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="flex items-center gap-4 p-5">
              <div className="h-11 w-11 animate-pulse rounded-lg bg-[#F0EEE7]" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-56 animate-pulse rounded bg-[#ECE9E0]" />
                <div className="h-3 w-36 animate-pulse rounded bg-[#F3F1EA]" />
              </div>
            </div>
          ))}
        </div>
      ) : stages.length === 0 ? (
        <div className={`p-10 text-center ${TEACHER_UI.sheet}`}>
          <p className="text-[15px] font-semibold text-[#18181B]">
            Chưa có ải nào trong ngân hàng đề
          </p>
          <p className="mt-1 text-[13.5px] text-[#6B675E]">
            Thầy/Cô có thể nạp đề từ Word / Excel hoặc tạo ải mới theo chủ đề.
          </p>
        </div>
      ) : (
        <div className={`divide-y divide-[#ECEAE3] ${TEACHER_UI.sheet}`}>
          {stages.map((stage, idx) => {
            const questions = stage.questions ?? [];
            const qCount = questions.length || stage.questionCount || 0;
            const isExpanded = expandedStageId === stage.id;
            const isAddingHere = addingForStageId === stage.id;
            const isBusy = busyStageId === stage.id;
            const isCore = SEEDED_CORE_STAGE_IDS.has(stage.id);

            const filteredQuestions = questions.filter((q) => {
              if (
                questionTypeFilter !== 'all' &&
                q.questionType !== questionTypeFilter
              ) {
                return false;
              }
              if (!questionSearch.trim()) return true;
              const needle = questionSearch.trim().toLowerCase();
              return (
                q.prompt.toLowerCase().includes(needle) ||
                q.correctAnswer.toLowerCase().includes(needle) ||
                (q.explanationVi || '').toLowerCase().includes(needle)
              );
            });

            return (
              <div key={stage.id} className="transition-colors">
                {/* Stage Summary Row */}
                <div className="flex flex-col gap-3.5 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="hidden w-6 shrink-0 font-mono text-[12px] font-semibold text-[#8A857B] sm:inline-block">
                      {String(idx + 1).padStart(2, '0')}
                    </span>

                    <MonsterSpriteThumb
                      spriteId={stage.monsterSprite}
                      alt={stage.monsterName}
                    />

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedStageId(isExpanded ? null : stage.id);
                            setQuestionSearch('');
                            setQuestionTypeFilter('all');
                          }}
                          className="cursor-pointer text-left font-heading text-[15.5px] font-bold text-[#18181B] hover:text-[#1D4ED8]"
                        >
                          {stage.title}
                        </button>

                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            stage.isPublished
                              ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                              : 'border-[#E4E4E7] bg-[#F4F4F5] text-[#52525B]'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              stage.isPublished
                                ? 'bg-[#10B981]'
                                : 'bg-[#A1A1AA]'
                            }`}
                          />
                          {stage.isPublished ? 'Đang mở' : 'Đang ẩn'}
                        </span>

                        {stage.isRoyalArena ? (
                          <span className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#92400E]">
                            Ải Chung Kết
                          </span>
                        ) : null}
                      </div>

                      <p className="mt-0.5 truncate text-[12.5px] text-[#6B675E]">
                        Linh vật:{' '}
                        <span className="font-medium text-[#3F3F46]">
                          {stage.monsterName}
                        </span>
                        {' · '}
                        <span className="font-semibold text-[#18181B]">
                          {questions.length === 0 && stage.isRoyalArena
                            ? `Tổng hợp ${stage.questionCount || 12} câu`
                            : `${qCount} câu hỏi`}
                        </span>
                        {!isCore ? ' · Giáo viên tạo' : ''}
                      </p>
                    </div>
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                    {onRequestImportForStage ? (
                      <button
                        type="button"
                        onClick={() => onRequestImportForStage(stage.id)}
                        className={TEACHER_UI.btnSmallSecondary}
                      >
                        <Plus className="h-3.5 w-3.5 text-[#71717A]" />
                        <span>Nạp đề</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => {
                        setAddingForStageId(isAddingHere ? null : stage.id);
                        if (!isExpanded) setExpandedStageId(stage.id);
                      }}
                      className={TEACHER_UI.btnSmallSecondary}
                    >
                      <Plus className="h-3.5 w-3.5 text-[#71717A]" />
                      <span>Thêm câu lẻ</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleTogglePublish(stage)}
                      className={TEACHER_UI.btnSmallSecondary}
                    >
                      {stage.isPublished ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5 text-[#71717A]" />
                          <span>Ẩn ải</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5 text-[#047857]" />
                          <span>Mở ải</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setExpandedStageId(isExpanded ? null : stage.id);
                        setQuestionSearch('');
                        setQuestionTypeFilter('all');
                      }}
                      className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border px-2.5 text-[12.5px] font-medium transition-colors ${
                        isExpanded
                          ? 'border-[#18181B] bg-[#18181B] text-white'
                          : 'border-[#DCD8CE] bg-white text-[#27272A] hover:bg-[#F6F5F0]'
                      }`}
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                      <span>Xem đề ({qCount})</span>
                    </button>

                    {!isCore ? (
                      confirmDeleteStageId === stage.id ? (
                        <div className="inline-flex items-center gap-1 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-0.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteStage(stage)}
                            className="h-7 cursor-pointer rounded bg-[#DC2626] px-2 text-[11.5px] font-semibold text-white hover:bg-[#B91C1C]"
                          >
                            Xác nhận xóa
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteStageId(null)}
                            className="h-7 cursor-pointer rounded px-2 text-[11.5px] font-medium text-[#52525B] hover:bg-white"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteStageId(stage.id)}
                          aria-label={`Xóa ải ${stage.title}`}
                          className={TEACHER_UI.btnDangerOutline}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )
                    ) : null}
                  </div>
                </div>

                {/* Inline Manual Single-Question Composer */}
                {isAddingHere ? (
                  <div className="border-t border-[#ECEAE3] bg-[#FAF9F5] px-5 py-5">
                    <form
                      onSubmit={(e) => void handleAddManualQuestion(e, stage.id)}
                      className="space-y-4 rounded-xl border border-[#E2DFD7] bg-white p-5"
                    >
                      <div className="flex items-center justify-between border-b border-[#ECEAE3] pb-3">
                        <h3 className="font-heading text-[15px] font-bold text-[#18181B]">
                          Thêm câu hỏi lẻ vào “{stage.title}”
                        </h3>
                        <button
                          type="button"
                          onClick={() => setAddingForStageId(null)}
                          className="cursor-pointer text-[12.5px] font-medium text-[#71717A] hover:text-[#18181B]"
                        >
                          Đóng
                        </button>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                          <label className={TEACHER_UI.label}>
                            Dạng câu hỏi
                          </label>
                          <select
                            value={manualType}
                            onChange={(e) =>
                              setManualType(e.target.value as QuestionType)
                            }
                            className={TEACHER_UI.input}
                          >
                            <option value="multiple_choice">
                              Trắc nghiệm 4 lựa chọn (A, B, C, D)
                            </option>
                            <option value="fill_blank">
                              Ghép thẻ chữ cái (Từ vựng)
                            </option>
                            <option value="word_order">
                              Sắp xếp từ thành câu hoàn chỉnh
                            </option>
                          </select>
                        </div>

                        <div>
                          <label className={TEACHER_UI.label}>Điểm thưởng</label>
                          <input
                            type="number"
                            min={50}
                            max={500}
                            step={10}
                            value={manualPoints}
                            onChange={(e) =>
                              setManualPoints(Number(e.target.value) || 100)
                            }
                            className={TEACHER_UI.input}
                          />
                        </div>
                      </div>

                      <div>
                        <label className={TEACHER_UI.label}>
                          Nội dung câu hỏi (Đề bài)
                        </label>
                        <input
                          type="text"
                          value={manualPrompt}
                          onChange={(e) => setManualPrompt(e.target.value)}
                          placeholder="Ví dụ: My brother ______ badminton every afternoon."
                          className={TEACHER_UI.input}
                        />
                      </div>

                      {manualType === 'multiple_choice' ? (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className={TEACHER_UI.label}>
                              Phương án A
                            </label>
                            <input
                              type="text"
                              value={manualOptA}
                              onChange={(e) => setManualOptA(e.target.value)}
                              placeholder="play"
                              className={TEACHER_UI.input}
                            />
                          </div>
                          <div>
                            <label className={TEACHER_UI.label}>
                              Phương án B
                            </label>
                            <input
                              type="text"
                              value={manualOptB}
                              onChange={(e) => setManualOptB(e.target.value)}
                              placeholder="plays"
                              className={TEACHER_UI.input}
                            />
                          </div>
                          <div>
                            <label className={TEACHER_UI.label}>
                              Phương án C
                            </label>
                            <input
                              type="text"
                              value={manualOptC}
                              onChange={(e) => setManualOptC(e.target.value)}
                              placeholder="playing"
                              className={TEACHER_UI.input}
                            />
                          </div>
                          <div>
                            <label className={TEACHER_UI.label}>
                              Phương án D
                            </label>
                            <input
                              type="text"
                              value={manualOptD}
                              onChange={(e) => setManualOptD(e.target.value)}
                              placeholder="played"
                              className={TEACHER_UI.input}
                            />
                          </div>
                        </div>
                      ) : null}

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className={TEACHER_UI.label}>
                            Đáp án đúng (nhập đúng từ/câu chuẩn)
                          </label>
                          <input
                            type="text"
                            value={manualCorrect}
                            onChange={(e) => setManualCorrect(e.target.value)}
                            placeholder="Ví dụ: plays"
                            className={TEACHER_UI.input}
                          />
                        </div>
                        <div>
                          <label className={TEACHER_UI.label}>
                            Câu đọc phát âm Tiếng Anh (tùy chọn)
                          </label>
                          <input
                            type="text"
                            value={manualTts}
                            onChange={(e) => setManualTts(e.target.value)}
                            placeholder="Để trống sẽ tự động suy từ đề bài"
                            className={TEACHER_UI.input}
                          />
                        </div>
                      </div>

                      <div>
                        <label className={TEACHER_UI.label}>
                          Lời giải thích Tiếng Việt cho học sinh
                        </label>
                        <input
                          type="text"
                          value={manualExplanation}
                          onChange={(e) =>
                            setManualExplanation(e.target.value)
                          }
                          placeholder="Ví dụ: Chủ ngữ số ít 'My brother' ở thì Hiện tại đơn nên động từ thêm -s."
                          className={TEACHER_UI.input}
                        />
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setAddingForStageId(null)}
                          className={TEACHER_UI.btnSecondary}
                        >
                          Hủy
                        </button>
                        <button
                          type="submit"
                          disabled={isAddingManual}
                          className={TEACHER_UI.btnPrimary}
                        >
                          {isAddingManual ? 'Đang lưu…' : 'Lưu câu hỏi'}
                        </button>
                      </div>
                    </form>
                  </div>
                ) : null}

                {/* Expanded Exam Sheet */}
                {isExpanded ? (
                  <div className="border-t border-[#ECEAE3] bg-[#FAF9F5] px-5 py-4 sm:px-7">
                    {questions.length > 4 ? (
                      <div className="mb-3 flex flex-col gap-2.5 border-b border-[#E6E3DA] pb-3.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="relative max-w-xs flex-1">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8A80]" />
                          <input
                            type="search"
                            value={questionSearch}
                            onChange={(e) => setQuestionSearch(e.target.value)}
                            placeholder="Tìm từ khóa trong ải này…"
                            className="h-8 w-full rounded-md border border-[#DCD8CE] bg-white pl-8 pr-3 text-[12.5px] text-[#18181B] placeholder:text-[#9A958B] focus:border-[#18181B] focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                          {(
                            [
                              ['all', 'Tất cả'],
                              ['multiple_choice', 'Trắc nghiệm'],
                              ['fill_blank', 'Từ vựng'],
                              ['word_order', 'Sắp xếp câu'],
                            ] as const
                          ).map(([val, label]) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => setQuestionTypeFilter(val)}
                              className={`cursor-pointer rounded-md px-2.5 py-1 text-[12px] font-medium ${
                                questionTypeFilter === val
                                  ? 'bg-[#18181B] text-white'
                                  : 'bg-white text-[#52525B] ring-1 ring-[#DFDCD2] hover:bg-[#F3F1EA]'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {filteredQuestions.length === 0 ? (
                      <p className="py-4 text-center text-[13px] text-[#6B675E]">
                        {questions.length === 0 && stage.isRoyalArena
                          ? `Ải Chung Kết tự động rút ngẫu nhiên ${stage.questionCount || 12} câu hỏi từ toàn bộ ngân hàng đề trong mỗi lượt thi đấu. Giáo viên cũng có thể nạp đề riêng vào ải này nếu muốn cố định đề.`
                          : questions.length === 0
                            ? 'Ải này chưa có câu hỏi nào.'
                            : 'Không có câu hỏi nào khớp bộ lọc.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E7E4DC]">
                        {filteredQuestions.map((q, qIdx) => (
                          <QuestionDetails
                            key={q.id}
                            question={q}
                            index={qIdx}
                            isDeleting={busyQuestionId === q.id}
                            onDelete={() => void handleDeleteQuestion(q.id)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
