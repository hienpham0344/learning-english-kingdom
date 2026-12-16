import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export interface HealthResponse {
  readonly ok: true;
  readonly status: 'healthy';
  readonly service: string;
  readonly environment: string;
  readonly deploymentId: string | null;
  readonly gitCommitSha: string | null;
  readonly gitBranch: string | null;
  readonly timestamp: string;
}

function readOptionalEnv(key: string): string | null {
  const raw = process.env[key];
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function GET(): Promise<NextResponse<HealthResponse>> {
  const payload: HealthResponse = {
    ok: true,
    status: 'healthy',
    service: readOptionalEnv('RAILWAY_SERVICE_NAME') ?? 'tieu-vuong-quoc-phuoc-tan',
    environment:
      readOptionalEnv('RAILWAY_ENVIRONMENT_NAME') ??
      readOptionalEnv('NODE_ENV') ??
      'development',
    deploymentId: readOptionalEnv('RAILWAY_DEPLOYMENT_ID'),
    gitCommitSha: readOptionalEnv('RAILWAY_GIT_COMMIT_SHA'),
    gitBranch: readOptionalEnv('RAILWAY_GIT_BRANCH'),
    timestamp: new Date().toISOString(),
  };

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}
