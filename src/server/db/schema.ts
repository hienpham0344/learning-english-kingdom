import { getSql } from './client';

export async function ensureSchema(): Promise<void> {
  // One statement keeps the transaction lock on the same connection, including over Neon HTTP.
  await getSql()`
    DO $migration$
    DECLARE
      v_active_id UUID;
      fk RECORD;
    BEGIN
      PERFORM pg_advisory_xact_lock(94827165);
      IF to_regprocedure('gen_random_uuid()') IS NULL THEN
        CREATE EXTENSION IF NOT EXISTS pgcrypto;
      END IF;

      CREATE TABLE IF NOT EXISTS classroom_sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE classroom_sessions
        ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
        ADD COLUMN IF NOT EXISTS school_year TEXT,
        ADD COLUMN IF NOT EXISTS semester TEXT,
        ADD COLUMN IF NOT EXISTS grade_label TEXT,
        ADD COLUMN IF NOT EXISTS notes TEXT,
        ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS uses_custom_playlist BOOLEAN NOT NULL DEFAULT FALSE;
      UPDATE classroom_sessions SET updated_at = COALESCE(updated_at, created_at, NOW())
        WHERE updated_at IS NULL;
      ALTER TABLE classroom_sessions
        ALTER COLUMN updated_at SET DEFAULT NOW(),
        ALTER COLUMN updated_at SET NOT NULL;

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
      );
      ALTER TABLE kingdom_settings ADD COLUMN IF NOT EXISTS session_epoch BIGINT NOT NULL DEFAULT 0;

      SELECT COALESCE(
        (SELECT cs.id FROM kingdom_settings k JOIN classroom_sessions cs ON cs.id = k.active_session_id
          WHERE k.id = 1),
        (SELECT id FROM classroom_sessions WHERE is_active = TRUE ORDER BY created_at DESC, id DESC LIMIT 1),
        (SELECT id FROM classroom_sessions ORDER BY created_at DESC, id DESC LIMIT 1)
      ) INTO v_active_id;
      IF v_active_id IS NOT NULL THEN
        -- Release the unique active slot before restoring the canonical session.
        UPDATE classroom_sessions SET is_active = FALSE, status = 'archived',
          archived_at = COALESCE(archived_at, updated_at, created_at, NOW())
        WHERE id <> v_active_id AND (is_active IS DISTINCT FROM FALSE
          OR status IS DISTINCT FROM 'archived' OR archived_at IS NULL);
        UPDATE classroom_sessions SET is_active = TRUE, status = 'active', archived_at = NULL
        WHERE id = v_active_id AND (is_active IS DISTINCT FROM TRUE
          OR status IS DISTINCT FROM 'active' OR archived_at IS NOT NULL);
        UPDATE kingdom_settings SET active_session_id = v_active_id
        WHERE id = 1 AND active_session_id IS DISTINCT FROM v_active_id;
      END IF;

      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'classroom_sessions'::regclass
                     AND conname = 'chk_classroom_sessions_lifecycle') THEN
        ALTER TABLE classroom_sessions ADD CONSTRAINT chk_classroom_sessions_lifecycle
          CHECK ((status = 'active' AND is_active = TRUE) OR (status = 'archived' AND is_active = FALSE));
      END IF;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_classroom_sessions_single_active
        ON classroom_sessions ((is_active)) WHERE is_active = TRUE;
      CREATE INDEX IF NOT EXISTS idx_classroom_sessions_archive_sort
        ON classroom_sessions (status, COALESCE(archived_at, created_at) DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_classroom_sessions_cohort
        ON classroom_sessions (school_year, grade_label, created_at DESC);

      CREATE TABLE IF NOT EXISTS players (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        session_id UUID NOT NULL REFERENCES classroom_sessions(id) ON DELETE RESTRICT,
        player_token TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        avatar_id TEXT NOT NULL,
        total_score NUMERIC(10,2) NOT NULL DEFAULT 0,
        stages_cleared INT NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE players
        ADD COLUMN IF NOT EXISTS score_rev BIGINT NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ;
      UPDATE players SET created_at = COALESCE(created_at, updated_at, NOW()) WHERE created_at IS NULL;
      ALTER TABLE players ALTER COLUMN created_at SET DEFAULT NOW(), ALTER COLUMN created_at SET NOT NULL;
      FOR fk IN SELECT conname FROM pg_constraint WHERE conrelid = 'players'::regclass
        AND confrelid = 'classroom_sessions'::regclass AND contype = 'f' AND confdeltype <> 'r'
      LOOP
        EXECUTE format('ALTER TABLE players DROP CONSTRAINT %I', fk.conname);
      END LOOP;
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'players'::regclass
        AND confrelid = 'classroom_sessions'::regclass AND contype = 'f' AND confdeltype = 'r') THEN
        ALTER TABLE players ADD CONSTRAINT players_session_id_fkey
          FOREIGN KEY (session_id) REFERENCES classroom_sessions(id) ON DELETE RESTRICT;
      END IF;
      CREATE INDEX IF NOT EXISTS idx_players_session_score
        ON players (session_id, total_score DESC, stages_cleared DESC, updated_at ASC);

      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'players'
          AND column_name = 'total_score' AND data_type = 'integer'
      ) THEN
        DROP VIEW IF EXISTS classroom_session_kpis;
        ALTER TABLE players ALTER COLUMN total_score TYPE NUMERIC(10,2) USING total_score::numeric(10,2);
      END IF;

      CREATE OR REPLACE VIEW classroom_session_kpis AS
        SELECT p.session_id, COUNT(p.id)::int AS player_count,
          COALESCE(ROUND(AVG(p.total_score)::numeric, 2)::float8, 0) AS avg_score,
          COALESCE(ROUND(MAX(p.total_score)::numeric, 2)::float8, 0) AS top_score,
          COALESCE(SUM(p.stages_cleared)::int, 0) AS stages_cleared_total,
          (SELECT t.display_name FROM players t WHERE t.session_id = p.session_id
           ORDER BY t.total_score DESC, t.stages_cleared DESC, t.updated_at ASC, t.id ASC LIMIT 1)
            AS top_player_name
        FROM players p GROUP BY p.session_id;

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
      );
      CREATE TABLE IF NOT EXISTS classroom_session_stages (
        session_id UUID NOT NULL REFERENCES classroom_sessions(id) ON DELETE CASCADE,
        stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
        sort_order INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (session_id, stage_id)
      );
      CREATE INDEX IF NOT EXISTS idx_classroom_session_stages_session
        ON classroom_session_stages (session_id, sort_order ASC, stage_id ASC);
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
      );
      ALTER TABLE questions ADD COLUMN IF NOT EXISTS accepted_answers JSONB;
      CREATE INDEX IF NOT EXISTS idx_questions_stage_id ON questions (stage_id);

      CREATE TABLE IF NOT EXISTS stage_progress (
        player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
        stage_id TEXT NOT NULL,
        best_score NUMERIC(10,2) NOT NULL DEFAULT 0,
        stars INT NOT NULL DEFAULT 0,
        attempts INT NOT NULL DEFAULT 1,
        cleared BOOLEAN NOT NULL DEFAULT FALSE,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (player_id, stage_id)
      );
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'stage_progress'
          AND column_name = 'best_score' AND data_type = 'integer'
      ) THEN
        ALTER TABLE stage_progress ALTER COLUMN best_score TYPE NUMERIC(10,2) USING best_score::numeric(10,2);
      END IF;
      ALTER TABLE stage_progress
        ADD COLUMN IF NOT EXISTS stage_title_snapshot TEXT,
        ADD COLUMN IF NOT EXISTS stage_slug_snapshot TEXT,
        ADD COLUMN IF NOT EXISTS monster_name_snapshot TEXT,
        ADD COLUMN IF NOT EXISTS monster_sprite_snapshot TEXT,
        ADD COLUMN IF NOT EXISTS stage_sort_order_snapshot INTEGER;
      UPDATE stage_progress sp SET
        stage_title_snapshot = COALESCE(sp.stage_title_snapshot, s.title),
        stage_slug_snapshot = COALESCE(sp.stage_slug_snapshot, s.slug),
        monster_name_snapshot = COALESCE(sp.monster_name_snapshot, s.monster_name),
        monster_sprite_snapshot = COALESCE(sp.monster_sprite_snapshot, s.monster_sprite),
        stage_sort_order_snapshot = COALESCE(sp.stage_sort_order_snapshot, s.sort_order)
      FROM stages s WHERE s.id = sp.stage_id AND (sp.stage_title_snapshot IS NULL
        OR sp.stage_slug_snapshot IS NULL OR sp.monster_name_snapshot IS NULL
        OR sp.monster_sprite_snapshot IS NULL OR sp.stage_sort_order_snapshot IS NULL);
      FOR fk IN SELECT conname FROM pg_constraint WHERE conrelid = 'stage_progress'::regclass
        AND confrelid = 'stages'::regclass AND contype = 'f'
      LOOP
        EXECUTE format('ALTER TABLE stage_progress DROP CONSTRAINT %I', fk.conname);
      END LOOP;
      CREATE INDEX IF NOT EXISTS idx_stage_progress_stage_id ON stage_progress (stage_id);

      CREATE TABLE IF NOT EXISTS classroom_audit_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        session_id UUID NOT NULL REFERENCES classroom_sessions(id) ON DELETE RESTRICT,
        related_session_id UUID REFERENCES classroom_sessions(id) ON DELETE RESTRICT,
        action TEXT NOT NULL CHECK (action IN ('session.archive_and_create', 'session.archive_and_replay',
          'session.reactivate', 'session.metadata_update', 'session.export')),
        actor_type TEXT NOT NULL DEFAULT 'teacher',
        reason TEXT,
        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_classroom_audit_session ON classroom_audit_logs (session_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_classroom_audit_related ON classroom_audit_logs (related_session_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_classroom_audit_created ON classroom_audit_logs (created_at DESC);
      CREATE OR REPLACE FUNCTION prevent_classroom_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $fn$
      BEGIN
        RAISE EXCEPTION 'classroom_audit_logs is append-only and immutable';
      END $fn$;
      CREATE OR REPLACE TRIGGER classroom_audit_immutable
        BEFORE UPDATE OR DELETE ON classroom_audit_logs
        FOR EACH ROW EXECUTE FUNCTION prevent_classroom_audit_mutation();

      CREATE TABLE IF NOT EXISTS ai_explanation_cache (
        question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
        wrong_answer_norm TEXT NOT NULL,
        ai_reply TEXT NOT NULL,
        provider TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (question_id, wrong_answer_norm)
      );

      CREATE TABLE IF NOT EXISTS saved_room_presets (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        class_name TEXT NOT NULL,
        game_mode TEXT NOT NULL CHECK (game_mode IN ('knight', 'speed')),
        stage_id TEXT,
        stage_title_snapshot TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_saved_room_presets_updated
        ON saved_room_presets (updated_at DESC, id DESC);

      CREATE TABLE IF NOT EXISTS stage_game_rooms (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        room_code TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        stage_id TEXT NOT NULL,
        stage_slug_snapshot TEXT NOT NULL,
        stage_title_snapshot TEXT NOT NULL,
        monster_name_snapshot TEXT NOT NULL,
        monster_sprite_snapshot TEXT NOT NULL,
        description_snapshot TEXT NOT NULL DEFAULT '',
        is_royal_arena_snapshot BOOLEAN NOT NULL DEFAULT FALSE,
        question_count_snapshot INT NOT NULL DEFAULT 0,
        class_name TEXT NOT NULL,
        school_year TEXT,
        semester TEXT,
        grade_label TEXT,
        notes TEXT,
        game_mode TEXT NOT NULL CHECK (game_mode IN ('knight', 'speed')),
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
        preset_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        closed_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_stage_game_rooms_status_updated
        ON stage_game_rooms (status, updated_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_stage_game_rooms_open_match
        ON stage_game_rooms (stage_id, LOWER(BTRIM(class_name)), game_mode)
        WHERE status = 'open';

      CREATE TABLE IF NOT EXISTS stage_game_room_players (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        room_id UUID NOT NULL REFERENCES stage_game_rooms(id) ON DELETE CASCADE,
        player_token TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        avatar_id TEXT NOT NULL,
        best_score NUMERIC(10,2) NOT NULL DEFAULT 0,
        last_score NUMERIC(10,2) NOT NULL DEFAULT 0,
        stars INT NOT NULL DEFAULT 0,
        attempts INT NOT NULL DEFAULT 0,
        cleared BOOLEAN NOT NULL DEFAULT FALSE,
        best_correct_count INT NOT NULL DEFAULT 0,
        total_questions INT NOT NULL DEFAULT 0,
        best_combo INT NOT NULL DEFAULT 0,
        best_hearts_left INT NOT NULL DEFAULT 0,
        best_time_ms INT,
        score_rev BIGINT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'stage_game_room_players'
          AND column_name = 'best_score' AND data_type = 'integer'
      ) THEN
        ALTER TABLE stage_game_room_players
          ALTER COLUMN best_score TYPE NUMERIC(10,2) USING best_score::numeric(10,2),
          ALTER COLUMN last_score TYPE NUMERIC(10,2) USING last_score::numeric(10,2);
      END IF;
      CREATE INDEX IF NOT EXISTS idx_stage_game_room_players_leaderboard
        ON stage_game_room_players (
          room_id,
          best_score DESC,
          cleared DESC,
          stars DESC,
          COALESCE(best_time_ms, 2147483647) ASC,
          updated_at ASC,
          id ASC
        );
    END $migration$;
  `;
}
