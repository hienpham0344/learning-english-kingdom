'use client';

import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Eye, EyeOff } from 'lucide-react';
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
    summary: 'Tự động dùng khóa hệ thống hoặc lời giải thích tiếng Việt chuẩn trong bộ câu hỏi.',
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
        | TeacherSettingsPublic
        | { settings?: TeacherSettingsPublic };
      const updated = raw && 'npcName' in raw ? raw : raw?.settings;

      const changedPin = Boolean(newPin.trim());
      setAiApiKey('');
      setNewPin('');
      await onSettingsUpdated(updated);
      onNotify(
        'success',
        changedPin
          ? 'Đã cập nhật cài đặt và mã PIN giáo viên mới.'
          : 'Đã lưu cài đặt thành công.',
      );
    } catch {
      onNotify('error', 'Lỗi kết nối khi lưu cài đặt.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight text-stone-900">
            Cô giáo hướng dẫn trong game
          </h2>
          <p className="text-sm text-stone-500">
            Nhân vật chào học sinh ở đầu màn chơi và gợi ý khi các em trả lời sai.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="npc-name-input" className="block text-sm font-medium text-stone-700">
            Tên hiển thị trong game
          </label>
          <input
            id="npc-name-input"
            value={npcName}
            onChange={(e) => setNpcName(e.target.value)}
            placeholder="Cô Thảo · Tiếng Anh 6"
            className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="npc-greeting-input" className="block text-sm font-medium text-stone-700">
            Lời chào và dặn dò đầu giờ
          </label>
          <textarea
            id="npc-greeting-input"
            rows={3}
            value={npcGreeting}
            onChange={(e) => setNpcGreeting(e.target.value)}
            className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
          />
        </div>

        <div className="flex items-start gap-3.5 rounded-xl border border-stone-200 bg-stone-50/70 p-4">
          <TeacherPortrait alt={npcName || 'Cô giáo'} />
          <div className="min-w-0 space-y-1 wrap-anywhere">
            <div className="flex items-center gap-2">
              <strong className="text-sm font-semibold text-stone-900">
                {npcName.trim() || DEFAULT_NPC_NAME}
              </strong>
              <span className="rounded-md bg-stone-200/70 px-1.5 py-0.5 text-[11px] font-medium text-stone-600">
                Xem trước
              </span>
            </div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-stone-600">
              “{npcGreeting.trim() || DEFAULT_NPC_GREETING}”
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-5">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight text-stone-900">Mã PIN giáo viên</h2>
          <p className="text-sm text-stone-500">
            Bảo vệ trang quản lý bộ câu hỏi và bảng điều khiển lớp học.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="new-teacher-pin" className="block text-sm font-medium text-stone-700">
            Đặt mã PIN mới (tùy chọn)
          </label>
          <div className="flex gap-2">
            <input
              id="new-teacher-pin"
              type={showNewPin ? 'text' : 'password'}
              autoComplete="new-password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="Nhập mã PIN mới..."
              className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowNewPin((prev) => !prev)}
              aria-label={showNewPin ? 'Ẩn mã PIN mới' : 'Hiện mã PIN mới'}
              className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-stone-700 transition-colors hover:bg-stone-50"
            >
              {showNewPin ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          <p className="text-xs text-stone-500">Để trống nếu muốn giữ mã PIN hiện tại.</p>
        </div>

        <p className="border-t border-stone-100 pt-3 text-xs text-stone-500">
          Trên máy tính dùng chung ở lớp, hãy bấm Đăng xuất ở góc phải khi kết thúc tiết học.
        </p>
      </section>

      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowAdvancedAi((prev) => !prev)}
            aria-expanded={showAdvancedAi}
            className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-stone-900"
          >
            {showAdvancedAi ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
            Kết nối khóa AI riêng (tùy chọn)
          </button>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500">
            <span
              className={`size-2 rounded-full ${
                settings?.hasAiKey ? 'bg-emerald-500' : 'bg-stone-300'
              }`}
            />
            {settings?.hasAiKey ? 'Đã lưu khóa AI riêng' : 'Đang dùng mặc định hệ thống'}
          </span>
        </div>

        {showAdvancedAi && (
          <div className="grid grid-cols-1 items-start gap-5 border-t border-stone-100 pt-4 lg:grid-cols-12">
            <div className="min-w-0 space-y-1.5 lg:col-span-6">
              <label htmlFor="ai-provider" className="block text-sm font-medium text-stone-700">
                Nhà cung cấp AI
              </label>
              <select
                id="ai-provider"
                value={aiProvider}
                onChange={(e) => setAiProvider(e.target.value as AiProvider)}
                className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
              >
                {AI_PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-stone-500">
                {AI_PROVIDERS.find((p) => p.id === aiProvider)?.summary}
              </p>
            </div>

            {aiProvider !== 'auto' && (
              <div className="min-w-0 space-y-4 lg:col-span-6">
                <div className="space-y-1.5">
                  <label
                    htmlFor="ai-api-key-input"
                    className="block text-sm font-medium text-stone-700"
                  >
                    Khóa API ({aiProvider === 'gemini' ? 'Gemini' : 'OpenAI'})
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="ai-api-key-input"
                      type={showApiKey ? 'text' : 'password'}
                      autoComplete="off"
                      value={aiApiKey}
                      onChange={(e) => setAiApiKey(e.target.value)}
                      placeholder="Nhập khóa API..."
                      className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey((prev) => !prev)}
                      aria-label={showApiKey ? 'Ẩn khóa API' : 'Hiện khóa API'}
                      className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-stone-700 transition-colors hover:bg-stone-50"
                    >
                      {showApiKey ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  {settings?.hasAiKey && (
                    <p className="text-xs text-stone-500">Để trống để giữ khóa đã lưu.</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="ai-model-input"
                    className="block text-sm font-medium text-stone-700"
                  >
                    Tên mô hình (tùy chọn)
                  </label>
                  <input
                    id="ai-model-input"
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    placeholder={aiProvider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini'}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
                  />
                </div>

                {aiProvider === 'openai' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="ai-baseurl-input"
                      className="block text-sm font-medium text-stone-700"
                    >
                      OpenAI Base URL (tùy chọn)
                    </label>
                    <input
                      id="ai-baseurl-input"
                      type="url"
                      value={aiBaseUrl}
                      onChange={(e) => setAiBaseUrl(e.target.value)}
                      placeholder="https://api.openai.com/v1"
                      className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <div className="flex justify-end lg:col-span-12">
        <button
          type="submit"
          disabled={isSaving}
          className="cursor-pointer rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSaving ? 'Đang lưu…' : 'Lưu thay đổi'}
        </button>
      </div>
    </form>
  );
}
