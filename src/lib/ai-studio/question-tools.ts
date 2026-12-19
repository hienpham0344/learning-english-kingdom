import { normalizeAcceptedAnswers } from '@/lib/question-validation';
import { normalizeEnglishAnswer, normalizeTypingAnswer } from '@/lib/ranking';
import type { QuestionItem } from '@/types/kingdom';

export const MAX_LIST_LENGTH = 50;
export const MAX_OPTION_LENGTH = 500;
export const MAX_TEXT_LENGTH = 2000;

export function studioPoints(value?: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(500, Math.max(50, Math.round(value))) : 100;
}

export function orderedTokens(answer: string, options: string[] = []): string[] {
  const words = answer.trim().split(/\s+/).filter(Boolean);
  if (words.length < 3 || words.length > 10 || new Set(words).size < 2) return [];
  const given = options.map((word) => word.trim()).filter(Boolean);
  const signature = (tokens: string[]) => JSON.stringify([...tokens].sort());
  if (signature(words) === signature(given) && given.join(' ') !== words.join(' ')) return given;
  return [...words.slice(1), words[0]];
}

type Answers = Pick<QuestionItem, 'correctAnswer' | 'acceptedAnswers'> & Partial<Pick<QuestionItem, 'questionType'>>;
type Token = { value: string; start: number; end: number };
interface Branch { next: Map<string, Branch>; terminal?: boolean }
const branch = (): Branch => ({ next: new Map() });
const words = /[\p{L}\p{M}\p{N}]+/gu;

function tokens(text: string, loose: boolean): Token[] {
  const result: Token[] = [];
  // Keep punctuation and whitespace significant for typing, including apostrophes and hyphens.
  for (const match of text.matchAll(loose ? words : /[\p{L}\p{M}\p{N}]+|[^\s]/gu)) {
    const value = normalizeTypingAnswer(match[0]);
    result.push({ value, start: match.index, end: match.index + match[0].length });
  }
  return result;
}

function tokenKey(items: Token[], i: number, first: number, loose: boolean) {
  const space = !loose && i > first && items[i - 1].end < items[i].start;
  return (space ? ' ' : '') + items[i].value;
}

// Index the whole answer pool once. Matching a field walks only prefixes present in that field.
export function createAnswerRedactor(questions: readonly Answers[]) {
  const exact = branch();
  const phrases = branch();
  function index(root: Branch, text: string) {
    const items = tokens(text, root === phrases);
    if (!items.length || (root === phrases && items.length < 2)) return;
    let node = root;
    for (let i = 0; i < items.length; i++) {
      const key = tokenKey(items, i, 0, root === phrases);
      let child = node.next.get(key);
      if (!child) {
        child = branch();
        node.next.set(key, child);
      }
      node = child;
    }
    node.terminal = true;
  }
  for (const q of questions) {
    for (const value of [q.correctAnswer, ...(q.acceptedAnswers ?? [])]) {
      const answer = normalizeTypingAnswer(value);
      if (!answer) continue;
      index(exact, answer);
      if (q.questionType !== 'typing') {
        const graded = normalizeEnglishAnswer(answer);
        if (graded && graded !== answer) index(exact, graded);
        index(phrases, answer);
      }
    }
  }

  function matches(text: string, root: Branch, ranges: [number, number][]) {
    if (!root.next.size) return;
    const items = tokens(text, root === phrases);
    for (let i = 0; i < items.length; i++) {
      let node: Branch | undefined = root;
      for (let j = i; j < items.length; j++) {
        node = node.next.get(tokenKey(items, j, i, root === phrases));
        if (!node) break;
        if (node.terminal) ranges.push([items[i].start, items[j].end]);
      }
    }
  }
  return (input: string) => {
    const text = input.normalize('NFC').replace(/\p{Cf}/gu, '');
    const ranges: [number, number][] = [];
    // Teacher explanations may interleave grammar notes between quoted fragments of the solution.
    if (phrases.next.size) {
      const chunks = Array.from(text.matchAll(/["“‘]([^"“”‘’\n]+)["”’]|(?:^|\s)'([^'\n]+)'/gu), (m) => m[1] ?? m[2]);
      if (chunks.length > 1) {
        const joined = chunks.join('\n');
        const quoted: [number, number][] = [];
        matches(joined, phrases, quoted);
        if (quoted.some(([start, end]) => joined.slice(start, end).includes('\n'))) return '___';
      }
    }
    matches(text, exact, ranges);
    matches(text, phrases, ranges);
    if (!ranges.length) return text;
    let result = '';
    let end = 0;
    for (const range of ranges.sort((a, b) => a[0] - b[0])) {
      let [start, stop] = range;
      while (start > 0 && text[start - 1] === '_') start--;
      while (text[stop] === '_') stop++;
      if (start >= end) result += text.slice(end, start) + '___';
      end = Math.max(end, stop);
    }
    return result + text.slice(end);
  };
}

export function redactAnswers(text: string, question: Answers) {
  return createAnswerRedactor([question])(text);
}

export function exceedsAnswerLimit(question: Answers) {
  const { acceptedAnswers, correctAnswer } = question;
  if (!acceptedAnswers?.length) return false;
  const normalized = normalizeAcceptedAnswers(acceptedAnswers, correctAnswer);
  if (!normalized.ok) return true;
  // Only the canonical validator decides which alternatives fit. Ignore duplicate spellings and blanks.
  const saved = new Set(['', correctAnswer, ...(normalized.value ?? [])].map(normalizeTypingAnswer));
  return acceptedAnswers.some((value) => !saved.has(normalizeTypingAnswer(value)));
}
