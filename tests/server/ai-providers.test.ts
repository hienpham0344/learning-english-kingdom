import { afterEach, describe, expect, it, vi } from 'vitest';
import { callLiveTextCompletion } from '@/server/ai/completion';
import * as config from '@/server/ai/config';
import { generateStageQuestionsWithAi } from '@/server/ai/generate';
import { sanitizeAiGeneratedQuestions } from '@/server/ai/sanitize';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('AI adapters', () => {
  it('fills a partial AI batch past repeated vocabulary without dropping the AI questions', async () => {
    const request = {
      topic: 'apple: táo\npear: lê\nplum: mận\n'.repeat(5),
      stageTitle: 'Fruit',
      monsterName: 'Fruit',
      monsterSprite: 'chalk-golem',
      questionCount: 15,
    };
    const aiQuestions = [
      {
        questionType: 'multiple_choice' as const,
        prompt: 'Which fruit means "táo"?',
        ttsText: 'apple',
        options: ['pear', 'apple', 'plum', 'banana'],
        correctAnswer: 'apple',
        explanationVi: 'AI explanation',
        points: 100,
      },
      {
        questionType: 'fill_blank' as const,
        prompt: 'She eats a sweet ___ after lunch.',
        ttsText: 'pear',
        options: null,
        correctAnswer: 'pear',
        explanationVi: 'AI explanation',
        points: 100,
      },
      {
        questionType: 'word_order' as const,
        prompt: 'Sắp xếp câu có chứa từ vựng "plum" (mận):',
        ttsText: 'We learn plum in English class.',
        options: null,
        correctAnswer: 'We learn plum in English class',
        explanationVi: 'AI explanation',
        points: 100,
      },
    ];
    const rawPayloadQuestions = [
      { ...aiQuestions[0], correctOptionIndex: 1 },
      aiQuestions[1],
      aiQuestions[2],
    ];
    vi.spyOn(config, 'resolveActiveAiConfig').mockResolvedValue({
      provider: 'openai', model: 'custom', baseUrl: 'https://example.org/v1',
      apiKey: 'test', npcName: 'Teacher',
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
      choices: [{ message: { content: JSON.stringify({ questions: rawPayloadQuestions }) } }],
    })));

    const { questions, source } = await generateStageQuestionsWithAi(request);
    expect(source).toBe('ai');
    expect(questions).toHaveLength(request.questionCount);
    expect(questions.slice(0, 3)).toMatchObject(aiQuestions);
    expect(new Set(questions.map((q) => q.prompt)).size).toBe(request.questionCount);
  });

  it('sends the OpenAI-compatible messages and JSON mode with a generation timeout', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({ choices: [{ message: { content: '  generated  ' } }] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    const result = await callLiveTextCompletion({
      provider: 'openai', model: 'custom', baseUrl: 'https://example.org/v1',
      apiKey: 'test', npcName: 'Teacher',
    }, 'instructions', 'topic', 12000, true);

    expect(result).toBe('generated');
    expect(timeout).toHaveBeenCalledWith(12000);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://example.org/v1/chat/completions');
    expect(init).toMatchObject({
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test' },
      signal: timeout.mock.results[0].value,
    });
    expect(JSON.parse(init.body)).toEqual({
      model: 'custom', temperature: 0.4, response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'instructions' },
        { role: 'user', content: 'topic' },
      ],
    });
  });

  it('encodes Gemini parameters, preserves roles and joins explanation parts', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({ candidates: [{ content: { parts: [{ text: 'Xin ' }, { text: 'chào' }] } }] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    const result = await callLiveTextCompletion({
      provider: 'gemini', model: 'test model', baseUrl: 'https://example.org/v1beta',
      apiKey: 'a+b', npcName: 'Teacher',
    }, 'instructions', 'answer', 4500);

    expect(result).toBe('Xin chào');
    expect(timeout).toHaveBeenCalledWith(4500);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://example.org/v1beta/models/test%20model:generateContent?key=a%2Bb');
    expect(init).toMatchObject({
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      signal: timeout.mock.results[0].value,
    });
    expect(JSON.parse(init.body)).toEqual({
      systemInstruction: { parts: [{ text: 'instructions' }] },
      contents: [{ role: 'user', parts: [{ text: 'answer' }] }],
      generationConfig: { temperature: 0.5 },
    });
  });

  it('omits deprecated temperature and excludes thought parts on Gemini 3.5+ / 3.8 models', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({
        candidates: [{
          content: {
            parts: [
              { text: 'internal reasoning...', thought: true },
              { text: 'OK' },
            ],
          },
        }],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await callLiveTextCompletion({
      provider: 'gemini', model: 'gemini-3.8-flash', baseUrl: 'https://example.org/v1beta',
      apiKey: 'secret', npcName: 'Teacher',
    }, 'Reply with OK.', 'Ping', 15000, false);

    expect(result).toBe('OK');
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({
      systemInstruction: { parts: [{ text: 'Reply with OK.' }] },
      contents: [{ role: 'user', parts: [{ text: 'Ping' }] }],
    });
  });

  it('extracts fenced JSON and removes duplicate pairs without folding Vietnamese accents', () => {
    const questions = ['Quả táo', 'QUẢ   TÁO', 'Qua tao'].map((correctAnswer) => ({
      prompt: 'Fruit?', questionType: 'typing', correctAnswer,
    }));
    const text = ['Here is the JSON', '```json', JSON.stringify({ questions }), '```'].join('\n');
    const result = sanitizeAiGeneratedQuestions(text, ['typing']);
    expect(result.map((item) => item.correctAnswer)).toEqual(['Quả táo', 'Qua tao']);
  });
});
