'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import type { LeaderboardResponse, TeacherSettingsPublic } from '@/types/kingdom';
import { TeacherHeader, TeacherPinGate } from '@/components/teacher/TeacherPinGate';
import { AiStageGeneratorTab } from '@/components/teacher/AiStageGeneratorTab';
import { QuestionBankImportTab } from '@/components/teacher/QuestionBankImportTab';
import { NpcAiSettingsTab } from '@/components/teacher/NpcAiSettingsTab';
import { SessionResetTab } from '@/components/teacher/SessionResetTab';
import type { TeacherStageWithQuestions, TeacherStagesResponse } from '@/components/teacher/types';
import { initialStudio, restoreStudio, STUDIO_STORAGE_KEY } from '@/lib/ai-studio/studio-state';

const TABS = [
  { id: 'question-bank', label: 'Bộ câu hỏi' },
  { id: 'ai-generate', label: 'Soạn bằng AI' },
  { id: 'session-reset', label: 'Lớp & Bảng điểm' },
  { id: 'npc-ai', label: 'Cài đặt' },
] as const;

export type TeacherTabId = (typeof TABS)[number]['id'];

interface ToastBanner {
  type: 'success' | 'error';
  message: string;
}

export function TeacherDashboard() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [activeTab, setActiveTab] = useState<TeacherTabId>('question-bank');
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [settings, setSettings] = useState<TeacherSettingsPublic | null>(null);
  const [studio, setStudio] = useState(() => {
    try {
      return typeof window === 'undefined' ? initialStudio() : restoreStudio(sessionStorage.getItem(STUDIO_STORAGE_KEY));
    } catch {
      return initialStudio();
    }
  });
  const [storageFailed, setStorageFailed] = useState(false);
  const [stages, setStages] = useState<TeacherStageWithQuestions[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(null);

  const [isLoadingStages, setIsLoadingStages] = useState<boolean>(false);
  const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastBanner | null>(null);

  const notify = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    try {
      const serialized = JSON.stringify(studio);
      if (serialized === JSON.stringify(initialStudio())) sessionStorage.removeItem(STUDIO_STORAGE_KEY);
      else sessionStorage.setItem(STUDIO_STORAGE_KEY, serialized);
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
  }, [authenticated, studio]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/teacher/auth', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return { authenticated: false };
        return (await res.json()) as { authenticated?: boolean };
      })
      .then((body) => {
        if (!cancelled) {
          setAuthenticated(Boolean(body?.authenticated));
          setAuthChecked(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthenticated(false);
          setAuthChecked(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/teacher/settings', { cache: 'no-store' });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!res.ok) return;
      const raw = (await res.json()) as
        | TeacherSettingsPublic
        | { settings?: TeacherSettingsPublic };
      const parsed = raw && 'npcName' in raw ? raw : raw?.settings;
      if (parsed) {
        setSettings(parsed);
      }
    } catch {
      // Handled gracefully
    }
  }, []);

  const loadStages = useCallback(async () => {
    setIsLoadingStages(true);
    try {
      const res = await fetch('/api/teacher/stages', { cache: 'no-store' });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!res.ok) throw new Error();
      const data = (await res.json()) as TeacherStagesResponse;
      if (Array.isArray(data?.stages)) {
        setStages(data.stages);
      }
    } catch {
      notify('error', 'Không thể tải danh sách ải. Hãy thử làm mới.');
    } finally {
      setIsLoadingStages(false);
    }
  }, [notify]);

  const loadLeaderboard = useCallback(async () => {
    setIsLoadingLeaderboard(true);
    try {
      const res = await fetch('/api/leaderboard', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as LeaderboardResponse;
      if (data && Array.isArray(data.entries)) {
        setLeaderboard(data);
      }
    } catch {
      // Handled gracefully
    } finally {
      setIsLoadingLeaderboard(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadSettings(), loadStages(), loadLeaderboard()]);
  }, [loadLeaderboard, loadSettings, loadStages]);

  useEffect(() => {
    if (authenticated) {
      void refreshAll();
    }
  }, [authenticated, refreshAll]);

  const handleLogout = async () => {
    try {
      await fetch('/api/teacher/auth', { method: 'DELETE' });
    } catch {
      // Ignore disconnect errors
    } finally {
      setAuthenticated(false);
      setStudio(initialStudio());
      try { sessionStorage.removeItem(STUDIO_STORAGE_KEY); } catch { /* Storage disabled. */ }
      setToast(null);
    }
  };

  const handleTabListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabRefs.current.findIndex((tab) => tab === event.target);
    if (index === -1) return;

    let nextIndex: number;
    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (index + 1) % TABS.length;
        break;
      case 'ArrowLeft':
        nextIndex = (index + TABS.length - 1) % TABS.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = TABS.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    // Keep the current panel and its draft mounted until the user activates a tab.
    tabRefs.current[nextIndex]?.focus();
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-dvh flex-col bg-[#f6f5f0] text-stone-900">
        <TeacherHeader />
        <main className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-10">
          <div
            role="status"
            className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-600 shadow-xs"
          >
            Đang kiểm tra phiên đăng nhập…
          </div>
        </main>
      </div>
    );
  }

  if (!authenticated) {
    return <TeacherPinGate onAuthenticated={() => setAuthenticated(true)} />;
  }

  const headerTabs = (
    <div
      role="tablist"
      aria-label="Công cụ giáo viên"
      onKeyDown={handleTabListKeyDown}
      className="grid grid-cols-2 gap-1 py-1.5 sm:flex sm:items-stretch sm:gap-5 sm:py-0 lg:h-full lg:gap-6"
    >
      {TABS.map(({ id, label }, index) => {
        const isActive = activeTab === id;
        return (
          <button
            key={id}
            ref={(tab) => {
              tabRefs.current[index] = tab;
            }}
            type="button"
            role="tab"
            id={`teacher-tab-${id}`}
            aria-selected={isActive}
            aria-controls={`teacher-panel-${id}`}
            tabIndex={isActive ? 0 : -1}
            onClick={() => setActiveTab(id)}
            className={`relative inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-stone-900 sm:rounded-none sm:px-1 lg:h-full ${
              isActive
                ? 'bg-stone-100 font-semibold text-stone-900 sm:bg-transparent sm:after:absolute sm:after:inset-x-0 sm:after:-bottom-px sm:after:h-0.5 sm:after:bg-stone-900'
                : 'font-medium text-stone-500 hover:bg-stone-50 hover:text-stone-900 sm:hover:bg-transparent'
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#f6f5f0] font-sans text-stone-900 selection:bg-stone-900/15 selection:text-stone-900 [&_h1]:font-sans [&_h2]:font-sans [&_h3]:font-sans [&_h4]:font-sans">
      <TeacherHeader onLogout={handleLogout} navigation={headerTabs} />

      <main className="@container/workspace mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <h1 className="sr-only">Trang quản lý giáo viên</h1>

        <div
          id={`teacher-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`teacher-tab-${activeTab}`}
        >
          {activeTab === 'question-bank' && (
            <QuestionBankImportTab
              stages={stages}
              isLoadingStages={isLoadingStages}
              onRefreshStages={loadStages}
              onNotify={notify}
              onRequestAiGenerate={() => setActiveTab('ai-generate')}
              onSessionChanged={() => {
                void loadLeaderboard();
                void loadSettings();
              }}
            />
          )}

          <div hidden={activeTab !== 'ai-generate'}>
            {storageFailed && <p role="alert" className="mb-3 text-sm font-bold text-rose-900">
              Trình duyệt không lưu được bản nháp. Đừng tải lại trang trước khi phát hành.
            </p>}
            <AiStageGeneratorTab
              studio={studio}
              setStudio={setStudio}
              settings={settings}
              onOpenAiSettings={() => {
                setActiveTab('npc-ai');
                tabRefs.current[TABS.findIndex((tab) => tab.id === 'npc-ai')]?.focus();
              }}
              onStageCreated={loadStages}
              onNotify={notify}
              onOpenStageLibrary={() => setActiveTab('question-bank')}
            />
          </div>

          {activeTab === 'session-reset' && (
            <SessionResetTab
              leaderboard={leaderboard}
              settings={settings}
              isLoadingLeaderboard={isLoadingLeaderboard}
              onRefreshAll={refreshAll}
              onNotify={notify}
            />
          )}

          {activeTab === 'npc-ai' && (
            <NpcAiSettingsTab
              settings={settings}
              onSettingsUpdated={async (updated) => {
                if (updated) setSettings(updated);
                else await loadSettings();
              }}
              onNotify={notify}
            />
          )}
        </div>
      </main>

      {toast && (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 flex max-w-md items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm text-stone-900 shadow-lg"
        >
          {toast.type === 'success' ? (
            <CheckCircle2 size={18} className="shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle size={18} className="shrink-0 text-red-600" />
          )}
          <p className="min-w-0 flex-1 wrap-anywhere font-medium">{toast.message}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Đóng thông báo"
            className="cursor-pointer rounded-lg p-1 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
