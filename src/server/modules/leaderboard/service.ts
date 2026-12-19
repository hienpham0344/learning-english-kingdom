import { ensureSchemaAndSeed } from '@/server/db/bootstrap';
import { notFound } from '@/server/http/errors';
import type { ArchiveLeaderboardResponse } from '@/types/archive';
import { getKingdomSettings } from '@/server/modules/settings/service';
import type { LeaderboardResponse } from '@/types/kingdom';
import { mapLeaderboardEntry } from './mapper';
import { listPlayersByScore, readSessionLeaderboard } from './repository';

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

export async function getArchiveLeaderboard(sessionId: string): Promise<ArchiveLeaderboardResponse> {
  await ensureSchemaAndSeed();
  const rows = await readSessionLeaderboard(sessionId);
  const [session] = rows;
  if (!session) throw notFound('Không tìm thấy phiên học.');
  const archivedAt = session.archived_at ? new Date(session.archived_at).toISOString() : null;
  return {
    sessionId: session.session_id,
    sessionName: session.session_name,
    sessionStatus: session.status,
    archivedAt,
    updatedAt: session.status === 'archived'
      ? archivedAt ?? new Date(session.session_updated_at).toISOString() : new Date().toISOString(),
    cohort: { schoolYear: session.school_year, semester: session.semester, gradeLabel: session.grade_label },
    entries: session.id ? rows.map(mapLeaderboardEntry) : [],
  };
}
