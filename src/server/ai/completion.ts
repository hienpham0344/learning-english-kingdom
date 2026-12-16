import type { ResolvedAiConfig } from './config';
import { completeGemini } from './providers/gemini';
import { completeOpenAi } from './providers/openai';

export async function callLiveTextCompletion(
  config: ResolvedAiConfig,
  systemInstruction: string,
  userPrompt: string,
  timeoutMs: number,
  jsonMode = false,
): Promise<string> {
  if (config.provider === 'none') throw new Error('No AI provider configured');
  const complete = config.provider === 'gemini' ? completeGemini : completeOpenAi;
  return complete(config, systemInstruction, userPrompt, timeoutMs, jsonMode);
}
