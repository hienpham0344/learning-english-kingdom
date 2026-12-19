import {
  retrieveCurriculumContext,
  type CurriculumBankExample,
  type CurriculumRagContext,
  type CurriculumRetrievalQuery,
} from '@/lib/curriculum';
import { isQuestionType } from '@/lib/question-validation';
import { normalizeEnglishAnswer } from '@/lib/ranking';
import { getSql } from '@/server/db/client';
import type { QuestionAuthoringBrief } from '@/types/ai-studio';
import type { QuestionType } from '@/types/kingdom';

export interface BankExampleQuery {
  keywords: string[];
  preferredTypes?: QuestionType[];
  limit: number;
}

export interface StudioRagOptions {
  includeDbExamples?: boolean;
  allowDbInTest?: boolean;
  timeoutMs?: number;
  fetchBankExamples?: (query: BankExampleQuery) => Promise<CurriculumBankExample[]>;
}

const DEFAULT_DB_TIMEOUT_MS = 800;
const MAX_DB_EXAMPLES = 4;
const MAX_KEYWORDS = 12;
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'unit', 'bai', 'lop', 'tieng', 'anh',
  'cau', 'hoi', 'soan', 'tao', 'cho', 'hoc', 'sinh', 'grade', 'global', 'success', 'english',
]);

function isValidPostgresUrl(value: string | undefined): boolean {
  if (!value) return false;
  return /^postgres(?:ql)?:\/\/.+/i.test(value.trim());
}

