'use client';

import React, { useEffect, useState } from 'react';
import { Check, Eye, EyeOff } from 'lucide-react';
import type {
  AiProvider,
  TeacherSettingsPublic,
  TeacherSettingsUpdateRequest,
} from '@/types/kingdom';
import {
  DEFAULT_NPC_GREETING,
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
} from '@/lib/constants';
import { parseApiError } from '@/components/teacher/types';

interface NpcAiSettingsTabProps {
  settings: TeacherSettingsPublic | null;
  onSettingsUpdated: (next?: TeacherSettingsPublic) => Promise<void> | void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const fieldClassName =
  'w-full rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none';
const labelClassName = 'mb-2 block text-sm font-medium text-slate-200';
const visibilityButton =
  'absolute right-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:text-slate-100';

const AI_PROVIDERS: Array<{ id: AiProvider; label: string; hint: string }> = [
  {
    id: 'auto',
    label: 'Tự động',
    hint: 'Tự chọn Gemini hoặc OpenAI. Nếu không có khóa, dùng trợ lý dự phòng.',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    hint: 'Có thể dùng mô hình gemini-2.5-flash.',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    hint: 'Hỗ trợ OpenAI và các dịch vụ tương thích qua Base URL.',
  },
];

export function NpcAiSettingsTab({
  settings,
  onSettingsUpdated,
  onNotify,
}: NpcAiSettingsTabProps) {
  const [npcName, setNpcName] = useState<string>(
    settings?.npcName || DEFAULT_NPC_NAME,
  );
  const [npcGreeting, setNpcGreeting] = useState<string>(
    settings?.npcGreeting || DEFAULT_NPC_GREETING,
  );
  const [aiProvider, setAiProvider] = useState<AiProvider>(
    settings?.aiProvider || 'auto',
  );
  const [aiApiKey, setAiApiKey] = useState<string>('');
  const [showApiKey, setShowApiKey] = useState<boolean>(false);
  const [aiBaseUrl, setAiBaseUrl] = useState<string>(
    settings?.aiBaseUrl || '',
  );
  const [aiModel, setAiModel] = useState<string>(settings?.aiModel || '');
  const [newPin, setNewPin] = useState<string>('');
  const [showNewPin, setShowNewPin] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  useEffect(() => {
    if (!settings) return;
    setNpcName(settings.npcName || DEFAULT_NPC_NAME);
    setNpcGreeting(settings.npcGreeting || DEFAULT_NPC_GREETING);
    setAiProvider(settings.aiProvider || 'auto');
    setAiBaseUrl(settings.aiBaseUrl || '');
    setAiModel(settings.aiModel || '');
  }, [settings]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!npcName.trim() || !npcGreeting.trim()) {
      onNotify(
        'error',
        'Vui lòng nhập tên NPC và lời chào.',
      );
      return;
    }

    const payload: TeacherSettingsUpdateRequest = {
      npcName: npcName.trim(),
      npcGreeting: npcGreeting.trim(),
      aiProvider,
      aiBaseUrl: aiBaseUrl.trim(),
      aiModel: aiModel.trim(),
    };

    // Leave existing API Key untouched when blank!
    if (aiApiKey.trim() !== '') {
      payload.aiApiKey = aiApiKey.trim();
    }

    // Leave existing PIN untouched when blank!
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
        const msg = await parseApiError(
          res,
          'Không thể lưu cấu hình. Vui lòng thử lại.',
        );
        onNotify('error', msg);
        return;
      }

      const raw = (await res.json()) as
        | TeacherSettingsPublic
        | { settings?: TeacherSettingsPublic };
      const updated =
        raw && 'npcName' in raw ? raw : raw?.settings;

