'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, Lock, Swords, Trophy } from 'lucide-react';
import {
  KINGDOM_TITLE,
  NPC_TEACHER_SPRITE,
  SCHOOL_NAME,
} from '@/lib/constants';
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
      setErrorMsg('Vui lòng nhập mã PIN Giáo Viên để mở cổng quản trị.');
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
          'Mã PIN chưa chính xác. Thầy cô vui lòng kiểm tra lại!',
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
    <div
      className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-[#0f172a] via-[#161838] to-[#1e1b4b] px-4 py-10 text-slate-100"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 15%, rgba(251, 191, 36, 0.14), transparent 55%), linear-gradient(180deg, #0f172a 0%, #1e1b4b 100%)',
      }}
    >
      <div className="w-full max-w-md border-4 border-amber-400 bg-[#141c36]/95 p-6 shadow-[0_10px_0_0_#78350f,0_20px_50px_rgba(0,0,0,0.75)] sm:p-7">
        {/* NPC Cô Giáo Welcome Header */}
        <div className="flex flex-col items-center text-center">
          <div className="h-24 w-24 border-4 border-amber-300 bg-[#0b1022] p-2 shadow-[0_4px_0_0_#92400e]">
            <img
              src={NPC_TEACHER_SPRITE}
              alt="NPC Cô Giáo Dẫn Đường"
              className="h-full w-full object-contain [image-rendering:pixelated]"
            />
          </div>

          <span className="mt-3 border-2 border-amber-400/70 bg-amber-500/15 px-2.5 py-0.5 font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase">
            🏰 {SCHOOL_NAME}
          </span>

          <h1 className="mt-2 font-[family-name:var(--font-heading)] text-2xl font-bold text-amber-200">
            👩‍🏫 Cổng Giáo Viên — {KINGDOM_TITLE}
          </h1>

          {/* 16-bit RPG Dialogue Speech Box */}
          <div className="mt-3 w-full border-2 border-[#b45309] bg-[#1e1510]/90 p-3 text-left text-sm leading-relaxed text-amber-100 shadow-[inset_0_0_0_2px_rgba(251,191,36,0.2)]">
            &ldquo;Xin chào Thầy/Cô! Hãy nhập <strong>Mã PIN Giáo Viên</strong>{' '}
            để mở Bàn Pháp Thuật tạo đề AI, nạp câu hỏi từ Word/Excel và điều
            phối Bảng Phong Thần cho lớp nhé!&rdquo;
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="teacher-pin-input"
              className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
            >
              Mã PIN Giáo Viên
            </label>
            <div className="relative flex items-center">
              <Lock className="pointer-events-none absolute left-3.5 h-4 w-4 text-amber-300/80" />
              <input
                id="teacher-pin-input"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="current-password"
                autoFocus
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Nhập mã PIN quản trị..."
                className="min-h-[48px] w-full border-2 border-indigo-400/70 bg-slate-950 py-2.5 pr-12 pl-10 font-[family-name:var(--font-heading)] text-lg font-bold tracking-widest text-amber-100 placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
                aria-label={showPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
                className="absolute right-2.5 flex h-9 w-9 cursor-pointer items-center justify-center text-slate-400 hover:text-amber-300"
              >
                {showPin ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="border-2 border-rose-400 bg-rose-950/80 px-3.5 py-2.5 text-sm font-semibold text-rose-200"
            >
              ⚠️ {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 border-2 border-amber-200 bg-amber-400 px-4 py-2.5 font-[family-name:var(--font-heading)] text-base font-extrabold text-slate-950 shadow-[0_4px_0_0_#92400e] transition hover:bg-amber-300 active:translate-y-1 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>
              {isSubmitting ? 'Đang mở ấn pháp...' : '🔑 Mở Trang Giáo Viên'}
            </span>
          </button>
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t-2 border-indigo-900/80 pt-4 text-xs font-bold">
          <Link
            href="/"
            className="inline-flex min-h-[38px] items-center gap-1.5 border border-emerald-400/60 bg-emerald-950/50 px-3 py-1.5 text-emerald-200 transition hover:border-emerald-300"
          >
            <Swords className="h-3.5 w-3.5" />
            <span>⚔️ Về Đấu Trường</span>
          </Link>

          <Link
            href="/leaderboard"
            className="inline-flex min-h-[38px] items-center gap-1.5 border border-amber-400/60 bg-amber-950/40 px-3 py-1.5 text-amber-200 transition hover:border-amber-300"
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>🏆 Xem Bảng Phong Thần</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
