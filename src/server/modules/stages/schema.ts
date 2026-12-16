import { MONSTER_SPRITES } from '@/lib/constants';
import type { MonsterSpriteId } from '@/types/kingdom';

export interface NewStage {
  stageId: string;
  title: string;
  monsterName: string;
  monsterSprite: string;
  description: string;
}

export interface StageUpdate extends NewStage {
  slug: string;
  isPublished: boolean;
  sortOrder: number;
}

export function resolveMonsterSprite(raw: unknown, fallback: MonsterSpriteId) {
  const sprite = String(raw ?? '').trim();
  return Object.hasOwn(MONSTER_SPRITES, sprite) ? sprite : fallback;
}
