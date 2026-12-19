'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Gamepad2, Plus, Trash2, X } from 'lucide-react';
import { getQuestionTypeLabelVi, QUESTION_TYPES } from '@/components/teacher/types';
import { getMonsterSpriteUrl, MONSTER_SPRITE_LIST } from '@/lib/constants';
import { MAX_LIST_LENGTH, MAX_OPTION_LENGTH } from '@/lib/ai-studio/question-tools';
import { changeQuestionType, createQuestionId, moveQuestion } from '@/lib/ai-studio/studio-state';
import type { DraftQuestion, HarnessReport, StageDraft, StageDraftMetadata } from '@/types/ai-studio';
import type { QuestionType } from '@/types/kingdom';

const cardClass = 'rounded-2xl border border-stone-200 bg-white p-5 shadow-xs';
const subBlockClass = 'rounded-xl border border-stone-200 bg-stone-50/70 p-3.5';
const labelClass = 'block space-y-1.5 text-xs font-medium text-stone-700';
const inputClass =
  'w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-normal text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 disabled:bg-stone-50 disabled:text-stone-500';
const primaryButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50';
const secondaryButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50';
const dangerButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50 disabled:opacity-50';

function getStatusBadgeClass(status?: 'valid' | 'repaired' | 'invalid') {
  if (status === 'invalid') {
    return 'rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700';
  }
  if (status === 'repaired') {
    return 'rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800';
  }
  return 'rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700';
}

export function MetadataFields({
  value,
  onChange,
}: {
  value: StageDraftMetadata;
  onChange: (value: StageDraftMetadata) => void;
}) {
  return (
    <div className="grid min-w-0 gap-3.5 sm:grid-cols-2">
      <label className={`${labelClass} sm:col-span-2`}>
        <span>Tên ải</span>
        <input
          type="text"
          maxLength={200}
          value={value.title}
          placeholder="Tự đặt theo chủ đề"
          className={inputClass}
          onChange={(e) => onChange({ ...value, title: e.target.value })}
        />
      </label>

      <label className={labelClass}>
        <span>Tên quái vật</span>
        <input
          type="text"
          maxLength={120}
          value={value.bossName}
          placeholder="Quái Vật Tri Thức"
          className={inputClass}
          onChange={(e) => onChange({ ...value, bossName: e.target.value })}
        />
      </label>

      <label className={labelClass}>
        <span>Linh vật canh ải</span>
        <span className="flex items-center gap-2.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 p-1">
            <img
              src={getMonsterSpriteUrl(value.bossSprite)}
              alt=""
              width="32"
              height="32"
              className="size-8 shrink-0 object-contain [image-rendering:pixelated]"
            />
          </span>
          <select
            className={inputClass}
            value={value.bossSprite}
            onChange={(e) => onChange({ ...value, bossSprite: e.target.value })}
          >
            {MONSTER_SPRITE_LIST.map((monster) => (
              <option key={monster.id} value={monster.id}>
                {monster.nameVi}
              </option>
            ))}
          </select>
        </span>
      </label>

      <label className={`${labelClass} sm:col-span-2`}>
        <span>Giới thiệu ải</span>
        <input
          type="text"
          maxLength={2000}
          value={value.description}
          className={inputClass}
          onChange={(e) => onChange({ ...value, description: e.target.value })}
        />
      </label>
    </div>
  );
}

function AcceptedAnswers({
  answers,
  onChange,
}: {
  answers: string[];
  onChange: (answers: string[]) => void;
}) {
  const [text, setText] = useState(answers.join(', '));
  const split = (s: string) =>
    s
      .split(/[,\n]/)
      .map((v) => v.trim())
      .filter(Boolean);

  useEffect(() => {
    if (JSON.stringify(split(text)) !== JSON.stringify(answers)) {
      setText(answers.join(', '));
    }
  }, [answers, text]);

  return (
    <label className={labelClass}>
      <span>
        Đáp án thay thế{' '}
        <span className="font-normal text-stone-500">
          (tối đa 10 đáp án, mỗi đáp án tối đa 500 ký tự, ngăn cách bằng dấu phẩy hoặc xuống dòng)
        </span>
      </span>
      <textarea
        value={text}
        maxLength={MAX_LIST_LENGTH * (MAX_OPTION_LENGTH + 1) - 1}
        rows={2}
        className={inputClass}
        onChange={(e) => {
          setText(e.target.value);
          onChange(split(e.target.value));
        }}
      />
    </label>
  );
}

