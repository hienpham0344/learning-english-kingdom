'use client';

import React, { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCheck,
  Crown,
  FileText,
  KeyRound,
  ScrollText,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { getMonsterSpriteUrl, MONSTER_SPRITES } from '@/lib/constants';
import {
  GLOBAL_SUCCESS_6_UNITS,
  retrieveCurriculumContext,
  type CurriculumGroundingSummary,
  type CurriculumUnit,
} from '@/lib/curriculum';
import {
  editStudioDraft,
  initialStudio,
  publishBlockReason,
  receiveGeneration,
  receiveRefinement,
  recheckStudio,
  undoStudio,
  type StudioState,
} from '@/lib/ai-studio/studio-state';
import { validateBriefTopic } from '@/lib/ai-studio/topic-validation';
import type { ExtractedMaterialResult } from '@/server/ai/material-extractor';
import type {
  AiProviderPreflight,
  HarnessReport,
  StudioGenerateRequest,
  StudioGenerateResult,
  StudioMode,
  StudioPublishRequest,
  StudioPublishResponse,
  StudioRefineRequest,
  StudioRefineResult,
} from '@/types/ai-studio';
import type { MonsterSpriteId, StageSummary, TeacherSettingsPublic } from '@/types/kingdom';
import { checkQuestion } from '@/lib/ai-studio/harness';
import {
  getQuestionTypeLabelVi,
  KEY_SOURCE_LABELS,
  PREFLIGHT_LABELS,
  QUESTION_TYPES,
} from './types';
import { ClarificationStudioPanel } from './ai-studio/ClarificationStudioPanel';
import { CoAuthorChatPanel } from './ai-studio/CoAuthorChatPanel';
import { DraftQuestionEditorList, MetadataFields } from './ai-studio/DraftQuestionEditorList';
import { HarnessReportBar } from './ai-studio/HarnessReportBar';
import { QuestionStudentPreview } from './questions/QuestionStudentPreview';

const CARD_CLASS = 'rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 shadow-xs';
const SUB_BLOCK_CLASS = 'rounded-xl border border-stone-200 bg-stone-50/70 p-4';
const LABEL_CLASS = 'block space-y-1.5 text-xs sm:text-sm font-medium text-stone-700';
const CONTROL_CLASS =
  'w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 disabled:bg-stone-50 disabled:text-stone-500';
const PRIMARY_BTN_CLASS =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/20 disabled:cursor-not-allowed disabled:opacity-50';
const PUBLISH_BTN_CLASS =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/25 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BTN_CLASS =
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm font-medium text-stone-700 transition hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/10 disabled:cursor-not-allowed disabled:opacity-50';

function getPreflightBannerStyles(status?: AiProviderPreflight['status']) {
  if (status === 'ready') {
    return {
      banner: 'border-emerald-200 bg-emerald-50/70 text-emerald-950',
      badge: 'border border-emerald-200 bg-emerald-100/80 text-emerald-800',
    };
  }
  if (status === 'invalid_config') {
    return {
      banner: 'border-rose-200 bg-rose-50 text-rose-900',
      badge: 'border border-rose-200 bg-rose-100/80 text-rose-800',
    };
  }
  return {
    banner: 'border-amber-200 bg-amber-50/80 text-amber-950',
    badge: 'border border-amber-200 bg-amber-100/80 text-amber-900',
  };
}

type PresetCategory = 'hk1' | 'hk2' | 'grammar';
type PresetFilterTab = 'all' | PresetCategory;

interface Grade6Preset {
  id: string;
  category: PresetCategory;
  tagLabel: string;
  chipLabel: string;
  stageTitle: string;
  monsterName: string;
  monsterSprite: MonsterSpriteId;
  topic: string;
  rawNotes: string;
  description: string;
}

function resolveMonsterSprite(spriteId: string): MonsterSpriteId {
  return spriteId in MONSTER_SPRITES ? (spriteId as MonsterSpriteId) : 'chalk-golem';
}

function buildUnitPreset(unit: CurriculumUnit): Grade6Preset {
  const vocabSample = unit.vocabulary
    .slice(0, 5)
    .map((item) => item.word)
    .join(', ');
  const grammarSummary = unit.grammarPoints.map((point) => point.nameVi).join('; ');
  const vocabNotes = unit.vocabulary
    .slice(0, 7)
    .map((item) => `${item.word} - ${item.meaningVi}`);
  const grammarNotes = unit.grammarPoints.map(
    (point) => `Trọng tâm ngữ pháp: ${point.nameVi} (${point.formula})`,
  );

  return {
    id: unit.id,
    category: unit.semester === 1 ? 'hk1' : 'hk2',
    tagLabel: `HK${unit.semester}`,
    chipLabel: `Unit ${unit.unitNumber} · ${unit.titleEn}`,
    stageTitle: unit.bossSuggestion.stageTitleVi,
    monsterName: unit.bossSuggestion.bossName,
    monsterSprite: resolveMonsterSprite(unit.bossSuggestion.bossSprite),
    topic: `Unit ${unit.unitNumber}: ${unit.titleEn} (${unit.titleVi} — Tiếng Anh 6 Global Success): tổng hợp từ vựng (${vocabSample}) và ngữ pháp (${grammarSummary}).`,
    rawNotes: [...vocabNotes, ...grammarNotes].join('\n'),
    description: unit.bossSuggestion.descriptionVi || `${unit.titleVi} · ${grammarSummary}`,
  };
}

const GRAMMAR_REVIEW_PRESETS: Grade6Preset[] = [
  {
    id: 'grammar-present-simple',
    category: 'grammar',
    tagLabel: 'Ngữ pháp',
    chipLabel: 'Ôn tập · Hiện tại đơn',
    stageTitle: 'Chuyên đề: Thì Hiện Tại Đơn',
    monsterName: 'Rồng Ngữ Pháp Hiện Tại Đơn',
    monsterSprite: 'present-simple-dragon',
    topic:
      'Ôn tập chuyên sâu Thì Hiện Tại Đơn (Present Simple) lớp 6: chia to be (am/is/are), động từ thường thêm -s/-es, trợ động từ do/does và trạng từ tần suất (always, usually, often, never).',
    rawNotes: [
      'always - luôn luôn',
      'usually - thường xuyên',
      'often - thường',
      'sometimes - thỉnh thoảng',
      'never - không bao giờ',
      'every day - mỗi ngày',
      'do homework - làm bài tập về nhà',
      'Trọng tâm ngữ pháp: Thì hiện tại đơn (S + V(s/es); Do/Does + S + V?)',
    ].join('\n'),
    description: 'Chuyên đề củng cố Present Simple và trạng từ chỉ tần suất.',
  },
  {
    id: 'grammar-present-continuous',
    category: 'grammar',
    tagLabel: 'Ngữ pháp',
    chipLabel: 'Ôn tập · Hiện tại tiếp diễn',
    stageTitle: 'Chuyên đề: Hiện Tại Tiếp Diễn',
    monsterName: 'Phù Thủy Đang Hành Động',
    monsterSprite: 'present-continuous-wizard',
    topic:
      'Ôn tập chuyên sâu Hiện Tại Tiếp Diễn (Present Continuous) và phân biệt với Hiện Tại Đơn lớp 6: dấu hiệu now, at the moment, Look!, Listen! và quy tắc thêm đuôi -ing.',
    rawNotes: [
      'at the moment - ngay lúc này',
      'right now - ngay bây giờ',
      'wear a uniform - mặc đồng phục',
      'study English - học tiếng Anh',
      'draw a picture - vẽ bức tranh',
      'play football - chơi bóng đá',
      'Trọng tâm ngữ pháp: Thì hiện tại tiếp diễn (S + am/is/are + V-ing)',
    ].join('\n'),
    description: 'Phân biệt Present Continuous với Present Simple trong ngữ cảnh.',
  },
];

const GRADE_6_PRESETS: Grade6Preset[] = [
  ...GLOBAL_SUCCESS_6_UNITS.map(buildUnitPreset),
  ...GRAMMAR_REVIEW_PRESETS,
];

interface Props {
  studio: StudioState;
  setStudio: Dispatch<SetStateAction<StudioState>>;
  settings: TeacherSettingsPublic | null;
  onStageCreated: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onOpenStageLibrary?: () => void;
  onOpenAiSettings?: () => void;
}

type Action =
  | { kind: 'extract-material'; file: File }
  | { kind: 'draft'; mode: StudioMode }
  | { kind: 'refine'; content: string }
  | { kind: 'publish' };
type Failure = { action: Action; message: string; code?: string };
type ApiError = { error?: string; code?: string; harnessReport?: HarnessReport };

function BriefForm({
  studio,
  update,
  busy,
  uploadMaterial,
  materialTruncated,
  generate,
  liveGrounding,
}: {
  studio: StudioState;
  update: (patch: Partial<StudioState>) => void;
  busy: Action['kind'] | null;
  uploadMaterial: (file: File) => void;
  materialTruncated: boolean;
  generate: (mode: StudioMode) => void;
  liveGrounding: CurriculumGroundingSummary | null;
}) {
  const { brief, metadata } = studio;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadingMaterial = busy === 'extract-material';
  function handleMaterialUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file && !busy) uploadMaterial(file);
  }
  const [presetFilter, setPresetFilter] = useState<PresetFilterTab>('all');
  const filteredPresets = useMemo(
    () =>
      presetFilter === 'all'
        ? GRADE_6_PRESETS
        : GRADE_6_PRESETS.filter((preset) => preset.category === presetFilter),
    [presetFilter],
  );
  const liveGrammarChips = useMemo(() => {
    if (!liveGrounding) return [];
    return liveGrounding.matchedGrammarPoints.length > 0
      ? liveGrounding.matchedGrammarPoints
      : Array.from(new Set(liveGrounding.matchedUnits.flatMap((unit) => unit.matchedGrammarVis)));
  }, [liveGrounding]);
  const liveVocabChips = useMemo(() => {
    if (!liveGrounding) return [];
    return liveGrounding.matchedVocabulary.length > 0
      ? liveGrounding.matchedVocabulary
      : Array.from(new Set(liveGrounding.matchedUnits.flatMap((unit) => unit.sampleVocabulary)));
  }, [liveGrounding]);
  const setBrief = (patch: Partial<typeof brief>) =>
    update({
      brief: {
        ...brief,
        ...patch,
        typeCounts: undefined,
        ...(('rawNotes' in patch || 'topic' in patch) && { allowVocabularyExpansion: undefined }),
        ...('difficultyLevel' in patch && { proficiency: undefined }),
      },
      clarifications: [],
      answers: {},
    });
  const preferred = brief.preferredTypes ?? [];
  const useRag = brief.useCurriculumRag !== false;

  return (
    <fieldset disabled={!!busy} className="grid min-w-0 items-start gap-6 lg:grid-cols-12">
      <div className={`min-w-0 space-y-4 lg:col-span-8 ${CARD_CLASS}`}>
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700">
            <ScrollText size={18} aria-hidden />
          </span>
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-semibold tracking-tight text-stone-900">
              Soạn ải tiếng Anh
            </h2>
            <p className="text-xs text-stone-500">
              Chọn nguồn kiến thức, nhập chủ đề hoặc tải giáo trình để tạo đề duyệt ngay.
            </p>
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Nguồn kiến thức tạo đề"
          className="grid grid-cols-2 gap-1 rounded-xl border border-stone-200/80 bg-stone-100/80 p-1"
        >
          {[
            { value: true, label: 'SGK Global Success 6', Icon: BookOpen },
            { value: false, label: 'Giáo trình riêng', Icon: FileText },
          ].map(({ value, label, Icon }) => {
            const selected = useRag === value;
            return (
              <button
                key={String(value)}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setBrief({ useCurriculumRag: value, allowVocabularyExpansion: undefined })}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:text-sm transition ${
                  selected
                    ? 'bg-white font-semibold text-stone-900 shadow-xs'
                    : 'font-medium text-stone-600 hover:text-stone-900'
                }`}
              >
                <Icon size={14} className="shrink-0" aria-hidden />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

        <label htmlFor="studio-topic" className={LABEL_CLASS}>
          <span>Chủ đề bài học</span>
          <textarea
            id="studio-topic"
            maxLength={4000}
            rows={2}
            value={brief.topic}
            placeholder={
              useRag
                ? 'Ví dụ: Unit 10 – Nhà tương lai, hoặc Thì quá khứ đơn…'
                : 'Ví dụ: Ôn tập chương 3 (tự điền khi tải tệp giáo trình)'
            }
            onChange={(e) => setBrief({ topic: e.target.value })}
            className={`${CONTROL_CLASS} resize-y`}
          />
        </label>

        <div className="min-w-0 space-y-1.5">
          <input
            hidden
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.docx,.pdf"
            onChange={handleMaterialUpload}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="studio-notes" className="text-xs font-medium text-stone-700">
              {useRag ? (
                <>
                  Từ vựng & ghi chú <span className="font-normal text-stone-400">(tùy chọn)</span>
                </>
              ) : (
                <>
                  Nội dung giáo trình{' '}
                  <span className="font-normal text-stone-400">(.pdf, .docx, .txt, .md · ≤ 5 MB)</span>
                </>
              )}
            </label>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload size={13} className="shrink-0" aria-hidden />
              {uploadingMaterial ? 'Đang đọc…' : brief.materialName ? 'Đổi tệp' : 'Tải tệp lên'}
            </button>
          </div>
          <div className="overflow-hidden rounded-xl border border-stone-200 bg-white transition focus-within:border-stone-400 focus-within:ring-2 focus-within:ring-stone-900/5">
            {brief.materialName && (
              <div className="flex items-center gap-2 border-b border-stone-100 bg-stone-50/80 px-3 py-1.5 text-xs text-stone-700">
                <FileText size={14} className="shrink-0 text-stone-500" aria-hidden />
                <span className="min-w-0 flex-1 truncate font-medium">{brief.materialName}</span>
                <span className="shrink-0 text-[11px] text-stone-400">
                  {(brief.rawNotes?.length ?? 0).toLocaleString('vi-VN')} ký tự
                </span>
                {materialTruncated && (
                  <span className="shrink-0 rounded-md bg-amber-100/80 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                    Đã rút gọn 24k
                  </span>
                )}
                <button
                  type="button"
                  aria-label="Gỡ tệp"
                  title="Gỡ tệp"
                  onClick={() => {
                    if (fileInputRef.current) fileInputRef.current.value = '';
                    setBrief({ materialName: undefined, rawNotes: '' });
                  }}
                  className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md p-1 text-stone-500 transition hover:bg-stone-200 hover:text-stone-800"
                >
                  <X size={14} aria-hidden />
                </button>
              </div>
            )}
            <textarea
              id="studio-notes"
              rows={brief.materialName || !useRag ? 4 : 2}
              maxLength={24000}
              value={brief.rawNotes ?? ''}
              placeholder={
                useRag
                  ? 'Mỗi dòng một cặp từ, ví dụ: library - thư viện'
                  : 'Tải tệp giáo trình lên hoặc dán trực tiếp nội dung bài học, từ vựng vào đây…'
              }
              onChange={(e) => setBrief({ rawNotes: e.target.value })}
              className="block w-full resize-y border-0 bg-transparent px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none"
            />
          </div>
          {!useRag && (
            <p role="status" className="text-xs text-stone-500">
              AI chỉ soạn đề từ nội dung trên, không đối chiếu SGK Global Success 6.
            </p>
          )}
        </div>

        {liveGrounding && liveGrounding.matchedUnits.length > 0 && (
          <div
            role="status"
            aria-live="polite"
            className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {liveGrounding.matchedUnits.map((unit) => (
                  <span
                    key={unit.unitId}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-300/80 bg-white px-2.5 py-0.5 text-xs font-semibold text-emerald-900"
                  >
                    <BookOpen size={13} className="shrink-0 text-emerald-700" aria-hidden />
                    SGK Global Success 6 · Unit {unit.unitNumber}: {unit.titleEn}
                  </span>
                ))}
              </div>
              {liveVocabChips.length > 0 && (
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-100/70 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                  {liveVocabChips.length} từ vựng SGK đối chiếu
                </span>
              )}
            </div>
            {(liveGrammarChips.length > 0 || liveVocabChips.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {liveGrammarChips.slice(0, 3).map((grammar) => (
                  <span
                    key={grammar}
                    className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-800"
                  >
                    Ngữ pháp: {grammar}
                  </span>
                ))}
                {liveVocabChips.slice(0, 5).map((word) => (
                  <span
                    key={word}
                    className="inline-flex items-center rounded-full border border-stone-200 bg-white/90 px-2.5 py-0.5 text-[11px] font-medium text-stone-700"
                  >
                    {word}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <label className={LABEL_CLASS}>
            <span>Số câu</span>
            <select
              value={brief.questionCount}
              onChange={(e) => setBrief({ questionCount: Number(e.target.value) })}
              className={CONTROL_CLASS}
            >
              {Array.from({ length: 13 }, (_, i) => (
                <option key={i} value={i + 3}>
                  {i + 3} câu
                </option>
              ))}
            </select>
          </label>

          <label className={LABEL_CLASS}>
            <span>Trọng tâm</span>
            <select
              value={brief.knowledgeFocus ?? ''}
              onChange={(e) =>
                setBrief({
                  knowledgeFocus: (e.target.value || undefined) as typeof brief.knowledgeFocus,
                })
              }
              className={CONTROL_CLASS}
            >
              <option value="">Hỏi sau</option>
              <option value="vocabulary">Từ vựng</option>
              <option value="grammar">Ngữ pháp</option>
              <option value="communication">Giao tiếp</option>
              <option value="mixed">Tổng hợp</option>
            </select>
          </label>

          <label className={LABEL_CLASS}>
            <span>Độ khó</span>
            <select
              value={brief.difficultyLevel ?? ''}
              onChange={(e) =>
                setBrief({
                  difficultyLevel: (e.target.value || undefined) as typeof brief.difficultyLevel,
                })
              }
              className={CONTROL_CLASS}
            >
              <option value="">Hỏi sau</option>
              <option value="easy">Dễ</option>
              <option value="medium">Trung bình</option>
              <option value="hard">Khó</option>
            </select>
          </label>
        </div>

        <fieldset className="min-w-0 space-y-2">
          <legend className="text-xs sm:text-sm font-medium text-stone-700">
            Dạng câu hỏi <span className="font-normal text-stone-500">(có thể chọn nhiều)</span>
          </legend>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {QUESTION_TYPES.map((type) => {
              const selected = preferred.includes(type);
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    setBrief({
                      preferredTypes: selected
                        ? preferred.filter((t) => t !== type)
                        : [...preferred, type],
                    })
                  }
                  className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/15 disabled:cursor-not-allowed disabled:opacity-50 ${
                    selected
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  {selected && <Check size={15} className="shrink-0" aria-hidden />}
                  {getQuestionTypeLabelVi(type)}
                </button>
              );
            })}
          </div>
        </fieldset>

        <details className={SUB_BLOCK_CLASS}>
          <summary className="cursor-pointer select-none text-xs sm:text-sm font-medium text-stone-700">
            Tên ải và linh vật <span className="font-normal text-stone-500">(tùy chọn)</span>
          </summary>
          <div className="pt-3.5">
            <MetadataFields
              value={metadata}
              onChange={(value) => update({ metadata: value })}
            />
          </div>
        </details>

        {studio.draft && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs sm:text-sm text-amber-950">
            <p>Tạo đề thành công sẽ thay thế bản nháp hiện tại.</p>
            <button
              type="button"
              className={SECONDARY_BTN_CLASS}
              onClick={() => update({ step: 'draft' })}
            >
              Tiếp tục bản nháp hiện tại
            </button>
          </div>
        )}

        <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            className={`${PRIMARY_BTN_CLASS} sm:flex-1`}
            onClick={() => generate('ai')}
          >
            <Sparkles size={17} className="shrink-0" aria-hidden /> Phân tích &amp; Tạo Bản Nháp bằng AI
          </button>
          <button
            type="button"
            className={SECONDARY_BTN_CLASS}
            onClick={() => generate('offline_demo')}
          >
            Dùng Bản Nháp Demo Offline (Không dùng AI)
          </button>
        </div>
      </div>

      <div className={`min-w-0 space-y-4 lg:col-span-4 ${CARD_CLASS}`}>
        <div className="space-y-1">
          <h3 className="flex items-center gap-2 text-base sm:text-lg font-semibold tracking-tight text-stone-900">
            <BookOpen size={18} className="text-stone-500" aria-hidden /> Đề bài mẫu lớp 6
          </h3>
          <p className="text-xs text-stone-500">
            Thư viện SGK Tiếng Anh 6 Global Success (Unit 1–12) &amp; chuyên đề ngữ pháp.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Bộ lọc đề bài mẫu lớp 6">
          {(
            [
              { id: 'all', label: `Tất cả (${GRADE_6_PRESETS.length})` },
              { id: 'hk1', label: 'Học kỳ 1 (U1–6)' },
              { id: 'hk2', label: 'Học kỳ 2 (U7–12)' },
              { id: 'grammar', label: 'Ngữ pháp' },
            ] as const
          ).map((tab) => {
            const activeTab = presetFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={activeTab}
                onClick={() => setPresetFilter(tab.id)}
                className={`inline-flex cursor-pointer items-center rounded-full border px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/15 ${
                  activeTab
                    ? 'border-stone-900 bg-stone-900 text-white'
                    : 'border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300 hover:bg-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="max-h-[540px] overflow-y-auto pr-1">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
            {filteredPresets.map((preset) => {
              const active = brief.useCurriculumRag !== false && !brief.materialName && brief.topic === preset.topic;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    update({
                      brief: {
                        ...brief,
                        topic: preset.topic,
                        rawNotes: preset.rawNotes,
                        useCurriculumRag: true,
                        materialName: undefined,
                        typeCounts: undefined,
                        allowVocabularyExpansion: undefined,
                      },
                      answers: {},
                      clarifications: [],
                      metadata: {
                        title: preset.stageTitle,
                        bossName: preset.monsterName,
                        bossSprite: preset.monsterSprite,
                        description: preset.description,
                      },
                    })
                  }
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/15 disabled:cursor-not-allowed disabled:opacity-50 ${
                    active
                      ? 'border-stone-900 bg-white text-stone-900 shadow-2xs ring-1 ring-stone-900/10'
                      : 'border-stone-200 bg-stone-50/60 text-stone-800 hover:border-stone-300 hover:bg-white'
                  }`}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-stone-200/80 bg-white p-1">
                    <img
                      src={getMonsterSpriteUrl(preset.monsterSprite)}
                      alt=""
                      width="32"
                      height="32"
                      className="size-8 shrink-0 object-contain [image-rendering:pixelated]"
                    />
                  </span>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="flex items-center justify-between gap-2">
                      <span className="block truncate text-sm font-medium text-stone-900">
                        {preset.chipLabel}
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          preset.category === 'hk1'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : preset.category === 'hk2'
                              ? 'border-sky-200 bg-sky-50 text-sky-800'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        {preset.tagLabel}
                      </span>
                    </span>
                    <span className="block truncate text-xs text-stone-500">
                      {preset.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </fieldset>
  );
}

function StudentDemo({
  studio,
  select,
  edit,
}: {
  studio: StudioState;
  select: (id: string) => void;
  edit: (id: string) => void;
}) {
  const questions = studio.draft?.questions ?? [];
  const i = Math.max(0, questions.findIndex((q) => q.clientId === studio.questionId));
  const q = questions[i] && checkQuestion(questions[i]).question;
  if (!q) return <p className="text-xs text-stone-500">Thêm câu hỏi để bắt đầu chơi thử.</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Câu trước"
          disabled={!i}
          onClick={() => select(questions[i - 1].clientId)}
          className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-stone-200 bg-white p-2 text-stone-700 transition hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/10 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowLeft size={16} />
        </button>
        <div className="text-center">
          <p aria-live="polite" className="text-sm font-semibold text-stone-900">
            Câu {i + 1}/{questions.length}
          </p>
          <p className="text-xs text-stone-500">{getQuestionTypeLabelVi(q.type)}</p>
        </div>
        <button
          type="button"
          aria-label="Câu sau"
          disabled={i === questions.length - 1}
          onClick={() => select(questions[i + 1].clientId)}
          className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-stone-200 bg-white p-2 text-stone-700 transition hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/10 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowRight size={16} />
        </button>
      </div>

      <QuestionStudentPreview
        interactive
        key={q.clientId}
        questionType={q.type}
        prompt={q.prompt}
        correctOptionIndex={null}
        correctAnswer={q.correctAnswer}
        options={q.options}
        acceptedAnswers={q.acceptedAnswers ?? []}
        explanationVi={q.explanationVi}
        points={q.points ?? 100}
        onEditQuestion={() => edit(q.clientId)}
      />
      <p className="text-center text-xs text-stone-500">Chơi thử tại chỗ · Không ghi điểm</p>
    </div>
  );
}

export function AiStageGeneratorTab({
  studio,
  setStudio,
  settings,
  onOpenAiSettings,
  onStageCreated,
  onNotify,
  onOpenStageLibrary,
}: Props) {
  const { draft, harnessReport: report, step, panel } = studio;
  const [busy, setBusy] = useState<Action['kind'] | null>(null);
  const [materialTruncated, setMaterialTruncated] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [published, setPublished] = useState<StageSummary | null>(null);
  const request = useRef<AbortController | null>(null);
  const alert = useRef<HTMLDivElement>(null);
  const demo = useRef<HTMLDivElement>(null);
  const preflight = settings?.preflight;
  const status = preflight && PREFLIGHT_LABELS[preflight.status];
  const preflightStyles = getPreflightBannerStyles(preflight?.status);
  const blocked = draft && report ? publishBlockReason(draft, report) : '';
  const liveBriefGrounding = useMemo<CurriculumGroundingSummary | null>(() => {
    if (studio.brief.useCurriculumRag === false || step === 'draft') return null;
    const cleanTopic = studio.brief.topic.trim();
    if (!validateBriefTopic(cleanTopic, studio.brief.rawNotes).valid) return null;
    return retrieveCurriculumContext({
      topic: cleanTopic,
      rawNotes: studio.brief.rawNotes,
      knowledgeFocus: studio.brief.knowledgeFocus,
    }).grounding;
  }, [step, studio.brief.useCurriculumRag, studio.brief.topic, studio.brief.rawNotes, studio.brief.knowledgeFocus]);
  const clarifyGrounding = studio.brief.useCurriculumRag === false
    ? null : studio.curriculumGrounding ?? liveBriefGrounding;
  const draftGrounding = useMemo<CurriculumGroundingSummary | null>(() => {
    if (!draft || draft.brief.useCurriculumRag === false || step !== 'draft') return null;
    if (draft.curriculumGrounding) return draft.curriculumGrounding;
    if (studio.curriculumGrounding) return studio.curriculumGrounding;
    if (!validateBriefTopic(draft.brief.topic, draft.brief.rawNotes).valid) return null;
    return retrieveCurriculumContext({
      topic: draft.brief.topic,
      rawNotes: draft.brief.rawNotes,
      knowledgeFocus: draft.brief.knowledgeFocus,
    }).grounding;
  }, [draft, step, studio.curriculumGrounding]);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (failure) alert.current?.focus();
  }, [failure]);

  function update(patch: Partial<StudioState>) {
    if (patch.brief && !patch.brief.materialName) setMaterialTruncated(false);
    setStudio((previous) => ({ ...previous, ...patch }));
    setFailure(null);
  }

  async function run(action: Action): Promise<boolean> {
    if (request.current) return false;
    const { brief, metadata, answers, coAuthorMessages } = studio;
    let body: FormData | StudioGenerateRequest | StudioRefineRequest | StudioPublishRequest;
    if (action.kind === 'extract-material') {
      body = new FormData();
      body.set('file', action.file);
    } else if (action.kind === 'draft') {
      const topicCheck = validateBriefTopic(brief.topic, brief.rawNotes);
      if (!topicCheck.valid) {
        setFailure({ action, message: topicCheck.messageVi });
        return false;
      }
      body = {
        mode: action.mode,
        brief,
        clarificationAnswers: answers,
        metadata: {
          ...metadata,
          title: metadata.title.trim() || undefined,
          bossName: metadata.bossName.trim() || undefined,
        },
      };
    } else {
      if (!draft) return false;
      if (action.kind === 'refine') {
        body = {
          mode: draft.source,
          draft,
          baseRevision: draft.revision,
          messages: [
            ...coAuthorMessages.slice(-5).map(({ role, content, questions }) => ({
              role,
              content: [...new Set([content, ...(questions ?? []).map((q) => q.promptVi)])]
                .join('\n')
                .slice(0, 4000),
            })),
            { role: 'user', content: action.content },
          ],
        };
      } else {
        if (blocked) return false;
        body = {
          draft,
          approvedRevision: draft.revision,
          idempotencyKey: `${draft.draftId}:${draft.revision}`,
        };
      }
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(action.kind);
    setFailure(null);
    try {
      const response = await fetch('/api/teacher/ai-generate/' + action.kind, {
        method: 'POST',
        ...(body instanceof FormData
          ? { body }
          : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
        signal: controller.signal,
      });
      const result = await response.json();
      if (controller.signal.aborted) return false;
      if (!response.ok) {
        const { code, error, harnessReport } = result as ApiError;
        if (harnessReport) setStudio((prev) => ({ ...prev, harnessReport }));
        setFailure({ action, code, message: error || 'Máy chủ chưa xử lý được yêu cầu.' });
        return false;
      }
      if (action.kind === 'extract-material') {
        const data = result as ExtractedMaterialResult;
        update({
          brief: {
            ...brief,
            rawNotes: data.text,
            materialName: data.fileName,
            useCurriculumRag: false,
            ...(brief.topic.trim() ? {} : { topic: data.suggestedTopic }),
            typeCounts: undefined,
            allowVocabularyExpansion: undefined,
          },
          answers: {},
          clarifications: [],
          curriculumGrounding: null,
        });
        setMaterialTruncated(data.truncated);
        requestAnimationFrame(() => document.getElementById('studio-notes')?.focus());
        return true;
      } else if (action.kind === 'draft') {
        setStudio(
          receiveGeneration({ ...studio, mode: action.mode }, result as StudioGenerateResult),
        );
      } else if (action.kind === 'refine') {
        setStudio(receiveRefinement(studio, action.content, result as StudioRefineResult));
      } else {
        const { stage } = result as StudioPublishResponse;
        setPublished(stage);
        setMaterialTruncated(false);
        setStudio(initialStudio());
        onNotify('success', `Đã phát hành ải “${stage.title}”.`);
        void onStageCreated();
      }
      if (action.kind !== 'refine') {
        requestAnimationFrame(() => document.getElementById('studio-start')?.focus());
      }
      return true;
    } catch (error) {
      if (!controller.signal.aborted) {
        setFailure({
          action,
          message:
            error instanceof Error && error.message.startsWith('Phiên bản')
              ? error.message
              : 'Không nhận được phản hồi hợp lệ từ máy chủ. Hãy kiểm tra kết nối và thử lại.',
        });
      }
      return false;
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(null);
    }
  }

  function switchPanel(next: StudioState['panel'], id = studio.questionId) {
    update({ panel: next, questionId: id });
    requestAnimationFrame(() => {
      if (next === 'edit') document.getElementById('studio-prompt-' + id)?.focus();
      else demo.current?.focus();
    });
  }
  const generate = (mode: StudioMode) => void run({ kind: 'draft', mode });
  const back = () => update({ step: 'brief', clarifications: [], answers: {} });
  const openSettings = () => {
    onOpenAiSettings?.();
  };

  return (
    <section
      className="space-y-6 pb-6 text-sm text-stone-900"
      aria-label="Xưởng soạn ải"
      aria-busy={!!busy}
    >
      <div
        id="studio-start"
        tabIndex={-1}
        className={`flex scroll-mt-28 flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${preflightStyles.banner}`}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${preflightStyles.badge}`}
          >
            {status?.label ?? 'CHƯA CÓ THÔNG TIN AI'}
          </span>
          <span className="max-w-full text-xs sm:text-sm wrap-anywhere">
            {preflight
              ? [
                  `Nguồn khóa: ${KEY_SOURCE_LABELS[preflight.keySource]}`,
                  preflight.resolvedProvider,
                  preflight.resolvedModel,
                  preflight.messageVi,
                ]
                  .filter(Boolean)
                  .join(' · ')
              : 'Đang đọc cấu hình đã lưu…'}
          </span>
        </div>
        {onOpenAiSettings && (
          <button
            type="button"
            onClick={openSettings}
            aria-label="Mở Cài đặt & Test API Key"
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-stone-700 transition hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/10"
          >
            <KeyRound size={15} aria-hidden /> Cài đặt &amp; Test Key
          </button>
        )}
      </div>

      {failure && (
        <div
          ref={alert}
          role="alert"
          tabIndex={-1}
          className="scroll-mt-28 space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-900"
        >
          <h3 className="text-base font-semibold tracking-tight text-rose-950">
            {failure.code || 'Chưa hoàn tất yêu cầu'}
          </h3>
          <p className="text-sm text-rose-800">{failure.message}</p>
          <div className="flex flex-wrap gap-2.5">
            {onOpenAiSettings && failure.code?.startsWith('LLM_') && (
              <button type="button" className={SECONDARY_BTN_CLASS} onClick={openSettings}>
                Mở Cài đặt API Key
              </button>
            )}
            <button
              type="button"
              className={PRIMARY_BTN_CLASS}
              onClick={() => void run(failure.action)}
            >
              Thử lại
            </button>
          </div>
        </div>
      )}

      {busy && busy !== 'extract-material' && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50/80 px-4 py-2.5 text-sm font-medium text-stone-700"
        >
          <Sparkles size={16} className="animate-pulse text-stone-600" aria-hidden />
          {busy === 'draft'
            ? 'Đang phân tích đề bài và chuẩn bị bản nháp…'
            : busy === 'refine'
              ? 'Đang chỉnh sửa bản nháp…'
              : 'Đang phát hành ải…'}
        </p>
      )}

      {published ? (
        <div
          className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-emerald-950 shadow-xs"
          role="status"
        >
          <span className="inline-flex size-11 items-center justify-center rounded-xl border border-emerald-200 bg-white text-emerald-700">
            <Crown size={22} aria-hidden />
          </span>
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-semibold tracking-tight text-stone-900">
              Đã phát hành “{published.title}”
            </h2>
            <p className="text-sm text-stone-700">
              {published.questionCount} câu hỏi · {published.monsterName} · Học sinh đã có thể vào
              ải trên bản đồ.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {onOpenStageLibrary && (
              <button type="button" className={PRIMARY_BTN_CLASS} onClick={onOpenStageLibrary}>
                Xem bộ câu hỏi
              </button>
            )}
            <button
              type="button"
              className={SECONDARY_BTN_CLASS}
              onClick={() => setPublished(null)}
            >
              Soạn ải mới
            </button>
          </div>
        </div>
      ) : step === 'brief' ? (
        <BriefForm
          studio={studio}
          update={update}
          busy={busy}
          uploadMaterial={(file) => void run({ kind: 'extract-material', file })}
          materialTruncated={materialTruncated}
          generate={generate}
          liveGrounding={liveBriefGrounding}
        />
      ) : step === 'clarify' ? (
        <ClarificationStudioPanel
          studio={studio}
          busy={!!busy}
          curriculumGrounding={clarifyGrounding}
          onBack={back}
          onAnswer={(slot, value) => update({ answers: { ...studio.answers, [slot]: value } })}
          onConfirm={() => generate(studio.mode)}
        />
      ) : (
        draft &&
        report && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="min-w-0 text-base sm:text-lg font-semibold tracking-tight text-stone-900 wrap-anywhere">
                {draft.metadata.title || 'Bản nháp chưa đặt tên'}
              </h2>
              <button
                type="button"
                className={SECONDARY_BTN_CLASS}
                onClick={back}
                disabled={!!busy}
              >
                Quay lại đề bài
              </button>
            </div>

            <HarnessReportBar
              draft={draft}
              report={report}
              busy={!!busy}
              curriculumGrounding={draftGrounding}
              onValidate={() => {
                setFailure(null);
                setStudio(recheckStudio);
              }}
              onUndo={
                studio.undo.length
                  ? () => {
                      setFailure(null);
                      setStudio(undoStudio);
                    }
                  : undefined
              }
            />

            <div
              className="grid grid-cols-3 gap-1.5 rounded-xl border border-stone-200 bg-stone-100/80 p-1 lg:hidden"
              role="group"
              aria-label="Chế độ soạn ải"
            >
              {(['edit', 'demo', 'chat'] as const).map((id, i) => {
                const active = panel === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={!!busy}
                    aria-pressed={active}
                    onClick={() => switchPanel(id)}
                    className={`cursor-pointer rounded-lg px-2 py-2 text-xs sm:text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/15 disabled:cursor-not-allowed disabled:opacity-50 ${
                      active
                        ? 'bg-stone-900 font-semibold text-white'
                        : 'font-medium text-stone-700 hover:bg-white/80'
                    }`}
                  >
                    {['Soạn câu hỏi', 'Chơi thử Demo', 'Chat Co-Author'][i]}
                  </button>
                );
              })}
            </div>

            <div className="grid min-w-0 items-start gap-6 lg:grid-cols-12">
              <div
                className={`min-w-0 lg:col-span-7 lg:block ${
                  panel === 'edit' ? 'block' : 'hidden'
                }`}
              >
                <DraftQuestionEditorList
                  draft={draft}
                  report={report}
                  busy={!!busy}
                  onEdit={(next, grouped) => {
                    setFailure(null);
                    setStudio((prev) => editStudioDraft(prev, next, grouped));
                  }}
                  onPlay={(id) => switchPanel('demo', id)}
                />
              </div>

              <div
                tabIndex={-1}
                ref={demo}
                className={`min-w-0 scroll-mt-28 lg:sticky lg:top-20 lg:col-span-5 lg:block lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:p-1 lg:pb-3 ${
                  panel === 'edit' ? 'hidden' : 'block'
                }`}
              >
                <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 shadow-xs">
                  <div
                    className="hidden grid-cols-2 gap-1.5 rounded-xl border border-stone-200 bg-stone-100/80 p-1 lg:grid"
                    role="group"
                    aria-label="Xem thử hoặc tinh chỉnh"
                  >
                    <button
                      type="button"
                      aria-pressed={panel !== 'chat'}
                      disabled={!!busy}
                      onClick={() => update({ panel: 'demo' })}
                      className={`cursor-pointer rounded-lg px-2.5 py-2 text-xs sm:text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/15 disabled:cursor-not-allowed disabled:opacity-50 ${
                        panel !== 'chat'
                          ? 'bg-stone-900 font-semibold text-white'
                          : 'font-medium text-stone-700 hover:bg-white'
                      }`}
                    >
                      Chơi Thử Demo Học Sinh
                    </button>
                    <button
                      type="button"
                      aria-pressed={panel === 'chat'}
                      disabled={!!busy}
                      onClick={() => update({ panel: 'chat' })}
                      className={`cursor-pointer rounded-lg px-2.5 py-2 text-xs sm:text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/15 disabled:cursor-not-allowed disabled:opacity-50 ${
                        panel === 'chat'
                          ? 'bg-stone-900 font-semibold text-white'
                          : 'font-medium text-stone-700 hover:bg-white'
                      }`}
                    >
                      Chat Co-Author Tinh Chỉnh
                    </button>
                  </div>

                  {panel === 'chat' ? (
                    <CoAuthorChatPanel
                      messages={studio.coAuthorMessages}
                      offline={draft.source === 'offline_demo'}
                      busy={!!busy}
                      onSend={(content) => run({ kind: 'refine', content })}
                    />
                  ) : (
                    <StudentDemo
                      studio={studio}
                      select={(id) => update({ questionId: id })}
                      edit={(id) => switchPanel('edit', id)}
                    />
                  )}
                </div>
              </div>
            </div>

            <div className={`flex flex-wrap items-center justify-between gap-4 ${CARD_CLASS}`}>
              <div className="space-y-1">
                <h3 className="text-base sm:text-lg font-semibold tracking-tight text-stone-900">
                  Duyệt bản nháp · Rev #{draft.revision}
                </h3>
                <p
                  className={
                    blocked ? 'text-xs sm:text-sm font-medium text-rose-700' : 'text-xs text-stone-500'
                  }
                >
                  {blocked ||
                    `Sau khi duyệt, ${draft.questions.length} câu hỏi sẽ xuất hiện trên bản đồ học sinh.`}
                </p>
              </div>
              <button
                type="button"
                className={PUBLISH_BTN_CLASS}
                disabled={!!busy || !!blocked}
                onClick={() => void run({ kind: 'publish' })}
              >
                <CheckCheck size={18} className="shrink-0" aria-hidden /> Duyệt &amp; Phát hành Ải
                lên Bản Đồ
              </button>
            </div>
          </>
        )
      )}
    </section>
  );
}
