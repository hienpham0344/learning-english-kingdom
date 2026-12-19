import { z } from 'zod';
import { getAiEnv } from '@/server/config/env';
import { getKingdomSettings } from '@/server/modules/settings/service';
import type {
  AiConnectionTestRequest, AiConnectionTestResponse, AiErrorCode,
} from '@/types/ai-studio';
import { callLiveTextCompletion } from './completion';
import { StudioError } from '@/server/http/ai-studio';
import { NEW_KEY_REQUIRED, requiresNewAiKey, resolveAiSettings, UnsafeAiEndpoint, type ResolvedAiConfig } from './config';
import { listAvailableGeminiModels } from './providers/gemini';

export const connectionTestSchema = z.object({
  target: z.enum(['saved', 'draft']),
  overrides: z.object({
    aiProvider: z.enum(['auto', 'gemini', 'openai']).optional(),
    aiApiKey: z.string().trim().max(4096).optional(),
    aiBaseUrl: z.string().trim().max(2048).nullish(),
    aiModel: z.string().trim().max(256).nullish(),
  }).strict().optional(),
}).strict();

export function requireReady({ config, preflight }: ReturnType<typeof resolveAiSettings>) {
  if (preflight.status !== 'ready') {
    const invalid = preflight.status === 'invalid_config';
    throw new StudioError(invalid ? 400 : 503, invalid ? 'LLM_CONFIG_INVALID' : 'LLM_NOT_CONFIGURED',
      preflight.messageVi, { preflight });
  }
  return config;
}

function mapAiUpstreamError(error: unknown): StudioError {
  if (error instanceof StudioError) return error;
  if (error instanceof UnsafeAiEndpoint) {
    return new StudioError(400, 'LLM_CONFIG_INVALID', 'Địa chỉ AI trỏ tới mạng nội bộ hoặc không an toàn.');
  }
  if (
    (error instanceof DOMException || error instanceof Error) &&
    (error.name === 'TimeoutError' || error.name === 'AbortError')
  ) {
    return new StudioError(
      503,
      'LLM_UNAVAILABLE',
      'Mô hình phản hồi quá thời gian chờ. Hãy thử mô hình nhẹ hơn (ví dụ: gemini-3.5-flash-lite) hoặc thử lại.',
    );
  }
  if (error instanceof Error) {
    const msg = error.message;
    if (
      /^(Gemini|OpenAI) HTTP (401|403)\b/.test(msg) ||
      (/^(Gemini|OpenAI) HTTP 400\b/.test(msg) && /API_KEY_INVALID|API key not valid/i.test(msg))
    ) {
      return new StudioError(502, 'LLM_AUTH_FAILED', 'Nhà cung cấp từ chối khóa API.');
    }
    if (/^(Gemini|OpenAI) HTTP 404\b/.test(msg)) {
      return new StudioError(
        400,
        'LLM_CONFIG_INVALID',
        'Mô hình AI không tồn tại hoặc không khả dụng cho khóa API này. Hãy chọn mô hình khác.',
      );
    }
    if (/^(Gemini|OpenAI) HTTP 400\b/.test(msg)) {
      return new StudioError(
        400,
        'LLM_CONFIG_INVALID',
        'Yêu cầu tới mô hình AI không hợp lệ (HTTP 400). Hãy bấm "Quét model khả dụng" để chọn mô hình phù hợp.',
      );
    }
    if (/^(Gemini|OpenAI) HTTP 429\b/.test(msg)) {
      return new StudioError(
        503,
        'LLM_UNAVAILABLE',
        'Khóa API đang vượt hạn mức sử dụng (429). Vui lòng thử lại sau hoặc đổi mô hình khác.',
      );
    }
    if (/^(Gemini|OpenAI) HTTP 503\b/.test(msg)) {
      return new StudioError(
        503,
        'LLM_UNAVAILABLE',
        'Máy chủ AI đang quá tải tạm thời (503). Vui lòng thử lại sau vài giây hoặc đổi mô hình khác.',
      );
    }
  }
  return new StudioError(503, 'LLM_UNAVAILABLE', 'Dịch vụ AI không phản hồi hoặc tạm thời không khả dụng.');
}

