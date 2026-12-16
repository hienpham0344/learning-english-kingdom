import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import { Pool } from 'pg';
import {
  DEFAULT_SESSION_NAME,
  getAvatarSpriteUrl,
  getMonsterSpriteUrl,
  resolveRoyalRank,
} from '@/lib/constants';
import { buildLetterTiles, buildWordTokens } from '@/lib/ranking';
import {
  DEFAULT_SEED_NPC_GREETING,
  DEFAULT_SEED_NPC_NAME,
  SEED_STAGES,
} from '@/lib/server/seed-data';
import type {
  AiProvider,
  LeaderboardEntry,
  PlayerProfile,
  QuestionItem,
  QuestionType,
  StageSummary,
} from '@/types/kingdom';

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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SqlQueryFn = (
  strings: TemplateStringsArray,
  ...values: unknown[]
) => Promise<Record<string, any>[]>;

declare global {
  // eslint-disable-next-line no-var
  var __ptSqlFn: SqlQueryFn | undefined;
  // eslint-disable-next-line no-var
  var __ptSqlUrl: string | undefined;
  // eslint-disable-next-line no-var
  var __ptPgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __ptEnsureSeedPromise: Promise<void> | undefined;
}

function isLocalPostgresUrl(databaseUrl: string): boolean {
  try {
    const parsed = new URL(databaseUrl);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === 'host.docker.internal' ||
      parsed.searchParams.get('sslmode') === 'disable'
    );
  } catch {
    return false;
  }
}

function createLocalPgSql(databaseUrl: string): SqlQueryFn {
  if (globalThis.__ptPgPool && globalThis.__ptSqlUrl !== databaseUrl) {
    void globalThis.__ptPgPool.end().catch(() => {});
    globalThis.__ptPgPool = undefined;
  }
  if (!globalThis.__ptPgPool) {
    globalThis.__ptPgPool = new Pool({
      connectionString: databaseUrl,
      ssl: false,
    });
  }
  const pool = globalThis.__ptPgPool;

  return async (strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = strings[0] ?? '';
    for (let i = 0; i < values.length; i += 1) {
      text += `$${i + 1}${strings[i + 1] ?? ''}`;
    }
    const result = await pool.query(text, values);
    return result.rows;
  };
}

export function getSql(): SqlQueryFn {
  loadEnvLocalIfNeeded();
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not configured in environment or .env.local');
  }
  if (!globalThis.__ptSqlFn || globalThis.__ptSqlUrl !== databaseUrl) {
    globalThis.__ptSqlFn = isLocalPostgresUrl(databaseUrl)
      ? createLocalPgSql(databaseUrl)
      : (neon(databaseUrl) as unknown as SqlQueryFn);
    globalThis.__ptSqlUrl = databaseUrl;
  }
  return globalThis.__ptSqlFn;
}

export interface KingdomSettingsRow {
  id: number;
  active_session_id: string;
  session_name: string;
  npc_name: string;
  npc_greeting: string;
  npc_avatar_id: string;
  teacher_pin: string;
  ai_provider: AiProvider;
  ai_api_key: string | null;
  ai_base_url: string | null;
  ai_model: string | null;
}

