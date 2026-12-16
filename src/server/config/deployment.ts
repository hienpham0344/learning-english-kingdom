import { z } from 'zod';
import { DEFAULT_ENVIRONMENT, SERVICE_NAME } from '@/config/app';

const optionalText = z.string().optional().transform((value) => value?.trim() || null);

export const deploymentSchema = z.object({
  NODE_ENV: optionalText,
  RAILWAY_SERVICE_NAME: optionalText,
  RAILWAY_ENVIRONMENT_NAME: optionalText,
  RAILWAY_DEPLOYMENT_ID: optionalText,
  RAILWAY_GIT_COMMIT_SHA: optionalText,
  RAILWAY_GIT_BRANCH: optionalText,
});

export function getDeploymentEnv(input: Record<string, string | undefined> = process.env) {
  const env = deploymentSchema.parse(input);
  return {
    service: env.RAILWAY_SERVICE_NAME ?? SERVICE_NAME,
    environment: env.RAILWAY_ENVIRONMENT_NAME ?? env.NODE_ENV ?? DEFAULT_ENVIRONMENT,
    deploymentId: env.RAILWAY_DEPLOYMENT_ID,
    gitCommitSha: env.RAILWAY_GIT_COMMIT_SHA,
    gitBranch: env.RAILWAY_GIT_BRANCH,
  };
}