      setAiApiKey('');
      setNewPin('');
      await onSettingsUpdated(updated);
      onNotify(
        'success',
        'Đã lưu cấu hình NPC và AI.',
      );
    } catch {
      onNotify('error', 'Lỗi kết nối khi lưu cấu hình.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 rounded-xl border border-slate-800 bg-[#141b2b] p-5 sm:p-6">
      <div className="grid gap-6 lg:grid-cols-2 lg:gap-10">
        <section className="min-w-0 space-y-4">
          <h2 className="font-sans text-lg font-semibold">NPC hướng dẫn</h2>
          <div>
            <label htmlFor="npc-name-input" className={labelClassName}>Tên NPC</label>
            <input
              id="npc-name-input"
              type="text"
              value={npcName}
              onChange={(e) => setNpcName(e.target.value)}
              placeholder="Cô Lan"
              className={fieldClassName}
            />
          </div>
          <div>
            <label htmlFor="npc-greeting-input" className={labelClassName}>Lời chào học sinh</label>
            <textarea
              id="npc-greeting-input"
              rows={4}
              value={npcGreeting}
              onChange={(e) => setNpcGreeting(e.target.value)}
              placeholder="Nhập lời chào khi học sinh vào game"
              className={`${fieldClassName} block resize-y leading-relaxed`}
            />
          </div>
          <div className="space-y-3 pt-1">
            <h3 className="font-sans text-sm font-medium text-slate-400">Xem trước</h3>
            <div className="flex items-start gap-3">
              <img
                src={NPC_TEACHER_SPRITE}
                alt={npcName || 'NPC Cô Giáo'}
                className="h-14 w-14 shrink-0 object-contain [image-rendering:pixelated]"
              />
              <div className="min-w-0 rounded-lg bg-slate-900/70 p-4 text-sm break-words">
                <p className="font-semibold text-amber-300">{npcName.trim() || DEFAULT_NPC_NAME}</p>
                <p className="mt-1 leading-relaxed whitespace-pre-line text-slate-300">
                  {npcGreeting.trim() || DEFAULT_NPC_GREETING}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="min-w-0 space-y-4">
          <h2 className="font-sans text-lg font-semibold">Cấu hình AI</h2>
          <fieldset>
            <legend className={labelClassName}>Nhà cung cấp</legend>
            <div className="flex flex-wrap gap-2">
              {AI_PROVIDERS.map((prov) => {
                const active = aiProvider === prov.id;
                return (
                  <button
                    key={prov.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAiProvider(prov.id)}
                    className={`flex-1 cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'border-amber-500/50 bg-amber-500/10 text-amber-300'
                        : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {prov.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              {AI_PROVIDERS.find((prov) => prov.id === aiProvider)?.hint}
            </p>
          </fieldset>
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
              <label htmlFor="ai-api-key-input" className="text-sm font-medium text-slate-200">
                Khóa API
              </label>
              <span className="text-xs text-slate-400">
                {settings?.hasAiKey ? 'Đã lưu khóa' : 'Dùng khóa môi trường hoặc trợ lý dự phòng'}
              </span>
            </div>
            <div className="relative flex items-center">
              <input
                id="ai-api-key-input"
                type={showApiKey ? 'text' : 'password'}
                autoComplete="off"
                value={aiApiKey}
                onChange={(e) => setAiApiKey(e.target.value)}
                placeholder={settings?.hasAiKey ? 'Để trống để giữ khóa hiện tại' : 'Nhập khóa API (tùy chọn)'}
                className={`${fieldClassName} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowApiKey((v) => !v)}
                aria-label={showApiKey ? 'Ẩn khóa API' : 'Hiện khóa API'}
                className={visibilityButton}
              >
                {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="ai-model-input" className={labelClassName}>Mô hình (tùy chọn)</label>
            <input
              id="ai-model-input"
              type="text"
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
              placeholder="Để trống để dùng mô hình mặc định"
              className={fieldClassName}
            />
          </div>
          <div>
            <label htmlFor="ai-baseurl-input" className={labelClassName}>OpenAI Base URL (tùy chọn)</label>
            <input
              id="ai-baseurl-input"
              type="text"
              value={aiBaseUrl}
              onChange={(e) => setAiBaseUrl(e.target.value)}
              placeholder="https://api.openai.com/v1"
              className={fieldClassName}
            />
          </div>
        </section>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 border-t border-slate-800 pt-5">
        <div className="w-full lg:w-[calc(50%-1.25rem)]">
          <label htmlFor="new-teacher-pin-input" className={labelClassName}>Mã PIN giáo viên mới</label>
          <div className="relative flex items-center">
            <input
              id="new-teacher-pin-input"
              type={showNewPin ? 'text' : 'password'}
              autoComplete="new-password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="Để trống để giữ mã PIN hiện tại"
              className={`${fieldClassName} pr-11`}
            />
            <button
              type="button"
              onClick={() => setShowNewPin((v) => !v)}
              aria-label={showNewPin ? 'Ẩn PIN mới' : 'Hiện PIN mới'}
              className={visibilityButton}
            >
              {showNewPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-wait disabled:opacity-70"
        >
          <Check className="h-4 w-4" />
          {isSaving ? 'Đang lưu…' : 'Lưu cấu hình'}
        </button>
      </div>
    </form>
  );
}
