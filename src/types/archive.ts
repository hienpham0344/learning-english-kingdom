import type { AvatarId, LeaderboardEntry, LeaderboardResponse, RoyalRankInfo } from '@/types/kingdom';

export type { AvatarId, LeaderboardEntry };
export type KnightAvatarId = AvatarId;

export type ClassroomSessionStatus = 'active' | 'archived';

export type ClassroomAuditAction =
  | 'session.archive_and_create'
  | 'session.archive_and_replay'
  | 'session.reactivate'
  | 'session.metadata_update'
  | 'session.export';

export interface ClassroomCohortInput {
  name?: string | null;
  schoolYear?: string | null;
  semester?: string | null;
  gradeLabel?: string | null;
  notes?: string | null;
}

export interface ClassroomSessionSummary {
  id: string;
  name: string;
  status: ClassroomSessionStatus;
  isActive: boolean;
  schoolYear: string | null;
  semester: string | null;
  gradeLabel: string | null;
  notes: string | null;
  createdAt: string;
  archivedAt: string | null;
  updatedAt: string;
  usesCustomPlaylist?: boolean;
  stageIds?: string[];
  kpis: {
    playerCount: number;
    avgScore: number;
    topScore: number;
    topPlayerName: string | null;
    stagesClearedTotal: number;
  };
}

export interface ClassroomSessionListQuery {
  q?: string;
  status?: 'all' | ClassroomSessionStatus;
  schoolYear?: string;
  gradeLabel?: string;
  semester?: string;
  sort?: 'recent' | 'oldest' | 'students_desc' | 'top_score_desc';
  page?: number;
  pageSize?: number;
}

export interface ClassroomSessionListResponse {
  activeSessionId: string;
  activeSession: ClassroomSessionSummary | null;
  items: ClassroomSessionSummary[];
  total: number;
  page: number;
  pageSize: number;
  filterOptions: {
    schoolYears: string[];
    gradeLabels: string[];
  };
}

export interface HistoricalStageColumn {
  stageId: string;
  slug: string;
  title: string;
  monsterName: string;
  monsterSprite: string;
  sortOrder: number;
  isStageDeleted: boolean;
}

export interface StudentStageProgressCell {
  stageId: string;
  stageTitle: string;
  monsterName: string;
  monsterSprite: string;
  sortOrder: number;
  isStageDeleted: boolean;
  bestScore: number;
  stars: number;
  attempts: number;
  cleared: boolean;
  updatedAt: string | null;
}

export interface HistoricalStudentGradebookRow {
  playerId: string;
  position: number;
  displayName: string;
  avatarId: KnightAvatarId;
  totalScore: number;
  stagesCleared: number;
  totalStars: number;
  rank: RoyalRankInfo;
  updatedAt: string;
  stageBreakdown: StudentStageProgressCell[];
}

export interface ClassroomAuditLogItem {
  id: string;
  sessionId: string;
  relatedSessionId: string | null;
  relatedSessionName: string | null;
  action: ClassroomAuditAction;
  actorType: string;
  reason: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ClassroomSessionDetailResponse {
  session: ClassroomSessionSummary;
  stagesCatalog: HistoricalStageColumn[];
  students: HistoricalStudentGradebookRow[];
  auditLogs: ClassroomAuditLogItem[];
}

export interface ResetOrArchiveSessionRequest extends ClassroomCohortInput {
  mode: 'clear_current' | 'new_session';
  newSessionName?: string | null;
  reason?: string | null;
  stageIds?: string[];
  activate?: boolean;
}

export interface UpdateSessionStagesRequest {
  stageIds: string[];
}

export interface UpdateSessionStagesResponse {
  session: ClassroomSessionSummary;
  stageIds: string[];
  usesCustomPlaylist: boolean;
}

export interface ResetOrArchiveSessionResponse {
  sessionId: string;
  sessionName: string;
  archivedSessionId: string;
  session: ClassroomSessionSummary;
}

export interface ReactivateSessionRequest {
  reason?: string | null;
}

export interface ReactivateSessionResponse {
  activeSessionId: string;
  archivedPreviousSessionId: string;
  session: ClassroomSessionSummary;
}

export interface ArchiveLeaderboardResponse extends LeaderboardResponse {
  sessionStatus: ClassroomSessionStatus;
  archivedAt: string | null;
  cohort: {
    schoolYear: string | null;
    semester: string | null;
    gradeLabel: string | null;
  };
}
