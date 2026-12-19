import { resolveAiPreflight } from '@/server/ai/config';
import type { AiProvider, TeacherSettingsPublic } from '@/types/kingdom';
import { getAiEnv } from '@/server/config/env';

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

export function mapSettingsRow(row: Record<string, unknown>): KingdomSettingsRow {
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

export function toPublicSettings(settings: KingdomSettingsRow): TeacherSettingsPublic {
  const { GEMINI_API_KEY, OPENAI_API_KEY } = getAiEnv();
  const hasDbKey = Boolean(settings.ai_api_key?.trim());
  const hasEnvKey = Boolean(GEMINI_API_KEY || OPENAI_API_KEY);

  return {
    npcName: settings.npc_name,
    npcGreeting: settings.npc_greeting,
    npcAvatarId: settings.npc_avatar_id,
    sessionId: settings.active_session_id,
    sessionName: settings.session_name,
    aiProvider: settings.ai_provider,
    hasAiKey: hasDbKey || hasEnvKey,
    preflight: resolveAiPreflight(settings),
    aiBaseUrl: settings.ai_base_url ?? '',
    aiModel: settings.ai_model ?? '',
  };
}
