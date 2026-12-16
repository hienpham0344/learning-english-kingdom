import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getKingdomSettings, loadEnvLocalIfNeeded } from '@/lib/server/db';

export const TEACHER_COOKIE_NAME = 'pt_teacher_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function getSigningSecret(): string {
  loadEnvLocalIfNeeded();
  return (
    process.env.TEACHER_SESSION_SECRET ||
    process.env.DATABASE_URL ||
    'phuoc-tan-kingdom-teacher-secret-2026'
  );
}

function computePinFingerprint(pin: string): string {
  return crypto
    .createHash('sha256')
    .update(`pin:${pin}`)
    .digest('hex')
    .slice(0, 16);
}

function signPayload(payload: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('hex');
}

export function createTeacherSessionToken(currentPin: string): string {
  const exp = Date.now() + SESSION_TTL_MS;
  const pinFp = computePinFingerprint(currentPin);
  const payload = `${pinFp}.${exp}`;
  const sig = signPayload(payload);
  return `${payload}.${sig}`;
}

export function verifyTeacherSessionToken(
  token: string | undefined | null,
  currentPin: string,
): boolean {
  if (!token) {
    return false;
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return false;
  }

  const [pinFp, expRaw, providedSig] = parts;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < Date.now()) {
    return false;
  }

  const expectedPinFp = computePinFingerprint(currentPin);
  if (pinFp !== expectedPinFp) {
    return false;
  }

  const expectedSig = signPayload(`${pinFp}.${expRaw}`);
  const bufA = Buffer.from(providedSig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function safeComparePin(submittedPin: string, actualPin: string): boolean {
  const a = Buffer.from((submittedPin || '').trim(), 'utf8');
  const b = Buffer.from((actualPin || '').trim(), 'utf8');
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export async function isTeacherAuthenticated(
  request: NextRequest,
): Promise<boolean> {
  const settings = await getKingdomSettings();
  const currentPin = settings.teacher_pin || process.env.TEACHER_PIN || '2026';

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
  return NextResponse.json(
    {
      authenticated: false,
      error: 'Vui lòng đăng nhập mã PIN Giáo viên để thực hiện thao tác này.',
    },
    { status: 401 },
  );
}

export function attachTeacherSessionCookie(
  response: NextResponse,
  currentPin: string,
): NextResponse {
  const token = createTeacherSessionToken(currentPin);
  response.cookies.set({
    name: TEACHER_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
  return response;
}

export function clearTeacherSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set({
    name: TEACHER_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}
