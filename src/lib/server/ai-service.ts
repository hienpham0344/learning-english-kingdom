import { DEFAULT_NPC_NAME } from '@/lib/constants';
import { getKingdomSettings, getSql, loadEnvLocalIfNeeded } from '@/lib/server/db';
import type { ParsedImportQuestion } from '@/lib/import-parser';
import { isQuestionType, normalizeAcceptedAnswers } from '@/lib/question-validation';
import { normalizeEnglishAnswer, normalizeTypingAnswer } from '@/lib/ranking';
import { SEED_STAGES } from '@/lib/server/seed-data';
import type {
  AiExplainResponse,
  AiGenerateQuestionsRequest,
  QuestionItem,
  QuestionType,
} from '@/types/kingdom';

interface ResolvedAiConfig {
  provider: 'gemini' | 'openai' | 'none';
  apiKey: string;
  baseUrl: string;
  model: string;
  npcName: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function resolveActiveAiConfig(): Promise<ResolvedAiConfig> {
  loadEnvLocalIfNeeded();

  let dbProvider = 'auto';
  let dbKey = '';
  let dbBaseUrl = '';
  let dbModel = '';
  let npcName = DEFAULT_NPC_NAME;

  try {
    if (process.env.DATABASE_URL) {
      const settings = await getKingdomSettings();
      dbProvider = settings.ai_provider || 'auto';
      dbKey = (settings.ai_api_key || '').trim();
      dbBaseUrl = (settings.ai_base_url || '').trim();
      dbModel = (settings.ai_model || '').trim();
      npcName = settings.npc_name || DEFAULT_NPC_NAME;
    }
  } catch {
    // Fallback to environment variables if DB is temporarily unreachable
  }

  const envGeminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const envOpenAiKey = (process.env.OPENAI_API_KEY || '').trim();
  const envOpenAiBase = (
    process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1'
  ).trim();

  if (dbProvider === 'gemini') {
    const key = dbKey || envGeminiKey;
    if (key) {
      return {
        provider: 'gemini',
        apiKey: key,
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
        model: dbModel || 'gemini-2.5-flash',
        npcName,
      };
    }
  } else if (dbProvider === 'openai') {
    const key = dbKey || envOpenAiKey;
    if (key) {
      return {
        provider: 'openai',
        apiKey: key,
        baseUrl: (dbBaseUrl || envOpenAiBase || 'https://api.openai.com/v1').replace(
          /\/+$/,
          '',
        ),
        model: dbModel || 'gpt-4o-mini',
        npcName,
      };
    }
  } else {
    // auto detection
    if (dbKey) {
      const looksGemini =
        dbKey.startsWith('AIza') ||
        (dbModel.toLowerCase().startsWith('gemini') && !dbBaseUrl);
      if (looksGemini) {
        return {
          provider: 'gemini',
          apiKey: dbKey,
          baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
          model: dbModel || 'gemini-2.5-flash',
          npcName,
        };
      }
      return {
        provider: 'openai',
        apiKey: dbKey,
        baseUrl: (dbBaseUrl || envOpenAiBase || 'https://api.openai.com/v1').replace(
          /\/+$/,
          '',
        ),
        model: dbModel || 'gpt-4o-mini',
        npcName,
      };
    }

    if (envGeminiKey) {
      return {
        provider: 'gemini',
        apiKey: envGeminiKey,
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
        model: dbModel || 'gemini-2.5-flash',
        npcName,
      };
    }

    if (envOpenAiKey) {
      return {
        provider: 'openai',
        apiKey: envOpenAiKey,
        baseUrl: (dbBaseUrl || envOpenAiBase || 'https://api.openai.com/v1').replace(
          /\/+$/,
          '',
        ),
        model: dbModel || 'gpt-4o-mini',
        npcName,
      };
    }
  }

  return {
    provider: 'none',
    apiKey: '',
    baseUrl: '',
    model: '',
    npcName,
  };
}

export function buildFallbackWrongAnswerReply(
  question: Pick<
    QuestionItem,
    'questionType' | 'prompt' | 'correctAnswer' | 'explanationVi'
  >,
  wrongAnswer: string,
): string {
  const cleanWrong = (wrongAnswer || '').trim();
  const action = question.questionType === 'typing' ? 'nhập' : 'chọn';
  const intro = cleanWrong
    ? `Đừng buồn nhé hiệp sĩ nhỏ! Em vừa ${action} "${cleanWrong}", nhưng đáp án chính xác là "${question.correctAnswer}".`
    : `Cố lên nhé hiệp sĩ nhỏ! Đáp án chính xác của câu này là "${question.correctAnswer}".`;

  const coreExplanation = (question.explanationVi || '').trim();

  let memoryTip = '';
  if (question.questionType === 'typing') {
    memoryTip = 'Mẹo nhớ nhanh: Em hãy kiểm tra lại chính tả, dấu thanh và dấu câu nhé!';
  } else if (question.questionType === 'fill_blank') {
    memoryTip = `Mẹo nhớ nhanh: Hãy đọc to từ "${question.correctAnswer}" (${question.correctAnswer.length} chữ cái) 2 lần để nhớ mặt chữ thật chắc nhé!`;
  } else if (question.questionType === 'word_order') {
    memoryTip =
      'Mẹo nhớ nhanh: Khi sắp xếp câu Tiếng Anh, em hãy tìm Chủ ngữ đứng đầu rồi đến Động từ chính nhé!';
  } else {
    memoryTip =
      'Mẹo nhớ nhanh: Hãy gạch chân từ khóa dấu hiệu trong câu hỏi trước khi tung chiêu ở lượt sau nhé!';
  }

  return [intro, coreExplanation, memoryTip].filter(Boolean).join(' ');
}

async function callLiveTextCompletion(
  config: ResolvedAiConfig,
  systemInstruction: string,
  userPrompt: string,
  timeoutMs: number,
  jsonMode = false,
): Promise<string> {
  if (config.provider === 'gemini') {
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

  if (config.provider === 'openai') {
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

  throw new Error('No AI provider configured');
}

export async function explainWrongAnswer(params: {
  question: QuestionItem;
  wrongAnswer: string;
  npcName?: string;
}): Promise<AiExplainResponse> {
  const config = await resolveActiveAiConfig();
  const npcName = params.npcName || config.npcName || DEFAULT_NPC_NAME;
  const isTyping = params.question.questionType === 'typing';
  const wrongAnswer = isTyping ? normalizeTypingAnswer(params.wrongAnswer) : params.wrongAnswer;
  const correctAnswer = isTyping
    ? normalizeTypingAnswer(params.question.correctAnswer)
    : params.question.correctAnswer;
  const wrongNorm = isTyping
    ? `typing:${wrongAnswer.slice(0, 120)}`
    : normalizeEnglishAnswer(wrongAnswer || '').slice(0, 120) || '__empty__';

  const canUseDbCache =
    Boolean(process.env.DATABASE_URL) && UUID_REGEX.test(params.question.id);

  if (canUseDbCache) {
    try {
      const sql = getSql();
      const cached = await sql`
        SELECT ai_reply
        FROM ai_explanation_cache
        WHERE question_id = ${params.question.id}::uuid
          AND wrong_answer_norm = ${wrongNorm}
        LIMIT 1
      `;
      if (cached.length > 0 && cached[0].ai_reply) {
        return {
          reply: String(cached[0].ai_reply),
          source: 'cache',
          npcName,
        };
      }
    } catch {
      // Proceed gracefully if cache lookup fails
    }
  }

  if (config.provider !== 'none') {
    try {
      const systemInstruction = `Bạn là "${npcName}" — giáo viên Tiếng Anh lớp 6 ấm áp, vui tính tại Tiểu Vương Quốc Phước Tân (Trường THCS Phước Tân). Hãy giải thích cho học sinh lớp 6 bằng tiếng Việt dễ hiểu trong 2-3 câu ngắn gọn, không dùng markdown: (1) khích lệ nhẹ nhàng và chỉ ra vì sao đáp án học sinh vừa chọn chưa đúng, (2) giải thích đáp án đúng kèm 1 mẹo nhớ cực nhanh theo SGK Tiếng Anh 6 Global Success.`;
      const userPrompt = [
        `Câu hỏi: ${params.question.prompt}`,
        `Loại câu: ${params.question.questionType}`,
        isTyping
          ? 'Học sinh tự nhập đáp án. Bỏ qua hoa thường và khoảng trắng thừa, giữ dấu thanh và dấu câu.'
          : '',
        !isTyping && params.question.options?.length
          ? `Các lựa chọn: ${params.question.options.join(' | ')}`
          : '',
        `Học sinh trả lời sai: "${wrongAnswer || '(bỏ trống)'}"`,
        `Đáp án đúng: "${correctAnswer}"`,
        isTyping && params.question.acceptedAnswers?.length
          ? `Các đáp án khác được chấp nhận: ${params.question.acceptedAnswers.map(normalizeTypingAnswer).join(' | ')}`
          : '',
        `Gợi ý sư phạm gốc: ${params.question.explanationVi}`,
      ]
        .filter(Boolean)
        .join('\n');

      const aiReply = await callLiveTextCompletion(
        config,
        systemInstruction,
        userPrompt,
        4500,
        false,
      );

      if (canUseDbCache) {
        try {
          const sql = getSql();
          await sql`
            INSERT INTO ai_explanation_cache (
              question_id,
              wrong_answer_norm,
              ai_reply,
              provider
            )
            VALUES (
              ${params.question.id}::uuid,
              ${wrongNorm},
              ${aiReply},
              ${config.provider}
            )
            ON CONFLICT (question_id, wrong_answer_norm) DO UPDATE SET
              ai_reply = EXCLUDED.ai_reply,
              provider = EXCLUDED.provider,
              created_at = NOW()
          `;
        } catch {
          // Ignore cache write errors
        }
      }

      return {
        reply: aiReply,
        source: 'ai',
        npcName,
      };
    } catch {
      // Fall through to bulletproof pedagogical fallback
    }
  }

  return {
    reply: buildFallbackWrongAnswerReply(params.question, params.wrongAnswer),
    source: 'fallback',
    npcName,
  };
}

const TOPIC_FALLBACK_BANKS: Record<string, ParsedImportQuestion[]> = {
  neighbourhood: [
    {
      questionType: 'multiple_choice',
      prompt: 'Excuse me, could you tell me the ___ to Phuoc Tan Secondary School?',
      ttsText: 'Excuse me, could you tell me the way to Phuoc Tan Secondary School?',
      options: ['way', 'street', 'map', 'place'],
      correctAnswer: 'way',
      explanationVi:
        'Mẫu câu hỏi đường lịch sự trong Unit 4: "Could you tell me the way to ...?" (Bạn chỉ giúp mình đường tới ... được không?).',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'Go straight ahead, then ___ the second turning on the left.',
      ttsText: 'Go straight ahead, then take the second turning on the left.',
      options: ['take', 'do', 'make', 'play'],
      correctAnswer: 'take',
      explanationVi:
        'Cụm chỉ đường cố định trong Unit 4: "take the first/second turning on the left/right" (rẽ ở ngã rẽ thứ nhất/hai bên trái/phải).',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'Life in the countryside is very quiet and ___.',
      ttsText: 'Life in the countryside is very quiet and peaceful.',
      options: ['peaceful', 'noisy', 'crowded', 'polluted'],
      correctAnswer: 'peaceful',
      explanationVi:
        '"Peaceful" là yên bình — đi cùng với "quiet" (yên tĩnh) để miêu tả vùng quê.',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'We saw many beautiful paintings at the art ___ yesterday.',
      ttsText: 'We saw many beautiful paintings at the art gallery yesterday.',
      options: ['gallery', 'station', 'market', 'hospital'],
      correctAnswer: 'gallery',
      explanationVi: '"Art gallery" là phòng triển lãm nghệ thuật.',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: My grandparents often visit the old ___ on full-moon days. (ngôi chùa)',
      ttsText: 'My grandparents often visit the old pagoda on full-moon days.',
      options: null,
      correctAnswer: 'pagoda',
      explanationVi: '"Pagoda" là ngôi chùa trong khu phố hoặc làng quê Việt Nam.',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: There is a big statue in the town ___. (quảng trường)',
      ttsText: 'There is a big statue in the town square.',
      options: null,
      correctAnswer: 'square',
      explanationVi: '"Square" là quảng trường trung tâm thị trấn/thành phố.',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: Living near a supermarket is very ___ for my family. (thuận tiện)',
      ttsText: 'Living near a supermarket is very convenient for my family.',
      options: null,
      correctAnswer: 'convenient',
      explanationVi: '"Convenient" nghĩa là thuận tiện, tiện lợi.',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu chỉ đường: "Đi thẳng rồi rẽ trái."',
      ttsText: 'Go straight and then turn left.',
      options: null,
      correctAnswer: 'Go straight and then turn left',
      explanationVi:
        'Câu mệnh lệnh chỉ đường trong Unit 4: "Go straight" (đi thẳng) + "and then turn left" (rồi rẽ trái).',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu hoàn chỉnh: "Khu phố của mình có một công viên rộng."',
      ttsText: 'My neighbourhood has a large park.',
      options: null,
      correctAnswer: 'My neighbourhood has a large park',
      explanationVi: '"My neighbourhood" (khu phố của mình) là chủ ngữ số ít đi với "has".',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu hỏi gợi ý trong Unit 4: "Chúng mình cùng tới nhà sách nhé?"',
      ttsText: 'Shall we go to the bookshop?',
      options: null,
      correctAnswer: 'Shall we go to the bookshop',
      explanationVi:
        'Mẫu câu rủ bạn cùng đi đâu trong Unit 4: "Shall we + V nguyên mẫu (go to the bookshop)?".',
      points: 100,
    },
  ],
  natural_wonders: [
    {
      questionType: 'multiple_choice',
      prompt: 'Ha Long Bay is famous for thousands of amazing limestone ___.',
      ttsText: 'Ha Long Bay is famous for thousands of amazing limestone islands.',
      options: ['islands', 'deserts', 'forests', 'plasters'],
      correctAnswer: 'islands',
      explanationVi:
        'Vịnh Hạ Long nổi tiếng thế giới với hàng nghìn hòn đảo đá vôi ("limestone islands").',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'You ___ drop litter when visiting Phong Nha Cave.',
      ttsText: "You mustn't drop litter when visiting Phong Nha Cave.",
      options: ["mustn't", 'must', 'need', 'can'],
      correctAnswer: "mustn't",
      explanationVi:
        '"Mustn\'t" (không được phép) dùng cho điều cấm để bảo vệ thiên nhiên: không được xả rác ("drop litter").',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'Remember to put on ___ because the sun on Phu Quoc beach is very strong.',
      ttsText: 'Remember to put on suncream because the sun on Phu Quoc beach is very strong.',
      options: ['suncream', 'scissors', 'compass', 'plaster'],
      correctAnswer: 'suncream',
      explanationVi: '"Suncream" là kem chống nắng cần mang theo khi đi biển.',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'Fansipan is the highest ___ in Viet Nam.',
      ttsText: 'Fansipan is the highest mountain in Viet Nam.',
      options: ['mountain', 'river', 'valley', 'lake'],
      correctAnswer: 'mountain',
      explanationVi: 'Fansipan là ngọn núi ("mountain") cao nhất Việt Nam.',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: Ban Gioc is a very beautiful ___ in Cao Bang province. (thác nước)',
      ttsText: 'Ban Gioc is a very beautiful waterfall in Cao Bang province.',
      options: null,
      correctAnswer: 'waterfall',
      explanationVi: '"Waterfall" là thác nước (Thác Bản Giốc ở Cao Bằng).',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: Son Doong is the largest natural ___ in the world. (hang động)',
      ttsText: 'Son Doong is the largest natural cave in the world.',
      options: null,
      correctAnswer: 'cave',
      explanationVi: '"Cave" là hang động (Hang Sơn Đoòng ở Quảng Bình).',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: Put your water bottle and map inside your ___. (ba lô leo núi)',
      ttsText: 'Put your water bottle and map inside your backpack.',
      options: null,
      correctAnswer: 'backpack',
      explanationVi: '"Backpack" là chiếc ba lô đeo vai khi đi dã ngoại.',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu với "must" (Unit 5): "Chúng ta phải tới đúng giờ."',
      ttsText: 'We must arrive on time.',
      options: null,
      correctAnswer: 'We must arrive on time',
      explanationVi:
        'Sau động từ khuyết thiếu "must" (phải), động từ luôn ở dạng nguyên mẫu: "We must arrive on time".',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu hoàn chỉnh: "Vịnh Hạ Long là một kỳ quan thiên nhiên."',
      ttsText: 'Ha Long Bay is a natural wonder.',
      options: null,
      correctAnswer: 'Ha Long Bay is a natural wonder',
      explanationVi: '"Natural wonder" là kỳ quan thiên nhiên trong Unit 5 Tiếng Anh 6.',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu hoàn chỉnh: "Bạn không được bẻ cành hoa trong công viên."',
      ttsText: 'You must not pick flowers here.',
      options: null,
      correctAnswer: 'You must not pick flowers here',
      explanationVi: '"Must not + V nguyên mẫu" dùng để nhắc nhở điều không được phép làm.',
      points: 100,
    },
  ],
  tet_holiday: [
    {
      questionType: 'multiple_choice',
      prompt: 'At Tet, children receive ___ money in red envelopes from adults.',
      ttsText: 'At Tet, children receive lucky money in red envelopes from adults.',
      options: ['lucky', 'happy', 'funny', 'magic'],
      correctAnswer: 'lucky',
      explanationVi: '"Lucky money" là tiền lì xì may mắn ngày Tết (Unit 6: Our Tet Holiday).',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'You ___ help your parents clean and decorate the house before Tet.',
      ttsText: 'You should help your parents clean and decorate the house before Tet.',
      options: ['should', "shouldn't", "don't", 'aren\'t'],
      correctAnswer: 'should',
      explanationVi: '"Should + V nguyên mẫu" dùng để khuyên điều nên làm dịp Tết.',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'People say children ___ break dishes or bowls on New Year\'s Day.',
      ttsText: "People say children shouldn't break dishes or bowls on New Year's Day.",
      options: ["shouldn't", 'should', 'are', 'does'],
      correctAnswer: "shouldn't",
      explanationVi: '"Shouldn\'t" (không nên) dùng cho điều kiêng kỵ như làm vỡ bát đĩa đầu năm.',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'We watch colourful ___ in the sky on New Year\'s Eve.',
      ttsText: "We watch colourful fireworks in the sky on New Year's Eve.",
      options: ['fireworks', 'textbooks', 'wardrobes', 'calculators'],
      correctAnswer: 'fireworks',
      explanationVi: '"Fireworks" là pháo hoa đêm Giao thừa.',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: Vietnamese families ___ their houses with peach blossoms at Tet. (trang trí)',
      ttsText: 'Vietnamese families decorate their houses with peach blossoms at Tet.',
      options: null,
      correctAnswer: 'decorate',
      explanationVi: '"Decorate" là trang trí nhà cửa đón Tết.',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: We often visit our grandparents and ___ during Tet holiday. (họ hàng)',
      ttsText: 'We often visit our grandparents and relatives during Tet holiday.',
      options: null,
      correctAnswer: 'relatives',
      explanationVi: '"Relatives" là anh em họ hàng trong gia đình.',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: Banh chung is our special traditional ___ at Tet. (món ăn / thực phẩm)',
      ttsText: 'Banh chung is our special traditional food at Tet.',
      options: null,
      correctAnswer: 'food',
      explanationVi: '"Traditional food" là món ăn truyền thống ngày Tết.',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu lời khuyên dịp Tết: "Chúng ta nên mỉm cười thật nhiều vào dịp Tết."',
      ttsText: 'We should smile a lot at Tet.',
      options: null,
      correctAnswer: 'We should smile a lot at Tet',
      explanationVi: 'Cấu trúc "We should + V nguyên mẫu" diễn tả lời khuyên tích cực.',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu hoàn chỉnh: "Mẹ mình nấu nhiều món ăn ngon dịp Tết."',
      ttsText: 'My mother cooks special food at Tet.',
      options: null,
      correctAnswer: 'My mother cooks special food at Tet',
      explanationVi: '"Cook special food" là nấu các món ăn đặc biệt ngày Tết.',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu hoàn chỉnh: "Trẻ em không nên ăn quá nhiều kẹo."',
      ttsText: 'Children should not eat too many sweets.',
      options: null,
      correctAnswer: 'Children should not eat too many sweets',
      explanationVi: '"Should not + V nguyên mẫu" dùng để khuyên không nên làm gì.',
      points: 100,
    },
  ],
  prepositions: [
    {
      questionType: 'multiple_choice',
      prompt: 'The clock is hanging ___ the wall above the teacher\'s desk.',
      ttsText: "The clock is hanging on the wall above the teacher's desk.",
      options: ['on', 'in', 'under', 'between'],
      correctAnswer: 'on',
      explanationVi: 'Đồ vật treo trên bề mặt bức tường dùng giới từ "on the wall".',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'Lan sits ___ Minh and Hoa in the classroom.',
      ttsText: 'Lan sits between Minh and Hoa in the classroom.',
      options: ['between', 'behind', 'under', 'in'],
      correctAnswer: 'between',
      explanationVi: '"Between A and B" nghĩa là ở giữa hai người/vật A và B.',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'There is a small garden in ___ of our school library.',
      ttsText: 'There is a small garden in front of our school library.',
      options: ['front', 'next', 'behind', 'near'],
      correctAnswer: 'front',
      explanationVi: 'Cụm giới từ cố định là "in front of" (ở phía trước).',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'The bookshop is next ___ the post office.',
      ttsText: 'The bookshop is next to the post office.',
      options: ['to', 'of', 'at', 'in'],
      correctAnswer: 'to',
      explanationVi: 'Cụm giới từ cố định là "next to" (ngay bên cạnh).',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: Your school shoes are ___ the bed! (ở phía dưới)',
      ttsText: 'Your school shoes are under the bed!',
      options: null,
      correctAnswer: 'under',
      explanationVi: '"Under" là ở phía dưới (dưới gầm giường/bàn).',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: The broom is hiding ___ the classroom door. (ở phía sau)',
      ttsText: 'The broom is hiding behind the classroom door.',
      options: null,
      correctAnswer: 'behind',
      explanationVi: '"Behind" có nghĩa là ở đằng sau, phía sau.',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: The bakery is ___ the supermarket across the street. (đối diện)',
      ttsText: 'The bakery is opposite the supermarket across the street.',
      options: null,
      correctAnswer: 'opposite',
      explanationVi: '"Opposite" là ở đối diện (bên kia đường).',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu vị trí: "Quả bóng nằm ở dưới cái ghế."',
      ttsText: 'The ball is under the chair.',
      options: null,
      correctAnswer: 'The ball is under the chair',
      explanationVi: 'Cấu trúc vị trí: "The ball + is + under + the chair".',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu vị trí: "Cặp sách của mình ở trên bàn học."',
      ttsText: 'My schoolbag is on the desk.',
      options: null,
      correctAnswer: 'My schoolbag is on the desk',
      explanationVi: '"On the desk" là đặt ở trên mặt bàn học.',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu vị trí: "Ngân hàng nằm cạnh rạp chiếu phim."',
      ttsText: 'The bank is next to the cinema.',
      options: null,
      correctAnswer: 'The bank is next to the cinema',
      explanationVi: '"Next to" nghĩa là ở kế bên, sát cạnh.',
      points: 100,
    },
  ],
  comparatives: [
    {
      questionType: 'multiple_choice',
      prompt: 'Ho Chi Minh City is ___ than my small hometown.',
      ttsText: 'Ho Chi Minh City is bigger than my small hometown.',
      options: ['bigger', 'big', 'more big', 'biggest'],
      correctAnswer: 'bigger',
      explanationVi:
        'Tính từ ngắn "big" kết thúc bằng 1 nguyên âm + 1 phụ âm nên gấp đôi "g" rồi thêm "-er": "bigger than".',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'A village in the countryside is ___ than a busy city street.',
      ttsText: 'A village in the countryside is more peaceful than a busy city street.',
      options: ['more peaceful', 'peacefuller', 'peaceful', 'most peaceful'],
      correctAnswer: 'more peaceful',
      explanationVi:
        '"Peaceful" là tính từ dài (2 âm tiết không tận cùng bằng -y) nên dùng "more + tính từ dài + than".',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'This market is ___ than the library in the morning.',
      ttsText: 'This market is noisier than the library in the morning.',
      options: ['noisier', 'noisy', 'more noisy', 'noisiest'],
      correctAnswer: 'noisier',
      explanationVi:
        'Tính từ 2 âm tiết tận cùng bằng "-y" như "noisy", "happy" đổi "y" -> "i" + "-er" -> "noisier".',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'Fresh fruit is ___ for your health than fast food.',
      ttsText: 'Fresh fruit is better for your health than fast food.',
      options: ['better', 'gooder', 'more good', 'well'],
      correctAnswer: 'better',
      explanationVi:
        'Trường hợp đặc biệt cần nhớ kỹ: dạng so sánh hơn của "good" là "better"!',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: Nam is ___ than his younger brother. (so sánh hơn của "tall")',
      ttsText: 'Nam is taller than his younger brother.',
      options: null,
      correctAnswer: 'taller',
      explanationVi: 'Tính từ ngắn "tall" thêm "-er" -> "taller than" (cao hơn).',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: The new street is ___ than the old lane. (so sánh hơn của "wide")',
      ttsText: 'The new street is wider than the old lane.',
      options: null,
      correctAnswer: 'wider',
      explanationVi: 'Tính từ ngắn "wide" tận cùng bằng "-e" chỉ cần thêm "-r" -> "wider".',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: A bicycle is ___ than a motorbike. (so sánh hơn của "cheap")',
      ttsText: 'A bicycle is cheaper than a motorbike.',
      options: null,
      correctAnswer: 'cheaper',
      explanationVi: 'Tính từ ngắn "cheap" thêm "-er" -> "cheaper" (rẻ hơn).',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu so sánh hơn: "Ngôi nhà này rộng hơn ngôi nhà kia."',
      ttsText: 'This house is larger than that house.',
      options: null,
      correctAnswer: 'This house is larger than that house',
      explanationVi: 'Công thức so sánh hơn với tính từ ngắn: "S1 + be + adj-er + than + S2".',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu so sánh hơn: "Mùa hè nóng hơn mùa xuân."',
      ttsText: 'Summer is hotter than spring.',
      options: null,
      correctAnswer: 'Summer is hotter than spring',
      explanationVi: '"Hot" gấp đôi chữ "t" khi thêm "-er" -> "hotter than".',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu so sánh hơn với tính từ dài:',
      ttsText: 'This hotel is more modern than that one.',
      options: null,
      correctAnswer: 'This hotel is more modern than that one',
      explanationVi: 'Với tính từ "modern", ta dùng "more modern than" (hiện đại hơn).',
      points: 100,
    },
  ],
  future: [
    {
      questionType: 'multiple_choice',
      prompt: 'In the future, our smart house ___ be on the ocean.',
      ttsText: 'In the future, our smart house will be on the ocean.',
      options: ['will', 'is', 'does', 'did'],
      correctAnswer: 'will',
      explanationVi:
        'Thì tương lai đơn với dấu hiệu "In the future" dùng "will + V nguyên mẫu" ("will be").',
      points: 100,
    },
    {
      questionType: 'multiple_choice',
      prompt: 'Home robots ___ help us cook meals and water the flowers.',
      ttsText: 'Home robots will help us cook meals and water the flowers.',
      options: ['will', 'are', 'do', 'has'],
      correctAnswer: 'will',
      explanationVi: '"Will + help" diễn tả dự đoán về robot gia đình trong tương lai.',
      points: 100,
    },
    {
      questionType: 'fill_blank',
      prompt:
        'Ghép chữ cái: A smart ___ will wash and dry all our clothes automatically. (robot)',
      ttsText: 'A smart robot will wash and dry all our clothes automatically.',
      options: null,
      correctAnswer: 'robot',
      explanationVi: '"Robot" là người máy thông minh giúp việc nhà trong Unit 10 & Unit 12.',
      points: 100,
    },
    {
      questionType: 'word_order',
      prompt: 'Sắp xếp câu Thì Tương Lai Đơn: "Chúng mình sẽ đi thăm Đà Nẵng vào mùa hè tới."',
      ttsText: 'We will visit Da Nang next summer.',
      options: null,
      correctAnswer: 'We will visit Da Nang next summer',
      explanationVi: 'Công thức tương lai đơn: "We + will + V nguyên mẫu (visit) + Da Nang + next summer".',
      points: 100,
    },
  ],
};

function extractCustomVocabFromTopic(
  topicText: string,
): Array<{ english: string; meaningVi: string }> {
  const lines = topicText
    .replace(/\r\n/g, '\n')
    .split(/[\n;]/)
    .map((l) => l.trim())
    .filter(Boolean);

  const pairs: Array<{ english: string; meaningVi: string }> = [];
  for (const line of lines) {
    // Skip lines that look like a unit header such as "Unit 4: My Neighbourhood"
    if (/^unit\s*\d+\s*:/i.test(line)) {
      continue;
    }
    const match = line.match(/^([a-zA-Z][a-zA-Z\s'-]{1,32})\s*(?:\t|:|=|–|—|\s-\s)\s*(.+)$/);
    if (match) {
      const english = match[1].trim();
      const meaningVi = match[2].trim();
      if (english && meaningVi) {
        pairs.push({ english, meaningVi });
      }
    }
  }
  return pairs;
}

function buildCustomVocabQuestions(
  pairs: Array<{ english: string; meaningVi: string }>,
  questionTypes: QuestionType[],
): ParsedImportQuestion[] {
  const fallbackDistractors = [
    'calculator',
    'wardrobe',
    'confident',
    'waterfall',
    'pagoda',
    'compass',
  ];
  const allWords = pairs.map((p) => p.english);
  const generated: ParsedImportQuestion[] = [];

  pairs.forEach((pair, idx) => {
    const defaults: QuestionType[] = [
      'multiple_choice',
      /\s/.test(pair.english) ? 'multiple_choice' : 'fill_blank',
      'word_order',
    ];
    const types = questionTypes.length ? questionTypes : defaults;
    const questionType = types[idx % types.length];
    if (questionType === 'multiple_choice') {
      const distractors = [
        ...allWords.filter(
          (w) => normalizeEnglishAnswer(w) !== normalizeEnglishAnswer(pair.english),
        ),
        ...fallbackDistractors,
      ];
      const options = Array.from(
        new Set([pair.english, ...distractors.slice(0, 5)]),
      ).slice(0, 4);
      generated.push({
        questionType: 'multiple_choice',
        prompt: `Từ/cụm từ Tiếng Anh nào có nghĩa là "${pair.meaningVi}"?`,
        ttsText: pair.english,
        options,
        correctAnswer: pair.english,
        explanationVi: `"${pair.english}" có nghĩa tiếng Việt là "${pair.meaningVi}".`,
        points: 100,
      });
    } else if (questionType === 'fill_blank' || questionType === 'typing') {
      const typing = questionType === 'typing';
      generated.push({
        questionType,
        prompt: typing
          ? `Nhập từ hoặc cụm từ tiếng Anh có nghĩa là "${pair.meaningVi}".`
          : `Ghép chữ cái để viết từ Tiếng Anh có nghĩa là "${pair.meaningVi}":`,
        ttsText: pair.english,
        options: null,
        correctAnswer: pair.english,
        explanationVi: typing
          ? `"${pair.english}" có nghĩa là "${pair.meaningVi}".`
          : `Từ cần ghép là "${pair.english}" (${pair.meaningVi}).`,
        points: 100,
      });
    } else {
      const sentence = `We learn ${pair.english} in English class`;
      generated.push({
        questionType: 'word_order',
        prompt: `Sắp xếp câu có chứa từ vựng "${pair.english}" (${pair.meaningVi}):`,
        ttsText: `${sentence}.`,
        options: null,
        correctAnswer: sentence,
        explanationVi: `Câu hoàn chỉnh: "${sentence}" — giúp em ghi nhớ từ "${pair.english}" (${pair.meaningVi}).`,
        points: 100,
      });
    }
  });

  return generated;
}

function selectTopicBank(topicAndTitle: string): ParsedImportQuestion[] {
  const lower = topicAndTitle.toLowerCase();

  if (/so\s*sánh|comparative|tính\s*từ\s*ngắn|taller|bigger/.test(lower)) {
    return TOPIC_FALLBACK_BANKS.comparatives;
  }
  if (/giới\s*từ|preposition|nơi\s*chốn|between|in\s*front\s*of/.test(lower)) {
    return TOPIC_FALLBACK_BANKS.prepositions;
  }
  if (/unit\s*4|neighbourhood|neighborhood|chỉ\s*đường|địa\s*điểm|khu\s*phố/.test(lower)) {
    return TOPIC_FALLBACK_BANKS.neighbourhood;
  }
  if (/unit\s*5|natural\s*wonder|kỳ\s*quan|thiên\s*nhiên|ha\s*long|must/.test(lower)) {
    return TOPIC_FALLBACK_BANKS.natural_wonders;
  }
  if (/unit\s*6|tet|lễ\s*tết|lucky\s*money|should/.test(lower)) {
    return TOPIC_FALLBACK_BANKS.tet_holiday;
  }
  if (/tương\s*lai|future|will|robot|unit\s*10/.test(lower)) {
    return [
      ...TOPIC_FALLBACK_BANKS.future,
      ...TOPIC_FALLBACK_BANKS.comparatives.slice(0, 6),
    ];
  }
  if (/tiếp\s*diễn|continuous|v-ing/.test(lower)) {
    const stage = SEED_STAGES.find((s) => s.id === 'boss-present-continuous');
    return (
      stage?.questions.map((q) => ({
        ...q,
        options: q.options ?? null,
      })) ?? TOPIC_FALLBACK_BANKS.neighbourhood
    );
  }
  if (/hiện\s*tại\s*đơn|present\s*simple/.test(lower)) {
    const stage = SEED_STAGES.find((s) => s.id === 'boss-present-simple');
    return (
      stage?.questions.map((q) => ({
        ...q,
        options: q.options ?? null,
      })) ?? TOPIC_FALLBACK_BANKS.neighbourhood
    );
  }
  if (/unit\s*1|school|trường\s*học/.test(lower)) {
    const stage = SEED_STAGES.find((s) => s.id === 'unit-1-my-new-school');
    return (
      stage?.questions.map((q) => ({
        ...q,
        options: q.options ?? null,
      })) ?? TOPIC_FALLBACK_BANKS.neighbourhood
    );
  }
  if (/unit\s*2|house|ngôi\s*nhà/.test(lower)) {
    const stage = SEED_STAGES.find((s) => s.id === 'unit-2-my-house');
    return (
      stage?.questions.map((q) => ({
        ...q,
        options: q.options ?? null,
      })) ?? TOPIC_FALLBACK_BANKS.prepositions
    );
  }
  if (/unit\s*3|friend|bạn\s*bè|tính\s*cách/.test(lower)) {
    const stage = SEED_STAGES.find((s) => s.id === 'unit-3-my-friends');
    return (
      stage?.questions.map((q) => ({
        ...q,
        options: q.options ?? null,
      })) ?? TOPIC_FALLBACK_BANKS.neighbourhood
    );
  }

  // General mixed Grade-6 Global Success curated pool
  return [
    ...TOPIC_FALLBACK_BANKS.neighbourhood.slice(0, 4),
    ...TOPIC_FALLBACK_BANKS.natural_wonders.slice(0, 3),
    ...TOPIC_FALLBACK_BANKS.comparatives.slice(0, 3),
    ...TOPIC_FALLBACK_BANKS.tet_holiday.slice(0, 3),
  ];
}

export function generateFallbackQuestionsForTopic(
  req: AiGenerateQuestionsRequest,
): ParsedImportQuestion[] {
  const count = Math.min(15, Math.max(3, Math.floor(req.questionCount || 6)));
  const customPairs = extractCustomVocabFromTopic(req.topic || '');
  const types = [...new Set(req.questionTypes)];
  const customQuestions = buildCustomVocabQuestions(customPairs, types);

  const bank = selectTopicBank(`${req.topic || ''} ${req.stageTitle || ''}`);
  const merged = [...customQuestions, ...bank];

  if (types.length) {
    const pool = [...merged, ...Object.values(TOPIC_FALLBACK_BANKS).flat()];
    const selected: ParsedImportQuestion[] = [];
    const used = new Set<string>();
    for (let i = 0; i < count; i++) {
      const type = types[i % types.length];
      const item = pool.find((q) =>
        !used.has(q.prompt) &&
        (q.questionType === type || (type === 'typing' && q.questionType !== 'word_order')),
      );
      if (!item) break;
      used.add(item.prompt);
      if (type === 'typing') {
        selected.push({
          ...item,
          questionType: 'typing',
          prompt: item.prompt.replace(/^Ghép chữ cái:/i, 'Nhập đáp án:'),
          options: null,
          acceptedAnswers: null,
        });
      } else {
        selected.push(item);
      }
    }
    return selected;
  }

  // If count exceeds merged length, cycle cleanly from other banks
  if (merged.length < count) {
    const extra = [
      ...TOPIC_FALLBACK_BANKS.prepositions,
      ...TOPIC_FALLBACK_BANKS.tet_holiday,
    ];
    for (const item of extra) {
      if (merged.length >= count) {
        break;
      }
      if (!merged.some((m) => m.prompt === item.prompt)) {
        merged.push(item);
      }
    }
  }

  return merged.slice(0, count);
}

function sanitizeAiGeneratedQuestions(
  rawJsonText: string,
  questionTypes: QuestionType[],
): ParsedImportQuestion[] {
  const cleanedJson = rawJsonText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleanedJson);
  const arr: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.questions)
      ? parsed.questions
      : [];

  const valid: ParsedImportQuestion[] = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const rec = item as Record<string, unknown>;
    const rawType = rec.questionType ?? rec.question_type;
    const questionType = typeof rawType === 'string' ? rawType.trim() : rawType;
    if (!isQuestionType(questionType) || !questionTypes.includes(questionType)) {
      continue;
    }
    const prompt = String(rec.prompt ?? '').trim();
    let correctAnswer = String(rec.correctAnswer ?? rec.correct_answer ?? '').trim();
    const explanationVi = String(
      rec.explanationVi ?? rec.explanation_vi ?? '',
    ).trim();

    if (!prompt || !correctAnswer) {
      continue;
    }

    let options: string[] | null = null;
    let acceptedAnswers: string[] | null = null;
    if (questionType === 'multiple_choice') {
      const rawOpts = Array.isArray(rec.options)
        ? rec.options.map((o) => String(o).trim()).filter(Boolean)
        : [];
      if (rawOpts.length < 2) {
        continue;
      }
      if (
        !rawOpts.some(
          (o) => normalizeEnglishAnswer(o) === normalizeEnglishAnswer(correctAnswer),
        )
      ) {
        rawOpts[0] = correctAnswer;
      }
      options = rawOpts.slice(0, 4);
    } else if (questionType === 'fill_blank') {
      // Keep fill_blank concise (1-2 words max)
      correctAnswer = correctAnswer.replace(/[.?!]+$/, '').trim();
      if (correctAnswer.split(/\s+/).length > 2) {
        continue;
      }
    } else if (questionType === 'word_order') {
      correctAnswer = correctAnswer.replace(/[.?!]+$/, '').trim();
      if (correctAnswer.split(/\s+/).length < 3) {
        continue;
      }
    } else if (questionType === 'typing') {
      const result = normalizeAcceptedAnswers(
        rec.acceptedAnswers ?? rec.accepted_answers,
        correctAnswer,
      );
      if (!result.ok) continue;
      acceptedAnswers = result.value;
    }

    valid.push({
      questionType,
      prompt,
      ttsText: rec.ttsText ? String(rec.ttsText) : correctAnswer,
      options,
      correctAnswer,
      ...(questionType === 'typing' ? { acceptedAnswers } : {}),
      explanationVi:
        explanationVi || `Đáp án chính xác là "${correctAnswer}".`,
      points: 100,
    });
  }

  return valid;
}

export async function generateStageQuestionsWithAi(
  req: AiGenerateQuestionsRequest,
): Promise<{ questions: ParsedImportQuestion[]; source: 'ai' | 'fallback' }> {
  const count = Math.min(15, Math.max(3, Math.floor(req.questionCount || 6)));
  const config = await resolveActiveAiConfig();

  if (config.provider !== 'none') {
    try {
      const types: QuestionType[] = req.questionTypes?.length
        ? [...new Set(req.questionTypes)]
        : ['multiple_choice', 'fill_blank', 'word_order'];
      const typingField = types.includes('typing')
        ? '\n      "acceptedAnswers": ["..."] (chỉ cho typing, tối đa 10 đáp án khác hợp lệ, có thể bỏ qua),'
        : '';
      const instruction = req.questionTypes?.length
        ? `Chỉ tạo các dạng sau và phân bổ đều: ${types.join(', ')}.`
        : 'Phối hợp cân đối cả 3 dạng multiple_choice, fill_blank và word_order.';
      const systemInstruction = `Bạn là chuyên gia biên soạn đề Tiếng Anh Lớp 6 theo SGK Global Success (Kết nối tri thức với cuộc sống) tại Việt Nam.
Hãy trả về JSON hợp lệ theo cấu trúc:
{
  "questions": [
    {
      "questionType": ${types.map((type) => `"${type}"`).join(' | ')},
      "prompt": "...",
      "ttsText": "Câu tiếng Anh đầy đủ để đọc phát âm TTS",
      "options": ["...", "...", "...", "..."] (chỉ có khi multiple_choice, gồm đúng 4 lựa chọn không đánh dấu A/B/C/D, chứa đúng correctAnswer),
      "correctAnswer": "..." (với fill_blank PHẢI là 1 từ tiếng Anh duy nhất không khoảng trắng; với word_order là câu tiếng Anh 4-7 từ không có dấu chấm cuối câu),${typingField}
      "explanationVi": "Giải thích sư phạm tiếng Việt ngắn gọn, ấm áp cho học sinh lớp 6"
    }
  ]
}
${instruction}${types.includes('typing') ? ' Với typing, học sinh tự nhập đáp án, options là null. Giữ nguyên dấu thanh và dấu câu.' : ''}`;

      const userPrompt = `Tạo đúng ${count} câu hỏi Tiếng Anh lớp 6 cho ải "${req.stageTitle}" (Quái vật: ${req.monsterName}).
Chủ đề / Từ vựng yêu cầu:
${req.topic}`;

      const rawJson = await callLiveTextCompletion(
        config,
        systemInstruction,
        userPrompt,
        12000,
        true,
      );
      const valid = sanitizeAiGeneratedQuestions(rawJson, types);
      if (valid.length >= Math.min(3, count)) {
        // Pad with topic fallback if AI returned slightly fewer than requested
        if (valid.length < count) {
          const fallbackPad = generateFallbackQuestionsForTopic(req);
          for (const fb of fallbackPad) {
            if (valid.length >= count) {
              break;
            }
            valid.push(fb);
          }
        }
        return {
          questions: valid.slice(0, count),
          source: 'ai',
        };
      }
    } catch {
      // Fall through cleanly to topic-aware Grade-6 fallback
    }
  }

  return {
    questions: generateFallbackQuestionsForTopic(req),
    source: 'fallback',
  };
}
