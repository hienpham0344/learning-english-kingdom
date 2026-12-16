import { getKingdomSettings } from '@/server/modules/settings/service';
import type { LeaderboardResponse } from '@/types/kingdom';
import { mapLeaderboardEntry } from './mapper';
import { listPlayersByScore } from './repository';

export async function getSessionLeaderboardEntries(sessionId: string) {
  const rows = await listPlayersByScore(sessionId);
  return rows.map(mapLeaderboardEntry);
}

export async function getLeaderboard(): Promise<LeaderboardResponse> {
  const settings = await getKingdomSettings();
  const entries = await getSessionLeaderboardEntries(settings.active_session_id);
  return {
    sessionId: settings.active_session_id,
    sessionName: settings.session_name,
    updatedAt: new Date().toISOString(),
    entries,
  };
}
