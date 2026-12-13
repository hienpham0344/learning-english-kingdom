'use client';

import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import type {
  AiProvider,
  TeacherSettingsPublic,
  TeacherSettingsUpdateRequest,
} from '@/types/kingdom';
import { DEFAULT_NPC_GREETING, DEFAULT_NPC_NAME } from '@/lib/constants';
import {
  TEACHER_UI,
  WORLD_TEACHER_SPRITE,
  getFallbackTeacherSpriteUrl,
  parseApiError,
} from '@/components/teacher/types';

interface NpcAiSettingsTabProps {
  settings: TeacherSettingsPublic | null;
  onSettingsUpdated: (next?: TeacherSettingsPublic) => Promise<void> | void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const AI_PROVIDERS: Array<{ id: AiProvider; label: string; summary: string }> = [
  {
    id: 'auto',
    label: 'Tự động (Khuyên dùng)',
    summary:
      'Tự động dùng khóa hệ thống hoặc lời giải thích tiếng Việt chuẩn trong ngân hàng đề.',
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
  const [showAdvancedAi, setShowAdvancedAi] = useState<boolean>(false);
  const [spriteFallback, setSpriteFallback] = useState<boolean>(false);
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
      onNotify(
        'error',
        'Vui lòng nhập đầy đủ tên hiển thị và lời chào của Cô giáo hướng dẫn.',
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
        const msg = await parseApiError(
          res,
          'Không thể lưu thay đổi. Vui lòng thử lại.',
        );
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
    <form onSubmit={handleSave} className="space-y-6">
      <div className="border-b border-[#E5E2DA] pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7A756B]">
          Cá nhân hóa lớp học &amp; Bảo mật
        </p>
        <h1 className="mt-1 font-heading text-[24px] font-bold tracking-tight text-[#18181B]">
          Trợ giảng trong game &amp; Mã PIN
        </h1>
        <p className="mt-1 text-[13.5px] text-[#52525B]">
          Tùy chỉnh nhân vật Cô giáo đón học sinh ở cổng Vương Quốc, đổi mã PIN
          quản trị và kết nối khóa AI riêng khi cần.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Teacher NPC Persona & Full-Width In-Game Dialogue Preview */}
        <section className={`space-y-4 p-6 lg:col-span-7 ${TEACHER_UI.sheet}`}>
          <div>
            <h2 className="font-heading text-[17px] font-bold text-[#18181B]">
              Nhân vật Cô giáo hướng dẫn
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#6B675E]">
              Hiển thị ở sảnh làng và khung gợi ý khi học sinh trả lời sai.
            </p>
          </div>

          <div>
            <label htmlFor="npc-name-input" className={TEACHER_UI.label}>
              Tên gọi hiển thị trong game
            </label>
            <input
              id="npc-name-input"
              type="text"
              value={npcName}
              onChange={(e) => setNpcName(e.target.value)}
              placeholder="Ví dụ: Cô Thảo · Tiếng Anh 6"
              className={TEACHER_UI.input}
            />
          </div>

          <div>
            <label htmlFor="npc-greeting-input" className={TEACHER_UI.label}>
              Lời chào &amp; dặn dò học sinh đầu giờ
            </label>
            <textarea
              id="npc-greeting-input"
              rows={2}
              value={npcGreeting}
              onChange={(e) => setNpcGreeting(e.target.value)}
              placeholder="Nhập lời chào khích lệ học sinh trước khi bước vào các ải…"
              className={`${TEACHER_UI.input} leading-relaxed`}
            />
          </div>

          {/* Full-Width Game-Accurate Preview */}
          <div className="pt-1">
            <span className="mb-1.5 block text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#7A756B]">
              Xem trước hộp thoại trong game
            </span>
            <div className="flex w-full items-start gap-3.5 rounded-xl border-2 border-[#DFDCD2] bg-[#FAF8F2] p-4">
              <div className="flex h-15 w-15 shrink-0 items-center justify-center rounded-xl border border-[#E5E1D6] bg-white p-1.5">
                <img
                  src={
                    spriteFallback
                      ? getFallbackTeacherSpriteUrl()
                      : WORLD_TEACHER_SPRITE
                  }
                  alt={npcName || 'Cô giáo'}
                  onError={() => {
                    if (!spriteFallback) setSpriteFallback(true);
                  }}
                  className="h-full w-full object-contain [image-rendering:pixelated]"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center rounded-md bg-[#18181B] px-2 py-0.5 text-[11.5px] font-semibold text-white">
                  {npcName.trim() || DEFAULT_NPC_NAME}
                </div>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#27272A]">
                  “{npcGreeting.trim() || DEFAULT_NPC_GREETING}”
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Dedicated Teacher PIN Security Card */}
        <section className={`flex flex-col justify-between p-6 lg:col-span-5 ${TEACHER_UI.sheet}`}>
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E6E3DA] bg-[#F6F5F0] text-[#18181B]">
                <ShieldCheck className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="font-heading text-[17px] font-bold text-[#18181B]">
                  Mã PIN cổng Giáo viên
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#6B675E]">
                  Bảo vệ sổ giáo án và bảng điều khiển lớp học khỏi học sinh mở
                  nhầm.
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="new-teacher-pin" className={TEACHER_UI.label}>
                Đặt mã PIN mới (tùy chọn)
              </label>
              <div className="relative flex items-center">
                <input
                  id="new-teacher-pin"
                  type={showNewPin ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="Để trống nếu giữ mã PIN hiện tại"
                  className={`${TEACHER_UI.input} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPin((prev) => !prev)}
                  aria-label={showNewPin ? 'Ẩn mã PIN mới' : 'Hiện mã PIN mới'}
                  className="absolute right-1.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[#71717A] hover:bg-[#F3F1EC] hover:text-[#18181B]"
                >
                  {showNewPin ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className={TEACHER_UI.hint}>
                Nên dùng mã dễ nhớ gồm 4–8 ký tự (ví dụ năm học hoặc mã lớp).
                Nếu để trống ô này khi bấm Lưu, mã PIN đang dùng vẫn giữ nguyên.
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-lg border border-[#ECE9E1] bg-[#FAF9F5] p-3.5 text-[12px] leading-relaxed text-[#5C584F]">
            Phiên đăng nhập của Giáo viên được lưu an toàn bằng cookie bảo mật
            trên trình duyệt hiện tại cho tới khi bấm <strong>Đăng xuất</strong>.
          </div>
        </section>
      </div>

      {/* Progressive Disclosure: Advanced Custom AI Key Settings */}
      <section className={TEACHER_UI.sheet}>
        <button
          type="button"
          onClick={() => setShowAdvancedAi((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-4 text-left"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            {showAdvancedAi ? (
              <ChevronDown className="h-4 w-4 text-[#52525B]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[#52525B]" />
            )}
            <span className="font-heading text-[15.5px] font-bold text-[#18181B]">
              Kết nối khóa AI riêng (Tùy chọn nâng cao)
            </span>
            <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#065F46]">
              {settings?.hasAiKey
                ? 'Đã lưu khóa AI riêng'
                : 'Chế độ Tự động · Sẵn sàng'}
            </span>
          </div>
          <span className="text-[12.5px] font-medium text-[#71717A]">
            {showAdvancedAi ? 'Thu gọn' : 'Mở cấu hình'}
          </span>
        </button>

        {showAdvancedAi ? (
          <div className="space-y-5 border-t border-[#ECEAE3] px-6 py-5">
            <div>
              <span className={TEACHER_UI.label}>Chế độ trợ lý giải thích</span>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {AI_PROVIDERS.map((p) => {
                  const selected = aiProvider === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setAiProvider(p.id)}
                      className={`cursor-pointer rounded-lg border p-3.5 text-left transition-colors ${
                        selected
                          ? 'border-[#18181B] bg-[#FAF9F5] ring-1 ring-[#18181B]'
                          : 'border-[#E5E2DA] bg-white hover:border-[#BDB8AA]'
                      }`}
                    >
                      <p className="text-[13.5px] font-semibold text-[#18181B]">
                        {p.label}
                      </p>
                      <p className="mt-1 text-[12px] leading-relaxed text-[#6B675E]">
                        {p.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {aiProvider !== 'auto' ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ai-api-key-input" className={TEACHER_UI.label}>
                    Khóa API ({aiProvider === 'gemini' ? 'Gemini' : 'OpenAI'})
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
                          ? 'Đã có khóa lưu sẵn — nhập mới nếu muốn thay'
                          : 'Dán khóa API vào đây…'
                      }
                      className={`${TEACHER_UI.input} pr-10 font-mono text-[13px]`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey((prev) => !prev)}
                      aria-label={showApiKey ? 'Ẩn khóa API' : 'Hiện khóa API'}
                      className="absolute right-1.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[#71717A] hover:bg-[#F3F1EC] hover:text-[#18181B]"
                    >
                      {showApiKey ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="ai-model-input" className={TEACHER_UI.label}>
                    Tên mô hình (tùy chọn)
                  </label>
                  <input
                    id="ai-model-input"
                    type="text"
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    placeholder={
                      aiProvider === 'gemini'
                        ? 'Mặc định: gemini-2.5-flash'
                        : 'Mặc định: gpt-4o-mini'
                    }
                    className={`${TEACHER_UI.input} font-mono text-[13px]`}
                  />
                </div>

                {aiProvider === 'openai' ? (
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="ai-baseurl-input"
                      className={TEACHER_UI.label}
                    >
                      Địa chỉ máy chủ OpenAI Base URL (tùy chọn)
                    </label>
                    <input
                      id="ai-baseurl-input"
                      type="url"
                      value={aiBaseUrl}
                      onChange={(e) => setAiBaseUrl(e.target.value)}
                      placeholder="https://api.openai.com/v1"
                      className={`${TEACHER_UI.input} font-mono text-[13px]`}
                    />
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-[12.5px] text-[#6B675E]">
                Ở chế độ <strong>Tự động</strong>, Giáo viên không cần nhập khóa
                API: trò chơi tự động sử dụng bộ lời giải thích Tiếng Việt biên
                soạn sẵn hoặc khóa môi trường trên máy chủ.
              </p>
            )}
          </div>
        ) : null}
      </section>

      <div className="flex items-center justify-end gap-3 pt-1">
        <button
          type="submit"
          disabled={isSaving}
          className={`${TEACHER_UI.btnPrimary} h-11 px-6`}
        >
          {isSaving ? 'Đang lưu cài đặt…' : 'Lưu thay đổi'}
        </button>
      </div>
    </form>
  );
}
