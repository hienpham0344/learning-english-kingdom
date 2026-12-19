import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { validateAndRepairStageDraft } from '@/lib/ai-studio/harness';
import { StudioError } from '@/server/http/ai-studio';
import { revisionSchema, stageDraftSchema } from '@/lib/ai-studio/schemas';
import { ensureSchemaAndSeed } from '@/server/db/bootstrap';
import { insertStageWithQuestions } from './repository';
import { ApiError } from '@/server/http/errors';
import { mapQuestionRow } from '@/server/modules/questions/mapper';
import type { StageDraft, StudioPublishRequest, StudioPublishResponse } from '@/types/ai-studio';
import { mapStageSummaryRow } from './mapper';

export const publishSchema = z.object({
  draft: stageDraftSchema, approvedRevision: revisionSchema,
  idempotencyKey: z.string().trim().min(1).max(200),
}).strict();

const ttlMs = 10 * 60_000;
const capacity = 256;
interface Publication {
  fingerprint: string;
  expiresAt: number;
  result: Promise<StudioPublishResponse>;
}
const publications = new Map<string, Publication>();

function conflict() {
  return new StudioError(409, 'REVISION_CONFLICT', 'Mã xuất bản đã dùng cho một bản nháp khác.');
}

async function insertDraft(draft: StageDraft, key: string, fingerprint: string): Promise<StudioPublishResponse> {
  await ensureSchemaAndSeed();
  // The unique ID binds the submit key. The unique slug also binds its approved content.
  const stageId = 'studio-' + createHash('sha256').update(key).digest('hex');
  const row = await insertStageWithQuestions(stageId, stageId + '-' + fingerprint, draft);
  if (!row) throw conflict();
  // Gameplay shuffles tokens at play time. Publication retries return the same stored rows.
  const questions = z.array(z.record(z.unknown())).length(draft.questions.length).parse(row.questions)
    .map((q) => mapQuestionRow(q));
  const stage = mapStageSummaryRow({ ...row.stage, question_count: questions.length });
  // A cache failure after commit must never cause a second insert on retry.
  try {
    revalidatePath('/api/kingdom/state');
  } catch {
    console.warn('[Studio] Không thể làm mới đường dẫn trạng thái vương quốc.');
  }
  return { stage, questions };
}

export async function publishDraft(input: StudioPublishRequest): Promise<StudioPublishResponse> {
  const { idempotencyKey, approvedRevision } = input;
  if (input.draft.revision !== approvedRevision) {
    throw new StudioError(409, 'REVISION_CONFLICT', 'Phiên bản đã duyệt không còn khớp với bản nháp.');
  }
  const { draft, harnessReport } = validateAndRepairStageDraft(input.draft, { approval: true });
  if (!harnessReport.valid) {
    throw new StudioError(422, 'DRAFT_VALIDATION_FAILED', 'Hãy sửa lỗi trong bản nháp trước khi xuất bản.',
      { harnessReport });
  }
  const now = Date.now();
  for (const [key, entry] of publications) {
    if (entry.expiresAt <= now) publications.delete(key);
  }
  const fingerprint = createHash('sha256').update(JSON.stringify(draft)).digest('hex');
  const existing = publications.get(idempotencyKey);
  if (existing) {
    if (existing.fingerprint !== fingerprint) {
      throw conflict();
    }
    return existing.result;
  }
  if (publications.size >= capacity) {
    const evictable = [...publications].find(([, entry]) => Number.isFinite(entry.expiresAt));
    if (!evictable) throw new ApiError(503, 'Có quá nhiều yêu cầu xuất bản cùng lúc.');
    publications.delete(evictable[0]);
  }
  // Share the pending promise before yielding so double-clicks cannot race the INSERT.
  const entry: Publication = { fingerprint, expiresAt: Infinity, result: insertDraft(draft, idempotencyKey, fingerprint) };
  publications.set(idempotencyKey, entry);
  try {
    const published = await entry.result;
    entry.expiresAt = Date.now() + ttlMs;
    return published;
  } catch (error) {
    publications.delete(idempotencyKey);
    throw error;
  }
}
