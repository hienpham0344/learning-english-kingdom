'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
  ROYAL_RANK_LIST,
} from '@/lib/constants';
import { PixelButton, PixelFrame } from '@/components/pixel/PixelFrame';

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

/**
 * Reusable Pokemon / Stardew Valley 16-bit wood & gold NPC Cô Giáo dialogue box.
 */
export function NpcSpeechBox({
  npcName = DEFAULT_NPC_NAME,
  npcSpriteUrl = NPC_TEACHER_SPRITE,
  badgeText = 'NPC Dẫn Đường',
  children,
  className = '',
}: NpcSpeechBoxProps) {
  return (
    <PixelFrame
      variant="wood"
      className={`p-4 sm:p-5 ${className}`}
    >
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <div className="relative shrink-0">
          <div className="rounded-xl border-3 border-amber-300 bg-[#1a1228] p-1.5 shadow-lg">
            <img
              src={npcSpriteUrl || NPC_TEACHER_SPRITE}
              alt={npcName}
              className="pixel-art animate-rpg-float h-20 w-20 object-contain sm:h-24 sm:w-24"
            />
          </div>
          <span className="mt-1.5 block rounded bg-amber-400 px-2 py-0.5 text-center font-pixel text-sm font-bold tracking-wider text-slate-950 uppercase">
            {badgeText}
          </span>
        </div>

        <div className="min-w-0 flex-1 text-left">
          <div className="mb-1.5 inline-flex items-center gap-2 rounded-md border border-amber-400/60 bg-black/35 px-3 py-0.5">
            <span aria-hidden="true">✨</span>
            <span className="font-heading text-base font-extrabold text-amber-300 sm:text-lg">
              {npcName}
            </span>
          </div>
          <div className="text-lg leading-relaxed font-semibold text-amber-50">
            {children}
          </div>
        </div>
      </div>
    </PixelFrame>
  );
}

interface TeacherNpcDialogProps {
  open: boolean;
  npcName?: string;
  npcSpriteUrl?: string;
  playerName?: string;
  onClose: () => void;
}

interface TutorialStep {
  badge: string;
  title: string;
  body: string;
  highlights: string[];
  showRanks?: boolean;
}