async function runSchemaAndSeedInternal(): Promise<void> {
  const sql = getSql();

  await sql`CREATE EXTENSION IF NOT EXISTS pgcrypto`;

  await sql`
    CREATE TABLE IF NOT EXISTS classroom_sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS kingdom_settings (
      id INT PRIMARY KEY DEFAULT 1,
      active_session_id UUID NOT NULL,
      npc_name TEXT NOT NULL,
      npc_greeting TEXT NOT NULL,
      npc_avatar_id TEXT NOT NULL DEFAULT 'teacher-mage',
      teacher_pin TEXT NOT NULL,
      ai_provider TEXT NOT NULL DEFAULT 'auto',
      ai_api_key TEXT,
      ai_base_url TEXT,
      ai_model TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS players (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      session_id UUID NOT NULL REFERENCES classroom_sessions(id) ON DELETE CASCADE,
      player_token TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      avatar_id TEXT NOT NULL,
      total_score INT NOT NULL DEFAULT 0,
      stages_cleared INT NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_players_session_score
    ON players (session_id, total_score DESC, stages_cleared DESC, updated_at ASC)
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS stages (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      monster_name TEXT NOT NULL,
      monster_sprite TEXT NOT NULL,
      description TEXT NOT NULL,
      is_royal_arena BOOLEAN NOT NULL DEFAULT FALSE,
      is_published BOOLEAN NOT NULL DEFAULT TRUE,
      sort_order INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS questions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
      question_type TEXT NOT NULL,
      prompt TEXT NOT NULL,
      tts_text TEXT,
      options JSONB,
      correct_answer TEXT NOT NULL,
      accepted_answers JSONB,
      explanation_vi TEXT NOT NULL,
      points INT NOT NULL DEFAULT 100,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`ALTER TABLE questions ADD COLUMN IF NOT EXISTS accepted_answers JSONB`;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_questions_stage_id ON questions (stage_id)
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS stage_progress (
      player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
      best_score INT NOT NULL DEFAULT 0,
      stars INT NOT NULL DEFAULT 0,
      attempts INT NOT NULL DEFAULT 1,
      cleared BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (player_id, stage_id)
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS ai_explanation_cache (
      question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      wrong_answer_norm TEXT NOT NULL,
      ai_reply TEXT NOT NULL,
      provider TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (question_id, wrong_answer_norm)
    )
  `;

  // Ensure default classroom session + kingdom_settings row (id = 1)
  const existingSessions = await sql`
    SELECT id, name FROM classroom_sessions
    ORDER BY is_active DESC, created_at DESC
    LIMIT 1
  `;

  let activeSessionId: string;
  if (existingSessions.length === 0) {
    const insertedSession = await sql`
      INSERT INTO classroom_sessions (name, is_active)
      VALUES (${DEFAULT_SESSION_NAME}, TRUE)
      RETURNING id
    `;
    activeSessionId = String(insertedSession[0].id);
  } else {
    activeSessionId = String(existingSessions[0].id);
  }

  const defaultPin = process.env.TEACHER_PIN || '2026';

  await sql`
    INSERT INTO kingdom_settings (
      id,
      active_session_id,
      npc_name,
      npc_greeting,
      npc_avatar_id,
      teacher_pin,
      ai_provider
    )
    VALUES (
      1,
      ${activeSessionId}::uuid,
      ${DEFAULT_SEED_NPC_NAME},
      ${DEFAULT_SEED_NPC_GREETING},
      'teacher-mage',
      ${defaultPin},
      'auto'
    )
    ON CONFLICT (id) DO NOTHING
  `;

  // Seed the 6 Grade-6 Global Success stages if `stages` table is empty
  const stageCountRows = await sql`SELECT COUNT(*)::int AS cnt FROM stages`;
  const stageCount = Number(stageCountRows[0]?.cnt ?? 0);

  if (stageCount === 0) {
    for (const stage of SEED_STAGES) {
      await sql`
        INSERT INTO stages (
          id,
          slug,
          title,
          monster_name,
          monster_sprite,
          description,
          is_royal_arena,
          is_published,
          sort_order
        )
        VALUES (
          ${stage.id},
          ${stage.slug},
          ${stage.title},
          ${stage.monsterName},
          ${stage.monsterSprite},
          ${stage.description},
          ${stage.isRoyalArena},
          ${stage.isPublished},
          ${stage.sortOrder}
        )
        ON CONFLICT (id) DO NOTHING
      `;

      for (const q of stage.questions) {
        const optionsJson = q.options ? JSON.stringify(q.options) : null;
        await sql`
          INSERT INTO questions (
            stage_id,
            question_type,
            prompt,
            tts_text,
            options,
            correct_answer,
            accepted_answers,
            explanation_vi,
            points
          )
          VALUES (
            ${stage.id},
            ${q.questionType},
            ${q.prompt},
            ${q.ttsText},
            ${optionsJson}::jsonb,
            ${q.correctAnswer},
            ${serializeAcceptedAnswers(q)}::jsonb,
            ${q.explanationVi},
            ${q.points}
          )
        `;
      }
    }
  }
}

