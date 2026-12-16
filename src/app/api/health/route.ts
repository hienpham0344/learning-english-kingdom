import type { NextResponse } from 'next/server';
import { getDeploymentEnv } from '@/server/config/deployment';
import { json } from '@/server/http/response';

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

export async function GET(): Promise<NextResponse<HealthResponse>> {
  return json<HealthResponse>({
    ok: true,
    status: 'healthy',
    ...getDeploymentEnv(),
    timestamp: new Date().toISOString(),
  });
}
