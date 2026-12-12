'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BookOpen, Sparkles, Swords } from 'lucide-react';
import type {
  AiGenerateQuestionsRequest,
  MonsterSpriteId,
} from '@/types/kingdom';
import { MONSTER_SPRITE_LIST, getMonsterSpriteUrl } from '@/lib/constants';
import {
  type AiGenerateStageResponse,
  getQuestionTypeBadgeStyle,
  getQuestionTypeLabelVi,
  parseApiError,
} from '@/components/teacher/types';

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
    label: 'Unit 4: My Neighbourhood (Chỉ đường & Địa điểm)',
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
    label: 'Giới từ chỉ nơi chốn (in, on, under, between, in front of)',
    topic:
      'Giới từ chỉ nơi chốn (in, on, under, between, in front of, behind, next to) với đồ vật trong nhà Tiếng Anh Lớp 6 Global Success',
    stageTitle: 'Mê Cung Giới Từ Chỉ Nơi Chốn',
    monsterName: 'Slime Dịch Chuyển Không Gian',
    monsterSprite: 'friendly-slime',
    description:
      'Xác định đúng vị trí đồ vật trong nhà với in, on, under, between, in front of, next to.',
  },
  {
    label: 'So sánh hơn của tính từ ngắn Lớp 6',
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
        'Vui lòng nhập đầy đủ Chủ đề, Tên Ải và Tên Quái Vật trước khi tạo đề.',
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
        `Đã tạo thành công ải "${result.stage.title}" với ${result.questions.length} câu hỏi!`,
      );
    } catch {
      onNotify('error', 'Lỗi kết nối khi gọi Trợ lý AI tạo đề.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Main AI Generator Form */}
      <section className="border-4 border-amber-400/80 bg-[#141c36]/95 p-5 shadow-[0_6px_0_0_#78350f] sm:p-6">
        <div className="mb-4">
          <h2 className="flex items-center gap-2 font-[family-name:var(--font-heading)] text-xl font-bold text-amber-200">
            <Sparkles className="h-5 w-5 text-amber-300" />
            <span>✨ Tạo Ải Quái Vật Mới Bằng AI (Tiếng Anh 6 Global Success)</span>
          </h2>
          <p className="mt-1 text-sm text-slate-300">
            Chọn nhanh chủ đề gợi ý bên dưới hoặc nhập bất kỳ bài học, ngữ pháp,
            danh sách từ vựng (<code>english: nghĩa tiếng Việt</code>) để tạo ải
            thi đấu pha trộn 3 dạng câu hỏi chỉ trong vài giây.
          </p>
        </div>

        {/* Grade-6 Quick Preset Chips */}
        <div className="mb-5">
          <div className="mb-2 text-xs font-bold tracking-wider text-amber-300 uppercase">
            ⚡ Chọn nhanh chủ đề SGK Tiếng Anh 6 Global Success:
          </div>
          <div className="flex flex-wrap gap-2">
            {GRADE_6_PRESETS.map((preset) => {
              const isSelected = stageTitle === preset.stageTitle;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`min-h-[40px] cursor-pointer border-2 px-3 py-1.5 text-left font-[family-name:var(--font-heading)] text-xs font-bold transition active:translate-y-0.5 ${
                    isSelected
                      ? 'border-amber-300 bg-amber-400 text-slate-950 shadow-[0_3px_0_0_#92400e]'
                      : 'border-indigo-400/50 bg-indigo-950/70 text-indigo-100 hover:border-amber-300'
                  }`}
                >
                  ✨ {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleGenerate} className="space-y-5">
          {/* Topic / Vocab Textarea */}
          <div>
            <label
              htmlFor="ai-topic-input"
              className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
            >
              Chủ đề ngữ pháp hoặc danh sách từ vựng cần kiểm tra
            </label>
            <textarea
              id="ai-topic-input"
              rows={3}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ví dụ: Unit 4 My Neighbourhood, hoặc nhập từng dòng: cathedral: nhà thờ lớn, turn left: rẽ trái..."
              className="w-full border-2 border-indigo-400/60 bg-slate-950 p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {/* Stage Title & Monster Name */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ai-stage-title"
                className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
              >
                Tên Ải hiển thị trên Bản Đồ
              </label>
              <input
                id="ai-stage-title"
                type="text"
                value={stageTitle}
                onChange={(e) => setStageTitle(e.target.value)}
                placeholder="VD: Unit 4: My Neighbourhood"
                className="min-h-[44px] w-full border-2 border-indigo-400/60 bg-slate-950 px-3 py-2 text-sm font-semibold text-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ai-monster-name"
                className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
              >
                Tên Quái Vật trấn giữ ải
              </label>
              <input
                id="ai-monster-name"
                type="text"
                value={monsterName}
                onChange={(e) => setMonsterName(e.target.value)}
                placeholder="VD: Yêu Tinh Phố Cổ"
                className="min-h-[44px] w-full border-2 border-indigo-400/60 bg-slate-950 px-3 py-2 text-sm font-semibold text-white focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Optional Stage Description */}
          <div>
            <label
              htmlFor="ai-stage-desc"
              className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
            >
              Mô tả nhiệm vụ ngắn gọn (Tùy chọn)
            </label>
            <input
              id="ai-stage-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả ngắn hiển thị dưới thẻ ải trên bản đồ..."
              className="min-h-[44px] w-full border-2 border-indigo-400/60 bg-slate-950 px-3 py-2 text-sm text-slate-200 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {/* Visual Monster Sprite Selector */}
          <div>
            <div className="mb-2 font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase">
              👾 Chọn Hình Dáng Quái Vật 16-Bit
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {MONSTER_SPRITE_LIST.map((sprite) => {
                const active = monsterSprite === sprite.id;
                return (
                  <button
                    key={sprite.id}
                    type="button"
                    onClick={() => setMonsterSprite(sprite.id)}
                    className={`flex cursor-pointer flex-col items-center border-2 p-2.5 text-center transition ${
                      active
                        ? 'border-amber-300 bg-amber-500/20 shadow-[0_4px_0_0_#92400e]'
                        : 'border-indigo-500/40 bg-slate-950/80 hover:border-amber-400/60'
                    }`}
                  >
                    <div className="h-14 w-14 bg-[#0b1022] p-1">
                      <img
                        src={sprite.spriteUrl}
                        alt={sprite.nameVi}
                        className="h-full w-full object-contain [image-rendering:pixelated]"
                      />
                    </div>
                    <span
                      className={`mt-1.5 font-[family-name:var(--font-heading)] text-xs font-bold ${
                        active ? 'text-amber-200' : 'text-slate-300'
                      }`}
                    >
                      {sprite.nameVi}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Question Count Selector & Submit CTA */}
          <div className="flex flex-col gap-4 border-t-2 border-indigo-900/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase">
                Số lượng câu hỏi:
              </span>
              <div className="inline-flex gap-2">
                {QUESTION_COUNT_OPTIONS.map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setQuestionCount(count)}
                    className={`min-h-[40px] min-w-[54px] cursor-pointer border-2 px-3 py-1 font-[family-name:var(--font-heading)] text-sm font-bold transition ${
                      questionCount === count
                        ? 'border-amber-300 bg-amber-400 text-slate-950 shadow-[0_3px_0_0_#92400e]'
                        : 'border-indigo-400/50 bg-slate-950 text-slate-200 hover:border-amber-300'
                    }`}
                  >
                    {count} câu
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={isGenerating}
              className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 border-2 border-emerald-300 bg-emerald-500 px-6 py-2.5 font-[family-name:var(--font-heading)] text-base font-extrabold text-slate-950 shadow-[0_4px_0_0_#064e3b] transition hover:bg-emerald-400 active:translate-y-1 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Sparkles className="h-5 w-5" />
              <span>
                {isGenerating
                  ? 'Đang triệu hồi bộ câu hỏi...'
                  : '✨ Phát Hành Ải Mới Ngay'}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* Immediate Preview of Newly Created Stage & Questions */}
      {generatedResult && (
        <section className="border-4 border-emerald-400 bg-[#111c30]/95 p-5 shadow-[0_6px_0_0_#064e3b] sm:p-6">
          <div className="flex flex-col gap-4 border-b-2 border-emerald-500/30 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5">
              <div className="h-16 w-16 shrink-0 border-2 border-amber-300 bg-slate-950 p-1.5">
                <img
                  src={
                    generatedResult.stage.monsterSpriteUrl ||
                    getMonsterSpriteUrl(generatedResult.stage.monsterSprite)
                  }
                  alt={generatedResult.stage.monsterName}
                  className="h-full w-full object-contain [image-rendering:pixelated]"
                />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 border-2 px-2.5 py-0.5 font-[family-name:var(--font-heading)] text-xs font-bold ${
                      generatedResult.source === 'ai'
                        ? 'border-amber-300 bg-amber-400/20 text-amber-200'
                        : 'border-sky-300 bg-sky-500/20 text-sky-200'
                    }`}
                  >
                    {generatedResult.source === 'ai'
                      ? '✨ Sinh bởi AI trực tiếp'
                      : '📚 Sinh bởi Trợ lý Sư phạm dự phòng'}
                  </span>
                  <span className="border border-emerald-400/70 bg-emerald-500/20 px-2 py-0.5 text-xs font-bold text-emerald-200">
                    🟢 Đã mở trên Bản Đồ ({generatedResult.questions.length} câu)
                  </span>
                </div>
                <h3 className="mt-1 font-[family-name:var(--font-heading)] text-xl font-bold text-white">
                  {generatedResult.stage.title} —{' '}
                  <span className="text-amber-300">
                    {generatedResult.stage.monsterName}
                  </span>
                </h3>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onJumpToQuestionBank}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 border-2 border-indigo-300 bg-indigo-900 px-3.5 py-1.5 font-[family-name:var(--font-heading)] text-xs font-bold text-white hover:bg-indigo-800"
              >
                <BookOpen className="h-4 w-4" />
                <span>Chỉnh sửa trong Kho Câu Hỏi</span>
              </button>
              <Link
                href="/"
                className="inline-flex min-h-[40px] items-center gap-1.5 border-2 border-amber-300 bg-amber-400 px-3.5 py-1.5 font-[family-name:var(--font-heading)] text-xs font-bold text-slate-950 hover:bg-amber-300"
              >
                <Swords className="h-4 w-4" />
                <span>Vào Đấu Trường Chơi Thử</span>
              </Link>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {generatedResult.questions.map((q, idx) => (
              <div
                key={q.id || idx}
                className="border-2 border-indigo-800/80 bg-slate-950/75 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-[family-name:var(--font-heading)] text-xs font-bold text-amber-300">
                    Câu #{idx + 1} • {q.points} điểm
                  </span>
                  <span
                    className={`border px-2 py-0.5 text-xs font-bold ${getQuestionTypeBadgeStyle(
                      q.questionType,
                    )}`}
                  >
                    {getQuestionTypeLabelVi(q.questionType)}
                  </span>
                </div>
                <p className="mt-1.5 font-semibold text-white">{q.prompt}</p>
                {q.options && q.options.length > 0 && (
                  <div className="mt-2 grid gap-1.5 text-xs text-slate-300 sm:grid-cols-2">
                    {q.options.map((opt, optIdx) => (
                      <div
                        key={optIdx}
                        className="border border-slate-800 bg-slate-900/90 px-2.5 py-1"
                      >
                        <strong>{String.fromCharCode(65 + optIdx)}.</strong>{' '}
                        {opt}
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <span className="font-bold text-emerald-300">
                    ✅ Đáp án: {q.correctAnswer}
                  </span>
                  <span className="text-slate-300">
                    💡 Giải thích: {q.explanationVi}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
