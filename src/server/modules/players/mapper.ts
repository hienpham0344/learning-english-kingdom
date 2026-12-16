import { getAvatarSpriteUrl, resolveRoyalRank } from '@/lib/constants';
import type { LeaderboardEntry, PlayerProfile } from '@/types/kingdom';

export function mapPlayerProfile(
  row: Record<string, unknown>,
  entries: LeaderboardEntry[],
): PlayerProfile {
  const playerId = String(row.id);
  const found = entries.find((entry) => entry.playerId === playerId);
  const totalScore = Number(row.total_score ?? 0);
  const position = found?.position ?? entries.length + 1;
  const avatarId = String(row.avatar_id || 'knight-1');

  return {
    id: playerId,
    sessionId: String(row.session_id),
    playerToken: String(row.player_token),
    displayName: String(row.display_name),
    avatarId,
    avatarUrl: getAvatarSpriteUrl(avatarId),
    totalScore,
    stagesCleared: Number(row.stages_cleared ?? 0),
    rank: resolveRoyalRank(totalScore, position),
    position,
  };
}
