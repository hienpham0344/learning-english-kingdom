import React, { useEffect, useId, useRef, useState } from 'react';
import { Archive, ShieldCheck } from 'lucide-react';
import { CohortChips } from './ArchiveAndOpenClassCard';
import { buttonClass, textareaClass, type ArchiveAction } from './types';

interface ArchiveOverlayProps {
  titleId: string;
  children: React.ReactNode;
  onClose: () => void;
  busy: boolean;
  drawer?: boolean;
  covered?: boolean;
}

export function ArchiveOverlay({ titleId, children, onClose, busy, drawer, covered }: ArchiveOverlayProps) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, []);

  useEffect(() => {
    if (covered) return;
    function onKeyDown(event: KeyboardEvent) {
      if (!panel.current || event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!busy) onClose();
      }
      if (event.key !== 'Tab') return;
      const controls = Array.from(panel.current.querySelectorAll<HTMLElement>(
        'button:enabled, a[href], input:enabled, select:enabled, textarea:enabled, summary, [tabindex="0"]',
      )).filter(element => element.getClientRects().length);
      const first = controls[0];
      const last = controls[controls.length - 1];
      const focus = document.activeElement;
      if (!first || !controls.includes(focus as HTMLElement) || focus === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [covered, busy, onClose]);

  return (
    <div inert={covered}
      className={`fixed inset-0 z-50 flex bg-stone-950/45 backdrop-blur-[2px] ${drawer ? 'justify-end' : 'items-center justify-center p-4'}`}
      onClick={event => {
        if (!busy && !covered && event.target === event.currentTarget) onClose();
      }}>
      <div ref={panel} role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby={titleId}
        className={drawer
          ? 'h-full w-full max-w-4xl overflow-y-auto overscroll-contain border-l border-stone-200 bg-[#f6f5f0] font-sans text-stone-900 shadow-2xl outline-none motion-safe:transition-transform motion-safe:duration-200 starting:translate-x-full'
          : 'max-h-full w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 font-sans text-stone-900 shadow-xl outline-none sm:p-6'}>
        {children}
      </div>
    </div>
  );
}

interface ArchiveConfirmDialogsProps {
  action: ArchiveAction;
  activeSessionName: string;
  activePlayerCount: number;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string | null) => void;
}

const copy = {
  switch_and_archive: {
    title: 'Chuyển sang lớp tiếp theo',
    label: 'Ghi chú bàn giao / lý do',
    confirm: 'Lưu trữ & Mở lớp mới',
  },
  replay_from_zero: {
    title: 'Mở lượt thi mới từ 0',
    label: 'Ghi chú lượt thi',
    confirm: 'Lưu trữ & Thi đấu lượt mới',
  },
  reactivate_session: {
    title: 'Kích hoạt lại lớp học',
    label: 'Lý do kích hoạt lại',
    confirm: 'Xác nhận kích hoạt lại',
  },
};

export function ArchiveConfirmDialogs({
  action, activeSessionName, activePlayerCount, busy, onClose, onConfirm,
}: ArchiveConfirmDialogsProps) {
  const titleId = useId();
  const [reason, setReason] = useState('');
  const { title, label, confirm } = copy[action.mode];
  return (
    <ArchiveOverlay titleId={titleId} onClose={onClose} busy={busy}>
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        if (!busy) onConfirm(reason.trim() || null);
      }}>
        <div className="border-b border-stone-100 pb-3">
          <p className="text-xs font-medium text-stone-500">Xác nhận chuyển phiên</p>
          <h2 id={titleId} className="mt-0.5 font-sans text-xl font-bold tracking-[-0.015em] text-stone-900">{title}</h2>
        </div>

        <ol className="space-y-2.5 wrap-anywhere text-sm leading-relaxed">
          <li className="flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50/80 p-3.5">
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-600">
              <Archive size={13} aria-hidden="true" />
            </span>
            <p className="min-w-0 text-stone-700">
              Lưu vào Kho Lưu Trữ (Chỉ đọc): <strong className="font-semibold text-stone-900">“{activeSessionName}”</strong> ({activePlayerCount} học sinh)
            </p>
          </li>
          <li className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-emerald-950">
            <span aria-hidden="true" className="mt-1.5 flex size-4 shrink-0 items-center justify-center">
              <span className="size-2 rounded-full bg-emerald-600 ring-4 ring-emerald-500/15" />
            </span>
            <div className="min-w-0 space-y-1">
              {action.mode === 'switch_and_archive' && (
                <>
                  <p>Mở lớp mới: <strong className="font-semibold">“{action.profile.name}”</strong></p>
                  <CohortChips profile={action.profile} />
                </>
              )}
              {action.mode === 'replay_from_zero' && (
                <p>Lượt thi hiện tại được lưu thành hồ sơ chỉ đọc. Lượt thi mới bắt đầu từ 0 điểm, giữ nguyên tên lớp, khối, học kỳ, năm học và ghi chú.</p>
              )}
              {action.mode === 'reactivate_session' && (
                <p>Sau khi lưu lớp hiện tại, “{action.target.name}” sẽ mở lại để học sinh tiếp tục thi với điểm số đã lưu.</p>
              )}
            </div>
          </li>
        </ol>

        <p className="flex items-start gap-2.5 rounded-xl border border-stone-200/80 bg-stone-50/50 p-3 text-xs leading-relaxed text-stone-600">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-700" />
          <span>Toàn bộ điểm số và lịch sử vượt ải của học sinh được lưu giữ nguyên vẹn trong Kho Lưu Trữ, không xóa bất kỳ dữ liệu nào.</span>
        </p>

        <label className="grid gap-1.5 text-xs font-medium text-stone-700">
          <span>{label} <span className="font-normal text-stone-400">(không bắt buộc)</span></span>
          <textarea className={textareaClass} maxLength={300} rows={2} value={reason} disabled={busy}
            onChange={event => setReason(event.target.value)}
            placeholder={action.mode === 'replay_from_zero' ? 'Lượt thi mới từ 0' : undefined} />
        </label>

        <div className="flex flex-wrap justify-end gap-2 border-t border-stone-100 pt-3">
          <button className={buttonClass} type="button" disabled={busy} onClick={onClose}>Hủy</button>
          <button className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-stone-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={busy}>
            {busy ? 'Đang lưu…' : confirm}
          </button>
        </div>
      </form>
    </ArchiveOverlay>
  );
}
