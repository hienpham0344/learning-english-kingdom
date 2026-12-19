import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import { StudioError } from '@/server/http/ai-studio';

export const MAX_MATERIAL_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_MATERIAL_CHARS = 24_000;
export const ALLOWED_MATERIAL_EXTENSIONS = ['.txt', '.md', '.docx', '.pdf'] as const;
export const MATERIAL_TOO_LARGE = 'Tệp vượt quá giới hạn 5 MB. Hãy chọn tệp nhỏ hơn hoặc dán nội dung trực tiếp.';

export interface ExtractedMaterialResult {
  fileName: string;
  extension: (typeof ALLOWED_MATERIAL_EXTENSIONS)[number];
  text: string;
  charCount: number;
  truncated: boolean;
  pageCount?: number;
  suggestedTopic: string;
}

function baseName(name: string) {
  return (name.split(/[\\/]/).pop() ?? '').replace(/\p{Cc}/gu, '').trim();
}

function hasAlphanumericChars(text: string, minimum: number) {
  let count = 0;
  for (const char of text) {
    if (/[\p{L}\p{N}]/u.test(char) && ++count >= minimum) return true;
  }
  return false;
}

export function deriveTopicFromFileName(fileName: string): string {
  const cleaned = baseName(fileName).replace(/\.[^.]*$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return hasAlphanumericChars(cleaned, 3)
    ? 'Giáo trình: ' + cleaned.slice(0, 120)
    : 'Ôn tập theo giáo trình tải lên';
}

async function readDocx(bytes: Uint8Array) {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b ||
      !((bytes[2] === 0x03 && bytes[3] === 0x04) || (bytes[2] === 0x05 && bytes[3] === 0x06))) {
    throw new StudioError(400, 'INVALID_BRIEF', 'Tệp .docx không hợp lệ.');
  }
  try {
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    return value;
  } catch {
    throw new StudioError(422, 'INVALID_BRIEF',
      'Không thể đọc nội dung tệp .docx. Hãy kiểm tra lại tệp hoặc lưu lại dưới dạng .docx chuẩn.');
  }
}

async function readPdf(bytes: Uint8Array) {
  if (![0x25, 0x50, 0x44, 0x46, 0x2d].every((byte, i) => bytes[i] === byte)) {
    throw new StudioError(400, 'INVALID_BRIEF', 'Tệp PDF không hợp lệ.');
  }
  try {
    const { text: pdfText, totalPages } = await extractText(new Uint8Array(bytes), { mergePages: true });
    return { text: Array.isArray(pdfText) ? pdfText.join('\n\n') : pdfText, pageCount: totalPages };
  } catch {
    throw new StudioError(422, 'INVALID_BRIEF',
      'Không thể đọc tệp PDF này (có thể bị khóa mật khẩu hoặc lỗi định dạng).');
  }
}

export async function extractMaterialText(file: {
  name: string;
  type?: string;
  bytes: Uint8Array;
}): Promise<ExtractedMaterialResult> {
  const { bytes } = file;
  const name = baseName(file.name);
  const extension = ALLOWED_MATERIAL_EXTENSIONS.find((ext) => name.toLowerCase().endsWith(ext));
  if (!extension) {
    throw new StudioError(400, 'INVALID_BRIEF', 'Chỉ hỗ trợ tệp .txt, .md, .docx hoặc .pdf.');
  }
  const fileName = name.length > 200
    ? name.slice(0, 200 - extension.length) + name.slice(-extension.length)
    : name;
  if (!bytes.byteLength) throw new StudioError(400, 'INVALID_BRIEF', 'Tệp giáo trình trống.');
  if (bytes.byteLength > MAX_MATERIAL_FILE_BYTES) {
    throw new StudioError(413, 'INVALID_BRIEF', MATERIAL_TOO_LARGE);
  }

  let text: string;
  let pageCount: number | undefined;
  if (extension === '.docx') {
    text = await readDocx(bytes);
  } else if (extension === '.pdf') {
    ({ text, pageCount } = await readPdf(bytes));
  } else {
    if (bytes.subarray(0, 8192).includes(0)) {
      throw new StudioError(400, 'INVALID_BRIEF', 'Tệp văn bản chứa dữ liệu nhị phân không đọc được.');
    }
    text = new TextDecoder('utf-8', { fatal: false }).decode(bytes).replace(/^\uFEFF/, '');
  }

  text = text.replace(/\r\n?/g, '\n')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/(?<![^\S\n])[^\S\n]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!hasAlphanumericChars(text, 10)) {
    throw new StudioError(422, 'INVALID_BRIEF',
      'Không trích xuất được chữ từ tệp này (có thể là PDF dạng ảnh scan). Hãy dùng PDF có chữ chọn được, file .docx/.txt, hoặc dán nội dung trực tiếp.');
  }
  const truncated = text.length > MAX_MATERIAL_CHARS;
  if (truncated) {
    let end = MAX_MATERIAL_CHARS;
    while (end > 0 && !/\s/u.test(text[end])) end--;
    text = text.slice(0, end || MAX_MATERIAL_CHARS).trimEnd();
  }
  return {
    fileName, extension, text, charCount: text.length, truncated,
    ...(pageCount ? { pageCount } : {}),
    suggestedTopic: deriveTopicFromFileName(fileName),
  };
}
