import { request as httpsRequest } from 'node:https';
import { EventEmitter } from 'node:events';
import { PATCH } from '@/app/api/teacher/settings/route';
import * as repository from '@/server/modules/settings/repository';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/teacher/ai-test/route';
import { POST as listModelsPost } from '@/app/api/teacher/ai-models/route';
import { isValidAiBaseUrl, resolveAiPreflight } from '@/server/ai/config';
import { mapSettingsRow, toPublicSettings } from '@/server/modules/settings/mapper';
import * as settings from '@/server/modules/settings/service';

const lookup = vi.hoisted(() => vi.fn<() => Promise<{ address: string; family: number }[]>>());
vi.mock('node:dns/promises', () => ({ lookup }));
vi.mock('node:https', async (importOriginal) => ({
  ...await importOriginal<typeof import('node:https')>(), request: vi.fn(),
}));

const row = mapSettingsRow({ ai_provider: 'openai', teacher_pin: 'test-pin' });

function post(body: unknown, authenticated = true) {
  return POST(new NextRequest('http://localhost/api/teacher/ai-test', {
    method: 'POST', body: JSON.stringify(body),
    headers: authenticated ? { 'x-teacher-pin': 'test-pin' } : {},
  }));
}

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'test-only');
  vi.stubEnv('GEMINI_API_KEY', '');
  vi.stubEnv('OPENAI_API_KEY', '');
  vi.stubEnv('OPENAI_BASE_URL', '');
  vi.spyOn(settings, 'getKingdomSettings').mockResolvedValue(row);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
    choices: [{ message: { content: 'OK' } }],
  })));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('AI settings preflight', () => {
  it('resolves auto, explicit providers and DB overrides without exposing a key', () => {
    expect(resolveAiPreflight(null, {})).toMatchObject({
      status: 'missing_key', keySource: 'none', resolvedProvider: null, resolvedModel: null,
    });
    expect(resolveAiPreflight({ ai_provider: 'gemini' }, { OPENAI_API_KEY: 'fake' }))
      .toMatchObject({ status: 'missing_key', keySource: 'none', configuredProvider: 'gemini' });
    expect(resolveAiPreflight(null, { GEMINI_API_KEY: 'fake', OPENAI_API_KEY: 'fake' }))
      .toMatchObject({ status: 'ready', keySource: 'env', resolvedProvider: 'gemini', resolvedModel: 'gemini-3.5-flash-lite' });
    const info = resolveAiPreflight({
      ai_provider: 'auto', ai_api_key: 'fake-db', ai_base_url: 'https://example.org/v1', ai_model: 'local',
    }, { GEMINI_API_KEY: 'fake-env' });
    expect(info).toMatchObject({
      status: 'ready', keySource: 'db', resolvedProvider: 'openai', resolvedModel: 'local', hasCustomEndpoint: true,
    });
    expect(JSON.stringify(info)).not.toContain('fake-');
  });

  it('keeps hasAiKey compatible when only the other provider has a key', () => {
    vi.stubEnv('GEMINI_API_KEY', 'fake-env');
    const result = toPublicSettings(row);
    expect(result).toMatchObject({ hasAiKey: true, preflight: { status: 'missing_key' } });
    expect(JSON.stringify(result)).not.toContain('fake-env');
  });

  it.each([
    'http://example.org/v1', 'https://localhost', 'https://localhost.:8080',
    'https://127.0.0.1', 'https://127.42.0.1', 'https://127.1', 'https://2130706433',
    'https://0.0.0.0', 'https://[::1]', 'https://[::ffff:127.0.0.1]',
    'https://10.1.2.3', 'https://172.16.0.1', 'https://172.31.255.255',
    'https://192.168.44.55', 'https://169.254.169.254', 'https://[fe80::1]',
    'file:///tmp/bad', 'https://user:passwd@example.org', 'https://example.org?redirect=localhost',
  ])('rejects unsafe production endpoint %s', (url) => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(isValidAiBaseUrl(url)).toBe(false);
    expect(resolveAiPreflight({ ai_base_url: url }, {}).status).toBe('invalid_config');
  });

  it('keeps local development and test URLs working and respects private-range boundaries', () => {
    expect(isValidAiBaseUrl('http://localhost:1234')).toBe(true);
    vi.stubEnv('NODE_ENV', 'development');
    expect(isValidAiBaseUrl('http://127.0.0.1:3000')).toBe(true);
    vi.stubEnv('NODE_ENV', 'production');
    expect(isValidAiBaseUrl('https://172.15.0.1')).toBe(true);
    expect(isValidAiBaseUrl('https://172.32.0.1')).toBe(true);
    expect(resolveAiPreflight(row, { OPENAI_BASE_URL: 'http://localhost' }).status).toBe('invalid_config');
  });
});