function cleanRagField(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFC')
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202F\uFEFF]/g, ' ')
    .replace(/</g, '‹')
    .replace(/>/g, '›')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeBankExamples(
  items: readonly unknown[],
  limit = MAX_DB_EXAMPLES,
): CurriculumBankExample[] {
  if (!Array.isArray(items) || limit <= 0) return [];
  const seen = new Set<string>();
  const sanitized: CurriculumBankExample[] = [];

  for (const raw of items.slice(0, 32)) {
    if (!raw || typeof raw !== 'object') continue;
    const candidate = raw as Record<string, unknown>;
    const rawType = typeof candidate.type === 'string'
      ? candidate.type
      : typeof candidate.question_type === 'string'
        ? candidate.question_type
        : '';
    if (!isQuestionType(rawType)) continue;

    const prompt = cleanRagField(candidate.prompt, 320);
    const correctAnswer = cleanRagField(
      candidate.correctAnswer ?? candidate.correct_answer,
      140,
    );
    if (!prompt || !correctAnswer) continue;

    const dedupKey = normalizeEnglishAnswer(prompt);
    if (!dedupKey || seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    sanitized.push({
      type: rawType,
      prompt,
      correctAnswer,
    });
    if (sanitized.length >= limit) break;
  }

  return sanitized;
}

function extractSearchKeywords(
  brief: QuestionAuthoringBrief,
  base: CurriculumRagContext,
): string[] {
  const collected: string[] = [];
  const seen = new Set<string>();

  const pushKeyword = (raw: string) => {
    const cleaned = cleanRagField(raw, 60).toLowerCase();
    if (cleaned.length < 3 || STOP_WORDS.has(cleaned) || seen.has(cleaned)) return;
    seen.add(cleaned);
    collected.push(cleaned);
  };

  for (const unit of base.grounding.matchedUnits) {
    pushKeyword(`unit ${unit.unitNumber}`);
    pushKeyword(unit.titleEn);
    for (const kw of unit.matchedKeywords) pushKeyword(kw);
  }
  for (const vocab of base.grounding.matchedVocabulary.slice(0, 6)) {
    pushKeyword(vocab);
  }
  for (const token of brief.topic.split(/[^\p{L}\p{N}]+/u)) {
    pushKeyword(token);
  }

  return collected.slice(0, MAX_KEYWORDS);
}

async function queryBankExamplesFromDb(query: BankExampleQuery): Promise<CurriculumBankExample[]> {
  const sql = getSql();
  const keywordsJson = JSON.stringify(query.keywords);
  const preferredTypes = (query.preferredTypes ?? []).filter(isQuestionType);
  const typesJson = JSON.stringify(preferredTypes);
  const candidateLimit = Math.min(20, Math.max(4, query.limit * 4));

  const rows = await sql`
    WITH keywords AS (
      SELECT value AS keyword
      FROM jsonb_array_elements_text(${keywordsJson}::jsonb)
    ),
    preferred AS (
      SELECT value AS kind
      FROM jsonb_array_elements_text(${typesJson}::jsonb)
    ),
    ranked AS (
      SELECT
        q.id,
        q.created_at,
        q.question_type AS type,
        LEFT(q.prompt, 320) AS prompt,
        LEFT(q.correct_answer, 140) AS "correctAnswer",
        EXISTS (
          SELECT 1
          FROM keywords k
          WHERE strpos(
            lower(concat_ws(' ', s.title, LEFT(s.description, 320), LEFT(q.prompt, 320), LEFT(q.correct_answer, 140))),
            lower(k.keyword)
          ) > 0
        ) AS keyword_match,
        (
          jsonb_array_length(${typesJson}::jsonb) > 0
          AND q.question_type IN (SELECT kind FROM preferred)
        ) AS type_match
      FROM questions q
      JOIN stages s ON s.id = q.stage_id
      WHERE s.is_published = TRUE
        AND COALESCE(s.is_royal_arena, FALSE) = FALSE
    )
    SELECT type, prompt, "correctAnswer"
    FROM ranked
    WHERE keyword_match OR type_match
    ORDER BY keyword_match DESC, type_match DESC, created_at DESC, id ASC
    LIMIT ${candidateLimit}
  `;

  return sanitizeBankExamples(rows, query.limit);
}

async function fetchWithTimeout(
  fetcher: (query: BankExampleQuery) => Promise<CurriculumBankExample[]>,
  query: BankExampleQuery,
  timeoutMs: number,
): Promise<CurriculumBankExample[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const rows = await Promise.race([
      Promise.resolve().then(() => fetcher(query)),
      new Promise<CurriculumBankExample[]>((resolve) => {
        timer = setTimeout(() => resolve([]), Math.max(50, timeoutMs));
      }),
    ]);
    return sanitizeBankExamples(rows, query.limit);
  } catch {
    return [];
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export async function resolveStudioCurriculumRag(
  brief: QuestionAuthoringBrief,
  options: StudioRagOptions = {},
): Promise<CurriculumRagContext> {
  const retrievalQuery: CurriculumRetrievalQuery = {
    topic: brief.topic,
    rawNotes: brief.rawNotes,
    knowledgeFocus: brief.knowledgeFocus,
    difficultyLevel: brief.difficultyLevel,
    questionCount: brief.questionCount,
    preferredTypes: brief.preferredTypes,
  };

  const base = retrieveCurriculumContext(retrievalQuery, { topK: 2 });
  if (options.includeDbExamples === false) {
    return base;
  }

  const inTestRuntime = Boolean(process.env.VITEST) || process.env.NODE_ENV === 'test';
  const canQueryLiveDb =
    isValidPostgresUrl(process.env.DATABASE_URL) &&
    (!inTestRuntime || options.allowDbInTest === true);

  if (!options.fetchBankExamples && !canQueryLiveDb) {
    return base;
  }

  const keywords = extractSearchKeywords(brief, base);
  const preferredTypes = brief.preferredTypes?.filter(isQuestionType);
  if (!keywords.length && !preferredTypes?.length) {
    return base;
  }

  const fetcher = options.fetchBankExamples ?? queryBankExamplesFromDb;
  const dbExamples = await fetchWithTimeout(
    fetcher,
    {
      keywords,
      preferredTypes,
      limit: MAX_DB_EXAMPLES,
    },
    options.timeoutMs ?? DEFAULT_DB_TIMEOUT_MS,
  );

  if (!dbExamples.length) {
    return base;
  }

  return retrieveCurriculumContext(retrievalQuery, {
    topK: 2,
    dbExamples,
  });
}
