import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST as join } from '@/app/api/player/join/route';
import { GET as stageQuestions } from '@/app/api/stages/[stageId]/questions/route';
import { POST as reset } from '@/app/api/teacher/reset-leaderboard/route';
import { PATCH as updateSettings } from '@/app/api/teacher/settings/route';
import { isValidAiBaseUrl, resolveActiveAiConfig } from '@/server/ai/config';
import * as teacherGuard from '@/server/auth/teacher-guard';
import { getDeploymentEnv } from '@/server/config/deployment';
import { getAiEnv, getAuthEnv, getDatabaseEnv } from '@/server/config/env';
import * as bootstrap from '@/server/db/bootstrap';
import * as client from '@/server/db/client';
import type { KingdomSettingsRow } from '@/server/modules/settings/mapper';
import * as settingsService from '@/server/modules/settings/service';

const settings: KingdomSettingsRow = {
  id: 1,
  active_session_id: '11111111-1111-4111-8111-111111111111',
  session_name: 'Ca sáng',
  npc_name: 'Cô Giáo',
  npc_greeting: 'Chào em!',
  npc_avatar_id: 'teacher-mage',
  teacher_pin: '2026',
  ai_provider: 'auto',
  ai_api_key: null,
  ai_base_url: null,
  ai_model: null,
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function teacherRequest(body: string, method = 'POST') {
  return new NextRequest('http://localhost/api/teacher/', { method, body });
}

function mockDatabase() {
  vi.spyOn(settingsService, 'getKingdomSettings').mockResolvedValue(settings);
  const sql = vi.fn().mockResolvedValue([]);
  vi.spyOn(client, 'getSql').mockReturnValue(sql as unknown as ReturnType<typeof client.getSql>);
  return sql;
}

function mockTeacher() {
  vi.spyOn(teacherGuard, 'requireTeacherAuth').mockResolvedValue(null);
  return mockDatabase();
}

describe('Lazy server configuration', () => {
  it('requires a non-blank database value only when requested and reads changes at runtime', () => {
    vi.stubEnv('DATABASE_URL', '   ');
    expect(() => getDatabaseEnv()).toThrow(/DATABASE_URL/);
    expect(() => getDatabaseEnv({})).toThrow(/DATABASE_URL/);
    vi.stubEnv('DATABASE_URL', ' offline ');
    expect(getDatabaseEnv()).toEqual({ DATABASE_URL: 'offline' });
    expect(getDatabaseEnv({ DATABASE_URL: ' offline ' })).toEqual({ DATABASE_URL: 'offline' });
    expect(getAuthEnv({}).TEACHER_PIN).toBe('2026');
    expect(getAiEnv({}).OPENAI_BASE_URL).toBe('https://api.openai.com/v1');
  });

  it('reuses a cached Neon client only while the configured URL stays valid and unchanged', () => {
    const cached = vi.fn();
    const url = 'postgresql://example.neon.tech/learning';
    vi.stubGlobal('__ptSqlFn', cached);
    vi.stubGlobal('__ptSqlUrl', url);
    vi.stubEnv('DATABASE_URL', url);
    expect(client.getSql()).toBe(cached);
    vi.stubEnv('DATABASE_URL', '   ');
    expect(() => client.getSql()).toThrow(/DATABASE_URL/);
  });

  it('keeps auth, AI and deployment defaults independent of database configuration', () => {
    expect(getAuthEnv({ TEACHER_PIN: ' ' }).TEACHER_PIN).toBe('2026');
    expect(getAiEnv({ OPENAI_BASE_URL: ' ' })).toEqual({
      GEMINI_API_KEY: '', OPENAI_API_KEY: '', OPENAI_BASE_URL: 'https://api.openai.com/v1',
    });
    expect(getDeploymentEnv({})).toEqual({
      service: 'tieu-vuong-quoc-phuoc-tan', environment: 'development',
      deploymentId: null, gitCommitSha: null, gitBranch: null,
    });
    expect(getDeploymentEnv({ RAILWAY_SERVICE_NAME: '  web  ' }).service).toBe('web');
  });
});

describe('Player and stage queries', () => {
  it.each([true, false])('checks a requested token once, previous session = %s', async (used) => {
    const sql = mockDatabase().mockResolvedValueOnce(used ? [{ id: 'old', session_id: 'other' }] : []);
    const response = await join(new NextRequest('http://localhost/api/player/join', {
      method: 'POST',
      body: JSON.stringify({ displayName: 'An', playerToken: 'requested' }),
    }));
    expect(response.status).toBe(200);
    const inserts = sql.mock.calls.filter(([query]) => query.join('').includes('INSERT INTO players'));
    expect(inserts).toHaveLength(1);
    const token = inserts[0][2];
    if (used) expect(token).toMatch(/^[0-9a-f-]{36}$/i);
    else expect(token).toBe('requested');
    const lookups = sql.mock.calls.filter(([query]) =>
      query.join('').includes('WHERE player_token =') && !query.join('').includes('AND session_id ='),
    );
    expect(lookups).toHaveLength(1);
  });

  it.each([true, false])('counts loaded questions without an aggregate query, royal = %s', async (royal) => {
    vi.spyOn(bootstrap, 'ensureSchemaAndSeed').mockResolvedValue(undefined);
    const sql = mockDatabase()
      .mockResolvedValueOnce([{ id: 'fruit', is_published: true, is_royal_arena: royal }])
      .mockResolvedValueOnce([{ id: 'apple', question_type: 'typing' }]);
    const response = await stageQuestions(
      new NextRequest('http://localhost/api/stages/fruit/questions'),
      { params: Promise.resolve({ stageId: 'fruit' }) },
    );
    expect(response.status).toBe(200);
    expect((await response.json()).stage.questionCount).toBe(1);
    expect(sql).toHaveBeenCalledTimes(2);
    expect(sql.mock.calls[0][0].join('')).not.toMatch(/COUNT\(|GROUP BY/i);
  });
});

describe('AI provider configuration', () => {
  it.each(['https://example.org/v1/', 'http://localhost:8080/api'])('accepts %s', (value) => {
    expect(isValidAiBaseUrl(value)).toBe(true);
  });

  it.each(['', 'https://', 'https:host', 'https:///host', 'file:///tmp/a', 'ftp://host',
    'javascript:alert(1)', '//host', 'https://user:pass@host', 'https://bad host'])(
    'rejects invalid base URL %j', (value) => {
      expect(isValidAiBaseUrl(value)).toBe(false);
    },
  );

  it('rejects an unsafe settings update before any write', async () => {
    const sql = mockTeacher();
    const response = await updateSettings(teacherRequest('{"aiBaseUrl":"file:///tmp/a"}', 'PATCH'));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain('aiBaseUrl');
    expect(sql).not.toHaveBeenCalled();
  });

  it('prefers database settings, then environment, then offline without forwarding invalid URLs', async () => {
    vi.stubEnv('DATABASE_URL', 'offline');
    vi.stubEnv('GEMINI_API_KEY', 'env-gemini');
    vi.stubEnv('OPENAI_API_KEY', 'env-openai');
    vi.stubEnv('OPENAI_BASE_URL', 'https://env.example/v1');
    const read = vi.spyOn(settingsService, 'getKingdomSettings').mockResolvedValue({
      ...settings, ai_provider: 'openai', ai_api_key: 'db-test', ai_model: 'custom',
      ai_base_url: 'https://db.example/v2/',
    });
    expect(await resolveActiveAiConfig()).toMatchObject({
      provider: 'openai', apiKey: 'db-test', model: 'custom', baseUrl: 'https://db.example/v2',
    });
    read.mockResolvedValue({ ...settings, ai_provider: 'openai', ai_base_url: 'file:///tmp/a' });
    expect((await resolveActiveAiConfig()).provider).toBe('none');
    read.mockRejectedValue(new Error('offline'));
    expect((await resolveActiveAiConfig()).provider).toBe('gemini');
    vi.stubEnv('GEMINI_API_KEY', '');
    expect((await resolveActiveAiConfig()).provider).toBe('openai');
    vi.stubEnv('OPENAI_API_KEY', '');
    expect((await resolveActiveAiConfig()).provider).toBe('none');
  });
});

describe('POST /api/teacher/reset-leaderboard', () => {
  it.each([
    '', '{', 'null', '[]', '{}', '{"newSessionName":"Ca mới"}', '{"mode":null}',
    '{"mode":"clear"}', '{"mode":false}', '{"mode":"clear_current","newSessionName":1}',
  ])('rejects %j with 400 and no SQL', async (body) => {
    const sql = mockTeacher();
    const response = await reset(teacherRequest(body));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/JSON|mode|phiên học/);
    expect(settingsService.getKingdomSettings).not.toHaveBeenCalled();
    expect(sql).not.toHaveBeenCalled();
  });

  it.each([
    ['clear_current', undefined, settings.session_name, 'session.archive_and_replay'],
    ['new_session', ' Ca chiều ', 'Ca chiều', 'session.archive_and_create'],
  ] as const)('archives and switches atomically for %s', async (mode, newSessionName, name, action) => {
    const id = '22222222-2222-4222-8222-222222222222';
    const now = new Date();
    const sql = mockTeacher().mockResolvedValueOnce([{
      id, name, status: 'active', is_active: true, created_at: now, updated_at: now,
      archived_session_id: settings.active_session_id,
    }]);
    const response = await reset(teacherRequest(JSON.stringify({ mode, newSessionName })));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      sessionId: id, sessionName: name, archivedSessionId: settings.active_session_id,
      session: { id, name, status: 'active', isActive: true, kpis: { playerCount: 0 } },
    });
    expect(sql).toHaveBeenCalledTimes(1);
    const [strings, ...params] = sql.mock.calls[0];
    const statement = strings.join('?');
    expect(statement).not.toMatch(/\bDELETE\b/i);
    expect(statement).toMatch(/FOR UPDATE[\s\S]+status = 'archived', is_active = FALSE[\s\S]+INSERT INTO classroom_sessions/);
    expect(statement).toContain('session_epoch = session_epoch + 1');
    expect(statement).toContain('INSERT INTO classroom_audit_logs');
    expect(params).toContain(action);
    expect(params[0]).toBe(newSessionName?.trim() ?? null);
  });
});
