import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST as battle } from '@/app/api/battle/complete/route';
import { GET as leaderboard } from '@/app/api/leaderboard/route';
import { POST as join } from '@/app/api/player/join/route';
import { POST as reset } from '@/app/api/teacher/reset-leaderboard/route';
import { GET as list, POST as create } from '@/app/api/teacher/sessions/route';
import { GET as detail, PATCH as patch } from '@/app/api/teacher/sessions/[sessionId]/route';
import { POST as activate } from '@/app/api/teacher/sessions/[sessionId]/activate/route';
import { GET as download } from '@/app/api/teacher/sessions/[sessionId]/export/route';
import { DELETE as deleteStage, POST as saveStage } from '@/app/api/teacher/stages/route';
import * as bootstrap from '@/server/db/bootstrap';
import * as client from '@/server/db/client';
import { ensureSchema } from '@/server/db/schema';
import { seedDatabase } from '@/server/db/seed';
import { updatePlayerIdentity } from '@/server/modules/players/repository';
import { renameSession } from '@/server/modules/sessions/repository';
import * as settings from '@/server/modules/settings/service';
import * as stageMapper from '@/server/modules/stages/mapper';
import type { ClassroomSessionDetailResponse } from '@/types/archive';

const initialId = '11111111-1111-4111-8111-111111111111';
const missing = '99999999-9999-4999-8999-999999999999';
const now = '2026-01-01T00:00:00.000Z';
const context = (sessionId: string) => ({ params: Promise.resolve({ sessionId }) });
const request = (method = 'GET', body?: unknown, query = '', auth = true) =>
  new NextRequest('http://localhost/api/test' + query, {
    method, headers: auth ? { 'x-teacher-pin': 'test-only' } : {},
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const post = (body?: unknown) => request('POST', body);
const get = (query = '') => request('GET', undefined, query);
const noPrivateFields = /player_?token|teacher_?pin|ai_?api_?key|test-only|private-key/i;
const snapshots = ['stage_title_snapshot', 'stage_slug_snapshot', 'monster_name_snapshot',
  'monster_sprite_snapshot', 'stage_sort_order_snapshot'];

afterEach(() => vi.restoreAllMocks());

describe('archive migration and bootstrap', () => {
  it('serializes all DDL and reconciles the active slot before adding uniqueness', async () => {
    const sql = vi.fn().mockResolvedValue([]);
    vi.spyOn(client, 'getSql').mockReturnValue(sql);
    await ensureSchema();
    await ensureSchema();
    expect(sql).toHaveBeenCalledTimes(2);
    const ddl = sql.mock.calls[0][0].join('').replace(/\s+/g, ' ');
    expect(ddl).toMatch(/DO \$migration\$ .*pg_advisory_xact_lock\(94827165\).*END \$migration\$/);
    expect(ddl).toMatch(/cs.id = k.active_session_id.*WHERE is_active = TRUE ORDER BY created_at DESC, id DESC.*FROM classroom_sessions ORDER BY created_at DESC, id DESC/);
    expect(ddl).toMatch(/WHERE id <> v_active_id.*SET is_active = TRUE.*SET active_session_id = v_active_id.*chk_classroom_sessions_lifecycle.*UNIQUE INDEX IF NOT EXISTS idx_classroom_sessions_single_active.*WHERE is_active = TRUE/);
    expect(ddl).toMatch(/SET updated_at = COALESCE\(updated_at, created_at, NOW\(\)\).*ALTER COLUMN updated_at SET NOT NULL/);
    expect(ddl).toMatch(/SET created_at = COALESCE\(created_at, updated_at, NOW\(\)\).*ALTER COLUMN created_at SET NOT NULL/);
    expect(ddl).toMatch(/session_epoch BIGINT NOT NULL DEFAULT 0.*score_rev BIGINT NOT NULL DEFAULT 0/);
    expect(ddl).toMatch(/confdeltype <> 'r'.*ALTER TABLE players DROP CONSTRAINT %I.*REFERENCES classroom_sessions\(id\) ON DELETE RESTRICT/);
    for (const key of snapshots) expect(ddl).toContain(key + ' = COALESCE(sp.' + key);
    expect(ddl).toMatch(/UPDATE stage_progress.*confrelid = 'stages'::regclass.*ALTER TABLE stage_progress DROP CONSTRAINT %I.*idx_stage_progress_stage_id/);
    expect(ddl).toMatch(/BEFORE UPDATE OR DELETE ON classroom_audit_logs FOR EACH ROW EXECUTE FUNCTION prevent_classroom_audit_mutation/);
    expect(ddl).toContain('RAISE EXCEPTION');
    expect(ddl).toMatch(/COUNT\(p.id\)::int.*ROUND\(AVG\(p.total_score\)::numeric, 2\)::float8.*ROUND\(MAX\(p.total_score\)::numeric, 2\)::float8.*SUM\(p.stages_cleared\)/);
    expect(ddl).toContain('t.total_score DESC, t.stages_cleared DESC, t.updated_at ASC, t.id ASC LIMIT 1');
  });

  it('uses the same guarded election to seed and to repair a dangling settings pointer', async () => {
    vi.spyOn(bootstrap, 'ensureSchemaAndSeed').mockResolvedValue();
    const sql = vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{ cnt: 1 }])
      .mockResolvedValueOnce([{ session_name: null }]).mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ active_session_id: initialId, session_name: 'Lớp cũ' }]);
    vi.spyOn(client, 'getSql').mockReturnValue(sql);
    await seedDatabase();
    expect((await settings.getKingdomSettings()).active_session_id).toBe(initialId);
    const election = sql.mock.calls[0][0].join('');
    expect(election).toEqual(sql.mock.calls[3][0].join(''));
    expect(election).toContain('ORDER BY is_active DESC, created_at DESC, id DESC');
    expect(election).toMatch(/revived AS[\s\S]+WHERE NOT EXISTS \(SELECT 1 FROM existing\)[\s\S]+ON CONFLICT DO NOTHING/);
  });
});

