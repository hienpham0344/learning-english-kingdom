import { DEFAULT_NPC_NAME } from '@/lib/constants';
import { getAiEnv, hasDatabase } from '@/server/config/env';
import { getKingdomSettings } from '@/server/modules/settings/service';

export interface ResolvedAiConfig {
  provider: 'gemini' | 'openai' | 'none';
  apiKey: string;
  baseUrl: string;
  model: string;
  npcName: string;
}

export function isValidAiBaseUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!/^https?:\/\/[^/]/i.test(trimmed) || /[\s\\]/.test(trimmed)) return false;
  try {
    const url = new URL(trimmed);
    return Boolean(url.hostname) && !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}

export async function resolveActiveAiConfig(): Promise<ResolvedAiConfig> {
  const env = getAiEnv();
  const settings = hasDatabase() ? await getKingdomSettings().catch(() => null) : null;
  const npcName = settings?.npc_name || DEFAULT_NPC_NAME;
  const offline = { provider: 'none', apiKey: '', baseUrl: '', model: '', npcName } as const;

  let provider = settings?.ai_provider ?? 'auto';
  const key = settings?.ai_api_key?.trim();
  const base = settings?.ai_base_url?.trim();
  const model = settings?.ai_model?.trim();
  if (provider === 'auto') {
    const useGemini = key
      ? key.startsWith('AIza') || (model?.toLowerCase().startsWith('gemini') && !base)
      : Boolean(env.GEMINI_API_KEY);
    provider = useGemini ? 'gemini' : 'openai';
  }

  const apiKey = key || (provider === 'gemini' ? env.GEMINI_API_KEY : env.OPENAI_API_KEY);
  if (!apiKey) return offline;
  if (provider === 'gemini') {
    return {
      provider,
      apiKey,
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      model: model || 'gemini-2.5-flash',
      npcName,
    };
  }

  const baseUrl = base || env.OPENAI_BASE_URL;
  // Never redirect an invalid custom endpoint's key to a different provider.
  if (!isValidAiBaseUrl(baseUrl)) return offline;
  return {
    provider,
    apiKey,
    baseUrl: baseUrl.replace(/\/+$/, ''),
    model: model || 'gpt-4o-mini',
    npcName,
  };
}
