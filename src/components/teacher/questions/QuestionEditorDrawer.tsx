'use client';

import { useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Info,
  Keyboard,
  Plus,
  X,
} from 'lucide-react';
import { ModalShell } from '@/components/layout/ModalShell';
import {
  PixelBadge,
  PixelButton,
  PixelField,
  PixelInput,
  PixelTextarea,
} from '@/components/pixel/PixelFrame';
import { normalizeEnglishAnswer, normalizeTypingAnswer } from '@/lib/ranking';
import type { QuestionItem, QuestionType, StageSummary } from '@/types/kingdom';
import {
  QUESTION_TYPE_META,
  getMcChoiceStyle,
  getQuestionTypeBadgeVariant,
  getQuestionTypeLabelVi,
  postStageAction,
  type QuestionBankActions,
} from '../types';
import { QuestionStudentPreview } from './QuestionStudentPreview';
import { QuestionTypeChooser } from './QuestionTypeChooser';

const POINT_PRESETS = [50, 100, 150, 200] as const;
const MAX_ACCEPTED_ANSWERS = 10;

interface EditorProps extends QuestionBankActions {
  stage: StageSummary;
  question: QuestionItem | null;
  initialType?: QuestionType | null;
  onClose: () => void;
}

function buildInitialMcOptions(question: QuestionItem | null): string[] {
  const existing =
    question?.questionType === 'multiple_choice' && Array.isArray(question.options)
      ? question.options
      : [];
  const count = Math.max(4, existing.length);
  return Array.from({ length: count }, (_, idx) => existing[idx] ?? '');
}

function findInitialCorrectIndex(question: QuestionItem | null, options: string[]): number | null {
  if (!question || question.questionType !== 'multiple_choice') return null;
  const target = normalizeEnglishAnswer(question.correctAnswer);
  if (!target) return null;
  const found = options.findIndex((opt) => normalizeEnglishAnswer(opt) === target);
  return found >= 0 ? found : null;
}

