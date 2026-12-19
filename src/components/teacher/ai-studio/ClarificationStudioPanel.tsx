'use client';

import React from 'react';
import { BookOpen, Check, ScrollText } from 'lucide-react';
import {
  retrieveCurriculumContext,
  type CurriculumGroundingSummary,
} from '@/lib/curriculum';
import type { StudioState } from '@/lib/ai-studio/studio-state';
import type { ClarificationSlot } from '@/types/ai-studio';

interface Props {
  studio: StudioState;
  busy: boolean;
  curriculumGrounding?: CurriculumGroundingSummary | null;
  onAnswer: (slot: ClarificationSlot, value: string) => void;
  onBack: () => void;
  onConfirm: () => void;
}

export function ClarificationStudioPanel({
  studio,
  busy,
  curriculumGrounding,
  onAnswer,
  onBack,
  onConfirm,
}: Props) {
  const { brief, clarifications, answers, mode } = studio;
  const answered = clarifications.filter(({ slot }) => answers[slot]?.trim()).length;
  const grounding = brief.useCurriculumRag === false ? null :
    curriculumGrounding !== undefined
      ? curriculumGrounding
      : studio.curriculumGrounding ??
        (brief.topic.trim().length >= 3
          ? retrieveCurriculumContext({
              topic: brief.topic,
              rawNotes: brief.rawNotes,
              knowledgeFocus: brief.knowledgeFocus,
            }).grounding
          : null);
  const grammarChips = grounding
    ? grounding.matchedGrammarPoints.length > 0
      ? grounding.matchedGrammarPoints
      : Array.from(new Set(grounding.matchedUnits.flatMap((unit) => unit.matchedGrammarVis)))
    : [];
  const vocabChips = grounding
    ? grounding.matchedVocabulary.length > 0
      ? grounding.matchedVocabulary
      : Array.from(new Set(grounding.matchedUnits.flatMap((unit) => unit.sampleVocabulary)))
    : [];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base sm:text-lg font-semibold tracking-tight text-stone-900">
            <ScrollText size={18} className="text-stone-500" aria-hidden /> Làm rõ đề bài
          </h2>
          <span
            aria-live="polite"
            className="inline-flex items-center rounded-full border border-stone-200 bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-700"
          >
            Đã trả lời {answered}/{clarifications.length}
          </span>
        </div>
        <div className="space-y-1.5 rounded-xl border border-stone-200 bg-stone-50/70 p-4">
          <p className="whitespace-pre-line text-sm text-stone-800 wrap-anywhere">{brief.topic}</p>
          {brief.rawNotes && (
            <p className="line-clamp-3 whitespace-pre-line text-xs text-stone-600 wrap-anywhere">
              {brief.rawNotes}
            </p>
          )}
          <p className="text-xs font-medium text-stone-500">
            {brief.questionCount} câu · {mode === 'ai' ? 'Dùng AI' : 'Demo offline'}
          </p>
          {brief.useCurriculumRag === false && (
            <span className="inline-block max-w-full rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 wrap-anywhere">
              {brief.materialName
                ? `Nguồn: Giáo trình tự tải (${brief.materialName}) · Đã tắt RAG SGK`
                : 'Nguồn: Ghi chú tự soạn · Đã tắt RAG SGK'}
            </span>
          )}
          {grounding && grounding.matchedUnits.length > 0 && (
            <div className="mt-2.5 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-900">
                  <BookOpen size={14} className="shrink-0 text-emerald-700" aria-hidden />
                  Đối chiếu SGK:
                </span>
                {grounding.matchedUnits.map((unit) => (
                  <span
                    key={unit.unitId}
                    className="inline-flex items-center rounded-full border border-emerald-300/80 bg-white px-2.5 py-0.5 text-xs font-semibold text-emerald-900"
                  >
                    Unit {unit.unitNumber} · {unit.titleEn} ({unit.titleVi})
                  </span>
                ))}
                {grounding.dbExampleCount > 0 && (
                  <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
                    Ngân hàng câu hỏi: +{grounding.dbExampleCount} mẫu
                  </span>
                )}
              </div>
              {(grammarChips.length > 0 || vocabChips.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {grammarChips.slice(0, 3).map((grammar) => (
                    <span
                      key={grammar}
                      className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-800"
                    >
                      {grammar}
                    </span>
                  ))}
                  {vocabChips.slice(0, 6).map((word) => (
                    <span
                      key={word}
                      className="inline-flex items-center rounded-full border border-stone-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-stone-700"
                    >
                      {word}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {clarifications.map(({ id, slot, promptVi, reasonVi, suggestedChips, allowCustom }, i) => {
        const value = answers[slot] ?? '';
        const many = slot === 'preferredTypes';
        const choices = many ? value.split(',').map((s) => s.trim()).filter(Boolean) : [value];

        return (
          <div key={id} className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 shadow-xs">
            <fieldset disabled={busy} className="min-w-0 space-y-3">
              <legend className="text-sm sm:text-base font-semibold tracking-tight text-stone-900">
                {i + 1}. {promptVi}
              </legend>
              <p aria-live="polite" className="text-xs text-stone-500">
                {reasonVi} {many && 'Có thể chọn nhiều dạng.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {suggestedChips.map((chip) => {
                  const selected = choices.includes(chip);
                  return (
                    <button
                      key={chip}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        onAnswer(
                          slot,
                          many
                            ? (selected
                                ? choices.filter((v) => v !== chip)
                                : [...choices, chip]
                              ).join(', ')
                            : chip,
                        )
                      }
                      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/15 disabled:cursor-not-allowed disabled:opacity-50 ${
                        selected
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      {selected && <Check size={15} className="shrink-0" aria-hidden />} {chip}
                    </button>
                  );
                })}
              </div>
              {allowCustom && (
                <input
                  type="text"
                  maxLength={500}
                  aria-label={`Câu trả lời cho ${promptVi}`}
                  placeholder="Hoặc nhập câu trả lời khác…"
                  value={value}
                  onChange={(event) => onAnswer(slot, event.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10"
                />
              )}
            </fieldset>
          </div>
        );
      })}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={onBack}
          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm font-medium text-stone-700 transition hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/10 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Quay lại sửa đề bài
        </button>
        <button
          type="button"
          disabled={busy || answered !== clarifications.length}
          onClick={onConfirm}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? 'Đang tạo đề…' : 'Xác nhận & Tạo Bản Nháp'}
        </button>
      </div>
    </div>
  );
}
