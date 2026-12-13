'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Crown, Gamepad2, Sparkles, Swords, Volume2, X } from 'lucide-react';
import { BrassCornerPins } from '@/components/pixel/PixelFrame';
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
      draggable={false}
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
  badgeText,
  children,
  className = '',
}: NpcSpeechBoxProps) {
  return (
    <div
      className={`rpg-parchment relative flex items-start gap-3 p-3.5 text-[#1b120c] ${className}`}
    >
      <BrassCornerPins />
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[2px] border-2 border-[#1b120c] bg-[#fef3c7] p-1 shadow-[inset_1px_1px_0_#ffffff]">
        <TeacherPortrait
          npcSpriteUrl={npcSpriteUrl}
          npcName={npcName}
          className="pixel-art h-full w-full object-contain"
        />
      </div>
      <div className="min-w-0 flex-1 text-left">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="font-heading text-xs font-extrabold text-[#92400e] uppercase">
            {npcName}
          </p>
          {badgeText && (
            <span className="inline-flex items-center rounded-[2px] border border-[#1b120c] bg-[#fbbf24] px-1.5 py-0.5 font-pixel text-xs leading-none font-bold text-[#1b120c]">
              {badgeText}
            </span>
          )}
        </div>
        <div className="mt-1 text-sm leading-relaxed font-bold text-[#2c1810]">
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
      className="pixel-dither-backdrop fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="rpg-parchment animate-scroll-rise relative w-full max-w-lg p-4 sm:p-5"
      >
        <BrassCornerPins />

        {/* Classic 16-bit RPG NPC Dialogue Header Plaque */}
        <div className="rpg-wood-slim relative flex items-center justify-between gap-3 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            {/* Stepped Pixel Portrait Frame */}
            <div className="flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-[2px] border-2 border-[#1b120c] bg-[#fef3c7] p-1 shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d97706]">
              <TeacherPortrait
                npcSpriteUrl={npcSpriteUrl}
                npcName={npcName}
                className="pixel-art animate-pixel-bob h-full w-full object-contain"
              />
            </div>

            <div className="min-w-0">
              <span className="inline-flex items-center rounded-[2px] border border-[#1b120c] bg-[#fbbf24] px-2 py-0.5 font-pixel text-xs leading-none font-bold tracking-wider text-[#1b120c] uppercase">
                CUỘN THƯ CỐ VẤN HOÀNG GIA
              </span>
              <h2
                id="npc-tutorial-title"
                className="mt-1 truncate font-heading text-base leading-tight font-extrabold text-[#fff8e7] sm:text-lg"
              >
                Cẩm Nang Hiệp Sĩ
              </h2>
              <p className="truncate text-xs font-bold text-[#fcd34d]">
                {playerName
                  ? `${npcName} căn dặn Hiệp Sĩ ${playerName}`
                  : `Lời dặn từ ${npcName}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playClick();
              handleFinish();
            }}
            aria-label="Đóng cẩm nang"
            className="rpg-btn-tile pixel-arcade-btn inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center"
          >
            <X className="h-4 w-4 text-[#1b120c]" strokeWidth={2.6} />
          </button>
        </div>

        {/* Quest-Scroll Dialogue Speech Bubble */}
        <div className="pixel-carved-well mt-3 px-3.5 py-2.5 text-xs leading-relaxed font-bold text-[#2c1810] sm:text-sm">
          “Chào mừng{' '}
          <strong className="font-extrabold text-[#92400e]">
            {playerName || 'Hiệp Sĩ nhí'}
          </strong>
          ! Nắm vững 4 bí kíp điều khiển dưới đây để đánh bại quái vật ngữ pháp Tiếng Anh 6 nhé!”
        </div>

        {/* Quest-Scroll Control Keycaps Guide */}
        <div className="mt-3 space-y-2.5 text-sm">
          <div className="flex items-start gap-3 rounded-[2px] border-2 border-[#1b120c] bg-[#fffdf7] p-3 shadow-[inset_1px_1px_0_#ffffff,0_2px_0_#cbb084]">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border-2 border-[#1b120c] bg-[#dbeafe] text-[#1d4ed8]">
              <Gamepad2 className="h-4 w-4" strokeWidth={2.4} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-heading text-xs font-extrabold text-[#1b120c] uppercase sm:text-sm">
                1. Di Chuyển Trên Chiến Trường
              </p>
              <p className="mt-1 text-xs leading-relaxed font-bold text-[#3d2310] sm:text-sm">
                Nhấn phím <kbd className="pixel-keycap mx-0.5">←</kbd>
                <kbd className="pixel-keycap mx-0.5">→</kbd> hoặc{' '}
                <kbd className="pixel-keycap mx-0.5">A</kbd>
                <kbd className="pixel-keycap mx-0.5">D</kbd>. Trên điện thoại, chạm nút{' '}
                <kbd className="pixel-keycap mx-0.5">◀</kbd>
                <kbd className="pixel-keycap mx-0.5">▶</kbd> ở góc trái màn hình.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-[2px] border-2 border-[#1b120c] bg-[#fffdf7] p-3 shadow-[inset_1px_1px_0_#ffffff,0_2px_0_#cbb084]">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border-2 border-[#1b120c] bg-[#d1fae5] text-[#047857]">
              <Sparkles className="h-4 w-4" strokeWidth={2.4} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-heading text-xs font-extrabold text-[#1b120c] uppercase sm:text-sm">
                2. Nhảy Đội Khối Đáp Án Hạ Quái
              </p>
              <p className="mt-1 text-xs leading-relaxed font-bold text-[#3d2310] sm:text-sm">
                Chạy tới dưới khối <kbd className="pixel-keycap mx-0.5">A</kbd>–
                <kbd className="pixel-keycap mx-0.5">D</kbd> đúng rồi bấm{' '}
                <kbd className="pixel-keycap mx-0.5">SPACE</kbd> /{' '}
                <kbd className="pixel-keycap mx-0.5">↑</kbd> (hoặc nút{' '}
                <kbd className="pixel-keycap mx-0.5">JUMP</kbd>). Cũng có thể bấm nhanh{' '}
                <kbd className="pixel-keycap mx-0.5">1</kbd>–
                <kbd className="pixel-keycap mx-0.5">4</kbd> hoặc chạm thẳng vào khối!
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-[2px] border-2 border-[#1b120c] bg-[#fffdf7] p-3 shadow-[inset_1px_1px_0_#ffffff,0_2px_0_#cbb084]">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border-2 border-[#1b120c] bg-[#fef3c7] text-[#b45309]">
              <Volume2 className="h-4 w-4" strokeWidth={2.4} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-heading text-xs font-extrabold text-[#1b120c] uppercase sm:text-sm">
                3. Trợ Giúp Phát Âm &amp; Cô Giáo AI
              </p>
              <p className="mt-1 text-xs leading-relaxed font-bold text-[#3d2310] sm:text-sm">
                Nhấn <kbd className="pixel-keycap mx-0.5">R</kbd> để nghe đọc câu Tiếng Anh,{' '}
                <kbd className="pixel-keycap mx-0.5">H</kbd> để xem gợi ý ngữ pháp từ Cô Giáo.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-[2px] border-2 border-[#1b120c] bg-[#fffdf7] p-3 shadow-[inset_1px_1px_0_#ffffff,0_2px_0_#cbb084]">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border-2 border-[#1b120c] bg-[#fde68a] text-[#92400e]">
              <Crown className="h-4 w-4" strokeWidth={2.4} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-heading text-xs font-extrabold text-[#1b120c] uppercase sm:text-sm">
                4. Thu Thập 3 Sao &amp; Đăng Quang Quốc Vương
              </p>
              <p className="mt-1 text-xs leading-relaxed font-bold text-[#3d2310] sm:text-sm">
                Giữ chuỗi trả lời đúng liên tiếp để nhận trọn <strong>3 ★</strong>, gom xu vàng và vươn lên đỉnh <strong>Bảng Vàng</strong>!
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="hidden font-pixel text-base text-[#78472a] sm:inline">
            NHẤN [ENTER] HOẶC [ESC] ĐỂ ĐÓNG
          </span>
          <button
            type="button"
            onClick={() => {
              playClick();
              handleFinish();
            }}
            className="rpg-btn-gold pixel-arcade-btn ml-auto inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 px-5 font-heading text-sm font-extrabold tracking-wide uppercase sm:w-auto"
          >
            <Swords className="h-4 w-4 text-[#78350f]" strokeWidth={2.5} />
            <span>Sẵn Sàng Xuất Phát!</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
