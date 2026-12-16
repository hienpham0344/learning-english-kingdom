import type { RoyalRankInfo } from '@/types/kingdom';
import { RankInsignia } from '@/components/leaderboard/RankInsignia';
import { RANK_VISUAL_TOKENS } from '@/components/leaderboard/royal-hall-tokens';

export interface PlayerTitleProps {
  rank: RoyalRankInfo;
  size?: 'sm' | 'md';
  showInsignia?: boolean;
  className?: string;
}

/**
 * Compact RPG title line with small recognizable insignia — no chunky pill/box clutter.
 */
export function PlayerTitle({
  rank,
  size = 'md',
  showInsignia = true,
  className = '',
}: PlayerTitleProps) {
  const token = RANK_VISUAL_TOKENS[rank.id];
  const iconSize = size === 'sm' ? 14 : 16;

  return (
    <span
      className={`inline-flex min-w-0 items-center gap-1.5 font-heading font-semibold tracking-wide ${
        size === 'sm' ? 'text-xs leading-tight' : 'text-[13px] leading-tight'
      } ${className}`}
      style={{ color: token.color }}
      title={rank.subtitleVi}
    >
      {showInsignia && <RankInsignia rankId={rank.id} size={iconSize} />}
      <span className="truncate">{rank.titleVi}</span>
    </span>
  );
}

