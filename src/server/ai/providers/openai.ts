import { request } from 'node:https';
import { isIP } from 'node:net';
import { z } from 'zod';
import { checkedGatewayAddress, type ResolvedAiConfig } from '../config';

const responseSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().trim().min(1) }) })).nonempty(),
});

export async function postOpenAi(
  config: ResolvedAiConfig, payload: object, signal: AbortSignal, fetchImpl = fetch,
): Promise<Response> {
  const baseUrl = config.baseUrl.replace(/\/+$/, '');
  const endpoint = `${baseUrl}/chat/completions`;
  const address = await checkedGatewayAddress(baseUrl, signal);
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` };
  const body = JSON.stringify(payload);
  if (!address) return fetchImpl(endpoint, { method: 'POST', headers, body, signal, redirect: 'error' });

  // Pin the vetted address while retaining hostname verification and TLS SNI.
  // HTTPS requests do not follow redirects. Never reuse a connection across DNS checks.
  return new Promise((resolve, reject) => {
    const req = request(endpoint, {
      method: 'POST', agent: false, signal, headers, family: isIP(address),
      lookup: (_host, _options, callback) => callback(null, address, isIP(address)),
    }, (res) => {
      const status = res.statusCode ?? 502;
      if (status < 200 || status >= 300) {
        res.resume();
        resolve(new Response(null, { status }));
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('error', reject);
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > 4 * 1024 * 1024) res.destroy(new Error('AI response too large'));
        else chunks.push(chunk);
      });
      res.on('end', () => resolve(new Response(Buffer.concat(chunks).toString('utf8'))));
    });
    req.on('error', reject);
    req.end(body);
  });
}

export async function completeOpenAi(
  config: ResolvedAiConfig,
  systemInstruction: string,
  userPrompt: string,
  timeoutMs: number,
  jsonMode = false,
): Promise<string> {
  const res = await postOpenAi(config, {
    model: config.model,
    temperature: jsonMode ? 0.4 : 0.5,
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    messages: [
      { role: 'system', content: systemInstruction },
      { role: 'user', content: userPrompt },
    ],
  }, AbortSignal.timeout(timeoutMs));
  if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
  return responseSchema.parse(await res.json()).choices[0].message.content;
}
