'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, QrCode } from 'lucide-react';
import { ModalShell } from '@/components/layout/ModalShell';
import { PixelButton, PixelInput } from '@/components/pixel/PixelFrame';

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
  const joinUrl = isOpen && typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <ModalShell
      open={isOpen}
      onClose={onClose}
      size="sm"
      title="Mã QR Vào Vương Quốc"
      eyebrow={
        <span className="block text-[13px] leading-[1.35]">{sessionName}</span>
      }
      icon={<QrCode className="size-5 text-[#fcd34d]" aria-hidden="true" />}
      closeLabel="Đóng hộp thoại mã QR"
      footer={<JoinLink joinUrl={joinUrl} />}
    >
      <ClassroomQrCode joinUrl={joinUrl} />
    </ModalShell>
  );
}

function ClassroomQrCode({ joinUrl }: { joinUrl: string }) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState(false);

  useEffect(() => {
    if (!joinUrl) return;
    let cancelled = false;
    QRCode.toDataURL(joinUrl, {
      width: 448,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#2d190b', light: '#ffffff' },
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setQrError(false);
          setQrDataUrl(dataUrl);
        }
      })
      .catch(() => {
        if (!cancelled) setQrError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [joinUrl]);

  return (
    <div className="mx-auto flex aspect-square w-[min(16rem,40dvh,100%)] items-center justify-center rounded-[2px] border-4 border-[#2b1708] bg-white p-3 text-center text-sm leading-[1.35] font-bold shadow-[inset_3px_3px_0_#d4b483,0_3px_0_#78472a]">
      {qrDataUrl ? (
        <img
          src={qrDataUrl}
          alt="Quét mã QR để vào lớp"
          className="h-full w-full [image-rendering:pixelated]"
        />
      ) : qrError ? (
        <p role="alert" className="text-[#9f1239]">
          Không thể tạo mã QR lúc này. Vui lòng dùng đường dẫn bên dưới.
        </p>
      ) : (
        <p role="status">Đang khắc ấn mã QR…</p>
      )}
    </div>
  );
}

function JoinLink({ joinUrl }: { joinUrl: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'manual'>('idle');

  useEffect(() => {
    if (copyStatus !== 'copied') return;
    const timer = window.setTimeout(() => setCopyStatus('idle'), 2200);
    return () => window.clearTimeout(timer);
  }, [copyStatus]);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(joinUrl);
    } catch {
      const input = inputRef.current;
      if (!input) return;
      input.focus();
      input.select();
      try {
        if (!document.execCommand('copy')) {
          setCopyStatus('manual');
          return;
        }
      } catch {
        setCopyStatus('manual');
        return;
      }
    }
    setCopyStatus('copied');
  }

  const copied = copyStatus === 'copied';
  return (
    <div className="text-sm leading-[1.35] font-bold text-[#2d190b]">
      <label htmlFor="classroom-join-url">Đường dẫn vào vương quốc</label>
      <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <PixelInput
          ref={inputRef}
          id="classroom-join-url"
          aria-label="Đường dẫn vào vương quốc"
          readOnly
          value={joinUrl}
          onFocus={(event) => event.currentTarget.select()}
          className="min-w-0 leading-[1.35]!"
        />
        <PixelButton
          variant="gold"
          size="sm"
          className="min-h-11 min-w-28"
          onClick={handleCopyLink}
          aria-live="polite"
        >
          {copied ? (
            <Check className="size-4" aria-hidden="true" />
          ) : (
            <Copy className="size-4" aria-hidden="true" />
          )}
          {copied ? 'Đã chép' : 'Sao chép'}
        </PixelButton>
      </div>
      {copyStatus === 'manual' && (
        <p role="status" className="mt-2 text-[#9f1239]">
          Hãy sao chép đường dẫn đã chọn.
        </p>
      )}
    </div>
  );
}
