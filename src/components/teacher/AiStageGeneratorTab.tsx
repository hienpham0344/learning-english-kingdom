'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BookOpen, Sparkles, Swords } from 'lucide-react';
import type {
  AiGenerateQuestionsRequest,
  MonsterSpriteId,
} from '@/types/kingdom';
import { MONSTER_SPRITE_LIST, getMonsterSpriteUrl } from '@/lib/constants';
import { QuestionDetails } from '@/components/teacher/QuestionBankImportTab';
import { type AiGenerateStageResponse, parseApiError } from '@/components/teacher/types';

const fieldClassName =
  'w-full rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none';
const labelClassName = 'mb-2 block text-sm font-medium text-slate-200';

interface Grade6Preset {
  label: string;
  topic: string;
  stageTitle: string;
  monsterName: string;
  monsterSprite: MonsterSpriteId;
  description: string;
}

const GRADE_6_PRESETS: Grade6Preset[] = [
  {
    label: 'Unit 4: My Neighbourhood',
    topic:
      'Unit 4: My Neighbourhood (Chỉ đường & Địa điểm) — cathedral, square, art gallery, railway station, temple, suburb, turn left, turn right, go straight, take the second turning on the left',
    stageTitle: 'Unit 4: My Neighbourhood',
    monsterName: 'Yêu Tinh Phố Cổ',
    monsterSprite: 'castle-goblin',
    description:
      'Chinh phục từ vựng địa điểm và mẫu câu hỏi đường trong khu phố Tiếng Anh 6.',
  },
  {
    label: 'Unit 5: Natural Wonders of Viet Nam',
    topic:
      'Unit 5: Natural Wonders of Viet Nam — Ha Long Bay, cave, waterfall, island, desert, mountain, compass, plaster, sleeping bag, backpack, suncream, must / mustn’t',
    stageTitle: 'Unit 5: Natural Wonders of Viet Nam',
    monsterName: 'Rồng Kỳ Quan Thiên Nhiên',
    monsterSprite: 'present-simple-dragon',
    description:
      'Khám phá kỳ quan thiên nhiên Việt Nam, hành trang du lịch và cấu trúc must / mustn’t.',
  },
  {
    label: 'Giới từ chỉ nơi chốn',
    topic:
      'Giới từ chỉ nơi chốn (in, on, under, between, in front of, behind, next to) với đồ vật trong nhà Tiếng Anh Lớp 6 Global Success',
    stageTitle: 'Mê Cung Giới Từ Chỉ Nơi Chốn',
    monsterName: 'Slime Dịch Chuyển Không Gian',
    monsterSprite: 'friendly-slime',
    description:
      'Xác định đúng vị trí đồ vật trong nhà với in, on, under, between, in front of, next to.',
  },
  {
    label: 'So sánh hơn của tính từ ngắn',
    topic:
      'So sánh hơn của tính từ ngắn Lớp 6 (short comparative adjectives: taller, bigger, quieter, wider, hotter, nicer, cheaper, cleaner + than)',
    stageTitle: 'Tháp Pháp Thuật So Sánh Hơn',
    monsterName: 'Phù Thủy So Sánh Hơn',
    monsterSprite: 'present-continuous-wizard',
    description:
      'Luyện quy tắc thêm -er + than và gấp đôi phụ âm cuối với tính từ ngắn lớp 6.',
  },
];

const QUESTION_COUNT_OPTIONS = [6, 8, 10] as const;

interface AiStageGeneratorTabProps {
  onStageCreated: () => Promise<void> | void;
  onJumpToQuestionBank: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function AiStageGeneratorTab({
  onStageCreated,
  onJumpToQuestionBank,
  onNotify,
}: AiStageGeneratorTabProps) {
  const [topic, setTopic] = useState<string>(GRADE_6_PRESETS[0].topic);
  const [stageTitle, setStageTitle] = useState<string>(
    GRADE_6_PRESETS[0].stageTitle,
  );
  const [monsterName, setMonsterName] = useState<string>(
    GRADE_6_PRESETS[0].monsterName,
  );
  const [monsterSprite, setMonsterSprite] = useState<MonsterSpriteId>(
    GRADE_6_PRESETS[0].monsterSprite,
  );
  const [description, setDescription] = useState<string>(
    GRADE_6_PRESETS[0].description,
  );
  const [questionCount, setQuestionCount] = useState<number>(8);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generatedResult, setGeneratedResult] =
    useState<AiGenerateStageResponse | null>(null);

  const handleSelectPreset = (preset: Grade6Preset) => {
    setTopic(preset.topic);
    setStageTitle(preset.stageTitle);
    setMonsterName(preset.monsterName);
    setMonsterSprite(preset.monsterSprite);
    setDescription(preset.description);
  };

