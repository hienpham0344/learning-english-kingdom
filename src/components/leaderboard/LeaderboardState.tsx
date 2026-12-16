'use client';

import { AlertTriangle, QrCode, RotateCcw } from 'lucide-react';
import { playClick } from '@/lib/audio/sound-8bit';
import { RoyalHallBackground } from '@/components/leaderboard/RoyalHallBackground';
import { PixelCrownEmblem } from '@/components/leaderboard/RankInsignia';

export interface LeaderboardStateProps {
  kind: 'loading' | 'empty' | 'error';
  errorMessage?: string | null;
  reducedMotion?: boolean;
  onOpenQr?: () => void;
  onRetry?: () => void;
}

/**
 * Consistent Royal Hall states for loading, empty hall, and initial fetch error.
 */
export function LeaderboardState({
  kind,
  errorMessage,
  reducedMotion = false,
  onOpenQr,
  onRetry,
}: LeaderboardStateProps) {
  return (
    <section
      aria-live={kind === 'error' ? 'assertive' : 'polite'}
      className="relative overflow-hidden rounded-[2px] border border-[#303B52] bg-[#141B2D]"
    >
      <RoyalHallBackground hasCrownedLeader={false} reducedMotion={reducedMotion} />

      <div className="relative z-10 flex min-h-[20rem] flex-col items-center justify-center px-5 py-12 text-center sm:min-h-[24rem]">
        {kind === 'loading' && (
          <div role="status" className="flex flex-col items-center gap-3">
            <div className="rounded-[2px] border border-[#C5A36A]/40 bg-[#1B243A]/90 p-3">
              <PixelCrownEmblem
                size={32}
                className={reducedMotion ? '' : 'animate-hall-crown'}
              />
            </div>
            <p className="font-heading text-base font-bold tracking-wide text-[#F1ECE2]">
              Đang mở sổ vàng Phong Thần…
            </p>
            <p className="text-xs text-[#A0ACC2]">
              Đang kết nối Sảnh Hoàng Gia Phước Tân
            </p>
          </div>
        )}

        {kind === 'empty' && (
          <div className="flex max-w-md flex-col items-center">
            <div className="mb-3 rounded-[2px] border border-[#C5A36A]/35 bg-[#1B243A]/90 p-3">
              <PixelCrownEmblem size={34} />
            </div>
            <h2 className="font-heading text-xl font-bold tracking-wide text-[#F1ECE2]">
              Ngai vàng đang chờ chủ nhân
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#A0ACC2]">
              Quét mã QR lớp học để tiến vào Tiểu Vương Quốc Phước Tân và ghi điểm đầu tiên!
            </p>
            {onOpenQr && (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  onOpenQr();
                }}
                aria-haspopup="dialog"
                className="royal-hud-btn-gold mt-5 inline-flex h-10 cursor-pointer items-center gap-2 rounded-[2px] px-4 font-heading text-xs font-bold tracking-wide"
              >
                <QrCode className="size-4" aria-hidden="true" />
                Hiện mã QR vào lớp
              </button>
            )}
          </div>
        )}

        {kind === 'error' && (
          <div role="alert" className="flex max-w-md flex-col items-center">
            <div className="mb-3 rounded-[2px] border border-[#A67752]/50 bg-[#1B243A]/90 p-3 text-[#E4C992]">
              <AlertTriangle className="size-7" aria-hidden="true" />
            </div>
            <h2 className="font-heading text-lg font-bold tracking-wide text-[#F1ECE2]">
              Không thể tải Bảng Vàng Hoàng Gia
            </h2>
            <p className="mt-1.5 text-sm text-[#A0ACC2]">
              {errorMessage || 'Kết nối tới máy chủ đang gián đoạn. Vui lòng thử lại.'}
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  onRetry();
                }}
                className="royal-hud-btn-gold mt-5 inline-flex h-10 cursor-pointer items-center gap-2 rounded-[2px] px-4 font-heading text-xs font-bold tracking-wide"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Kết nối lại
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

