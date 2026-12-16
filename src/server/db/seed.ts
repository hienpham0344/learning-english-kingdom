import { DEFAULT_SESSION_NAME } from '@/lib/constants';
import { getAuthEnv } from '@/server/config/env';
import {
  DEFAULT_SEED_NPC_GREETING,
  DEFAULT_SEED_NPC_NAME,
  SEED_STAGES,
} from '@/server/data/seed-stages';
import { insertQuestion } from '@/server/modules/questions/repository';
import { getSql } from './client';

export async function seedDatabase(): Promise<void> {
  const sql = getSql();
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

  const defaultPin = getAuthEnv().TEACHER_PIN;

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
        await insertQuestion(stage.id, {
          acceptedAnswers: null,
          ...q,
          options: q.options ?? null,
        });
      }
    }
  }
}
