'use client';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Keyboard,
  LayoutGrid,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { ModalShell } from '@/components/layout/ModalShell';
import {
  PixelBadge,
  PixelButton,
  PixelField,
  PixelFrame,
  PixelInput,
  PixelSectionHeader,
  PixelSelect,
  PixelTextarea,
} from '@/components/pixel/PixelFrame';
import { MONSTER_SPRITE_LIST } from '@/lib/constants';
import { normalizeEnglishAnswer } from '@/lib/ranking';
import type { MonsterSpriteId, QuestionItem, QuestionType, StageSummary } from '@/types/kingdom';
import {
  QUESTION_TYPES,
  SEEDED_CORE_STAGE_IDS,
  deleteQuestion,
  getFallbackMonsterSpriteUrl,
  getMcChoiceStyle,
  getQuestionTypeBadgeVariant,
  getQuestionTypeLabelVi,
  getWorldMonsterSpriteUrl,
  parseApiError,
  postStageAction,
  type QuestionBankActions,
  type TeacherStageWithQuestions,
} from '../types';

interface ManagerProps extends QuestionBankActions {
  stages: TeacherStageWithQuestions[];
  selectedStage?: TeacherStageWithQuestions;
  isLoadingStages: boolean;
  onSelectStage: (id: string) => void;
  onAddQuestion: (initialType?: QuestionType) => void;
  onEditQuestion: (question: QuestionItem) => void;
  onImport: () => void;
  onRequestAiGenerate?: () => void;
}

export function MonsterSpriteThumb({ spriteId, alt }: { spriteId: string; alt: string }) {
  return (
    <img
      key={spriteId}
      src={getWorldMonsterSpriteUrl(spriteId)}
      alt={alt}
      onError={({ currentTarget }) => {
        const fallback = getFallbackMonsterSpriteUrl(spriteId);
        if (currentTarget.getAttribute('src') !== fallback) currentTarget.src = fallback;
      }}
      className="size-12 shrink-0 object-contain [image-rendering:pixelated]"
    />
  );
}

export function MonsterPicker({
  sprite,
  name,
  onSprite,
  onName,
}: {
  sprite: string;
  name: string;
  onSprite: (sprite: MonsterSpriteId) => void;
  onName: (name: string) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 font-heading font-bold">Linh vật canh ải</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-2">
        {MONSTER_SPRITE_LIST.map((monster) => (
          <PixelButton
            key={monster.id}
            variant={sprite === monster.id ? 'gold' : 'tile'}
            size="sm"
            className="flex-col gap-1! px-1! py-2"
            aria-pressed={sprite === monster.id}
            onClick={() => {
              onSprite(monster.id);
              if (!name.trim() || MONSTER_SPRITE_LIST.some((item) => item.nameVi === name)) {
                onName(monster.nameVi);
              }
            }}
          >
            <MonsterSpriteThumb spriteId={monster.id} alt="" />
            {monster.nameVi}
          </PixelButton>
        ))}
      </div>
    </fieldset>
  );
}

