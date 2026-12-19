import { resolveRoyalRank } from '@/lib/constants';
import { conflict, notFound } from '@/server/http/errors';
import type {
  ClassroomAuditLogItem, ClassroomCohortInput, ClassroomSessionDetailResponse,
  ClassroomSessionListResponse, ClassroomSessionSummary, HistoricalStageColumn,
  HistoricalStudentGradebookRow, ReactivateSessionRequest, ReactivateSessionResponse,
  ResetOrArchiveSessionResponse, UpdateSessionStagesResponse,
} from '@/types/archive';
import * as sessions from './repository';
import type { parseSessionReset, SessionListFilters } from './schema';

type Row = Record<string, any>;
const iso = (value: string | Date) => new Date(value).toISOString();
const missingSession = () => notFound('Không tìm thấy phiên học.');

function summary(row: Row): ClassroomSessionSummary {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    isActive: row.is_active,
    schoolYear: row.school_year ?? null,
    semester: row.semester ?? null,
    gradeLabel: row.grade_label ?? null,
    notes: row.notes ?? null,
    createdAt: iso(row.created_at),
    archivedAt: row.archived_at ? iso(row.archived_at) : null,
    updatedAt: iso(row.updated_at),
    usesCustomPlaylist: Boolean(row.uses_custom_playlist),
    stageIds: Array.isArray(row.stage_ids) ? row.stage_ids.map(String) : [],
    kpis: {
      playerCount: Number(row.player_count ?? 0),
      avgScore: Number(row.avg_score ?? 0),
      topScore: Number(row.top_score ?? 0),
      topPlayerName: row.top_player_name ?? null,
      stagesClearedTotal: Number(row.stages_cleared_total ?? 0),
    },
  };
}

export async function resetLeaderboard(
  input: ReturnType<typeof parseSessionReset>,
): Promise<ResetOrArchiveSessionResponse> {
  const [row] = await sessions.archiveAndCreate(input);
  if (!row) throw conflict('Phiên học đang hoạt động đã thay đổi. Vui lòng thử lại.');
  return {
    sessionId: row.id, sessionName: row.name, archivedSessionId: row.archived_session_id,
    session: summary(row),
  };
}

export async function createSessionOrPlaylist(
  input: ReturnType<typeof parseSessionReset>,
): Promise<ResetOrArchiveSessionResponse> {
  if (input.activate === false) {
    const [row] = await sessions.createStandbyPlaylist(input);
    if (!row) throw conflict('Không thể tạo playlist mới. Vui lòng thử lại.');
    return {
      sessionId: row.id,
      sessionName: row.name,
      archivedSessionId: '',
      session: summary(row),
    };
  }
  return resetLeaderboard(input);
}

export async function updateSessionStages(
  sessionId: string,
  stageIds: string[],
): Promise<UpdateSessionStagesResponse> {
  const [row] = await sessions.replaceSessionStages(sessionId, stageIds);
  if (!row) throw missingSession();
  const mapped = summary(row);
  return {
    session: mapped,
    stageIds: mapped.stageIds ?? [],
    usesCustomPlaylist: Boolean(mapped.usesCustomPlaylist),
  };
}

export async function reactivateSession(
  sessionId: string, input: ReactivateSessionRequest,
): Promise<ReactivateSessionResponse> {
  const [row] = await sessions.reactivateSession(sessionId, input.reason);
  if (!row) throw missingSession();
  if (!row.id) throw conflict('Phiên học này đang hoạt động hoặc lớp hiện tại đã thay đổi.');
  return {
    activeSessionId: row.id, archivedPreviousSessionId: row.archived_session_id, session: summary(row),
  };
}

export async function updateSession(sessionId: string, fields: ClassroomCohortInput) {
  const [row] = await sessions.updateCohort(sessionId, fields);
  if (!row) throw missingSession();
  const session = summary(row);
  return { ...session, session };
}

export async function listSessions(query: SessionListFilters): Promise<ClassroomSessionListResponse> {
  const [row] = await sessions.listSessions(query);
  return {
    activeSessionId: row.active_session_id,
    activeSession: row.active_session ? summary(row.active_session) : null,
    items: (row.items ?? []).map(summary),
    total: row.total,
    page: query.page,
    pageSize: query.pageSize,
    filterOptions: { schoolYears: row.school_years, gradeLabels: row.grade_labels },
  };
}

function mapStage(row: Row): HistoricalStageColumn {
  return {
    stageId: row.stage_id, slug: row.slug, title: row.title, monsterName: row.monster_name,
    monsterSprite: row.monster_sprite, sortOrder: row.sort_order, isStageDeleted: row.is_stage_deleted,
  };
}

function mapAudit(row: Row): ClassroomAuditLogItem {
  return {
    id: row.id, sessionId: row.session_id, relatedSessionId: row.related_session_id,
    relatedSessionName: row.related_session_name, action: row.action, actorType: row.actor_type,
    reason: row.reason, metadata: row.metadata, createdAt: iso(row.created_at),
  };
}

export async function getSessionDetail(sessionId: string): Promise<ClassroomSessionDetailResponse> {
  const [row] = await sessions.readSessionDetail(sessionId);
  if (!row) throw missingSession();
  const stagesCatalog: HistoricalStageColumn[] = (row.catalog ?? []).map(mapStage);
  const progress = new Map<string, Map<string, Row>>();
  for (const cell of row.progress ?? []) {
    const player = progress.get(cell.player_id) ?? new Map<string, Row>();
    player.set(cell.stage_id, cell);
    progress.set(cell.player_id, player);
  }
  const students = (row.students ?? []).map((student: Row, index: number): HistoricalStudentGradebookRow => {
    const position = index + 1;
    const player = progress.get(student.id);
    const stageBreakdown = stagesCatalog.map((stage) => {
      const cell = player?.get(stage.stageId);
      return {
        stageId: stage.stageId, stageTitle: cell?.stage_title_snapshot ?? stage.title,
        monsterName: cell?.monster_name_snapshot ?? stage.monsterName,
        monsterSprite: cell?.monster_sprite_snapshot ?? stage.monsterSprite,
        sortOrder: stage.sortOrder, isStageDeleted: stage.isStageDeleted,
        bestScore: Number(cell?.best_score ?? 0), stars: Number(cell?.stars ?? 0), attempts: Number(cell?.attempts ?? 0),
        cleared: cell?.cleared ?? false, updatedAt: cell ? iso(cell.updated_at) : null,
      };
    });
    const totalScore = Number(student.total_score ?? 0);
    return {
      playerId: student.id, position, displayName: student.display_name, avatarId: student.avatar_id,
      totalScore, stagesCleared: Number(student.stages_cleared ?? 0),
      totalStars: stageBreakdown.reduce((sum, cell) => sum + cell.stars, 0),
      rank: resolveRoyalRank(totalScore, position), updatedAt: iso(student.updated_at), stageBreakdown,
    };
  });
  return {
    session: summary(row), stagesCatalog, students, auditLogs: (row.audit_logs ?? []).map(mapAudit),
  };
}
