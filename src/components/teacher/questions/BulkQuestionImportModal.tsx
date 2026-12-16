'use client';

import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Upload, X } from 'lucide-react';
import { parseImportedQuestions } from '@/lib/import-parser';
import { normalizeEnglishAnswer } from '@/lib/ranking';
import type { ImportQuestionsRequest, MonsterSpriteId } from '@/types/kingdom';
import {
  getQuestionTypeLabelVi,
  parseApiError,
  type ImportQuestionsResponse,
  type QuestionBankActions,
  type TeacherStageWithQuestions,
} from '../types';
import { MonsterPicker } from './StageQuestionManager';

const SAMPLE_EXCEL_TSV = [
  'calculator\tmáy tính bỏ túi',
  'compass\tcom-pa vẽ hình tròn',
  'school uniform\tđồng phục học sinh',
  'boarding school\ttrường nội trú',
  'friendly and creative\tthân thiện và sáng tạo',
].join('\n');

const SAMPLE_WORD_MCQ = [
  'Câu 1: Duy usually ______ to school with his best friend.',
  'A. walk',
  'B. walks',
  'C. walking',
  'D. to walk',
  'Đáp án: B',
  'Giải thích: Chủ ngữ số ít "Duy" đi với "usually" (Hiện tại đơn) nên động từ thêm -s.',
  '',
  'Câu 2: Listen! Someone ______ at the classroom door.',
  'A. knocks',
  'B. knock',
  'C. is knocking',
  'D. knocked',
  'Đáp án: C',
  'Giải thích: Có từ cảm thán "Listen!" chỉ hành động đang xảy ra → dùng Hiện tại tiếp diễn.',
].join('\n');

const SAMPLES = [
  { name: 'Excel', text: SAMPLE_EXCEL_TSV },
  { name: 'Word', text: SAMPLE_WORD_MCQ },
  { name: 'CSV', text: 'prompt,answer,options\nShe ___ to school.,goes,go|goes|went|going' },
  {
    name: 'JSON',
    text: JSON.stringify(
      [
        {
          questionType: 'typing',
          prompt: 'Quả táo trong tiếng Anh là gì?',
          correctAnswer: 'apple',
          acceptedAnswers: ['an apple'],
          explanationVi: '“apple” nghĩa là quả táo.',
        },
        {
          questionType: 'word_order',
          prompt: 'Sắp xếp câu',
          correctAnswer: 'I love my school.',
        },
      ],
      null,
      2,
    ),
  },
];

function normalizeImportHeader(line: string) {
  const [prompt, answer] = line.split(/[,;\t]/, 2).map(normalizeEnglishAnswer);
  if (
    !answer ||
    !/^(prompt|question|cau[ _]hoi|english(?:[ _]word)?|word|tu[ _]vung|vocabulary)$/.test(prompt)
  ) {
    return null;
  }
  const normalized = line.replaceAll('_', ' ').replace(/\bcorrect answer\b/i, 'correct_answer');
  return parseImportedQuestions(normalized).length === 0 ? normalized : null;
}

