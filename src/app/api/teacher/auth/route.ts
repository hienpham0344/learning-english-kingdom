import { NextRequest, NextResponse } from 'next/server';
import { getKingdomSettings } from '@/lib/server/db';
import {
  attachTeacherSessionCookie,
  clearTeacherSessionCookie,
  isTeacherAuthenticated,
  safeComparePin,
} from '@/lib/server/teacher-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const authenticated = await isTeacherAuthenticated(request);
    return NextResponse.json({ authenticated });
  } catch (error) {
    console.error('[GET /api/teacher/auth]', error);
    return NextResponse.json({ authenticated: false }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { pin?: string };
    const submittedPin = String(body.pin ?? '').trim();

    if (!submittedPin) {
      return NextResponse.json(
        { authenticated: false, error: 'Vui lòng nhập mã PIN Giáo viên.' },
        { status: 400 },
      );
    }

    const settings = await getKingdomSettings();
    const expectedPin = settings.teacher_pin || process.env.TEACHER_PIN || '2026';

    if (!safeComparePin(submittedPin, expectedPin)) {
      return NextResponse.json(
        {
          authenticated: false,
          error: 'Mã PIN chưa chính xác. Thầy/Cô vui lòng kiểm tra lại!',
        },
        { status: 401 },
      );
    }

    const response = NextResponse.json({ authenticated: true });
    return attachTeacherSessionCookie(response, expectedPin);
  } catch (error) {
    console.error('[POST /api/teacher/auth]', error);
    return NextResponse.json(
      { authenticated: false, error: 'Không thể xác thực mã PIN.' },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  return clearTeacherSessionCookie(response);
}