export function QuestionDetails({
  question,
  index,
  actions,
}: {
  question: QuestionItem;
  index: number;
  actions?: ReactNode;
}) {
  const normalizedAnswer = normalizeEnglishAnswer(question.correctAnswer);
  const aliases =
    question.questionType === 'typing' && Array.isArray(question.acceptedAnswers)
      ? question.acceptedAnswers.filter(Boolean)
      : [];

  return (
    <article className="space-y-3 py-4 wrap-anywhere">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex min-w-8 items-center justify-center rounded-[2px] border-2 border-[#1b120c] bg-[#fff8e7] px-2 py-0.5 font-heading text-xs font-extrabold text-[#2a170e]">
          #{index + 1}
        </span>
        <PixelBadge variant={getQuestionTypeBadgeVariant(question.questionType)} size="sm">
          {getQuestionTypeLabelVi(question.questionType)}
        </PixelBadge>
        <span className="rounded-[2px] border border-[#c8a97e] bg-[#fff8e7] px-2 py-0.5 font-heading text-xs font-bold text-[#6d4224]">
          {question.points} điểm
        </span>
        {actions && <div className="ml-auto flex gap-2">{actions}</div>}
      </div>

      <p className="whitespace-pre-wrap text-base font-bold leading-[1.45] text-[#1c130d]">
        {question.prompt}
      </p>

      {/* Blooket-colored A/B/C/D Choice Chips */}
      {question.questionType === 'multiple_choice' && question.options?.length ? (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {question.options.map((option, i) => {
            const style = getMcChoiceStyle(i);
            const isCorrect = normalizeEnglishAnswer(option) === normalizedAnswer;
            return (
              <li
                key={i}
                className={`flex items-center gap-2 rounded-[2px] border-2 px-2.5 py-2 text-sm leading-[1.35] ${
                  isCorrect ? `${style.chipCorrectClass} font-extrabold` : `${style.chipClass} font-semibold`
                }`}
              >
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-[2px] border border-[#1b120c] font-heading text-xs font-black ${style.letterBg}`}
                >
                  {style.letter}
                </span>
                <span className="min-w-0 flex-1 wrap-anywhere">{option}</span>
                {isCorrect && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[2px] border border-[#065f46] bg-[#065f46] px-1.5 py-0.5 font-heading text-[11px] font-extrabold text-[#ecfdf5]">
                    <Check size={12} strokeWidth={3} aria-hidden="true" />
                    Đúng
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}

      {/* Typing Exact Answer + Accepted Alias Pills */}
      {question.questionType === 'typing' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#065f46] bg-[#d1fae5] px-3 py-1 text-sm font-extrabold text-[#022c22] shadow-[inset_1px_1px_0_#ffffff,0_2px_0_#065f46]">
              <Keyboard size={15} aria-hidden="true" />
              Đáp án gõ chính xác: <span className="font-mono text-base">{question.correctAnswer}</span>
            </span>
          </div>
          {aliases.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#065f46]">
              <span className="text-[#5c351f]">Chấp nhận thêm:</span>
              {aliases.map((alias, idx) => (
                <span
                  key={`${alias}-${idx}`}
                  className="rounded-[2px] border border-[#047857] bg-[#ecfdf5] px-2 py-0.5 font-mono text-xs font-bold text-[#022c22]"
                >
                  {alias}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Word Order / Fill Blank Answer Strip */}
      {(question.questionType === 'word_order' || question.questionType === 'fill_blank') && (
        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-[2px] border-2 border-[#065f46] bg-[#ecfdf5] px-3 py-1 text-sm font-bold text-[#065f46]">
          <span>Đáp án đúng:</span>
          <strong className="text-[#022c22]">{question.correctAnswer}</strong>
        </div>
      )}

      {question.explanationVi && (
        <p className="text-sm leading-[1.45] text-[#5c4028]">{question.explanationVi}</p>
      )}
    </article>
  );
}

type StageFields = Pick<
  StageSummary,
  'title' | 'description' | 'monsterName' | 'monsterSprite' | 'isPublished'
>;

async function saveStage(
  fields: StageFields,
  original?: StageSummary,
  sortOrder = original?.sortOrder,
) {
  const { title, description, monsterName, monsterSprite, isPublished } = fields;
  return postStageAction(
    {
      action: 'upsert_stage',
      stage: {
        id: original?.id,
        slug: original?.slug,
        title: title.trim(),
        description: description.trim(),
        monsterName: monsterName.trim(),
        monsterSprite,
        isPublished,
        sortOrder,
      },
    },
    'Không thể lưu thông tin ải.',
  );
}

function StageEditor({
  stage,
  onClose,
  onSaved,
}: {
  stage?: StageSummary;
  onClose: () => void;
  onSaved: (stage: StageSummary) => Promise<void>;
}) {
  const [title, setTitle] = useState(stage?.title ?? '');
  const [description, setDescription] = useState(stage?.description ?? '');
  const [monsterName, setMonsterName] = useState(
    stage?.monsterName ?? MONSTER_SPRITE_LIST[0].nameVi,
  );
  const [monsterSprite, setMonsterSprite] = useState(
    stage?.monsterSprite ?? MONSTER_SPRITE_LIST[0].id,
  );
  const [isPublished, setPublished] = useState(stage?.isPublished ?? true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return setError('Vui lòng nhập tên ải.');
    setSaving(true);
    setError('');
    try {
      const response = await saveStage(
        { title, description, monsterName, monsterSprite, isPublished },
        stage,
      );
      const result = (await response.json()) as { stage: StageSummary };
      await onSaved(result.stage);
    } catch (err) {
      setError(
        err instanceof Error && !(err instanceof TypeError)
          ? err.message
          : 'Không thể kết nối để lưu ải.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell
      open
      size="md"
      variant="parchment"
      title={stage ? 'Sửa thông tin ải' : 'Tạo Ải Mới'}
      className="text-sm leading-[1.45] text-[#241307] [&_.font-heading]:leading-[1.4]"
      onClose={saving ? undefined : onClose}
      footer={
        <>
          {error && (
            <p role="alert" className="mb-2 font-bold text-rose-900">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <PixelButton variant="wood" disabled={saving} onClick={onClose}>
              Hủy
            </PixelButton>
            <PixelButton variant="gold" type="submit" form="stage-editor" disabled={saving}>
              {saving ? 'Đang lưu…' : 'Lưu ải'}
            </PixelButton>
          </div>
        </>
      }
    >
      <form id="stage-editor" onSubmit={submit}>
        <fieldset disabled={saving} className="min-w-0 space-y-4">
          <PixelBadge variant={stage?.isRoyalArena ? 'gold' : 'wood'}>
            {stage?.isRoyalArena ? 'Đấu Trường Hoàng Gia' : 'Ải thường'}
          </PixelBadge>
          <PixelField label="Tên ải" htmlFor="stage-title">
            <PixelInput id="stage-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </PixelField>
          <PixelField label="Mô tả" htmlFor="stage-description">
            <PixelTextarea
              id="stage-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </PixelField>
          <PixelField label="Tên linh vật" htmlFor="stage-monster">
            <PixelInput
              id="stage-monster"
              value={monsterName}
              onChange={(e) => setMonsterName(e.target.value)}
            />
          </PixelField>
          <MonsterPicker
            sprite={monsterSprite}
            name={monsterName}
            onSprite={setMonsterSprite}
            onName={setMonsterName}
          />
          <label className="flex min-h-11 items-center gap-2 font-bold">
            <input
              type="checkbox"
              className="size-5 accent-emerald-800"
              checked={isPublished}
              onChange={(e) => setPublished(e.target.checked)}
            />
            Mở ải trên bản đồ học sinh
          </label>
        </fieldset>
      </form>
    </ModalShell>
  );
}

function StageDetail({
  stage,
  busy,
  onEditStage,
  onAddQuestion,
  onEditQuestion,
  onImport,
  onDelete,
}: {
  stage: TeacherStageWithQuestions;
  busy: boolean;
  onEditStage: () => void;
  onDelete: (question: QuestionItem) => void;
} & Pick<ManagerProps, 'onAddQuestion' | 'onEditQuestion' | 'onImport'>) {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const needle = search.trim().toLowerCase();
  const questions = stage.questions.filter(
    (q) =>
      (type === 'all' || q.questionType === type) &&
      [q.prompt, q.correctAnswer, q.explanationVi, ...(q.acceptedAnswers ?? [])].some((value) =>
        value?.toLowerCase().includes(needle),
      ),
  );

  return (
    <>
      <PixelSectionHeader
        title={stage.title}
        description={stage.description}
        className="wrap-anywhere"
        actions={
          <PixelButton
            variant="gold"
            size="lg"
            disabled={busy}
            onClick={() => onAddQuestion()}
            className="w-full sm:w-auto"
          >
            <Plus size={19} strokeWidth={2.8} aria-hidden="true" />
            Tạo câu hỏi
          </PixelButton>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <PixelBadge variant={stage.isPublished ? 'emerald' : 'slate'}>
            {stage.isPublished ? 'Đang mở' : 'Đang ẩn'}
          </PixelBadge>
          <span className="wrap-anywhere text-sm font-bold text-[#4a3321]">
            {stage.monsterName} · {stage.questions.length || stage.questionCount} câu hỏi
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PixelButton variant="wood" size="sm" disabled={busy} onClick={onEditStage}>
            <Pencil size={15} aria-hidden="true" /> Sửa ải
          </PixelButton>
          {!stage.isRoyalArena && (
            <PixelButton variant="tile" size="sm" disabled={busy} onClick={onImport}>
              <Upload size={15} aria-hidden="true" /> Nhập từ Word / Excel
            </PixelButton>
          )}
        </div>
      </div>

      {stage.questions.length > 4 && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
          <PixelField htmlFor="question-search" label="Tìm trong ải">
            <PixelInput
              id="question-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Đề bài, đáp án, đáp án phụ, lời giải…"
            />
          </PixelField>
          <PixelField htmlFor="question-filter" label="Dạng câu hỏi">
            <PixelSelect
              id="question-filter"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="all">Tất cả dạng</option>
              {QUESTION_TYPES.map((value) => (
                <option key={value} value={value}>
                  {getQuestionTypeLabelVi(value)}
                </option>
              ))}
            </PixelSelect>
          </PixelField>
        </div>
      )}

      {/* Blooket-style Inviting Empty State when stage has 0 questions */}
      {stage.questions.length === 0 ? (
        stage.isRoyalArena ? (
          <div className="rounded-[2px] border-2 border-[#c8a064] bg-[#fff8e7] p-5 text-base leading-[1.45] text-[#3f2614]">
            Ải Chung Kết tự rút câu hỏi từ <strong>{stage.questionCount} câu</strong> của các ải
            đang mở. Giáo viên cũng có thể bấm <strong>+ Tạo câu hỏi</strong> để thêm câu hỏi riêng
            nếu muốn.
          </div>
        ) : (
          <div className="space-y-4 rounded-[2px] border-[3px] border-[#1b120c] bg-[#fff8e7] p-5 shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d4b483,0_3px_0_#1b120c]">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <PixelBadge variant="gold" size="sm" icon={<Sparkles size={13} />}>
                  Bắt đầu soạn bộ câu hỏi
                </PixelBadge>
              </div>
              <h3 className="font-heading text-lg font-extrabold leading-[1.35] text-[#1c130d]">
                Ải này chưa có câu hỏi — chọn nhanh một dạng giống Blooket!
              </h3>
              <p className="text-base leading-[1.45] text-[#4a3321]">
                Chọn dạng câu hỏi trước để mở trình soạn trực quan với bản xem trước màn hình học
                sinh.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => onAddQuestion('multiple_choice')}
                className="flex cursor-pointer flex-col gap-2 rounded-[2px] border-2 border-[#1b120c] bg-[#1e40af] p-4 text-left text-[#eff6ff] shadow-[inset_2px_2px_0_#60a5fa,inset_-2px_-2px_0_#172554,0_3px_0_#1b120c] transition-transform duration-75 hover:bg-[#1d4ed8] active:translate-y-[2px] disabled:opacity-55"
              >
                <span className="inline-flex items-center gap-2 font-heading text-base font-extrabold">
                  <LayoutGrid size={19} aria-hidden="true" />
                  Tạo câu hỏi A/B/C/D
                </span>
                <span className="text-sm leading-[1.4] text-[#dbeafe]">
                  4 ô đáp án màu sắc — bấm dấu ✓ chọn đáp án đúng ngay.
                </span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => onAddQuestion('typing')}
                className="flex cursor-pointer flex-col gap-2 rounded-[2px] border-2 border-[#1b120c] bg-[#065f46] p-4 text-left text-[#ecfdf5] shadow-[inset_2px_2px_0_#34d399,inset_-2px_-2px_0_#022c22,0_3px_0_#1b120c] transition-transform duration-75 hover:bg-[#047857] active:translate-y-[2px] disabled:opacity-55"
              >
                <span className="inline-flex items-center gap-2 font-heading text-base font-extrabold">
                  <Keyboard size={19} aria-hidden="true" />
                  Tạo câu hỏi Gõ chữ &ldquo;apple&rdquo;
                </span>
                <span className="text-sm leading-[1.4] text-[#d1fae5]">
                  Học sinh phải tự gõ đúng từ/cụm từ và kiểm tra khớp trực tiếp.
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#c8a97e] pt-3">
              <PixelButton variant="tile" size="sm" disabled={busy} onClick={() => onAddQuestion()}>
                <Plus size={15} aria-hidden="true" /> Xem tất cả 4 dạng câu hỏi
              </PixelButton>
              <PixelButton variant="wood" size="sm" disabled={busy} onClick={onImport}>
                <Upload size={15} aria-hidden="true" /> Nhập từ Word / Excel
              </PixelButton>
            </div>
          </div>
        )
      ) : (
        <div className="max-h-[60dvh] divide-y-2 divide-[#c8a97e]/50 overflow-y-auto border-t-2 border-[#c8a97e] pr-2">
          {questions.length === 0 && (
            <p className="py-4 text-base font-medium text-[#5c351f]">
              Không có câu hỏi nào khớp bộ lọc hiện tại.
            </p>
          )}
          {questions.map((question, index) => (
            <QuestionDetails
              key={question.id}
              question={question}
              index={index}
              actions={
                <>
                  <PixelButton
                    size="sm"
                    variant="tile"
                    disabled={busy}
                    onClick={() => onEditQuestion(question)}
                  >
                    Sửa
                  </PixelButton>
                  <PixelButton
                    size="sm"
                    variant="crimson"
                    disabled={busy}
                    onClick={() => onDelete(question)}
                  >
                    Xóa
                  </PixelButton>
                </>
              }
            />
          ))}
        </div>
      )}
    </>
  );
}

type Removal = { stage: TeacherStageWithQuestions } | { question: QuestionItem };

export function StageQuestionManager({
  stages,
  selectedStage,
  isLoadingStages,
  onSelectStage,
  onImport,
  onAddQuestion,
  onEditQuestion,
  onRequestAiGenerate,
  onRefreshStages,
  onNotify,
}: ManagerProps) {
  const [editor, setEditor] = useState<{ stage?: StageSummary } | null>(null);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [saving, setSaving] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);
  const busy = saving || isLoadingStages;

  async function mutate(action: () => Promise<unknown>, message: string) {
    setSaving(true);
    try {
      await action();
      onNotify('success', message);
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : 'Mất kết nối. Hãy kiểm tra lại danh sách ải.',
      );
    } finally {
      setRemoval(null);
      await onRefreshStages();
      setSaving(false);
    }
  }

  function toggle(stage: StageSummary) {
    void mutate(
      () =>
        postStageAction(
          {
            action: 'toggle_publish',
            stageId: stage.id,
            isPublished: !stage.isPublished,
          },
          'Không thể thay đổi trạng thái hiển thị của ải.',
        ),
      stage.isPublished ? `Đã tạm ẩn ải “${stage.title}”.` : `Đã mở ải “${stage.title}”.`,
    );
  }

  function remove(target: Removal) {
    if ('question' in target) {
      void mutate(() => deleteQuestion(target.question.id), 'Đã xóa câu hỏi khỏi ải.');
      return;
    }
    const { stage } = target;
    if (SEEDED_CORE_STAGE_IDS.has(stage.id) || stage.isRoyalArena) return;
    void mutate(async () => {
      const res = await fetch(`/api/teacher/stages?stageId=${encodeURIComponent(stage.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error(await parseApiError(res, 'Không thể xóa ải này.'));
    }, `Đã xóa ải “${stage.title}”.`);
  }

  function move(index: number, delta: number) {
    const next = stages.filter((stage) => !stage.isRoyalArena);
    const target = index + delta;
    if (!next[index] || !next[target]) return;
    // Preserve existing order values where possible, resolving ties left by interrupted moves.
    const orders = next.map((stage) => stage.sortOrder);
    for (let i = 1; i < orders.length; i++) orders[i] = Math.max(orders[i], orders[i - 1] + 1);
    [next[index], next[target]] = [next[target], next[index]];
    void mutate(async () => {
      for (const [i, stage] of next.entries()) {
        if (stage.sortOrder !== orders[i]) await saveStage(stage, stage, orders[i]);
      }
    }, 'Đã cập nhật thứ tự ải.');
  }

  return (
    <div className="grid grid-cols-1 items-start gap-5 @[820px]/workspace:grid-cols-12">
      <PixelFrame
        variant="parchment"
        className="min-w-0 space-y-3 p-4 text-[#241307] @[820px]/workspace:col-span-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Danh sách ải</h2>
          <PixelButton
            variant="tile"
            className="w-11 px-0!"
            aria-label="Làm mới danh sách ải"
            disabled={busy}
            onClick={() => void onRefreshStages()}
          >
            <RefreshCw size={17} />
          </PixelButton>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-2">
          <PixelButton variant="gold" disabled={busy} onClick={() => setEditor({})}>
            <Plus size={17} /> Tạo Ải Mới
          </PixelButton>
          <PixelButton variant="tile" disabled={busy} onClick={onImport}>
            <Upload size={16} /> Nhập Word / Excel
          </PixelButton>
        </div>
        {!stages.length && (
          <p role="status">{isLoadingStages ? 'Đang tải danh sách ải…' : 'Chưa có ải nào.'}</p>
        )}
        <ol className="@container/roster max-h-[36dvh] space-y-2 overflow-y-auto p-1 @[820px]/workspace:max-h-[60dvh]">
          {stages.map((stage, index) => {
            const selected = selectedStage?.id === stage.id;
            const protectedStage = stage.isRoyalArena || SEEDED_CORE_STAGE_IDS.has(stage.id);
            const iconButton = 'min-h-11 min-w-8 flex-1 px-0! @[520px]/roster:min-w-11';
            return (
              <li
                key={stage.id}
                className={`flex flex-col gap-2 rounded-[2px] border-2 p-2 pb-3 @[520px]/roster:flex-row @[520px]/roster:items-center ${selected ? 'border-[#92400e] bg-[#fce5a9]' : 'border-[#c8a97e]'}`}
              >
                <button
                  type="button"
                  aria-pressed={selected}
                  className="flex w-full min-w-0 cursor-pointer items-start gap-2 text-left"
                  onClick={() => {
                    onSelectStage(stage.id);
                    const detail = detailRef.current;
                    if (detail && detail.getBoundingClientRect().top > window.innerHeight / 2) {
                      detail.scrollIntoView({ block: 'start' });
                    }
                  }}
                >
                  <MonsterSpriteThumb spriteId={stage.monsterSprite} alt={stage.monsterName} />
                  <span className="min-w-0 flex-1 space-y-1 wrap-anywhere">
                    <strong className="block">
                      #{index + 1} · {stage.title}
                    </strong>
                    <span className="block text-[13px] leading-[1.4]">{stage.monsterName}</span>
                    <span className="flex flex-wrap items-center gap-1">
                      <PixelBadge variant="wood">
                        {stage.questions.length || stage.questionCount} câu
                      </PixelBadge>
                      <span className={stage.isPublished ? 'text-emerald-900' : 'text-[#684126]'}>
                        {stage.isPublished ? 'Đang mở' : 'Đang ẩn'}
                      </span>
                      {stage.isRoyalArena && <PixelBadge variant="gold">Ải Chung Kết</PixelBadge>}
                    </span>
                  </span>
                </button>
                <div className="flex shrink-0 flex-wrap gap-1">
                  {!stage.isRoyalArena && (
                    <>
                      <PixelButton
                        className={iconButton}
                        variant="tile"
                        aria-label={`Đưa lên · ${stage.title}`}
                        disabled={busy || index === 0}
                        onClick={() => move(index, -1)}
                      >
                        <ArrowUp size={16} />
                      </PixelButton>
                      <PixelButton
                        className={iconButton}
                        variant="tile"
                        aria-label={`Đưa xuống · ${stage.title}`}
                        disabled={busy || !stages[index + 1] || stages[index + 1].isRoyalArena}
                        onClick={() => move(index, 1)}
                      >
                        <ArrowDown size={16} />
                      </PixelButton>
                    </>
                  )}
                  <PixelButton
                    className={iconButton}
                    variant="wood"
                    aria-label={`Sửa ải ${stage.title}`}
                    disabled={busy}
                    onClick={() => setEditor({ stage })}
                  >
                    <Pencil size={16} />
                  </PixelButton>
                  <PixelButton
                    className={iconButton}
                    variant="royal"
                    aria-label={`${stage.isPublished ? 'Ẩn' : 'Mở'} ải ${stage.title}`}
                    disabled={busy}
                    onClick={() => toggle(stage)}
                  >
                    {stage.isPublished ? <EyeOff size={16} /> : <Eye size={16} />}
                  </PixelButton>
                  {!protectedStage && (
                    <PixelButton
                      className={iconButton}
                      variant="crimson"
                      disabled={busy}
                      aria-label={`Xóa ải ${stage.title}`}
                      onClick={() => setRemoval({ stage })}
                    >
                      <Trash2 size={16} />
                    </PixelButton>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        {onRequestAiGenerate && (
          <PixelButton className="w-full" variant="wood" onClick={onRequestAiGenerate}>
            Soạn ải nhanh bằng AI
          </PixelButton>
        )}
      </PixelFrame>
      <div ref={detailRef} className="min-w-0 scroll-mt-20 @[820px]/workspace:col-span-8">
        <PixelFrame variant="parchment" className="space-y-4 p-4 text-[#241307] sm:p-5">
          {selectedStage ? (
            <StageDetail
              key={selectedStage.id}
              stage={selectedStage}
              busy={busy}
              onEditStage={() => setEditor({ stage: selectedStage })}
              onAddQuestion={onAddQuestion}
              onEditQuestion={onEditQuestion}
              onImport={onImport}
              onDelete={(question) => setRemoval({ question })}
            />
          ) : (
            <p>{isLoadingStages ? 'Đang tải câu hỏi…' : 'Tạo ải mới hoặc nhập đề để bắt đầu.'}</p>
          )}
        </PixelFrame>
      </div>
      {editor && (
        <StageEditor
          stage={editor.stage}
          onClose={() => setEditor(null)}
          onSaved={async (stage) => {
            await onRefreshStages();
            onSelectStage(stage.id);
            setEditor(null);
            onNotify('success', `Đã lưu ải “${stage.title}”.`);
          }}
        />
      )}
      {removal && (
        <ModalShell
          open
          size="sm"
          variant="parchment"
          title={'stage' in removal ? 'Xóa ải này?' : 'Xóa câu hỏi này?'}
          className="text-sm leading-[1.45] text-[#241307] [&_.font-heading]:leading-[1.4]"
          onClose={saving ? undefined : () => setRemoval(null)}
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <PixelButton variant="wood" disabled={saving} onClick={() => setRemoval(null)}>
                Hủy
              </PixelButton>
              <PixelButton variant="crimson" disabled={busy} onClick={() => remove(removal)}>
                {saving ? 'Đang xóa…' : 'Xác nhận xóa'}
              </PixelButton>
            </div>
          }
        >
          <p className="wrap-anywhere">
            {'stage' in removal
              ? `Toàn bộ câu hỏi và tiến độ của học sinh trong “${removal.stage.title}” sẽ bị xóa. Thao tác này không thể hoàn tác.`
              : removal.question.prompt}
          </p>
        </ModalShell>
      )}
    </div>
  );
}
