'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ImportQuestionsRequest,
  MonsterSpriteId,
  QuestionItem,
  QuestionType,
} from '@/types/kingdom';
import { MONSTER_SPRITE_LIST, getMonsterSpriteUrl } from '@/lib/constants';
import {
  type ImportQuestionsResponse,
  SEEDED_CORE_STAGE_IDS,
  type TeacherStageWithQuestions,
  getQuestionTypeBadgeStyle,
  getQuestionTypeLabelVi,
  parseApiError,
} from '@/components/teacher/types';

const fieldClassName =
  'w-full rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none';
const labelClassName = 'mb-2 block text-sm font-medium text-slate-200';
const primaryButton =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-wait disabled:opacity-70';
const secondaryButton =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:cursor-wait disabled:opacity-70';
const deleteButton =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-rose-300 hover:bg-rose-500/10 disabled:cursor-wait disabled:opacity-70';

const SAMPLE_EXCEL_TSV = [
  'calculator\tmáy tính bỏ túi',
  'compass\tcom-pa vẽ hình tròn',
  'uniform\tđồng phục học sinh',
  'boarding school\ttrường nội trú',
  'wardrobe\ttủ quần áo',
  'confident\ttự tin',
].join('\n');

const SAMPLE_WORD_BLOCKS = `Câu 1: My brother ___ judo with his friends every Tuesday afternoon.
A. plays
B. does
C. has
D. studies
Đáp án: B

Câu 2: Look! The students ___ football in the school playground right now.
A. play
B. plays
C. are playing
D. is playing
Đáp án: C`;

