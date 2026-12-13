'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock, Trophy } from 'lucide-react';
import { NPC_TEACHER_SPRITE } from '@/lib/constants';
import { parseApiError } from '@/components/teacher/types';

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
      setErrorMsg('Vui lòng nhập mã PIN.');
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
          'Mã PIN chưa đúng. Vui lòng thử lại.',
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
    <main className="flex min-h-screen items-center justify-center bg-[#0d121d] px-4 py-10 text-slate-100">
      <div className="w-full max-w-sm rounded-xl border border-slate-800 bg-[#141b2b] p-6">
        <div className="text-center">
          <img
            src={NPC_TEACHER_SPRITE}
            alt="Cô Giáo"
            className="mx-auto h-16 w-16 rounded-lg border border-slate-800 bg-slate-900 object-contain p-1 [image-rendering:pixelated]"
          />
          <h1 className="mt-4 font-sans text-2xl font-bold tracking-tight">Trang Giáo Viên</h1>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="teacher-pin-input"
              className="mb-2 block text-sm font-medium text-slate-200"
            >
              Mã PIN
            </label>
            <div className="relative flex items-center">
              <Lock className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
              <input
                id="teacher-pin-input"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="current-password"
                autoFocus
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Nhập mã PIN"
                aria-invalid={Boolean(errorMsg)}
                aria-describedby={errorMsg ? 'teacher-pin-error' : undefined}
                className="min-h-11 w-full rounded-lg border border-slate-700 bg-slate-900/70 py-2 pr-11 pl-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
                aria-label={showPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
                className="absolute right-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:text-slate-100"
              >
                {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <p id="teacher-pin-error" role="alert" className="flex items-start gap-2 text-sm text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="min-h-11 w-full cursor-pointer rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-wait disabled:opacity-70"
          >
            {isSubmitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </button>
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400">
          <Link href="/" className="inline-flex items-center gap-1.5 hover:text-slate-100">
            <ArrowLeft className="h-4 w-4" />
            Quay lại game
          </Link>
          <Link href="/leaderboard" className="inline-flex items-center gap-1.5 hover:text-slate-100">
            <Trophy className="h-4 w-4" />
            Bảng xếp hạng
          </Link>
        </div>
      </div>
    </main>
  );
}
