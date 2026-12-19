'use client';

import React, { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Copy, Plus, Search, Trash2, X } from 'lucide-react';
import { MONSTER_SPRITE_LIST } from '@/lib/constants';
import { normalizeEnglishAnswer } from '@/lib/ranking';
import type { ClassroomSessionSummary } from '@/types/archive';
import type { MonsterSpriteId, QuestionItem, QuestionType, StageSummary } from '@/types/kingdom';
import { duplicateTeacherStage } from '../rooms/room-helpers';
import {
  SEEDED_CORE_STAGE_IDS,
  deleteQuestion,
  getFallbackMonsterSpriteUrl,
  getQuestionTypeLabelVi,
  getWorldMonsterSpriteUrl,
  parseApiError,
  postStageAction,
  type QuestionBankActions,
  type TeacherStageWithQuestions,
} from '../types';

interface ManagerProps extends QuestionBankActions {
  stages: TeacherStageWithQuestions[];
  selectedStage?: TeacherStageWithQuestions;
  isLoadingStages: boolean;
  viewingPlaylist?: ClassroomSessionSummary | null;
  playlistStageIds?: ReadonlySet<string>;
  savingPlaylistStages?: boolean;
  onToggleStageInPlaylist?: (stageId: string) => void;
  onSelectStage: (id: string) => void;
  onAddQuestion: (initialType?: QuestionType) => void;
  onEditQuestion: (question: QuestionItem) => void;
  onImport: () => void;
  onRequestAiGenerate?: () => void;
}

export function MonsterSpriteThumb({ spriteId, alt }: { spriteId: string; alt: string }) {
  return (
    <img
      key={spriteId}
      src={getWorldMonsterSpriteUrl(spriteId)}
      alt={alt}
      onError={({ currentTarget }) => {
        const fallback = getFallbackMonsterSpriteUrl(spriteId);
        if (currentTarget.getAttribute('src') !== fallback) currentTarget.src = fallback;
      }}
      className="size-10 shrink-0 object-contain [image-rendering:pixelated]"
    />
  );
}