function validateImport(rawText: string) {
  let text = rawText.trim();
  const errors: string[] = [];
  if (!text) return { questions: [], errors };
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const json = JSON.parse(text);
      const items: unknown[] = Array.isArray(json) ? json : json?.questions;
      if (!Array.isArray(items))
        return { questions: [], errors: ['JSON cần một mảng câu hỏi hoặc trường questions.'] };
      items.forEach((item, index) => {
        const row = item as Record<string, unknown> | null;
        const prompt = String(row?.prompt ?? row?.question ?? '').trim();
        const answer = String(
          row?.correctAnswer ?? row?.correct_answer ?? row?.answer ?? '',
        ).trim();
        if (!prompt || !answer) {
          errors.push(`Mục ${index + 1} thiếu đề bài hoặc đáp án.`);
        }
      });
      if (items.length === errors.length)
        return { questions: [], errors: errors.length ? errors : ['Danh sách JSON trống.'] };
    } catch {
      return {
        questions: [],
        errors: ['Cú pháp JSON chưa hợp lệ. Hãy kiểm tra dấu ngoặc và dấu nháy.'],
      };
    }
  } else {
    const lines = rawText.split(/\r?\n/);
    const starts = lines.flatMap((line, i) =>
      /^\s*(?:Câu\s*\d+|Question\s*\d+|\d+\s*[.)])(?:\s*[:.)-]|\s+)/i.test(line) ? [i] : [],
    );
    if (starts.length && /(?:Đáp\s*án|Answer|Key)\s*[:=-]|\*?[A-D][.)]\s+/i.test(text)) {
      starts.forEach((start, index) => {
        const block = lines.slice(start, starts[index + 1]).join('\n');
        if (
          !/(?:Đáp\s*án(?:\s*đúng)?|Answer|Key)\s*[:=-]\s*\S|\*[A-D][.)]\s+\S/i.test(block) ||
          !parseImportedQuestions(block).length
        ) {
          errors.push(`Dòng ${start + 1} thiếu câu hỏi hoặc đáp án.`);
        }
      });
    } else {
      let first = true;
      lines.forEach((line, i) => {
        if (!line.trim() || line.trimStart().startsWith('#')) return;
        const header = first ? normalizeImportHeader(line) : null;
        first = false;
        if (header !== null) {
          lines[i] = header;
          text = lines.join('\n').trim();
        } else if (!parseImportedQuestions(line).length) {
          errors.push(`Dòng ${i + 1} cần đủ hai cột hoặc một cặp từ và nghĩa.`);
        }
      });
    }
  }
  const questions = parseImportedQuestions(text);
  if (!questions.length && !errors.length)
    errors.push('Chưa nhận diện được câu hỏi. Hãy kiểm tra lại theo mẫu.');
  return { questions, errors, importText: text };
}

interface BulkImportProps extends QuestionBankActions {
  stages: TeacherStageWithQuestions[];
  selectedStageId?: string;
  onClose: () => void;
  onImported: (stageId: string) => void;
}