type Row = Record<string, any>;
type SessionRow = Row & { id: string; created_at: string; archived_at?: string | null };
function stage(id: string, order: number) {
  return { stage_id: id, slug: id, title: 'Ải ' + id, monster_name: 'Rồng', monster_sprite: 'chalk-golem',
    sort_order: order, is_stage_deleted: false };
}

// Exercise the real route, auth, validation, scoring, mapping and repository code offline.
// Keep state at the SQL boundary and inspect the actual statements separately in each test.
function classroom() {
  const sessions: SessionRow[] = [{
    id: initialId, name: 'Đội Đỏ', status: 'active', is_active: true, school_year: '2025',
    grade_label: 'Khối 6', semester: 'HK1', notes: '100%_riêng', created_at: now, updated_at: now,
  }];
  const players: Row[] = [];
  const stages = [stage('a', 2), stage('b', 1)];
  const cells: Row[] = [];
  const logs: Row[] = [];
  const calls: { sql: string; params: unknown[] }[] = [];
  let active = sessions[0];
  const roster = (id: string) => players.filter((p) => p.session_id === id)
    .sort((a, b) => b.total_score - a.total_score || b.stages_cleared - a.stages_cleared);
  function summary(session: SessionRow) {
    const students = roster(session.id);
    return { ...session, player_count: students.length, top_score: students[0]?.total_score ?? 0,
      top_player_name: students[0]?.display_name ?? null,
      avg_score: students.length ? Math.round((students.reduce((sum, p) => sum + p.total_score, 0) / students.length) * 100) / 100 : 0,
      stages_cleared_total: students.reduce((sum, p) => sum + p.stages_cleared, 0) };
  }
  function audit(id: string, action: string, metadata: Row, related?: Row, reason?: string) {
    logs.unshift({ id: randomUUID(), session_id: id, action, metadata, created_at: now, actor_type: 'teacher',
      reason: reason ?? null, related_session_id: related?.id ?? null, related_session_name: related?.name ?? null });
  }
  function change(session: Row, fields: Row) {
    for (const [key, column] of Object.entries({ name: 'name', gradeLabel: 'grade_label',
      schoolYear: 'school_year', semester: 'semester', notes: 'notes' })) {
      if (key in fields) session[column] = fields[key];
    }
  }
  function recalculate(player: Row) {
    const progress = cells.filter((c) => c.player_id === player.id);
    const cleared = progress.filter((c) => c.cleared);
    player.total_score = cleared.length
      ? Math.round((cleared.reduce((sum, c) => sum + c.best_score, 0) / cleared.length) * 100) / 100
      : 0;
    player.stages_cleared = cleared.length;
    player.score_rev++;
  }
  function execute(sql: string, args: any[]): Row[] {
    const [a, b, c, d, e, f, limit, offset] = args;
    const session = sessions.find((s) => s.id === a);
    if (sql.includes('retired AS')) {
      const prior = active;
      if (sql.includes('revived AS')) {
        if (!session) return [];
        if (session === active) return [{ id: null }];
        active = session;
        audit(active.id, 'session.reactivate', {}, prior, c);
      } else {
        active = { ...(b ? prior : {}), id: randomUUID(), name: a ?? prior.name, created_at: now, updated_at: now };
        change(active, JSON.parse(c));
        sessions.push(active);
        audit(active.id, d, {}, prior, e);
      }
      Object.assign(prior, { status: 'archived', archived_at: now, is_active: false });
      Object.assign(active, { status: 'active', archived_at: null, is_active: true });
      return [{ ...summary(active), archived_session_id: prior.id }];
    }
    if (sql.includes('WITH prior AS')) {
      if (!session) return [];
      const before = { ...session };
      change(session, JSON.parse(b));
      audit(a, 'session.metadata_update', { before, after: { ...session } });
      return [summary(session)];
    }
    if (sql.includes('WITH filters AS')) {
      const term = a?.slice(1, -1).replace(/\\(.)/g, '$1').toLowerCase();
      const matches = sessions.filter((s) => (b === 'all' || b === s.status) && (!c || s.school_year === c)
        && (!d || s.grade_label === d) && (!e || s.semester === e)
        && (!term || [s.name, s.notes, s.grade_label, s.school_year, ...roster(s.id).map((p) => p.display_name)]
          .some((text) => text?.toLowerCase().includes(term)))).map(summary);
      if (f === 'recent') matches.reverse();
      if (f === 'oldest') matches.sort((x, y) =>
        (x.archived_at ?? x.created_at).localeCompare(y.archived_at ?? y.created_at) || x.id.localeCompare(y.id));
      if (f === 'top_score_desc') matches.sort((x, y) => y.top_score - x.top_score);
      if (f === 'students_desc') matches.sort((x, y) => y.player_count - x.player_count);
      return [{ items: matches.slice(offset, offset + limit), total: matches.length, active_session_id: active.id,
        active_session: summary(active), school_years: ['2026', '2025'], grade_labels: ['Khối 6', 'Khối 7'] }];
    }
    if (sql.includes('WITH inspected AS')) {
      if (!session) return [];
      const students = roster(a);
      const progress = cells.filter((cell) => students.some((p) => p.id === cell.player_id));
      const catalog = new Map((session.is_active ? stages : []).map((s) => [s.stage_id, s]));
      for (const cell of progress) catalog.set(cell.stage_id, { ...cell.snapshot,
        is_stage_deleted: !stages.some((s) => s.stage_id === cell.stage_id) });
      const audit_logs = logs.filter((l) => l.session_id === a || l.related_session_id === a).slice(0, 50)
        .map((log) => {
          const other = log.session_id === a ? log.related_session_id : log.session_id;
          return { ...log, related_session_id: other, related_session_name: sessions.find((s) => s.id === other)?.name ?? null };
        });
      return [{ ...summary(session), students, progress, catalog: [...catalog.values()].sort((x, y) => x.sort_order - y.sort_order),
        audit_logs }];
    }
    if (sql.includes("'session.export'")) {
      audit(a, 'session.export', { format: b, studentCount: c });
      return [];
    }
    if (sql.includes('cs.updated_at AS session_updated_at')) {
      if (!session) return [];
      return (roster(a).length ? roster(a) : [{ id: null }]).map((p) => ({
        ...session, session_id: a, session_name: session.name, session_updated_at: session.updated_at, ...p,
      }));
    }
    if (sql.includes('INSERT INTO stage_progress')) {
      const player = players.find((p) => p.player_token === d)!;
      const source = stages.find((s) => s.stage_id === e);
      if (player.session_id !== active.id || !source || player.score_rev !== Number(f)) return [];
      let cell = cells.find((x) => x.player_id === player.id && x.stage_id === e);
      if (!cell) {
        cell = { player_id: player.id, stage_id: e, best_score: 0, attempts: 0, stars: 0, cleared: false };
        cells.push(cell);
      }
      const is_record = c && a > cell.best_score;
      Object.assign(cell, { stage_title_snapshot: source.title, best_score: Math.max(a, cell.best_score), stars: Math.max(b, cell.stars),
        cleared: c || cell.cleared, attempts: cell.attempts + 1, updated_at: now, snapshot: { ...source } });
      recalculate(player);
      return [{ is_record, best_score: cell.best_score, total_score: player.total_score }];
    }
    if (sql.includes('DELETE FROM stages')) {
      stages.splice(stages.findIndex((s) => s.stage_id === a), 1);
      for (const player of roster(active.id)) {
        const index = cells.findIndex((x) => x.player_id === player.id && x.stage_id === a);
        if (index >= 0) { cells.splice(index, 1); recalculate(player); }
      }
      return [{ id: a }];
    }
    if (sql.includes('SELECT id AS stage_id FROM stages')) {
      const ids = [...stages.flatMap((s) => [s.stage_id, s.slug]), ...cells.map((cell) => cell.stage_id)];
      return ids.filter((id) => id === a || id.startsWith(a + '-')).map((stage_id) => ({ stage_id }));
    }
    if (sql.includes('INSERT INTO stages')) {
      const existing = stages.find((s) => s.stage_id === a);
      if (sql.includes('ON CONFLICT DO NOTHING') && (existing || stages.some((s) => s.slug === b)
        || cells.some((cell) => cell.stage_id === a))) return [];
      const saved = { ...stage(a, args[7]), title: c, slug: existing?.slug ?? b, monster_name: d, monster_sprite: e };
      if (existing) Object.assign(existing, saved);
      else stages.push(saved);
      return [{ ...saved, id: a, is_published: args[6] }];
    }
    if (sql.includes('FROM stages')) {
      if (a === 'royal') return [{ id: a, is_royal_arena: true }];
      return stages.some((s) => s.stage_id === a) ? [{ id: a, is_published: true }] : [];
    }
    if (sql.includes('FROM questions')) {
      return ['q1', 'q2', 'q3', 'q4'].map((id) => ({
        id,
        question_type: 'typing',
        correct_answer: 'ok',
        points: 100,
      }));
    }
    if (sql.includes('INSERT INTO players')) {
      players.push({ id: randomUUID(), session_id: a, player_token: b, display_name: c, avatar_id: d,
        total_score: 0, stages_cleared: 0, score_rev: 0, updated_at: now });
      return [];
    }
    if (sql.includes('UPDATE players')) {
      const player = roster(active.id).find((p) => p.id === c);
      if (player) Object.assign(player, { display_name: a, avatar_id: b });
      return player ? [player] : [];
    }
    if (sql.includes('WHERE player_token =')) {
      return players.filter((p) => p.player_token === a && (!b || b === p.session_id))
        .map((p) => ({ ...p, is_current: p.session_id === active.id }));
    }
    if (sql.includes('FROM players WHERE session_id')) return roster(a);
    throw new Error('Unexpected query: ' + sql.slice(0, 80));
  }
  vi.spyOn(bootstrap, 'ensureSchemaAndSeed').mockResolvedValue();
  vi.spyOn(settings, 'getKingdomSettings').mockImplementation(async () => ({
    active_session_id: active.id, session_name: active.name, teacher_pin: 'test-only', id: 1,
    npc_name: '', npc_greeting: '', npc_avatar_id: '', ai_provider: 'auto',
    ai_api_key: 'private-key', ai_base_url: null, ai_model: null,
  }));
  vi.spyOn(client, 'getSql').mockReturnValue(async (strings, ...params) => {
    const sql = strings.join('?').replace(/\s+/g, ' ').trim();
    calls.push({ sql, params });
    return execute(sql, params);
  });
  return { sessions, players, stages, cells, logs, calls };
}

