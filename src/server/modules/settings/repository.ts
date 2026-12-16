import { getSql } from '@/server/db/client';
import type { KingdomSettingsRow } from './mapper';

export function readSettings() {
  return getSql()`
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
}

export function saveSettings(settings: KingdomSettingsRow) {
  return getSql()`
    UPDATE kingdom_settings
    SET
      npc_name = ${settings.npc_name},
      npc_greeting = ${settings.npc_greeting},
      npc_avatar_id = ${settings.npc_avatar_id},
      teacher_pin = ${settings.teacher_pin},
      ai_provider = ${settings.ai_provider},
      ai_api_key = ${settings.ai_api_key},
      ai_base_url = ${settings.ai_base_url},
      ai_model = ${settings.ai_model},
      updated_at = NOW()
    WHERE id = 1
  `;
}
