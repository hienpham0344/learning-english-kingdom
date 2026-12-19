import { DEFAULT_SESSION_NAME } from '@/lib/constants';
import { getAuthEnv } from '@/server/config/env';
import {
  DEFAULT_SEED_NPC_GREETING,
  DEFAULT_SEED_NPC_NAME,
  SEED_STAGES,
} from '@/server/data/seed-stages';
import { insertQuestion } from '@/server/modules/questions/repository';
import { getSql } from './client';

// Seed and dangling-reference repair use the same election. Concurrent first installs
// can lose the active index race safely because the winner also establishes settings.
export async function ensureSessionSettings(): Promise<void> {
  const defaultPin = getAuthEnv().TEACHER_PIN;
  await getSql()`
    WITH repair AS (
      SELECT 1 WHERE NOT EXISTS (
        SELECT 1 FROM kingdom_settings k JOIN classroom_sessions cs ON cs.id = k.active_session_id
        WHERE k.id = 1 AND cs.is_active AND cs.status = 'active'
      )
    ), existing AS (
      SELECT id, is_active FROM classroom_sessions cs CROSS JOIN repair
      ORDER BY is_active DESC, created_at DESC, id DESC LIMIT 1 FOR UPDATE OF cs
    ), revived AS (
      UPDATE classroom_sessions cs
      SET is_active = TRUE, status = 'active', archived_at = NULL, updated_at = NOW()
      FROM existing e WHERE cs.id = e.id AND NOT e.is_active RETURNING cs.id
    ), made AS (
      INSERT INTO classroom_sessions (name, status, is_active)
      SELECT ${DEFAULT_SESSION_NAME}, 'active', TRUE FROM repair WHERE NOT EXISTS (SELECT 1 FROM existing)
      ON CONFLICT DO NOTHING RETURNING id
    ), chosen AS (
      SELECT id FROM existing WHERE is_active
      UNION ALL SELECT id FROM revived
      UNION ALL SELECT id FROM made
    )
    INSERT INTO kingdom_settings (id, active_session_id, npc_name, npc_greeting,
      npc_avatar_id, teacher_pin, ai_provider)
    SELECT 1, id, ${DEFAULT_SEED_NPC_NAME}, ${DEFAULT_SEED_NPC_GREETING},
      'teacher-mage', ${defaultPin}, 'auto' FROM chosen
    ON CONFLICT (id) DO UPDATE SET active_session_id = EXCLUDED.active_session_id, updated_at = NOW()
    WHERE NOT EXISTS (SELECT 1 FROM classroom_sessions cs
      WHERE cs.id = kingdom_settings.active_session_id AND cs.is_active)
  `;
}

export async function seedDatabase(): Promise<void> {
  const sql = getSql();
  await ensureSessionSettings();

  // Seed the 6 Grade-6 Global Success stages if `stages` table is empty
  const stageCountRows = await sql`SELECT COUNT(*)::int AS cnt FROM stages`;
  const stageCount = Number(stageCountRows[0]?.cnt ?? 0);

  if (stageCount === 0) {
    for (const stage of SEED_STAGES) {
      const inserted = await sql`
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
        ON CONFLICT (id) DO NOTHING RETURNING id
      `;
      if (!inserted.length) continue;

      for (const q of stage.questions) {
        await insertQuestion(stage.id, {
          acceptedAnswers: null,
          ...q,
          options: q.options ?? null,
        });
      }
    }
  }
}
