import { getSql } from '@/server/db/client';
import type { ClassroomCohortInput } from '@/types/archive';
import type { parseSessionReset, SessionListFilters } from './schema';

export function archiveAndCreate(input: ReturnType<typeof parseSessionReset>) {
  const { mode, reason, name, stageIds, activate: _activate, ...cohort } = input;
  const replay = mode === 'clear_current';
  if (Array.isArray(stageIds)) {
    return getSql()`
      WITH k AS (
        SELECT active_session_id, session_epoch FROM kingdom_settings WHERE id = 1 FOR UPDATE
      ), retired AS (
        UPDATE classroom_sessions cs
        SET status = 'archived', is_active = FALSE, archived_at = NOW(), updated_at = NOW()
        FROM k WHERE cs.id = k.active_session_id AND cs.is_active AND cs.status = 'active'
        RETURNING cs.id, cs.name, cs.school_year, cs.semester, cs.grade_label, cs.notes
      ), target AS (
        SELECT COALESCE(${name ?? null}::text, r.name) AS name,
          (CASE WHEN ${replay}::boolean THEN jsonb_build_object(
            'schoolYear', r.school_year, 'semester', r.semester, 'gradeLabel', r.grade_label, 'notes', r.notes
          ) ELSE '{}'::jsonb END) || ${JSON.stringify(cohort)}::jsonb AS fields
        FROM retired r
      ), made AS (
        INSERT INTO classroom_sessions (name, status, is_active, uses_custom_playlist, school_year, semester, grade_label,
          notes, archived_at, updated_at)
        SELECT name, 'active', TRUE, TRUE, fields->>'schoolYear', fields->>'semester', fields->>'gradeLabel',
          fields->>'notes', NULL, NOW() FROM target
        RETURNING *
      ), playlist_items AS (
        INSERT INTO classroom_session_stages (session_id, stage_id, sort_order)
        SELECT dst.id, s.id, (u.ord - 1)::int
        FROM made dst
        CROSS JOIN LATERAL unnest(${stageIds}::text[]) WITH ORDINALITY AS u(stage_id, ord)
        JOIN stages s ON s.id = u.stage_id
        ON CONFLICT (session_id, stage_id) DO NOTHING
        RETURNING stage_id, sort_order
      ), linked AS (
        UPDATE kingdom_settings SET active_session_id = dst.id, session_epoch = session_epoch + 1, updated_at = NOW()
        FROM made dst WHERE kingdom_settings.id = 1 RETURNING active_session_id, session_epoch
      ), audit AS (
        INSERT INTO classroom_audit_logs (session_id, related_session_id, action, actor_type, reason, metadata)
        SELECT dst.id, r.id, ${replay ? 'session.archive_and_replay' : 'session.archive_and_create'},
          'teacher', ${reason ?? null},
          jsonb_build_object('sessionEpoch', l.session_epoch, 'stageIds', ${JSON.stringify(stageIds)}::jsonb)
        FROM made dst CROSS JOIN retired r CROSS JOIN linked l RETURNING id, created_at
      )
      SELECT dst.*, r.id AS archived_session_id,
        COALESCE((SELECT array_agg(pi.stage_id ORDER BY pi.sort_order ASC, pi.stage_id ASC)
          FROM playlist_items pi), ARRAY[]::text[]) AS stage_ids
      FROM made dst CROSS JOIN retired r CROSS JOIN audit
    `;
  }
  return getSql()`
    WITH k AS (
      SELECT active_session_id, session_epoch FROM kingdom_settings WHERE id = 1 FOR UPDATE
    ), retired AS (
      UPDATE classroom_sessions cs
      SET status = 'archived', is_active = FALSE, archived_at = NOW(), updated_at = NOW()
      FROM k WHERE cs.id = k.active_session_id AND cs.is_active AND cs.status = 'active'
      RETURNING cs.id, cs.name, cs.school_year, cs.semester, cs.grade_label, cs.notes
    ), target AS (
      SELECT COALESCE(${name ?? null}::text, r.name) AS name,
        (CASE WHEN ${replay}::boolean THEN jsonb_build_object(
          'schoolYear', r.school_year, 'semester', r.semester, 'gradeLabel', r.grade_label, 'notes', r.notes
        ) ELSE '{}'::jsonb END) || ${JSON.stringify(cohort)}::jsonb AS fields
      FROM retired r
    ), made AS (
      INSERT INTO classroom_sessions (name, status, is_active, school_year, semester, grade_label,
        notes, archived_at, updated_at)
      SELECT name, 'active', TRUE, fields->>'schoolYear', fields->>'semester', fields->>'gradeLabel',
        fields->>'notes', NULL, NOW() FROM target
      RETURNING *
    ), linked AS (
      UPDATE kingdom_settings SET active_session_id = dst.id, session_epoch = session_epoch + 1, updated_at = NOW()
      FROM made dst WHERE kingdom_settings.id = 1 RETURNING active_session_id, session_epoch
    ), audit AS (
      INSERT INTO classroom_audit_logs (session_id, related_session_id, action, actor_type, reason, metadata)
      SELECT dst.id, r.id, ${replay ? 'session.archive_and_replay' : 'session.archive_and_create'},
        'teacher', ${reason ?? null}, jsonb_build_object('sessionEpoch', l.session_epoch)
      FROM made dst CROSS JOIN retired r CROSS JOIN linked l RETURNING id, created_at
    )
    SELECT dst.*, r.id AS archived_session_id, ARRAY[]::text[] AS stage_ids
    FROM made dst CROSS JOIN retired r CROSS JOIN audit
  `;
}

