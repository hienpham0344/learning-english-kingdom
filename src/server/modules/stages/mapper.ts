import { getMonsterSpriteUrl } from '@/lib/constants';
import type { StageSummary } from '@/types/kingdom';

export function mapStageSummaryRow(
  row: Record<string, unknown>,
  royalQuestionCount = 12,
): StageSummary {
  const isRoyalArena = Boolean(row.is_royal_arena);
  const monsterSprite = String(row.monster_sprite || 'chalk-golem');
  const directCount = Number(row.question_count ?? 0);

  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    monsterName: String(row.monster_name),
    monsterSprite,
    monsterSpriteUrl: getMonsterSpriteUrl(monsterSprite),
    description: String(row.description ?? ''),
    isRoyalArena,
    isPublished: Boolean(row.is_published),
    sortOrder: Number(row.sort_order ?? 0),
    questionCount: isRoyalArena ? royalQuestionCount : directCount,
    bestScore: Number(row.best_score ?? 0),
    stars: Number(row.stars ?? 0),
    cleared: Boolean(row.cleared ?? false),
  };
}

export function slugifyStageId(title: string, prefix = 'stage'): string {
  const base = (title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);

  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || prefix}-${suffix}`;
}