interface QuestionBankImportTabProps {
  stages: TeacherStageWithQuestions[];
  isLoadingStages: boolean;
  onRefreshStages: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function QuestionBankImportTab({
  stages,
  isLoadingStages,
  onRefreshStages,
  onNotify,
}: QuestionBankImportTabProps) {
  const regularStages = useMemo(
    () => stages.filter((stage) => !stage.isRoyalArena),
    [stages],
  );

  // Paste Import State
  const [targetMode, setTargetMode] = useState<'existing' | 'new'>('existing');
  const [selectedStageId, setSelectedStageId] = useState<string>('');
  const [newStageTitle, setNewStageTitle] = useState<string>('');
  const [newMonsterName, setNewMonsterName] = useState<string>(
    'Quái Vật Đề Kiểm Tra',
  );
  const [newMonsterSprite, setNewMonsterSprite] =
    useState<MonsterSpriteId>('chalk-golem');
  const [rawText, setRawText] = useState<string>('');
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [lastImportResult, setLastImportResult] =
    useState<ImportQuestionsResponse | null>(null);

  // Stage & Question Manager State
  const [expandedStageId, setExpandedStageId] = useState<string | null>(null);
  const [busyStageId, setBusyStageId] = useState<string | null>(null);
  const [busyQuestionId, setBusyQuestionId] = useState<string | null>(null);
  const [confirmDeleteStageId, setConfirmDeleteStageId] = useState<
    string | null
  >(null);

  // Manual Question Form State (per expanded stage)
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
    if (!selectedStageId && regularStages.length > 0) {
      setSelectedStageId(regularStages[0].id);
    }
  }, [regularStages, selectedStageId]);

  const handleImportSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!rawText.trim()) {
      onNotify(
        'error',
        'Vui lòng dán từ vựng hoặc câu hỏi.',
      );
      return;
    }

    if (targetMode === 'existing' && !selectedStageId) {
      onNotify('error', 'Vui lòng chọn ải muốn nạp thêm câu hỏi.');
      return;
    }

    if (targetMode === 'new' && !newStageTitle.trim()) {
      onNotify('error', 'Vui lòng nhập tên ải mới.');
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
              monsterName: newMonsterName.trim() || 'Quái Vật Đề Kiểm Tra',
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
          'Không tìm thấy câu hỏi hợp lệ. Hãy kiểm tra định dạng mẫu.',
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
      setExpandedStageId(result.stageId);
      await onRefreshStages();
      onNotify(
        'success',
        `Đã nạp ${result.importedCount} câu hỏi.`,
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
          'Không thể cập nhật trạng thái ẩn/hiện của ải.',
        );
        onNotify('error', msg);
        return;
      }

      await onRefreshStages();
      onNotify(
        'success',
        nextPublished
          ? `Đã mở ải “${stage.title}” trên bản đồ.`
          : `Đã ẩn ải “${stage.title}” trên bản đồ.`,
      );
    } catch {
      onNotify('error', 'Lỗi kết nối khi thay đổi trạng thái ải.');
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
          'Không thể xóa ải này (các ải cốt lõi mặc định có thể được bảo vệ).',
        );
        onNotify('error', msg);
        return;
      }

      setConfirmDeleteStageId(null);
      if (expandedStageId === stage.id) {
        setExpandedStageId(null);
      }
      await onRefreshStages();
      onNotify('success', `Đã xóa ải "${stage.title}" khỏi kho đề.`);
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
      onNotify('error', 'Vui lòng nhập câu hỏi và đáp án đúng.');
      return;
    }

    let options: string[] | null = null;
    if (manualType === 'multiple_choice') {
      options = [manualOptA, manualOptB, manualOptC, manualOptD]
        .map((s) => s.trim())
        .filter(Boolean);
      if (options.length < 2) {
        onNotify(
          'error',
          'Câu trắc nghiệm cần ít nhất 2 phương án.',
        );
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
      points: Number.isFinite(manualPoints) && manualPoints > 0 ? manualPoints : 100,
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
      await onRefreshStages();
      onNotify('success', 'Đã thêm câu hỏi vào ải.');
    } catch {
      onNotify('error', 'Lỗi kết nối khi thêm câu hỏi thủ công.');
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

  const renderQuestionForm = (stage: TeacherStageWithQuestions) => (
    <form
      onSubmit={(e) => void handleAddManualQuestion(e, stage.id)}
      className="space-y-4 border-b border-slate-800 pb-5"
    >
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <div>
          <label htmlFor="manual-type" className={labelClassName}>Dạng câu hỏi</label>
          <select
            id="manual-type"
            value={manualType}
            onChange={(e) => setManualType(e.target.value as QuestionType)}
            className={fieldClassName}
          >
            <option value="multiple_choice">Trắc nghiệm 4 đáp án</option>
            <option value="fill_blank">Ghép thẻ chữ cái</option>
            <option value="word_order">Sắp xếp từ thành câu</option>
          </select>
        </div>
        <div>
          <label htmlFor="manual-points" className={labelClassName}>Điểm thưởng</label>
          <input
            id="manual-points"
            type="number"
            min={50}
            max={500}
            step={10}
            value={manualPoints}
            onChange={(e) => setManualPoints(Number(e.target.value) || 100)}
            className={fieldClassName}
          />
        </div>
      </div>

      <div>
        <label htmlFor="manual-prompt" className={labelClassName}>Nội dung câu hỏi</label>
        <input
          id="manual-prompt"
          type="text"
          value={manualPrompt}
          onChange={(e) => setManualPrompt(e.target.value)}
          placeholder={
            manualType === 'fill_blank'
              ? '“Máy tính bỏ túi” trong tiếng Anh là gì?'
              : manualType === 'word_order'
                ? 'Sắp xếp các từ sau thành câu hoàn chỉnh.'
                : 'She ___ to school by bike every day.'
          }
          className={fieldClassName}
        />
      </div>
      {manualType === 'multiple_choice' && (
        <fieldset>
          <legend className={labelClassName}>Phương án (ít nhất 2)</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              aria-label="Phương án A"
              value={manualOptA}
              onChange={(e) => setManualOptA(e.target.value)}
              placeholder="A. go"
              className={fieldClassName}
            />
            <input
              type="text"
              aria-label="Phương án B"
              value={manualOptB}
              onChange={(e) => setManualOptB(e.target.value)}
              placeholder="B. goes"
              className={fieldClassName}
            />
            <input
              type="text"
              aria-label="Phương án C"
              value={manualOptC}
              onChange={(e) => setManualOptC(e.target.value)}
              placeholder="C. going"
              className={fieldClassName}
            />
            <input
              type="text"
              aria-label="Phương án D"
              value={manualOptD}
              onChange={(e) => setManualOptD(e.target.value)}
              placeholder="D. is go"
              className={fieldClassName}
            />
          </div>
        </fieldset>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="manual-correct" className={labelClassName}>Đáp án đúng</label>
          <input
            id="manual-correct"
            type="text"
            value={manualCorrect}
            onChange={(e) => setManualCorrect(e.target.value)}
            placeholder={
              manualType === 'multiple_choice'
                ? 'Nhập nội dung đáp án, ví dụ goes'
                : manualType === 'fill_blank'
                  ? 'calculator'
                  : 'She goes to school every day'
            }
            className={fieldClassName}
          />
        </div>
        <div>
          <label htmlFor="manual-tts" className={labelClassName}>Câu đọc tiếng Anh (tùy chọn)</label>
          <input
            id="manual-tts"
            type="text"
            value={manualTts}
            onChange={(e) => setManualTts(e.target.value)}
            placeholder="She goes to school by bike every day."
            className={fieldClassName}
          />
        </div>
      </div>
      <div>
        <label htmlFor="manual-explanation" className={labelClassName}>
          Giải thích bằng tiếng Việt (tùy chọn)
        </label>
        <input
          id="manual-explanation"
          type="text"
          value={manualExplanation}
          onChange={(e) => setManualExplanation(e.target.value)}
          placeholder="Với chủ ngữ “she”, động từ “go” ở thì hiện tại đơn thêm “es”."
          className={fieldClassName}
        />
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => setAddingForStageId(null)} className={secondaryButton}>
          Hủy
        </button>
        <button type="submit" disabled={isAddingManual} className={primaryButton}>
          <Check className="h-4 w-4" />
          {isAddingManual ? 'Đang lưu…' : 'Lưu câu hỏi'}
        </button>
      </div>
    </form>
  );

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-800 bg-[#141b2b] p-5 sm:p-6">
        <h2 className="font-sans text-lg font-semibold">Nạp câu hỏi từ Word hoặc Excel</h2>
        <form onSubmit={handleImportSubmit} className="mt-5 space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Nơi lưu câu hỏi">
            <button
              type="button"
              aria-pressed={targetMode === 'existing'}
              onClick={() => setTargetMode('existing')}
              className={targetMode === 'existing' ? primaryButton : secondaryButton}
            >
              <BookOpen className="h-4 w-4" />
              Ải có sẵn
            </button>
            <button
              type="button"
              aria-pressed={targetMode === 'new'}
              onClick={() => setTargetMode('new')}
              className={targetMode === 'new' ? primaryButton : secondaryButton}
            >
              <Plus className="h-4 w-4" />
              Tạo ải mới
            </button>
          </div>

          {targetMode === 'existing' ? (
            <div>
              <label htmlFor="import-target-stage" className={labelClassName}>Chọn ải</label>
              <select
                id="import-target-stage"
                value={selectedStageId}
                onChange={(e) => setSelectedStageId(e.target.value)}
                className={fieldClassName}
              >
                {regularStages.map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.title} — {stage.monsterName} ({stage.questions.length} câu)
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label htmlFor="import-new-stage-title" className={labelClassName}>Tên ải mới</label>
                <input
                  id="import-new-stage-title"
                  type="text"
                  value={newStageTitle}
                  onChange={(e) => setNewStageTitle(e.target.value)}
                  placeholder="Ôn tập giữa kỳ 1"
                  className={fieldClassName}
                />
              </div>
              <div>
                <label htmlFor="import-new-monster-name" className={labelClassName}>Tên quái vật</label>
                <input
                  id="import-new-monster-name"
                  type="text"
                  value={newMonsterName}
                  onChange={(e) => setNewMonsterName(e.target.value)}
                  placeholder="Rồng Ngữ Pháp"
                  className={fieldClassName}
                />
              </div>
              <div>
                <label htmlFor="import-new-monster-sprite" className={labelClassName}>Hình quái vật</label>
                <select
                  id="import-new-monster-sprite"
                  value={newMonsterSprite}
                  onChange={(e) => setNewMonsterSprite(e.target.value as MonsterSpriteId)}
                  className={fieldClassName}
                >
                  {MONSTER_SPRITE_LIST.map((sp) => (
                    <option key={sp.id} value={sp.id}>{sp.nameVi}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="import-raw-textarea" className="text-sm font-medium text-slate-200">
                Nội dung câu hỏi
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setRawText(SAMPLE_EXCEL_TSV)}
                  className={secondaryButton}
                >
                  <FileText className="h-4 w-4" />
                  Dán mẫu Excel
                </button>
                <button
                  type="button"
                  onClick={() => setRawText(SAMPLE_WORD_BLOCKS)}
                  className={secondaryButton}
                >
                  <FileText className="h-4 w-4" />
                  Dán mẫu Word
                </button>
              </div>
            </div>
            <textarea
              id="import-raw-textarea"
              rows={6}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Dán hai cột từ và nghĩa từ Excel hoặc câu trắc nghiệm kèm đáp án từ Word."
              className={`${fieldClassName} block resize-y leading-relaxed`}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="flex items-center gap-2 text-sm text-slate-400">
              {lastImportResult ? (
                <>
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  Đã nạp {lastImportResult.importedCount} câu hỏi.
                </>
              ) : (
                'Dùng phím Tab để ngăn cách từ tiếng Anh và nghĩa tiếng Việt.'
              )}
            </p>
            <button type="submit" disabled={isImporting} className={primaryButton}>
              <Upload className="h-4 w-4" />
              {isImporting ? 'Đang nạp…' : 'Nạp câu hỏi'}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-800 bg-[#141b2b] px-5 sm:px-6">
        <h2 className="border-b border-slate-800 py-5 font-sans text-lg font-semibold">
          Kho câu hỏi <span className="ml-2 text-sm font-normal text-slate-400">{stages.length} ải</span>
        </h2>
        {isLoadingStages ? (
          <p role="status" className="py-6 text-sm text-slate-400">Đang tải danh sách ải…</p>
        ) : stages.length === 0 ? (
          <p className="py-6 text-sm text-slate-400">Chưa có ải nào.</p>
        ) : (
          <div className="divide-y divide-slate-800">
            {stages.map((stage) => {
              const isExpanded = expandedStageId === stage.id;
              const isBusy = busyStageId === stage.id;
              const isCoreSeeded = SEEDED_CORE_STAGE_IDS.has(stage.id);
              const isAddingHere = addingForStageId === stage.id;
              const spriteUrl =
                stage.monsterSpriteUrl ||
                getMonsterSpriteUrl(stage.monsterSprite);

              return (
                <article key={stage.id} className="py-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={spriteUrl}
                        alt={stage.monsterName}
                        className="h-12 w-12 shrink-0 object-contain [image-rendering:pixelated]"
                      />
                      <div className="min-w-0 break-words">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <h3 className="min-w-0 font-sans text-base font-semibold">{stage.title}</h3>
                          <span className={`inline-flex items-center gap-1.5 text-xs ${
                            stage.isPublished ? 'text-emerald-300' : 'text-slate-400'
                          }`}>
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />
                            {stage.isPublished ? 'Đang mở' : 'Đang ẩn'}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-slate-400">
                          {stage.monsterName} ·{' '}
                          {stage.isRoyalArena
                            ? 'Đấu trường tổng hợp · 12 câu ngẫu nhiên từ các ải đang mở'
                            : `${isCoreSeeded ? 'Ải mặc định' : 'Ải tự tạo'} · ${stage.questions.length} câu`}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTogglePublish(stage)}
                        className={secondaryButton}
                      >
                        {stage.isPublished ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                        {stage.isPublished ? 'Ẩn ải' : 'Mở ải'}
                      </button>

                      {!stage.isRoyalArena && (
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => setExpandedStageId(isExpanded ? null : stage.id)}
                          className={secondaryButton}
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                          {isExpanded ? 'Thu gọn' : 'Xem câu hỏi'}
                        </button>
                      )}

                      {!stage.isRoyalArena &&
                        (confirmDeleteStageId === stage.id ? (
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="text-rose-300">Xóa ải này?</span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteStage(stage)}
                              className={deleteButton}
                            >
                              Xác nhận xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStageId(null)}
                              className={secondaryButton}
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteStageId(stage.id)}
                            className={deleteButton}
                          >
                            <Trash2 className="h-4 w-4" />
                            Xóa ải
                          </button>
                        ))}
                    </div>
                  </div>

                  {isExpanded && !stage.isRoyalArena && (
                    <div className="mt-5 border-t border-slate-800 pt-4">
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <h4 className="font-sans text-sm font-semibold">
                          {stage.questions.length} câu hỏi
                        </h4>
                        <button
                          type="button"
                          aria-expanded={isAddingHere}
                          onClick={() => setAddingForStageId(isAddingHere ? null : stage.id)}
                          className={isAddingHere ? secondaryButton : primaryButton}
                        >
                          {isAddingHere ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                          {isAddingHere ? 'Đóng biểu mẫu' : 'Thêm câu hỏi'}
                        </button>
                      </div>

                      {isAddingHere && renderQuestionForm(stage)}

                      {stage.questions.length === 0 ? (
                        <p className="py-4 text-center text-sm text-slate-400">Ải này chưa có câu hỏi.</p>
                      ) : (
                        <ol className="divide-y divide-slate-800">
                          {stage.questions.map((q, idx) => (
                            <li key={q.id} className="flex flex-wrap items-start gap-3 py-4 sm:flex-nowrap">
                              <QuestionDetails question={q} index={idx} />
                              <button
                                type="button"
                                disabled={busyQuestionId === q.id}
                                onClick={() => void handleDeleteQuestion(q.id)}
                                aria-label={`Xóa câu hỏi ${idx + 1}`}
                                className={`${deleteButton} shrink-0`}
                              >
                                <Trash2 className="h-4 w-4" />
                                Xóa
                              </button>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export function QuestionDetails({ question, index }: { question: QuestionItem; index: number }) {
  return (
    <div className="min-w-0 flex-1 space-y-2 text-sm break-words">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 tabular-nums">
        <span>Câu {index + 1}</span>
        <span className={`rounded-full border px-2 py-0.5 ${getQuestionTypeBadgeStyle(question.questionType)}`}>
          {getQuestionTypeLabelVi(question.questionType)}
        </span>
        <span>{question.points} điểm</span>
      </div>
      <p className="font-semibold text-slate-100">{question.prompt}</p>
      {question.options && question.options.length > 0 && (
        <ul className="flex flex-wrap gap-x-6 gap-y-1 text-slate-300">
          {question.options.map((option, optionIndex) => (
            <li key={optionIndex} className="min-w-0">
              <span className="text-slate-400">{String.fromCharCode(65 + optionIndex)}.</span>{' '}
              {option}
            </li>
          ))}
        </ul>
      )}
      <p className="font-medium text-emerald-300">Đáp án: {question.correctAnswer}</p>
      <p className="text-slate-400">{question.explanationVi}</p>
    </div>
  );
}
