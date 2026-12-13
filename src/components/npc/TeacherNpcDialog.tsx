'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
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
      className={`flex items-start gap-3 rounded-lg border border-slate-700/80 bg-slate-900/80 p-3.5 ${className}`}
    >
      <img
        src={npcSpriteUrl || NPC_TEACHER_SPRITE}
        alt={npcName}
        className="pixel-art h-9 w-9 shrink-0 rounded-md bg-slate-800 p-0.5 object-contain"
      />
      <div className="min-w-0 flex-1 text-left">
        <p className="text-xs font-semibold text-amber-400">{npcName}</p>
        <div className="mt-0.5 text-sm leading-relaxed text-slate-200">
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
      if (e.key === 'Escape') {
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
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl border border-slate-700/90 bg-[#141b2b] p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={npcSpriteUrl || NPC_TEACHER_SPRITE}
              alt={npcName}
              className="pixel-art h-9 w-9 shrink-0 rounded-lg bg-slate-800 p-0.5 object-contain"
            />
            <div>
              <h2
                id="npc-tutorial-title"
                className="text-base font-bold text-slate-50"
              >
                Luật chơi nhanh
              </h2>
              <p className="text-xs text-slate-400">
                {playerName
                  ? `${npcName} chào ${playerName}`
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
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-300">
          <div>
            <p className="font-semibold text-slate-100">1. Di chuyển trong làng</p>
            <p className="mt-0.5 text-slate-400">
              Dùng phím A/D hoặc Mũi tên để chạy, Space để nhảy và E để vào cổng
              màn chơi.
            </p>
          </div>

          <div>
            <p className="font-semibold text-slate-100">2. Chiến đấu quái vật</p>
            <p className="mt-0.5 text-slate-400">
              Trả lời đúng câu hỏi Tiếng Anh 6 (trắc nghiệm, ghép chữ, sắp xếp
              câu) để tung đòn. Mỗi màn có 5 tim; câu sai sẽ có giải thích từ Cô
              Giáo AI.
            </p>
          </div>

          <div>
            <p className="font-semibold text-slate-100">3. Kỷ lục & Bảng xếp hạng</p>
            <p className="mt-0.5 text-slate-400">
              Hệ thống lưu điểm cao nhất ở từng màn. Em có thể chơi lại bất cứ
              lúc nào để nâng kỷ lục.
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => {
              playClick();
              handleFinish();
            }}
            className="h-9 cursor-pointer rounded-lg bg-amber-500 px-4 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
