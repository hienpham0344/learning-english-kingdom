'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Cable, ChevronDown, Eye, EyeOff, RefreshCw } from 'lucide-react';
import type { AiConnectionTestResponse } from '@/types/ai-studio';
import { TeacherPortrait } from './TeacherPinGate';
import type {
  AiProvider,
  TeacherSettingsPublic,
  TeacherSettingsUpdateRequest,
} from '@/types/kingdom';
import { DEFAULT_NPC_GREETING, DEFAULT_NPC_NAME } from '@/lib/constants';
import { getConnectionTestRequest, parseApiError } from '@/components/teacher/types';

interface NpcAiSettingsTabProps {
  settings: TeacherSettingsPublic | null;
  onSettingsUpdated: (next?: TeacherSettingsPublic) => Promise<void> | void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const AI_PROVIDERS: Array<{ id: AiProvider; label: string; summary: string }> = [
  {
    id: 'auto',
    label: 'Tự động (Khuyên dùng)',
    summary: 'Tự chọn nhà cung cấp theo khóa và mô hình đã cấu hình.',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    summary: 'Kết nối trực tiếp khóa Google AI Studio (ví dụ: gemini-3.5-flash-lite).',
  },
  {
    id: 'openai',
    label: 'OpenAI / Tương thích',
    summary: 'Kết nối khóa OpenAI hoặc cổng API tương thích chuẩn OpenAI.',
  },
];

const GEMINI_SUGGESTED_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-helium',
] as const;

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
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<AiConnectionTestResponse | null>(null);
  const [testError, setTestError] = useState('');
  const [discoveringModels, setDiscoveringModels] = useState(false);
  const [discoveredModels, setDiscoveredModels] = useState<string[] | null>(null);
  const [discoverError, setDiscoverError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const preflight = settings?.preflight;
  const request = settings && getConnectionTestRequest(settings, { aiProvider, aiModel, aiBaseUrl, aiApiKey });

  useEffect(() => {
    setResult(null);
    setTestError('');
    setTesting(false);
    return () => pending.current?.abort();
  }, [settings, aiProvider, aiApiKey, aiBaseUrl, aiModel, npcName, npcGreeting, newPin]);

  async function scanAvailableModels() {
    if (discoveringModels || !settings) return;
    setDiscoveringModels(true);
    setDiscoverError('');
    try {
      const payload = request ?? { target: 'saved' as const };
      const response = await fetch('/api/teacher/ai-models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data: { ok?: boolean; models?: string[]; error?: string } = await response.json();
      if (!response.ok || !data.ok || !Array.isArray(data.models) || data.models.length === 0) {
        setDiscoverError(data.error || 'Không quét được danh sách model từ khóa API.');
        return;
      }
      setDiscoveredModels(data.models);
      if (!aiModel.trim() || !data.models.includes(aiModel.trim())) {
        setAiModel(data.models[0]);
      }
    } catch {
      setDiscoverError('Không thể liên hệ máy chủ để quét model.');
    } finally {
      setDiscoveringModels(false);
    }
  }

  async function testConnection() {
    if (!request || testing) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setTesting(true);
    setResult(null);
    setTestError('');
    try {
      const response = await fetch('/api/teacher/ai-test', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request), signal: controller.signal,
      });
      const data: AiConnectionTestResponse & { error?: string } = await response.json();
      if (controller.signal.aborted) return;
      if (typeof data.ok !== 'boolean') {
        setTestError([data.code || 'HTTP ' + response.status, data.error || 'Không thể kiểm tra kết nối.'].join(' · '));
      } else setResult(data);
    } catch {
      if (!controller.signal.aborted) setTestError('Không thể liên hệ máy chủ. Hãy thử lại.');
    } finally {
      if (!controller.signal.aborted) setTesting(false);
    }
  }

  useEffect(() => {
    if (!settings) return;
    setNpcName(settings.npcName || DEFAULT_NPC_NAME);
    setNpcGreeting(settings.npcGreeting || DEFAULT_NPC_GREETING);
    setAiProvider(settings.aiProvider || 'auto');
    setAiBaseUrl(settings.aiBaseUrl || '');
    setAiModel(settings.aiModel || '');
    if (settings.preflight?.status === 'invalid_config') {
      setShowAdvancedAi(true);
    }
  }, [settings]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving || testing) return;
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

  const inputClass =
    'w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10';
  const flexInputClass =
    'min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10';
  const iconToggleClass =
    'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-stone-700 transition-colors hover:bg-stone-50';

  const aiBadge =
    preflight?.status === 'ready'
      ? {
          label: 'Đã kết nối',
          className: 'border border-emerald-200 bg-emerald-50 text-emerald-800',
        }
      : preflight?.status === 'invalid_config'
        ? {
            label: 'Cần kiểm tra',
            className: 'border border-rose-200 bg-rose-50 text-rose-800',
          }
        : {
            label: 'Chưa gắn khóa',
            className: 'border border-stone-200 bg-stone-100 text-stone-600',
          };

  const aiSummaryText =
    preflight?.status === 'ready'
      ? [
          preflight.resolvedModel || preflight.resolvedProvider || 'Sẵn sàng',
          preflight.keySource === 'db'
            ? 'Khóa riêng đã lưu'
            : preflight.keySource === 'env'
              ? 'Khóa hệ thống'
              : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : preflight?.status === 'invalid_config'
        ? preflight.messageVi
        : 'Tùy chọn — gắn khóa API nếu muốn dùng AI tự tạo câu hỏi.';

  return (
    <form
      onSubmit={handleSave}
      className="mx-auto max-w-2xl overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs"
    >
      <div className="divide-y divide-stone-100">
        {/* 1. Nhân vật Cô giáo hướng dẫn */}
        <section className="space-y-4 p-5 sm:p-6">
          <div className="flex items-center gap-3.5">
            <TeacherPortrait alt={npcName || 'Cô giáo'} />
            <div className="min-w-0">
              <h2 className="text-base font-semibold tracking-tight text-stone-900">
                Cô giáo hướng dẫn
              </h2>
              <p className="text-sm text-stone-500">
                Chào học sinh đầu màn chơi và gợi ý khi trả lời sai.
              </p>
            </div>
          </div>

          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <label htmlFor="npc-name-input" className="block text-sm font-medium text-stone-700">
                Tên hiển thị
              </label>
              <input
                id="npc-name-input"
                value={npcName}
                onChange={(e) => setNpcName(e.target.value)}
                placeholder="Cô Thảo · Tiếng Anh 6"
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="npc-greeting-input"
                className="block text-sm font-medium text-stone-700"
              >
                Lời chào đầu giờ
              </label>
              <textarea
                id="npc-greeting-input"
                rows={3}
                value={npcGreeting}
                onChange={(e) => setNpcGreeting(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* 2. Mã PIN giáo viên */}
        <section className="space-y-3 p-5 sm:p-6">
          <div className="space-y-0.5">
            <label
              htmlFor="new-teacher-pin"
              className="block text-base font-semibold tracking-tight text-stone-900"
            >
              Mã PIN giáo viên
            </label>
            <p className="text-sm text-stone-500">
              Nhập mã mới nếu muốn đổi mật khẩu vào trang quản lý.
            </p>
          </div>

          <div className="flex max-w-sm gap-2">
            <input
              id="new-teacher-pin"
              type={showNewPin ? 'text' : 'password'}
              autoComplete="new-password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="Để trống nếu giữ mã PIN hiện tại"
              className={flexInputClass}
            />
            <button
              type="button"
              onClick={() => setShowNewPin((prev) => !prev)}
              aria-label={showNewPin ? 'Ẩn mã PIN mới' : 'Hiện mã PIN mới'}
              className={iconToggleClass}
            >
              {showNewPin ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </section>

        {/* 3. Kết nối AI (tùy chọn) */}
        <section className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold tracking-tight text-stone-900">
                  Kết nối AI
                </h2>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${aiBadge.className}`}>
                  {aiBadge.label}
                </span>
              </div>
              <p
                className={`text-sm ${
                  preflight?.status === 'invalid_config' ? 'text-rose-700' : 'text-stone-500'
                }`}
              >
                {aiSummaryText}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowAdvancedAi((prev) => !prev)}
              aria-expanded={showAdvancedAi}
              aria-controls="ai-advanced-panel"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
            >
              {showAdvancedAi ? 'Thu gọn' : 'Thiết lập'}
              <ChevronDown
                size={15}
                aria-hidden
                className={`transition-transform ${showAdvancedAi ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {showAdvancedAi && (
            <div
              id="ai-advanced-panel"
              className="mt-4 space-y-4 rounded-xl border border-stone-200/80 bg-stone-50/50 p-4"
            >
              <div className="space-y-1.5">
                <label htmlFor="ai-provider" className="block text-sm font-medium text-stone-700">
                  Nhà cung cấp AI
                </label>
                <select
                  id="ai-provider"
                  value={aiProvider}
                  onChange={(e) => setAiProvider(e.target.value as AiProvider)}
                  className={inputClass}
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
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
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
                        placeholder={
                          preflight?.keySource === 'db'
                            ? 'Để trống nếu giữ khóa đã lưu'
                            : 'Nhập khóa API...'
                        }
                        className={flexInputClass}
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey((prev) => !prev)}
                        aria-label={showApiKey ? 'Ẩn khóa API' : 'Hiện khóa API'}
                        className={iconToggleClass}
                      >
                        {showApiKey ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="ai-model-input"
                      className="block text-sm font-medium text-stone-700"
                    >
                      Mô hình (tùy chọn)
                    </label>
                    <input
                      id="ai-model-input"
                      value={aiModel}
                      onChange={(e) => setAiModel(e.target.value)}
                      placeholder={aiProvider === 'gemini' ? 'gemini-3.5-flash-lite' : 'gpt-4o-mini'}
                      className={inputClass}
                    />
                    {aiProvider === 'gemini' && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-stone-500">
                            {discoveredModels ? `Tìm thấy ${discoveredModels.length} model:` : 'Gợi ý:'}
                          </span>
                          {(discoveredModels ?? GEMINI_SUGGESTED_MODELS).map((modelId) => {
                            const active =
                              (aiModel.trim() || 'gemini-3.5-flash-lite') === modelId;
                            return (
                              <button
                                key={modelId}
                                type="button"
                                onClick={() => setAiModel(modelId)}
                                className={`cursor-pointer rounded-lg border px-2 py-0.5 text-[11px] font-medium transition ${
                                  active
                                    ? 'border-stone-900 bg-stone-900 text-white'
                                    : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:bg-stone-50'
                                }`}
                              >
                                {modelId}
                              </button>
                            );
                          })}
                        </div>
                        {discoverError && (
                          <p className="text-[11px] text-rose-600">{discoverError}</p>
                        )}
                      </div>
                    )}
                  </div>

                  {aiProvider === 'openai' && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="ai-baseurl-input"
                        className="block text-sm font-medium text-stone-700"
                      >
                        Base URL (tùy chọn)
                      </label>
                      <input
                        id="ai-baseurl-input"
                        type="url"
                        value={aiBaseUrl}
                        onChange={(e) => setAiBaseUrl(e.target.value)}
                        placeholder="https://api.openai.com/v1"
                        className={inputClass}
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={testConnection}
                  disabled={testing || isSaving || !settings}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Cable size={15} aria-hidden /> {testing ? 'Đang kiểm tra…' : 'Kiểm tra kết nối'}
                </button>
                {aiProvider === 'gemini' && (
                  <button
                    type="button"
                    onClick={scanAvailableModels}
                    disabled={discoveringModels || testing || isSaving || !settings}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RefreshCw size={14} className={discoveringModels ? 'animate-spin' : ''} aria-hidden />
                    {discoveringModels ? 'Đang quét…' : 'Quét model khả dụng'}
                  </button>
                )}
                {request?.target === 'draft' && (
                  <span aria-live="polite" className="text-xs text-stone-500">
                    {testing ? 'Đang thử bản nháp…' : 'Kiểm tra trên cấu hình đang nhập'}
                  </span>
                )}
              </div>

              {(result || testError) && (
                <div
                  role={result?.ok ? 'status' : 'alert'}
                  className={`space-y-1 rounded-xl border p-3.5 text-sm wrap-anywhere ${
                    result?.ok
                      ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900'
                      : 'border-rose-200 bg-rose-50 text-rose-900'
                  }`}
                >
                  <p className="font-medium">
                    {result?.ok ? 'Kết nối thành công: ' : 'Kết nối thất bại: '}
                    {testError || result?.messageVi}
                  </p>
                  {result && (
                    <p className="text-xs opacity-80">
                      {[result.resolvedProvider, result.resolvedModel, `${result.latencyMs} ms`]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <div className="flex items-center justify-end border-t border-stone-100 bg-stone-50/60 px-5 py-3.5 sm:px-6">
        <button
          type="submit"
          disabled={isSaving || testing}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSaving ? 'Đang lưu…' : 'Lưu thay đổi'}
        </button>
      </div>
    </form>
  );
}
