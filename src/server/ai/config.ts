import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { DEFAULT_NPC_NAME } from '@/lib/constants';
import { getAiEnv, hasDatabase } from '@/server/config/env';
import type { KingdomSettingsRow } from '@/server/modules/settings/mapper';
import type { AiProviderPreflight } from '@/types/ai-studio';

export interface ResolvedAiConfig {
  provider: 'gemini' | 'openai' | 'none';
  apiKey: string;
  baseUrl: string;
  model: string;
  npcName: string;
}

type Settings = Partial<Pick<KingdomSettingsRow,
  'ai_provider' | 'ai_api_key' | 'ai_base_url' | 'ai_model' | 'npc_name'>> | null;
type AiEnv = Partial<ReturnType<typeof getAiEnv>>;
export const OPENAI_DEFAULT = 'https://api.openai.com/v1';
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const GEMINI_DEFAULT = 'https://generativelanguage.googleapis.com/v1beta';
export const NEW_KEY_REQUIRED = 'Hãy nhập khóa API mới cho nhà cung cấp hoặc địa chỉ AI này.';
export class UnsafeAiEndpoint extends Error {}

function blockedHost(hostname: string) {
  // URL canonicalizes integer, hex and abbreviated IPv4 addresses before this check.
  const host = hostname.replace(/\.$/, '').replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host === 'metadata.google.internal') return true;
  if (isIP(host) === 6) {
    // Allow global unicast only. Exclude mapped, translated and tunneling addresses.
    const canonical = new URL(`https://[${host}]/`).hostname;
    return !/^\[[23][a-f0-9]{3}:/i.test(canonical) || /^\[(?:2001:0:|2001::|2002:)/.test(canonical);
  }
  if (isIP(host) !== 4) return false;
  const [a, b] = host.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19));
}

export function isValidAiBaseUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!/^https?:\/\/[^/]/i.test(trimmed) || /[\s\\?#\x00-\x1f]/.test(trimmed)) return false;
  try {
    const url = new URL(trimmed);
    if (!url.hostname || url.username || url.password) return false;
    return process.env.NODE_ENV !== 'production' ||
      (url.protocol === 'https:' && !blockedHost(url.hostname));
  } catch {
    return false;
  }
}

export async function checkedGatewayAddress(baseUrl: string, signal: AbortSignal) {
  if (!isValidAiBaseUrl(baseUrl)) throw new UnsafeAiEndpoint();
  if (process.env.NODE_ENV !== 'production' || baseUrl === OPENAI_DEFAULT) return null;
  const host = new URL(baseUrl).hostname.replace(/^\[|\]$/g, '');
  if (isIP(host)) return host;
  signal.throwIfAborted();
  const addresses = await new Promise<{ address: string }[]>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    lookup(host, { all: true }).then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
  if (!addresses.length || addresses.some(({ address }) => !isIP(address) || blockedHost(address))) {
    throw new UnsafeAiEndpoint();
  }
  return addresses[0].address;
}

function endpoint(url: string) {
  return url.trim().replace(/\/+$/, '');
}

function destination(settings: Settings, env: AiEnv) {
  const configuredProvider = settings?.ai_provider ?? 'auto';
  const key = settings?.ai_api_key?.trim();
  const base = settings?.ai_base_url?.trim();
  const model = settings?.ai_model?.trim();
  const useGemini = key
    ? key.startsWith('AIza') || (model?.toLowerCase().startsWith('gemini') && !base)
    : Boolean(env.GEMINI_API_KEY?.trim());
  const provider = configuredProvider === 'auto' ? (useGemini ? 'gemini' : 'openai') : configuredProvider;
  const adminUrl = endpoint(env.OPENAI_BASE_URL?.trim() || OPENAI_DEFAULT);
  const baseUrl = provider === 'gemini' ? GEMINI_DEFAULT : endpoint(base || adminUrl);
  return { configuredProvider, key, model, provider, baseUrl, adminUrl };
}

// Compare the effective provider and the entire base path, including changes made via auto/model.
export function requiresNewAiKey(saved: Settings, proposed: Settings, env: AiEnv = getAiEnv()) {
  const before = destination(saved, env);
  const after = destination(proposed, env);
  if (before.key && after.key && (before.provider !== after.provider || before.baseUrl !== after.baseUrl)) return true;
  return after.provider === 'openai' && after.baseUrl !== after.adminUrl &&
    (!after.key || before.baseUrl !== after.baseUrl || before.provider !== after.provider);
}

export function resolveAiSettings(settings: Settings, env: AiEnv = getAiEnv()) {
  const npcName = settings?.npc_name || DEFAULT_NPC_NAME;
  const { configuredProvider, key, model, provider, baseUrl, adminUrl } = destination(settings, env);
  const unbound = !key && provider === 'openai' && baseUrl !== adminUrl;
  const apiKey = key || (provider === 'gemini' ? env.GEMINI_API_KEY :
    unbound ? undefined : env.OPENAI_API_KEY)?.trim();
  const resolvedModel = model || (provider === 'gemini' ? DEFAULT_GEMINI_MODEL : DEFAULT_OPENAI_MODEL);
  const validEndpoint = isValidAiBaseUrl(baseUrl);
  const invalid = !['openai', 'gemini'].includes(provider) || !validEndpoint ||
    resolvedModel.length > 256 || unbound;
  const status = invalid ? 'invalid_config' : apiKey ? 'ready' : 'missing_key';
  const resolved = configuredProvider !== 'auto' || apiKey || invalid;
  const preflight: AiProviderPreflight = {
    status, configuredProvider,
    keySource: key ? 'db' : apiKey ? 'env' : 'none',
    resolvedProvider: resolved ? provider : null,
    resolvedModel: resolved ? resolvedModel : null,
    hasCustomEndpoint: provider === 'openai' && baseUrl !== OPENAI_DEFAULT,
    messageVi: unbound && validEndpoint ? NEW_KEY_REQUIRED
      : invalid ? 'Cấu hình nhà cung cấp hoặc địa chỉ AI không hợp lệ.'
        : apiKey ? 'Đã cấu hình nhà cung cấp AI.' : 'Chưa có khóa API cho nhà cung cấp đã chọn.',
  };
  const config: ResolvedAiConfig = status === 'ready' && apiKey
    ? { provider, apiKey, baseUrl, model: resolvedModel, npcName }
    : { provider: 'none', apiKey: '', baseUrl: '', model: '', npcName };
  return { config, preflight };
}

export function resolveAiPreflight(settings: Settings, env?: AiEnv): AiProviderPreflight {
  return resolveAiSettings(settings, env).preflight;
}

export async function resolveActiveAiConfig(): Promise<ResolvedAiConfig> {
  const settings = hasDatabase()
    ? await (await import('@/server/modules/settings/service')).getKingdomSettings().catch(() => null)
    : null;
  const { config } = resolveAiSettings(settings);
  if (config.provider === 'openai' && process.env.NODE_ENV === 'production') {
    try {
      await checkedGatewayAddress(config.baseUrl, AbortSignal.timeout(5000));
    } catch {
      return { provider: 'none', apiKey: '', baseUrl: '', model: '', npcName: config.npcName };
    }
  }
  return config;
}