async function enroll(displayName: string, playerToken?: string) {
  const response = await join(post({ displayName, playerToken }));
  expect(response.status).toBe(200);
  return (await response.json()).player;
}
function play(playerToken: string, stageId: string, heartsLeft = 5, correctCount = 4) {
  const answers = ['q1', 'q2', 'q3', 'q4'].slice(0, correctCount).map((questionId) => ({
    questionId,
    answer: 'ok',
  }));
  return battle(post({ playerToken, stageId, heartsLeft, maxCombo: 1, answers }));
}
async function inspect(id = initialId): Promise<ClassroomSessionDetailResponse> {
  const response = await detail(get(), context(id));
  expect(response.status).toBe(200);
  return response.json();
}

describe('teacher access and validation', () => {
  it('requires teacher authentication for every archive operation', async () => {
    const db = classroom();
    const ctx = context(initialId);
    const unauth = request('GET', undefined, '', false);
    const responses = await Promise.all([
      list(unauth), create(request('POST', { name: 'A' }, '', false)), detail(unauth, ctx),
      patch(request('PATCH', { name: 'A' }, '', false), ctx), download(unauth, ctx),
      activate(request('POST', undefined, '', false), ctx), reset(request('POST', { mode: 'clear_current' }, '', false)),
    ]);
    expect(responses.map((r) => r.status)).toEqual(Array(7).fill(401));
    expect(db.calls).toHaveLength(0);
  });

  it.each([
    {}, { newSessionName: '  ', name: '  ' }, { name: false }, { name: 'a'.repeat(81) },
    { name: 'A', schoolYear: 'a'.repeat(25) }, { name: 'A', gradeLabel: 'a'.repeat(33) },
    { name: 'A', semester: 'a'.repeat(41) }, { name: 'A', notes: 'a'.repeat(501) },
    { name: 'A', reason: 'a'.repeat(301) },
  ])('validates new session fields before auth or SQL, case %#', async (body) => {
    const db = classroom();
    expect((await reset(post({ mode: 'new_session', ...body }))).status).toBe(400);
    expect(settings.getKingdomSettings).not.toHaveBeenCalled();
    expect(db.calls).toHaveLength(0);
  });

  it.each([null, '  '])('falls back to the cohort name when newSessionName is %j', async (newSessionName) => {
    classroom();
    const response = await reset(post({ mode: 'new_session', name: ' Lớp 6A2 ', newSessionName }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ sessionName: 'Lớp 6A2', session: { name: 'Lớp 6A2' } });
  });

  it.each(['01944a28-0fad-7bb4-982b-938505f71890', '00000000-0000-0000-0000-000000000001'])(
    'accepts canonical session UUID %s in teacher and public queries', async (id) => {
      const db = classroom();
      db.sessions[0].id = id;
      expect((await inspect(id)).session.id).toBe(id);
      const response = await leaderboard(get('?sessionId=%20' + id + '%20'));
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ sessionId: id, sessionStatus: 'active' });
    },
  );

  it.each(['', '%20%09%20'])('uses the live leaderboard for an empty sessionId=%s', async (value) => {
    classroom();
    const student = await enroll('Linh');
    const response = await leaderboard(get('?sessionId=' + value));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ sessionId: initialId, entries: [{ playerId: student.id }] });
    expect(Object.keys(body).sort()).toEqual(['entries', 'sessionId', 'sessionName', 'updatedAt']);
  });

  it('validates UUIDs, missing sessions, metadata, activation bodies and export format', async () => {
    const db = classroom();
    for (const [id, code] of [['wrong', 400], [missing, 404]] as const) {
      const ctx = context(id);
      expect((await detail(get(), ctx)).status).toBe(code);
      expect((await patch(request('PATCH', { name: 'ABC' }), ctx)).status).toBe(code);
      expect((await activate(post(), ctx)).status).toBe(code);
      expect((await download(get(), ctx)).status).toBe(code);
      expect((await leaderboard(get('?sessionId=' + id))).status).toBe(code);
    }
    const ctx = context(initialId);
    for (const body of [null, [], {}, { status: 'archived' }, { name: null }, { name: ' ' }, { notes: 1 }]) {
      expect((await patch(request('PATCH', body), ctx)).status).toBe(400);
    }
    for (const body of ['{', null, [], { reason: 1 }, { reason: 'x'.repeat(301) }]) {
      expect((await activate(post(body), ctx)).status).toBe(400);
    }
    expect((await download(get('?format=xlsx'), ctx)).status).toBe(400);
    expect(db.logs).toHaveLength(0);
    expect(db.sessions[0].is_active).toBe(true);
  });

  it.each(['status=open', 'sort=asc', 'page=0', 'page=-2', 'page=1.1', 'pageSize=51', 'pageSize=0', 'page=NaN'])(
    'rejects invalid list query %s', async (query) => {
      const db = classroom();
      expect((await list(get('?' + query))).status).toBe(400);
      expect(db.calls).toHaveLength(0);
    },
  );
});

