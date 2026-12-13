'use client';

import React, { useState } from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { MONSTER_SPRITE_LIST } from '@/lib/constants';
import type {
  AiGenerateQuestionsRequest,
  MonsterSpriteId,
} from '@/types/kingdom';
import {
  MonsterSpriteThumb,
  QuestionDetails,
} from '@/components/teacher/QuestionBankImportTab';
import {
  TEACHER_UI,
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
  const [selectedPresetLabel, setSelectedPresetLabel] = useState<string | null>(
    null,
  );
  const [topic, setTopic] = useState<string>('');
  const [stageTitle, setStageTitle] = useState<string>('');
  const [monsterName, setMonsterName] = useState<string>(
    MONSTER_SPRITE_LIST[0].nameVi,
  );
  const [monsterSprite, setMonsterSprite] = useState<MonsterSpriteId>(
    MONSTER_SPRITE_LIST[0].id,
  );
  const [description, setDescription] = useState<string>('');
  const [questionCount, setQuestionCount] = useState<number>(8);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generatedResult, setGeneratedResult] =
    useState<AiGenerateStageResponse | null>(null);

  const handleSelectPreset = (preset: Grade6Preset) => {
    setSelectedPresetLabel(preset.chipLabel);
    setTopic(preset.topic);
    setStageTitle(preset.stageTitle);
    setMonsterName(preset.monsterName);
    setMonsterSprite(preset.monsterSprite);
    setDescription(preset.description);
  };

  const handleResetBlank = () => {
    setSelectedPresetLabel(null);
    setTopic('');
    setStageTitle('');
    setDescription('');
    setMonsterSprite(MONSTER_SPRITE_LIST[0].id);
    setMonsterName(MONSTER_SPRITE_LIST[0].nameVi);
  };

  const handleGenerate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!topic.trim() || !stageTitle.trim() || !monsterName.trim()) {
      onNotify(
        'error',
        'Vui lòng điền trọng tâm kiến thức, tên ải và tên linh vật canh ải.',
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
    <div className="space-y-6">
      <div className="border-b border-[#E5E2DA] pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7A756B]">
          Thiết kế bài ôn tập mới
        </p>
        <h1 className="mt-1 font-heading text-[24px] font-bold tracking-tight text-[#18181B]">
          Soạn ải theo chủ đề bài học
        </h1>
        <p className="mt-1 text-[13.5px] text-[#52525B]">
          Chọn nhanh một bài trong sách giáo khoa Tiếng Anh 6 hoặc tự mô tả từ
          vựng, điểm ngữ pháp cần kiểm tra.
        </p>
      </div>

      {/* Quick Curriculum Chips */}
      <div className={`p-5 ${TEACHER_UI.sheet}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12.5px] font-semibold text-[#3F3F46]">
            Mẫu bài học gợi ý (SGK Tiếng Anh 6 Global Success)
          </span>
          {topic || stageTitle ? (
            <button
              type="button"
              onClick={handleResetBlank}
              className="inline-flex cursor-pointer items-center gap-1 text-[12px] font-medium text-[#71717A] hover:text-[#18181B]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Xóa trắng biểu mẫu</span>
            </button>
          ) : null}
        </div>

        <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {GRADE_6_PRESETS.map((preset) => {
            const active = selectedPresetLabel === preset.chipLabel;
            return (
              <button
                key={preset.chipLabel}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left text-[13px] transition-colors ${
                  active
                    ? 'border-[#18181B] bg-[#18181B] font-semibold text-white'
                    : 'border-[#E2DFD7] bg-[#FAF9F5] font-medium text-[#27272A] hover:border-[#BDB8AA] hover:bg-white'
                }`}
              >
                <span className="truncate">{preset.chipLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      <form
        onSubmit={handleGenerate}
        className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_336px]"
      >
        {/* Left: Lesson Plan Specification */}
        <div className={`space-y-4 p-6 ${TEACHER_UI.sheet}`}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ai-stage-title" className={TEACHER_UI.label}>
                Tên ải hiển thị trên bản đồ
              </label>
              <input
                id="ai-stage-title"
                type="text"
                value={stageTitle}
                onChange={(e) => setStageTitle(e.target.value)}
                placeholder="Ví dụ: Unit 4: My Neighbourhood"
                className={TEACHER_UI.input}
              />
            </div>

            <div>
              <label htmlFor="ai-monster-name" className={TEACHER_UI.label}>
                Tên linh vật canh ải
              </label>
              <input
                id="ai-monster-name"
                type="text"
                value={monsterName}
                onChange={(e) => setMonsterName(e.target.value)}
                placeholder="Ví dụ: Yêu Tinh Khu Phố Cổ"
                className={TEACHER_UI.input}
              />
            </div>
          </div>

          <div>
            <label htmlFor="ai-topic-input" className={TEACHER_UI.label}>
              Trọng tâm từ vựng &amp; ngữ pháp cần kiểm tra
            </label>
            <textarea
              id="ai-topic-input"
              rows={4}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Mô tả nội dung bài học, danh sách từ vựng hoặc cấu trúc ngữ pháp muốn đưa vào ải (ví dụ: So sánh hơn của tính từ ngắn và dài, từ vựng chỉ địa điểm trong khu phố)…"
              className={`${TEACHER_UI.input} leading-relaxed`}
            />
          </div>

          <div>
            <label htmlFor="ai-stage-desc" className={TEACHER_UI.label}>
              Dòng giới thiệu ngắn dưới tên ải (tùy chọn)
            </label>
            <input
              id="ai-stage-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ví dụ: Ôn tập từ vựng khu phố & tính từ so sánh hơn"
              className={TEACHER_UI.input}
            />
          </div>

          <div>
            <span className={TEACHER_UI.label}>Số lượng câu hỏi trong ải</span>
            <div className="flex flex-wrap gap-2">
              {QUESTION_COUNTS.map((cnt) => {
                const active = questionCount === cnt;
                return (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setQuestionCount(cnt)}
                    className={`h-9 min-w-[68px] cursor-pointer rounded-lg border px-3 text-[13px] tabular-nums transition-colors ${
                      active
                        ? 'border-[#18181B] bg-[#18181B] font-semibold text-white'
                        : 'border-[#D5D1C7] bg-white font-medium text-[#27272A] hover:bg-[#F6F5F0]'
                    }`}
                  >
                    {cnt} câu
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Monster Guardian Stamp Picker & Submit */}
        <div className={`flex flex-col justify-between p-6 ${TEACHER_UI.sheet}`}>
          <div>
            <span className={TEACHER_UI.label}>
              Chọn hình linh vật canh ải
            </span>
            <p className="mb-3 text-[12px] text-[#6B675E]">
              Linh vật sẽ xuất hiện trên bản đồ và trong màn chơi 2D của học sinh.
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              {MONSTER_SPRITE_LIST.map((m) => {
                const selected = monsterSprite === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setMonsterSprite(m.id);
                      if (
                        !monsterName.trim() ||
                        MONSTER_SPRITE_LIST.some(
                          (opt) => opt.nameVi === monsterName,
                        )
                      ) {
                        setMonsterName(m.nameVi);
                      }
                    }}
                    className={`flex min-h-[88px] cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border p-2.5 text-center transition-colors ${
                      selected
                        ? 'border-[#18181B] bg-[#FAF9F5] ring-1 ring-[#18181B]'
                        : 'border-[#E5E2DA] bg-white hover:border-[#BDB8AA] hover:bg-[#FAF9F5]'
                    }`}
                  >
                    <MonsterSpriteThumb
                      spriteId={m.id}
                      alt={m.nameVi}
                      sizeClass="h-11 w-11"
                    />
                    <span className="line-clamp-2 text-[12px] font-medium leading-tight text-[#18181B]">
                      {m.nameVi}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 border-t border-[#ECEAE3] pt-4">
            <button
              type="submit"
              disabled={isGenerating}
              className={`${TEACHER_UI.btnPrimary} h-11 w-full`}
            >
              {isGenerating
                ? `Đang biên soạn ${questionCount} câu hỏi…`
                : `Khởi tạo & Mở ải (${questionCount} câu)`}
            </button>
            <p className="mt-2 text-center text-[11.5px] text-[#78736A]">
              Ải mới sẽ tự động mở trên bản đồ và có thể chỉnh sửa lại trong
              Danh sách ải.
            </p>
          </div>
        </div>
      </form>

      {generatedResult ? (
        <div className={`p-6 ${TEACHER_UI.sheet}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEAE3] pb-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-[#059669]" />
              <div>
                <h2 className="font-heading text-[17px] font-bold text-[#18181B]">
                  Đã tạo: {generatedResult.stage.title}
                </h2>
                <p className="text-[12.5px] text-[#6B675E]">
                  Gồm {generatedResult.questions.length} câu hỏi · Linh vật:{' '}
                  {generatedResult.stage.monsterName}
                </p>
              </div>
            </div>

            {onOpenStageLibrary ? (
              <button
                type="button"
                onClick={onOpenStageLibrary}
                className={TEACHER_UI.btnSecondary}
              >
                Quản lý trong Danh sách ải →
              </button>
            ) : null}
          </div>

          <div className="mt-2 divide-y divide-[#ECEAE3]">
            {generatedResult.questions.map((q, idx) => (
              <QuestionDetails key={q.id} question={q} index={idx} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
