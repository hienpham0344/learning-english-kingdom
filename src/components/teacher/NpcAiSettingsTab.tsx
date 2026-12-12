'use client';

import React, { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, Settings, Sparkles } from 'lucide-react';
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

const AI_PROVIDERS: Array<{ id: AiProvider; label: string; hint: string }> = [
  {
    id: 'auto',
    label: '✨ Tự động (Khuyên dùng)',
    hint: 'Tự chọn Gemini hoặc OpenAI nếu có Key, tự chuyển sang Trợ lý Sư phạm dự phòng nếu trống.',
  },
  {
    id: 'gemini',
    label: '💎 Google Gemini',
    hint: 'Ưu tiên model nhanh như gemini-2.5-flash.',
  },
  {
    id: 'openai',
    label: '🧠 OpenAI / Tương thích OpenAI',
    hint: 'Hỗ trợ gpt-4o-mini hoặc bất kỳ cổng OpenAI Base URL nào.',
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
        'Tên NPC Cô Giáo và Lời chào Vương Quốc không được để trống.',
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
        'Đã lưu cấu hình NPC Cô Giáo & Trợ lý AI cho Tiểu Vương Quốc Phước Tân!',
      );
    } catch {
      onNotify('error', 'Lỗi kết nối khi lưu cấu hình Giáo Viên.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* SECTION 1: NPC CÔ GIÁO & LIVE 16-BIT RPG DIALOG PREVIEW */}
      <section className="border-4 border-amber-400/80 bg-[#141c36]/95 p-5 shadow-[0_6px_0_0_#78350f] sm:p-6">
        <div className="mb-4">
          <h2 className="flex items-center gap-2 font-[family-name:var(--font-heading)] text-xl font-bold text-amber-200">
            <Sparkles className="h-5 w-5 text-amber-300" />
            <span>👩‍🏫 Cá Nhân Hóa NPC Cô Giáo Dẫn Đường</span>
          </h2>
          <p className="mt-1 text-sm text-slate-300">
            Tên và lời chào của NPC sẽ xuất hiện ngay tại Cổng Vương Quốc, hộp
            thoại hướng dẫn luật chơi và phần giải thích câu sai bằng AI cho cả
            lớp!
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <div className="space-y-4">
            <div>
              <label
                htmlFor="npc-name-input"
                className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
              >
                Tên NPC Cô Giáo dẫn đường
              </label>
              <input
                id="npc-name-input"
                type="text"
                value={npcName}
                onChange={(e) => setNpcName(e.target.value)}
                placeholder="VD: Cô Lan Tiếng Anh 6 / Cô Giáo Dẫn Đường"
                className="min-h-[44px] w-full border-2 border-indigo-400/60 bg-slate-950 px-3 py-2 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="npc-greeting-input"
                className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
              >
                Lời chào Tiểu Vương Quốc Phước Tân
              </label>
              <textarea
                id="npc-greeting-input"
                rows={4}
                value={npcGreeting}
                onChange={(e) => setNpcGreeting(e.target.value)}
                placeholder="Nhập lời chào khích lệ học sinh trước giờ chinh phục các ải..."
                className="w-full border-2 border-indigo-400/60 bg-slate-950 p-3 text-sm leading-relaxed text-slate-100 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          {/* LIVE 16-BIT RPG DIALOG PREVIEW BOX */}
          <div>
            <div className="mb-2 font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase">
              🎮 Xem trước Hộp Thoại RPG 16-Bit Trên Màn Hình Học Sinh:
            </div>
            <div className="relative border-4 border-[#d97706] bg-gradient-to-b from-[#2b1c14] to-[#1a120d] p-4 shadow-[inset_0_0_0_3px_#fde68a,0_6px_0_0_#451a03]">
              <div className="flex items-start gap-3.5">
                <div className="h-20 w-20 shrink-0 border-4 border-amber-300 bg-[#0b1022] p-1.5 shadow-[0_3px_0_0_#78350f]">
                  <img
                    src={NPC_TEACHER_SPRITE}
                    alt={npcName || 'NPC Cô Giáo'}
                    className="h-full w-full object-contain [image-rendering:pixelated]"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="inline-block border-2 border-amber-200 bg-amber-400 px-2.5 py-0.5 font-[family-name:var(--font-heading)] text-xs font-extrabold text-slate-950">
                    👩‍🏫 {npcName.trim() || DEFAULT_NPC_NAME}
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed font-semibold text-amber-50">
                    &ldquo;{npcGreeting.trim() || DEFAULT_NPC_GREETING}&rdquo;
                    <span
                      aria-hidden="true"
                      className="ml-1.5 inline-block animate-bounce text-xs text-amber-300"
                    >
                      ▼
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: AI PROVIDER & OPTIONAL CREDENTIALS */}
      <section className="border-4 border-[#92400e] bg-[#131b33]/95 p-5 shadow-[0_6px_0_0_#451a03] sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-[family-name:var(--font-heading)] text-xl font-bold text-amber-200">
              <Settings className="h-5 w-5 text-amber-300" />
              <span>🤖 Cấu Hình Trợ Lý AI &amp; Bảo Mật Cổng Giáo Viên</span>
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Không bắt buộc nhập Key: nếu chưa có API Key, Vương Quốc vẫn hoạt
              động 100% nhờ Trợ lý Sư phạm dự phòng thông minh Lớp 6!
            </p>
          </div>

          {settings?.hasAiKey ? (
            <span className="inline-flex items-center gap-1.5 border-2 border-emerald-400 bg-emerald-500/20 px-3 py-1 font-[family-name:var(--font-heading)] text-xs font-bold text-emerald-200">
              ✅ Đã lưu API Key trên server
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 border-2 border-indigo-400/60 bg-indigo-950 px-3 py-1 font-[family-name:var(--font-heading)] text-xs font-bold text-indigo-200">
              📚 Đang dùng Key môi trường / Trợ lý dự phòng
            </span>
          )}
        </div>

        {/* AI Provider Selector */}
        <div className="mb-4">
          <div className="mb-2 font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase">
            Nguồn AI ưu tiên
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {AI_PROVIDERS.map((prov) => {
              const active = aiProvider === prov.id;
              return (
                <button
                  key={prov.id}
                  type="button"
                  onClick={() => setAiProvider(prov.id)}
                  className={`flex cursor-pointer flex-col items-start border-2 p-3 text-left transition ${
                    active
                      ? 'border-amber-300 bg-amber-500/15 shadow-[0_3px_0_0_#92400e]'
                      : 'border-indigo-500/40 bg-slate-950/80 hover:border-amber-400/60'
                  }`}
                >
                  <span className="font-[family-name:var(--font-heading)] text-sm font-bold text-amber-200">
                    {prov.label}
                  </span>
                  <span className="mt-1 text-xs leading-snug text-slate-300">
                    {prov.hint}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {/* API Key Input */}
          <div>
            <label
              htmlFor="ai-api-key-input"
              className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
            >
              API Key (Gemini hoặc OpenAI — Để trống để giữ nguyên)
            </label>
            <div className="relative flex items-center">
              <input
                id="ai-api-key-input"
                type={showApiKey ? 'text' : 'password'}
                autoComplete="off"
                value={aiApiKey}
                onChange={(e) => setAiApiKey(e.target.value)}
                placeholder={
                  settings?.hasAiKey
                    ? '✅ Đã lưu API Key trên server (để trống nếu không đổi)'
                    : 'Dán AIza... (Gemini) hoặc sk-... (OpenAI) nếu có'
                }
                className="min-h-[44px] w-full border-2 border-indigo-400/60 bg-slate-950 py-2 pr-10 pl-3 font-mono text-xs text-amber-100 placeholder:font-sans placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowApiKey((v) => !v)}
                aria-label={showApiKey ? 'Ẩn API Key' : 'Hiện API Key'}
                className="absolute right-2 flex h-8 w-8 cursor-pointer items-center justify-center text-slate-400 hover:text-amber-300"
              >
                {showApiKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* Model Override */}
          <div>
            <label
              htmlFor="ai-model-input"
              className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
            >
              Tên Model tùy chọn (Để trống dùng mặc định tối ưu)
            </label>
            <input
              id="ai-model-input"
              type="text"
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
              placeholder="VD: gemini-2.5-flash hoặc gpt-4o-mini"
              className="min-h-[44px] w-full border-2 border-indigo-400/60 bg-slate-950 px-3 py-2 font-mono text-xs text-white placeholder:font-sans placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {/* Optional Base URL */}
          <div>
            <label
              htmlFor="ai-baseurl-input"
              className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
            >
              OpenAI Base URL tùy chọn (Chỉ dùng khi qua Proxy riêng)
            </label>
            <input
              id="ai-baseurl-input"
              type="text"
              value={aiBaseUrl}
              onChange={(e) => setAiBaseUrl(e.target.value)}
              placeholder="VD: https://api.openai.com/v1"
              className="min-h-[44px] w-full border-2 border-indigo-400/60 bg-slate-950 px-3 py-2 font-mono text-xs text-white placeholder:font-sans placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {/* Optional New Teacher PIN */}
          <div>
            <label
              htmlFor="new-teacher-pin-input"
              className="mb-1.5 block font-[family-name:var(--font-heading)] text-xs font-bold tracking-wider text-amber-300 uppercase"
            >
              Đổi Mã PIN Giáo Viên (Để trống nếu giữ PIN hiện tại)
            </label>
            <div className="relative flex items-center">
              <input
                id="new-teacher-pin-input"
                type={showNewPin ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="Nhập PIN mới nếu muốn thay đổi..."
                className="min-h-[44px] w-full border-2 border-indigo-400/60 bg-slate-950 py-2 pr-10 pl-3 font-mono text-xs text-white placeholder:font-sans placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNewPin((v) => !v)}
                aria-label={showNewPin ? 'Ẩn PIN mới' : 'Hiện PIN mới'}
                className="absolute right-2 flex h-8 w-8 cursor-pointer items-center justify-center text-slate-400 hover:text-amber-300"
              >
                {showNewPin ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end border-t-2 border-indigo-900/80 pt-4">
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 border-2 border-amber-200 bg-amber-400 px-6 py-2.5 font-[family-name:var(--font-heading)] text-base font-extrabold text-slate-950 shadow-[0_4px_0_0_#92400e] transition hover:bg-amber-300 active:translate-y-1 disabled:opacity-60"
          >
            <Check className="h-5 w-5" />
            <span>
              {isSaving ? 'Đang lưu cấu hình...' : '💾 Lưu Toàn Bộ Cấu Hình'}
            </span>
          </button>
        </div>
      </section>
    </form>
  );
}
