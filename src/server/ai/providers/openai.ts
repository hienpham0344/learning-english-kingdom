import type { ResolvedAiConfig } from '../config';

export async function completeOpenAi(
  config: ResolvedAiConfig,
  systemInstruction: string,
  userPrompt: string,
  timeoutMs: number,
  jsonMode = false,
): Promise<string> {
  const endpoint = `${config.baseUrl}/chat/completions`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: jsonMode ? 0.4 : 0.5,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    throw new Error(`OpenAI HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = (data.choices?.[0]?.message?.content || '').trim();
  if (!text) {
    throw new Error('Empty OpenAI response');
  }
  return text;
}
