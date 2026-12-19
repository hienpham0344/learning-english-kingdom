import React from 'react';
import type { Metadata } from 'next';
import { DirectRoomClient } from '@/components/rooms/DirectRoomClient';
import { normalizeRoomCode } from '@/components/rooms/room-storage';

export interface PlayRoomPageProps {
  params: Promise<{ code: string }>;
}

export async function generateMetadata({
  params,
}: PlayRoomPageProps): Promise<Metadata> {
  const resolved = await params;
  const code = normalizeRoomCode(resolved?.code);
  return {
    title: code
      ? `Phòng Đấu #${code} — Tiểu Vương Quốc Phước Tân`
      : 'Phòng Đấu QR — Tiểu Vương Quốc Phước Tân',
    description:
      'Quét mã QR vào thẳng đấu trường tiếng Anh 16-bit dành cho từng lớp học.',
  };
}

export default async function PlayRoomPage({ params }: PlayRoomPageProps) {
  const resolved = await params;
  const code = normalizeRoomCode(resolved?.code);
  return <DirectRoomClient rawCode={code} />;
}
