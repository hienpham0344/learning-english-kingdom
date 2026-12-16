'use client';

import React, { useRef, useState } from 'react';
import { ChevronDown, Loader2, RotateCcw, Sparkles } from 'lucide-react';
import { MONSTER_SPRITE_LIST } from '@/lib/constants';
import type { AiGenerateQuestionsRequest, MonsterSpriteId } from '@/types/kingdom';
import { MonsterPicker, QuestionDetails } from './questions/StageQuestionManager';
import {
  getFallbackMonsterSpriteUrl,
  getWorldMonsterSpriteUrl,
  parseApiError,
  type AiGenerateStageResponse,
} from '@/components/teacher/types';

interface Grade6Preset {
  chipLabel: string;
  stageTitle: string;
  monsterName: string;
  monsterSprite: MonsterSpriteId;
  topic: string;
  description: string;
}

const GRADE_6_PRESETS: Grade6Preset[] = [
  {
    chipLabel: 'Unit 4 · My Neighbourhood',
    stageTitle: 'Unit 4: My Neighbourhood',
    monsterName: 'Yêu Tinh Khu Phố Cổ',
    monsterSprite: 'castle-goblin',
    topic:
      'Unit 4 My Neighbourhood (Tiếng Anh 6 Global Success): từ vựng địa điểm trong khu phố (cathedral, square, art gallery, railway station), tính từ so sánh hơn (noisier, more peaceful, narrower) và câu hỏi chỉ đường.',
    description: 'Từ vựng địa điểm khu phố & So sánh hơn của tính từ ngắn/dài.',
  },
  {
    chipLabel: 'Unit 5 · Natural Wonders',
    stageTitle: 'Unit 5: Natural Wonders of Viet Nam',
    monsterName: 'Người Đá Vịnh Hạ Long',
    monsterSprite: 'chalk-golem',
    topic:
      'Unit 5 Natural Wonders of Viet Nam (Tiếng Anh 6 Global Success): danh từ đếm được và không đếm được, vật dụng du lịch (compass, backpack, suncream, plaster), cấu trúc must / mustn’t.',
    description: 'Danh từ đếm được/không đếm được & Cấu trúc must / mustn’t.',
  },
  {
    chipLabel: 'Unit 6 · Our Tet Holiday',
    stageTitle: 'Unit 6: Our Tet Holiday',
    monsterName: 'Rồng Mùa Xuân',
    monsterSprite: 'present-simple-dragon',
    topic:
      'Unit 6 Our Tet Holiday (Tiếng Anh 6 Global Success): hoạt động ngày Tết (decorate the house, peach blossom, lucky money, family gathering), lời khuyên should / shouldn’t và some / any.',
    description: 'Từ vựng chủ đề Tết cổ truyền, should/shouldn’t & some/any.',
  },
  {
    chipLabel: 'Unit 7 · Television',
    stageTitle: 'Unit 7: Television',
    monsterName: 'Pháp Sư Truyền Hình',
    monsterSprite: 'present-continuous-wizard',
    topic:
      'Unit 7 Television (Tiếng Anh 6 Global Success): các thể loại chương trình TV (comedy, talent show, animated film, educational programme), từ để hỏi Wh-questions và liên từ and / but / so.',
    description: 'Từ vựng chương trình truyền hình, Wh-questions & Liên từ.',
  },
  {
    chipLabel: 'Ôn tập · Hiện tại đơn',
    stageTitle: 'Chuyên đề: Thì Hiện Tại Đơn',
    monsterName: 'Rồng Ngữ Pháp Hiện Tại Đơn',
    monsterSprite: 'present-simple-dragon',
    topic:
      'Ôn tập chuyên sâu Thì Hiện Tại Đơn (Present Simple) lớp 6: chia to be (am/is/are), động từ thường thêm -s/-es, trợ động từ do/does và trạng từ tần suất (always, usually, often, never).',
    description: 'Chuyên đề củng cố Present Simple và trạng từ chỉ tần suất.',
  },
  {
    chipLabel: 'Ôn tập · Hiện tại tiếp diễn',
    stageTitle: 'Chuyên đề: Hiện Tại Tiếp Diễn',
    monsterName: 'Phù Thủy Đang Hành Động',
    monsterSprite: 'present-continuous-wizard',
    topic:
      'Ôn tập chuyên sâu Hiện Tại Tiếp Diễn (Present Continuous) và phân biệt với Hiện Tại Đơn lớp 6: dấu hiệu now, at the moment, Look!, Listen! và quy tắc thêm đuôi -ing.',
    description: 'Phân biệt Present Continuous với Present Simple trong ngữ cảnh.',
  },
];

