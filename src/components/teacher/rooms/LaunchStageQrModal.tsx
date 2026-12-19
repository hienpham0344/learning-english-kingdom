'use client';

import React, { useEffect, useMemo, useState, type FormEvent } from 'react';
import { QrCode, Sparkles, Swords, X } from 'lucide-react';
import {
  GAME_ROOM_MODES,
  GAME_ROOM_MODE_META,
  type CreateStageGameRoomResponse,
  type GameRoomMode,
  type StageGameRoomDetail,
  type StageGameRoomSummary,
} from '@/types/game-room';
import type { QuestionItem, StageSummary } from '@/types/kingdom';
import {
  buildCreateRoomPayload,
  buildDefaultPresetName,
  createTeacherStageRoom,
  isSameClassName,
  mergeQuickClassNames,
  toRoomDetailPreview,
} from './room-helpers';
import { RoomQrProjectorStep } from './RoomQrProjectorStep';

export type LaunchStageModalStep = 'configure' | 'project';

export type LaunchableStageInfo = Pick<
  StageSummary,
  'id' | 'title' | 'questionCount' | 'monsterName' | 'monsterSprite'
> & {
  slug?: string;
  description?: string;
  sortOrder?: number;
  monsterSpriteUrl?: string;
  isRoyalArena?: boolean;
  isPublished?: boolean;
  questions?: QuestionItem[];
};

export interface LaunchStageQrModalProps {
  isOpen: boolean;
  stage: LaunchableStageInfo;
  initialStep?: LaunchStageModalStep;
  initialRoom?: StageGameRoomDetail | StageGameRoomSummary | null;
  initialClassName?: string;
  initialGameMode?: GameRoomMode;
  knownClassNames?: readonly string[];
  existingStageRooms?: readonly StageGameRoomSummary[];
  canLaunchStage?: boolean;
  initialQrDataUrl?: string;
  origin?: string;
  onClose: () => void;
  onRoomCreated?: (result: CreateStageGameRoomResponse) => void | Promise<void>;
  onRoomSnapshotUpdated?: (room: StageGameRoomDetail) => void;
  onNotify?: (type: 'success' | 'error', message: string) => void;
}

function pickNextClassChip(
  currentClassName: string,
  chips: readonly string[],
  existingRooms: readonly StageGameRoomSummary[],
): string {
  const openNames = existingRooms
    .filter((room) => room.status === 'open')
    .map((room) => room.className);
  const currentIdx = chips.findIndex((chip) => isSameClassName(chip, currentClassName));
  const ordered =
    currentIdx >= 0
      ? [...chips.slice(currentIdx + 1), ...chips.slice(0, currentIdx)]
      : [...chips];

  const unopened = ordered.find(
    (chip) =>
      !isSameClassName(chip, currentClassName) &&
      !openNames.some((openName) => isSameClassName(openName, chip)),
  );
  if (unopened) return unopened;

  return ordered.find((chip) => !isSameClassName(chip, currentClassName)) ?? '';
}

