'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, QrCode, X } from 'lucide-react';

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
        light: '#ffffff',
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="classroom-qr-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-full w-full max-w-md overflow-y-auto rounded-xl border border-slate-800 bg-[#141b2b] p-6 text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="classroom-qr-modal-title"
              className="flex items-center gap-2 font-sans text-lg font-semibold"
            >
              <QrCode className="h-[18px] w-[18px] shrink-0 text-amber-300" />
              Mã QR lớp học
            </h2>
            <p className="mt-1 text-sm break-words text-slate-400">Ca học: {sessionName}</p>
          </div>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label="Đóng hộp thoại mã QR"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="mx-auto my-6 flex aspect-square w-full max-w-[372px] items-center justify-center rounded-lg bg-white p-4 text-center text-sm text-slate-700">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Quét mã QR để vào lớp"
              className="h-auto w-full [image-rendering:pixelated]"
            />
          ) : qrError ? (
            <p role="alert">{qrError}</p>
          ) : (
            <p role="status">Đang tạo mã QR…</p>
          )}
        </div>

        <label htmlFor="classroom-join-url" className="mb-2 block text-sm font-medium text-slate-300">
          Đường dẫn vào lớp
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="classroom-join-url"
            type="text"
            readOnly
            value={joinUrl}
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleCopyLink}
            aria-live="polite"
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Đã sao chép' : 'Sao chép'}
          </button>
        </div>
      </div>
    </div>
  );
}
