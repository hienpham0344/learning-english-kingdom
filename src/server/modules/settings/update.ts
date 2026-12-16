import { isValidAiBaseUrl } from '@/server/ai/config';
import { badRequest } from '@/server/http/errors';
import { renameSession } from '@/server/modules/sessions/repository';
import type { TeacherSettingsUpdateRequest } from '@/types/kingdom';
import { toPublicSettings } from './mapper';
import { saveSettings } from './repository';
import { getKingdomSettings } from './service';

export async function updateSettings(body: TeacherSettingsUpdateRequest) {
  const { aiBaseUrl } = body;
  if (aiBaseUrl !== undefined && (
    typeof aiBaseUrl !== 'string' || (aiBaseUrl.trim() && !isValidAiBaseUrl(aiBaseUrl))
  )) {
    throw badRequest('Địa chỉ AI (aiBaseUrl) phải là URL HTTP hoặc HTTPS hợp lệ.');
  }

  const current = await getKingdomSettings();
  const baseUrl = aiBaseUrl?.trim();
  const provider = body.aiProvider;
  const key = body.aiApiKey?.trim();
  const newPin = body.newPin?.trim().slice(0, 32);
  await saveSettings({
    ...current,
    npc_name: body.npcName?.trim().slice(0, 60) || current.npc_name,
    npc_greeting: body.npcGreeting?.trim().slice(0, 400) || current.npc_greeting,
    npc_avatar_id: body.npcAvatarId?.trim() || current.npc_avatar_id,
    teacher_pin: newPin || current.teacher_pin,
    ai_provider: provider && ['auto', 'gemini', 'openai'].includes(provider)
      ? provider : current.ai_provider,
    ai_api_key: key === '__CLEAR__' ? null : key || current.ai_api_key,
    ai_base_url: baseUrl === undefined ? current.ai_base_url : baseUrl || null,
    ai_model: body.aiModel === undefined ? current.ai_model : body.aiModel.trim() || null,
  });

  const name = body.sessionName?.trim().slice(0, 80);
  if (name) await renameSession(current.active_session_id, name);

  return { settings: toPublicSettings(await getKingdomSettings()), newPin };
}
