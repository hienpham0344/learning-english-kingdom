export type TopicValidationResult =
  | { valid: true }
  | { valid: false; reason: 'empty' | 'too_short' | 'gibberish'; messageVi: string };

const TOPIC_TOO_VAGUE_MESSAGE =
  'Chủ đề chưa đủ rõ để tạo đề. Hãy nhập tên bài học, chủ điểm ngữ pháp hoặc từ vựng cụ thể (ví dụ: "Unit 10: Nhà tương lai", "Thì quá khứ đơn", "Từ vựng thể thao").';

const EXPLICIT_UNIT = /(?:^|[^a-z0-9])(?:gs\s*6[\s.-]*)?(?:unit|bai|u)[\s.:-]*0?(1[0-2]|[1-9])(?![a-z0-9])/i;
const GREETING_PHRASES = new Set(['good morning', 'good afternoon', 'good evening']);
const NON_TOPIC_TOKENS = new Set((
  'hi hello hey heyo halo alo chao xin ban co thay em toi ad admin bot ai ok okay oke oki yes no ' +
  'uh um umm hmm haha hihi hehe huhu lol yo sup bye thanks thank there test testing thu nghiem demo ' +
  'abc abcd abcde abcdef asdf asdfg asdfgh qwer qwert qwerty zxcv zxcvb foo bar baz blah bla ' +
  'none null undefined random khong ko k'
).split(' '));
const KEYBOARD_ROWS = ['qwertyuiop', 'poiuytrewq', 'asdfghjkl', 'lkjhgfdsa', 'zxcvbnm', 'mnbvcxz'];

function fold(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
}

function isSingleTokenMash(token: string): boolean {
  if (token.length >= 3 && ('abcdefghijklmnopqrstuvwxyz'.includes(token) ||
      'zyxwvutsrqponmlkjihgfedcba'.includes(token))) return true;
  return token.length >= 4 && (KEYBOARD_ROWS.some((row) => row.includes(token)) || !/[aeiouy0-9]/.test(token));
}

// Notes can refine a valid topic, but cannot supply the topic on their own.
export function validateBriefTopic(topic: string, rawNotes?: string): TopicValidationResult {
  const cleanTopic = topic.trim();
  if (!cleanTopic || !/[\p{L}\p{N}]/u.test(cleanTopic)) {
    return { valid: false, reason: 'empty', messageVi: 'Vui lòng nhập chủ đề hoặc chọn một đề bài mẫu.' };
  }
  const folded = fold(cleanTopic);
  if (EXPLICIT_UNIT.test(folded)) return { valid: true };

  const alnum = cleanTopic.replace(/[^\p{L}\p{N}]/gu, '');
  if (alnum.length < 3) {
    return { valid: false, reason: 'too_short', messageVi: TOPIC_TOO_VAGUE_MESSAGE };
  }
  const tokens = folded.replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (/^\d+$/.test(alnum) || /^(.)\1+$/u.test(fold(alnum)) ||
      GREETING_PHRASES.has(tokens.join(' ')) ||
      tokens.every((token) => NON_TOPIC_TOKENS.has(token) || /^\d+$/.test(token)) ||
      (tokens.length === 1 && /^\p{ASCII}+$/u.test(cleanTopic) && !/[:=–—]/.test(cleanTopic) &&
        isSingleTokenMash(tokens[0]))) {
    return { valid: false, reason: 'gibberish', messageVi: TOPIC_TOO_VAGUE_MESSAGE };
  }
  return { valid: true };
}
