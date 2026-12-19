import { z } from 'zod';
import { StudioError } from '@/server/http/ai-studio';
import { UnsafeAiEndpoint, type ResolvedAiConfig } from './config';
import { postOpenAi } from './providers/openai';

export interface LlmRetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  signal?: AbortSignal;
  sleepImpl?: (ms: number) => Promise<void>;
  randomImpl?: () => number;
  nowImpl?: () => number;
  onRetry?: (info: { attempt: number; delayMs: number; error: unknown }) => void;
}

export class LlmHttpError extends Error {
  readonly status: number;
  readonly headers?: Headers;
  readonly provider: 'gemini' | 'openai';

  constructor(provider: 'gemini' | 'openai', status: number, headers?: Headers) {
    super(`${provider === 'gemini' ? 'Gemini' : 'OpenAI'} HTTP ${status}`);
    this.name = 'LlmHttpError';
    this.provider = provider;
    this.status = status;
    this.headers = headers;
  }
}

const NON_RETRYABLE_CODES = new Set([
  'LLM_NOT_CONFIGURED',
  'LLM_CONFIG_INVALID',
  'LLM_AUTH_FAILED',
]);

const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 405, 422]);
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);
const RETRYABLE_NETWORK_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ECONNREFUSED',
  'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_SOCKET',
]);

const MAX_RETRY_AFTER_MS = 5000;

interface ErrorLike {
  status?: unknown;
  statusCode?: unknown;
  code?: unknown;
  name?: unknown;
  message?: unknown;
  cause?: unknown;
  headers?: unknown;
  retryAfterMs?: unknown;
  response?: {
    status?: unknown;
    headers?: unknown;
  };
}

function collectErrorChain(error: unknown): ErrorLike[] {
  const chain: ErrorLike[] = [];
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === 'object' && !seen.has(current) && chain.length < 6) {
    seen.add(current);
    const item = current as ErrorLike;
    chain.push(item);
    current = item.cause;
  }
  return chain;
}

function extractStatus(item: ErrorLike): number | undefined {
  for (const raw of [item.status, item.statusCode, item.response?.status]) {
    if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 100 && raw <= 599) {
      return raw;
    }
  }
  if (typeof item.message === 'string') {
    const match = item.message.match(/\b(?:Gemini|OpenAI|HTTP)\s+(?:HTTP\s+)?(\d{3})\b/i);
    if (match) return Number(match[1]);
  }
  return undefined;
}

function readHeaderValue(headers: unknown, headerName: string): string | undefined {
  if (!headers || typeof headers !== 'object') return undefined;
  if (typeof (headers as Headers).get === 'function') {
    return (headers as Headers).get(headerName) ?? undefined;
  }
  const record = headers as Record<string, unknown>;
  const target = headerName.toLowerCase();
  for (const [key, value] of Object.entries(record)) {
    if (key.toLowerCase() === target && typeof value === 'string') {
      return value;
    }
  }
  return undefined;
}

export function parseRetryAfterMs(
  error: unknown,
  nowImpl: () => number = Date.now,
  maxDelayMs = MAX_RETRY_AFTER_MS,
): number | undefined {
  const cap = Math.min(MAX_RETRY_AFTER_MS, Math.max(0, maxDelayMs));
  for (const item of collectErrorChain(error)) {
    if (typeof item.retryAfterMs === 'number' && Number.isFinite(item.retryAfterMs) && item.retryAfterMs >= 0) {
      return Math.min(cap, Math.round(item.retryAfterMs));
    }
    const raw =
      readHeaderValue(item.headers, 'retry-after') ??
      readHeaderValue(item.response?.headers, 'retry-after');
    if (!raw) continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
      const seconds = Number(trimmed);
      if (Number.isFinite(seconds) && seconds >= 0) {
        return Math.min(cap, Math.round(seconds * 1000));
      }
    }
    const parsedDate = Date.parse(trimmed);
    if (!Number.isNaN(parsedDate)) {
      const delta = parsedDate - nowImpl();
      if (delta >= 0) {
        return Math.min(cap, Math.round(delta));
      }
    }
  }
  return undefined;
}

export function isRetryableLlmError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return false;
  if (!error) return false;
  if (error instanceof UnsafeAiEndpoint) return false;

  const chain = collectErrorChain(error);
  for (const item of chain) {
    if (typeof item.code === 'string' && NON_RETRYABLE_CODES.has(item.code)) {
      return false;
    }
    const status = extractStatus(item);
    if (status !== undefined && NON_RETRYABLE_STATUSES.has(status)) {
      return false;
    }
  }

  for (const item of chain) {
    const status = extractStatus(item);
    if (status !== undefined) {
      // Notice StudioError(503, 'LLM_UNAVAILABLE') without an explicit HTTP/network cause
      // is only retryable if it actually came from HTTP 503/502/504/429 or transient transport.
      if (item instanceof StudioError && item.code === 'LLM_UNAVAILABLE' && !item.cause) {
        continue;
      }
      return RETRYABLE_STATUSES.has(status);
    }
    if (typeof item.code === 'string' && RETRYABLE_NETWORK_CODES.has(item.code)) {
      return true;
    }
    if (item.name === 'TimeoutError') {
      return true;
    }
    if (item.name === 'AbortError' && !signal?.aborted) {
      return true;
    }
    if (typeof item.message === 'string') {
      if (/\b(ECONNRESET|ETIMEDOUT|EAI_AGAIN|ECONNREFUSED|UND_ERR_CONNECT_TIMEOUT)\b/i.test(item.message)) {
        return true;
      }
      if (/fetch failed|network error|socket hang up/i.test(item.message)) {
        return true;
      }
    }
  }

  return false;
}

