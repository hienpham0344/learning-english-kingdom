import { z } from 'zod';
import { badRequest } from '@/server/http/errors';

const sessionIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const text = (max: number) =>
  z.string().trim().max(max).nullable().transform((value) => value || null).optional();

const stageIdsField = z.array(z.string().trim().min(1).max(120)).max(200).optional();

function dedupeStageIds(stageIds: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of stageIds) {
    const id = raw.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

const cohort = z.object({
  name: text(80),
  schoolYear: text(24),
  semester: text(40),
  gradeLabel: text(32),
  notes: text(500),
});
const reason = text(300);
const resetSchema = cohort.extend({
  mode: z.enum(['clear_current', 'new_session']),
  newSessionName: text(80),
  reason,
  stageIds: stageIdsField,
  activate: z.boolean().optional(),
});

export function parseSessionReset(input: unknown) {
  const result = resetSchema.safeParse(input);
  if (!result.success) {
    const invalidMode = result.error.issues.some((issue) => issue.path[0] === 'mode');
    throw badRequest(invalidMode
      ? 'Chế độ (mode) không hợp lệ. Vui lòng chọn clear_current hoặc new_session.'
      : 'Thông tin phiên học không đúng định dạng hoặc quá dài.');
  }
  const { mode, newSessionName, name, stageIds, activate, ...fields } = result.data;
  const requestedName = newSessionName || name;
  if (mode === 'new_session' && !requestedName) {
    throw badRequest('Vui lòng nhập tên phiên học mới.');
  }
  return {
    ...fields,
    mode,
    name: requestedName,
    ...(stageIds !== undefined ? { stageIds: dedupeStageIds(stageIds) } : {}),
    ...(activate !== undefined ? { activate } : {}),
  };
}

export function parseSessionStagesUpdate(input: unknown): { stageIds: string[] } {
  const result = z.object({
    stageIds: z.array(z.string().trim().min(1).max(120)).max(200),
  }).safeParse(input);
  if (!result.success) {
    throw badRequest('Danh sách ải của playlist không hợp lệ.');
  }
  return { stageIds: dedupeStageIds(result.data.stageIds) };
}

export function parseSessionId(value: string) {
  if (!sessionIdPattern.test(value)) throw badRequest('Mã phiên học không hợp lệ.');
  return value;
}

export function parseCohortUpdate(input: unknown) {
  const result = cohort.safeParse(input);
  if (!result.success || !Object.keys(result.data).length || result.data.name === null) {
    throw badRequest('Vui lòng cung cấp thông tin phiên học hợp lệ.');
  }
  return result.data;
}

export async function parseActivation(request: Request) {
  const body = await request.text();
  let input: unknown = {};
  if (body.length) {
    try {
      input = JSON.parse(body);
    } catch {
      throw badRequest('Nội dung JSON không hợp lệ.');
    }
  }
  const result = z.object({ reason }).safeParse(input);
  if (!result.success) throw badRequest('Lý do mở lại phiên học không hợp lệ.');
  return result.data;
}

const positiveInteger = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive().safe());
const listSchema = z.object({
  q: z.string().optional(),
  status: z.enum(['all', 'active', 'archived']).default('all'),
  schoolYear: z.string().max(24).optional(),
  gradeLabel: z.string().max(32).optional(),
  semester: z.string().max(40).optional(),
  sort: z.enum(['recent', 'oldest', 'students_desc', 'top_score_desc']).default('recent'),
  page: positiveInteger.default('1'),
  pageSize: positiveInteger.pipe(z.number().max(50)).default('10'),
});

export type SessionListFilters = z.infer<typeof listSchema>;

export function parseSessionList(params: URLSearchParams): SessionListFilters {
  const query = Object.fromEntries(Array.from(params, ([key, value]) => [key, value.trim() || undefined]));
  const result = listSchema.safeParse(query);
  if (!result.success) throw badRequest('Bộ lọc hoặc phân trang phiên học không hợp lệ.');
  return result.data;
}

export function parseExportFormat(format: string | null) {
  if (format === null || format === 'csv') return 'csv';
  if (format === 'json') return 'json';
  throw badRequest('Định dạng xuất phải là csv hoặc json.');
}