describe('archive lifecycle', () => {
  it('resolves the opposite classroom on each side of creation and reactivation audits', async () => {
    const db = classroom();
    const next = await (await create(post({ name: 'Đội Xanh' }))).json();
    const blue = { relatedSessionId: next.sessionId, relatedSessionName: 'Đội Xanh' };
    const red = { relatedSessionId: initialId, relatedSessionName: 'Đội Đỏ' };
    expect((await inspect()).auditLogs[0]).toMatchObject({ ...blue, action: 'session.archive_and_create' });
    expect((await inspect(next.sessionId)).auditLogs[0]).toMatchObject({ ...red, action: 'session.archive_and_create' });
    const counterpart = 'CASE WHEN cal.session_id = cs.id THEN cal.related_session_id ELSE cal.session_id END';
    const sql = db.calls.at(-1)!.sql;
    expect(sql).toContain(counterpart + ' AS related_session_id');
    expect(sql).toContain('LEFT JOIN classroom_sessions related ON related.id = ' + counterpart);

    expect((await activate(post(), context(initialId))).status).toBe(200);
    expect((await inspect()).auditLogs[0]).toMatchObject({ ...blue, action: 'session.reactivate' });
    expect((await inspect(next.sessionId)).auditLogs[0]).toMatchObject({ ...red, action: 'session.reactivate' });
    await renameSession(initialId, 'Đội Cam');
    expect((await inspect()).auditLogs[0]).toMatchObject({ relatedSessionId: null, relatedSessionName: null });
    expect((await inspect(next.sessionId)).auditLogs[0].relatedSessionName).toBe('Đội Cam');
  });

  it('replays with explicit overrides, creates with either naming convention, and logs each switch', async () => {
    const db = classroom();
    const replay = await (await reset(post({ mode: 'clear_current', semester: ' HK2 ', notes: null }))).json();
    expect(replay).toMatchObject({ archivedSessionId: initialId, sessionName: 'Đội Đỏ', session: {
      gradeLabel: 'Khối 6', schoolYear: '2025', semester: 'HK2', notes: null, isActive: true,
    } });
    expect(db.sessions[0]).toMatchObject({ status: 'archived', archived_at: now, is_active: false });
    expect(replay.sessionId).not.toBe(initialId);
    const next = await (await reset(post({ mode: 'new_session', name: ' Lớp B ', schoolYear: '2026' }))).json();
    expect(next).toMatchObject({ sessionName: 'Lớp B', archivedSessionId: replay.sessionId,
      session: { notes: null, gradeLabel: null, schoolYear: '2026' } });
    const alias = await (await create(post({ newSessionName: 'C', gradeLabel: 'Khối 7', reason: ' Khai giảng ' }))).json();
    expect(alias).toMatchObject({ sessionName: 'C', archivedSessionId: next.sessionId, session: { gradeLabel: 'Khối 7' } });
    expect(db.sessions.filter((s) => s.is_active)).toHaveLength(1);
    expect(db.logs.map((l) => l.action)).toEqual(['session.archive_and_create', 'session.archive_and_create', 'session.archive_and_replay']);
    expect(db.logs[0].reason).toBe('Khai giảng');
    expect(db.calls).toHaveLength(3);
    for (const { sql } of db.calls) {
      expect(sql).not.toMatch(/\bDELETE\b/i);
      expect(sql).toMatch(/FOR UPDATE.*retired AS.*FROM retired.*made AS.*linked AS.*audit AS/);
      expect(sql).toContain("fields->>'schoolYear'");
    }
  });

  it('changes metadata on both sessions and audits legacy settings renames without changing scores', async () => {
    const db = classroom();
    const student = await enroll('Minh');
    await play(student.playerToken, 'a');
    const previous = structuredClone(db.players);
    const current = await (await create(post({ name: 'B' }))).json();
    for (const id of [initialId, current.sessionId]) {
      const before = await inspect(id);
      const res = await patch(request('PATCH', { name: ' Đổi tên ', notes: null, gradeLabel: '7' }), context(id));
      const { session, ...top } = await res.json();
      expect(session).toEqual(top);
      expect(top).toMatchObject({ id, name: 'Đổi tên', gradeLabel: '7', notes: null,
        archivedAt: before.session.archivedAt, status: before.session.status, kpis: before.session.kpis });
      expect(db.logs[0]).toMatchObject({ action: 'session.metadata_update',
        metadata: { before: { name: before.session.name }, after: { name: 'Đổi tên' } } });
    }
    await renameSession(current.sessionId, 'C');
    expect(db.calls.at(-1)?.sql).toMatch(/FOR UPDATE.*UPDATE classroom_sessions.*updated_at = NOW\(\).*session.metadata_update.*'before'.*'after'/);
    expect(db.logs[0].metadata.after.name).toBe('C');
    expect(db.players).toEqual(previous);
  });

  it('reactivates after retiring the current class and never retires on a failed activation', async () => {
    const db = classroom();
    const next = await (await create(post({ name: 'B' }))).json();
    expect((await activate(post(), context(next.sessionId))).status).toBe(409);
    expect((await activate(post(), context(missing))).status).toBe(404);
    expect(db.logs).toHaveLength(1);
    expect(db.sessions[1].is_active).toBe(true);
    const response = await activate(post({ reason: ' Ôn tập ' }), context(initialId));
    expect(await response.json()).toMatchObject({ activeSessionId: initialId, archivedPreviousSessionId: next.sessionId,
      session: { isActive: true, archivedAt: null, status: 'active' } });
    expect(db.logs[0]).toMatchObject({ action: 'session.reactivate', reason: 'Ôn tập', related_session_id: next.sessionId });
    expect(db.calls.at(-1)?.sql).toMatch(/retired AS.*EXISTS .*t.status = 'archived'.*FOR UPDATE.*revived AS.*FROM retired.*linked AS.*session_epoch = session_epoch \+ 1.*session.reactivate/);
    expect((await activate(post(), context(next.sessionId))).status).toBe(200);
    expect(db.sessions.filter((s) => s.is_active)).toHaveLength(1);
  });
});

