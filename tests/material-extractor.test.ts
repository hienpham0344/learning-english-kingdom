import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  deriveTopicFromFileName,
  extractMaterialText,
  MAX_MATERIAL_CHARS,
  MAX_MATERIAL_FILE_BYTES,
} from '@/server/ai/material-extractor';
import { StudioError } from '@/server/http/ai-studio';

function extract(name: string, content: string | Uint8Array) {
  return extractMaterialText({ name, bytes: typeof content === 'string' ? Buffer.from(content) : content });
}

// A single uncompressed ZIP entry is enough for Mammoth to read the Word document.
function docxFixture() {
  const path = Buffer.from('word/document.xml');
  const xml = Buffer.from(
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:body><w:p><w:r><w:t>Ôn tập tiếng Anh học kỳ hai</w:t></w:r></w:p></w:body></w:document>',
  );
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50);
  local.writeUInt16LE(20, 4);
  local.writeUInt32LE(crc32(xml), 14);
  local.writeUInt32LE(xml.length, 18);
  local.writeUInt32LE(xml.length, 22);
  local.writeUInt16LE(path.length, 26);

  const directory = Buffer.alloc(46);
  directory.writeUInt32LE(0x02014b50);
  directory.writeUInt16LE(20, 4);
  local.copy(directory, 6, 4);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(directory.length + path.length, 12);
  end.writeUInt32LE(local.length + path.length + xml.length, 16);
  return Buffer.concat([local, path, xml, directory, path, end]);
}

// ASCII-only streams keep byte offsets equal to string offsets in the PDF cross-reference table.
function pdfFixture(withText: boolean) {
  const stream = withText ? 'BT /F1 12 Tf 30 120 Td (Future technology lesson) Tj ET' : '';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
  ];
  let pdf = '%PDF-1.4\n';
  const entries = ['0000000000 65535 f '];
  for (const object of objects) {
    const id = entries.length;
    entries.push(String(pdf.length).padStart(10, '0') + ' 00000 n ');
    pdf += id + ' 0 obj\n' + object + '\nendobj\n';
  }
  const offset = pdf.length;
  pdf += 'xref\n0 ' + entries.length + '\n' + entries.join('\n') + '\n';
  return pdf + 'trailer\n<< /Root 1 0 R /Size ' + entries.length + ' >>\nstartxref\n' + offset + '\n%%EOF\n';
}

describe('teacher material extraction', () => {
  it.each(['.txt', '.md'])('normalizes UTF-8, controls and blank lines in %s', async (extension) => {
    const result = await extract('../folder\\Bài_\u0007học-01' + extension.toUpperCase(),
      '\uFEFF  Ôn tập tiếng Anh  \r\n\t\r\n\n\nsolar car:\t xe năng lượng mặt trời \t\rdrone\u007f\u0007   ');
    const text = 'Ôn tập tiếng Anh\n\nsolar car:\t xe năng lượng mặt trời\ndrone';
    expect(result).toEqual({
      fileName: 'Bài_học-01' + extension.toUpperCase(), extension, text,
      charCount: text.length, truncated: false, suggestedTopic: 'Giáo trình: Bài học 01',
    });
  });

  it('keeps the real extension when sanitizing a long name', async () => {
    const result = await extract('z'.repeat(230) + '.txt', '0123456789');
    expect(result.fileName).toBe('z'.repeat(196) + '.txt');
    expect(result.suggestedTopic).toBe('Giáo trình: ' + 'z'.repeat(120));
    await expect(extract('a'.repeat(196) + '.txt.exe', '0123456789')).rejects.toMatchObject({ status: 400 });
  });

  it('reads a Word document with Mammoth', async () => {
    expect(await extract('unit.docx', docxFixture())).toMatchObject({
      extension: '.docx', text: 'Ôn tập tiếng Anh học kỳ hai', truncated: false,
    });
  });

  it('reads a real PDF text stream and reports the page count', async () => {
    expect(await extract('lesson.PDF', pdfFixture(true))).toMatchObject({
      extension: '.pdf', pageCount: 1, text: 'Future technology lesson', truncated: false,
    });
  });

  it.each([
    ['invalid.docx', 'not a zip', 400, 'Tệp .docx không hợp lệ'],
    ['broken.docx', 'PK\x03\x04broken', 422, 'Không thể đọc nội dung tệp .docx'],
    ['empty.docx', 'PK\x05\x06broken', 422, 'Không thể đọc nội dung tệp .docx'],
    ['invalid.pdf', '%PDFX', 400, 'Tệp PDF không hợp lệ'],
    ['broken.pdf', '%PDF-1.5\ninvalid data', 422, 'Không thể đọc tệp PDF'],
    ['scan.pdf', pdfFixture(false), 422, 'PDF dạng ảnh scan'],
    ['short.txt', 'ábc123... 456 !!!', 422, 'Không trích xuất được chữ'],
    ['binary.txt', 'a'.repeat(8191) + '\x00', 400, 'dữ liệu nhị phân'],
    ['binary.md', 'binary\x00content', 400, 'dữ liệu nhị phân'],
    ['empty.txt', '', 400, 'Tệp giáo trình trống'],
    ['image.jpg', 'sample', 400, 'Chỉ hỗ trợ tệp'],
    ['program.exe', 'sample', 400, 'Chỉ hỗ trợ tệp'],
  ] as const)('rejects %s with a readable error', async (name, content, status, message) => {
    const result = extract(name, content);
    await expect(result).rejects.toBeInstanceOf(StudioError);
    await expect(result).rejects.toMatchObject({
      status, code: 'INVALID_BRIEF', message: expect.stringContaining(message),
    });
  });

  it('rejects files over 5 MB before reading their content', async () => {
    await expect(extract('too-large.pdf', new Uint8Array(MAX_MATERIAL_FILE_BYTES + 1)))
      .rejects.toMatchObject({ status: 413, code: 'INVALID_BRIEF', message: expect.stringContaining('5 MB') });
  });

  it('truncates at a word boundary, with a hard limit for a single long token', async () => {
    const full = 'x'.repeat(MAX_MATERIAL_CHARS);
    expect(await extract('full.txt', full)).toMatchObject({ charCount: 24000, truncated: false });
    expect(await extract('single.txt', full + 'y')).toMatchObject({ text: full, charCount: 24000, truncated: true });
    const prefix = full.slice(0, -4);
    expect(await extract('long.md', prefix + '\ncourse material')).toMatchObject({
      text: prefix, charCount: prefix.length, truncated: true,
    });
    expect(await extract('boundary.txt', full + ' next')).toMatchObject({ text: full, truncated: true });
  });

  it('derives topics from the basename, retaining inner dots and recognizing Vietnamese letters', () => {
    expect(deriveTopicFromFileName('C:\\folder\\Unit_10---  Future.Tech.pdf')).toBe('Giáo trình: Unit 10 Future.Tech');
    expect(deriveTopicFromFileName('/tmp/Đề_1.md')).toBe('Giáo trình: Đề 1');
    expect(deriveTopicFromFileName('/path/to/a-2!.docx')).toBe('Ôn tập theo giáo trình tải lên');
    expect(deriveTopicFromFileName('.txt')).toBe('Ôn tập theo giáo trình tải lên');
  });
});
