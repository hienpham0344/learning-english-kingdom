'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ImportQuestionsRequest,
  MonsterSpriteId,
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
        'Vui lòng dán nội dung từ vựng Excel hoặc câu hỏi Word vào ô nhập liệu.',
      );
      return;
    }

    if (targetMode === 'existing' && !selectedStageId) {
      onNotify('error', 'Vui lòng chọn ải muốn nạp thêm câu hỏi.');
      return;
    }

    if (targetMode === 'new' && !newStageTitle.trim()) {
      onNotify('error', 'Vui lòng nhập Tên Ải Mới để tạo ải từ đề vừa dán.');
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
          'Không nhận diện được câu hỏi hợp lệ. Vui lòng kiểm tra định dạng mẫu!',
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
        `Đã nạp thành công ${result.importedCount} câu hỏi vào kho đề!`,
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
          ? `Đã mở ải "${stage.title}" trên Bản Đồ học sinh!`
          : `Đã tạm ẩn ải "${stage.title}" khỏi Bản Đồ học sinh.`,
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
      onNotify('error', 'Vui lòng nhập Nội dung câu hỏi và Đáp án đúng.');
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
          'Câu trắc nghiệm cần nhập ít nhất 2 phương án lựa chọn (tốt nhất 4 phương án A/B/C/D).',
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
      onNotify('success', 'Đã thêm câu hỏi mới vào ải thành công!');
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

  return (
    <div className="space-y-6">
      {/* SECTION 1: PASTE FROM WORD / EXCEL */}
      <section className="border-4 border-amber-400/80 bg-[#141c36]/95 p-5 shadow-[0_6px_0_0_#78350f] sm:p-6">
        <div className="mb-4">
          <h2 className="flex items-center gap-2 font-[family-name:var(--font-heading)] text-xl font-bold text-amber-200">
            <Upload className="h-5 w-5 text-amber-300" />
            <span>📥 Nạp Đề Có Sẵn Từ Word / Excel (Copy &amp; Paste)</span>
          </h2>
          <p className="mt-1 text-sm text-slate-300">
            Sao chép trực tiếp bảng từ vựng từ <strong>Excel</strong> hoặc đề
            trắc nghiệm từ <strong>Word</strong> rồi dán vào ô bên dưới — hệ
            thống tự động tách câu hỏi và tạo thẻ chữ cái cho học sinh lớp 6!
          </p>
        </div>

        {/* Visual Examples + 1-Click Sample Fill Buttons */}
        <div className="mb-5 grid gap-3 lg:grid-cols-2">
          <div className="border-2 border-indigo-400/40 bg-slate-950/85 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-[family-name:var(--font-heading)] text-xs font-bold text-emerald-300 uppercase">
                📊 Cách 1: Copy 2 cột từ Excel (Từ TA [Tab] Nghĩa TV)
              </span>
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_EXCEL_TSV)}
                className="cursor-pointer border border-emerald-400/60 bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/30"
              >
                Dán mẫu Excel
              </button>
            </div>
            <pre className="mt-2 overflow-x-auto font-mono text-xs leading-relaxed text-slate-300">
              {`calculator\tmáy tính bỏ túi\ncompass\tcom-pa\nuniform\tđồng phục`}
            </pre>
          </div>

          <div className="border-2 border-indigo-400/40 bg-slate-950/85 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-[family-name:var(--font-heading)] text-xs font-bold text-amber-300 uppercase">
                📝 Cách 2: Copy câu trắc nghiệm từ Word
              </span>
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_WORD_BLOCKS)}
                className="cursor-pointer border border-amber-400/60 bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30"
              >
                Dán mẫu Word
              </button>
            </div>
            <pre className="mt-2 overflow-x-auto font-mono text-xs leading-relaxed text-slate-300">
              {`Câu 1: My brother ___ judo every Tuesday.\nA. plays   B. does   C. has   D. studies\nĐáp án: B`}
            </pre>
          </div>
        </div>

        <form onSubmit={handleImportSubmit} className="space-y-4">
          {/* Target Mode Toggle */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTargetMode('existing')}
              className={`min-h-[40px] cursor-pointer border-2 px-3.5 py-1.5 font-[family-name:var(--font-heading)] text-xs font-bold transition ${
                targetMode === 'existing'
                  ? 'border-amber-300 bg-amber-400 text-slate-950 shadow-[0_3px_0_0_#92400e]'
                  : 'border-indigo-400/50 bg-slate-950 text-slate-200 hover:border-amber-300'
              }`}
            >
              📂 Nạp thêm vào ải đang có
            </button>
            <button
              type="button"
              onClick={() => setTargetMode('new')}
              className={`min-h-[40px] cursor-pointer border-2 px-3.5 py-1.5 font-[family-name:var(--font-heading)] text-xs font-bold transition ${
                targetMode === 'new'
                  ? 'border-amber-300 bg-amber-400 text-slate-950 shadow-[0_3px_0_0_#92400e]'
                  : 'border-indigo-400/50 bg-slate-950 text-slate-200 hover:border-amber-300'
              }`}
            >
              ➕ Tạo thành Ải Quái Vật Mới
            </button>
          </div>

          {targetMode === 'existing' ? (
            <div>
              <label
                htmlFor="import-target-stage"
                className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
              >
                Chọn ải đích cần bổ sung câu hỏi
              </label>
              <select
                id="import-target-stage"
                value={selectedStageId}
                onChange={(e) => setSelectedStageId(e.target.value)}
                className="min-h-[44px] w-full border-2 border-indigo-400/60 bg-slate-950 px-3 py-2 text-sm font-semibold text-white focus:border-amber-400 focus:outline-none"
              >
                {regularStages.map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.title} — {stage.monsterName} ({stage.questions.length}{' '}
                    câu)
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="import-new-stage-title"
                  className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
                >
                  Tên Ải Mới
                </label>
                <input
                  id="import-new-stage-title"
                  type="text"
                  value={newStageTitle}
                  onChange={(e) => setNewStageTitle(e.target.value)}
                  placeholder="VD: Đề Ôn Tập Giữa Kỳ 1"
                  className="min-h-[44px] w-full border-2 border-indigo-400/60 bg-slate-950 px-3 py-2 text-sm font-semibold text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="import-new-monster-name"
                  className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
                >
                  Tên Quái Vật
                </label>
                <input
                  id="import-new-monster-name"
                  type="text"
                  value={newMonsterName}
                  onChange={(e) => setNewMonsterName(e.target.value)}
                  placeholder="VD: Rồng Ngữ Pháp"
                  className="min-h-[44px] w-full border-2 border-indigo-400/60 bg-slate-950 px-3 py-2 text-sm font-semibold text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="import-new-monster-sprite"
                  className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
                >
                  Hình Quái Vật
                </label>
                <select
                  id="import-new-monster-sprite"
                  value={newMonsterSprite}
                  onChange={(e) =>
                    setNewMonsterSprite(e.target.value as MonsterSpriteId)
                  }
                  className="min-h-[44px] w-full border-2 border-indigo-400/60 bg-slate-950 px-3 py-2 text-sm font-semibold text-white focus:border-amber-400 focus:outline-none"
                >
                  {MONSTER_SPRITE_LIST.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.nameVi}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="import-raw-textarea"
              className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
            >
              Dán nội dung từ Word / Excel tại đây
            </label>
            <textarea
              id="import-raw-textarea"
              rows={6}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Dán danh sách từ vựng Excel (cách nhau bằng phím Tab) hoặc các câu trắc nghiệm Word (Câu 1: ... A. ... B. ... C. ... D. ... Đáp án: A)..."
              className="w-full border-2 border-indigo-400/60 bg-slate-950 p-3 font-mono text-sm text-slate-100 placeholder:font-sans placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {lastImportResult ? (
              <span className="text-xs font-bold text-emerald-300">
                ✅ Vừa nạp thành công {lastImportResult.importedCount} câu hỏi!
              </span>
            ) : (
              <span className="text-xs text-slate-400">
                Hỗ trợ tự động sinh cả Trắc nghiệm &amp; Ghép thẻ chữ cái từ 2
                cột Excel.
              </span>
            )}

            <button
              type="submit"
              disabled={isImporting}
              className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 border-2 border-emerald-300 bg-emerald-500 px-5 py-2 font-[family-name:var(--font-heading)] text-sm font-extrabold text-slate-950 shadow-[0_4px_0_0_#064e3b] transition hover:bg-emerald-400 active:translate-y-1 disabled:opacity-60"
            >
              <Upload className="h-4 w-4" />
              <span>
                {isImporting ? 'Đang phân tích & nạp đề...' : '📥 Nạp Câu Hỏi Vào Kho'}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* SECTION 2: STAGE & QUESTION BANK MANAGER */}
      <section className="border-4 border-[#92400e] bg-[#131b33]/95 p-5 shadow-[0_6px_0_0_#451a03] sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-[family-name:var(--font-heading)] text-xl font-bold text-amber-200">
              <BookOpen className="h-5 w-5 text-amber-300" />
              <span>📚 Quản Lý Các Ải &amp; Ngân Hàng Câu Hỏi ({stages.length} ải)</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              Bấm vào từng ải để xem chi tiết câu hỏi, thêm câu hỏi thủ công,
              bật/tắt hiển thị trên bản đồ hoặc xóa ải tự tạo.
            </p>
          </div>
        </div>

        {isLoadingStages ? (
          <div className="py-8 text-center font-[family-name:var(--font-heading)] text-base font-bold text-amber-200">
            Đang tải danh sách các ải trong Vương Quốc...
          </div>
        ) : stages.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-300">
            Chưa có ải nào trong cơ sở dữ liệu.
          </div>
        ) : (
          <div className="space-y-3.5">
            {stages.map((stage) => {
              const isExpanded = expandedStageId === stage.id;
              const isBusy = busyStageId === stage.id;
              const isCoreSeeded = SEEDED_CORE_STAGE_IDS.has(stage.id);
              const isAddingHere = addingForStageId === stage.id;
              const spriteUrl =
                stage.monsterSpriteUrl ||
                getMonsterSpriteUrl(stage.monsterSprite);

              return (
                <div
                  key={stage.id}
                  className="border-2 border-indigo-800/90 bg-slate-950/75"
                >
                  {/* Stage Header Row */}
                  <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-center gap-3.5">
                      <div className="h-14 w-14 shrink-0 border-2 border-amber-400/70 bg-[#0b1022] p-1">
                        <img
                          src={spriteUrl}
                          alt={stage.monsterName}
                          className="h-full w-full object-contain [image-rendering:pixelated]"
                        />
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-[family-name:var(--font-heading)] text-base font-bold text-white sm:text-lg">
                            {stage.title}
                          </span>
                          {stage.isRoyalArena ? (
                            <span className="border border-amber-300 bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                              👑 Đấu Trường Tổng Hợp (Trộn câu tự động)
                            </span>
                          ) : isCoreSeeded ? (
                            <span className="border border-indigo-400/60 bg-indigo-500/20 px-2 py-0.5 text-[11px] font-bold text-indigo-200">
                              📘 Ải SGK Mặc Định
                            </span>
                          ) : (
                            <span className="border border-purple-400/60 bg-purple-500/20 px-2 py-0.5 text-[11px] font-bold text-purple-200">
                              ✨ Ải Giáo Viên Tạo
                            </span>
                          )}
                          <span
                            className={`border px-2 py-0.5 text-[11px] font-bold ${
                              stage.isPublished
                                ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                                : 'border-slate-500 bg-slate-800 text-slate-300'
                            }`}
                          >
                            {stage.isPublished ? '🟢 Đang mở' : '⚪ Đang ẩn'}
                          </span>
                        </div>

                        <p className="mt-0.5 text-xs text-slate-300">
                          👾 Quái vật:{' '}
                          <strong className="text-amber-200">
                            {stage.monsterName}
                          </strong>{' '}
                          •{' '}
                          {stage.isRoyalArena
                            ? 'Rút ngẫu nhiên 12 câu từ các ải đang mở'
                            : `${stage.questions.length} câu hỏi trong ải`}
                        </p>
                      </div>
                    </div>

                    {/* Stage Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTogglePublish(stage)}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 border-2 border-indigo-400/60 bg-indigo-950 px-3 py-1 font-[family-name:var(--font-heading)] text-xs font-bold text-indigo-100 hover:border-amber-300 disabled:opacity-50"
                      >
                        {stage.isPublished ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            <span>Tạm ẩn ải</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            <span>Mở ải cho HS</span>
                          </>
                        )}
                      </button>

                      {!stage.isRoyalArena && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedStageId(isExpanded ? null : stage.id)
                          }
                          className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 border-2 border-amber-400/70 bg-slate-900 px-3 py-1 font-[family-name:var(--font-heading)] text-xs font-bold text-amber-200 hover:bg-slate-800"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" />
                              <span>Thu gọn</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" />
                              <span>Xem câu hỏi ({stage.questions.length})</span>
                            </>
                          )}
                        </button>
                      )}

                      {!stage.isRoyalArena &&
                        (confirmDeleteStageId === stage.id ? (
                          <div className="inline-flex items-center gap-1.5 border-2 border-rose-400 bg-rose-950/90 px-2.5 py-1">
                            <span className="text-xs font-bold text-rose-200">
                              Xóa ải này?
                            </span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteStage(stage)}
                              className="cursor-pointer bg-rose-500 px-2 py-0.5 text-xs font-extrabold text-white hover:bg-rose-400"
                            >
                              Xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStageId(null)}
                              className="cursor-pointer bg-slate-700 px-2 py-0.5 text-xs font-bold text-slate-200 hover:bg-slate-600"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteStageId(stage.id)}
                            title="Xóa ải này"
                            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 border-2 border-rose-400/60 bg-rose-950/50 px-2.5 py-1 font-[family-name:var(--font-heading)] text-xs font-bold text-rose-200 hover:border-rose-300 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Xóa ải</span>
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* Expanded Stage Question List & Manual Add Question Form */}
                  {isExpanded && !stage.isRoyalArena && (
                    <div className="border-t-2 border-indigo-900/80 bg-[#0d1326] p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-[family-name:var(--font-heading)] text-sm font-bold text-amber-300">
                          Danh sách {stage.questions.length} câu hỏi trong ải
                        </span>

                        <button
                          type="button"
                          onClick={() =>
                            setAddingForStageId(isAddingHere ? null : stage.id)
                          }
                          className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 border-2 border-emerald-400/80 bg-emerald-600/90 px-3 py-1 font-[family-name:var(--font-heading)] text-xs font-bold text-white hover:bg-emerald-500"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>
                            {isAddingHere
                              ? 'Đóng biểu mẫu thêm câu'
                              : 'Thêm câu hỏi thủ công'}
                          </span>
                        </button>
                      </div>

                      {/* Manual Add Question Sub-form */}
                      {isAddingHere && (
                        <form
                          onSubmit={(e) =>
                            void handleAddManualQuestion(e, stage.id)
                          }
                          className="mb-4 space-y-3 border-2 border-emerald-400/60 bg-slate-950 p-4"
                        >
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-xs font-bold text-amber-300 uppercase">
                                Dạng câu hỏi
                              </label>
                              <select
                                value={manualType}
                                onChange={(e) =>
                                  setManualType(e.target.value as QuestionType)
                                }
                                className="min-h-[40px] w-full border border-indigo-400/60 bg-slate-900 px-3 py-1.5 text-sm text-white"
                              >
                                <option value="multiple_choice">
                                  Trắc nghiệm 4 đáp án (A/B/C/D)
                                </option>
                                <option value="fill_blank">
                                  Ghép thẻ chữ cái (Từ vựng Tiếng Anh)
                                </option>
                                <option value="word_order">
                                  Sắp xếp từ xáo trộn thành câu
                                </option>
                              </select>
                            </div>

                            <div>
                              <label className="mb-1 block text-xs font-bold text-amber-300 uppercase">
                                Điểm thưởng câu hỏi
                              </label>
                              <input
                                type="number"
                                min={50}
                                max={500}
                                step={10}
                                value={manualPoints}
                                onChange={(e) =>
                                  setManualPoints(Number(e.target.value) || 100)
                                }
                                className="min-h-[40px] w-full border border-indigo-400/60 bg-slate-900 px-3 py-1.5 text-sm text-white"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-amber-300 uppercase">
                              Nội dung câu hỏi / Đề bài
                            </label>
                            <input
                              type="text"
                              value={manualPrompt}
                              onChange={(e) => setManualPrompt(e.target.value)}
                              placeholder={
                                manualType === 'fill_blank'
                                  ? 'VD: Nghĩa tiếng Anh của "máy tính bỏ túi" là gì?'
                                  : manualType === 'word_order'
                                    ? 'VD: Sắp xếp các từ sau thành câu hoàn chỉnh:'
                                    : 'VD: She ___ to school by bike every day.'
                              }
                              className="min-h-[40px] w-full border border-indigo-400/60 bg-slate-900 px-3 py-1.5 text-sm text-white"
                            />
                          </div>

                          {manualType === 'multiple_choice' && (
                            <div className="grid gap-2 sm:grid-cols-2">
                              <input
                                type="text"
                                value={manualOptA}
                                onChange={(e) => setManualOptA(e.target.value)}
                                placeholder="Phương án A (VD: go)"
                                className="min-h-[38px] border border-slate-700 bg-slate-900 px-3 py-1 text-sm text-white"
                              />
                              <input
                                type="text"
                                value={manualOptB}
                                onChange={(e) => setManualOptB(e.target.value)}
                                placeholder="Phương án B (VD: goes)"
                                className="min-h-[38px] border border-slate-700 bg-slate-900 px-3 py-1 text-sm text-white"
                              />
                              <input
                                type="text"
                                value={manualOptC}
                                onChange={(e) => setManualOptC(e.target.value)}
                                placeholder="Phương án C (VD: going)"
                                className="min-h-[38px] border border-slate-700 bg-slate-900 px-3 py-1 text-sm text-white"
                              />
                              <input
                                type="text"
                                value={manualOptD}
                                onChange={(e) => setManualOptD(e.target.value)}
                                placeholder="Phương án D (VD: is go)"
                                className="min-h-[38px] border border-slate-700 bg-slate-900 px-3 py-1 text-sm text-white"
                              />
                            </div>
                          )}

                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-xs font-bold text-emerald-300 uppercase">
                                Đáp án đúng chính xác
                              </label>
                              <input
                                type="text"
                                value={manualCorrect}
                                onChange={(e) =>
                                  setManualCorrect(e.target.value)
                                }
                                placeholder={
                                  manualType === 'multiple_choice'
                                    ? 'Nhập đúng nội dung phương án đúng (VD: goes)'
                                    : manualType === 'fill_blank'
                                      ? 'VD: calculator'
                                      : 'VD: She goes to school every day'
                                }
                                className="min-h-[40px] w-full border border-emerald-400/60 bg-slate-900 px-3 py-1.5 text-sm text-white"
                              />
                            </div>

                            <div>
                              <label className="mb-1 block text-xs font-bold text-slate-300 uppercase">
                                Câu Tiếng Anh đọc loa TTS (Tùy chọn)
                              </label>
                              <input
                                type="text"
                                value={manualTts}
                                onChange={(e) => setManualTts(e.target.value)}
                                placeholder="VD: She goes to school by bike every day."
                                className="min-h-[40px] w-full border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-amber-300 uppercase">
                              Lời giải thích Tiếng Việt (NPC Cô Giáo hướng dẫn khi HS sai)
                            </label>
                            <input
                              type="text"
                              value={manualExplanation}
                              onChange={(e) =>
                                setManualExplanation(e.target.value)
                              }
                              placeholder="VD: Chủ ngữ She ngôi thứ 3 số ít + every day (Hiện tại đơn) nên go thêm -es thành goes."
                              className="min-h-[40px] w-full border border-indigo-400/60 bg-slate-900 px-3 py-1.5 text-sm text-white"
                            />
                          </div>

                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setAddingForStageId(null)}
                              className="min-h-[38px] cursor-pointer border border-slate-600 bg-slate-800 px-3 py-1 text-xs font-bold text-slate-200"
                            >
                              Hủy
                            </button>
                            <button
                              type="submit"
                              disabled={isAddingManual}
                              className="min-h-[38px] cursor-pointer border-2 border-emerald-300 bg-emerald-500 px-4 py-1 font-[family-name:var(--font-heading)] text-xs font-extrabold text-slate-950 disabled:opacity-50"
                            >
                              {isAddingManual
                                ? 'Đang lưu...'
                                : '💾 Lưu câu hỏi vào ải'}
                            </button>
                          </div>
                        </form>
                      )}

                      {stage.questions.length === 0 ? (
                        <div className="py-4 text-center text-xs text-slate-400">
                          Ải này hiện chưa có câu hỏi nào. Hãy bấm &ldquo;Thêm câu
                          hỏi thủ công&rdquo; hoặc nạp đề từ phía trên.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {stage.questions.map((q, idx) => (
                            <div
                              key={q.id}
                              className="flex flex-col gap-2 border border-indigo-900/90 bg-slate-950/90 p-3 sm:flex-row sm:items-start sm:justify-between"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-[family-name:var(--font-heading)] text-xs font-bold text-amber-300">
                                    #{idx + 1}
                                  </span>
                                  <span
                                    className={`border px-2 py-0.5 text-[11px] font-bold ${getQuestionTypeBadgeStyle(
                                      q.questionType,
                                    )}`}
                                  >
                                    {getQuestionTypeLabelVi(q.questionType)}
                                  </span>
                                  <span className="text-[11px] text-slate-400">
                                    {q.points} điểm
                                  </span>
                                </div>

                                <p className="mt-1 text-sm font-semibold text-white">
                                  {q.prompt}
                                </p>

                                {q.options && q.options.length > 0 && (
                                  <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs text-slate-300">
                                    {q.options.map((opt, oIdx) => (
                                      <span
                                        key={oIdx}
                                        className="border border-slate-800 bg-slate-900 px-2 py-0.5"
                                      >
                                        <strong>
                                          {String.fromCharCode(65 + oIdx)}.
                                        </strong>{' '}
                                        {opt}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
                                  <span className="font-bold text-emerald-300">
                                    ✅ Đáp án: {q.correctAnswer}
                                  </span>
                                  <span className="text-slate-400">
                                    💡 {q.explanationVi}
                                  </span>
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={busyQuestionId === q.id}
                                onClick={() => void handleDeleteQuestion(q.id)}
                                className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 border border-rose-500/50 bg-rose-950/50 px-2.5 py-1 text-xs font-bold text-rose-200 hover:border-rose-400 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Xóa</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
