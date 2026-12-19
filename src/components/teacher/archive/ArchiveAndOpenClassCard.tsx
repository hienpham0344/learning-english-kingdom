import React, { useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import {
  buttonClass, fieldClass, primaryClass, selectClass, SEMESTERS, textareaClass,
  type ClassroomCohortInput, type ClassroomProfile, type SaveProfile,
} from './types';

const presets = [
  'Lớp 6A1 · Tiết Tiếng Anh',
  'Lớp 6A2 · Tiết Tiếng Anh',
  'Lớp 6A3 · Tiết Tiếng Anh',
  'Ôn tập Giữa kỳ Khối 6',
];
const grades = ['Khối 6', 'Khối 7', 'Khối 8', 'Khối 9', 'Khác'];

export function newClassProfile(now = new Date()): ClassroomProfile {
  const parts = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', month: 'numeric', year: 'numeric',
  }).formatToParts(now);
  const month = Number(parts.find(part => part.type === 'month')?.value);
  const year = Number(parts.find(part => part.type === 'year')?.value);
  const start = month >= 9 ? year : year - 1;
  return {
    name: '',
    gradeLabel: grades[0],
    schoolYear: `${start}-${start + 1}`,
    semester: month >= 9 ? SEMESTERS[0] : month <= 5 ? SEMESTERS[1] : SEMESTERS[2],
    notes: null,
  };
}

export function CohortChips({ profile }: { profile: ClassroomCohortInput }) {
  const tags = [profile.gradeLabel, profile.semester, profile.schoolYear].filter(Boolean);
  if (!tags.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
      {tags.map((tag, index) => (
        <React.Fragment key={`${tag}-${index}`}>
          {index > 0 && <span aria-hidden="true" className="text-stone-300">·</span>}
          <span className="wrap-anywhere font-medium text-stone-600">{tag}</span>
        </React.Fragment>
      ))}
    </div>
  );
}

