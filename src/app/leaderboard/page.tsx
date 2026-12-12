import type { Metadata } from 'next';
import { RoyalLeaderboard } from '@/components/leaderboard/RoyalLeaderboard';

export const metadata: Metadata = {
  title: 'Bảng Phong Thần — Tiểu Vương Quốc Phước Tân',
  description:
    'Bảng xếp hạng trực tiếp Quốc Vương, Tể Tướng, Đại Tướng Quân và Hiệp Sĩ Lớp 6 Tiểu Vương Quốc Phước Tân.',
};

export default function LeaderboardPage() {
  return <RoyalLeaderboard />;
}