export async function ensureSchemaAndSeed(): Promise<void> {
  if (!globalThis.__ptEnsureSeedPromise) {
    globalThis.__ptEnsureSeedPromise = runSchemaAndSeedInternal().catch((err) => {
      globalThis.__ptEnsureSeedPromise = undefined;
      throw err;
    });
  }
  return globalThis.__ptEnsureSeedPromise;
}

export async function getKingdomSettings(): Promise<KingdomSettingsRow> {
  await ensureSchemaAndSeed();
  const sql = getSql();

  const rows = await sql`
    SELECT
      ks.id,
      ks.active_session_id,
      cs.name AS session_name,
      ks.npc_name,
      ks.npc_greeting,
      ks.npc_avatar_id,
      ks.teacher_pin,
      ks.ai_provider,
      ks.ai_api_key,
      ks.ai_base_url,
      ks.ai_model
    FROM kingdom_settings ks
    LEFT JOIN classroom_sessions cs ON cs.id = ks.active_session_id
    WHERE ks.id = 1
    LIMIT 1
  `;

  const row = rows[0];
  if (!row) {
    throw new Error('kingdom_settings row missing after initialization');
  }

  // Self-heal if active_session_id points to a deleted classroom_session
  if (!row.session_name) {
    const created = await sql`
      INSERT INTO classroom_sessions (name, is_active)
      VALUES (${DEFAULT_SESSION_NAME}, TRUE)
      RETURNING id, name
    `;
    const newSessionId = String(created[0].id);
    const newSessionName = String(created[0].name);
    await sql`
      UPDATE kingdom_settings
      SET active_session_id = ${newSessionId}::uuid, updated_at = NOW()
      WHERE id = 1
    `;
    return {
      id: 1,
      active_session_id: newSessionId,
      session_name: newSessionName,
      npc_name: String(row.npc_name),
      npc_greeting: String(row.npc_greeting),
      npc_avatar_id: String(row.npc_avatar_id),
      teacher_pin: String(row.teacher_pin),
      ai_provider: (row.ai_provider as AiProvider) || 'auto',
      ai_api_key: row.ai_api_key ? String(row.ai_api_key) : null,
      ai_base_url: row.ai_base_url ? String(row.ai_base_url) : null,
      ai_model: row.ai_model ? String(row.ai_model) : null,
    };
  }

  return {
    id: Number(row.id),
    active_session_id: String(row.active_session_id),
    session_name: String(row.session_name),
    npc_name: String(row.npc_name),
    npc_greeting: String(row.npc_greeting),
    npc_avatar_id: String(row.npc_avatar_id),
    teacher_pin: String(row.teacher_pin),
    ai_provider: (row.ai_provider as AiProvider) || 'auto',
    ai_api_key: row.ai_api_key ? String(row.ai_api_key) : null,
    ai_base_url: row.ai_base_url ? String(row.ai_base_url) : null,
    ai_model: row.ai_model ? String(row.ai_model) : null,
  };
}

export function serializeAcceptedAnswers(
  question: Pick<QuestionItem, 'questionType' | 'acceptedAnswers'>,
): string | null {
  return question.questionType === 'typing' && question.acceptedAnswers?.length
    ? JSON.stringify(question.acceptedAnswers)
    : null;
}

function parseArrayColumn(raw: unknown): unknown[] | null {
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return Array.isArray(raw) ? raw : null;
}

export function parseOptionsColumn(raw: unknown): string[] | null {
  return parseArrayColumn(raw)?.map(String) ?? null;
}

function parseAcceptedAnswersColumn(raw: unknown): string[] | null {
  const answers = parseArrayColumn(raw)
    ?.filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
  return answers?.length ? answers : null;
}

export function mapQuestionRow(
  row: Record<string, unknown>,
  includeTokens = false,
): QuestionItem {
  const questionType = String(row.question_type) as QuestionType;
  const correctAnswer = String(row.correct_answer ?? '');
  const options = questionType === 'typing' ? null : parseOptionsColumn(row.options);

  const item: QuestionItem = {
    id: String(row.id),
    stageId: String(row.stage_id),
    questionType,
    prompt: String(row.prompt ?? ''),
    ttsText: row.tts_text != null ? String(row.tts_text) : null,
    options,
    correctAnswer,
    acceptedAnswers:
      questionType === 'typing' ? parseAcceptedAnswersColumn(row.accepted_answers) : null,
    explanationVi: String(row.explanation_vi ?? ''),
    points: Number(row.points ?? 100),
  };

  if (includeTokens) {
    if (questionType === 'fill_blank') {
      item.letterTiles = buildLetterTiles(correctAnswer);
    } else if (questionType === 'word_order') {
      item.wordTokens = buildWordTokens(correctAnswer, options);
    }
  }

  return item;
}