function ProfileFields({ value, onChange, creating = false }: {
  value: ClassroomProfile;
  onChange: (value: ClassroomProfile) => void;
  creating?: boolean;
}) {
  function selectField(key: 'gradeLabel' | 'semester', label: string, values: string[]) {
    const current = value[key] ?? '';
    return (
      <label className="grid min-w-0 gap-1.5">
        <span className="text-xs font-medium text-stone-700">{label}</span>
        <div className="relative">
          <select className={selectClass} value={current}
            onChange={event => onChange({ ...value, [key]: event.target.value || null })}>
            {!creating && <option value="">Chưa chọn</option>}
            {current && !values.includes(current) && <option>{current}</option>}
            {values.map(option => <option key={option}>{option}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-stone-400" />
        </div>
      </label>
    );
  }

  return (
    <div className="space-y-3.5 text-xs">
      <label className="grid gap-1.5">
        <span className="font-medium text-stone-700">{creating ? 'Tên lớp / tiết học mới' : 'Tên lớp'}</span>
        <input className={fieldClass} required maxLength={80} value={value.name}
          placeholder="Ví dụ: Lớp 6A1 · Tiết Tiếng Anh"
          onChange={event => onChange({ ...value, name: event.target.value })} />
      </label>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {selectField('gradeLabel', 'Khối', grades)}
        <label className="grid min-w-0 gap-1.5">
          <span className="font-medium text-stone-700">Năm học</span>
          <input className={fieldClass} maxLength={24} placeholder="2026-2027" value={value.schoolYear ?? ''}
            onChange={event => onChange({ ...value, schoolYear: event.target.value })} />
        </label>
        {selectField('semester', 'Học kỳ', SEMESTERS)}
      </div>
      {creating ? (
        <details className="group">
          <summary className="cursor-pointer select-none text-xs font-medium text-stone-500 transition-colors hover:text-stone-800">
            + Ghi chú hồ sơ (không bắt buộc)
          </summary>
          <textarea className={`${textareaClass} mt-2`} rows={2} aria-label="Ghi chú hồ sơ"
            maxLength={500} placeholder="Kiểm tra 15p Unit 1–2" value={value.notes ?? ''}
            onChange={event => onChange({ ...value, notes: event.target.value })} />
        </details>
      ) : (
        <label className="grid gap-1.5">
          <span className="font-medium text-stone-700">Ghi chú hồ sơ</span>
          <textarea className={textareaClass} rows={2} aria-label="Ghi chú hồ sơ"
            maxLength={500} placeholder="Kiểm tra 15p Unit 1–2" value={value.notes ?? ''}
            onChange={event => onChange({ ...value, notes: event.target.value })} />
        </label>
      )}
    </div>
  );
}

function trimmedProfile(value: ClassroomProfile): ClassroomProfile {
  return {
    name: value.name.trim(),
    gradeLabel: value.gradeLabel?.trim() || null,
    semester: value.semester?.trim() || null,
    schoolYear: value.schoolYear?.trim() || null,
    notes: value.notes?.trim() || null,
  };
}

export function SessionMetadataEditor({ profile, busy, onSave, onClose }: {
  profile: ClassroomProfile;
  busy: boolean;
  onSave: SaveProfile;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(profile);
  return (
    <form className="rounded-xl border border-stone-200 bg-stone-50/80 p-4" onSubmit={async event => {
      event.preventDefault();
      if (!busy && draft.name.trim() && await onSave(trimmedProfile(draft))) onClose();
    }}>
      <fieldset disabled={busy} className="min-w-0 space-y-3.5">
        <ProfileFields value={draft} onChange={setDraft} />
        <div className="flex justify-end gap-2 border-t border-stone-200/80 pt-3">
          <button type="button" className={buttonClass} onClick={onClose}>Hủy</button>
          <button className="inline-flex h-8 cursor-pointer items-center justify-center rounded-lg bg-stone-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-400"
            disabled={!draft.name.trim()}>Lưu thông tin</button>
        </div>
      </fieldset>
    </form>
  );
}

export function ArchiveAndOpenClassCard({ busy, onRequest }: {
  busy: boolean;
  onRequest: (profile: ClassroomProfile) => void;
}) {
  const [draft, setDraft] = useState(newClassProfile);
  return (
    <section className="min-w-0 space-y-4 rounded-2xl border border-stone-200/90 bg-white p-5 font-sans shadow-[0_1px_3px_rgba(28,25,23,0.04)] sm:p-6 lg:col-span-5">
      <div className="border-b border-stone-100 pb-3.5">
        <p className="text-xs font-medium text-stone-500">Bàn giao tiết học</p>
        <h2 className="mt-0.5 font-sans text-lg font-bold tracking-[-0.015em] text-stone-900">
          Chuyển sang lớp tiếp theo
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-stone-500">
          Sổ điểm lớp hiện tại sẽ được niêm phong vào kho lưu trữ trước khi mở lớp mới.
        </p>
      </div>
      <form onSubmit={event => {
        event.preventDefault();
        if (!busy && draft.name.trim()) onRequest(trimmedProfile(draft));
      }}>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-stone-600">Mẫu tên nhanh</p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mẫu tên lớp">
              {presets.map(preset => (
                <button key={preset} type="button" aria-pressed={draft.name === preset}
                  className="cursor-pointer rounded-md border border-stone-200 bg-stone-50/70 px-2.5 py-1 text-left text-xs font-medium text-stone-600 transition-colors hover:border-stone-300 hover:bg-stone-100 hover:text-stone-900 aria-pressed:border-stone-900 aria-pressed:bg-stone-900 aria-pressed:text-white"
                  onClick={() => setDraft({ ...draft, name: preset, gradeLabel: draft.gradeLabel || 'Khối 6' })}>
                  {preset}
                </button>
              ))}
            </div>
          </div>
          <ProfileFields value={draft} onChange={setDraft} creating />
          <button disabled={!draft.name.trim()} className={`${primaryClass} w-full`}>
            Lưu trữ &amp; Mở lớp mới <ArrowRight size={15} aria-hidden="true" />
          </button>
        </fieldset>
      </form>
    </section>
  );
}