describe('battle and frozen progress', () => {
  it('never reattaches a deleted stage when a generated ID recurs, even after reactivation', async () => {
    const db = classroom();
    const baseId = 'rung-xanh-abcd';
    vi.spyOn(stageMapper, 'slugifyStageId').mockReturnValue(baseId);
    const save = (fields = {}) => saveStage(post({
      action: 'upsert_stage', stage: { title: 'Rừng xanh', sortOrder: 3, ...fields },
    }));
    const original = await (await save()).json();
    expect(original.stage).toMatchObject({ id: baseId, slug: baseId });
    const lookup = db.calls.find(({ sql }) => sql.includes('SELECT id AS stage_id FROM stages'))!;
    expect(lookup.sql).toMatch(/UNION SELECT DISTINCT stage_id FROM stage_progress.*UNION SELECT slug AS stage_id FROM stages/);
    expect(lookup.params).toEqual([baseId, baseId + '-%', baseId, baseId + '-%', baseId, baseId + '-%']);
    const player = await enroll('Hà');
    expect((await play(player.playerToken, baseId)).status).toBe(200);
    await create(post({ name: 'Lớp sau' }));
    expect((await deleteStage(request('DELETE', { stageId: baseId }))).status).toBe(200);

    const replacement = await (await save({ id: ' ' })).json();
    expect(replacement.stage).toMatchObject({ id: baseId + '-2', slug: baseId + '-2' });
    expect((await inspect()).stagesCatalog).toMatchObject([{ stageId: baseId, isStageDeleted: true }]);
    expect((await activate(post(), context(initialId))).status).toBe(200);
    const [student] = (await inspect()).students;
    expect(student.stageBreakdown.find((cell) => cell.stageId === baseId))
      .toMatchObject({ bestScore: 10, attempts: 1, isStageDeleted: true });
    expect(student.stageBreakdown.find((cell) => cell.stageId === baseId + '-2'))
      .toMatchObject({ bestScore: 0, attempts: 0, isStageDeleted: false });
  });

  it('skips occupied IDs and slugs, preserves explicit edits and cannot overwrite a concurrent create', async () => {
    const db = classroom();
    const makeId = vi.spyOn(stageMapper, 'slugifyStageId').mockReturnValue('a');
    const save = (fields = {}) => saveStage(post({ action: 'upsert_stage', title: 'Sóng', sortOrder: 3, ...fields }));
    db.stages[1].slug = 'a-2';
    db.stages.push(stage('a-3', 4), stage('a-5', 5));
    expect((await (await save()).json()).stage).toMatchObject({ id: 'a-4', slug: 'a-4' });
    expect((await (await save({ slug: 'song-moi' })).json()).stage).toMatchObject({ id: 'a-6', slug: 'song-moi' });
    expect((await (await save({ id: ' a ', title: 'Sửa ải' })).json()).stage).toMatchObject({ id: 'a', title: 'Sửa ải' });
    expect(makeId).toHaveBeenCalledTimes(2);
    expect(db.calls.at(-1)?.sql).toContain('ON CONFLICT (id) DO UPDATE');

    const execute = client.getSql();
    vi.mocked(client.getSql).mockReturnValue(async (strings, ...params) => {
      if (strings.join('').includes('INSERT INTO stages')) db.stages.push(stage(String(params[0]), 7));
      return execute(strings, ...params);
    });
    expect((await save()).status).toBe(409);
    expect(db.stages.at(-1)?.title).toBe('Ải a-7');
  });

  it('retries a stale player revision without counting the rejected attempt twice', async () => {
    const db = classroom();
    const student = await enroll('An');
    const results = await Promise.all([play(student.playerToken, 'a'), play(student.playerToken, 'b')]);
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    const writes = db.calls.filter(({ sql }) => sql.includes('INSERT INTO stage_progress'));
    expect(writes.map(({ params }) => params[5])).toEqual(['0', '0', '1']);
    expect(db.players[0]).toMatchObject({ total_score: 10, stages_cleared: 2, score_rev: 2 });
    expect(db.cells.map((c) => c.attempts)).toEqual([1, 1]);
  });

  it('returns a retryable conflict if deletion overlaps a battle write', async () => {
    const db = classroom();
    const execute = client.getSql();
    vi.mocked(client.getSql).mockReturnValue(async (strings, ...params) => {
      if (strings.join('').includes('FOR UPDATE NOWAIT')) throw { code: '55P03' };
      return execute(strings, ...params);
    });
    expect((await deleteStage(request('DELETE', { stageId: 'a' }))).status).toBe(409);
    expect(db.stages).toHaveLength(2);
  });

  it('keeps the best score across attempts and blocks archived mutations, including returning identities', async () => {
    const db = classroom();
    const first = await enroll('An');
    const token = first.playerToken;
    expect((await play('unknown', 'a')).status).toBe(404);
    expect((await play(token, 'missing')).status).toBe(404);
    expect(await (await play(token, 'a', 5, 3)).json()).toMatchObject({ runScore: 7.5, totalScore: 7.5, isNewRecord: true });
    expect(await (await play(token, 'b')).json()).toMatchObject({ runScore: 10, totalScore: 8.75, rank: { id: 'king' } });
    expect(await (await play(token, 'a', 5, 2)).json()).toMatchObject({ totalScore: 8.75, bestScore: 7.5, isNewRecord: false });
    expect(await (await play(token, 'a')).json()).toMatchObject({ totalScore: 10, bestScore: 10, isNewRecord: true });
    expect(db.players[0]).toMatchObject({ score_rev: 4, stages_cleared: 2 });
    const writes = db.calls.filter(({ sql }) => sql.includes('INSERT INTO stage_progress'));
    expect(writes).toHaveLength(4);
    const { sql } = writes[0];
    expect(sql).toMatch(/c.status = 'active'.*p.player_token = .*s.is_published = TRUE.*p.score_rev = .*FOR UPDATE OF p/);
    expect(sql).toContain('GREATEST(stage_progress.best_score, EXCLUDED.best_score)');
    expect(sql).toMatch(/SUM\(x.best_score\) FILTER \(WHERE x.cleared\).*NULLIF\(.*x.stage_id <> u.stage_id.*score_rev = p.score_rev \+ 1/);
    for (const key of snapshots) expect(sql).toContain(key + ' = EXCLUDED.' + key);
    await reset(post({ mode: 'clear_current' }));
    const frozen = structuredClone(db.players[0]);
    const cells = structuredClone(db.cells);
    const rejected = await play(token, 'a');
    expect(rejected.status).toBe(409);
    expect((await rejected.json()).error).toContain('Lớp học này đã khép lại và được lưu trữ chỉ đọc.');
    expect(await updatePlayerIdentity(first.id, 'Đổi', 'knight-2')).toEqual([]);
    expect(db.calls.at(-1)?.sql).toContain("cs.status = 'active' AND cs.is_active = TRUE");
    const returning = await enroll('An', token);
    expect(returning.playerToken).not.toBe(token);
    expect(returning.sessionId).not.toBe(initialId);
    expect(returning.totalScore).toBe(0);
    expect(db.players[0]).toEqual(frozen);
    expect(db.cells).toEqual(cells);
  });

  it('deletes only active progress, preserving archived scores, snapshots, matrix and audit history', async () => {
    const db = classroom();
    const a = await enroll('An');
    await enroll('Bình');
    await play(a.playerToken, 'a');
    await play(a.playerToken, 'b');
    await play(a.playerToken, 'b', 1);
    const original = structuredClone(db.players[0]);
    const progress = structuredClone(db.cells);
    const next = await (await create(post({ name: 'Lớp mới' }))).json();
    db.stages[0].title = 'Đã sửa';
    const fresh = await enroll('Chi');
    await play(fresh.playerToken, 'a');
    await play(fresh.playerToken, 'b');
    const remove = (stageId: string) => deleteStage(request('DELETE', { stageId }));
    expect((await remove('royal')).status).toBe(400);
    expect((await remove('missing')).status).toBe(404);
    expect((await remove('a')).status).toBe(200);
    expect(db.calls.at(-1)?.sql).toMatch(/DELETE FROM stages.*is_royal_arena = FALSE.*DELETE FROM stage_progress.*cs.status = 'active' AND cs.is_active = TRUE.*x.stage_id <> removed.stage_id.*score_rev = p.score_rev \+ 1/);
    expect(db.players[0]).toEqual(original);
    expect(db.cells.filter((c) => c.player_id === a.id)).toEqual(progress);
    expect(db.players[2]).toMatchObject({ total_score: 10, stages_cleared: 1, score_rev: 3 });
    const book = await inspect();
    expect(book.stagesCatalog.map((s) => s.stageId)).toEqual(['b', 'a']);
    expect(book.stagesCatalog[1]).toMatchObject({ title: 'Ải a', isStageDeleted: true });
    expect(book.students[0]).toMatchObject({ displayName: 'An', position: 1, totalScore: 10,
      stagesCleared: 2, totalStars: 6, rank: { id: 'king' } });
    expect(book.students[0].stageBreakdown[0]).toMatchObject({ stageId: 'b', stars: 3, attempts: 2 });
    expect(book.students[1].stageBreakdown).toHaveLength(2);
    expect(book.students[1].stageBreakdown[1]).toMatchObject({ stageId: 'a', bestScore: 0, stars: 0,
      cleared: false, attempts: 0, updatedAt: null, isStageDeleted: true });
    expect(book.auditLogs[0]).toMatchObject({
      relatedSessionId: next.sessionId, relatedSessionName: 'Lớp mới', action: 'session.archive_and_create',
    });
    expect(JSON.stringify(book)).not.toMatch(noPrivateFields);
    const sql = db.calls.at(-1)!.sql;
    expect(sql).toMatch(/COALESCE\(sp.stage_title_snapshot, s.title, sp.stage_id\).*LEFT JOIN stages.*cs.status = 'active' AND s.is_published/);
    expect(sql).toMatch(/cal.related_session_id = cs.id.*LIMIT 50.*c.sort_order, c.stage_id.*p.total_score DESC, p.stages_cleared DESC, p.updated_at ASC, p.id ASC/);
    expect(sql).not.toMatch(noPrivateFields);
  });
});

describe('archive queries and downloads', () => {
  it('searches literal text and players, filters cohorts, sorts and paginates with independent active KPIs', async () => {
    const db = classroom();
    const a = await enroll('Ngọc');
    await enroll('Hoa');
    await play(a.playerToken, 'a');
    const fresh = await (await create(post({ name: 'Lớp B', schoolYear: '2026', gradeLabel: 'Khối 7' }))).json();
    const query = async (params: string) => (await list(get('?' + params))).json();
    expect(await query('q=&status=&sort=&page=&pageSize=')).toMatchObject({
      activeSessionId: fresh.sessionId, activeSession: { id: fresh.sessionId, kpis: { playerCount: 0, topPlayerName: null } },
      total: 2, page: 1, pageSize: 10, filterOptions: { schoolYears: ['2026', '2025'], gradeLabels: ['Khối 6', 'Khối 7'] },
    });
    for (const q of ['đội', 'riêng', 'Khối 6', '2025', 'Ngọc', '%_']) {
      const result = await query('q=' + encodeURIComponent(q));
      expect(result.total).toBe(1);
      expect(result.items[0]).toMatchObject({ id: initialId, kpis: { playerCount: 2, avgScore: 5,
        topScore: 10, topPlayerName: 'Ngọc', stagesClearedTotal: 1 } });
    }
    expect(db.calls.at(-1)!.params[0]).toBe('%\\%\\_%');
    const sql = db.calls.at(-1)!.sql;
    for (const field of ['cs.name', 'cs.notes', 'cs.school_year', 'cs.grade_label', 'p.display_name']) {
      expect(sql).toContain(field + ' ILIKE f.pattern');
    }
    expect(sql).toMatch(/students_desc.*player_count.*top_score_desc.*top_score.*oldest.*sort_date.*cs.id END ASC.*cs.sort_date DESC, cs.id DESC/);
    expect((await query('status=archived&schoolYear=2025&gradeLabel=Khối%206&semester=HK1')).total).toBe(1);
    expect((await query('status=active&semester=HK1')).total).toBe(0);
    // Archiving and creating in one statement gives the two sessions the same sort timestamp.
    expect((await query('sort=oldest')).items.map((s: Row) => s.id)).toEqual([initialId, fresh.sessionId].sort());
    for (const sort of ['students_desc', 'top_score_desc']) {
      expect((await query('sort=' + sort)).items[0].id).toBe(initialId);
    }
    expect((await query('sort=recent')).items[0].id).toBe(fresh.sessionId);
    expect(await query('page=2&pageSize=1')).toMatchObject({ total: 2, pageSize: 1, items: [{ id: initialId }] });
    expect(await query('page=3&pageSize=1')).toMatchObject({ items: [], total: 2 });
    expect((await inspect()).stagesCatalog.map((s) => s.stageId)).toEqual(['a']);
    expect((await inspect(fresh.sessionId)).stagesCatalog.map((s) => s.stageId)).toEqual(['b', 'a']);
  });

  it('exports a UTF-8 BOM, guarded RFC-4180 cells and a versioned JSON gradebook, auditing both', async () => {
    const db = classroom();
    const an = await enroll('An');
    await play(an.playerToken, 'a');
    db.sessions[0].notes = 'Mục "A",\r\nMục B';
    for (const display_name of ['=CMD()', '+1', '-2', '@SUM', '\tformula', '\rformula', 'A, "B"']) {
      db.players.push({ ...db.players[0], id: randomUUID(), display_name, total_score: 0, stages_cleared: 0 });
    }
    const ctx = context(initialId);
    const csv = await download(get(), ctx);
    expect(csv.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(csv.headers.get('content-disposition')).toMatch(/^attachment; filename="so-diem-doi-do-\d{8}\.csv"$/);
    const bytes = Buffer.from(await csv.arrayBuffer());
    expect([...bytes.subarray(0, 3)]).toEqual([239, 187, 191]);
    const text = bytes.toString();
    expect(text).toContain('"Mục ""A"",\r\nMục B"');
    expect(text).toContain('\r\n\r\nHạng,Học sinh,Danh hiệu,Điểm TB (thang 10),Số ải vượt,Tổng sao,Cập nhật lần cuối');
    expect(text).toContain('[Ải b] Điểm cao nhất,[Ải b] Sao,[Ải b] Số lượt,[Ải a] Điểm cao nhất');
    expect(text).toMatch(/1,An,[^,]+,10,1,3,[^,]+,0,0,0,10,3,1\r\n/);
    for (const formula of ['=CMD()', '+1', '-2', '@SUM', '\tformula']) expect(text).toContain(",'" + formula + ',');
    expect(text).toContain("\"'\rformula\"");
    expect(text).toContain('"A, ""B"""');
    expect(text).not.toMatch(noPrivateFields);
    db.sessions[0].name = '!!!';
    const json = await download(get('?format=json'), ctx);
    expect(json.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(json.headers.get('content-disposition')).toMatch(/so-diem-lop-hoc-\d{8}\.json/);
    const data = await json.json();
    expect(data).toMatchObject({ schemaVersion: 1, exportedAt: expect.any(String), session: { id: initialId } });
    expect(data.students).toHaveLength(8);
    expect(data.auditLogs[0].metadata).toEqual({ format: 'csv', studentCount: 8 });
    expect(JSON.stringify(data)).not.toMatch(noPrivateFields);
    expect(db.logs.map((l) => [l.action, l.metadata])).toEqual([
      ['session.export', { format: 'json', studentCount: 8 }], ['session.export', { format: 'csv', studentCount: 8 }],
    ]);
  });

  it('preserves the live response and exposes a public historical leaderboard without private data', async () => {
    const db = classroom();
    const student = await enroll('An');
    await play(student.playerToken, 'a');
    const live = await (await leaderboard(get())).json();
    expect(Object.keys(live).sort()).toEqual(['entries', 'sessionId', 'sessionName', 'updatedAt']);
    expect(live.entries[0]).toMatchObject({ position: 1, displayName: 'An', totalScore: 10 });
    const fresh = await (await reset(post({ mode: 'clear_current' }))).json();
    expect(await (await leaderboard(get())).json()).toMatchObject({ sessionId: fresh.sessionId, entries: [] });
    const archive = await (await leaderboard(get('?sessionId=' + initialId))).json();
    expect(archive).toMatchObject({ sessionId: initialId, sessionStatus: 'archived', updatedAt: now, archivedAt: now,
      cohort: { schoolYear: '2025', gradeLabel: 'Khối 6', semester: 'HK1' }, entries: live.entries });
    expect(JSON.stringify(archive)).not.toMatch(noPrivateFields);
    expect(JSON.stringify(archive)).not.toMatch(/notes|auditLogs|100%_riêng/);
    expect(db.calls.at(-1)!.sql).not.toMatch(/notes|player_token|teacher_pin|ai_api_key|audit/);
    expect(await (await leaderboard(get('?sessionId=' + fresh.sessionId))).json())
      .toMatchObject({ sessionStatus: 'active', entries: [] });
  });
});
