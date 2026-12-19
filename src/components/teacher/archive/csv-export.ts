import { parseApiError } from '../types';
import {
  sessionPath,
  type ClassroomSessionDetailResponse,
  type ClassroomSessionSummary,
  type ExportFormat,
} from './types';

export const UTF8_BOM = '\uFEFF';

export function sanitizeCsvFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

type Cell = string | number | boolean | null | undefined;

export function escapeCsvCell(raw: Cell): string {
  const value = sanitizeCsvFormula(String(raw ?? ''));
  return /[,"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function formatClassroomGradebookCsv(detail: ClassroomSessionDetailResponse): string {
  const { session, stagesCatalog, students } = detail;
  const rows: Cell[][] = [
    ['Tên lớp', session.name],
    ['Trạng thái', session.status === 'archived' ? 'Đã lưu trữ' : 'Đang mở'],
    ['Khối', session.gradeLabel],
    ['Học kỳ', session.semester],
    ['Năm học', session.schoolYear],
    ['Ghi chú', session.notes],
    ['Ngày tạo', session.createdAt],
    ['Ngày lưu trữ', session.archivedAt],
    ['Sĩ số', session.kpis.playerCount],
    ['Điểm trung bình', session.kpis.avgScore],
    ['Điểm cao nhất', session.kpis.topScore],
    [],
  ];

  // Keep catalog order, then append any historical stages missing from it.
  const titles = new Map(stagesCatalog.map(stage => [stage.stageId, stage.title]));
  for (const student of students) {
    for (const cell of student.stageBreakdown) {
      if (!titles.has(cell.stageId)) titles.set(cell.stageId, cell.stageTitle);
    }
  }
  rows.push([
    'Hạng', 'Học sinh', 'Danh hiệu', 'Điểm TB (thang 10)', 'Số ải đã vượt', 'Tổng sao', 'Cập nhật cuối',
    ...Array.from(titles.values()).flatMap(title => [
      `[${title}] Điểm cao nhất`, `[${title}] Sao`, `[${title}] Số lượt`,
    ]),
  ]);
  for (const student of students) {
    const progress = new Map(student.stageBreakdown.map(cell => [cell.stageId, cell]));
    const row: Cell[] = [
      student.position, student.displayName, student.rank.titleVi, student.totalScore,
      student.stagesCleared, student.totalStars, student.updatedAt,
    ];
    for (const id of titles.keys()) {
      const cell = progress.get(id);
      row.push(cell?.bestScore, cell?.stars, cell?.attempts);
    }
    rows.push(row);
  }
  return UTF8_BOM + rows.map(row => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function buildGradebookCsvFilename(sessionName: string, dateIso = new Date().toISOString()): string {
  const slug = sessionName.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const date = dateIso.slice(0, 10).replace(/-/g, '');
  return `so-diem-${slug || 'lop-hoc'}-${date}.csv`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  if (typeof window === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function downloadTextFile(content: string, filename: string, mimeType = 'text/csv;charset=utf-8'): void {
  if (typeof window === 'undefined') return;
  downloadBlob(new Blob([content], { type: mimeType }), filename);
}

function attachmentName(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback;
  const encoded = /filename\*\s*=\s*UTF-8'[^']*'([^;]+)/i.exec(disposition);
  const plain = /filename\s*=\s*(?:"([^"]+)"|([^;]+))/i.exec(disposition);
  let name = plain?.[1] ?? plain?.[2];
  if (encoded) {
    try {
      name = decodeURIComponent(encoded[1]);
    } catch {
      // A malformed filename* can still have a valid filename fallback.
    }
  }
  return name?.trim().replace(/[\\/\u0000-\u001f]/g, '_') || fallback;
}

export async function fetchGradebookExport(
  session: ClassroomSessionSummary,
  format: ExportFormat,
  detail?: ClassroomSessionDetailResponse | null,
) {
  const fallbackName = buildGradebookCsvFilename(session.name).replace(/\.csv$/, `.${format}`);
  function localCsv(error: unknown) {
    if (format !== 'csv' || detail?.session.id !== session.id) throw error;
    const csv = formatClassroomGradebookCsv(detail);
    return {
      blob: new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      filename: fallbackName,
      local: true,
    };
  }

  const url = `${sessionPath(session.id)}/export?format=${format}`;
  let response: Response;
  try {
    response = await fetch(url, { cache: 'no-store' });
  } catch (error) {
    return localCsv(error);
  }
  if (!response.ok) {
    const error = new Error(await parseApiError(response, 'Không thể xuất sổ điểm.'));
    if (response.status === 404 || response.status >= 500) return localCsv(error);
    throw error;
  }
  const filename = attachmentName(response.headers.get('Content-Disposition'), fallbackName);
  // Preserve the attachment bytes (Response.text() would strip the Excel BOM).
  return { blob: await response.blob(), filename, local: false };
}
