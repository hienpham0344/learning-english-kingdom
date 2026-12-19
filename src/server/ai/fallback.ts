import type { ParsedImportQuestion } from '@/lib/import-parser';
import { normalizeEnglishAnswer } from '@/lib/ranking';
import { TOPIC_FALLBACK_BANKS } from '@/server/data/fallback-banks';
import { SEED_STAGES } from '@/server/data/seed-stages';
import type { AiGenerateQuestionsRequest, QuestionItem, QuestionType } from '@/types/kingdom';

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

const topicRules = [
  ['comparatives', /so\s*sánh|comparative|tính\s*từ\s*ngắn|taller|bigger/i],
  ['prepositions', /giới\s*từ|preposition|nơi\s*chốn|between|in\s*front\s*of/i],
  ['neighbourhood', /unit\s*4|neighbourhood|neighborhood|chỉ\s*đường|địa\s*điểm|khu\s*phố/i],
  ['natural_wonders', /unit\s*5|natural\s*wonder|kỳ\s*quan|thiên\s*nhiên|ha\s*long|must|\b(?:nature|travel)\b|du lịch/i],
  ['tet_holiday', /unit\s*6|tet|lễ\s*tết|lucky\s*money|should|tết|lễ hội/i],
  ['future', /tương\s*lai|future|will|robot|unit\s*10/i],
  ['present_continuous', /tiếp\s*diễn|continuous|v-ing|right now|đang diễn ra/i],
  ['present_simple', /hiện\s*tại\s*đơn|present\s*simple|\b(?:does|do you|do they|every day)\b/i],
  ['school', /unit\s*1|school|trường\s*học|lớp học|trường\b/i],
  ['house', /unit\s*2|house|ngôi\s*nhà|\b(?:home|rooms?)\b|phòng|nhà\b/i],
  ['friends', /unit\s*3|friend|bạn\s*bè|tính\s*cách/i],
] as const;

export type FallbackTopic = typeof topicRules[number][0];

export function classifyFallbackTopic(text: string): FallbackTopic | undefined {
  return topicRules.find(([, pattern]) => pattern.test(text))?.[0];
}

function selectTopicBank(topicAndTitle: string): ParsedImportQuestion[] {
  const topic = classifyFallbackTopic(topicAndTitle);

  if (topic === 'comparatives') {
    return TOPIC_FALLBACK_BANKS.comparatives;
  }
  if (topic === 'prepositions') {
    return TOPIC_FALLBACK_BANKS.prepositions;
  }
  if (topic === 'neighbourhood') {
    return TOPIC_FALLBACK_BANKS.neighbourhood;
  }
  if (topic === 'natural_wonders') {
    return TOPIC_FALLBACK_BANKS.natural_wonders;
  }
  if (topic === 'tet_holiday') {
    return TOPIC_FALLBACK_BANKS.tet_holiday;
  }
  if (topic === 'future') {
    return [
      ...TOPIC_FALLBACK_BANKS.future,
      ...TOPIC_FALLBACK_BANKS.comparatives.slice(0, 6),
    ];
  }
  if (topic === 'present_continuous') {
    const stage = SEED_STAGES.find((s) => s.id === 'boss-present-continuous');
    return (
      stage?.questions.map((q) => ({
        ...q,
        options: q.options ?? null,
      })) ?? TOPIC_FALLBACK_BANKS.neighbourhood
    );
  }
  if (topic === 'present_simple') {
    const stage = SEED_STAGES.find((s) => s.id === 'boss-present-simple');
    return (
      stage?.questions.map((q) => ({
        ...q,
        options: q.options ?? null,
      })) ?? TOPIC_FALLBACK_BANKS.neighbourhood
    );
  }
  if (topic === 'school') {
    const stage = SEED_STAGES.find((s) => s.id === 'unit-1-my-new-school');
    return (
      stage?.questions.map((q) => ({
        ...q,
        options: q.options ?? null,
      })) ?? TOPIC_FALLBACK_BANKS.neighbourhood
    );
  }
  if (topic === 'house') {
    const stage = SEED_STAGES.find((s) => s.id === 'unit-2-my-house');
    return (
      stage?.questions.map((q) => ({
        ...q,
        options: q.options ?? null,
      })) ?? TOPIC_FALLBACK_BANKS.prepositions
    );
  }
  if (topic === 'friends') {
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
  return getFallbackCandidates(req, count).slice(0, count);
}

// AI padding needs candidates beyond the requested count when vocabulary overlaps.
export function getFallbackCandidates(
  req: AiGenerateQuestionsRequest,
  limit = Infinity,
): ParsedImportQuestion[] {
  const customPairs = extractCustomVocabFromTopic(req.topic || '');
  const types = [...new Set(req.questionTypes)];
  const customQuestions = buildCustomVocabQuestions(customPairs, types);

  const bank = selectTopicBank(`${req.topic || ''} ${req.stageTitle || ''}`);
  const merged = [...customQuestions, ...bank];

  if (types.length) {
    const pool = [...merged, ...Object.values(TOPIC_FALLBACK_BANKS).flat()];
    const queues = types.map((type) => ({
      type,
      items: pool.filter((q) =>
        q.questionType === type || (type === 'typing' && q.questionType !== 'word_order'),
      ).values(),
    }));
    const selected: ParsedImportQuestion[] = [];
    const used = new Set<string>();
    while (queues.length && selected.length < limit) {
      const queue = queues.shift()!;
      const { type, items } = queue;
      let item = items.next().value;
      while (item && used.has(item.prompt)) item = items.next().value;
      if (!item) continue;
      queues.push(queue);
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

  if (merged.length < limit) {
    const extra = [
      ...TOPIC_FALLBACK_BANKS.prepositions,
      ...TOPIC_FALLBACK_BANKS.tet_holiday,
      ...Object.values(TOPIC_FALLBACK_BANKS).flat(),
    ];
    const used = new Set(merged.map((q) => q.prompt));
    for (const item of extra) {
      if (merged.length >= limit) {
        break;
      }
      if (!used.has(item.prompt)) {
        used.add(item.prompt);
        merged.push(item);
      }
    }
  }

  return merged;
}
