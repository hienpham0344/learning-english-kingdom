'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Gamepad2, MessagesSquare, Swords } from 'lucide-react';
import type { StageSummary } from '@/types/kingdom';
import { TeacherStudyChatPanel } from './TeacherStudyChatPanel';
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

// The hall renders the shared portrait inside its own guide component.
export const TeacherStudyOpener = React.createContext<(() => void) | undefined>(undefined);

export function TeacherPortrait({
  npcSpriteUrl,
  npcName,
  className,
}: {
  npcSpriteUrl?: string;
  npcName: string;
  className?: string;
}) {
  const openStudy = React.useContext(TeacherStudyOpener);
  const [actorFailed, setActorFailed] = useState(false);

  useEffect(() => {
    setActorFailed(false);
  }, [npcSpriteUrl]);

  const src = actorFailed
    ? NPC_TEACHER_SPRITE
    : !npcSpriteUrl || npcSpriteUrl === NPC_TEACHER_SPRITE
      ? '/world/actors/teacher.png'
      : npcSpriteUrl;

  const portrait = (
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
  if (!openStudy) return portrait;
  return (
    <button type="button" onClick={openStudy} aria-label={`Hỏi Bài Cô Giáo · ${npcName}`}
      title="Hỏi Bài Cô Giáo" aria-haspopup="dialog"
      className="cursor-pointer hover:brightness-110 focus-visible:outline-2 focus-visible:outline-amber-300">
      {portrait}
    </button>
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
  initialTab?: 'guide' | 'study';
  open: boolean;
  npcName?: string;
  npcSpriteUrl?: string;
  playerName?: string;
  stages?: StageSummary[];
  playerToken?: string;
  inActiveBattle?: boolean;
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

export function TeacherNpcDialog(props: TeacherNpcDialogProps) {
  // A new visit gets fresh tutorial state and unmounts any pending chat on close.
  return props.open ? <OpenTeacherDialog {...props} /> : null;
}

function OpenTeacherDialog({
  stages, playerToken, inActiveBattle, initialTab,
  npcName = DEFAULT_NPC_NAME,
  npcSpriteUrl = NPC_TEACHER_SPRITE,
  playerName,
  onClose,
}: TeacherNpcDialogProps) {
  const [activeTab, setActiveTab] = useState<'guide' | 'study'>(() =>
    inActiveBattle || !hasSeenTutorial() ? 'guide' : initialTab ?? 'study');
  const confirmRef = useRef<HTMLButtonElement>(null);
  const handleClose = useCallback(() => {
    markTutorialSeen();
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (activeTab !== 'guide') return;

    // ModalShell focuses its heading. Leave Enter on buttons to native activation.
    const confirmOnEnter = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      const dialog = confirmRef.current?.closest('[role="dialog"]');
      if (event.target instanceof HTMLHeadingElement && dialog?.contains(event.target)) {
        event.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', confirmOnEnter);
    return () => window.removeEventListener('keydown', confirmOnEnter);
  }, [activeTab, handleClose]);

  return (
    <ModalShell
      open
      onClose={handleClose}
      size="lg"
      variant="parchment"
      eyebrow={<span className="text-sm leading-relaxed">Góc học tập hoàng gia</span>}
      title={npcName}
      icon={activeTab === 'guide' ? <Gamepad2 className="size-7 text-[#fcd34d]" aria-hidden />
        : <MessagesSquare className="size-7 text-[#fcd34d]" aria-hidden />}
      closeLabel="Đóng hộp thoại cô giáo"
      bodyClassName="space-y-4"
      footer={activeTab === 'guide' && (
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
      )}
    >
      <div role="group" aria-label="Chọn nội dung" className="grid grid-cols-2 gap-2">
        {(['study', 'guide'] as const).map((tab) => (
          <PixelButton type="button" key={tab} aria-pressed={activeTab === tab} onClick={() => setActiveTab(tab)}
            variant={activeTab === tab ? 'royal' : 'tile'} className="min-h-[44px] px-2! py-2 text-sm! leading-relaxed!">
            {tab === 'study' ? '💬 Hỏi Bài Cô Giáo' : '🎮 Cẩm Nang Hiệp Sĩ'}
          </PixelButton>
        ))}
      </div>
      <TeacherGreeting npcName={npcName} npcSpriteUrl={npcSpriteUrl}>
        <p>
          Chào {playerName || 'Hiệp Sĩ nhí'}! {activeTab === 'study'
            ? 'Em muốn ôn bài nào? Chọn một ải hoặc hỏi cô ở bên dưới nhé.'
            : 'Cùng cô luyện tiếng Anh và vượt từng ải nhé!'}
        </p>
      </TeacherGreeting>

      <div hidden={activeTab !== 'study'}>
        <TeacherStudyChatPanel npcName={npcName} stages={stages} playerToken={playerToken}
          inActiveBattle={inActiveBattle} onShowGuide={() => setActiveTab('guide')} />
      </div>
      {activeTab === 'guide' && <div className="space-y-4">
        <dl className="divide-y-2 divide-[#e4cc9e] text-sm leading-[1.45] sm:text-[15px]">
          {controls.map(({ keys, action }) => (
            <div key={keys[0]} className="flex items-center gap-2 py-2.5 sm:gap-4">
              <dt className="flex w-36 shrink-0 flex-wrap items-center gap-1.5 sm:w-44">
                {keys.map((key) => (
                  <kbd
                    key={key}
                    className="pixel-keycap rounded-[2px] text-sm leading-relaxed"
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
      </div>}
    </ModalShell>
  );
}