export function LaunchStageQrModal({
  isOpen,
  stage,
  initialStep,
  initialRoom = null,
  initialClassName,
  initialGameMode = 'knight',
  knownClassNames,
  existingStageRooms = [],
  canLaunchStage = true,
  initialQrDataUrl,
  origin,
  onClose,
  onRoomCreated,
  onRoomSnapshotUpdated,
  onNotify,
}: LaunchStageQrModalProps) {
  const classChips = useMemo(
    () =>
      mergeQuickClassNames(
        knownClassNames,
        initialClassName ? [initialClassName] : undefined,
      ),
    [initialClassName, knownClassNames],
  );

  const fallbackStageSummary: StageSummary = useMemo(
    () => ({
      id: stage.id,
      slug: stage.slug ?? stage.id,
      title: stage.title,
      description: stage.description ?? '',
      sortOrder: stage.sortOrder ?? 0,
      monsterName: stage.monsterName,
      monsterSprite: stage.monsterSprite,
      monsterSpriteUrl: stage.monsterSpriteUrl ?? `/world/monsters/${stage.monsterSprite}.png`,
      isRoyalArena: stage.isRoyalArena ?? false,
      isPublished: stage.isPublished ?? true,
      questionCount: stage.questions?.length || stage.questionCount,
      bestScore: 0,
      stars: 0,
      cleared: false,
    }),
    [stage],
  );

  const [step, setStep] = useState<LaunchStageModalStep>(
    initialStep ?? (initialRoom ? 'project' : 'configure'),
  );
  const [activeRoom, setActiveRoom] = useState<StageGameRoomDetail | null>(() =>
    initialRoom ? toRoomDetailPreview(initialRoom, fallbackStageSummary) : null,
  );
  const [reusedExisting, setReusedExisting] = useState(false);
  const [className, setClassName] = useState(
    () => initialClassName?.trim() || initialRoom?.className || classChips[0] || 'Lớp 6A1',
  );
  const [gameMode, setGameMode] = useState<GameRoomMode>(
    () => initialRoom?.gameMode ?? initialGameMode,
  );
  const [saveAsPreset, setSaveAsPreset] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, submitting]);

  if (!isOpen) return null;

  const questionTotal = stage.questions ? stage.questions.length : stage.questionCount;
  const displayQuestionCount =
    step === 'project' && activeRoom ? activeRoom.questionCount : questionTotal;
  const displayStageTitle =
    step === 'project' && activeRoom ? activeRoom.stageTitle : stage.title;

  async function handleCreateRoom(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;

    let payload;
    try {
      payload = buildCreateRoomPayload({
        stageId: stage.id,
        stageTitle: stage.title,
        className,
        gameMode,
        saveAsPreset,
        presetName,
      });
    } catch (validationError) {
      setError(
        validationError instanceof Error
          ? validationError.message
          : 'Vui lòng kiểm tra thông tin phòng chơi.',
      );
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const response = await createTeacherStageRoom(payload);
      setActiveRoom(response.room);
      setReusedExisting(response.reusedExisting);
      setStep('project');
      await onRoomCreated?.(response);
      onNotify?.(
        'success',
        response.reusedExisting
          ? `Đã mở lại mã QR phòng ${response.room.className} (${response.room.roomCode}).`
          : `Đã mở phòng ${response.room.className} · Mã ${response.room.roomCode}.`,
      );
    } catch (apiError) {
      setError(
        apiError instanceof Error && !(apiError instanceof TypeError)
          ? apiError.message
          : 'Không thể kết nối máy chủ để tạo mã QR.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleSwitchToAnotherClass() {
    if (activeRoom) {
      const suggested = pickNextClassChip(activeRoom.className, classChips, existingStageRooms);
      setClassName(suggested);
    }
    setSaveAsPreset(false);
    setPresetName('');
    setError('');
    setStep('configure');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="launch-stage-qr-title"
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white font-sans text-stone-900 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-5 py-4 sm:px-6">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
                <QrCode size={12} aria-hidden="true" />
                {step === 'configure'
                  ? 'Bước 1 / 2 · Chọn Lớp & Kiểu Game'
                  : 'Bước 2 / 2 · Chiếu Mã QR vào thẳng Game'}
              </span>
              <span className="font-medium text-stone-500 tabular-nums">
                {displayQuestionCount} câu hỏi
              </span>
            </div>
            <h2
              id="launch-stage-qr-title"
              className="truncate text-base font-semibold text-stone-900 sm:text-lg"
            >
              {displayStageTitle}
            </h2>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại mở phòng QR"
            className="cursor-pointer rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700 disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {step === 'project' && activeRoom ? (
          <>
            <div className="overflow-y-auto p-5 sm:p-6">
              <RoomQrProjectorStep
                room={activeRoom}
                reusedExisting={reusedExisting}
                canLaunchAnotherClass={canLaunchStage}
                initialQrDataUrl={initialQrDataUrl}
                origin={origin}
                onSwitchClass={handleSwitchToAnotherClass}
                onRoomSnapshotUpdated={(updated) => {
                  setActiveRoom(updated);
                  onRoomSnapshotUpdated?.(updated);
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-stone-200 bg-stone-50/60 px-5 py-3.5 sm:px-6">
              <p className="text-xs text-stone-500">
                Phòng vẫn tiếp tục mở khi đóng cửa sổ này.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-stone-800 sm:text-sm"
              >
                Xong
              </button>
            </div>
          </>
        ) : (
          <>
            <form
              id="launch-stage-room-form"
              onSubmit={handleCreateRoom}
              className="overflow-y-auto p-5 sm:p-6"
            >
              <fieldset disabled={submitting} className="min-w-0 space-y-5">
                {activeRoom && (
                  <div
                    role="status"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900"
                  >
                    <span>
                      Phòng <strong>{activeRoom.className}</strong> (Mã:{' '}
                      <span className="font-mono font-semibold">{activeRoom.roomCode}</span>) vẫn
                      đang mở song song.
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep('project')}
                      className="cursor-pointer font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                    >
                      Quay lại mã QR {activeRoom.className}
                    </button>
                  </div>
                )}

                <div className="space-y-2.5">
                  <div>
                    <label
                      htmlFor="launch-room-class-input"
                      className="block text-sm font-semibold text-stone-900"
                    >
                      1. Chọn lớp học
                    </label>
                    <p className="mt-0.5 text-xs text-stone-500">
                      Mở song song — lưu bảng điểm riêng cho từng lớp, không đè lớp trước
                    </p>
                  </div>

                  <div
                    role="group"
                    aria-label="Chọn nhanh lớp học"
                    className="flex flex-wrap gap-1.5"
                  >
                    {classChips.map((chip) => {
                      const selected = isSameClassName(className, chip);
                      return (
                        <button
                          key={chip}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            setClassName(chip);
                            if (error) setError('');
                          }}
                          className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                            selected
                              ? 'border-emerald-600 bg-emerald-600 font-semibold text-white'
                              : 'border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300 hover:bg-stone-100 hover:text-stone-900'
                          }`}
                        >
                          {chip}
                        </button>
                      );
                    })}
                  </div>

                  <input
                    id="launch-room-class-input"
                    type="text"
                    maxLength={48}
                    value={className}
                    onChange={(event) => {
                      setClassName(event.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Hoặc nhập tên lớp khác (ví dụ: Lớp 6A5, Nhóm Bồi Dưỡng…)"
                    className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
                  />
                </div>

                <div className="space-y-2.5">
                  <span className="block text-sm font-semibold text-stone-900">
                    2. Chọn kiểu game cho bộ câu hỏi này
                  </span>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {GAME_ROOM_MODES.map((mode) => {
                      const meta = GAME_ROOM_MODE_META[mode];
                      const selected = gameMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setGameMode(mode)}
                          className={`flex cursor-pointer flex-col items-start gap-1.5 rounded-xl border p-3.5 text-left transition-colors ${
                            selected
                              ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-inset ring-emerald-600/30'
                              : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50/70'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-900">
                              {mode === 'knight' ? (
                                <Swords size={15} className="text-emerald-700" aria-hidden="true" />
                              ) : (
                                <Sparkles size={15} className="text-amber-600" aria-hidden="true" />
                              )}
                              {meta.shortLabelVi}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                selected
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-stone-100 text-stone-600'
                              }`}
                            >
                              {mode === 'knight' ? 'Đi cảnh 16-bit' : 'Đua phản xạ'}
                            </span>
                          </div>
                          <span className="text-xs font-medium text-stone-700">{meta.labelVi}</span>
                          <span className="text-xs leading-relaxed text-stone-500">
                            {meta.descriptionVi}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5">
                  <label className="flex cursor-pointer items-center justify-between gap-3">
                    <span className="text-xs font-medium text-stone-800 sm:text-sm">
                      Lưu làm Gói mẫu để tiết sau phát lại 1 chạm
                    </span>
                    <input
                      type="checkbox"
                      checked={saveAsPreset}
                      onChange={(event) => setSaveAsPreset(event.target.checked)}
                      className="size-4 accent-emerald-600"
                    />
                  </label>

                  {saveAsPreset && (
                    <div className="space-y-1 pt-1">
                      <label
                        htmlFor="launch-room-preset-name"
                        className="block text-xs font-medium text-stone-600"
                      >
                        Tên gói mẫu (tùy chọn)
                      </label>
                      <input
                        id="launch-room-preset-name"
                        type="text"
                        maxLength={80}
                        value={presetName}
                        onChange={(event) => setPresetName(event.target.value)}
                        placeholder={buildDefaultPresetName(
                          stage.title,
                          className || 'Lớp 6A1',
                          gameMode,
                        )}
                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none sm:text-sm"
                      />
                    </div>
                  )}
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {error}
                  </p>
                )}
              </fieldset>
            </form>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-stone-200 bg-stone-50/60 px-5 py-3.5 sm:px-6">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="cursor-pointer rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                form="launch-stage-room-form"
                disabled={submitting || !className.trim()}
                className="cursor-pointer rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submitting ? 'Đang tạo Mã QR…' : 'Tạo Mã QR ngay →'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
