import type { Metadata } from 'next';
import { RoyalLeaderboard } from '@/components/leaderboard/RoyalLeaderboard';

export const metadata: Metadata = {
  title: 'Bảng Vàng Hoàng Gia — Tiểu Vương Quốc Phước Tân',
  description: 'Theo dõi điểm số và thứ hạng của học sinh trong ca học hiện tại.',
};

export interface LeaderboardPageProps {
  searchParams?: Promise<{
    sessionId?: string | string[];
  }>;
}

// A server component cannot call the helper exported by a 'use client' module.
function normalizeArchiveSessionId(value?: string | string[]) {
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
}

export default async function LeaderboardPage({ searchParams }: LeaderboardPageProps) {
  const resolved = searchParams ? await searchParams : undefined;
  const archiveSessionId = normalizeArchiveSessionId(resolved?.sessionId);
  return <RoyalLeaderboard archiveSessionId={archiveSessionId} />;
}