export function createStandbyPlaylist(input: ReturnType<typeof parseSessionReset>) {
  const { reason, name, stageIds, schoolYear, semester, gradeLabel, notes } = input;
  const hasCustomPlaylist = Array.isArray(stageIds);
  const resolvedStageIds = stageIds ?? [];
  return getSql()`
    WITH made AS (
      INSERT INTO classroom_sessions (
        name, status, is_active, uses_custom_playlist, school_year, semester, grade_label,
        notes, archived_at, updated_at
      )
      VALUES (
        ${name ?? 'Playlist mới'},
        'archived',
        FALSE,
        ${hasCustomPlaylist},
        ${schoolYear ?? null},
        ${semester ?? null},
        ${gradeLabel ?? null},
        ${notes ?? null},
        NOW(),
        NOW()
      )
      RETURNING *
    ), playlist_items AS (
      INSERT INTO classroom_session_stages (session_id, stage_id, sort_order)
      SELECT dst.id, s.id, (u.ord - 1)::int
      FROM made dst
      CROSS JOIN LATERAL unnest(${resolvedStageIds}::text[]) WITH ORDINALITY AS u(stage_id, ord)
      JOIN stages s ON s.id = u.stage_id
      WHERE ${hasCustomPlaylist}::boolean
      ON CONFLICT (session_id, stage_id) DO NOTHING
      RETURNING stage_id, sort_order
    ), audit AS (
      INSERT INTO classroom_audit_logs (session_id, action, actor_type, reason, metadata)
      SELECT dst.id, 'session.metadata_update', 'teacher', ${reason ?? null},
        jsonb_build_object('kind', 'playlist_created', 'stageIds', ${JSON.stringify(resolvedStageIds)}::jsonb)
      FROM made dst
      RETURNING id
    )
    SELECT dst.*,
      0::int AS player_count,
      0::float8 AS avg_score,
      0::float8 AS top_score,
      NULL::text AS top_player_name,
      0::int AS stages_cleared_total,
      COALESCE((SELECT array_agg(pi.stage_id ORDER BY pi.sort_order ASC, pi.stage_id ASC)
        FROM playlist_items pi), ARRAY[]::text[]) AS stage_ids
    FROM made dst CROSS JOIN audit
  `;
}