function abortReason(signal: AbortSignal): unknown {
  if (signal.reason !== undefined) return signal.reason;
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

async function sleepWithSignal(
  ms: number,
  sleepImpl?: (ms: number) => Promise<void>,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) throw abortReason(signal);
  if (ms <= 0 && !sleepImpl) return;

  const runner = sleepImpl ?? ((duration: number) => new Promise<void>((resolve) => {
    setTimeout(resolve, duration);
  }));

  if (!signal) {
    await runner(ms);
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const onAbort = () => reject(abortReason(signal));
    signal.addEventListener('abort', onAbort, { once: true });
    runner(ms).then(
      () => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

export async function withLlmRetry<T>(
  fn: (attempt: number) => Promise<T>,
  options: LlmRetryOptions = {},
): Promise<T> {
  const maxAttempts = Math.max(1, Math.min(3, Math.floor(options.maxAttempts ?? 3)));
  const maxDelayMs = Math.min(MAX_RETRY_AFTER_MS, Math.max(0, options.maxDelayMs ?? MAX_RETRY_AFTER_MS));
  const defaultBaseDelay = options.sleepImpl ? 250 : (process.env.VITEST ? 1 : 250);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? defaultBaseDelay);
  const randomImpl = options.randomImpl ?? Math.random;
  const nowImpl = options.nowImpl ?? Date.now;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (options.signal?.aborted) {
      throw abortReason(options.signal);
    }
    try {
      const result = await fn(attempt);
      if (options.signal?.aborted) {
        throw abortReason(options.signal);
      }
      return result;
    } catch (error) {
      if (options.signal?.aborted) {
        throw abortReason(options.signal);
      }
      lastError = error;
      if (attempt >= maxAttempts || !isRetryableLlmError(error, options.signal)) {
        throw error;
      }
      const exponential = baseDelayMs * 2 ** (attempt - 1);
      const jitterSpan = baseDelayMs <= 2 ? 1 : 100;
      const jitter = Math.floor(Math.max(0, Math.min(0.999999, randomImpl())) * jitterSpan);
      const retryAfterMs = parseRetryAfterMs(error, nowImpl, maxDelayMs);
      const computedDelay = Math.min(
        maxDelayMs,
        Math.max(exponential + jitter, retryAfterMs ?? 0),
      );
      options.onRetry?.({ attempt, delayMs: computedDelay, error });
      await sleepWithSignal(computedDelay, options.sleepImpl, options.signal);
    }
  }

  throw lastError;
}

const openAiCompletionSchema = z.object({
  choices: z.array(
    z.object({
      message: z.object({
        content: z.string().trim().min(1),
      }),
    }),
  ).nonempty(),
});

async function requestProviderJsonOnce(
  config: ResolvedAiConfig,
  systemInstruction: string,
  userPrompt: string,
  callerSignal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  if (config.provider === 'none') {
    throw new StudioError(503, 'LLM_NOT_CONFIGURED', 'Chưa cấu hình nhà cung cấp AI.');
  }
  const timeoutSignal = AbortSignal.timeout(45_000);
  const signal = callerSignal ? AbortSignal.any([callerSignal, timeoutSignal]) : timeoutSignal;

  if (config.provider === 'gemini') {
    const endpoint = `${config.baseUrl}/models/${encodeURIComponent(
      config.model,
    )}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: 'application/json',
        },
      }),
      signal,
    });
    if (!res.ok) {
      throw new LlmHttpError('gemini', res.status, res.headers);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim() || '';
    if (!text) {
      throw new Error('Empty Gemini response');
    }
    return text;
  }

  const res = await postOpenAi(
    config,
    {
      model: config.model,
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: userPrompt },
      ],
    },
    signal,
    fetchImpl,
  );
  if (!res.ok) {
    throw new LlmHttpError('openai', res.status, res.headers);
  }
  return openAiCompletionSchema.parse(await res.json()).choices[0].message.content;
}

export function mapProviderErrorToStudioError(error: unknown): StudioError {
  if (error instanceof StudioError) return error;
  if (error instanceof UnsafeAiEndpoint) {
    return new StudioError(
      400,
      'LLM_CONFIG_INVALID',
      'Địa chỉ AI trỏ tới mạng nội bộ hoặc không an toàn.',
    );
  }
  for (const item of collectErrorChain(error)) {
    const status = extractStatus(item);
    if (status === 401 || status === 403) {
      return new StudioError(502, 'LLM_AUTH_FAILED', 'Nhà cung cấp từ chối khóa API.');
    }
  }
  return new StudioError(
    503,
    'LLM_UNAVAILABLE',
    'Dịch vụ AI không phản hồi hoặc tạm thời không khả dụng.',
  );
}

export async function studioJsonCompletionWithRetry(
  config: ResolvedAiConfig,
  systemInstruction: string,
  userPrompt: string,
  retryOptions: LlmRetryOptions = {},
  fetchImpl?: typeof fetch,
): Promise<string> {
  try {
    return await withLlmRetry(
      () => requestProviderJsonOnce(
        config,
        systemInstruction,
        userPrompt,
        retryOptions.signal,
        fetchImpl ?? fetch,
      ),
      retryOptions,
    );
  } catch (error) {
    if (retryOptions.signal?.aborted) {
      throw error;
    }
    throw mapProviderErrorToStudioError(error);
  }
}
