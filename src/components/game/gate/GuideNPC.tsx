'use client';

import { TeacherPortrait } from '@/components/npc/TeacherNpcDialog';
import { GameDialogue } from '@/components/game/gate/GameDialogue';
import { DEFAULT_NPC_NAME, NPC_TEACHER_SPRITE } from '@/lib/constants';

export interface GuideNPCProps {
  npcName?: string;
  npcGreeting?: string;
  npcAvatarUrl?: string;
}

/**
 * Cô Giáo Dẫn Đường standing naturally on the courtyard stones beside the
 * warrior formation with her RPG speech bubble close to her sprite.
 */
export function GuideNPC({
  npcName = DEFAULT_NPC_NAME,
  npcGreeting,
  npcAvatarUrl = NPC_TEACHER_SPRITE,
}: GuideNPCProps) {
  return (
    <div className="flex items-end gap-2.5 lg:flex-col lg:items-end lg:gap-2">
      <GameDialogue npcName={npcName} npcGreeting={npcGreeting} />

      <div className="relative flex shrink-0 items-end justify-center lg:mr-3">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 left-1/2 -z-10 h-3 w-20 -translate-x-1/2 rounded-full"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(6, 10, 20, 0.88) 0%, rgba(6, 10, 20, 0.42) 60%, transparent 82%)',
          }}
        />
        <TeacherPortrait
          npcName={npcName}
          npcSpriteUrl={npcAvatarUrl}
          className="pixel-art h-16 w-auto object-contain drop-shadow-[0_2px_4px_rgba(6,10,20,0.68)] sm:h-20 lg:h-[7.5rem]"
        />
      </div>
    </div>
  );
}
