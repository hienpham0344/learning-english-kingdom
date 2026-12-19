import type { ResolvedAiConfig } from '../config';

function isGemini35OrNewer(model: string): boolean {
  return /^gemini-(?:3\.[5-9]|4|helium)\b/i.test(model.trim());
}

async function readGeminiErrorDetail(res: Response): Promise<string> {
  try {
    const errBody = (await res.json()) as {
      error?: { status?: string; message?: string };
    };
    const parts = [errBody?.error?.status, errBody?.error?.message]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v) => v.trim());
    if (parts.length > 0) {
      return parts.join(': ').replace(/\s+/g, ' ').slice(0, 160);
    }
  } catch {
    // Ignore non-JSON error bodies
  }
  return '';
}

const PREFERRED_MODEL_ORDER = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-helium',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
];

export async function listAvailableGeminiModels(
  baseUrl: string,
  apiKey: string,
  timeoutMs = 10_000,
): Promise<string[]> {
  const endpoint = `${baseUrl}/models?key=${encodeURIComponent(apiKey)}&pageSize=100`;
  const res = await fetch(endpoint, {
    method: 'GET',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const detail = await readGeminiErrorDetail(res);
    throw new Error(`Gemini HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  const data = (await res.json()) as {
    models?: Array<{
      name?: string;
      supportedGenerationMethods?: string[];
    }>;
  };
  const allNames = (data.models ?? [])
    .filter(
      (m) =>
        typeof m.name === 'string' &&
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent'),
    )
    .map((m) => String(m.name).replace(/^models\//, '').trim())
    .filter((name) => /^gemini-/i.test(name));

  const textChat = allNames.filter(
    (name) =>
      !/embedding|tts|image|live|transcribe|robotics|computer-use|audio|decision|nano-banana|exp|001$/i.test(
        name,
      ),
  );
  const candidates = Array.from(new Set(textChat.length > 0 ? textChat : allNames));
  candidates.sort((a, b) => {
    const idxA = PREFERRED_MODEL_ORDER.indexOf(a);
    const idxB = PREFERRED_MODEL_ORDER.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b);
  });
  return candidates;
}

export async function completeGemini(
  config: ResolvedAiConfig,
  systemInstruction: string,
  userPrompt: string,
  timeoutMs: number,
  jsonMode = false,
): Promise<string> {
  const endpoint = `${config.baseUrl}/models/${encodeURIComponent(
    config.model,
  )}:generateContent?key=${encodeURIComponent(config.apiKey)}`;

  const generationConfig: Record<string, unknown> = {};
  if (!isGemini35OrNewer(config.model)) {
    generationConfig.temperature = jsonMode ? 0.4 : 0.5;
  }
  if (jsonMode) {
    generationConfig.responseMimeType = 'application/json';
  }

  const payload: Record<string, unknown> = {
    systemInstruction: {
      parts: [{ text: systemInstruction }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }],
      },
    ],
  };
  if (Object.keys(generationConfig).length > 0) {
    payload.generationConfig = generationConfig;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const detail = await readGeminiErrorDetail(res);
    throw new Error(`Gemini HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
  };
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const answerParts = parts.filter((p) => !p.thought);
  const selectedParts = answerParts.length > 0 ? answerParts : parts;
  const text = selectedParts
    .map((p) => p.text || '')
    .join('')
    .trim();
  if (!text) {
    throw new Error('Empty Gemini response');
  }
  return text;
}
