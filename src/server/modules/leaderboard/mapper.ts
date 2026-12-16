import { getAvatarSpriteUrl, resolveRoyalRank } from '@/lib/constants';
import type { LeaderboardEntry } from '@/types/kingdom';

export function mapLeaderboardEntry(
  row: Record<string, unknown>,
  index: number,
): LeaderboardEntry {
  const position = index + 1;
  const totalScore = Number(row.total_score ?? 0);
  const avatarId = String(row.avatar_id || 'knight-1');
  return {
    playerId: String(row.id),
    position,
    displayName: String(row.display_name),
    avatarId,
    avatarUrl: getAvatarSpriteUrl(avatarId),
    totalScore,
    stagesCleared: Number(row.stages_cleared ?? 0),
    rank: resolveRoyalRank(totalScore, position),
  };
}
