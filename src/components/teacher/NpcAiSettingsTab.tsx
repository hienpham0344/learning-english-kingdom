'use client';

import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Eye, EyeOff } from 'lucide-react';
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
import { TeacherPortrait } from './TeacherPinGate';
import type {
  AiProvider,
  TeacherSettingsPublic,
  TeacherSettingsUpdateRequest,
} from '@/types/kingdom';
import { DEFAULT_NPC_GREETING, DEFAULT_NPC_NAME } from '@/lib/constants';
import { parseApiError } from '@/components/teacher/types';

interface NpcAiSettingsTabProps {
  settings: TeacherSettingsPublic | null;
  onSettingsUpdated: (next?: TeacherSettingsPublic) => Promise<void> | void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const AI_PROVIDERS: Array<{ id: AiProvider; label: string; summary: string }> = [
  {
    id: 'auto',
    label: 'Tự động (Khuyên dùng)',
    summary: 'Tự động dùng khóa hệ thống hoặc lời giải thích tiếng Việt chuẩn trong ngân hàng đề.',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    summary: 'Kết nối trực tiếp khóa Google AI Studio (ví dụ: gemini-2.5-flash).',
  },
  {
    id: 'openai',
    label: 'OpenAI / Tương thích',
    summary: 'Kết nối khóa OpenAI hoặc cổng API tương thích chuẩn OpenAI.',
  },
];

export function NpcAiSettingsTab({ settings, onSettingsUpdated, onNotify }: NpcAiSettingsTabProps) {
  const [npcName, setNpcName] = useState<string>(settings?.npcName || DEFAULT_NPC_NAME);
  const [npcGreeting, setNpcGreeting] = useState<string>(
    settings?.npcGreeting || DEFAULT_NPC_GREETING,
  );
  const [aiProvider, setAiProvider] = useState<AiProvider>(settings?.aiProvider || 'auto');
  const [aiApiKey, setAiApiKey] = useState<string>('');
  const [showApiKey, setShowApiKey] = useState<boolean>(false);
  const [aiBaseUrl, setAiBaseUrl] = useState<string>(settings?.aiBaseUrl || '');
  const [aiModel, setAiModel] = useState<string>(settings?.aiModel || '');
  const [newPin, setNewPin] = useState<string>('');
  const [showNewPin, setShowNewPin] = useState<boolean>(false);
  const [showAdvancedAi, setShowAdvancedAi] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  useEffect(() => {
    if (!settings) return;
    setNpcName(settings.npcName || DEFAULT_NPC_NAME);
    setNpcGreeting(settings.npcGreeting || DEFAULT_NPC_GREETING);
    setAiProvider(settings.aiProvider || 'auto');
    setAiBaseUrl(settings.aiBaseUrl || '');
    setAiModel(settings.aiModel || '');
    if (settings.aiProvider && settings.aiProvider !== 'auto') {
      setShowAdvancedAi(true);
    }
  }, [settings]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!npcName.trim() || !npcGreeting.trim()) {
      onNotify('error', 'Vui lòng nhập đầy đủ tên hiển thị và lời chào của Cô giáo hướng dẫn.');
      return;
    }

    const payload: TeacherSettingsUpdateRequest = {
      npcName: npcName.trim(),
      npcGreeting: npcGreeting.trim(),
      aiProvider,
      aiBaseUrl: aiBaseUrl.trim(),
      aiModel: aiModel.trim(),
    };

    if (aiApiKey.trim() !== '') {
      payload.aiApiKey = aiApiKey.trim();
    }

    if (newPin.trim() !== '') {
      payload.newPin = newPin.trim();
    }

    setIsSaving(true);
    try {
      const res = await fetch('/api/teacher/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const msg = await parseApiError(res, 'Không thể lưu thay đổi. Vui lòng thử lại.');
        onNotify('error', msg);
        return;
      }

      const raw = (await res.json()) as
        TeacherSettingsPublic | { settings?: TeacherSettingsPublic };
      const updated = raw && 'npcName' in raw ? raw : raw?.settings;

      const changedPin = Boolean(newPin.trim());
      setAiApiKey('');
      setNewPin('');
      await onSettingsUpdated(updated);
      onNotify(
        'success',
        changedPin
          ? 'Đã cập nhật thông tin Trợ giảng và mã PIN Giáo viên mới.'
          : 'Đã lưu cài đặt Trợ giảng thành công.',
      );
    } catch {
      onNotify('error', 'Lỗi kết nối khi lưu cài đặt.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="grid grid-cols-1 @[820px]/workspace:grid-cols-12 gap-5 items-start"
    >
      <PixelFrame
        variant="parchment"
        className="@[820px]/workspace:col-span-7 min-w-0 space-y-4 p-4 text-[#241307] sm:p-5"
      >
        <PixelSectionHeader
          title="Cô giáo hướng dẫn"
          description="Nhân vật chào học sinh ở cổng Vương Quốc và gợi ý khi các em trả lời sai."
        />
        <PixelField htmlFor="npc-name-input" label="Tên hiển thị trong game">
          <PixelInput
            id="npc-name-input"
            value={npcName}
            onChange={(e) => setNpcName(e.target.value)}
            placeholder="Cô Thảo · Tiếng Anh 6"
          />
        </PixelField>
        <PixelField htmlFor="npc-greeting-input" label="Lời chào và dặn dò đầu giờ">
          <PixelTextarea
            id="npc-greeting-input"
            rows={3}
            value={npcGreeting}
            onChange={(e) => setNpcGreeting(e.target.value)}
          />
        </PixelField>
        <PixelFrame variant="wood" className="space-y-3 p-4">
          <PixelBadge variant="gold">Xem trước hội thoại</PixelBadge>
          <div className="flex items-start gap-3">
            <TeacherPortrait alt={npcName || 'Cô giáo'} />
            <div className="min-w-0 space-y-1 wrap-anywhere">
              <strong className="font-heading text-[#fef08a]">
                {npcName.trim() || DEFAULT_NPC_NAME}
              </strong>
              <p className="whitespace-pre-wrap text-[#fff8e7]">
                “{npcGreeting.trim() || DEFAULT_NPC_GREETING}”
              </p>
            </div>
          </div>
        </PixelFrame>
      </PixelFrame>
      <PixelFrame
        variant="parchment"
        className="@[820px]/workspace:col-span-5 min-w-0 space-y-4 p-4 text-[#241307] sm:p-5"
      >
        <PixelSectionHeader
          title="Mã PIN giáo viên"
          description="Dùng mã PIN để bảo vệ sổ giáo án và bảng điều khiển lớp học."
        />
        <PixelField
          htmlFor="new-teacher-pin"
          label="Đặt mã PIN mới (tùy chọn)"
          hint="Để trống nếu muốn giữ mã PIN hiện tại."
        >
          <div className="flex gap-2">
            <PixelInput
              className="min-w-0 flex-1"
              id="new-teacher-pin"
              type={showNewPin ? 'text' : 'password'}
              autoComplete="new-password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="Mã PIN mới"
            />
            <PixelButton
              variant="wood"
              className="w-11 shrink-0 px-0!"
              onClick={() => setShowNewPin((prev) => !prev)}
              aria-label={showNewPin ? 'Ẩn mã PIN mới' : 'Hiện mã PIN mới'}
            >
              {showNewPin ? <EyeOff size={18} /> : <Eye size={18} />}
            </PixelButton>
          </div>
        </PixelField>
        <p>Trên máy dùng chung, hãy đăng xuất khi kết thúc buổi học.</p>
      </PixelFrame>
      <PixelFrame
        variant="parchment"
        className="@[820px]/workspace:col-span-12 min-w-0 space-y-4 p-4 text-[#241307] sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PixelButton
            variant="wood"
            onClick={() => setShowAdvancedAi((prev) => !prev)}
            aria-expanded={showAdvancedAi}
          >
            {showAdvancedAi ? <ChevronDown size={18} /> : <ChevronRight size={18} />} Kết nối khóa
            AI riêng
          </PixelButton>
          <PixelBadge variant={settings?.hasAiKey ? 'emerald' : 'slate'}>
            {settings?.hasAiKey ? 'Đã lưu khóa AI riêng' : 'Chưa lưu khóa AI riêng'}
          </PixelBadge>
        </div>
        {showAdvancedAi && (
          <div className="grid grid-cols-1 @[820px]/workspace:grid-cols-12 gap-5 items-start">
            <PixelField
              className="@[820px]/workspace:col-span-6 min-w-0"
              htmlFor="ai-provider"
              label="Nhà cung cấp AI"
              hint={AI_PROVIDERS.find((p) => p.id === aiProvider)?.summary}
            >
              <PixelSelect
                id="ai-provider"
                value={aiProvider}
                onChange={(e) => setAiProvider(e.target.value as AiProvider)}
              >
                {AI_PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </PixelSelect>
            </PixelField>
            {aiProvider !== 'auto' && (
              <div className="@[820px]/workspace:col-span-6 min-w-0 space-y-4">
                <PixelField
                  htmlFor="ai-api-key-input"
                  label={`Khóa API (${aiProvider === 'gemini' ? 'Gemini' : 'OpenAI'})`}
                  hint={settings?.hasAiKey && 'Để trống để giữ khóa đã lưu.'}
                >
                  <div className="flex gap-2">
                    <PixelInput
                      className="min-w-0 flex-1"
                      id="ai-api-key-input"
                      type={showApiKey ? 'text' : 'password'}
                      autoComplete="off"
                      value={aiApiKey}
                      onChange={(e) => setAiApiKey(e.target.value)}
                      placeholder="Nhập khóa API"
                    />
                    <PixelButton
                      variant="wood"
                      className="w-11 shrink-0 px-0!"
                      onClick={() => setShowApiKey((prev) => !prev)}
                      aria-label={showApiKey ? 'Ẩn khóa API' : 'Hiện khóa API'}
                    >
                      {showApiKey ? <EyeOff size={18} /> : <Eye size={18} />}
                    </PixelButton>
                  </div>
                </PixelField>
                <PixelField htmlFor="ai-model-input" label="Tên mô hình (tùy chọn)">
                  <PixelInput
                    id="ai-model-input"
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    placeholder={aiProvider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini'}
                  />
                </PixelField>
                {aiProvider === 'openai' && (
                  <PixelField htmlFor="ai-baseurl-input" label="OpenAI Base URL (tùy chọn)">
                    <PixelInput
                      id="ai-baseurl-input"
                      type="url"
                      value={aiBaseUrl}
                      onChange={(e) => setAiBaseUrl(e.target.value)}
                      placeholder="https://api.openai.com/v1"
                    />
                  </PixelField>
                )}
              </div>
            )}
          </div>
        )}
      </PixelFrame>
      <PixelButton
        type="submit"
        variant="gold"
        size="lg"
        className="@[820px]/workspace:col-span-12 justify-self-end"
        disabled={isSaving}
      >
        {isSaving ? 'Đang lưu cài đặt…' : 'Lưu thay đổi'}
      </PixelButton>
    </form>
  );
}
