import type { NextRequest } from 'next/server';
import { attachTeacherSessionCookie } from '@/server/auth/session';
import { parseJsonBody } from '@/server/http/request';
import { json } from '@/server/http/response';
import { handleTeacherApi } from '@/server/http/teacher';
import { toPublicSettings } from '@/server/modules/settings/mapper';
import { getKingdomSettings } from '@/server/modules/settings/service';
import { updateSettings } from '@/server/modules/settings/update';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return handleTeacherApi(request, 'Không thể tải cấu hình Giáo viên.', async () =>
    toPublicSettings(await getKingdomSettings()),
  );
}

export async function PATCH(request: NextRequest) {
  return handleTeacherApi(request, 'Không thể lưu cấu hình Giáo viên.', async () => {
    const { settings, newPin } = await updateSettings(await parseJsonBody(request));
    const response = json(settings);
    return newPin ? attachTeacherSessionCookie(response, newPin) : response;
  });
}