function Choices({
  question: q,
  patch,
}: {
  question: DraftQuestion;
  patch: (fields: Partial<DraftQuestion>) => void;
}) {
  const options = q.options.length >= 2 ? q.options : [q.options[0] ?? '', ''];
  const selected = q.correctAnswer ? options.indexOf(q.correctAnswer) : -1;

  return (
    <fieldset className={`min-w-0 space-y-2.5 ${subBlockClass}`}>
      <legend className="px-1 text-xs font-medium text-stone-700">Đánh dấu đáp án đúng</legend>
      {options.map((option, i) => {
        const letter = 'ABCD'[i];
        const isCorrect = selected === i;
        return (
          <div key={i} className="flex items-center gap-2">
            <label
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                isCorrect
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              } ${!option.trim() ? 'cursor-not-allowed opacity-60' : ''}`}
            >
              <input
                type="radio"
                name={`correct-${q.clientId}`}
                checked={isCorrect}
                disabled={!option.trim()}
                aria-label={`Đánh dấu ${letter} là đáp án đúng`}
                className="size-4 accent-emerald-600"
                onChange={() => patch({ correctAnswer: option })}
              />
              <span>{letter}</span>
            </label>
            <input
              type="text"
              className={inputClass}
              aria-label={`Lựa chọn ${letter}`}
              value={option}
              maxLength={500}
              onChange={(e) =>
                patch({
                  options: options.map((o, j) => (i === j ? e.target.value : o)),
                  ...(i === selected && { correctAnswer: e.target.value }),
                })
              }
            />
            {options.length > 2 && (
              <button
                type="button"
                className={secondaryButtonClass}
                aria-label={`Bỏ lựa chọn ${letter}`}
                onClick={() =>
                  patch({
                    options: options.filter((_, j) => i !== j),
                    ...(i === selected && { correctAnswer: '' }),
                  })
                }
              >
                <X size={15} />
              </button>
            )}
          </div>
        );
      })}
      {options.length < 4 && (
        <button
          type="button"
          className={secondaryButtonClass}
          onClick={() => patch({ options: [...options, ''] })}
        >
          + Thêm lựa chọn
        </button>
      )}
    </fieldset>
  );
}

interface Props {
  draft: StageDraft;
  report: HarnessReport;
  busy: boolean;
  onEdit: (next: StageDraft, grouped: boolean) => void;
  onPlay: (id: string) => void;
}

export function DraftQuestionEditorList({ draft, report, busy, onEdit, onPlay }: Props) {
  const { questions } = draft;
  const typing = useRef(false);

  function edit(fields: Partial<StageDraft>, continuous = false) {
    onEdit({ ...draft, ...fields }, continuous && typing.current);
    typing.current = continuous;
  }

  const add = () => {
    const clientId = createQuestionId();
    edit({
      questions: [
        ...questions,
        {
          clientId,
          type: 'multiple_choice',
          prompt: '',
          options: ['', ''],
          correctAnswer: '',
          explanationVi: '',
        },
      ],
    });
    requestAnimationFrame(() => document.getElementById('studio-prompt-' + clientId)?.focus());
  };

  return (
    <fieldset
      className="min-w-0 space-y-4"
      disabled={busy}
      onBlurCapture={() => {
        typing.current = false;
      }}
    >
      <div className={`space-y-3.5 ${cardClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-stone-900">Thông tin ải</h3>
          <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
            {questions.length} câu hỏi
          </span>
        </div>
        <MetadataFields value={draft.metadata} onChange={(metadata) => edit({ metadata }, true)} />
      </div>

      {questions.map((q, i) => {
        const check = report.perQuestion[i];
        const patch = (fields: Partial<DraftQuestion>) =>
          edit(
            {
              questions: questions.map((item, j) => (j === i ? { ...item, ...fields } : item)),
            },
            true,
          );
        const move = (to: number) => edit({ questions: moveQuestion(questions, i, to) });

        return (
          <div key={q.clientId} className={`min-w-0 space-y-3.5 ${cardClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-stone-900">Câu {i + 1}</h3>
                <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
                  {getQuestionTypeLabelVi(q.type)}
                </span>
                <span className={getStatusBadgeClass(check?.status)}>
                  {check?.status === 'invalid'
                    ? 'Cần sửa'
                    : check?.status === 'repaired'
                      ? 'Tự sửa'
                      : 'Hợp lệ'}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={!i}
                  aria-label={`Đưa câu ${i + 1} lên`}
                  onClick={() => move(i - 1)}
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={i === questions.length - 1}
                  aria-label={`Đưa câu ${i + 1} xuống`}
                  onClick={() => move(i + 1)}
                >
                  <ArrowDown size={15} />
                </button>
                <button
                  type="button"
                  className={dangerButtonClass}
                  aria-label={`Xóa câu ${i + 1}`}
                  onClick={() => edit({ questions: questions.filter((_, j) => i !== j) })}
                >
                  <Trash2 size={15} /> Xóa
                </button>
              </div>
            </div>

            <label className={labelClass}>
              <span>Dạng câu hỏi</span>
              <select
                value={q.type}
                className={inputClass}
                onChange={(e) => {
                  const type = e.target.value as QuestionType;
                  edit({
                    questions: questions.map((item, j) =>
                      j === i ? changeQuestionType(item, type) : item,
                    ),
                  });
                }}
              >
                {QUESTION_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {getQuestionTypeLabelVi(type)}
                  </option>
                ))}
              </select>
            </label>

            <label className={labelClass}>
              <span>
                Nội dung câu hỏi{' '}
                {q.type === 'fill_blank' && (
                  <span className="font-normal text-stone-500">(dùng ___ cho chỗ trống)</span>
                )}
              </span>
              <textarea
                id={'studio-prompt-' + q.clientId}
                value={q.prompt}
                rows={2}
                maxLength={2000}
                className={`${inputClass} scroll-mt-28`}
                onChange={(e) => patch({ prompt: e.target.value })}
              />
            </label>

            {q.type === 'multiple_choice' ? (
              <Choices question={q} patch={patch} />
            ) : (
              <label className={labelClass}>
                <span>
                  {q.type === 'word_order' ? 'Câu đúng thứ tự (3–10 từ)' : 'Đáp án đúng'}
                </span>
                <input
                  type="text"
                  value={q.correctAnswer}
                  maxLength={2000}
                  className={inputClass}
                  onChange={(e) => patch({ correctAnswer: e.target.value })}
                />
              </label>
            )}

            {q.type === 'typing' && (
              <AcceptedAnswers
                answers={q.acceptedAnswers ?? []}
                onChange={(acceptedAnswers) => patch({ acceptedAnswers })}
              />
            )}

            <label className={labelClass}>
              <span>Giải thích tiếng Việt</span>
              <textarea
                value={q.explanationVi}
                maxLength={2000}
                rows={2}
                className={inputClass}
                onChange={(e) => patch({ explanationVi: e.target.value })}
              />
            </label>

            <label className={labelClass}>
              <span>Nội dung đọc (TTS, tùy chọn)</span>
              <input
                type="text"
                value={q.ttsText ?? ''}
                maxLength={2000}
                className={inputClass}
                onChange={(e) => patch({ ttsText: e.target.value })}
              />
            </label>

            {!!check?.errors.length && (
              <ul className="list-inside list-disc space-y-1 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {check.errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            )}

            {!!check?.repairs.length && (
              <ul className="list-inside list-disc space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                {check.repairs.map((repair) => (
                  <li key={repair}>{repair}</li>
                ))}
              </ul>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => onPlay(q.clientId)}
              >
                <Gamepad2 size={15} aria-hidden /> Chơi thử câu này
              </button>
            </div>
          </div>
        );
      })}

      <button
        type="button"
        className={`${primaryButtonClass} w-full`}
        disabled={questions.length >= 15}
        onClick={add}
      >
        <Plus size={16} aria-hidden /> Thêm câu hỏi
      </button>
    </fieldset>
  );
}
