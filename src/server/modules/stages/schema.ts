export { resolveMonsterSprite } from '@/lib/constants';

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
