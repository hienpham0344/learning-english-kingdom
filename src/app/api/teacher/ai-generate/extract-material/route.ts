import type { NextRequest } from 'next/server';
import { extractMaterialText, MATERIAL_TOO_LARGE, MAX_MATERIAL_FILE_BYTES } from '@/server/ai/material-extractor';
import { checkStudioAuthoringLimit } from '@/server/ai/studio-draft';
import { StudioError } from '@/server/http/ai-studio';
import { json } from '@/server/http/response';
import { handleTeacherApi } from '@/server/http/teacher';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  return handleTeacherApi(request, 'Không thể đọc tệp giáo trình.', async () => {
    const limited = checkStudioAuthoringLimit(request, 'extract');
    if (limited) return limited;
    const formData = await request.formData().catch(() => null);
    const file = formData?.get('file');
    if (!(file instanceof File)) {
      return json({ error: 'Vui lòng chọn tệp giáo trình để tải lên.', code: 'INVALID_BRIEF' }, 400);
    }
    if (file.size > MAX_MATERIAL_FILE_BYTES) {
      return json({ error: MATERIAL_TOO_LARGE, code: 'INVALID_BRIEF' }, 413);
    }
    try {
      const result = await extractMaterialText({
        name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()),
      });
      return json(result);
    } catch (error) {
      if (!(error instanceof StudioError)) throw error;
      return json({ error: error.message, code: error.code }, error.status);
    }
  });
}
