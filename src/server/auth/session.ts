import crypto from 'node:crypto';
import type { NextResponse } from 'next/server';
import { getAuthEnv } from '@/server/config/env';

export const TEACHER_COOKIE_NAME = 'pt_teacher_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function getSigningSecret(): string {
  const env = getAuthEnv();
  return (
    env.TEACHER_SESSION_SECRET ||
    env.DATABASE_URL ||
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
    secure: getAuthEnv().NODE_ENV === 'production',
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
    secure: getAuthEnv().NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}
