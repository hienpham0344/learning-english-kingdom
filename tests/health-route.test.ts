import { afterEach, describe, expect, it } from 'vitest';
import { GET, type HealthResponse } from '@/app/api/health/route';

const TRACKED_ENV_KEYS = [
  'RAILWAY_SERVICE_NAME',
  'RAILWAY_ENVIRONMENT_NAME',
  'RAILWAY_DEPLOYMENT_ID',
  'RAILWAY_GIT_COMMIT_SHA',
  'RAILWAY_GIT_BRANCH',
] as const;

const ORIGINAL_ENV: Record<string, string | undefined> = Object.fromEntries(
  TRACKED_ENV_KEYS.map((key) => [key, process.env[key]]),
);

afterEach(() => {
  for (const key of TRACKED_ENV_KEYS) {
    const original = ORIGINAL_ENV[key];
    if (original === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = original;
    }
  }
});

describe('GET /api/health', () => {
  it('returns 200 no-store health payload with null Railway metadata when env vars are unset', async () => {
    for (const key of TRACKED_ENV_KEYS) {
      delete process.env[key];
    }

    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toContain('no-store');

    const body = (await response.json()) as HealthResponse;
    expect(body.ok).toBe(true);
    expect(body.status).toBe('healthy');
    expect(body.service).toBe('tieu-vuong-quoc-phuoc-tan');
    expect(body.deploymentId).toBeNull();
    expect(body.gitCommitSha).toBeNull();
    expect(body.gitBranch).toBeNull();
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
  });

  it('exposes Railway deployment and commit metadata when present', async () => {
    process.env.RAILWAY_SERVICE_NAME = 'web';
    process.env.RAILWAY_ENVIRONMENT_NAME = 'production';
    process.env.RAILWAY_DEPLOYMENT_ID = '32c47fe3-5241-44e4-abba-0e29da117977';
    process.env.RAILWAY_GIT_COMMIT_SHA = '810c82034ccc8c8d09b014681c681a10de8192db';
    process.env.RAILWAY_GIT_BRANCH = 'main';

    const response = await GET();
    const body = (await response.json()) as HealthResponse;

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      status: 'healthy',
      service: 'web',
      environment: 'production',
      deploymentId: '32c47fe3-5241-44e4-abba-0e29da117977',
      gitCommitSha: '810c82034ccc8c8d09b014681c681a10de8192db',
      gitBranch: 'main',
    });
  });
});
