'use client';

import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { ModalShell } from '@/components/layout/ModalShell';
import {
  PixelBadge,
  PixelButton,
  PixelField,
  PixelInput,
  PixelSectionHeader,
  PixelSelect,
  PixelTextarea,
} from '@/components/pixel/PixelFrame';
import { parseImportedQuestions } from '@/lib/import-parser';
import { normalizeEnglishAnswer } from '@/lib/ranking';
import type { ImportQuestionsRequest, MonsterSpriteId } from '@/types/kingdom';
import {
  getQuestionTypeBadgeVariant,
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
    name: 'JSON (Gõ chữ + Sắp xếp)',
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
  // Let the shared parser check the second column and distinguish headers from vocabulary.
  const normalized = line.replaceAll('_', ' ').replace(/\bcorrect answer\b/i, 'correct_answer');
  return parseImportedQuestions(normalized).length === 0 ? normalized : null;
}

function validateImport(rawText: string) {
  let text = rawText.trim();
  const errors: string[] = [];
  if (!text) return { questions: [], errors };
  // Use the server's parser on the whole document to retain context-dependent distractors.
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const json = JSON.parse(text);
      const items: unknown[] = Array.isArray(json) ? json : json?.questions;
      if (!Array.isArray(items))
        return { questions: [], errors: ['JSON cần một mảng câu hỏi hoặc trường questions.'] };
      items.forEach((item, index) => {
        // Do not let invalid JSON rows fall through to the parser's delimited-text fallback.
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
      ? (targets.find((stage) => stage.id === selectedStageId)?.id ?? '')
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
      onNotify('success', `Đã lưu thành công ${result.importedCount} câu hỏi vào ngân hàng đề.`);
    } catch {
      setError('Mất kết nối khi nhập đề. Hãy kiểm tra danh sách trước khi thử lại.');
    } finally {
      setIsImporting(false);
    }
  }

  return (
    <ModalShell
      open
      size="xl"
      variant="parchment"
      title="Nhập từ Word / Excel"
      onClose={isImporting ? undefined : onClose}
      className="text-sm leading-[1.45] text-[#241307] [&_.font-heading]:leading-[1.4]"
      footer={
        <>
          {error && (
            <p role="alert" className="mb-2 font-bold text-rose-900">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <PixelButton variant="wood" onClick={onClose} disabled={isImporting}>
              Hủy
            </PixelButton>
            <PixelButton
              type="submit"
              form="bulk-import"
              variant="gold"
              disabled={busy || !questions.length || errors.length > 0}
            >
              {isImporting ? 'Đang nhập…' : `Nhập ${questions.length} câu hỏi`}
            </PixelButton>
          </div>
        </>
      }
    >
      <div className="@container space-y-4 text-[#241307]">
        <form
          id="bulk-import"
          onSubmit={submit}
          className="grid grid-cols-1 @[760px]:grid-cols-12 gap-5 items-start"
        >
          <fieldset disabled={busy} className="@[760px]:col-span-7 min-w-0 space-y-4">
            <div className="flex flex-wrap gap-2">
              <PixelButton
                variant={targetMode === 'existing' ? 'gold' : 'tile'}
                aria-pressed={targetMode === 'existing'}
                disabled={!targets.length}
                onClick={() => setTargetMode('existing')}
              >
                Ải có sẵn
              </PixelButton>
              <PixelButton
                variant={targetMode === 'new' ? 'gold' : 'tile'}
                aria-pressed={targetMode === 'new'}
                onClick={() => setTargetMode('new')}
              >
                Tạo ải mới
              </PixelButton>
            </div>
            {targetMode === 'existing' ? (
              <PixelField
                label="Ải nhận câu hỏi"
                htmlFor="import-stage-select"
                hint="Đấu Trường Hoàng Gia tự tổng hợp đề từ các ải thường."
              >
                <PixelSelect
                  id="import-stage-select"
                  value={stageId}
                  onChange={(e) => setStageId(e.target.value)}
                >
                  <option value="" disabled>
                    Chọn một ải thường
                  </option>
                  {targets.map((stage) => (
                    <option key={stage.id} value={stage.id}>
                      {stage.title} ({stage.questions.length} câu)
                    </option>
                  ))}
                </PixelSelect>
              </PixelField>
            ) : (
              <>
                <PixelField label="Tên ải mới" htmlFor="import-new-stage-title">
                  <PixelInput
                    id="import-new-stage-title"
                    value={newStageTitle}
                    onChange={(e) => setNewStageTitle(e.target.value)}
                  />
                </PixelField>
                <PixelField label="Tên linh vật" htmlFor="import-new-monster-name">
                  <PixelInput
                    id="import-new-monster-name"
                    value={newMonsterName}
                    onChange={(e) => setNewMonsterName(e.target.value)}
                  />
                </PixelField>
                <MonsterPicker
                  sprite={newMonsterSprite}
                  name={newMonsterName}
                  onSprite={setNewMonsterSprite}
                  onName={setNewMonsterName}
                />
              </>
            )}
            <PixelField label="Chọn tệp CSV, TSV, JSON hoặc TXT" htmlFor="import-file">
              <PixelInput
                type="file"
                id="import-file"
                accept=".csv,.tsv,.json,.txt"
                onChange={readFile}
                className="min-w-0 file:mr-2 file:font-bold"
              />
            </PixelField>
            <PixelField label="Hoặc dán đề từ Word, Excel" htmlFor="import-raw-textarea">
              <PixelTextarea
                id="import-raw-textarea"
                rows={8}
                value={rawText}
                hasError={errors.length > 0}
                placeholder="Dán từ tiếng Anh và nghĩa tiếng Việt, mỗi cặp một dòng…"
                onChange={(e) => setRawText(e.target.value)}
              />
            </PixelField>
            {rawText && (
              <PixelButton size="sm" variant="tile" onClick={() => setRawText('')}>
                Xóa trắng
              </PixelButton>
            )}
            <details className="border-t-2 border-[#c8a97e] pt-3">
              <summary className="cursor-pointer font-bold">Mẫu cú pháp và cách nhập</summary>
              <p className="my-2">
                Ngăn cách hai cột Excel bằng Tab. Với đề Word, ghi đáp án sau từng câu. Chèn mẫu sẽ
                thay nội dung đang nhập.
              </p>
              {SAMPLES.map(({ name, text }) => (
                <div key={name} className="mt-3 space-y-2">
                  <PixelButton variant="wood" size="sm" onClick={() => setRawText(text)}>
                    Chèn mẫu {name}
                  </PixelButton>
                  <pre className="whitespace-pre-wrap wrap-anywhere bg-[#f6e7c8] p-2 font-sans">
                    {text}
                  </pre>
                </div>
              ))}
            </details>
          </fieldset>
          <section className="@[760px]:col-span-5 min-w-0 space-y-3">
            <PixelSectionHeader title="Kiểm tra đề" />
            <div role="status" className="flex flex-wrap gap-2">
              <PixelBadge variant={errors.length ? 'crimson' : 'emerald'}>
                {questions.length} câu · {errors.length} lỗi
              </PixelBadge>
              {reading && 'Đang đọc tệp…'}
            </div>
            {!rawText.trim() && <p>Chọn tệp hoặc dán nội dung để xem trước từng câu và đáp án.</p>}
            <div className="max-h-[45dvh] overflow-y-auto divide-y-2 divide-[#c8a97e]/50 pr-1 wrap-anywhere">
              {errors.map((message) => (
                <p key={message} className="py-2 font-bold text-rose-900">
                  {message}
                </p>
              ))}
              {questions.map((item, index) => (
                <article key={index} className="space-y-1.5 py-3">
                  <PixelBadge variant={getQuestionTypeBadgeVariant(item.questionType)} size="sm">
                    #{index + 1} · {getQuestionTypeLabelVi(item.questionType)}
                  </PixelBadge>
                  <p className="font-bold text-[#1c130d]">{item.prompt}</p>
                  {item.questionType === 'multiple_choice' && item.options?.length ? (
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      {item.options.map((option, optIdx) => {
                        const isCorrect =
                          normalizeEnglishAnswer(option) ===
                          normalizeEnglishAnswer(item.correctAnswer);
                        return (
                          <span
                            key={optIdx}
                            className={`rounded-[2px] border px-2 py-0.5 font-bold ${
                              isCorrect
                                ? 'border-[#065f46] bg-[#d1fae5] text-[#022c22]'
                                : 'border-[#c8a97e] bg-[#fff8e7] text-[#4a3321]'
                            }`}
                          >
                            {String.fromCharCode(65 + optIdx)}. {option}
                            {isCorrect ? ' ✓' : ''}
                          </span>
                        );
                      })}
                    </div>
                  ) : null}
                  <p className="font-bold text-emerald-900">
                    {item.questionType === 'typing' ? 'Gõ chính xác · ' : 'Đáp án · '}
                    <span className={item.questionType === 'typing' ? 'font-mono' : ''}>
                      {item.correctAnswer}
                    </span>
                  </p>
                  {item.questionType === 'typing' && item.acceptedAnswers?.length ? (
                    <div className="flex flex-wrap items-center gap-1 text-xs">
                      <span className="font-bold text-[#5c351f]">Chấp nhận thêm:</span>
                      {item.acceptedAnswers.map((alias, aliasIdx) => (
                        <span
                          key={`${alias}-${aliasIdx}`}
                          className="rounded-[2px] border border-[#047857] bg-[#ecfdf5] px-1.5 py-0.5 font-mono font-bold text-[#022c22]"
                        >
                          {alias}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          </section>
        </form>
      </div>
    </ModalShell>
  );
}
