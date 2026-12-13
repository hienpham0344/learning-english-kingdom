'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowUpRight, Eye, EyeOff, KeyRound } from 'lucide-react';
import { KINGDOM_TITLE, SCHOOL_NAME } from '@/lib/constants';
import {
  TEACHER_UI,
  WORLD_TEACHER_SPRITE,
  getFallbackTeacherSpriteUrl,
  parseApiError,
} from '@/components/teacher/types';

interface TeacherPinGateProps {
  onAuthenticated: () => void;
}

export function TeacherPinGate({ onAuthenticated }: TeacherPinGateProps) {
  const [pin, setPin] = useState<string>('');
  const [showPin, setShowPin] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [spriteFallback, setSpriteFallback] = useState<boolean>(false);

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
    <div className="flex min-h-screen flex-col bg-[#F6F5F0] text-[#18181B]">
      <header className="border-b border-[#E5E2DA] bg-[#FAF9F5]">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="font-heading text-[14px] font-bold tracking-tight text-[#18181B]">
              {SCHOOL_NAME}
            </span>
            <span className="text-[#C7C2B6]" aria-hidden="true">
              /
            </span>
            <span className="text-[13px] text-[#5C584F]">{KINGDOM_TITLE}</span>
          </div>

          <nav
            aria-label="Liên kết lớp học"
            className="flex items-center gap-1 sm:gap-2"
          >
            <Link
              href="/leaderboard"
              className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-[13px] font-medium text-[#52525B] transition-colors hover:bg-[#EFECE4] hover:text-[#18181B]"
            >
              <span>Bảng Vàng</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#8A857B]" />
            </Link>
            <Link
              href="/"
              className="inline-flex h-8 items-center gap-1 rounded-md border border-[#DCD8CE] bg-white px-2.5 text-[13px] font-medium text-[#18181B] transition-colors hover:bg-[#F6F5F0]"
            >
              <span>Cổng học sinh</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#71717A]" />
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-[420px]">
          <div className="rounded-xl border border-[#E2DFD7] bg-white p-7 shadow-[0_1px_3px_rgba(24,24,27,0.04)] sm:p-8">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#E6E3DA] bg-[#F6F5F0] p-1.5">
                <img
                  src={
                    spriteFallback
                      ? getFallbackTeacherSpriteUrl()
                      : WORLD_TEACHER_SPRITE
                  }
                  alt="Cô giáo hướng dẫn"
                  onError={() => {
                    if (!spriteFallback) setSpriteFallback(true);
                  }}
                  className="h-full w-full object-contain [image-rendering:pixelated]"
                />
              </div>

              <div className="min-w-0 pt-0.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7A756B]">
                  Sổ giáo án điện tử · Tiếng Anh 6
                </p>
                <h1 className="mt-1 font-heading text-[22px] font-bold leading-snug tracking-tight text-[#18181B]">
                  Đăng nhập Giáo viên
                </h1>
              </div>
            </div>

            <p className="mt-4 text-[13.5px] leading-relaxed text-[#52525B]">
              Nhập mã PIN quản trị để biên soạn ngân hàng câu hỏi, bật/ẩn các ải
              trên bản đồ và điều phối ca thi đua của lớp.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="teacher-pin-input" className={TEACHER_UI.label}>
                  Mã PIN quản trị
                </label>
                <div className="relative flex items-center">
                  <KeyRound
                    className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#8E8A80]"
                    aria-hidden="true"
                  />
                  <input
                    id="teacher-pin-input"
                    type={showPin ? 'text' : 'password'}
                    inputMode="text"
                    autoComplete="current-password"
                    value={pin}
                    onChange={(event) => {
                      setPin(event.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Nhập mã PIN (ví dụ: 2026)"
                    className="h-11 w-full rounded-lg border border-[#D5D1C7] bg-white pl-10 pr-11 text-[15px] font-medium tracking-wider text-[#18181B] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#9A958B] transition-colors focus:border-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#18181B]/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((prev) => !prev)}
                    aria-label={showPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
                    className="absolute right-1.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[#71717A] transition-colors hover:bg-[#F3F1EC] hover:text-[#18181B]"
                  >
                    {showPin ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {errorMsg ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] px-3.5 py-2.5 text-[13px] text-[#991B1B]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                  <span>{errorMsg}</span>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-[#18181B] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#2C2C31] active:translate-y-[0.5px] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? 'Đang xác thực…' : 'Mở sổ giáo án'}
              </button>
            </form>

            <div className="mt-6 border-t border-[#ECEAE3] pt-4 text-[12px] leading-relaxed text-[#71717A]">
              Giáo viên có thể thay đổi mã PIN bất kỳ lúc nào trong mục{' '}
              <span className="font-medium text-[#3F3F46]">
                Trợ giảng &amp; Mã PIN
              </span>{' '}
              sau khi đăng nhập.
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
