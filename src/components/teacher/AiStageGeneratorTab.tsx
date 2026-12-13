'use client';

import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  PixelBadge,
  PixelButton,
  PixelField,
  PixelFrame,
  PixelInput,
  PixelSectionHeader,
  PixelTextarea,
} from '@/components/pixel/PixelFrame';
import { MONSTER_SPRITE_LIST } from '@/lib/constants';
import type { AiGenerateQuestionsRequest, MonsterSpriteId } from '@/types/kingdom';
import { MonsterPicker, QuestionDetails } from './questions/StageQuestionManager';
import { parseApiError, type AiGenerateStageResponse } from '@/components/teacher/types';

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
  const [selectedPresetLabel, setSelectedPresetLabel] = useState<string | null>(null);
  const [topic, setTopic] = useState<string>('');
  const [stageTitle, setStageTitle] = useState<string>('');
  const [monsterName, setMonsterName] = useState<string>(MONSTER_SPRITE_LIST[0].nameVi);
  const [monsterSprite, setMonsterSprite] = useState<MonsterSpriteId>(MONSTER_SPRITE_LIST[0].id);
  const [description, setDescription] = useState<string>('');
  const [questionCount, setQuestionCount] = useState<number>(8);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generatedResult, setGeneratedResult] = useState<AiGenerateStageResponse | null>(null);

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
      onNotify('error', 'Vui lòng điền trọng tâm kiến thức, tên ải và tên linh vật canh ải.');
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
    <div className="space-y-5">
      <form
        onSubmit={handleGenerate}
        className="grid grid-cols-1 @[820px]/workspace:grid-cols-12 gap-5 items-start"
      >
        <PixelFrame
          variant="parchment"
          className="@[820px]/workspace:col-span-7 min-w-0 space-y-4 p-4 text-[#241307] sm:p-5"
        >
          <PixelSectionHeader
            title="Soạn ải theo chủ đề"
            description="Chọn bài mẫu Tiếng Anh 6 Global Success hoặc nhập nội dung cần ôn tập."
          />
          <div className="flex flex-wrap gap-2">
            {GRADE_6_PRESETS.map((preset) => (
              <PixelButton
                key={preset.chipLabel}
                size="sm"
                variant={selectedPresetLabel === preset.chipLabel ? 'gold' : 'tile'}
                aria-pressed={selectedPresetLabel === preset.chipLabel}
                onClick={() => handleSelectPreset(preset)}
              >
                {preset.chipLabel}
              </PixelButton>
            ))}
          </div>
          {(topic || stageTitle) && (
            <PixelButton variant="wood" size="sm" onClick={handleResetBlank}>
              <RotateCcw size={15} /> Xóa trắng biểu mẫu
            </PixelButton>
          )}
          <PixelField htmlFor="ai-stage-title" label="Tên ải trên bản đồ">
            <PixelInput
              id="ai-stage-title"
              value={stageTitle}
              onChange={(e) => setStageTitle(e.target.value)}
              placeholder="Unit 4 · My Neighbourhood"
            />
          </PixelField>
          <PixelField htmlFor="ai-topic-input" label="Trọng tâm từ vựng và ngữ pháp">
            <PixelTextarea
              id="ai-topic-input"
              rows={4}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Nhập chủ đề, danh sách từ vựng hoặc cấu trúc ngữ pháp…"
            />
          </PixelField>
          <PixelField htmlFor="ai-stage-desc" label="Giới thiệu ngắn (tùy chọn)">
            <PixelInput
              id="ai-stage-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ôn tập từ vựng khu phố và tính từ so sánh hơn"
            />
          </PixelField>
          <fieldset>
            <legend className="mb-2 font-heading font-bold">Số câu hỏi</legend>
            <div className="flex flex-wrap gap-2">
              {QUESTION_COUNTS.map((count) => (
                <PixelButton
                  key={count}
                  variant={questionCount === count ? 'gold' : 'tile'}
                  size="sm"
                  aria-pressed={questionCount === count}
                  onClick={() => setQuestionCount(count)}
                >
                  {count} câu
                </PixelButton>
              ))}
            </div>
          </fieldset>
        </PixelFrame>
        <PixelFrame
          variant="parchment"
          className="@[820px]/workspace:col-span-5 min-w-0 space-y-4 p-4 text-[#241307] sm:p-5"
        >
          <PixelSectionHeader
            title="Người giữ ải"
            description="Linh vật sẽ xuất hiện trên bản đồ và trong trận đấu."
          />
          <PixelField htmlFor="ai-monster-name" label="Tên linh vật">
            <PixelInput
              id="ai-monster-name"
              value={monsterName}
              onChange={(e) => setMonsterName(e.target.value)}
            />
          </PixelField>
          <MonsterPicker
            sprite={monsterSprite}
            name={monsterName}
            onName={setMonsterName}
            onSprite={setMonsterSprite}
          />
          <PixelButton type="submit" variant="gold" className="w-full" disabled={isGenerating}>
            {isGenerating
              ? `Đang biên soạn ${questionCount} câu hỏi…`
              : `Khởi tạo & Mở ải (${questionCount} câu)`}
          </PixelButton>
          <p>Ải mới sẽ mở ngay trên bản đồ. Thầy cô có thể chỉnh sửa trong Ngân hàng đề.</p>
        </PixelFrame>
      </form>
      {generatedResult && (
        <PixelFrame variant="parchment" className="space-y-3 p-5 text-[#241307] wrap-anywhere">
          <PixelBadge variant="emerald">
            Đã tạo {generatedResult.questions.length} câu hỏi
          </PixelBadge>
          <PixelSectionHeader
            title={generatedResult.stage.title}
            description={generatedResult.stage.monsterName}
            actions={
              onOpenStageLibrary && (
                <PixelButton variant="wood" onClick={onOpenStageLibrary}>
                  Mở ngân hàng đề
                </PixelButton>
              )
            }
          />
          <div className="max-h-[60dvh] divide-y-2 divide-[#c8a97e]/50 overflow-y-auto">
            {generatedResult.questions.map((q, index) => (
              <QuestionDetails key={q.id} question={q} index={index} />
            ))}
          </div>
        </PixelFrame>
      )}
    </div>
  );
}
