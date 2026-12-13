'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, QrCode, X } from 'lucide-react';
import { BrassCornerPins } from '@/components/pixel/PixelFrame';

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
        dark: '#2d190b',
        light: '#fffdf7',
      },
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setQrDataUrl(dataUrl);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrError(
            'Không thể tạo mã QR lúc này. Vui lòng dùng đường dẫn bên dưới.',
          );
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#120b1d]/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="classroom-qr-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-scroll-rise flex max-h-full w-full max-w-md flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Carved Oak Header Banner */}
        <div className="rpg-wood relative z-20 mx-auto -mb-3 flex w-[92%] items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
          <BrassCornerPins />
          <div className="min-w-0">
            <h2
              id="classroom-qr-modal-title"
              className="flex items-center gap-2 text-base font-extrabold text-[#fffbeb] sm:text-lg"
            >
              <QrCode className="h-5 w-5 shrink-0 text-[#fcd34d]" strokeWidth={2.3} />
              <span>Chiếu chỉ QR vào lớp</span>
            </h2>
            <p className="truncate text-xs font-bold text-[#fcd34d]">
              Ca học: {sessionName}
            </p>
          </div>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label="Đóng hộp thoại mã QR"
            className="rpg-btn-wood flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl"
          >
            <X className="h-4 w-4 text-[#fdf3df]" strokeWidth={2.4} />
          </button>
        </div>

        {/* Warm Cream Parchment Scroll Body */}
        <div className="rpg-parchment overflow-y-auto rounded-2xl px-5 pt-6 pb-5 text-[#2d190b]">
          <BrassCornerPins />

          <div className="mx-auto my-3 flex aspect-square w-full max-w-[330px] items-center justify-center rounded-2xl border-2 border-[#cbb084] bg-[#fffdf7] p-4 text-center text-sm font-bold text-[#6b4c30] shadow-[inset_0_2px_4px_rgba(74,42,18,0.12),0_3px_0_#b59668]">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Quét mã QR để vào lớp"
                className="h-auto w-full [image-rendering:pixelated]"
              />
            ) : qrError ? (
              <p role="alert" className="text-[#9f1239]">
                {qrError}
              </p>
            ) : (
              <p role="status">Đang khắc ấn mã QR…</p>
            )}
          </div>

          <label
            htmlFor="classroom-join-url"
            className="mt-3 mb-1.5 block text-xs font-extrabold text-[#2d190b] sm:text-sm"
          >
            Đường dẫn vào vương quốc
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="classroom-join-url"
              type="text"
              readOnly
              value={joinUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="h-10 min-w-0 flex-1 rounded-xl border-2 border-[#cbb084] bg-[#fffaf0] px-3 text-sm font-bold text-[#2d190b] shadow-[inset_0_2px_4px_rgba(74,42,18,0.12)] focus:border-[#d97706] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopyLink}
              aria-live="polite"
              className="rpg-btn-gold inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold"
            >
              {copied ? (
                <Check className="h-4 w-4" strokeWidth={2.4} />
              ) : (
                <Copy className="h-4 w-4" strokeWidth={2.3} />
              )}
              <span>{copied ? 'Đã sao chép' : 'Sao chép'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