  const handleGenerate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!topic.trim() || !stageTitle.trim() || !monsterName.trim()) {
      onNotify(
        'error',
        'Vui lòng nhập chủ đề, tên ải và tên quái vật.',
      );
      return;
    }

    setIsGenerating(true);
    try {
      const payload: AiGenerateQuestionsRequest = {
        topic: topic.trim(),
        stageTitle: stageTitle.trim(),
        monsterName: monsterName.trim(),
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
          'Không thể tạo ải câu hỏi lúc này. Vui lòng thử lại.',
        );
        onNotify('error', msg);
        return;
      }

      const result = (await res.json()) as AiGenerateStageResponse;
      setGeneratedResult(result);
      await onStageCreated();
      onNotify(
        'success',
        `Đã tạo ải “${result.stage.title}” với ${result.questions.length} câu hỏi.`,
      );
    } catch {
      onNotify('error', 'Không thể kết nối để tạo đề.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-800 bg-[#141b2b] p-5 sm:p-6">
        <h2 className="font-sans text-lg font-semibold">Tạo ải bằng AI</h2>
        <form onSubmit={handleGenerate} className="mt-5 grid gap-6 lg:grid-cols-[1.25fr_1fr] lg:gap-8">
          <div className="min-w-0 space-y-4">
            <fieldset>
              <legend className={labelClassName}>Chủ đề gợi ý · Tiếng Anh 6</legend>
              <div className="flex flex-wrap gap-2">
                {GRADE_6_PRESETS.map((preset) => {
                  const isSelected = stageTitle === preset.stageTitle;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectPreset(preset)}
                      className={`cursor-pointer rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors ${
                        isSelected
                          ? 'border-amber-500/50 bg-amber-500/10 text-amber-300'
                          : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div>
              <label htmlFor="ai-topic-input" className={labelClassName}>
                Chủ đề, ngữ pháp hoặc từ vựng
              </label>
              <textarea
                id="ai-topic-input"
                rows={4}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Nhập chủ đề hoặc mỗi dòng một cặp từ và nghĩa, ví dụ cathedral: nhà thờ lớn"
                className={`${fieldClassName} block resize-y leading-relaxed`}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ai-stage-title" className={labelClassName}>Tên ải</label>
                <input
                  id="ai-stage-title"
                  type="text"
                  value={stageTitle}
                  onChange={(e) => setStageTitle(e.target.value)}
                  placeholder="Unit 4: My Neighbourhood"
                  className={fieldClassName}
                />
              </div>
              <div>
                <label htmlFor="ai-monster-name" className={labelClassName}>Tên quái vật</label>
                <input
                  id="ai-monster-name"
                  type="text"
                  value={monsterName}
                  onChange={(e) => setMonsterName(e.target.value)}
                  placeholder="Yêu Tinh Phố Cổ"
                  className={fieldClassName}
                />
              </div>
            </div>
            <div>
              <label htmlFor="ai-stage-desc" className={labelClassName}>Mô tả ải (tùy chọn)</label>
              <input
                id="ai-stage-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mô tả ngắn trên bản đồ"
                className={fieldClassName}
              />
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-5">
            <fieldset>
              <legend className={labelClassName}>Hình quái vật</legend>
              <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-3">
                {MONSTER_SPRITE_LIST.map((sprite) => {
                  const active = monsterSprite === sprite.id;
                  return (
                    <button
                      key={sprite.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setMonsterSprite(sprite.id)}
                      className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border px-2 py-3 text-xs font-medium transition-colors ${
                        active
                          ? 'border-amber-500/60 bg-amber-500/10 text-amber-300'
                          : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <img
                        src={sprite.spriteUrl}
                        alt=""
                        className="h-14 w-14 object-contain [image-rendering:pixelated]"
                      />
                      {sprite.nameVi}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <fieldset>
              <legend className={labelClassName}>Số câu hỏi</legend>
              <div className="grid grid-cols-3 gap-2">
                {QUESTION_COUNT_OPTIONS.map((count) => (
                  <button
                    key={count}
                    type="button"
                    aria-pressed={questionCount === count}
                    onClick={() => setQuestionCount(count)}
                    className={`cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium tabular-nums transition-colors ${
                      questionCount === count
                        ? 'border-amber-500/50 bg-amber-500/10 text-amber-300'
                        : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {count} câu
                  </button>
                ))}
              </div>
            </fieldset>
            <button
              type="submit"
              disabled={isGenerating}
              className="mt-auto inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-wait disabled:opacity-70"
            >
              <Sparkles className="h-4 w-4" />
              {isGenerating ? 'Đang tạo đề…' : 'Tạo và mở ải'}
            </button>
          </div>
        </form>
      </section>

      {generatedResult && (
        <section className="rounded-xl border border-slate-800 bg-[#141b2b] px-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 py-5">
            <div className="flex min-w-0 items-center gap-3">
              <img
                src={
                  generatedResult.stage.monsterSpriteUrl ||
                  getMonsterSpriteUrl(generatedResult.stage.monsterSprite)
                }
                alt={generatedResult.stage.monsterName}
                className="h-12 w-12 shrink-0 object-contain [image-rendering:pixelated]"
              />
              <div className="min-w-0 break-words">
                <h2 className="font-sans text-lg font-semibold">{generatedResult.stage.title}</h2>
                <p className="mt-1 text-sm text-slate-400">
                  {generatedResult.stage.monsterName} · {generatedResult.questions.length} câu ·{' '}
                  {generatedResult.source === 'ai' ? 'AI' : 'Nguồn dự phòng'} · Đã mở trên bản đồ
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onJumpToQuestionBank}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
              >
                <BookOpen className="h-4 w-4" />
                Kho câu hỏi
              </button>
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400"
              >
                <Swords className="h-4 w-4" />
                Chơi thử
              </Link>
            </div>
          </div>
          <ol className="divide-y divide-slate-800">
            {generatedResult.questions.map((q, idx) => (
              <li key={q.id || idx} className="py-4">
                <QuestionDetails question={q} index={idx} />
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
