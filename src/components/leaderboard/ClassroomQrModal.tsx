'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, QrCode, Sparkles, X } from 'lucide-react';
import { KINGDOM_TITLE, SCHOOL_NAME } from '@/lib/constants';

interface ClassroomQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionName: string;
}

export function ClassroomQrModal({
  isOpen,
  onClose,
  sessionName,
}: ClassroomQrModalProps) {
  const [joinUrl, setJoinUrl] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [qrError, setQrError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') {
      return;
    }

    const origin = window.location.origin;
    setJoinUrl(origin);
    setQrError(null);

    let cancelled = false;
    QRCode.toDataURL(origin, {
      width: 340,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#fffbeb',
      },
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setQrDataUrl(dataUrl);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrError('Không thể tạo mã QR lúc này. Vui lòng dùng đường dẫn bên dưới.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleCopyLink = async () => {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = joinUrl;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="classroom-qr-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg border-4 border-amber-400 bg-gradient-to-b from-[#1e1b4b] via-[#17203d] to-[#0f172a] p-6 text-slate-100 shadow-[0_8px_0_0_#78350f,0_20px_50px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pixel corner rivets */}
        <span className="pointer-events-none absolute top-2 left-2 h-2.5 w-2.5 bg-amber-300" />
        <span className="pointer-events-none absolute top-2 right-2 h-2.5 w-2.5 bg-amber-300" />
        <span className="pointer-events-none absolute bottom-2 left-2 h-2.5 w-2.5 bg-amber-300" />
        <span className="pointer-events-none absolute right-2 bottom-2 h-2.5 w-2.5 bg-amber-300" />

        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 border-2 border-amber-400/70 bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold tracking-wider text-amber-300 uppercase">
              <QrCode className="h-3.5 w-3.5" />
              <span>Cổng Triệu Hồi Hiệp Sĩ Lớp 6</span>
            </div>
            <h2
              id="classroom-qr-modal-title"
              className="mt-2 font-[family-name:var(--font-heading)] text-2xl font-bold text-amber-200"
            >
              📱 Mã QR Vào Chơi — {KINGDOM_TITLE}
            </h2>
            <p className="mt-0.5 text-sm text-slate-300">
              {SCHOOL_NAME} • Ca học:{' '}
              <span className="font-bold text-amber-300">{sessionName}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại mã QR"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center border-2 border-slate-500 bg-slate-800 text-slate-200 shadow-[0_3px_0_0_#0f172a] transition hover:border-amber-400 hover:text-amber-300 active:translate-y-0.5"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Crisp QR Projection Frame */}
        <div className="mx-auto flex flex-col items-center border-4 border-[#b45309] bg-[#fffbeb] p-4 shadow-[inset_0_0_0_4px_#fde68a,0_6px_0_0_#451a03]">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Mã QR tham gia ${KINGDOM_TITLE}`}
              className="h-64 w-64 sm:h-72 sm:w-72 [image-rendering:pixelated]"
            />
          ) : qrError ? (
            <div className="flex h-64 w-64 items-center justify-center p-4 text-center text-sm font-semibold text-rose-800">
              {qrError}
            </div>
          ) : (
            <div className="flex h-64 w-64 items-center justify-center font-[family-name:var(--font-heading)] text-base font-bold text-amber-900">
              Đang khắc ấn mã QR Hoàng Gia...
            </div>
          )}
          <span className="mt-2 font-[family-name:var(--font-heading)] text-sm font-bold tracking-wide text-amber-950 uppercase">
            Quét camera điện thoại / máy tính bảng để vào ngay!
          </span>
        </div>

        {/* Copyable Classroom Link */}
        <div className="mt-5">
          <label
            htmlFor="classroom-join-url"
            className="mb-1.5 block text-xs font-bold tracking-wider text-amber-300 uppercase"
          >
            Đường dẫn vào trực tiếp trên trình duyệt:
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="classroom-join-url"
              type="text"
              readOnly
              value={joinUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="min-h-[44px] flex-1 border-2 border-indigo-400/60 bg-slate-950/90 px-3 py-2 font-mono text-sm font-semibold text-amber-100 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 border-2 border-amber-300 bg-amber-500 px-4 py-2 font-[family-name:var(--font-heading)] text-sm font-bold text-slate-950 shadow-[0_4px_0_0_#92400e] transition hover:bg-amber-400 active:translate-y-1"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Đã sao chép!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Sao chép link</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Quick 3-step student instructions */}
        <div className="mt-4 border-2 border-indigo-500/40 bg-indigo-950/60 p-3 text-sm text-indigo-100">
          <div className="flex items-center gap-1.5 font-[family-name:var(--font-heading)] font-bold text-amber-300">
            <Sparkles className="h-4 w-4" />
            <span>3 bước tham chiến siêu tốc (Không cần mật khẩu):</span>
          </div>
          <ol className="mt-1.5 grid gap-1 text-xs text-slate-200 sm:grid-cols-3 sm:gap-2">
            <li>1️⃣ Quét mã QR hoặc mở link</li>
            <li>2️⃣ Nhập tên &amp; chọn Hiệp Sĩ</li>
            <li>3️⃣ Phá ải giành ngôi 👑 Quốc Vương!</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