export function mapStageSummaryRow(
  row: Record<string, unknown>,
  royalQuestionCount = 12,
): StageSummary {
  const isRoyalArena = Boolean(row.is_royal_arena);
  const monsterSprite = String(row.monster_sprite || 'chalk-golem');
  const directCount = Number(row.question_count ?? 0);

  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    monsterName: String(row.monster_name),
    monsterSprite,
    monsterSpriteUrl: getMonsterSpriteUrl(monsterSprite),
    description: String(row.description ?? ''),
    isRoyalArena,
    isPublished: Boolean(row.is_published),
    sortOrder: Number(row.sort_order ?? 0),
    questionCount: isRoyalArena ? royalQuestionCount : directCount,
    bestScore: Number(row.best_score ?? 0),
    stars: Number(row.stars ?? 0),
    cleared: Boolean(row.cleared ?? false),
  };
}

export async function getPublishedRegularQuestionCount(): Promise<number> {
  const sql = getSql();
  const rows = await sql`
    SELECT COUNT(*)::int AS cnt
    FROM questions q
    JOIN stages s ON s.id = q.stage_id
    WHERE s.is_published = TRUE AND s.is_royal_arena = FALSE
  `;
  return Math.min(12, Number(rows[0]?.cnt ?? 0));
}

export async function getSessionLeaderboardEntries(
  sessionId: string,
): Promise<LeaderboardEntry[]> {
  const sql = getSql();
  const rows = await sql`
    SELECT
      id,
      display_name,
      avatar_id,
      total_score,
      stages_cleared
    FROM players
    WHERE session_id = ${sessionId}::uuid
    ORDER BY total_score DESC, stages_cleared DESC, updated_at ASC, id ASC
  `;

  return rows.map((row, index) => {
    const position = index + 1;
    const totalScore = Number(row.total_score ?? 0);
    const avatarId = String(row.avatar_id || 'knight-1');
    return {
      playerId: String(row.id),
      position,
      displayName: String(row.display_name),
      avatarId,
      avatarUrl: getAvatarSpriteUrl(avatarId),
      totalScore,
      stagesCleared: Number(row.stages_cleared ?? 0),
      rank: resolveRoyalRank(totalScore, position),
    };
  });
}

export async function getPlayerProfileInSession(
  playerToken: string,
  sessionId: string,
): Promise<PlayerProfile | null> {
  if (!playerToken) {
    return null;
  }
  const sql = getSql();
  const playerRows = await sql`
    SELECT
      id,
      session_id,
      player_token,
      display_name,
      avatar_id,
      total_score,
      stages_cleared
    FROM players
    WHERE player_token = ${playerToken}
      AND session_id = ${sessionId}::uuid
    LIMIT 1
  `;

  const row = playerRows[0];
  if (!row) {
    return null;
  }

  const entries = await getSessionLeaderboardEntries(sessionId);
  const playerId = String(row.id);
  const found = entries.find((entry) => entry.playerId === playerId);
  const totalScore = Number(row.total_score ?? 0);
  const position = found?.position ?? entries.length + 1;
  const avatarId = String(row.avatar_id || 'knight-1');

  return {
    id: playerId,
    sessionId: String(row.session_id),
    playerToken: String(row.player_token),
    displayName: String(row.display_name),
    avatarId,
    avatarUrl: getAvatarSpriteUrl(avatarId),
    totalScore,
    stagesCleared: Number(row.stages_cleared ?? 0),
    rank: resolveRoyalRank(totalScore, position),
    position,
  };
}

export function slugifyStageId(title: string, prefix = 'stage'): string {
  const base = (title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);

  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || prefix}-${suffix}`;
}
