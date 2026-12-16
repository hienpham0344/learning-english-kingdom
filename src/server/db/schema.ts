import { getSql } from './client';

export async function ensureSchema(): Promise<void> {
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
}
