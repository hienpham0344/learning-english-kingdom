import { z } from 'zod';
import { isValidAiBaseUrl, NEW_KEY_REQUIRED, requiresNewAiKey, resolveAiPreflight } from '@/server/ai/config';
import { badRequest } from '@/server/http/errors';
import { renameSession } from '@/server/modules/sessions/repository';
import type { TeacherSettingsUpdateRequest } from '@/types/kingdom';
import { toPublicSettings } from './mapper';
import { saveSettings } from './repository';
import { getKingdomSettings } from './service';

const updateSchema = z.object({
  npcName: z.string(), npcGreeting: z.string(), npcAvatarId: z.string(), sessionName: z.string(), newPin: z.string(),
  aiProvider: z.enum(['auto', 'openai', 'gemini']), aiApiKey: z.string().max(4096),
  aiBaseUrl: z.string().max(2048), aiModel: z.string().max(256),
}).partial().strict();

export async function updateSettings(input: TeacherSettingsUpdateRequest) {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) throw badRequest('Dữ liệu cài đặt hoặc aiBaseUrl không hợp lệ.');
  const body = parsed.data;
  const current = await getKingdomSettings();
  const baseUrl = body.aiBaseUrl?.trim();
  const provider = body.aiProvider;
  const key = body.aiApiKey?.trim();
  const newPin = body.newPin?.trim().slice(0, 32);
  const next = {
    ...current,
    npc_name: body.npcName?.trim().slice(0, 60) || current.npc_name,
    npc_greeting: body.npcGreeting?.trim().slice(0, 400) || current.npc_greeting,
    npc_avatar_id: body.npcAvatarId?.trim() || current.npc_avatar_id,
    teacher_pin: newPin || current.teacher_pin,
    ai_provider: provider ?? current.ai_provider,
    ai_api_key: key === '__CLEAR__' ? null : key || current.ai_api_key,
    ai_base_url: baseUrl === undefined ? current.ai_base_url : baseUrl || null,
    ai_model: body.aiModel === undefined ? current.ai_model : body.aiModel.trim() || null,
  };
  if (resolveAiPreflight(next).resolvedProvider === 'gemini') {
    next.ai_base_url = null;
  } else if (baseUrl && !isValidAiBaseUrl(baseUrl)) {
    throw badRequest('Địa chỉ AI (aiBaseUrl) phải là URL HTTP hoặc HTTPS hợp lệ.');
  }
  if ((!key || key === '__CLEAR__') && requiresNewAiKey(current, next)) throw badRequest(NEW_KEY_REQUIRED);
  await saveSettings(next);

  const name = body.sessionName?.trim().slice(0, 80);
  if (name) await renameSession(current.active_session_id, name);

  return { settings: toPublicSettings(await getKingdomSettings()), newPin };
}
