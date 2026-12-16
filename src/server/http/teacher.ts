import type { NextRequest } from 'next/server';
import { requireTeacherAuth } from '@/server/auth/teacher-guard';
import { handleApi } from './response';

export function handleTeacherApi(
  request: NextRequest,
  fallback: string,
  handler: () => Promise<unknown>,
) {
  return handleApi(fallback, async () => (await requireTeacherAuth(request)) ?? handler());
}