export function replaceSessionStages(sessionId: string, stageIds: string[]) {
  return getSql()`
    WITH locked AS (
      SELECT id FROM classroom_sessions WHERE id = ${sessionId}::uuid FOR UPDATE
    ), updated AS (
      UPDATE classroom_sessions cs
      SET uses_custom_playlist = TRUE, updated_at = NOW()
      FROM locked
      WHERE cs.id = locked.id
      RETURNING cs.*
    ), pruned AS (
      DELETE FROM classroom_session_stages css
      USING updated u
      WHERE css.session_id = u.id
        AND NOT (css.stage_id = ANY(${stageIds}::text[]))
    ), upserted AS (
      INSERT INTO classroom_session_stages (session_id, stage_id, sort_order)
      SELECT u.id, s.id, (x.ord - 1)::int
      FROM updated u
      CROSS JOIN LATERAL unnest(${stageIds}::text[]) WITH ORDINALITY AS x(stage_id, ord)
      JOIN stages s ON s.id = x.stage_id
      ON CONFLICT (session_id, stage_id) DO UPDATE SET sort_order = EXCLUDED.sort_order
      RETURNING stage_id, sort_order
    ), audit AS (
      INSERT INTO classroom_audit_logs (session_id, action, actor_type, metadata)
      SELECT u.id, 'session.metadata_update', 'teacher',
        jsonb_build_object('kind', 'playlist_stages', 'stageIds', ${JSON.stringify(stageIds)}::jsonb)
      FROM updated u
      RETURNING id
    )
    SELECT u.*, stats.*,
      COALESCE((SELECT array_agg(up.stage_id ORDER BY up.sort_order ASC, up.stage_id ASC)
        FROM upserted up), ARRAY[]::text[]) AS stage_ids
    FROM updated u
    CROSS JOIN audit
    LEFT JOIN classroom_session_kpis stats ON stats.session_id = u.id
  `;
}

export function reactivateSession(sessionId: string, reason?: string | null) {
  return getSql()`
    WITH k AS (
      SELECT active_session_id, session_epoch FROM kingdom_settings WHERE id = 1 FOR UPDATE
    ), retired AS (
      UPDATE classroom_sessions cs
      SET status = 'archived', is_active = FALSE, archived_at = NOW(), updated_at = NOW()
      FROM k WHERE cs.id = k.active_session_id AND cs.status = 'active' AND cs.is_active
        AND EXISTS (SELECT 1 FROM classroom_sessions t WHERE t.id = ${sessionId}::uuid
          AND t.status = 'archived' AND t.id <> k.active_session_id FOR UPDATE)
      RETURNING cs.id, cs.name, cs.school_year, cs.semester, cs.grade_label, cs.notes
    ), revived AS (
      UPDATE classroom_sessions cs
      SET status = 'active', is_active = TRUE, archived_at = NULL, updated_at = NOW()
      FROM retired r WHERE cs.id = ${sessionId}::uuid AND cs.status = 'archived' AND cs.id <> r.id
      RETURNING cs.*
    ), linked AS (
      UPDATE kingdom_settings SET active_session_id = dst.id, session_epoch = session_epoch + 1, updated_at = NOW()
      FROM revived dst WHERE kingdom_settings.id = 1 RETURNING active_session_id, session_epoch
    ), audit AS (
      INSERT INTO classroom_audit_logs (session_id, related_session_id, action, actor_type, reason, metadata)
      SELECT dst.id, r.id, 'session.reactivate', 'teacher', ${reason ?? null},
        jsonb_build_object('sessionEpoch', l.session_epoch)
      FROM revived dst CROSS JOIN retired r CROSS JOIN linked l RETURNING id, created_at
    )
    SELECT dst.*, stats.*, r.id AS archived_session_id,
      COALESCE(
        (SELECT array_agg(css.stage_id ORDER BY css.sort_order ASC, css.stage_id ASC)
         FROM classroom_session_stages css
         WHERE css.session_id = target.id),
        ARRAY[]::text[]
      ) AS stage_ids
    FROM classroom_sessions target
    LEFT JOIN revived dst ON dst.id = target.id
    LEFT JOIN classroom_session_kpis stats ON stats.session_id = dst.id
    LEFT JOIN retired r ON TRUE LEFT JOIN audit ON TRUE
    WHERE target.id = ${sessionId}::uuid
  `;
}