const QUESTION_COUNTS = [5, 8, 10, 12, 15];

function deriveStageTitle(rawTopic: string): string {
  const firstLine = rawTopic
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s\-*•]+/, '').trim())
    .find(Boolean);
  if (!firstLine) return 'Ải ôn tập Tiếng Anh 6';
  if (firstLine.length <= 48) return firstLine;
  const sliced = firstLine.slice(0, 48);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

interface AiStageGeneratorTabProps {
  onStageCreated: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onOpenStageLibrary?: () => void;
}

export function AiStageGeneratorTab({
  onStageCreated,
  onNotify,
  onOpenStageLibrary,
}: AiStageGeneratorTabProps) {
  const topicInputRef = useRef<HTMLTextAreaElement>(null);
  const [selectedPresetLabel, setSelectedPresetLabel] = useState<string | null>(null);
  const [topic, setTopic] = useState<string>('');
  const [topicError, setTopicError] = useState<string | null>(null);
  const [stageTitle, setStageTitle] = useState<string>('');
  const [isStageTitleCustom, setIsStageTitleCustom] = useState<boolean>(false);
  const [monsterName, setMonsterName] = useState<string>(MONSTER_SPRITE_LIST[0].nameVi);
  const [monsterSprite, setMonsterSprite] = useState<MonsterSpriteId>(MONSTER_SPRITE_LIST[0].id);
  const [isMonsterCustom, setIsMonsterCustom] = useState<boolean>(false);
  const [description, setDescription] = useState<string>('');
  const [isDescriptionCustom, setIsDescriptionCustom] = useState<boolean>(false);
  const [questionCount, setQuestionCount] = useState<number>(8);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generatedResult, setGeneratedResult] = useState<AiGenerateStageResponse | null>(null);

  const defaultMonster =
    MONSTER_SPRITE_LIST.find((m) => m.id === monsterSprite) ?? MONSTER_SPRITE_LIST[0];
  const autoTitlePreview = topic.trim() ? deriveStageTitle(topic) : 'Tự đặt theo chủ đề';
  const previewStageTitle = stageTitle.trim() || autoTitlePreview;
  const previewMonsterName = monsterName.trim() || defaultMonster.nameVi;
  const hasAnyInput = Boolean(
    topic.trim() || stageTitle.trim() || description.trim() || selectedPresetLabel || isMonsterCustom,
  );

  const handleSelectPreset = (preset: Grade6Preset) => {
    setSelectedPresetLabel(preset.chipLabel);
    setTopic(preset.topic);
    setTopicError(null);
    setStageTitle(preset.stageTitle);
    setIsStageTitleCustom(false);
    setMonsterName(preset.monsterName);
    setMonsterSprite(preset.monsterSprite);
    setIsMonsterCustom(false);
    setDescription(preset.description);
    setIsDescriptionCustom(false);
  };

  const handleTopicChange = (nextTopic: string) => {
    setTopic(nextTopic);
    if (nextTopic.trim() && topicError) {
      setTopicError(null);
    }
    if (selectedPresetLabel !== null) {
      setSelectedPresetLabel(null);
      if (!isStageTitleCustom) {
        setStageTitle('');
      }
      if (!isDescriptionCustom) {
        setDescription('');
      }
      if (!isMonsterCustom) {
        setMonsterSprite(MONSTER_SPRITE_LIST[0].id);
        setMonsterName(MONSTER_SPRITE_LIST[0].nameVi);
      }
    }
  };

  const handleStageTitleChange = (nextTitle: string) => {
    setStageTitle(nextTitle);
    setIsStageTitleCustom(nextTitle.trim().length > 0);
  };

  const handleDescriptionChange = (nextDescription: string) => {
    setDescription(nextDescription);
    setIsDescriptionCustom(nextDescription.trim().length > 0);
  };

  const handleMonsterSpriteChange = (nextSprite: MonsterSpriteId) => {
    setMonsterSprite(nextSprite);
    setIsMonsterCustom(true);
  };

  const handleMonsterNameChange = (nextName: string) => {
    setMonsterName(nextName);
    setIsMonsterCustom(true);
  };

  const handleResetBlank = () => {
    setSelectedPresetLabel(null);
    setTopic('');
    setTopicError(null);
    setStageTitle('');
    setIsStageTitleCustom(false);
    setDescription('');
    setIsDescriptionCustom(false);
    setMonsterSprite(MONSTER_SPRITE_LIST[0].id);
    setMonsterName(MONSTER_SPRITE_LIST[0].nameVi);
    setIsMonsterCustom(false);
  };

  const handleGenerate = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedTopic = topic.trim();
    if (!trimmedTopic) {
      setTopicError('Vui lòng chọn một bài mẫu hoặc nhập chủ đề cần ra đề.');
      topicInputRef.current?.focus();
      return;
    }

    setTopicError(null);
    setIsGenerating(true);
    try {
      const payload: AiGenerateQuestionsRequest = {
        topic: trimmedTopic,
        stageTitle: stageTitle.trim() || deriveStageTitle(trimmedTopic),
        monsterName: monsterName.trim() || defaultMonster.nameVi,
        monsterSprite,
        description: description.trim() || undefined,
        questionCount,
      };

      const res = await fetch('/api/teacher/ai-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const msg = await parseApiError(
          res,
          'Không thể khởi tạo bộ câu hỏi lúc này. Vui lòng thử lại.',
        );
        onNotify('error', msg);
        return;
      }

      const result = (await res.json()) as AiGenerateStageResponse;
      setGeneratedResult(result);
      await onStageCreated();
      onNotify(
        'success',
        `Đã khởi tạo ải “${result.stage.title}” gồm ${result.questions.length} câu hỏi.`,
      );
    } catch {
      onNotify('error', 'Không thể kết nối máy chủ khi khởi tạo đề.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <form
        onSubmit={handleGenerate}
        className="space-y-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight text-stone-900">
              Soạn ải theo chủ đề
            </h2>
            <p className="text-sm text-stone-500">
              Chọn bài mẫu Tiếng Anh 6 hoặc nhập nội dung muốn ôn tập để tạo bộ câu hỏi.
            </p>
          </div>
          {hasAnyInput && (
            <button
              type="button"
              onClick={handleResetBlank}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:outline-none"
            >
              <RotateCcw size={13} aria-hidden="true" />
              Làm mới
            </button>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="ai-topic-input" className="block text-sm font-medium text-stone-700">
            Chủ đề, từ vựng hoặc ngữ pháp
          </label>
          <textarea
            ref={topicInputRef}
            id="ai-topic-input"
            rows={3}
            value={topic}
            aria-invalid={Boolean(topicError)}
            aria-describedby={topicError ? 'ai-topic-error' : undefined}
            onChange={(e) => handleTopicChange(e.target.value)}
            placeholder="Ví dụ: Unit 4 My Neighbourhood — từ vựng địa điểm trong khu phố, tính từ so sánh hơn và câu hỏi chỉ đường…"
            className={`w-full resize-y rounded-xl border bg-white px-3.5 py-2.5 text-sm leading-relaxed text-stone-900 placeholder:text-stone-400 focus:outline-none ${
              topicError
                ? 'border-rose-400 focus:border-rose-600'
                : 'border-stone-200 focus:border-stone-900'
            }`}
          />
          {topicError && (
            <p id="ai-topic-error" role="alert" className="text-xs font-medium text-rose-600">
              {topicError}
            </p>
          )}

          <div
            className="flex flex-wrap items-center gap-1.5 pt-1"
            role="group"
            aria-label="Gợi ý bài học SGK Tiếng Anh 6"
          >
            <span className="mr-1 text-xs text-stone-400">Gợi ý nhanh:</span>
            {GRADE_6_PRESETS.map((preset) => {
              const isSelected = selectedPresetLabel === preset.chipLabel;
              return (
                <button
                  key={preset.chipLabel}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectPreset(preset)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:outline-none ${
                    isSelected
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-200 bg-stone-50 text-stone-600 hover:border-stone-300 hover:bg-stone-100 hover:text-stone-900'
                  }`}
                >
                  {preset.chipLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <fieldset className="flex flex-wrap items-center gap-3">
            <legend className="sr-only">Số lượng câu hỏi</legend>
            <span aria-hidden="true" className="text-sm font-medium text-stone-700">
              Số câu hỏi
            </span>
            <div className="inline-flex flex-wrap rounded-xl bg-stone-100 p-1">
              {QUESTION_COUNTS.map((count) => {
                const isSelected = questionCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setQuestionCount(count)}
                    className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:outline-none ${
                      isSelected
                        ? 'bg-white font-semibold text-stone-900 shadow-xs'
                        : 'font-medium text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {count} câu
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>

        <div className="overflow-hidden rounded-xl border border-stone-200/90 bg-stone-50/60">
          <button
            type="button"
            aria-expanded={showAdvanced}
            aria-controls="ai-advanced-options"
            onClick={() => setShowAdvanced((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-stone-100/80 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-stone-900 focus-visible:outline-none"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                key={monsterSprite}
                src={getWorldMonsterSpriteUrl(monsterSprite)}
                alt=""
                aria-hidden="true"
                onError={({ currentTarget }) => {
                  const fallback = getFallbackMonsterSpriteUrl(monsterSprite);
                  if (currentTarget.getAttribute('src') !== fallback) {
                    currentTarget.src = fallback;
                  }
                }}
                className="size-7 shrink-0 object-contain [image-rendering:pixelated]"
              />
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-sm font-medium text-stone-700">Tên ải &amp; linh vật</span>
                <span className="truncate text-xs text-stone-500">
                  {previewStageTitle} · {previewMonsterName}
                </span>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-stone-500">
              {showAdvanced ? 'Thu gọn' : 'Tùy chỉnh'}
              <ChevronDown
                size={15}
                aria-hidden="true"
                className={showAdvanced ? 'rotate-180 transition-transform' : 'transition-transform'}
              />
            </span>
          </button>

          {showAdvanced && (
            <div
              id="ai-advanced-options"
              className="space-y-4 border-t border-stone-200/80 bg-white p-4"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="ai-stage-title"
                    className="block text-sm font-medium text-stone-700"
                  >
                    Tên ải trên bản đồ
                  </label>
                  <input
                    id="ai-stage-title"
                    value={stageTitle}
                    onChange={(e) => handleStageTitleChange(e.target.value)}
                    placeholder={
                      topic.trim() ? deriveStageTitle(topic) : 'Unit 4: My Neighbourhood'
                    }
                    className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="ai-monster-name"
                    className="block text-sm font-medium text-stone-700"
                  >
                    Tên linh vật canh ải
                  </label>
                  <input
                    id="ai-monster-name"
                    value={monsterName}
                    onChange={(e) => handleMonsterNameChange(e.target.value)}
                    placeholder={defaultMonster.nameVi}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ai-stage-desc" className="block text-sm font-medium text-stone-700">
                  Giới thiệu ngắn (tùy chọn)
                </label>
                <input
                  id="ai-stage-desc"
                  value={description}
                  onChange={(e) => handleDescriptionChange(e.target.value)}
                  placeholder="Tự động tóm tắt từ nội dung bài học nếu để trống"
                  className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
                />
              </div>

              <MonsterPicker
                sprite={monsterSprite}
                name={monsterName}
                onName={handleMonsterNameChange}
                onSprite={handleMonsterSpriteChange}
              />
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-stone-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-stone-500">
            Ải tạo xong sẽ mở ngay trên bản đồ và lưu trong Ngân hàng đề.
          </p>
          <button
            type="submit"
            disabled={isGenerating}
            className="inline-flex w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-stone-800 focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {isGenerating ? (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles size={16} aria-hidden="true" />
            )}
            {isGenerating ? `Đang tạo ${questionCount} câu…` : `Tạo ải (${questionCount} câu)`}
          </button>
        </div>
      </form>

      {generatedResult && (
        <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs wrap-anywhere sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-stone-900">
                  {generatedResult.stage.title}
                </h3>
                <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                  Đã tạo {generatedResult.questions.length} câu
                </span>
              </div>
              <p className="text-xs text-stone-500">{generatedResult.stage.monsterName}</p>
            </div>
            {onOpenStageLibrary && (
              <button
                type="button"
                onClick={onOpenStageLibrary}
                className="cursor-pointer rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50 hover:text-stone-900 focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:outline-none"
              >
                Mở ngân hàng đề
              </button>
            )}
          </div>
          <div className="max-h-[60dvh] space-y-2.5 overflow-y-auto pr-1">
            {generatedResult.questions.map((q, index) => (
              <QuestionDetails key={q.id} question={q} index={index} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