export function BulkQuestionImportModal({
  stages,
  selectedStageId,
  onClose,
  onImported,
  onRefreshStages,
  onNotify,
}: BulkImportProps) {
  const targets = stages.filter((stage) => !stage.isRoyalArena);
  const [stageId, setStageId] = useState(
    selectedStageId
      ? (targets.find((stage) => stage.id === selectedStageId)?.id ?? targets[0]?.id ?? '')
      : (targets[0]?.id ?? ''),
  );
  const [targetMode, setTargetMode] = useState<'existing' | 'new'>(
    targets.length ? 'existing' : 'new',
  );
  const [newStageTitle, setNewStageTitle] = useState('');
  const [newMonsterName, setNewMonsterName] = useState('Người Đá Phấn Trắng');
  const [newMonsterSprite, setNewMonsterSprite] = useState<MonsterSpriteId>('chalk-golem');
  const [rawText, setRawText] = useState('');
  const [reading, setReading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState('');
  const { questions, errors, importText } = useMemo(() => validateImport(rawText), [rawText]);
  const busy = reading || isImporting;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isImporting) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isImporting, onClose]);

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setReading(true);
    setError('');
    try {
      setRawText(await file.text());
    } catch {
      setError('Không thể đọc tệp. Hãy chọn tệp văn bản UTF-8 hoặc dán trực tiếp.');
    } finally {
      setReading(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !importText || !questions.length || errors.length) return;
    if (targetMode === 'existing' && !targets.some((stage) => stage.id === stageId)) {
      return setError('Vui lòng chọn ải đích để thêm câu hỏi.');
    }
    if (targetMode === 'new' && !newStageTitle.trim())
      return setError('Vui lòng đặt tên cho ải mới.');

    setIsImporting(true);
    setError('');
    try {
      const payload: ImportQuestionsRequest =
        targetMode === 'existing'
          ? { stageId, rawText: importText }
          : {
              newStageTitle: newStageTitle.trim(),
              monsterName: newMonsterName.trim() || 'Thủ Lĩnh Đề Kiểm Tra',
              monsterSprite: newMonsterSprite,
              rawText: importText,
            };
      const res = await fetch('/api/teacher/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setError(await parseApiError(res, 'Không thể nhập câu hỏi. Hãy kiểm tra định dạng.'));
        return;
      }
      const result = (await res.json()) as ImportQuestionsResponse;
      await onRefreshStages();
      onImported(result.stageId);
      onNotify('success', `Đã nhập thành công ${result.importedCount} câu hỏi.`);
    } catch {
      setError('Mất kết nối khi nhập đề. Hãy kiểm tra danh sách trước khi thử lại.');
    } finally {
      setIsImporting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isImporting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-import-title"
        className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white text-stone-900 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-6 py-4">
          <div>
            <h2 id="bulk-import-title" className="text-base font-semibold text-stone-900">
              Nhập câu hỏi từ Word / Excel
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Dán trực tiếp nội dung từ Word, Excel hoặc tải tệp CSV, TSV, JSON, TXT.
            </p>
          </div>
          <button
            type="button"
            disabled={isImporting}
            onClick={onClose}
            aria-label="Đóng"
            className="cursor-pointer rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700 disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        <form
          id="bulk-import"
          onSubmit={submit}
          className="grid grid-cols-1 gap-6 overflow-y-auto p-6 lg:grid-cols-12"
        >
          <fieldset disabled={busy} className="min-w-0 space-y-4 lg:col-span-7">
            <div className="inline-flex rounded-xl bg-stone-100 p-1">
              <button
                type="button"
                aria-pressed={targetMode === 'existing'}
                disabled={!targets.length}
                onClick={() => setTargetMode('existing')}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  targetMode === 'existing'
                    ? 'bg-white font-semibold text-stone-900 shadow-xs'
                    : 'font-medium text-stone-600 hover:text-stone-900'
                }`}
              >
                Thêm vào ải có sẵn
              </button>
              <button
                type="button"
                aria-pressed={targetMode === 'new'}
                onClick={() => setTargetMode('new')}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs transition-colors ${
                  targetMode === 'new'
                    ? 'bg-white font-semibold text-stone-900 shadow-xs'
                    : 'font-medium text-stone-600 hover:text-stone-900'
                }`}
              >
                Tạo ải mới
              </button>
            </div>

            {targetMode === 'existing' ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="import-stage-select"
                  className="block text-sm font-medium text-stone-700"
                >
                  Ải nhận câu hỏi
                </label>
                <select
                  id="import-stage-select"
                  value={stageId}
                  onChange={(e) => setStageId(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
                >
                  <option value="" disabled>
                    Chọn một ải
                  </option>
                  {targets.map((stage) => (
                    <option key={stage.id} value={stage.id}>
                      {stage.title} ({stage.questions.length} câu)
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="import-new-stage-title"
                    className="block text-sm font-medium text-stone-700"
                  >
                    Tên ải mới
                  </label>
                  <input
                    id="import-new-stage-title"
                    value={newStageTitle}
                    onChange={(e) => setNewStageTitle(e.target.value)}
                    placeholder="Ví dụ: Ôn tập Unit 4"
                    className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
                  />
                </div>
                <details className="rounded-xl border border-stone-200 bg-white p-3.5">
                  <summary className="cursor-pointer text-xs font-medium text-stone-600">
                    Tùy chọn linh vật trong game ({newMonsterName})
                  </summary>
                  <div className="mt-3 space-y-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="import-new-monster-name"
                        className="block text-xs font-medium text-stone-600"
                      >
                        Tên linh vật
                      </label>
                      <input
                        id="import-new-monster-name"
                        value={newMonsterName}
                        onChange={(e) => setNewMonsterName(e.target.value)}
                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
                      />
                    </div>
                    <MonsterPicker
                      sprite={newMonsterSprite}
                      name={newMonsterName}
                      onSprite={setNewMonsterSprite}
                      onName={setNewMonsterName}
                    />
                  </div>
                </details>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="import-raw-textarea"
                  className="block text-sm font-medium text-stone-700"
                >
                  Nội dung câu hỏi
                </label>
                <label
                  htmlFor="import-file"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50"
                >
                  <Upload size={13} /> Tải tệp (.csv, .tsv, .json, .txt)
                  <input
                    type="file"
                    id="import-file"
                    accept=".csv,.tsv,.json,.txt"
                    onChange={readFile}
                    className="sr-only"
                  />
                </label>
              </div>
              <textarea
                id="import-raw-textarea"
                rows={8}
                value={rawText}
                placeholder="Dán câu hỏi trắc nghiệm từ Word hoặc bảng 2 cột từ Excel vào đây..."
                onChange={(e) => setRawText(e.target.value)}
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none ${
                  errors.length > 0
                    ? 'border-red-300 focus:border-red-500'
                    : 'border-stone-200 focus:border-stone-900'
                }`}
              />
              {rawText && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setRawText('')}
                    className="cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700"
                  >
                    Xóa nội dung
                  </button>
                </div>
              )}
            </div>

            <details className="rounded-xl border border-stone-200 bg-stone-50/50 p-3.5">
              <summary className="cursor-pointer text-xs font-medium text-stone-700">
                Xem mẫu cú pháp (Word, Excel, CSV, JSON)
              </summary>
              <div className="mt-3 space-y-3 text-xs text-stone-600">
                <p>
                  Với Excel, dán trực tiếp 2 cột (từ tiếng Anh và nghĩa). Với Word, ghi{' '}
                  <code className="rounded bg-stone-200/70 px-1 py-0.5">Đáp án: A</code> sau các lựa
                  chọn.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLES.map(({ name, text }) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setRawText(text)}
                      className="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-100"
                    >
                      Chèn mẫu {name}
                    </button>
                  ))}
                </div>
              </div>
            </details>
          </fieldset>

          <section className="flex min-w-0 flex-col space-y-3 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-stone-900">Xem trước</h3>
              <span
                role="status"
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  errors.length > 0
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : questions.length > 0
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : 'border-stone-200 bg-stone-100 text-stone-600'
                }`}
              >
                {reading
                  ? 'Đang đọc tệp…'
                  : errors.length > 0
                    ? `${errors.length} lỗi cần sửa`
                    : `${questions.length} câu hợp lệ`}
              </span>
            </div>

            {!rawText.trim() ? (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-stone-200 bg-stone-50/50 p-6 text-center text-xs text-stone-500">
                Dán nội dung hoặc chọn tệp để kiểm tra câu hỏi và đáp án trước khi lưu.
              </div>
            ) : (
              <div className="max-h-[46dvh] space-y-2.5 overflow-y-auto pr-1 wrap-anywhere">
                {errors.map((message) => (
                  <p
                    key={message}
                    className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                  >
                    {message}
                  </p>
                ))}
                {questions.map((item, index) => (
                  <article
                    key={index}
                    className="space-y-2 rounded-xl border border-stone-200 bg-stone-50/50 p-3.5"
                  >
                    <div className="flex items-center gap-2 text-xs text-stone-500">
                      <span className="font-semibold text-stone-700">Câu #{index + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span className="rounded-md bg-stone-200/70 px-1.5 py-0.5 font-medium text-stone-600">
                        {getQuestionTypeLabelVi(item.questionType)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-stone-900">{item.prompt}</p>
                    {item.questionType === 'multiple_choice' && item.options?.length ? (
                      <div className="grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
                        {item.options.map((option, optIdx) => {
                          const letter = String.fromCharCode(65 + optIdx);
                          const isCorrect =
                            normalizeEnglishAnswer(option) ===
                            normalizeEnglishAnswer(item.correctAnswer);
                          return (
                            <span
                              key={optIdx}
                              className={`rounded-lg border px-2.5 py-1.5 ${
                                isCorrect
                                  ? 'border-emerald-300 bg-emerald-50 font-medium text-emerald-900'
                                  : 'border-stone-200 bg-white text-stone-600'
                              }`}
                            >
                              {isCorrect ? `✓ ${letter}. ${option}` : `${letter}. ${option}`}
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-stone-500">
                          {item.questionType === 'typing' ? 'Học sinh cần gõ:' : 'Đáp án:'}
                        </span>
                        <span
                          className={`rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-900 ${
                            item.questionType === 'typing' ? 'font-mono' : ''
                          }`}
                        >
                          {item.correctAnswer}
                        </span>
                        {item.questionType === 'typing' &&
                          item.acceptedAnswers?.map((alias, aliasIdx) => (
                            <span
                              key={`${alias}-${aliasIdx}`}
                              className="rounded-md border border-stone-200 bg-white px-1.5 py-0.5 font-mono text-stone-600"
                            >
                              {alias}
                            </span>
                          ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 bg-stone-50/50 px-6 py-4">
          <div className="min-w-0 flex-1">
            {error && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {error}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isImporting}
              className="cursor-pointer rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="bulk-import"
              disabled={busy || !questions.length || errors.length > 0}
              className="cursor-pointer rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isImporting ? 'Đang nhập…' : `Nhập ${questions.length} câu hỏi`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