export function updateCohort(sessionId: string, fields: ClassroomCohortInput) {
  return getSql()`
    WITH prior AS (
      SELECT cs.id, jsonb_build_object('name', cs.name, 'schoolYear', cs.school_year,
        'semester', cs.semester, 'gradeLabel', cs.grade_label, 'notes', cs.notes) AS before
      FROM classroom_sessions cs WHERE cs.id = ${sessionId}::uuid FOR UPDATE
    ), changes AS (
      SELECT id, before, before || ${JSON.stringify(fields)}::jsonb AS after FROM prior
    ), changed AS (
      UPDATE classroom_sessions cs SET name = c.after->>'name', school_year = c.after->>'schoolYear',
        semester = c.after->>'semester', grade_label = c.after->>'gradeLabel',
        notes = c.after->>'notes', updated_at = NOW()
      FROM changes c WHERE cs.id = c.id RETURNING cs.*
    ), audit AS (
      INSERT INTO classroom_audit_logs (session_id, action, metadata)
      SELECT dst.id, 'session.metadata_update', jsonb_build_object('before', c.before, 'after', c.after)
      FROM changed dst JOIN changes c ON c.id = dst.id RETURNING id
    )
    SELECT dst.*, stats.*,
      COALESCE(
        (SELECT array_agg(css.stage_id ORDER BY css.sort_order ASC, css.stage_id ASC)
         FROM classroom_session_stages css
         WHERE css.session_id = dst.id),
        ARRAY[]::text[]
      ) AS stage_ids
    FROM changed dst CROSS JOIN audit
    LEFT JOIN classroom_session_kpis stats ON stats.session_id = dst.id
  `;
}

export function renameSession(sessionId: string, name: string) {
  return updateCohort(sessionId, { name });
}

export function listSessions(query: SessionListFilters) {
  const { q, status, schoolYear, gradeLabel, semester, sort, page, pageSize } = query;
  const pattern = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null;
  return getSql()`
    WITH filters AS (
      SELECT ${pattern}::text AS pattern, ${status}::text AS status, ${schoolYear ?? null}::text AS school_year,
        ${gradeLabel ?? null}::text AS grade_label, ${semester ?? null}::text AS semester, ${sort}::text AS sort
    ), summaries AS (
      SELECT cs.*, stats.*,
        COALESCE(
          (SELECT array_agg(css.stage_id ORDER BY css.sort_order ASC, css.stage_id ASC)
           FROM classroom_session_stages css
           WHERE css.session_id = cs.id),
          ARRAY[]::text[]
        ) AS stage_ids
      FROM classroom_sessions cs
      LEFT JOIN classroom_session_kpis stats ON stats.session_id = cs.id
    ), filtered AS (
      SELECT cs.*, COALESCE(cs.archived_at, cs.created_at) AS sort_date
      FROM summaries cs CROSS JOIN filters f
      WHERE (f.status = 'all' OR cs.status = f.status)
        AND (f.school_year IS NULL OR cs.school_year = f.school_year)
        AND (f.grade_label IS NULL OR cs.grade_label = f.grade_label)
        AND (f.semester IS NULL OR cs.semester = f.semester)
        AND (f.pattern IS NULL OR cs.name ILIKE f.pattern OR cs.notes ILIKE f.pattern
          OR cs.school_year ILIKE f.pattern OR cs.grade_label ILIKE f.pattern
          OR EXISTS (SELECT 1 FROM players p WHERE p.session_id = cs.id AND p.display_name ILIKE f.pattern))
    ), paged AS (
      SELECT cs.* FROM filtered cs CROSS JOIN filters f
      ORDER BY CASE WHEN f.sort = 'recent' THEN cs.is_active END DESC,
        CASE WHEN f.sort = 'students_desc' THEN COALESCE(cs.player_count, 0) END DESC,
        CASE WHEN f.sort = 'top_score_desc' THEN COALESCE(cs.top_score, 0) END DESC,
        CASE WHEN f.sort = 'oldest' THEN cs.sort_date END ASC,
        CASE WHEN f.sort = 'oldest' THEN cs.id END ASC, cs.sort_date DESC, cs.id DESC
      LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
    )
    SELECT k.active_session_id, (SELECT to_jsonb(s) FROM summaries s WHERE s.id = k.active_session_id) AS active_session,
      (SELECT jsonb_agg(p) FROM paged p) AS items, (SELECT COUNT(*)::int FROM filtered) AS total,
      ARRAY(SELECT DISTINCT school_year FROM classroom_sessions WHERE btrim(school_year) <> ''
        ORDER BY school_year DESC) AS school_years,
      ARRAY(SELECT DISTINCT grade_label FROM classroom_sessions WHERE btrim(grade_label) <> ''
        ORDER BY grade_label ASC) AS grade_labels
    FROM kingdom_settings k WHERE k.id = 1
  `;
}