describe('POST /api/teacher/ai-test', () => {
  it('checks auth and Zod before calling a provider', async () => {
    expect((await post({ target: 'saved' }, false)).status).toBe(401);
    expect((await post({ target: 'other' })).status).toBe(400);
    expect((await post({ target: 'draft', overrides: { aiApiKey: 42 } })).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('pings saved settings once with a five-second timeout and ignores draft overrides', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'fake-env');
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const result = await post({ target: 'saved', overrides: { aiBaseUrl: 'https://elsewhere.example' } });
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({
      ok: true, latencyMs: expect.any(Number), keySource: 'env', resolvedProvider: 'openai',
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('https://api.openai.com/v1/chat/completions', expect.objectContaining({
      method: 'POST', headers: expect.objectContaining({ Authorization: 'Bearer fake-env' }),
    }));
    expect(timeout).toHaveBeenCalledWith(5000);
  });

  it.each(['env', 'db'])('never sends a stored %s key to a new draft endpoint', async (source) => {
    if (source === 'env') vi.stubEnv('OPENAI_API_KEY', 'fake-env');
    else vi.mocked(settings.getKingdomSettings).mockResolvedValue({ ...row, ai_api_key: 'fake-db' });
    const result = await post({ target: 'draft', overrides: { aiBaseUrl: 'https://new.example/v1', aiApiKey: ' ' } });
    expect(result.status).toBe(400);
    expect(await result.json()).toMatchObject({ ok: false, code: 'LLM_CONFIG_INVALID' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('allows an unchanged endpoint and does not follow redirects', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'fake-env');
    vi.stubEnv('OPENAI_BASE_URL', 'https://example.org/v1/');
    const result = await post({ target: 'draft', overrides: { aiBaseUrl: 'https://example.org/v1' } });
    expect(result.status).toBe(200);
    expect(fetch).toHaveBeenCalledWith('https://example.org/v1/chat/completions',
      expect.objectContaining({ redirect: 'error' }));
  });

  it('uses only a supplied draft key at a new URL and never persists or returns it', async () => {
    vi.mocked(settings.getKingdomSettings).mockResolvedValue({ ...row, ai_api_key: 'fake-db' });
    const result = await post({ target: 'draft', overrides: {
      aiApiKey: 'fake-draft', aiModel: 'draft-model', aiBaseUrl: 'https://new.example/v1',
    } });
    const data = await result.json();
    expect(data).toMatchObject({ ok: true, keySource: 'draft', resolvedModel: 'draft-model' });
    expect(JSON.stringify(data)).not.toContain('fake-');
    expect(fetch).toHaveBeenCalledWith('https://new.example/v1/chat/completions',
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer fake-draft' }) }));
  });

  it('uses the Gemini transport with a saved key', async () => {
    vi.mocked(settings.getKingdomSettings).mockResolvedValue({ ...row, ai_provider: 'gemini', ai_api_key: 'fake' });
    vi.mocked(fetch).mockResolvedValue(Response.json({ candidates: [{ content: { parts: [{ text: 'OK' }] } }] }));
    expect(await (await post({ target: 'saved' })).json()).toMatchObject({
      ok: true, resolvedProvider: 'gemini', keySource: 'db',
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('rejects missing keys and invalid URLs without network access', async () => {
    const missing = await post({ target: 'saved' });
    expect(missing.status).toBe(503);
    expect(await missing.json()).toMatchObject({ ok: false, code: 'LLM_NOT_CONFIGURED' });
    const invalid = await post({ target: 'draft', overrides: { aiApiKey: 'fake', aiBaseUrl: 'file:///tmp/a' } });
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({ code: 'LLM_CONFIG_INVALID' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [401, 502, 'LLM_AUTH_FAILED'], [403, 502, 'LLM_AUTH_FAILED'], [404, 400, 'LLM_CONFIG_INVALID'],
    [429, 503, 'LLM_UNAVAILABLE'], [500, 503, 'LLM_UNAVAILABLE'], [0, 503, 'LLM_UNAVAILABLE'],
  ])('maps failure %s without retrying', async (upstream, status, code) => {
    vi.stubEnv('OPENAI_API_KEY', 'fake-env');
    if (upstream) vi.mocked(fetch).mockResolvedValue(new Response('private upstream text', { status: upstream }));
    else vi.mocked(fetch).mockRejectedValue(new DOMException('timeout', 'TimeoutError'));
    const result = await post({ target: 'saved' });
    expect(result.status).toBe(status);
    const data = await result.json();
    expect(data).toMatchObject({ ok: false, code });
    expect(JSON.stringify(data)).not.toContain('private upstream text');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('maps Gemini 400 API_KEY_INVALID, 400 non-auth, 404 model missing, and 429 quota clearly, with 15s Gemini ping timeout', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const cases: Array<[number, unknown, number, string, string]> = [
      [400, { error: { status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.' } }, 502, 'LLM_AUTH_FAILED', 'từ chối khóa API'],
      [400, { error: { status: 'INVALID_ARGUMENT', message: 'temperature is not supported' } }, 400, 'LLM_CONFIG_INVALID', 'HTTP 400'],
      [404, { error: { status: 'NOT_FOUND', message: 'models/old-model is not found' } }, 400, 'LLM_CONFIG_INVALID', 'Mô hình AI không tồn tại'],
      [429, { error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' } }, 503, 'LLM_UNAVAILABLE', '(429)'],
    ];
    for (const [upstreamStatus, body, expectedStatus, expectedCode, expectedText] of cases) {
      vi.mocked(fetch).mockReset();
      vi.mocked(fetch).mockResolvedValue(
        new Response(JSON.stringify(body), { status: upstreamStatus, headers: { 'Content-Type': 'application/json' } }),
      );
      const res = await post({
        target: 'draft',
        overrides: { aiProvider: 'gemini', aiApiKey: 'AIzaFakeKey123', aiModel: 'gemini-3.5-flash-lite' },
      });
      expect(res.status).toBe(expectedStatus);
      const data = await res.json();
      expect(data).toMatchObject({ ok: false, code: expectedCode });
      expect(data.messageVi).toContain(expectedText);
      expect(JSON.stringify(data)).not.toContain('AIzaFakeKey123');
    }
    expect(timeout).toHaveBeenCalledWith(15000);
  });

  it('discovers filtered generateContent Gemini models without leaking API key', async () => {
    vi.mocked(fetch).mockResolvedValue(
      Response.json({
        models: [
          { name: 'models/gemini-embedding-001', supportedGenerationMethods: ['embedContent'] },
          { name: 'models/gemini-3.8-flash-tts', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
        ],
      }),
    );
    const res = await listModelsPost(new NextRequest('http://localhost/api/teacher/ai-models', {
      method: 'POST',
      body: JSON.stringify({ target: 'draft', overrides: { aiProvider: 'gemini', aiApiKey: 'AIzaSecret999' } }),
      headers: { 'x-teacher-pin': 'test-pin' },
    }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toEqual({
      ok: true,
      resolvedProvider: 'gemini',
      models: ['gemini-3.5-flash-lite', 'gemini-3.8-flash'],
    });
    expect(JSON.stringify(data)).not.toContain('AIzaSecret999');
  });
});

describe('Credential binding and production DNS', () => {
  function save(body: unknown) {
    return PATCH(new NextRequest('http://localhost/api/teacher/settings', {
      method: 'PATCH', body: JSON.stringify(body), headers: { 'x-teacher-pin': 'test-pin' },
    }));
  }

  it('never routes the administrator key to a custom saved endpoint or a retained Gemini override', async () => {
    const stale = { ...row, ai_base_url: 'https://untrusted.example/v1' };
    vi.stubEnv('OPENAI_API_KEY', 'fake-admin');
    vi.mocked(settings.getKingdomSettings).mockResolvedValue(stale);
    expect((await post({ target: 'saved' })).status).toBe(400);
    vi.mocked(settings.getKingdomSettings).mockResolvedValue({ ...stale, ai_provider: 'gemini' });
    const test = await post({ target: 'draft', overrides: { aiProvider: 'openai' } });
    expect(test.status).toBe(400);
    expect(await test.json()).toMatchObject({ code: 'LLM_CONFIG_INVALID', keySource: 'none' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['db', 'env'])('requires a replacement key before saving a new destination (%s)', async (source) => {
    vi.stubEnv('OPENAI_API_KEY', 'fake-admin');
    const write = vi.spyOn(repository, 'saveSettings').mockResolvedValue([]);
    if (source === 'db') vi.mocked(settings.getKingdomSettings).mockResolvedValue({
      ...row, ai_base_url: 'https://saved.example/v1', ai_api_key: 'fake-db',
    });
    const aiBaseUrl = 'https://new.example/v1';
    for (const aiApiKey of ['', ' ', '__CLEAR__']) {
      const failure = await save({ aiBaseUrl, aiApiKey });
      expect(failure.status).toBe(400);
      expect(await failure.json()).toMatchObject({ error: expect.stringContaining('khóa API mới') });
    }
    expect(write).not.toHaveBeenCalled();
    expect((await save({ aiBaseUrl, aiApiKey: 'fake-new' })).status).toBe(200);
    expect(write).toHaveBeenCalledWith(expect.objectContaining({ ai_base_url: aiBaseUrl, ai_api_key: 'fake-new' }));
  });

  it('rejects a provider switch that reuses a stored credential, including clearing the gateway', async () => {
    vi.mocked(settings.getKingdomSettings).mockResolvedValue({
      ...row, ai_base_url: 'https://saved.example/v1', ai_api_key: 'fake-db',
    });
    const write = vi.spyOn(repository, 'saveSettings').mockResolvedValue([]);
    for (const overrides of [{ aiProvider: 'gemini' }, { aiBaseUrl: null }, { aiBaseUrl: 'https://saved.example/v2' }]) {
      expect((await post({ target: 'draft', overrides })).status).toBe(400);
    }
    expect((await save({ aiBaseUrl: '' })).status).toBe(400);
    expect((await save({ aiProvider: 'gemini' })).status).toBe(400);
    expect(write).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['auto', 'gemini'] as const)('ignores obsolete base URLs for %s Gemini and clears them on save', async (provider) => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('GEMINI_API_KEY', 'fake-gemini');
    const stale = { ...row, ai_provider: provider, ai_base_url: 'http://localhost' };
    expect(resolveAiPreflight(stale)).toMatchObject({
      status: 'ready', hasCustomEndpoint: false, resolvedProvider: 'gemini',
    });
    vi.mocked(settings.getKingdomSettings).mockResolvedValue(stale);
    const write = vi.spyOn(repository, 'saveSettings').mockResolvedValue([]);
    expect((await save({ aiProvider: provider, aiBaseUrl: 'http://localhost' })).status).toBe(200);
    expect(write).toHaveBeenCalledWith(expect.objectContaining({ ai_base_url: null }));
  });

  it.each(['127.0.0.8', '10.1.0.2', '192.168.1.2', '172.17.0.1', '169.254.169.254',
    '::1', '::ffff:192.168.1.8', 'fd00:ec2::254', 'fe80::5'])('rejects mixed public/private DNS including %s', async (address) => {
    vi.stubEnv('NODE_ENV', 'production');
    lookup.mockResolvedValue([
      { address: '93.184.216.34', family: 4 }, { address, family: address.includes(':') ? 6 : 4 },
    ]);
    const response = await post({ target: 'draft', overrides: {
      aiBaseUrl: 'https://gateway.example/v1', aiApiKey: 'fake-new',
    } });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'LLM_CONFIG_INVALID' });
    expect(lookup).toHaveBeenCalledWith('gateway.example', { all: true });
    expect(httpsRequest).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('pins the verified public IP for TLS and refuses a redirect without another request', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    const send = vi.fn((_url: string, options: {
      lookup: (host: string, options: object, done: (error: null, address: string, family: number) => void) => void;
    }, reply: (res: object) => void) => {
      const done = vi.fn();
      options.lookup('gateway.example', {}, done);
      expect(done).toHaveBeenCalledWith(null, '93.184.216.34', 4);
      return Object.assign(new EventEmitter(), {
        end: () => reply({ statusCode: 302, resume: vi.fn(), headers: { location: 'https://127.0.0.1' } }),
      });
    });
    vi.mocked(httpsRequest).mockImplementation(send as unknown as typeof httpsRequest);
    const response = await post({ target: 'draft', overrides: {
      aiBaseUrl: 'https://gateway.example/v1', aiApiKey: 'fake-new',
    } });
    expect(response.status).toBe(503);
    expect(send).toHaveBeenCalledExactlyOnceWith('https://gateway.example/v1/chat/completions',
      expect.objectContaining({ agent: false, method: 'POST' }), expect.any(Function));
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(fetch).not.toHaveBeenCalled();
  });
});