export async function studioCompletion(
  config: ResolvedAiConfig, system: string, prompt: string, ping = false,
): Promise<string> {
  const timeoutMs = ping ? (config.provider === 'gemini' ? 15_000 : 5000) : 45_000;
  try {
    return await callLiveTextCompletion(config, system, prompt, timeoutMs, !ping);
  } catch (error) {
    throw mapAiUpstreamError(error);
  }
}

async function resolveTestSettings(request: AiConnectionTestRequest) {
  const saved = await getKingdomSettings();
  const env = getAiEnv();
  const overrides = request.target === 'draft' ? request.overrides : undefined;
  const draftKey = overrides?.aiApiKey?.trim();
  const settings = {
    ...saved,
    ai_provider: overrides?.aiProvider ?? saved.ai_provider,
    ai_api_key: draftKey || saved.ai_api_key,
    ai_base_url: overrides?.aiBaseUrl === undefined ? saved.ai_base_url : overrides.aiBaseUrl,
    ai_model: overrides?.aiModel === undefined ? saved.ai_model : overrides.aiModel,
  };
  const resolved = resolveAiSettings(settings, env);
  return { saved, env, overrides, draftKey, settings, resolved };
}

export async function testAiConnection(request: AiConnectionTestRequest) {
  const { saved, env, overrides, draftKey, settings, resolved } = await resolveTestSettings(request);
  const { resolvedProvider, resolvedModel, keySource } = resolved.preflight;
  const start = performance.now();
  const result = (status: number, messageVi: string, code?: AiErrorCode) => {
    const body: AiConnectionTestResponse = {
      ok: status === 200, latencyMs: Math.round(performance.now() - start),
      resolvedProvider, resolvedModel, keySource: draftKey ? 'draft' : keySource,
      messageVi, ...(code && { code }),
    };
    return { status, body };
  };
  if (overrides && !draftKey && requiresNewAiKey(saved, settings, env)) {
    return result(400, NEW_KEY_REQUIRED, 'LLM_CONFIG_INVALID');
  }
  try {
    await studioCompletion(requireReady(resolved), 'Reply with OK.', 'Ping', true);
    return result(200, 'Đã kết nối thành công với nhà cung cấp AI.');
  } catch (error) {
    if (!(error instanceof StudioError)) throw error;
    console.warn('[ai-test]', resolvedProvider, resolvedModel, error.code, error.status);
    return result(error.status, error.message, error.code);
  }
}

export async function listAvailableAiModels(request: AiConnectionTestRequest) {
  const { saved, env, overrides, draftKey, settings, resolved } = await resolveTestSettings(request);
  const { resolvedProvider } = resolved.preflight;
  if (overrides && !draftKey && requiresNewAiKey(saved, settings, env)) {
    return {
      status: 400,
      body: { ok: false, error: NEW_KEY_REQUIRED, code: 'LLM_CONFIG_INVALID' as AiErrorCode, models: [] as string[], resolvedProvider },
    };
  }
  try {
    const config = requireReady(resolved);
    if (config.provider !== 'gemini') {
      return {
        status: 200,
        body: { ok: true, models: [config.model], resolvedProvider: config.provider },
      };
    }
    const models = await listAvailableGeminiModels(config.baseUrl, config.apiKey, 10_000);
    return {
      status: 200,
      body: { ok: true, models, resolvedProvider: 'gemini' as const },
    };
  } catch (error) {
    const mapped = mapAiUpstreamError(error);
    return {
      status: mapped.status,
      body: { ok: false, error: mapped.message, code: mapped.code, models: [] as string[], resolvedProvider },
    };
  }
}
