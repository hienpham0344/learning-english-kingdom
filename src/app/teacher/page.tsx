import type { Metadata } from 'next';
import { TeacherDashboard } from '@/components/teacher/TeacherDashboard';

export const metadata: Metadata = {
  title: 'Hội Đồng Giáo Viên — Tiểu Vương Quốc Phước Tân',
  description: 'Tạo đề, quản lý kho câu hỏi, cấu hình AI và điều phối ca học.',
};

export default function TeacherPage() {
  return <TeacherDashboard />;
}
