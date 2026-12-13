'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Castle, Eye, EyeOff, KeyRound, LogOut, Trophy } from 'lucide-react';
import { PageShell } from '@/components/layout/PageShell';
import { RoyalAppHeader } from '@/components/layout/RoyalAppHeader';
import {
  PixelBadge,
  PixelButton,
  PixelField,
  PixelFrame,
  PixelInput,
} from '@/components/pixel/PixelFrame';
import {
  WORLD_TEACHER_SPRITE,
  getFallbackTeacherSpriteUrl,
  parseApiError,
} from '@/components/teacher/types';

export function TeacherHeader({
  sessionName,
  onLogout,
}: {
  sessionName?: string;
  onLogout?: () => void;
}) {
  const link =
    'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-2 font-heading text-[13px] font-bold leading-[1.4]';
  const badge = sessionName && (
    <PixelBadge variant="gold" className="max-w-48 leading-[1.4]! md:max-w-32 lg:max-w-64">
      <span className="truncate" title={sessionName}>
        {sessionName}
      </span>
    </PixelBadge>
  );
  return (
    <RoyalAppHeader
      title="Hội Đồng Giáo Viên"
      subtitle="THCS Phước Tân"
      maxWidth={onLogout ? 'admin' : 'standard'}
      className="py-1.5 [&_.truncate]:leading-[1.4] [&_.truncate+div]:text-[13px]"
      sessionBadge={badge && <span className="sm:max-md:hidden">{badge}</span>}
      primaryActions={
        <Link href="/" className={`rpg-btn-gold ${link}`} aria-label="Về Vương Quốc">
          <Castle size={17} aria-hidden="true" />
          <span className="max-[380px]:sr-only">Về Vương Quốc</span>
        </Link>
      }
      overflowActions={
        <>
          {/* RoyalAppHeader moves its badge inline at sm, one breakpoint before the actions. */}
          {badge && <span className="hidden sm:max-md:block">{badge}</span>}
          <Link href="/leaderboard" className={`rpg-btn-wood ${link}`}>
            <Trophy size={17} aria-hidden="true" /> Bảng Vàng
          </Link>
          {onLogout && (
            <PixelButton
              variant="crimson"
              size="sm"
              className="min-h-11 leading-[1.4]!"
              onClick={onLogout}
            >
              <LogOut size={16} aria-hidden="true" /> Đăng xuất
            </PixelButton>
          )}
        </>
      }
    />
  );
}

export function TeacherPortrait({ alt }: { alt: string }) {
  const [fallback, setFallback] = useState(false);
  return (
    <div className="rpg-wood grid size-20 shrink-0 place-items-center rounded-[2px]">
      <img
        src={fallback ? getFallbackTeacherSpriteUrl() : WORLD_TEACHER_SPRITE}
        alt={alt}
        onError={() => setFallback(true)}
        className="size-16 object-contain [image-rendering:pixelated]"
      />
    </div>
  );
}

interface TeacherPinGateProps {
  onAuthenticated: () => void;
}

export function TeacherPinGate({ onAuthenticated }: TeacherPinGateProps) {
  const [pin, setPin] = useState<string>('');
  const [showPin, setShowPin] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = pin.trim();
    if (!trimmed) {
      setErrorMsg('Vui lòng nhập mã PIN quản trị.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/teacher/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: trimmed }),
      });

      if (!res.ok) {
        const message = await parseApiError(
          res,
          'Mã PIN chưa đúng. Thầy/Cô vui lòng kiểm tra lại.',
        );
        setErrorMsg(message);
        return;
      }

      setPin('');
      onAuthenticated();
    } catch {
      setErrorMsg('Không thể kết nối máy chủ. Vui lòng thử lại sau giây lát.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageShell
      variant="admin"
      maxWidth="standard"
      header={<TeacherHeader />}
      mainClassName="grid items-center"
    >
      <PixelFrame
        variant="royal"
        className="mx-auto w-full max-w-md space-y-5 p-5 text-sm leading-[1.45] text-[#241307] sm:p-7 [&_.font-heading]:leading-[1.4] [&_[role=alert]]:leading-[1.4]"
      >
        <div className="flex items-center gap-4">
          <TeacherPortrait alt="Cô giáo hướng dẫn" />
          <div>
            <PixelBadge variant="wood">Tiếng Anh 6</PixelBadge>
            <h1 className="mt-2 text-xl font-bold leading-[1.4]">Xin chào thầy cô!</h1>
          </div>
        </div>
        <p>Nhập mã PIN để vào Hội Đồng Giáo Viên, soạn câu hỏi và quản lý ca học.</p>
        <form onSubmit={handleSubmit} className="space-y-5">
          <PixelField
            htmlFor="teacher-pin-input"
            label="Mã PIN quản trị"
            error={errorMsg && <span id="pin-error">{errorMsg}</span>}
          >
            <div className="flex gap-2">
              <PixelInput
                id="teacher-pin-input"
                className="min-w-0 flex-1"
                type={showPin ? 'text' : 'password'}
                inputMode="text"
                autoComplete="current-password"
                placeholder="Nhập mã PIN"
                value={pin}
                hasError={Boolean(errorMsg)}
                aria-describedby={errorMsg ? 'pin-error' : undefined}
                onChange={(event) => {
                  setPin(event.target.value);
                  setErrorMsg(null);
                }}
              />
              <PixelButton
                variant="wood"
                className="min-h-11 w-11 shrink-0 px-0!"
                onClick={() => setShowPin((visible) => !visible)}
                aria-label={showPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
              >
                {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
              </PixelButton>
            </div>
          </PixelField>
          <PixelButton
            type="submit"
            variant="gold"
            size="lg"
            className="w-full"
            disabled={isSubmitting}
          >
            <KeyRound size={18} aria-hidden="true" />
            {isSubmitting ? 'Đang xác thực…' : 'Mở sổ giáo án'}
          </PixelButton>
        </form>
        <p className="border-t-2 border-[#c8a97e] pt-3 text-[#5c4028]">
          Sau khi đăng nhập, thầy cô có thể đổi mã PIN trong mục{' '}
          <strong>Trợ giảng &amp; PIN</strong>.
        </p>
      </PixelFrame>
    </PageShell>
  );
}
