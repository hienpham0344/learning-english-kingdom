'use client';

import { useState, type FormEvent } from 'react';
import { ModalShell } from '@/components/layout/ModalShell';
import {
  PixelBadge,
  PixelButton,
  PixelField,
  PixelInput,
  PixelSelect,
  PixelTextarea,
} from '@/components/pixel/PixelFrame';
import { normalizeEnglishAnswer } from '@/lib/ranking';
import type { QuestionItem, QuestionType, StageSummary } from '@/types/kingdom';
import {
  QUESTION_TYPES,
  deleteQuestion,
  getQuestionTypeBadgeVariant,
  getQuestionTypeLabelVi,
  parseApiError,
  postStageAction,
  type ImportQuestionsResponse,
  type QuestionBankActions,
} from '../types';

interface EditorProps extends QuestionBankActions {
  stage: StageSummary;
  question: QuestionItem | null;
  onClose: () => void;
}

export function QuestionEditorDrawer({
  stage,
  question,
  onRefreshStages,
  onNotify,
  onClose,
}: EditorProps) {
  const [type, setType] = useState<QuestionType>(question?.questionType ?? 'multiple_choice');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const choices = question?.questionType === 'multiple_choice' ? question.options : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (question && question.stageId !== stage.id) {
      return setError('Ải đang chọn đã thay đổi. Hãy đóng và mở lại câu hỏi.');
    }
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    const prompt = text('prompt');
    const correctAnswer = text('correctAnswer');
    const points = Number(text('points'));
    if (!prompt || !correctAnswer) return setError('Vui lòng nhập đề bài và đáp án đúng.');
    if (
      points !== question?.points &&
      (!Number.isInteger(points) || points < 50 || points > 500 || points % 10)
    ) {
      return setError('Điểm phải từ 50 đến 500, theo bước 10 điểm.');
    }

    let options: string[] | null = null;
    if (type === 'multiple_choice') {
      options = data
        .getAll('option')
        .map((value) => String(value).trim())
        .filter(Boolean);
      if (options.length < 2) return setError('Câu trắc nghiệm cần ít nhất 2 phương án.');
      const normalized = options.map(normalizeEnglishAnswer);
      if (new Set(normalized).size !== options.length)
        return setError('Các phương án phải khác nhau.');
      if (!normalized.includes(normalizeEnglishAnswer(correctAnswer))) {
        return setError('Hãy nhập nội dung đáp án đúng trùng với một phương án.');
      }
    } else if (type === 'word_order') {
      if (!/\S+\s+\S+/.test(correctAnswer)) return setError('Câu sắp xếp cần ít nhất hai từ.');
      if (question?.questionType === type && question.correctAnswer === correctAnswer) {
        options = question.options ?? null;
      }
    }

    const payload = {
      questionType: type,
      prompt,
      ttsText: text('ttsText') || null,
      options,
      correctAnswer,
      explanationVi: text('explanationVi') || `Đáp án chính xác là "${correctAnswer}".`,
      points,
    };

    setSaving(true);
    setError('');
    try {
      let inserted: QuestionItem | undefined;
      // add_question ignores grouped word tokens. JSON import preserves these on edits.
      if (type === 'word_order' && options?.length && !stage.isRoyalArena) {
        const res = await fetch('/api/teacher/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stageId: stage.id, rawText: JSON.stringify([payload]) }),
        });
        if (!res.ok) throw new Error(await parseApiError(res, 'Không thể lưu câu hỏi.'));
        inserted = ((await res.json()) as ImportQuestionsResponse).questions[0];
      } else {
        const res = await postStageAction(
          {
            action: 'add_question',
            stageId: stage.id,
            question: payload,
            ...payload,
          },
          'Không thể lưu câu hỏi.',
        );
        inserted = ((await res.json()) as { question: QuestionItem }).question;
      }

      // The stages API has no in-place update. Never remove the original before a verified insert.
      if (question) {
        if (!inserted?.id || inserted.id === question.id || inserted.stageId !== question.stageId) {
          await onRefreshStages();
          onClose();
          onNotify(
            'error',
            'Chưa xác minh được bản mới. Bản cũ được giữ lại, hãy kiểm tra danh sách.',
          );
          return;
        }
        try {
          await deleteQuestion(question.id);
        } catch {
          await onRefreshStages();
          onClose();
          onNotify(
            'error',
            'Đã lưu bản mới nhưng chưa xác nhận được việc xóa bản cũ. Hãy kiểm tra trước khi lưu lại.',
          );
          return;
        }
      }
      await onRefreshStages();
      onClose();
      onNotify(
        'success',
        question ? 'Đã thay thế câu hỏi trong ải.' : 'Đã thêm câu hỏi mới vào ải.',
      );
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Mất kết nối. Hãy kiểm tra danh sách trước khi thử lại.'
          : err instanceof Error
            ? err.message
            : 'Không thể lưu câu hỏi.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell
      open
      size="lg"
      variant="parchment"
      title={question ? 'Sửa câu hỏi' : 'Thêm Câu Hỏi'}
      className="text-sm leading-[1.45] text-[#241307] [&_.font-heading]:leading-[1.4]"
      onClose={saving ? undefined : onClose}
      footer={
        <>
          {error && (
            <p role="alert" className="mb-2 wrap-anywhere font-bold text-rose-900">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <PixelButton variant="wood" onClick={onClose} disabled={saving}>
              Hủy
            </PixelButton>
            <PixelButton type="submit" form="question-editor" variant="gold" disabled={saving}>
              {saving ? 'Đang lưu…' : question ? 'Lưu và thay thế' : 'Lưu câu hỏi'}
            </PixelButton>
          </div>
        </>
      }
    >
      <form id="question-editor" onSubmit={submit} noValidate>
        <fieldset disabled={saving} className="@container min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <PixelBadge variant={getQuestionTypeBadgeVariant(type)}>
              {getQuestionTypeLabelVi(type)}
            </PixelBadge>
            <strong className="wrap-anywhere">{stage.title}</strong>
          </div>
          {question && (
            <p>
              Lưu sẽ tạo câu hỏi mới ở cuối danh sách rồi xóa bản cũ cùng các lời giải AI đã lưu cho
              bản đó.
            </p>
          )}
          <div className="grid gap-3 @[520px]:grid-cols-2">
            <PixelField label="Dạng câu hỏi" htmlFor="question-type">
              <PixelSelect
                id="question-type"
                value={type}
                onChange={(e) => setType(e.target.value as QuestionType)}
              >
                {QUESTION_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {getQuestionTypeLabelVi(value)}
                  </option>
                ))}
              </PixelSelect>
            </PixelField>
            <PixelField label="Điểm" htmlFor="question-points">
              <PixelInput
                id="question-points"
                name="points"
                type="number"
                min={50}
                max={500}
                step={10}
                defaultValue={question?.points ?? 100}
              />
            </PixelField>
          </div>
          <PixelField label="Nội dung câu hỏi" htmlFor="question-prompt">
            <PixelTextarea
              id="question-prompt"
              name="prompt"
              rows={3}
              defaultValue={question?.prompt}
              placeholder="My brother ______ badminton every afternoon."
            />
          </PixelField>
          <div
            className={type === 'multiple_choice' ? 'grid gap-3 @[520px]:grid-cols-2' : 'hidden'}
          >
            {Array.from({ length: Math.max(4, choices?.length ?? 0) }, (_, i) => (
              <PixelField
                key={i}
                label={`Phương án ${String.fromCharCode(65 + i)}`}
                htmlFor={`option-${i}`}
              >
                <PixelInput id={`option-${i}`} name="option" defaultValue={choices?.[i]} />
              </PixelField>
            ))}
          </div>
          <PixelField
            label="Đáp án đúng"
            htmlFor="question-answer"
            hint={
              type === 'multiple_choice'
                ? 'Nhập nguyên văn phương án đúng.'
                : type === 'word_order'
                  ? 'Nhập câu hoàn chỉnh theo đúng thứ tự.'
                  : 'Nhập từ hoặc cụm từ cần ghép.'
            }
          >
            <PixelInput
              id="question-answer"
              name="correctAnswer"
              defaultValue={question?.correctAnswer}
            />
          </PixelField>
          <PixelField label="Câu đọc tiếng Anh (tùy chọn)" htmlFor="question-tts">
            <PixelInput id="question-tts" name="ttsText" defaultValue={question?.ttsText ?? ''} />
          </PixelField>
          <PixelField label="Giải thích bằng tiếng Việt (tùy chọn)" htmlFor="question-explanation">
            <PixelTextarea
              id="question-explanation"
              name="explanationVi"
              rows={3}
              defaultValue={question?.explanationVi}
            />
          </PixelField>
        </fieldset>
      </form>
    </ModalShell>
  );
}
