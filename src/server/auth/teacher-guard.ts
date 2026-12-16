import type { NextRequest, NextResponse } from 'next/server';
import { getAuthEnv } from '@/server/config/env';
import { badRequest, unauthorized } from '@/server/http/errors';
import { json } from '@/server/http/response';
import { getKingdomSettings } from '@/server/modules/settings/service';
import { safeComparePin, TEACHER_COOKIE_NAME, verifyTeacherSessionToken } from './session';

async function currentTeacherPin() {
  const settings = await getKingdomSettings();
  return settings.teacher_pin || getAuthEnv().TEACHER_PIN;
}

export async function authenticateTeacher(pin: unknown) {
  const submitted = String(pin ?? '').trim();
  if (!submitted) throw badRequest('Vui lòng nhập mã PIN Giáo viên.');
  const expected = await currentTeacherPin();
  if (!safeComparePin(submitted, expected)) {
    throw unauthorized('Mã PIN chưa chính xác. Thầy/Cô vui lòng kiểm tra lại!');
  }
  return expected;
}

export async function isTeacherAuthenticated(
  request: NextRequest,
): Promise<boolean> {
  const currentPin = await currentTeacherPin();

  const headerPin = request.headers.get('x-teacher-pin');
  if (headerPin && safeComparePin(headerPin, currentPin)) {
    return true;
  }

  const cookieToken = request.cookies.get(TEACHER_COOKIE_NAME)?.value;
  return verifyTeacherSessionToken(cookieToken, currentPin);
}

export async function requireTeacherAuth(
  request: NextRequest,
): Promise<NextResponse | null> {
  const ok = await isTeacherAuthenticated(request);
  if (ok) {
    return null;
  }
  return json(
    {
      authenticated: false,
      error: 'Vui lòng đăng nhập mã PIN Giáo viên để thực hiện thao tác này.',
    },
    401,
  );
}
