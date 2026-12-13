import type { Metadata } from 'next';
import { RoyalLeaderboard } from '@/components/leaderboard/RoyalLeaderboard';

export const metadata: Metadata = {
  title: 'Bảng Vàng Hoàng Gia — Tiểu Vương Quốc Phước Tân',
  description: 'Theo dõi điểm số và thứ hạng của học sinh trong ca học hiện tại.',
};

export default function LeaderboardPage() {
  return <RoyalLeaderboard />;
}
