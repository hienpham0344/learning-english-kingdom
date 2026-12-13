'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Compass, Swords, Trophy, X } from 'lucide-react';
import { DEFAULT_NPC_NAME, NPC_TEACHER_SPRITE } from '@/lib/constants';
import { playClick } from '@/lib/sound-8bit';
import { BrassCornerPins } from '@/components/pixel/PixelFrame';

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
      className={`flex items-start gap-3 rounded-xl border-2 border-[#d4b483] bg-[#fffaf0] p-3.5 text-[#2d190b] shadow-[inset_0_1px_0_#ffffff,0_3px_0_#b59668] ${className}`}
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-[#854d0e] bg-gradient-to-b from-[#fef3c7] to-[#fde68a] p-1 shadow-[0_2px_0_#713f12]">
        <TeacherPortrait
          npcSpriteUrl={npcSpriteUrl}
          npcName={npcName}
          className="pixel-art h-full w-full object-contain"
        />
      </div>
      <div className="min-w-0 flex-1 text-left">
        <p className="text-xs font-extrabold text-[#9a3412]">{npcName}</p>
        <div className="mt-0.5 text-sm leading-relaxed font-semibold text-[#3d2310]">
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
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#1a0f07]/70 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-scroll-rise flex max-h-[90dvh] w-full max-w-md flex-col"
      >
        {/* Carved Walnut-Oak Header Banner */}
        <div className="rpg-wood relative z-20 mx-auto -mb-3 flex w-[92%] items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
          <BrassCornerPins />
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-[#eab308] bg-gradient-to-b from-[#fef3c7] to-[#fde68a] p-0.5 shadow-inner">
              <TeacherPortrait
                npcSpriteUrl={npcSpriteUrl}
                npcName={npcName}
                className="pixel-art h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h2
                id="npc-tutorial-title"
                className="truncate text-base font-extrabold text-[#fffbeb]"
              >
                Cẩm nang hiệp sĩ
              </h2>
              <p className="truncate text-xs font-bold text-[#fcd34d]">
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
            className="rpg-btn-wood inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl"
          >
            <X className="h-4 w-4 text-[#fdf3df]" strokeWidth={2.4} />
          </button>
        </div>

        {/* Warm Cream Adventure Parchment Body */}
        <div className="rpg-parchment overflow-y-auto rounded-2xl px-5 pt-6 pb-5 text-[#2d190b]">
          <BrassCornerPins />

          <div className="space-y-2.5 text-sm leading-relaxed">
            <div className="flex items-start gap-3 rounded-xl border-2 border-[#d9be91] bg-[#fffaf0]/90 p-3">
              <Compass
                className="mt-0.5 h-5 w-5 shrink-0 text-[#b45309]"
                strokeWidth={2.3}
              />
              <div>
                <p className="font-extrabold text-[#2d190b]">
                  1. Khám phá ngôi làng
                </p>
                <p className="mt-0.5 text-xs leading-relaxed font-semibold text-[#5a3d24] sm:text-sm">
                  Dùng phím A/D hoặc Mũi tên để chạy, Space để nhảy và phím E
                  (hoặc chạm cổng) để tiến vào từng ải.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border-2 border-[#d9be91] bg-[#fffaf0]/90 p-3">
              <Swords
                className="mt-0.5 h-5 w-5 shrink-0 text-[#059669]"
                strokeWidth={2.3}
              />
              <div>
                <p className="font-extrabold text-[#2d190b]">
                  2. Giao chiến quái vật
                </p>
                <p className="mt-0.5 text-xs leading-relaxed font-semibold text-[#5a3d24] sm:text-sm">
                  Trả lời đúng câu hỏi Tiếng Anh 6 (trắc nghiệm, ghép chữ, xếp
                  câu) để tung kiếm. Mỗi ải có 5 tim và Cô Giáo AI luôn sẵn sàng
                  gợi ý khi em làm sai.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border-2 border-[#d9be91] bg-[#fffaf0]/90 p-3">
              <Trophy
                className="mt-0.5 h-5 w-5 shrink-0 text-[#d97706]"
                strokeWidth={2.3}
              />
              <div>
                <p className="font-extrabold text-[#2d190b]">
                  3. Kỷ lục & Bảng vàng Phong Thần
                </p>
                <p className="mt-0.5 text-xs leading-relaxed font-semibold text-[#5a3d24] sm:text-sm">
                  Vương quốc lưu kỷ lục cao nhất ở mỗi ải. Em có thể luyện lại
                  bất cứ lúc nào để vươn lên ngôi Quốc Vương!
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => {
                playClick();
                handleFinish();
              }}
              className="rpg-btn-emerald h-10 cursor-pointer rounded-xl px-5 text-sm font-extrabold"
            >
              Đã hiểu, lên đường!
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