// Read the roster, snapshots and audit trail at a single PostgreSQL snapshot.
export function readSessionDetail(sessionId: string) {
  return getSql()`
    WITH inspected AS (
      SELECT * FROM classroom_sessions WHERE id = ${sessionId}::uuid
    ), roster AS (
      SELECT p.id, p.display_name, p.avatar_id, p.total_score::float8 AS total_score, p.stages_cleared, p.updated_at
      FROM players p JOIN inspected cs ON cs.id = p.session_id
    ), progress AS (
      SELECT sp.* FROM stage_progress sp JOIN roster p ON p.id = sp.player_id
    ), historical AS (
      SELECT DISTINCT ON (sp.stage_id) sp.stage_id,
        COALESCE(sp.stage_title_snapshot, s.title, sp.stage_id) AS title,
        COALESCE(sp.stage_slug_snapshot, s.slug, sp.stage_id) AS slug,
        COALESCE(sp.monster_name_snapshot, s.monster_name, 'Quái vật cổ xưa') AS monster_name,
        COALESCE(sp.monster_sprite_snapshot, s.monster_sprite, 'chalk-golem') AS monster_sprite,
        COALESCE(sp.stage_sort_order_snapshot, s.sort_order, 999) AS sort_order,
        s.id IS NULL AS is_stage_deleted
      FROM progress sp LEFT JOIN stages s ON s.id = sp.stage_id
      ORDER BY sp.stage_id, sp.updated_at DESC, sp.player_id
    ), catalog AS (
      SELECT * FROM historical
      UNION ALL
      SELECT s.id, s.title, s.slug, s.monster_name, s.monster_sprite, s.sort_order, FALSE
      FROM stages s CROSS JOIN inspected cs
      WHERE cs.status = 'active' AND s.is_published
        AND (NOT cs.uses_custom_playlist OR EXISTS (
          SELECT 1 FROM classroom_session_stages css
          WHERE css.session_id = cs.id AND css.stage_id = s.id
        ))
        AND NOT EXISTS (SELECT 1 FROM historical h WHERE h.stage_id = s.id)
    ), logs AS (
      SELECT cal.id, cal.session_id,
        CASE WHEN cal.session_id = cs.id THEN cal.related_session_id ELSE cal.session_id END AS related_session_id,
        related.name AS related_session_name,
        cal.action, cal.actor_type, cal.reason, cal.metadata, cal.created_at
      FROM classroom_audit_logs cal JOIN inspected cs ON cal.session_id = cs.id OR cal.related_session_id = cs.id
      LEFT JOIN classroom_sessions related ON related.id =
        CASE WHEN cal.session_id = cs.id THEN cal.related_session_id ELSE cal.session_id END
      ORDER BY cal.created_at DESC, cal.id DESC LIMIT 50
    )
    SELECT cs.*, stats.*,
      COALESCE(
        (SELECT array_agg(css.stage_id ORDER BY css.sort_order ASC, css.stage_id ASC)
         FROM classroom_session_stages css
         WHERE css.session_id = cs.id),
        ARRAY[]::text[]
      ) AS stage_ids,
      (SELECT jsonb_agg(c ORDER BY c.sort_order, c.stage_id) FROM catalog c) AS catalog,
      (SELECT jsonb_agg(p ORDER BY p.total_score DESC, p.stages_cleared DESC, p.updated_at ASC, p.id ASC)
        FROM roster p) AS students,
      (SELECT jsonb_agg(x) FROM (
        SELECT player_id, stage_id, best_score::float8 AS best_score, stars, attempts, cleared, updated_at,
          stage_title_snapshot, monster_name_snapshot, monster_sprite_snapshot
        FROM progress
      ) x) AS progress,
      (SELECT jsonb_agg(l ORDER BY l.created_at DESC, l.id DESC) FROM logs l) AS audit_logs
    FROM inspected cs LEFT JOIN classroom_session_kpis stats ON stats.session_id = cs.id
  `;
}

export function logExport(sessionId: string, format: 'csv' | 'json', studentCount: number) {
  return getSql()`
    INSERT INTO classroom_audit_logs (session_id, action, metadata)
    VALUES (${sessionId}::uuid, 'session.export', jsonb_build_object(
      'format', ${format}::text, 'studentCount', ${studentCount}::int))
  `;
}
