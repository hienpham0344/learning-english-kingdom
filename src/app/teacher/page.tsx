import type { Metadata } from 'next';
import { TeacherDashboard } from '@/components/teacher/TeacherDashboard';

export const metadata: Metadata = {
  title: 'Trang Giáo Viên — Tiểu Vương Quốc Phước Tân',
  description:
    'Cổng Giáo Viên gọn nhẹ: AI Tạo Đề Tiếng Anh 6, Nạp đề Word/Excel, Cấu hình NPC Cô Giáo và Điều phối Bảng Phong Thần.',
};

export default function TeacherPage() {
  return <TeacherDashboard />;
}
