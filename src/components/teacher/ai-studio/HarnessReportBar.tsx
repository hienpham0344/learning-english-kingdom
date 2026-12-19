'use client';

import React from 'react';
import { BookOpen, ShieldCheck, Undo2 } from 'lucide-react';
import {
  retrieveCurriculumContext,
  type CurriculumGroundingSummary,
} from '@/lib/curriculum';
import type { HarnessReport, StageDraft } from '@/types/ai-studio';

interface Props {
  draft: StageDraft;
  report: HarnessReport;
  busy: boolean;
  curriculumGrounding?: CurriculumGroundingSummary | null;
  onValidate: () => void;
  onUndo?: () => void;
}

export function HarnessReportBar({
  draft,
  report,
  busy,
  curriculumGrounding,
  onValidate,
  onUndo,
}: Props) {
  const { passedCount, totalChecks, autoRepairedCount, invalidCount } = report;
  const grounding = draft.brief.useCurriculumRag === false ? null :
    curriculumGrounding !== undefined
      ? curriculumGrounding
      : draft.curriculumGrounding ??
        (draft.brief.topic.trim().length >= 3
          ? retrieveCurriculumContext({
              topic: draft.brief.topic,
              rawNotes: draft.brief.rawNotes,
              knowledgeFocus: draft.brief.knowledgeFocus,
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
    <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full border border-stone-200 bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-700">
            Rev #{draft.revision}
          </span>
          <span
            className={`inline-flex max-w-full items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold wrap-anywhere ${
              draft.source === 'ai'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            {draft.source === 'ai'
              ? `AI THẬT: ${draft.resolvedProvider ?? '—'}/${draft.resolvedModel ?? '—'}`
              : 'DEMO OFFLINE — DỮ LIỆU MẪU'}
          </span>
          {draft.brief.materialName && (
            <span className="inline-block max-w-full rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700 wrap-anywhere">
              Giáo trình: {draft.brief.materialName}
            </span>
          )}
          {grounding &&
            grounding.matchedUnits.slice(0, 2).map((unit) => (
              <span
                key={unit.unitId}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800"
              >
                <BookOpen size={13} className="shrink-0 text-emerald-700" aria-hidden />
                SGK Global Success 6 · Unit {unit.unitNumber}: {unit.titleEn}
              </span>
            ))}
          {grounding && grounding.dbExampleCount > 0 && (
            <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
              Ngân hàng câu hỏi: +{grounding.dbExampleCount} mẫu
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {onUndo && (
            <button
              type="button"
              disabled={busy}
              onClick={onUndo}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm font-medium text-stone-700 transition hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Undo2 size={16} aria-hidden /> Hoàn tác (Undo)
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onValidate}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ShieldCheck size={16} aria-hidden /> Kiểm định lại
          </button>
        </div>
      </div>

      <div
        className="flex flex-wrap gap-x-5 gap-y-1.5 border-t border-stone-200 pt-3 text-xs sm:text-sm font-medium"
        role="status"
      >
        <span className="text-emerald-700">
          Hợp lệ/Đã kiểm · {passedCount + autoRepairedCount}/{totalChecks}
        </span>
        <span className="text-amber-700">Tự sửa · {autoRepairedCount}</span>
        <span className={invalidCount ? 'font-semibold text-rose-700' : 'text-stone-600'}>
          Lỗi cần sửa · {invalidCount}
        </span>
      </div>

      {grounding &&
        grounding.matchedUnits.length > 0 &&
        (grammarChips.length > 0 || vocabChips.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {grammarChips.slice(0, 2).map((grammar) => (
              <span
                key={grammar}
                className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50/80 px-2.5 py-0.5 text-[11px] font-medium text-sky-800"
              >
                Ngữ pháp: {grammar}
              </span>
            ))}
            {vocabChips.slice(0, 4).map((word) => (
              <span
                key={word}
                className="inline-flex items-center rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-[11px] font-medium text-stone-700"
              >
                {word}
              </span>
            ))}
          </div>
        )}

      {autoRepairedCount > 0 && (
        <p className="text-xs text-stone-500">
          Khi đang nhập, bản nháp giữ nguyên nội dung. Bấm “Kiểm định lại” để áp dụng các sửa đổi trước khi duyệt.
        </p>
      )}

      {report.warnings.length > 0 && (
        <div className="space-y-1 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2.5 text-xs font-medium text-rose-800">
          {report.warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      )}
    </div>
  );
}
