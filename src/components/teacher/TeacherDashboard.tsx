'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Compass,
  RefreshCw,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import type { LeaderboardResponse, TeacherSettingsPublic } from '@/types/kingdom';
import { DEFAULT_SESSION_NAME } from '@/lib/constants';
import { PageShell } from '@/components/layout/PageShell';
import { PixelButton, PixelFrame, PixelSectionHeader } from '@/components/pixel/PixelFrame';
import { TeacherHeader, TeacherPinGate } from '@/components/teacher/TeacherPinGate';
import { AiStageGeneratorTab } from '@/components/teacher/AiStageGeneratorTab';
import { QuestionBankImportTab } from '@/components/teacher/QuestionBankImportTab';
import { NpcAiSettingsTab } from '@/components/teacher/NpcAiSettingsTab';
import { SessionResetTab } from '@/components/teacher/SessionResetTab';
import type { TeacherStageWithQuestions, TeacherStagesResponse } from '@/components/teacher/types';

const TABS = [
  { id: 'question-bank', label: 'Ngân hàng đề', icon: BookOpen },
  { id: 'ai-generate', label: 'Soạn ải với AI', icon: Compass },
  { id: 'session-reset', label: 'Ca học & Điểm', icon: Users },
  { id: 'npc-ai', label: 'Trợ giảng & PIN', icon: SlidersHorizontal },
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
  const [settings, setSettings] = useState<TeacherSettingsPublic | null>(null);
  const [stages, setStages] = useState<TeacherStageWithQuestions[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(null);

  const [isLoadingStages, setIsLoadingStages] = useState<boolean>(false);
  const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastBanner | null>(null);

  const notify = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5500);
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
        TeacherSettingsPublic | { settings?: TeacherSettingsPublic };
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
      setToast(null);
    }
  };

  const questionStats = useMemo(() => {
    let total = 0;
    let multipleChoice = 0;
    let typing = 0;
    for (const st of stages) {
      const list = st.questions;
      total += list ? list.length : (st.questionCount ?? 0);
      for (const q of list ?? []) {
        if (q.questionType === 'multiple_choice') multipleChoice += 1;
        else if (q.questionType === 'typing') typing += 1;
      }
    }
    return { total, multipleChoice, typing };
  }, [stages]);

  const activeSessionName =
    leaderboard?.sessionName || settings?.sessionName || DEFAULT_SESSION_NAME;
  const participantCount = leaderboard?.entries?.length ?? 0;

  if (!authChecked) {
    return (
      <PageShell
        variant="admin"
        maxWidth="standard"
        header={<TeacherHeader />}
        mainClassName="grid items-center"
      >
        <PixelFrame
          variant="royal"
          role="status"
          className="mx-auto w-full max-w-md p-6 text-center text-[#241307]"
        >
          Đang kiểm tra phiên đăng nhập…
        </PixelFrame>
      </PageShell>
    );
  }
  if (!authenticated) {
    return <TeacherPinGate onAuthenticated={() => setAuthenticated(true)} />;
  }

  const tabs = TABS.map(({ id, icon: Icon, label }) => (
    <PixelButton
      key={id}
      variant={activeTab === id ? 'gold' : 'wood'}
      aria-pressed={activeTab === id}
      onClick={() => setActiveTab(id)}
      className="min-h-11 w-full min-w-0 px-1! py-1 lg:justify-start! lg:px-3!"
    >
      <Icon size={18} aria-hidden="true" className="shrink-0" />
      {label}
    </PixelButton>
  ));

  return (
    <PageShell
      variant="admin"
      maxWidth="admin"
      header={<TeacherHeader sessionName={activeSessionName} onLogout={handleLogout} />}
      className="text-[15px] leading-[1.45] [&_.font-heading]:leading-[1.4] [&_h2]:leading-[1.4] [&_.rpg-parchment]:bg-[#f9efd8] [&_[role=alert]]:leading-[1.4]"
      toast={
        toast && (
          <PixelFrame
            variant="parchment"
            role="status"
            className="flex max-w-md items-center gap-3 p-4 text-[#241307]"
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="shrink-0 text-emerald-800" />
            ) : (
              <AlertCircle className="shrink-0 text-rose-800" />
            )}
            <p className="min-w-0 wrap-anywhere font-bold">{toast.message}</p>
            <PixelButton
              variant="wood"
              onClick={() => setToast(null)}
              aria-label="Đóng thông báo"
              className="w-11 shrink-0 px-0!"
            >
              <X size={18} />
            </PixelButton>
          </PixelFrame>
        )
      }
    >
      <h1 className="sr-only">Hội Đồng Giáo Viên</h1>
      <nav
        aria-label="Công cụ giáo viên"
        className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:hidden"
      >
        {tabs}
      </nav>
      <div className="lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-5 lg:items-start">
        <aside className="hidden lg:block sticky top-20 space-y-4">
          <PixelFrame variant="wood" className="p-4">
            <nav aria-label="Công cụ giáo viên" className="space-y-3">
              {tabs}
            </nav>
          </PixelFrame>
          <PixelFrame variant="parchment" className="space-y-3 p-4 text-[#241307]">
            <PixelSectionHeader title="Vương Quốc" />
            <dl className="space-y-2">
              <div>
                <dt>Ca đang mở</dt>
                <dd className="wrap-anywhere font-bold">{activeSessionName}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Học sinh</dt>
                <dd className="font-bold">{participantCount}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Ải đang mở</dt>
                <dd className="font-bold">
                  {stages.filter((s) => s.isPublished).length} / {stages.length}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Tổng câu hỏi</dt>
                <dd className="font-bold">{questionStats.total}</dd>
              </div>
              <div className="flex justify-between text-xs text-[#5c351f]">
                <dt>Trắc nghiệm · Gõ chữ</dt>
                <dd className="font-bold">
                  {questionStats.multipleChoice} · {questionStats.typing}
                </dd>
              </div>
            </dl>
            <PixelButton
              variant="tile"
              className="w-full"
              disabled={isLoadingStages || isLoadingLeaderboard}
              onClick={() => void refreshAll()}
            >
              <RefreshCw size={16} /> Làm mới
            </PixelButton>
          </PixelFrame>
        </aside>
        <div className="@container/workspace min-w-0">
          {activeTab === 'question-bank' && (
            <QuestionBankImportTab
              stages={stages}
              isLoadingStages={isLoadingStages}
              onRefreshStages={loadStages}
              onNotify={notify}
              onRequestAiGenerate={() => setActiveTab('ai-generate')}
            />
          )}
          {activeTab === 'ai-generate' && (
            <AiStageGeneratorTab
              onStageCreated={loadStages}
              onNotify={notify}
              onOpenStageLibrary={() => setActiveTab('question-bank')}
            />
          )}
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
      </div>
    </PageShell>
  );
}
