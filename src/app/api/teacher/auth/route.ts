import type { NextRequest } from 'next/server';
import { attachTeacherSessionCookie, clearTeacherSessionCookie } from '@/server/auth/session';
import { authenticateTeacher, isTeacherAuthenticated } from '@/server/auth/teacher-guard';
import { parseJsonBody } from '@/server/http/request';
import { handleApi, json } from '@/server/http/response';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return handleApi({ authenticated: false }, async () => ({
    authenticated: await isTeacherAuthenticated(request),
  }));
}

export async function POST(request: NextRequest) {
  return handleApi({ authenticated: false, error: 'Không thể xác thực mã PIN.' }, async () => {
    const { pin } = await parseJsonBody(request);
    const currentPin = await authenticateTeacher(pin);
    return attachTeacherSessionCookie(json({ authenticated: true }), currentPin);
  });
}

export async function DELETE() {
  return clearTeacherSessionCookie(json({ authenticated: false }));
}