export function QuestionEditorDrawer({
  stage,
  question,
  initialType = null,
  onRefreshStages,
  onNotify,
  onClose,
}: EditorProps) {
  const isEditing = Boolean(question);
  const [selectedType, setSelectedType] = useState<QuestionType | null>(
    question?.questionType ?? initialType,
  );
  const [prompt, setPrompt] = useState(question?.prompt ?? '');
  const [pointsText, setPointsText] = useState(String(question?.points ?? 100));
  const [ttsText, setTtsText] = useState(question?.ttsText ?? '');
  const [explanationVi, setExplanationVi] = useState(question?.explanationVi ?? '');

  // Multiple choice state (4 Blooket-colored slots)
  const initialMcOptions = buildInitialMcOptions(question);
  const [mcOptions, setMcOptions] = useState<string[]>(initialMcOptions);
  const [correctOptionIndex, setCorrectOptionIndex] = useState<number | null>(() =>
    findInitialCorrectIndex(question, initialMcOptions),
  );

  // Typing state
  const [typingAnswer, setTypingAnswer] = useState(
    question?.questionType === 'typing' ? question.correctAnswer : '',
  );
  const [acceptedAnswers, setAcceptedAnswers] = useState<string[]>(() =>
    question?.questionType === 'typing' && Array.isArray(question.acceptedAnswers)
      ? question.acceptedAnswers.filter((item): item is string => typeof item === 'string')
      : [],
  );
  const [aliasInput, setAliasInput] = useState('');
  const [aliasFeedback, setAliasFeedback] = useState('');

  // Word order / fill blank state
  const [legacyAnswer, setLegacyAnswer] = useState(
    question && (question.questionType === 'word_order' || question.questionType === 'fill_blank')
      ? question.correctAnswer
      : '',
  );

  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const parsedPoints = Number(pointsText);
  const activeMeta = selectedType ? QUESTION_TYPE_META[selectedType] : null;

  // Derived multiple choice metrics for real-time authoring feedback
  const filledMcEntries = mcOptions
    .map((value, index) => ({ index, trimmed: value.trim() }))
    .filter((entry) => entry.trimmed.length > 0);
  const uniqueMcKeys = new Set(filledMcEntries.map((entry) => normalizeEnglishAnswer(entry.trimmed)));
  const hasDuplicateMc = uniqueMcKeys.size !== filledMcEntries.length;
  const activeCorrectMcText =
    correctOptionIndex !== null ? (mcOptions[correctOptionIndex]?.trim() ?? '') : '';

  const previewCorrectAnswer =
    selectedType === 'multiple_choice'
      ? activeCorrectMcText
      : selectedType === 'typing'
        ? typingAnswer
        : legacyAnswer;

  function updateMcOption(index: number, value: string) {
    setMcOptions((prev) => prev.map((item, idx) => (idx === index ? value : item)));
    if (error) setError('');
  }

  function handleSelectCorrectOption(index: number) {
    setCorrectOptionIndex(index);
    if (error) setError('');
  }

  function addAcceptedAlias() {
    const trimmed = aliasInput.trim();
    if (!trimmed) return;

    const normalized = normalizeTypingAnswer(trimmed);
    if (!normalized) {
      setAliasFeedback('Đáp án phụ không được để trống.');
      return;
    }
    if (acceptedAnswers.length >= MAX_ACCEPTED_ANSWERS) {
      setAliasFeedback(`Chỉ hỗ trợ tối đa ${MAX_ACCEPTED_ANSWERS} đáp án chấp nhận thêm.`);
      return;
    }
    if (typingAnswer.trim() && normalizeTypingAnswer(typingAnswer) === normalized) {
      setAliasFeedback('Đã trùng với đáp án chính xác.');
      return;
    }
    if (acceptedAnswers.some((item) => normalizeTypingAnswer(item) === normalized)) {
      setAliasFeedback('Đáp án phụ này đã có trong danh sách.');
      return;
    }

    setAcceptedAnswers((prev) => [...prev, trimmed]);
    setAliasInput('');
    setAliasFeedback('');
    if (error) setError('');
  }

  function handleAliasKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      addAcceptedAlias();
    }
  }

  function removeAcceptedAlias(index: number) {
    setAcceptedAnswers((prev) => prev.filter((_, idx) => idx !== index));
    setAliasFeedback('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !selectedType) return;

    if (question && question.stageId !== stage.id) {
      setError('Ải đang chọn đã thay đổi. Hãy đóng và mở lại câu hỏi.');
      return;
    }

    const trimmedPrompt = prompt.trim();
    if (!trimmedPrompt) {
      setError('Vui lòng nhập nội dung câu hỏi.');
      return;
    }

    const points = Number(pointsText);
    if (
      points !== question?.points &&
      (!Number.isInteger(points) || points < 10 || points > 500)
    ) {
      setError('Điểm câu hỏi phải là số nguyên từ 10 đến 500.');
      return;
    }

    let options: string[] | null = null;
    let resolvedCorrectAnswer = '';
    let resolvedAcceptedAnswers: string[] | null = null;

    if (selectedType === 'multiple_choice') {
      const nonEmpty = mcOptions.map((item) => item.trim()).filter(Boolean);
      if (nonEmpty.length < 2 || nonEmpty.length > 4) {
        setError('Câu hỏi trắc nghiệm cần từ 2 đến 4 ô đáp án có nội dung.');
        return;
      }
      const normalizedChoices = nonEmpty.map(normalizeEnglishAnswer);
      if (new Set(normalizedChoices).size !== nonEmpty.length || normalizedChoices.includes('')) {
        setError('Các ô đáp án A/B/C/D phải khác nhau và không trùng lặp.');
        return;
      }
      if (correctOptionIndex === null) {
        setError('Hãy bấm nút “✓ Đáp án đúng” trên ô đáp án đúng (A/B/C/D).');
        return;
      }
      const chosenText = (mcOptions[correctOptionIndex] ?? '').trim();
      if (!chosenText) {
        setError(
          `Ô ${getMcChoiceStyle(correctOptionIndex).letter} đang được chọn làm đáp án đúng nhưng chưa có chữ. Hãy nhập nội dung hoặc chọn ô khác.`,
        );
        return;
      }
      options = nonEmpty;
      resolvedCorrectAnswer = chosenText;
    } else if (selectedType === 'typing') {
      const trimmedTyping = typingAnswer.trim();
      if (!trimmedTyping) {
        setError('Vui lòng nhập Đáp án chính xác (ví dụ: apple).');
        return;
      }
      const seen = new Set<string>([normalizeTypingAnswer(trimmedTyping)]);
      const cleanedAliases: string[] = [];
      const candidateAliases = aliasInput.trim()
        ? [...acceptedAnswers, aliasInput.trim()]
        : acceptedAnswers;
      for (const alias of candidateAliases) {
        const key = normalizeTypingAnswer(alias);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        cleanedAliases.push(alias.trim());
        if (cleanedAliases.length >= MAX_ACCEPTED_ANSWERS) break;
      }
      resolvedCorrectAnswer = trimmedTyping;
      resolvedAcceptedAnswers = cleanedAliases.length > 0 ? cleanedAliases : null;
    } else if (selectedType === 'word_order') {
      const trimmedSentence = legacyAnswer.trim();
      if (!trimmedSentence) {
        setError('Vui lòng nhập câu tiếng Anh hoàn chỉnh.');
        return;
      }
      if (!/\S+\s+\S+/.test(trimmedSentence)) {
        setError('Câu sắp xếp cần ít nhất hai từ hoặc cụm từ.');
        return;
      }
      resolvedCorrectAnswer = trimmedSentence;
      if (question?.questionType === 'word_order' && question.correctAnswer === trimmedSentence) {
        options = question.options ?? null;
      }
    } else {
      const trimmedFill = legacyAnswer.trim();
      if (!trimmedFill) {
        setError('Vui lòng nhập từ hoặc cụm từ đáp án đúng.');
        return;
      }
      resolvedCorrectAnswer = trimmedFill;
    }

    const payload = {
      questionType: selectedType,
      prompt: trimmedPrompt,
      ttsText: ttsText.trim() || null,
      options,
      correctAnswer: resolvedCorrectAnswer,
      acceptedAnswers: resolvedAcceptedAnswers,
      explanationVi: explanationVi.trim() || `Đáp án chính xác là "${resolvedCorrectAnswer}".`,
      points,
    };

    setSaving(true);
    setError('');
    try {
      await postStageAction(
        {
          action: question?.id ? 'update_question' : 'add_question',
          stageId: stage.id,
          questionId: question?.id,
          question: payload,
        },
        'Không thể lưu câu hỏi.',
      );
      await onRefreshStages();
      onClose();
      onNotify(
        'success',
        question?.id ? 'Đã cập nhật câu hỏi trong ải.' : 'Đã thêm câu hỏi mới vào ải.',
      );
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Mất kết nối. Hãy kiểm tra danh sách trước khi thử lại.'
          : err instanceof Error
            ? err.message
            : 'Không thể lưu câu hỏi.',
      );
    } finally {
      setSaving(false);
    }
  }

  // Step 1: Choose Question Type FIRST (Blooket-style)
  if (!selectedType) {
    return (
      <ModalShell
        open
        size="lg"
        variant="parchment"
        eyebrow={stage.title}
        title="Tạo câu hỏi mới"
        className="text-base leading-[1.45] text-[#241307] [&_.font-heading]:leading-[1.35]"
        onClose={onClose}
        footer={
          <div className="flex justify-end">
            <PixelButton variant="wood" onClick={onClose}>
              Hủy
            </PixelButton>
          </div>
        }
      >
        <QuestionTypeChooser
          stageTitle={stage.title}
          onSelect={(chosenType) => {
            setSelectedType(chosenType);
            setError('');
          }}
        />
      </ModalShell>
    );
  }

  // Step 2: Dedicated Authoring Form + Live Interactive Student Preview
  return (
    <ModalShell
      open
      size="xl"
      variant="parchment"
      eyebrow={`Ải: ${stage.title}`}
      title={isEditing ? 'Sửa câu hỏi' : `Soạn câu hỏi · ${activeMeta?.chooserTitle ?? ''}`}
      className="text-sm leading-[1.45] text-[#241307] [&_.font-heading]:leading-[1.35]"
      onClose={saving ? undefined : onClose}
      footer={
        <>
          {error && (
            <div
              role="alert"
              className="mb-3 flex items-start gap-2 rounded-[2px] border-2 border-[#9f1239] bg-[#fff1f2] px-3 py-2 text-sm font-bold text-[#9f1239]"
            >
              <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 wrap-anywhere">{error}</span>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#6d4224]">
              {isEditing
                ? `Đang sửa · ${getQuestionTypeLabelVi(selectedType)}`
                : `Bước 2 / 2 · ${getQuestionTypeLabelVi(selectedType)}`}
            </span>
            <div className="flex flex-wrap justify-end gap-2">
              <PixelButton variant="wood" onClick={onClose} disabled={saving}>
                Hủy
              </PixelButton>
              <PixelButton type="submit" form="question-editor" variant="gold" disabled={saving}>
                {saving ? 'Đang lưu…' : isEditing ? 'Lưu thay đổi' : 'Lưu câu hỏi'}
              </PixelButton>
            </div>
          </div>
        </>
      }
    >
      <div className="@container space-y-4">
        {/* Top Type Strip + Switch Type CTA */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border-2 border-[#c8a064] bg-[#fff8e7] px-3.5 py-2.5 shadow-[inset_2px_2px_0_#ffffff]">
          <div className="flex flex-wrap items-center gap-2">
            {!isEditing && (
              <PixelBadge variant="gold" size="sm">
                Bước 2 / 2
              </PixelBadge>
            )}
            <PixelBadge variant={getQuestionTypeBadgeVariant(selectedType)}>
              {getQuestionTypeLabelVi(selectedType)}
            </PixelBadge>
            <span className="text-sm font-medium text-[#5c351f]">{activeMeta?.description}</span>
          </div>
          {!isEditing && (
            <PixelButton
              variant="tile"
              size="sm"
              disabled={saving}
              onClick={() => {
                setSelectedType(null);
                setError('');
              }}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              Đổi dạng câu hỏi
            </PixelButton>
          )}
        </div>

        {/* Desktop 2-column split: Form left (7 cols) + Live Student Preview right (5 cols) */}
        <div className="grid grid-cols-1 items-start gap-5 @[820px]:grid-cols-12">
          <form
            id="question-editor"
            onSubmit={submit}
            noValidate
            className="min-w-0 @[820px]:col-span-7"
          >
            <fieldset disabled={saving} className="min-w-0 space-y-4">
              {/* Prompt */}
              <PixelField
                label="Nội dung câu hỏi"
                htmlFor="question-prompt"
                hint={activeMeta?.exampleHint}
              >
                <PixelTextarea
                  id="question-prompt"
                  name="prompt"
                  rows={3}
                  value={prompt}
                  onChange={(e) => {
                    setPrompt(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={activeMeta?.promptPlaceholder}
                  className="text-base!"
                />
              </PixelField>

              {/* MODE A: Blooket 4-Color A/B/C/D Answer Cards */}
              {selectedType === 'multiple_choice' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-heading text-sm font-extrabold text-[#2a170e]">
                      4 ô đáp án A / B / C / D
                    </span>
                    <span className="text-xs font-bold text-[#5c351f]">
                      Nhập đáp án trực tiếp và bấm <strong>✓ Đáp án đúng</strong> trên ô đúng
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {mcOptions.map((optValue, index) => {
                      const style = getMcChoiceStyle(index);
                      const isCorrect = correctOptionIndex === index;
                      const isFilled = optValue.trim().length > 0;

                      return (
                        <div
                          key={index}
                          className={`overflow-hidden rounded-[2px] border-2 transition-shadow ${style.cardBg} ${
                            isCorrect
                              ? 'border-[#065f46] ring-3 ring-[#10b981] shadow-[0_3px_0_#065f46]'
                              : 'border-[#1b120c] shadow-[0_3px_0_#1b120c]'
                          }`}
                        >
                          <div
                            className={`flex items-center justify-between gap-2 border-b-2 border-[#1b120c] px-2.5 py-2 ${style.headerBg}`}
                          >
                            <label
                              htmlFor={`mc-option-${index}`}
                              className="inline-flex items-center gap-2 font-heading text-sm font-extrabold"
                            >
                              <span
                                className={`flex size-6 items-center justify-center rounded-[2px] border border-[#1b120c] text-xs font-black ${style.letterBg}`}
                              >
                                {style.letter}
                              </span>
                              <span>Ô {style.letter}</span>
                            </label>

                            <button
                              type="button"
                              aria-pressed={isCorrect}
                              onClick={() => handleSelectCorrectOption(index)}
                              className={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-[2px] border-2 border-[#1b120c] px-2.5 py-1 font-heading text-xs font-extrabold transition-transform active:translate-y-[1px] ${
                                isCorrect
                                  ? 'bg-[#10b981] text-[#022c22] shadow-[inset_2px_2px_0_#a7f3d0,inset_-2px_-2px_0_#047857]'
                                  : 'bg-[#fff8e7] text-[#2a170e] shadow-[inset_1px_1px_0_#ffffff] hover:bg-[#fef08a]'
                              }`}
                            >
                              <Check size={14} strokeWidth={3} aria-hidden="true" />
                              {isCorrect ? 'Đáp án đúng' : 'Chọn đúng'}
                            </button>
                          </div>

                          <div className="p-2.5">
                            <input
                              id={`mc-option-${index}`}
                              type="text"
                              value={optValue}
                              onChange={(e) => updateMcOption(index, e.target.value)}
                              placeholder={`Nhập đáp án ${style.letter}${index >= 2 ? ' (tùy chọn)' : ''}…`}
                              className={`min-h-11 w-full rounded-[2px] border-2 px-3 py-2 font-sans text-base font-bold text-[#1c130d] placeholder:font-normal placeholder:text-[#8c6b47] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] ${
                                isCorrect && !isFilled
                                  ? 'border-[#e11d48] bg-[#fff1f2]'
                                  : 'border-[#c8a97e] bg-[#ffffff]'
                              }`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Authoring Checklist Strip */}
                  <div className="flex flex-wrap items-center gap-2 rounded-[2px] border-2 border-[#c8a97e] bg-[#fff8e7] px-3 py-2 text-xs font-bold">
                    <span
                      className={
                        filledMcEntries.length >= 2 && filledMcEntries.length <= 4
                          ? 'text-emerald-900'
                          : 'text-amber-900'
                      }
                    >
                      Đã điền {filledMcEntries.length}/{mcOptions.length} ô (cần 2–4 ô)
                    </span>
                    <span aria-hidden="true">·</span>
                    {correctOptionIndex !== null && activeCorrectMcText ? (
                      <span className="text-emerald-900">
                        ✓ Đáp án đúng: Ô {getMcChoiceStyle(correctOptionIndex).letter} (“
                        {activeCorrectMcText}”)
                      </span>
                    ) : (
                      <span className="text-rose-900">
                        Chưa chọn ô đáp án đúng có nội dung
                      </span>
                    )}
                    {hasDuplicateMc && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-rose-900">Có phương án bị trùng lặp</span>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* MODE B: Typing Answer (Exact Word / Phrase + Accepted Aliases) */}
              {selectedType === 'typing' && (
                <div className="space-y-4">
                  <div className="space-y-3 rounded-[2px] border-2 border-[#065f46] bg-[#ecfdf5] p-3.5 shadow-[inset_2px_2px_0_#ffffff,0_3px_0_#065f46]">
                    <PixelField
                      label="Đáp án chính xác (học sinh cần gõ)"
                      htmlFor="typing-correct-answer"
                      badge={
                        <PixelBadge variant="emerald" size="sm" icon={<Keyboard size={12} />}>
                          Gõ chính xác
                        </PixelBadge>
                      }
                    >
                      <PixelInput
                        id="typing-correct-answer"
                        name="correctAnswer"
                        value={typingAnswer}
                        onChange={(e) => {
                          setTypingAnswer(e.target.value);
                          if (error) setError('');
                        }}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="apple"
                        className="min-h-12! bg-[#ffffff]! text-lg! font-extrabold tracking-wide text-[#022c22]!"
                      />
                    </PixelField>

                    {/* Clear Rule Helper Badge */}
                    <div className="flex items-start gap-2 rounded-[2px] border-2 border-[#047857] bg-[#d1fae5] px-3 py-2 text-xs font-bold leading-[1.45] text-[#022c22]">
                      <Info size={15} className="mt-0.5 shrink-0 text-[#047857]" aria-hidden="true" />
                      <span>
                        Yêu cầu học sinh gõ đúng từng chữ · Không phân biệt HOA/thường · Tự cắt
                        khoảng trắng thừa
                      </span>
                    </div>
                  </div>

                  {/* Interactive Accepted Answers Chip Editor */}
                  <div className="space-y-2.5 rounded-[2px] border-2 border-[#c8a97e] bg-[#fff8e7] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="typing-alias-input"
                        className="font-heading text-sm font-bold text-[#2a170e]"
                      >
                        Đáp án chấp nhận thêm (tùy chọn)
                      </label>
                      <span className="font-heading text-xs font-bold text-[#6d4224]">
                        {acceptedAnswers.length}/{MAX_ACCEPTED_ANSWERS}
                      </span>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <PixelInput
                        id="typing-alias-input"
                        value={aliasInput}
                        onChange={(e) => {
                          setAliasInput(e.target.value);
                          if (aliasFeedback) setAliasFeedback('');
                        }}
                        onKeyDown={handleAliasKeyDown}
                        disabled={acceptedAnswers.length >= MAX_ACCEPTED_ANSWERS}
                        placeholder="Ví dụ: an apple (nhấn Enter hoặc bấm Thêm)"
                        className="min-w-0 flex-1"
                      />
                      <PixelButton
                        variant="emerald"
                        size="sm"
                        disabled={
                          !aliasInput.trim() || acceptedAnswers.length >= MAX_ACCEPTED_ANSWERS
                        }
                        onClick={addAcceptedAlias}
                        className="shrink-0"
                      >
                        <Plus size={15} aria-hidden="true" />
                        Thêm
                      </PixelButton>
                    </div>

                    {aliasFeedback && (
                      <p role="status" className="text-xs font-bold text-rose-900">
                        {aliasFeedback}
                      </p>
                    )}

                    {acceptedAnswers.length > 0 ? (
                      <ul className="flex flex-wrap gap-2 pt-1">
                        {acceptedAnswers.map((alias, idx) => (
                          <li
                            key={`${alias}-${idx}`}
                            className="inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#1b120c] bg-[#d1fae5] py-1 pr-1.5 pl-2.5 text-sm font-bold text-[#022c22] shadow-[inset_1px_1px_0_#ffffff,0_2px_0_#1b120c]"
                          >
                            <span className="wrap-anywhere">{alias}</span>
                            <button
                              type="button"
                              onClick={() => removeAcceptedAlias(idx)}
                              aria-label={`Xóa đáp án phụ ${alias}`}
                              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-[2px] border border-[#065f46] bg-[#ecfdf5] text-[#065f46] hover:bg-[#9f1239] hover:text-[#fff1f2]"
                            >
                              <X size={13} strokeWidth={2.8} aria-hidden="true" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs leading-[1.4] text-[#6d4224]">
                        Nếu có cách viết đúng khác (VD: <code>an apple</code>, <code>apples</code>
                        ), thêm vào đây để học sinh vẫn được tính điểm.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* MODE C: Word Order */}
              {selectedType === 'word_order' && (
                <div className="space-y-3 rounded-[2px] border-2 border-[#b45309] bg-[#fffbeb] p-3.5 shadow-[inset_2px_2px_0_#ffffff]">
                  <PixelField
                    label="Câu hoàn chỉnh theo đúng thứ tự"
                    htmlFor="word-order-answer"
                    hint="Hệ thống tự tách các từ và xáo trộn thành khối cho học sinh ghép câu."
                  >
                    <PixelInput
                      id="word-order-answer"
                      name="correctAnswer"
                      value={legacyAnswer}
                      onChange={(e) => {
                        setLegacyAnswer(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="I love my new school."
                      className="text-base! font-bold"
                    />
                  </PixelField>
                </div>
              )}

              {/* MODE D: Fill Blank (Legacy 4-block Vocabulary) */}
              {selectedType === 'fill_blank' && (
                <div className="space-y-3 rounded-[2px] border-2 border-[#78472a] bg-[#fff8e7] p-3.5 shadow-[inset_2px_2px_0_#ffffff]">
                  <PixelField
                    label="Từ hoặc cụm từ đáp án đúng"
                    htmlFor="fill-blank-answer"
                    hint="Trong màn chơi, câu này tạo 4 khối chữ để học sinh nhảy chạm nhanh."
                  >
                    <PixelInput
                      id="fill-blank-answer"
                      name="correctAnswer"
                      value={legacyAnswer}
                      onChange={(e) => {
                        setLegacyAnswer(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="calculator"
                      className="text-base! font-bold"
                    />
                  </PixelField>
                </div>
              )}

              {/* Points Selector + Presets */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <PixelField label="Điểm thưởng" htmlFor="question-points">
                  <div className="space-y-2">
                    <PixelInput
                      id="question-points"
                      name="points"
                      type="number"
                      min={10}
                      max={500}
                      step={10}
                      value={pointsText}
                      onChange={(e) => {
                        setPointsText(e.target.value);
                        if (error) setError('');
                      }}
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {POINT_PRESETS.map((preset) => {
                        const active = parsedPoints === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setPointsText(String(preset))}
                            className={`cursor-pointer rounded-[2px] border-2 border-[#1b120c] px-2.5 py-1 font-heading text-xs font-extrabold ${
                              active
                                ? 'bg-[#fbbf24] text-[#2a170e] shadow-[inset_1px_1px_0_#fef08a]'
                                : 'bg-[#fff8e7] text-[#5c351f] hover:bg-[#fef3c7]'
                            }`}
                          >
                            {preset}đ
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </PixelField>

                <PixelField
                  label="Câu đọc tiếng Anh (tùy chọn)"
                  htmlFor="question-tts"
                  hint="Để trống sẽ tự đọc theo câu hỏi/đáp án."
                >
                  <PixelInput
                    id="question-tts"
                    name="ttsText"
                    value={ttsText}
                    onChange={(e) => setTtsText(e.target.value)}
                    placeholder={selectedType === 'typing' ? 'apple' : 'Đọc phát âm tiếng Anh…'}
                  />
                </PixelField>
              </div>

              {/* Vietnamese Explanation */}
              <PixelField
                label="Giải thích bằng tiếng Việt (tùy chọn)"
                htmlFor="question-explanation"
                hint="Hiển thị cho học sinh khi trả lời sai để hiểu rõ bài."
              >
                <PixelTextarea
                  id="question-explanation"
                  name="explanationVi"
                  rows={2}
                  value={explanationVi}
                  onChange={(e) => setExplanationVi(e.target.value)}
                  placeholder={
                    selectedType === 'typing'
                      ? 'Ví dụ: “apple” nghĩa là quả táo.'
                      : 'Giải thích ngắn gọn ngữ pháp hoặc từ vựng…'
                  }
                />
              </PixelField>
            </fieldset>
          </form>

          {/* Right Column on Desktop: Always-visible Live Student Preview (OUTSIDE <form>) */}
          <aside className="hidden min-w-0 @[820px]:sticky @[820px]:top-2 @[820px]:col-span-5 @[820px]:block">
            <QuestionStudentPreview
              key={selectedType}
              questionType={selectedType}
              prompt={prompt}
              points={parsedPoints}
              options={mcOptions}
              correctOptionIndex={correctOptionIndex}
              correctAnswer={previewCorrectAnswer}
              acceptedAnswers={acceptedAnswers}
              ttsText={ttsText}
              explanationVi={explanationVi}
            />
          </aside>

          {/* Mobile Collapsible Student Preview (OUTSIDE <form>) */}
          <div className="@[820px]:hidden">
            <PixelButton
              variant="royal"
              size="sm"
              aria-expanded={mobilePreviewOpen}
              onClick={() => setMobilePreviewOpen((open) => !open)}
              className="w-full justify-between!"
            >
              <span className="inline-flex items-center gap-2">
                <Eye size={16} aria-hidden="true" />
                {mobilePreviewOpen
                  ? 'Ẩn xem trước màn hình học sinh'
                  : 'Xem trước & gõ thử như học sinh'}
              </span>
              {mobilePreviewOpen ? (
                <ChevronUp size={16} aria-hidden="true" />
              ) : (
                <ChevronDown size={16} aria-hidden="true" />
              )}
            </PixelButton>
            {mobilePreviewOpen && (
              <div className="mt-3">
                <QuestionStudentPreview
                  key={`mobile-${selectedType}`}
                  questionType={selectedType}
                  prompt={prompt}
                  points={parsedPoints}
                  options={mcOptions}
                  correctOptionIndex={correctOptionIndex}
                  correctAnswer={previewCorrectAnswer}
                  acceptedAnswers={acceptedAnswers}
                  ttsText={ttsText}
                  explanationVi={explanationVi}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
