'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Crown, Play, Sparkles, X } from 'lucide-react';
import { DEFAULT_NPC_NAME, NPC_TEACHER_SPRITE } from '@/lib/constants';
import { playClick } from '@/lib/sound-8bit';

export const TUTORIAL_STORAGE_KEY = 'pt_seen_tutorial';

export function hasSeenTutorial(): boolean {
  if (typeof window === 'undefined') {
    return true;
  }
  try {
    return window.localStorage.getItem(TUTORIAL_STORAGE_KEY) === 'true';
  } catch {
    return true;
  }
}

export function markTutorialSeen(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(TUTORIAL_STORAGE_KEY, 'true');
  } catch {
    // Ignore private mode errors
  }
}

function TeacherPortrait({
  npcSpriteUrl,
  npcName,
  className,
}: {
  npcSpriteUrl?: string;
  npcName: string;
  className?: string;
}) {
  const [actorFailed, setActorFailed] = useState(false);

  useEffect(() => {
    setActorFailed(false);
  }, [npcSpriteUrl]);

  const useWorldTeacher =
    (!npcSpriteUrl || npcSpriteUrl === NPC_TEACHER_SPRITE) && !actorFailed;
  const src = useWorldTeacher
    ? '/world/actors/teacher.png'
    : npcSpriteUrl || NPC_TEACHER_SPRITE;

  return (
    <img
      src={src}
      onError={() => {
        if (!actorFailed) setActorFailed(true);
      }}
      alt={npcName}
      className={className}
    />
  );
}

interface NpcSpeechBoxProps {
  npcName?: string;
  npcSpriteUrl?: string;
  badgeText?: string;
  children: React.ReactNode;
  className?: string;
}

export function NpcSpeechBox({
  npcName = DEFAULT_NPC_NAME,
  npcSpriteUrl = NPC_TEACHER_SPRITE,
  children,
  className = '',
}: NpcSpeechBoxProps) {
  return (
    <div
      className={`flex items-start gap-3 rounded-2xl border-2 border-sky-200 bg-[#fffdf8] p-3.5 text-slate-800 shadow-[0_4px_0_#cbd5e1] ${className}`}
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-amber-200 bg-amber-50 p-1">
        <TeacherPortrait
          npcSpriteUrl={npcSpriteUrl}
          npcName={npcName}
          className="pixel-art h-full w-full object-contain"
        />
      </div>
      <div className="min-w-0 flex-1 text-left">
        <p className="text-xs font-extrabold text-sky-700">{npcName}</p>
        <div className="mt-0.5 text-sm leading-relaxed font-semibold text-slate-700">
          {children}
        </div>
      </div>
    </div>
  );
}

interface TeacherNpcDialogProps {
  open: boolean;
  npcName?: string;
  npcSpriteUrl?: string;
  playerName?: string;
  onClose: () => void;
}

export function TeacherNpcDialog({
  open,
  npcName = DEFAULT_NPC_NAME,
  npcSpriteUrl = NPC_TEACHER_SPRITE,
  playerName,
  onClose,
}: TeacherNpcDialogProps) {
  const handleFinish = () => {
    markTutorialSeen();
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        handleFinish();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="npc-tutorial-title"
      onClick={handleFinish}
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-scroll-rise w-full max-w-md rounded-2xl border-2 border-sky-200 bg-white p-5 shadow-[0_8px_0_rgba(14,165,233,0.2)] sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-amber-200 bg-amber-50 p-1">
              <TeacherPortrait
                npcSpriteUrl={npcSpriteUrl}
                npcName={npcName}
                className="pixel-art h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h2
                id="npc-tutorial-title"
                className="truncate text-base font-extrabold text-slate-900 sm:text-lg"
              >
                Cách chơi siêu tốc
              </h2>
              <p className="truncate text-xs font-bold text-sky-600">
                {playerName
                  ? `${npcName} hướng dẫn ${playerName}`
                  : `Hướng dẫn từ ${npcName}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playClick();
              handleFinish();
            }}
            aria-label="Đóng"
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 border-slate-200 bg-white text-slate-600 shadow-[0_3px_0_#cbd5e1] transition hover:bg-slate-50 active:translate-y-[2px] active:shadow-none"
          >
            <X className="h-4 w-4" strokeWidth={2.4} />
          </button>
        </div>

        <div className="mt-4 space-y-2.5 text-sm">
          <div className="flex items-start gap-3 rounded-xl border-2 border-sky-100 bg-[#fffdf8] p-3">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
              <Play className="h-4 w-4 fill-current" strokeWidth={2.2} />
            </div>
            <div>
              <p className="font-extrabold text-slate-900">
                1. Chọn ải trên bản đồ
              </p>
              <p className="mt-0.5 text-xs leading-relaxed font-semibold text-slate-600 sm:text-sm">
                Chạm vào 1 vùng đất (hoặc nhấn phím số 1 – 6) để vào ngay đường
                chạy cỏ phẳng sạch mắt.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border-2 border-emerald-100 bg-[#fffdf8] p-3">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <Sparkles className="h-4 w-4" strokeWidth={2.3} />
            </div>
            <div>
              <p className="font-extrabold text-slate-900">
                2. Nhảy húc khối [?] hạ quái
              </p>
              <p className="mt-0.5 text-xs leading-relaxed font-semibold text-slate-600 sm:text-sm">
                Đọc câu hỏi trên bầu trời, dùng phím Trái/Phải chạy tới dưới
                khối [?] mang đáp án đúng rồi nhấn Space (hoặc Mũi tên lên) nhảy
                húc gạch bắn hạ quái! Nhấn R để nghe đọc, H để hỏi Cô Giáo AI.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border-2 border-amber-100 bg-[#fffdf8] p-3">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <Crown className="h-4 w-4" strokeWidth={2.3} />
            </div>
            <div>
              <p className="font-extrabold text-slate-900">
                3. Qua 10 câu chạm Cờ Đích
              </p>
              <p className="mt-0.5 text-xs leading-relaxed font-semibold text-slate-600 sm:text-sm">
                Chạm Cờ Đích cuối màn để lưu kỷ lục cao nhất và vươn lên ngôi
                Quốc Vương toàn trường!
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => {
              playClick();
              handleFinish();
            }}
            className="inline-flex h-11 cursor-pointer items-center justify-center rounded-xl border-2 border-emerald-600 bg-emerald-500 px-5 text-sm font-extrabold text-white shadow-[0_4px_0_#059669] transition hover:bg-emerald-400 active:translate-y-[3px] active:shadow-none"
          >
            Sẵn sàng chơi ngay!
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