export function TeacherNpcDialog({
  open,
  npcName = DEFAULT_NPC_NAME,
  npcSpriteUrl = NPC_TEACHER_SPRITE,
  playerName,
  onClose,
}: TeacherNpcDialogProps) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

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

  const greetingTarget = playerName ? `hiệp sĩ ${playerName}` : 'các hiệp sĩ lớp 6';

  const steps: TutorialStep[] = [
    {
      badge: 'Bước 1 / 3 • Bản Đồ Quái Vật',
      title: '🗺️ Chinh Phục Các Ải Tiếng Anh 6!',
      body: `Chào ${greetingTarget}! Trên Bản Đồ Tiểu Vương Quốc Phước Tân có nhiều ải Quái Vật Từ Vựng & Ngữ Pháp cùng Đấu Trường Hoàng Gia. Hãy tung chiêu qua 3 dạng thử thách cực vui:`,
      highlights: [
        '🎯 Trắc nghiệm A/B/C/D (bấm chọn hoặc phím 1–4)',
        '🧩 Ghép Chữ Cái 16-Bit (hoặc gõ phím không lo lỗi Unikey!)',
        '📜 Sắp Xếp Từ Thành Câu + nút 🔊 Nghe đọc tiếng Anh chuẩn',
      ],
    },
    {
      badge: 'Bước 2 / 3 • Sinh Tồn & Cô Giáo AI',
      title: '❤️ 5 Tim Sinh Mệnh • 🔥 Combo • 💡 Hỏi Cô Giáo AI',
      body: 'Mỗi trận chiến em có 5 Tim ❤️. Trả lời đúng liên tiếp sẽ kích hoạt 🔥 Combo Lửa giúp nhân điểm thưởng và chém bay HP quái vật!',
      highlights: [
        '💔 Trả lời sai chỉ mất 1 Tim — hết 5 Tim có thể 🔄 Phục Thù Ngay!',
        '✨ Khi gặp câu khó bị sai, hãy bấm "Hỏi Cô Giáo AI giải thích kỹ hơn" để hiểu bài ngay tại trận!',
      ],
    },
    {
      badge: 'Bước 3 / 3 • Ngai Vàng Hoàng Gia',
      title: '👑 Đua Điểm Kỷ Lục — Đăng Quang Quốc Vương!',
      body: 'Tổng điểm của em bằng tổng KỶ LỤC CAO NHẤT ở từng ải (đánh lại thoải mái để phá kỷ lục, không sợ tụt điểm!). Leo lên Bảng Phong Thần với 6 Bậc Tước Hiệu:',
      highlights: [],
      showRanks: true,
    },
  ];

  const currentStep = steps[stepIndex];
  const isLastStep = stepIndex === steps.length - 1;

  const handleFinish = () => {
    markTutorialSeen();
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="npc-tutorial-title"
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/80 p-3 backdrop-blur-sm sm:p-6"
    >
      <PixelFrame
        variant="wood"
        className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto p-5 sm:p-7"
      >
        {/* Header with NPC Portrait */}
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <div className="shrink-0 text-center">
            <div className="rounded-xl border-3 border-amber-300 bg-[#19132b] p-2 shadow-xl">
              <img
                src={npcSpriteUrl || NPC_TEACHER_SPRITE}
                alt={npcName}
                className="pixel-art animate-rpg-float h-24 w-24 object-contain sm:h-28 sm:w-28"
              />
            </div>
            <span className="mt-2 inline-block rounded-md bg-amber-400 px-2.5 py-0.5 font-heading text-xs font-extrabold text-slate-950">
              {npcName}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <span className="inline-block rounded-md border border-amber-300/60 bg-black/40 px-2.5 py-1 font-pixel text-base tracking-wider text-amber-300 uppercase">
              {currentStep.badge}
            </span>

            <h2
              id="npc-tutorial-title"
              className="mt-2 text-xl font-extrabold text-white sm:text-2xl"
            >
              {currentStep.title}
            </h2>

            <p className="mt-2.5 text-lg leading-relaxed font-semibold text-amber-50">
              {currentStep.body}
            </p>

            {currentStep.highlights.length > 0 && (
              <ul className="mt-3 space-y-2 rounded-xl border-2 border-amber-500/40 bg-black/35 p-3.5 text-base font-bold text-amber-100 sm:text-lg">
                {currentStep.highlights.map((item) => (
                  <li key={item} className="leading-snug">
                    {item}
                  </li>
                ))}
              </ul>
            )}

            {currentStep.showRanks && (
              <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl border-2 border-amber-400/40 bg-black/40 p-3 sm:grid-cols-2">
                {ROYAL_RANK_LIST.map((rank) => (
                  <div
                    key={rank.id}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${rank.badgeBg} ${rank.badgeBorder}`}
                  >
                    <span className="text-xl" aria-hidden="true">
                      {rank.emoji}
                    </span>
                    <div className="min-w-0">
                      <p className={`text-sm font-extrabold ${rank.textColor}`}>
                        {rank.titleVi}
                      </p>
                      <p className="truncate text-xs font-semibold text-slate-300">
                        {rank.subtitleVi}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t-2 border-amber-500/30 pt-4">
          {/* Step Dots */}
          <div className="flex items-center gap-2">
            {steps.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Bước ${idx + 1}`}
                onClick={() => setStepIndex(idx)}
                className={`h-3.5 cursor-pointer rounded-full transition-all ${
                  idx === stepIndex
                    ? 'w-8 bg-amber-300'
                    : 'w-3.5 bg-amber-900/80 hover:bg-amber-600'
                }`}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <PixelButton
              variant="slate"
              size="sm"
              onClick={handleFinish}
            >
              Bỏ qua
            </PixelButton>

            {stepIndex > 0 && (
              <PixelButton
                variant="wood"
                size="sm"
                onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
              >
                ◀ Trước
              </PixelButton>
            )}

            {isLastStep ? (
              <PixelButton
                variant="emerald"
                size="md"
                onClick={handleFinish}
              >
                ⚔️ Sẵn sàng chiến đấu!
              </PixelButton>
            ) : (
              <PixelButton
                variant="gold"
                size="md"
                onClick={() =>
                  setStepIndex((prev) => Math.min(steps.length - 1, prev + 1))
                }
              >
                Tiếp ▶
              </PixelButton>
            )}
          </div>
        </div>
      </PixelFrame>
    </div>,
    document.body,
  );
}