export function MonsterPicker({
  sprite,
  name,
  onSprite,
  onName,
}: {
  sprite: string;
  name: string;
  onSprite: (sprite: MonsterSpriteId) => void;
  onName: (name: string) => void;
}) {
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-medium text-stone-700">Linh vật canh ải</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {MONSTER_SPRITE_LIST.map((monster) => {
          const isSelected = sprite === monster.id;
          return (
            <button
              key={monster.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                onSprite(monster.id);
                if (!name.trim() || MONSTER_SPRITE_LIST.some((item) => item.nameVi === name)) {
                  onName(monster.nameVi);
                }
              }}
              className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center text-xs transition-colors ${
                isSelected
                  ? 'border-stone-900 bg-stone-100 font-semibold text-stone-900'
                  : 'border-stone-200 bg-white font-medium text-stone-600 hover:bg-stone-50 hover:text-stone-900'
              }`}
            >
              <MonsterSpriteThumb spriteId={monster.id} alt="" />
              <span className="line-clamp-1">{monster.nameVi}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function QuestionDetails({
  question,
  index,
  actions,
}: {
  question: QuestionItem;
  index: number;
  actions?: ReactNode;
}) {
  const normalizedAnswer = normalizeEnglishAnswer(question.correctAnswer);
  const aliases =
    question.questionType === 'typing' && Array.isArray(question.acceptedAnswers)
      ? question.acceptedAnswers.filter(Boolean)
      : [];

  return (
    <article className="space-y-2.5 rounded-xl border border-stone-200 bg-white p-3.5 wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
          <span className="font-semibold text-stone-700">#{index + 1}</span>
          <span aria-hidden="true">·</span>
          <span className="rounded-md bg-stone-100 px-2 py-0.5 font-medium text-stone-600">
            {getQuestionTypeLabelVi(question.questionType)}
          </span>
          {question.points !== 100 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{question.points}đ</span>
            </>
          )}
        </div>
        {actions && <div className="flex items-center gap-1">{actions}</div>}
      </div>

      <p className="whitespace-pre-wrap text-sm font-medium leading-snug text-stone-900 sm:text-[15px]">
        {question.prompt}
      </p>

      {question.questionType === 'multiple_choice' && question.options?.length ? (
        <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {question.options.map((option, i) => {
            const letter = String.fromCharCode(65 + i);
            const isCorrect = normalizeEnglishAnswer(option) === normalizedAnswer;
            return (
              <li
                key={i}
                className={`rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm ${
                  isCorrect
                    ? 'border-emerald-300 bg-emerald-50 font-medium text-emerald-900'
                    : 'border-stone-200 bg-stone-50 text-stone-600'
                }`}
              >
                {isCorrect ? `✓ ${letter}. ${option}` : `${letter}. ${option}`}
              </li>
            );
          })}
        </ul>
      ) : null}

      {question.questionType === 'typing' && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-stone-500">Đáp án:</span>
          <span className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 font-mono text-xs font-medium text-emerald-900 sm:text-sm">
            {question.correctAnswer}
          </span>
          {aliases.map((alias, idx) => (
            <span
              key={`${alias}-${idx}`}
              className="rounded-lg border border-stone-200 bg-stone-100 px-2 py-0.5 font-mono text-xs text-stone-600"
            >
              {alias}
            </span>
          ))}
        </div>
      )}

      {(question.questionType === 'word_order' || question.questionType === 'fill_blank') && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-stone-500">Đáp án:</span>
          <span className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-900 sm:text-sm">
            {question.correctAnswer}
          </span>
        </div>
      )}
    </article>
  );
}

type StageFields = Pick<
  StageSummary,
  'title' | 'description' | 'monsterName' | 'monsterSprite' | 'isPublished'
>;

async function saveStage(
  fields: StageFields,
  original?: StageSummary,
  sortOrder = original?.sortOrder,
) {
  const { title, description, monsterName, monsterSprite, isPublished } = fields;
  return postStageAction(
    {
      action: 'upsert_stage',
      stage: {
        id: original?.id,
        slug: original?.slug,
        title: title.trim(),
        description: description.trim(),
        monsterName: monsterName.trim(),
        monsterSprite,
        isPublished,
        sortOrder,
      },
    },
    'Không thể lưu thông tin ải.',
  );
}

function StageEditorModal({
  stage,
  busy: parentBusy,
  canMoveUp,
  canMoveDown,
  canDelete,
  onMoveUp,
  onMoveDown,
  onRequestDelete,
  onClose,
  onSaved,
}: {
  stage?: StageSummary;
  busy: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canDelete: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRequestDelete: () => void;
  onClose: () => void;
  onSaved: (stage: StageSummary) => Promise<void>;
}) {
  const [title, setTitle] = useState(stage?.title ?? '');
  const [description, setDescription] = useState(stage?.description ?? '');
  const [monsterName, setMonsterName] = useState(
    stage?.monsterName ?? MONSTER_SPRITE_LIST[0].nameVi,
  );
  const [monsterSprite, setMonsterSprite] = useState(
    stage?.monsterSprite ?? MONSTER_SPRITE_LIST[0].id,
  );
  const [isPublished, setPublished] = useState(stage?.isPublished ?? true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const isLocked = saving || parentBusy;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isLocked) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLocked, onClose]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return setError('Vui lòng nhập tên ải.');
    setSaving(true);
    setError('');
    try {
      const response = await saveStage(
        { title, description, monsterName, monsterSprite, isPublished },
        stage,
      );
      const result = (await response.json()) as { stage: StageSummary };
      await onSaved(result.stage);
    } catch (err) {
      setError(
        err instanceof Error && !(err instanceof TypeError)
          ? err.message
          : 'Không thể kết nối để lưu ải.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isLocked) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="stage-editor-title"
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white text-stone-900 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <h2 id="stage-editor-title" className="text-base font-semibold text-stone-900">
            {stage ? 'Cài đặt ải' : 'Tạo ải mới'}
          </h2>
          <button
            type="button"
            disabled={isLocked}
            onClick={onClose}
            aria-label="Đóng"
            className="cursor-pointer rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700 disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        <form id="stage-editor-form" onSubmit={submit} className="overflow-y-auto p-5">
          <fieldset disabled={isLocked} className="min-w-0 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="stage-title" className="block text-sm font-medium text-stone-700">
                Tên ải
              </label>
              <input
                id="stage-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Unit 1 — My New School"
                className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="stage-description"
                className="block text-sm font-medium text-stone-700"
              >
                Mô tả ngắn (tùy chọn)
              </label>
              <textarea
                id="stage-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Nội dung ôn tập của ải này..."
                className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 px-3.5 py-2.5">
              <div>
                <span className="block text-sm font-medium text-stone-900">
                  Mở ải cho học sinh
                </span>
                <span className="block text-xs text-stone-500">
                  Khi tắt, ải sẽ tạm ẩn khỏi bản đồ học sinh.
                </span>
              </div>
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setPublished(e.target.checked)}
                className="size-4 accent-stone-900"
              />
            </label>

            <details className="rounded-xl border border-stone-200 bg-white p-3.5">
              <summary className="cursor-pointer text-sm font-medium text-stone-700">
                Linh vật trong game ({monsterName})
              </summary>
              <div className="mt-3 space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="stage-monster"
                    className="block text-xs font-medium text-stone-600"
                  >
                    Tên hiển thị của linh vật
                  </label>
                  <input
                    id="stage-monster"
                    value={monsterName}
                    onChange={(e) => setMonsterName(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
                  />
                </div>
                <MonsterPicker
                  sprite={monsterSprite}
                  name={monsterName}
                  onSprite={setMonsterSprite}
                  onName={setMonsterName}
                />
              </div>
            </details>

            {stage && (!stage.isRoyalArena || canDelete) && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
                {!stage.isRoyalArena ? (
                  <div className="flex items-center gap-1.5">
                    <span className="mr-1 text-xs text-stone-500">Thứ tự ải:</span>
                    <button
                      type="button"
                      disabled={isLocked || !canMoveUp}
                      onClick={onMoveUp}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ArrowUp size={14} /> Đưa lên
                    </button>
                    <button
                      type="button"
                      disabled={isLocked || !canMoveDown}
                      onClick={onMoveDown}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ArrowDown size={14} /> Đưa xuống
                    </button>
                  </div>
                ) : (
                  <span />
                )}

                {canDelete && (
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={onRequestDelete}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-400 transition-colors hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={14} /> Xóa ải này
                  </button>
                )}
              </div>
            )}

            {error && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {error}
              </p>
            )}
          </fieldset>
        </form>

        <div className="flex items-center justify-end gap-2 border-t border-stone-200 bg-stone-50/50 px-5 py-3.5">
          <button
            type="button"
            disabled={isLocked}
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            form="stage-editor-form"
            disabled={isLocked}
            className="cursor-pointer rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-stone-800 disabled:opacity-50"
          >
            {saving ? 'Đang lưu…' : 'Lưu ải'}
          </button>
        </div>
      </div>
    </div>
  );
}

function StageDetail({
  stage,
  busy,
  duplicating,
  inPlaylist,
  viewingPlaylistName,
  savingPlaylistStages,
  onToggleInPlaylist,
  onEditStage,
  onDuplicateStage,
  onAddQuestion,
  onEditQuestion,
  onImport,
  onDelete,
}: {
  stage: TeacherStageWithQuestions;
  busy: boolean;
  duplicating: boolean;
  inPlaylist?: boolean;
  viewingPlaylistName?: string;
  savingPlaylistStages?: boolean;
  onToggleInPlaylist?: () => void;
  onEditStage: () => void;
  onDuplicateStage: () => void;
  onDelete: (question: QuestionItem) => void;
} & Pick<ManagerProps, 'onAddQuestion' | 'onEditQuestion' | 'onImport'>) {
  const [search, setSearch] = useState('');
  const needle = search.trim().toLowerCase();
  const questions = needle
    ? stage.questions.filter((q) =>
        [
          q.prompt,
          q.correctAnswer,
          q.explanationVi,
          ...(q.options ?? []),
          ...(q.acceptedAnswers ?? []),
        ].some((value) => value?.toLowerCase().includes(needle)),
      )
    : stage.questions;

  const totalCount = stage.questions.length || stage.questionCount;

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight text-stone-900 sm:text-xl">
              {stage.title}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-stone-500">
              <span>{totalCount} câu hỏi</span>
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center gap-1.5 ${
                  stage.isPublished ? 'text-stone-600' : 'text-amber-700'
                }`}
              >
                <span
                  className={`size-1.5 rounded-full ${
                    stage.isPublished ? 'bg-emerald-500' : 'bg-stone-300'
                  }`}
                />
                {stage.isPublished ? 'Hiển thị' : 'Đang ẩn'}
              </span>
              {viewingPlaylistName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={inPlaylist ? 'font-medium text-emerald-700' : 'text-stone-400'}>
                    {inPlaylist
                      ? `Có trong “${viewingPlaylistName}”`
                      : `Chưa có trong “${viewingPlaylistName}”`}
                  </span>
                </>
              )}
            </div>
          </div>

          {onToggleInPlaylist && viewingPlaylistName && (
            <button
              type="button"
              disabled={busy || savingPlaylistStages}
              onClick={onToggleInPlaylist}
              className={`shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                inPlaylist
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              {inPlaylist ? '✓ Trong playlist' : '+ Thêm vào playlist'}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onAddQuestion()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-stone-800 disabled:opacity-50"
          >
            <Plus size={16} /> Thêm câu hỏi
          </button>
          {!stage.isRoyalArena && (
            <button
              type="button"
              disabled={busy}
              onClick={onImport}
              className="cursor-pointer rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
            >
              Nhập Word / Excel
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onEditStage}
            className="cursor-pointer rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
          >
            Sửa ải
          </button>
          {!stage.isRoyalArena && (
            <button
              type="button"
              disabled={busy}
              onClick={onDuplicateStage}
              title="Nhân bản bộ câu hỏi này thành một ải độc lập để chỉnh sửa hoặc tách đề"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
            >
              <Copy size={14} aria-hidden="true" />
              <span>{duplicating ? 'Đang nhân bản…' : 'Nhân bản ải'}</span>
            </button>
          )}
        </div>
      </div>

      {stage.questions.length === 0 ? (
        stage.isRoyalArena ? (
          <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 px-6 py-10 text-center">
            <p className="mx-auto max-w-md text-sm leading-relaxed text-stone-600">
              Ải Chung Kết tự động tổng hợp từ{' '}
              <strong className="font-semibold text-stone-900">{stage.questionCount} câu hỏi</strong>{' '}
              của các ải đang mở. Bạn vẫn có thể thêm câu hỏi riêng cho ải này nếu cần.
            </p>
            <div>
              <button
                type="button"
                disabled={busy}
                onClick={() => onAddQuestion()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-stone-800 disabled:opacity-50"
              >
                + Thêm câu hỏi mới
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 rounded-xl border border-dashed border-stone-200 bg-stone-50/50 px-6 py-12 text-center">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-stone-900">
                Ải này chưa có câu hỏi nào
              </h3>
              <p className="text-sm text-stone-500">
                Thêm từng câu hỏi mới hoặc nhập nhanh danh sách có sẵn từ Word / Excel.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => onAddQuestion()}
                className="cursor-pointer rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-stone-800 disabled:opacity-50"
              >
                + Thêm câu hỏi mới
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onImport}
                className="cursor-pointer rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
              >
                Nhập từ Word / Excel
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="relative">
            <Search
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-stone-400"
            />
            <input
              type="search"
              aria-label="Tìm câu hỏi"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm câu hỏi..."
              className="w-full rounded-xl border border-stone-200 bg-stone-50/60 py-2 pr-3.5 pl-9 text-sm text-stone-900 placeholder:text-stone-400 transition-colors focus:border-stone-900 focus:bg-white focus:outline-none"
            />
          </div>

          {questions.length === 0 ? (
            <p className="py-8 text-center text-sm text-stone-500">
              Không tìm thấy câu hỏi nào phù hợp.
            </p>
          ) : (
            <div className="space-y-3">
              {questions.map((question, index) => (
                <QuestionDetails
                  key={question.id}
                  question={question}
                  index={index}
                  actions={
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onEditQuestion(question)}
                        className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 disabled:opacity-50"
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onDelete(question)}
                        className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        Xóa
                      </button>
                    </>
                  }
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

type Removal = { stage: TeacherStageWithQuestions } | { question: QuestionItem };

export function StageQuestionManager({
  stages,
  selectedStage,
  isLoadingStages,
  viewingPlaylist,
  playlistStageIds,
  savingPlaylistStages = false,
  onToggleStageInPlaylist,
  onSelectStage,
  onImport,
  onAddQuestion,
  onEditQuestion,
  onRefreshStages,
  onNotify,
}: ManagerProps) {
  const [editor, setEditor] = useState<{ stageId?: string } | null>(null);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [saving, setSaving] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [sidebarFilter, setSidebarFilter] = useState<'all' | 'playlist'>('all');
  const detailRef = useRef<HTMLDivElement>(null);
  const busy = saving || duplicating || isLoadingStages;

  useEffect(() => {
    if (!removal) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !saving) {
        setRemoval(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [removal, saving]);

  async function mutate(action: () => Promise<unknown>, message: string) {
    setSaving(true);
    try {
      await action();
      onNotify('success', message);
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : 'Mất kết nối. Hãy kiểm tra lại danh sách ải.',
      );
    } finally {
      setRemoval(null);
      await onRefreshStages();
      setSaving(false);
    }
  }

  function remove(target: Removal) {
    if ('question' in target) {
      void mutate(() => deleteQuestion(target.question.id), 'Đã xóa câu hỏi khỏi ải.');
      return;
    }
    const { stage } = target;
    if (SEEDED_CORE_STAGE_IDS.has(stage.id) || stage.isRoyalArena) return;
    void mutate(async () => {
      const res = await fetch(`/api/teacher/stages?stageId=${encodeURIComponent(stage.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error(await parseApiError(res, 'Không thể xóa ải này.'));
    }, `Đã xóa ải “${stage.title}”.`);
  }

  function move(stageId: string, delta: number) {
    const next = stages.filter((stage) => !stage.isRoyalArena);
    const index = next.findIndex((stage) => stage.id === stageId);
    const target = index + delta;
    if (index < 0 || !next[index] || !next[target]) return;
    const orders = next.map((stage) => stage.sortOrder);
    for (let i = 1; i < orders.length; i++) orders[i] = Math.max(orders[i], orders[i - 1] + 1);
    [next[index], next[target]] = [next[target], next[index]];
    void mutate(async () => {
      for (const [i, stage] of next.entries()) {
        if (stage.sortOrder !== orders[i]) await saveStage(stage, stage, orders[i]);
      }
    }, 'Đã cập nhật thứ tự ải.');
  }

  async function duplicateStage(stage: TeacherStageWithQuestions) {
    if (stage.isRoyalArena || busy) return;
    setDuplicating(true);
    try {
      const result = await duplicateTeacherStage(stage.id);
      await onRefreshStages();
      onSelectStage(result.stage.id);
      onNotify(
        'success',
        `Đã nhân bản “${result.stage.title}” (${result.copiedQuestionCount} câu hỏi).`,
      );
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : 'Không thể kết nối để nhân bản phần câu hỏi.',
      );
    } finally {
      setDuplicating(false);
    }
  }

  const editingStage = editor?.stageId
    ? stages.find((stage) => stage.id === editor.stageId)
    : undefined;
  const nonArenaStages = stages.filter((stage) => !stage.isRoyalArena);
  const editingNonArenaIndex = editingStage
    ? nonArenaStages.findIndex((stage) => stage.id === editingStage.id)
    : -1;
  const editingProtected = Boolean(
    editingStage && (editingStage.isRoyalArena || SEEDED_CORE_STAGE_IDS.has(editingStage.id)),
  );

  const inPlaylistCount = playlistStageIds
    ? stages.filter((stage) => playlistStageIds.has(stage.id)).length
    : stages.length;
  const visibleStages =
    viewingPlaylist && sidebarFilter === 'playlist' && playlistStageIds
      ? stages.filter((stage) => playlistStageIds.has(stage.id))
      : stages;

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[290px_minmax(0,1fr)]">
      <aside className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-stone-900">Kho ải chung ({stages.length})</h2>
          <button
            type="button"
            disabled={busy}
            onClick={() => setEditor({})}
            className="cursor-pointer rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
          >
            + Tạo ải
          </button>
        </div>

        {viewingPlaylist && (
          <div
            role="group"
            aria-label="Lọc kho ải theo playlist"
            className="mb-3 grid grid-cols-2 rounded-xl bg-stone-100 p-0.5 text-xs"
          >
            <button
              type="button"
              aria-pressed={sidebarFilter === 'all'}
              onClick={() => setSidebarFilter('all')}
              className={`cursor-pointer rounded-lg px-2 py-1 transition-colors ${
                sidebarFilter === 'all'
                  ? 'bg-white font-semibold text-stone-900 shadow-xs'
                  : 'font-medium text-stone-600 hover:text-stone-900'
              }`}
            >
              Tất cả ({stages.length})
            </button>
            <button
              type="button"
              aria-pressed={sidebarFilter === 'playlist'}
              onClick={() => setSidebarFilter('playlist')}
              className={`cursor-pointer rounded-lg px-2 py-1 transition-colors ${
                sidebarFilter === 'playlist'
                  ? 'bg-white font-semibold text-stone-900 shadow-xs'
                  : 'font-medium text-stone-600 hover:text-stone-900'
              }`}
            >
              Trong playlist ({inPlaylistCount})
            </button>
          </div>
        )}

        {!visibleStages.length ? (
          <p role="status" className="py-4 text-center text-xs text-stone-500">
            {isLoadingStages
              ? 'Đang tải danh sách ải…'
              : sidebarFilter === 'playlist'
                ? 'Playlist này chưa chọn ải nào.'
                : 'Chưa có ải nào.'}
          </p>
        ) : (
          <ol className="space-y-1">
            {visibleStages.map((stage) => {
              const selected = selectedStage?.id === stage.id;
              const count = stage.questions.length || stage.questionCount;
              const inPlaylist = playlistStageIds ? playlistStageIds.has(stage.id) : stage.isPublished;
              return (
                <li
                  key={stage.id}
                  className={`flex items-center gap-1 rounded-xl transition-colors ${
                    selected
                      ? 'bg-stone-100 text-stone-900'
                      : 'text-stone-600 hover:bg-stone-50 hover:text-stone-900'
                  }`}
                >
                  {onToggleStageInPlaylist && (
                    <label className="flex shrink-0 cursor-pointer items-center py-2.5 pl-2.5">
                      <input
                        type="checkbox"
                        checked={inPlaylist}
                        disabled={busy || savingPlaylistStages}
                        onChange={() => onToggleStageInPlaylist(stage.id)}
                        aria-label={`Chọn ải ${stage.title} vào playlist ${viewingPlaylist?.name ?? ''}`}
                        className="size-4 cursor-pointer rounded accent-emerald-600 disabled:cursor-not-allowed"
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      onSelectStage(stage.id);
                      const detail = detailRef.current;
                      if (detail && detail.getBoundingClientRect().top > window.innerHeight / 2) {
                        detail.scrollIntoView({ block: 'start' });
                      }
                    }}
                    className={`flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 py-2.5 pr-3 text-left text-sm ${
                      onToggleStageInPlaylist ? 'pl-1.5' : 'pl-3'
                    } ${selected ? 'font-semibold text-stone-900' : ''}`}
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-1.5">
                      <span className="truncate">{stage.title}</span>
                      {!stage.isPublished && (
                        <span className="shrink-0 rounded bg-stone-200/80 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                          Đang ẩn
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-xs font-normal text-stone-400">
                      {count} câu
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </aside>

      <div ref={detailRef} className="min-w-0 scroll-mt-20">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
          {selectedStage ? (
            <StageDetail
              key={selectedStage.id}
              stage={selectedStage}
              busy={busy}
              duplicating={duplicating}
              inPlaylist={
                playlistStageIds ? playlistStageIds.has(selectedStage.id) : selectedStage.isPublished
              }
              viewingPlaylistName={viewingPlaylist?.name}
              savingPlaylistStages={savingPlaylistStages}
              onToggleInPlaylist={
                onToggleStageInPlaylist
                  ? () => onToggleStageInPlaylist(selectedStage.id)
                  : undefined
              }
              onEditStage={() => setEditor({ stageId: selectedStage.id })}
              onDuplicateStage={() => void duplicateStage(selectedStage)}
              onAddQuestion={onAddQuestion}
              onEditQuestion={onEditQuestion}
              onImport={onImport}
              onDelete={(question) => setRemoval({ question })}
            />
          ) : (
            <p className="py-10 text-center text-sm text-stone-500">
              {isLoadingStages ? 'Đang tải câu hỏi…' : 'Chọn hoặc tạo ải mới để bắt đầu.'}
            </p>
          )}
        </section>
      </div>

      {editor && (!editor.stageId || editingStage) && (
        <StageEditorModal
          key={editingStage?.id ?? 'new-stage'}
          stage={editingStage}
          busy={busy}
          canMoveUp={editingNonArenaIndex > 0}
          canMoveDown={
            editingNonArenaIndex >= 0 && editingNonArenaIndex < nonArenaStages.length - 1
          }
          canDelete={Boolean(editingStage && !editingProtected)}
          onMoveUp={() => editingStage && move(editingStage.id, -1)}
          onMoveDown={() => editingStage && move(editingStage.id, 1)}
          onRequestDelete={() => {
            if (!editingStage || editingProtected) return;
            setEditor(null);
            setRemoval({ stage: editingStage });
          }}
          onClose={() => setEditor(null)}
          onSaved={async (savedStage) => {
            await onRefreshStages();
            onSelectStage(savedStage.id);
            setEditor(null);
            onNotify('success', `Đã lưu ải “${savedStage.title}”.`);
          }}
        />
      )}

      {removal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !saving) setRemoval(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-remove-title"
            className="w-full max-w-md space-y-4 rounded-2xl border border-stone-200 bg-white p-6 text-stone-900 shadow-xl"
          >
            <div className="space-y-1.5">
              <h2 id="confirm-remove-title" className="text-base font-semibold text-stone-900">
                {'stage' in removal ? 'Xóa ải này?' : 'Xóa câu hỏi này?'}
              </h2>
              <p className="wrap-anywhere text-sm leading-relaxed text-stone-600">
                {'stage' in removal
                  ? `Toàn bộ câu hỏi và tiến độ của học sinh trong “${removal.stage.title}” sẽ bị xóa và không thể khôi phục.`
                  : removal.question.prompt}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setRemoval(null)}
                className="cursor-pointer rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => remove(removal)}
                className="cursor-pointer rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
              >
                {saving ? 'Đang xóa…' : 'Xóa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
