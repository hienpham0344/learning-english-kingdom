import type { ResolvedAiConfig } from '../config';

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

  const res = await fetch(endpoint, {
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
        temperature: jsonMode ? 0.4 : 0.5,
        ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    throw new Error(`Gemini HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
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
