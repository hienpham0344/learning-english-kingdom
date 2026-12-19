import { NextResponse } from 'next/server';
import type { ClassroomSessionDetailResponse } from '@/types/archive';
import { logExport } from './repository';
import { getSessionDetail } from './service';

function slugify(name: string) {
  return name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lop-hoc';
}

type Cell = string | number | null;

function csvCell(value: Cell) {
  if (typeof value === 'number') return String(value);
  const raw = value ?? '';
  const safe = /^[=+\-@\t\r]/.test(raw) ? "'" + raw : raw;
  return /[,"\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
}

export function gradebookCsv({ session, stagesCatalog, students }: ClassroomSessionDetailResponse) {
  const rows: Cell[][] = [
    ['Tên lớp', session.name],
    ['Trạng thái', session.status === 'active' ? 'Đang hoạt động' : 'Đã lưu trữ'],
    ['Khối', session.gradeLabel],
    ['Học kỳ', session.semester],
    ['Năm học', session.schoolYear],
    ['Ghi chú', session.notes],
    ['Ngày tạo', session.createdAt],
    ['Ngày lưu trữ', session.archivedAt],
    ['Số học sinh', session.kpis.playerCount],
    ['Điểm trung bình', session.kpis.avgScore],
    ['Điểm cao nhất', session.kpis.topScore],
    [],
    ['Hạng', 'Học sinh', 'Danh hiệu', 'Điểm TB (thang 10)', 'Số ải vượt', 'Tổng sao', 'Cập nhật lần cuối',
      ...stagesCatalog.flatMap(({ title }) => [
        `[${title}] Điểm cao nhất`, `[${title}] Sao`, `[${title}] Số lượt`,
      ])],
    ...students.map((student) => [
      student.position, student.displayName, student.rank.titleVi, student.totalScore, student.stagesCleared,
      student.totalStars, student.updatedAt,
      ...student.stageBreakdown.flatMap((cell) => [cell.bestScore, cell.stars, cell.attempts]),
    ]),
  ];
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export async function exportSession(sessionId: string, format: 'csv' | 'json') {
  const detail = await getSessionDetail(sessionId);
  const exportedAt = new Date().toISOString();
  const date = exportedAt.slice(0, 10).replaceAll('-', '');
  const filename = `so-diem-${slugify(detail.session.name)}-${date}.${format}`;
  const body = format === 'csv' ? gradebookCsv(detail)
    : JSON.stringify({ schemaVersion: 1, exportedAt, ...detail });
  await logExport(sessionId, format, detail.students.length);
  return new NextResponse(body, {
    headers: {
      'Content-Type': (format === 'csv' ? 'text/csv' : 'application/json') + '; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}
