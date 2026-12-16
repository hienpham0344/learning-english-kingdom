'use client';

import React, { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import {
  WORLD_TEACHER_SPRITE,
  getFallbackTeacherSpriteUrl,
  parseApiError,
} from '@/components/teacher/types';

export function TeacherHeader({
  sessionName,
  onLogout,
  navigation,
}: {
  sessionName?: string;
  onLogout?: () => void;
  navigation?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6 lg:flex-nowrap">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-semibold tracking-tight text-stone-900 sm:text-base">
            Giáo viên · THCS Phước Tân
          </span>
          {sessionName && (
            <span
              title={sessionName}
              className="hidden max-w-40 truncate rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-xs font-medium text-stone-600 2xl:inline-block"
            >
              {sessionName}
            </span>
          )}
        </div>

        {navigation && (
          <div className="order-3 w-full overflow-x-auto lg:order-none lg:w-auto">{navigation}</div>
        )}

        <div className="flex shrink-0 items-center gap-1 text-xs font-medium text-stone-600 sm:gap-1.5 sm:text-sm">
          <Link
            href="/"
            className="rounded-lg px-2.5 py-1.5 transition-colors hover:bg-stone-100 hover:text-stone-900"
          >
            Trang học sinh
          </Link>
          <Link
            href="/leaderboard"
            className="rounded-lg px-2.5 py-1.5 transition-colors hover:bg-stone-100 hover:text-stone-900"
          >
            Bảng xếp hạng
          </Link>
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="cursor-pointer rounded-lg px-2.5 py-1.5 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900"
            >
              Đăng xuất
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

export function TeacherPortrait({ alt }: { alt: string }) {
  const [fallback, setFallback] = useState(false);
  return (
    <div className="grid size-14 shrink-0 place-items-center rounded-xl border border-stone-200 bg-white">
      <img
        src={fallback ? getFallbackTeacherSpriteUrl() : WORLD_TEACHER_SPRITE}
        alt={alt}
        onError={() => setFallback(true)}
        className="size-11 object-contain [image-rendering:pixelated]"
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
    <div className="flex min-h-dvh flex-col bg-[#f6f5f0] text-stone-900 selection:bg-stone-900/15 selection:text-stone-900">
      <TeacherHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md space-y-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-stone-900">
              Đăng nhập giáo viên
            </h1>
            <p className="text-sm text-stone-500">
              Nhập mã PIN để quản lý bộ câu hỏi, soạn đề và điều phối ca học.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="teacher-pin-input" className="block text-sm font-medium text-stone-700">
                Mã PIN quản trị
              </label>
              <div className="flex gap-2">
                <input
                  id="teacher-pin-input"
                  type={showPin ? 'text' : 'password'}
                  inputMode="text"
                  autoComplete="current-password"
                  placeholder="Nhập mã PIN..."
                  value={pin}
                  aria-invalid={Boolean(errorMsg)}
                  aria-describedby={errorMsg ? 'pin-error' : undefined}
                  onChange={(event) => {
                    setPin(event.target.value);
                    setErrorMsg(null);
                  }}
                  className={`min-w-0 flex-1 rounded-xl border bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none ${
                    errorMsg
                      ? 'border-red-400 focus:border-red-600'
                      : 'border-stone-200 focus:border-stone-900'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPin((visible) => !visible)}
                  aria-label={showPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
                  className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-stone-700 transition-colors hover:bg-stone-50"
                >
                  {showPin ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {errorMsg && (
                <p id="pin-error" role="alert" className="text-xs font-medium text-red-600">
                  {errorMsg}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full cursor-pointer rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? 'Đang xác thực…' : 'Đăng nhập'}
            </button>
          </form>

          <p className="border-t border-stone-100 pt-4 text-xs text-stone-500">
            Sau khi đăng nhập, thầy cô có thể đổi mã PIN trong mục{' '}
            <strong className="font-medium text-stone-700">Cài đặt</strong>.
          </p>
        </div>
      </main>
    </div>
  );
}
