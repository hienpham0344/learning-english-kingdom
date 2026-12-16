import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

export function loadEnvLocalIfNeeded(): void {
  if (process.env.DATABASE_URL) {
    return;
  }

  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) {
    return;
  }

  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

const databaseSchema = z.object({
  DATABASE_URL: z.string().trim().min(1, 'DATABASE_URL is not configured in environment or .env.local'),
});

const optionalText = z.string().optional().transform((value) => value?.trim() || '');

const authSchema = z.object({
  NODE_ENV: z.string().optional(),
  TEACHER_PIN: optionalText.transform((pin) => pin || '2026'),
  TEACHER_SESSION_SECRET: z.string().optional(),
  DATABASE_URL: z.string().optional(),
});

const aiSchema = z.object({
  GEMINI_API_KEY: optionalText,
  OPENAI_API_KEY: optionalText,
  OPENAI_BASE_URL: optionalText.transform((value) => value || 'https://api.openai.com/v1'),
});

function runtimeEnv() {
  loadEnvLocalIfNeeded();
  return process.env;
}

type Env = Record<string, string | undefined>;

export const getDatabaseEnv = (input: Env = runtimeEnv()) => databaseSchema.parse(input);
export const getAuthEnv = (input: Env = runtimeEnv()) => authSchema.parse(input);
export const getAiEnv = (input: Env = runtimeEnv()) => aiSchema.parse(input);
export const hasDatabase = () => databaseSchema.safeParse(runtimeEnv()).success;
