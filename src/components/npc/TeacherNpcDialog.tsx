'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Gamepad2, Swords } from 'lucide-react';
import { ModalShell } from '@/components/layout/ModalShell';
import { PixelBadge, PixelButton, PixelFrame } from '@/components/pixel/PixelFrame';
import { DEFAULT_NPC_NAME, NPC_TEACHER_SPRITE } from '@/lib/constants';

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

export function TeacherPortrait({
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

  const src = actorFailed
    ? NPC_TEACHER_SPRITE
    : !npcSpriteUrl || npcSpriteUrl === NPC_TEACHER_SPRITE
      ? '/world/actors/teacher.png'
      : npcSpriteUrl;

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

export function TeacherGreeting({
  npcName,
  npcSpriteUrl,
  children,
}: {
  npcName: string;
  npcSpriteUrl: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 rounded-[2px] border-2 border-[#c8a064] bg-[#f6e7c8] p-2.5">
      <TeacherPortrait
        npcName=""
        npcSpriteUrl={npcSpriteUrl}
        className="pixel-art h-11 w-11 shrink-0 object-contain"
      />
      <div className="min-w-0 text-sm leading-[1.4] wrap-anywhere">
        <p className="truncate font-heading font-bold text-[#85400e]">{npcName}</p>
        {children}
      </div>
    </div>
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
    <PixelFrame
      variant="parchment"
      className={`flex items-center gap-3 rounded-[2px] p-4 text-[#1b120c] ${className}`}
    >
      <TeacherPortrait
        npcSpriteUrl={npcSpriteUrl}
        npcName={npcName}
        className="pixel-art h-12 w-12 shrink-0 rounded-[2px] border-2 border-[#472817] bg-[#f6e7c8] object-contain"
      />
      <div className="min-w-0 flex-1 text-left text-sm leading-[1.4] wrap-anywhere">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-heading font-bold text-[#92400e]">{npcName}</p>
          {badgeText && <PixelBadge variant="gold">{badgeText}</PixelBadge>}
        </div>
        <div className="mt-1">{children}</div>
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

const controls = [
  { keys: ['A / D', '← / →'], action: 'Di chuyển sang trái hoặc phải.' },
  { keys: ['W', '↑', 'Space'], action: 'Nhảy lên để húc khối đáp án.' },
  { keys: ['1 – 6'], action: 'Trong trận, chọn nhanh khối đáp án theo số thứ tự.' },
  { keys: ['R', 'H'], action: 'Nhấn R để nghe câu hỏi, H để hỏi cô khi có gợi ý.' },
  { keys: ['1 – 9'], action: 'Trên bản đồ, vào ải đang mở theo số thứ tự.' },
  {
    keys: ['Chạm màn hình'],
    action: 'Dùng nút di chuyển và nhảy, hoặc chạm thẳng vào khối đáp án.',
  },
];

export function TeacherNpcDialog({
  open,
  npcName = DEFAULT_NPC_NAME,
  npcSpriteUrl = NPC_TEACHER_SPRITE,
  playerName,
  onClose,
}: TeacherNpcDialogProps) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  const handleClose = useCallback(() => {
    markTutorialSeen();
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    // ModalShell focuses its heading. Leave Enter on buttons to native activation.
    const confirmOnEnter = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing) return;
      const dialog = confirmRef.current?.closest('[role="dialog"]');
      if (event.target instanceof HTMLHeadingElement && dialog?.contains(event.target)) {
        event.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', confirmOnEnter);
    return () => window.removeEventListener('keydown', confirmOnEnter);
  }, [open, handleClose]);

  return (
    <ModalShell
      open={open}
      onClose={handleClose}
      size="lg"
      variant="parchment"
      eyebrow={<span className="text-[13px] leading-[1.35]">Cách chơi</span>}
      title="Cẩm Nang Hiệp Sĩ"
      icon={<Gamepad2 className="size-7 text-[#fcd34d]" aria-hidden="true" />}
      closeLabel="Đóng cẩm nang"
      bodyClassName="space-y-4"
      footer={
        <PixelButton
          ref={confirmRef}
          variant="gold"
          size="lg"
          className="w-full"
          onClick={handleClose}
        >
          <Swords className="size-5" aria-hidden="true" />
          Đã hiểu, Xuất kích!
        </PixelButton>
      }
    >
      <TeacherGreeting npcName={npcName} npcSpriteUrl={npcSpriteUrl}>
        <p>
          Chào {playerName || 'Hiệp Sĩ nhí'}! Cùng cô luyện tiếng Anh và vượt từng ải nhé!
        </p>
      </TeacherGreeting>

      <dl className="divide-y-2 divide-[#e4cc9e] text-sm leading-[1.45] sm:text-[15px]">
        {controls.map(({ keys, action }) => (
          <div key={keys[0]} className="flex items-center gap-2 py-2.5 sm:gap-4">
            <dt className="flex w-36 shrink-0 flex-wrap items-center gap-1.5 sm:w-44">
              {keys.map((key) => (
                <kbd
                  key={key}
                  className="pixel-keycap rounded-[2px] text-[13px] leading-[1.35]"
                >
                  {key}
                </kbd>
              ))}
            </dt>
            <dd className="min-w-0">{action}</dd>
          </div>
        ))}
      </dl>

      <ul className="list-disc space-y-1 border-l-4 border-[#b45309] bg-[#f6e7c8] py-3 pr-3 pl-8 text-sm leading-[1.45] marker:text-[#92400e] sm:text-[15px]">
        <li>Đọc câu hỏi, đứng dưới đáp án đúng rồi nhảy lên húc khối.</li>
        <li>Dùng từ vựng và ngữ pháp tiếng Anh để đánh bại quái vật.</li>
        <li>Thu thập sao và xu vàng để leo hạng trên Bảng Vàng.</li>
      </ul>
    </ModalShell>
  );
}
