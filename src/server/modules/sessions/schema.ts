import { z } from 'zod';
import { badRequest } from '@/server/http/errors';

const resetSchema = z.object({
  mode: z.enum(['clear_current', 'new_session']),
  newSessionName: z.string().trim().nullish(),
});

export function parseSessionReset(input: unknown) {
  const result = resetSchema.safeParse(input);
  if (!result.success) {
    const invalidMode = result.error.issues.some((issue) => issue.path[0] === 'mode');
    throw badRequest(
      invalidMode
        ? 'Chế độ (mode) không hợp lệ. Vui lòng chọn clear_current hoặc new_session.'
        : 'Tên phiên học phải là văn bản.',
    );
  }
  return result.data;
}
