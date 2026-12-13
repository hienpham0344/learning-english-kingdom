'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  LogOut,
  RotateCcw,
  Settings,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import type {
  LeaderboardResponse,
  TeacherSettingsPublic,
} from '@/types/kingdom';
import { DEFAULT_SESSION_NAME } from '@/lib/constants';
import { TeacherPinGate } from '@/components/teacher/TeacherPinGate';
import { AiStageGeneratorTab } from '@/components/teacher/AiStageGeneratorTab';
import { QuestionBankImportTab } from '@/components/teacher/QuestionBankImportTab';
import { NpcAiSettingsTab } from '@/components/teacher/NpcAiSettingsTab';
import { SessionResetTab } from '@/components/teacher/SessionResetTab';
import type {
  TeacherStageWithQuestions,
  TeacherStagesResponse,
} from '@/components/teacher/types';

type TeacherTabId = 'ai-generate' | 'question-bank' | 'npc-ai' | 'session-reset';

interface ToastBanner {
  type: 'success' | 'error';
  message: string;
}

const TEACHER_TABS: Array<{
  id: TeacherTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'ai-generate',
    label: 'AI tạo đề',
    icon: Sparkles,
  },
  {
    id: 'question-bank',
    label: 'Kho câu hỏi',
    icon: BookOpen,
  },
  {
    id: 'npc-ai',
    label: 'NPC & Cấu hình AI',
    icon: Settings,
  },
  {
    id: 'session-reset',
    label: 'Ca học & Reset',
    icon: RotateCcw,
  },
];

export function TeacherDashboard() {
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<TeacherTabId>('ai-generate');

  const [settings, setSettings] = useState<TeacherSettingsPublic | null>(null);
  const [stages, setStages] = useState<TeacherStageWithQuestions[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(
    null,
  );

  const [isLoadingStages, setIsLoadingStages] = useState<boolean>(false);
  const [isLoadingLeaderboard, setIsLoadingLeaderboard] =
    useState<boolean>(false);
  const [toast, setToast] = useState<ToastBanner | null>(null);

  const notify = useCallback(
    (type: 'success' | 'error', message: string) => {
      setToast({ type, message });
    },
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Check authentication status on mount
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
      if (!res.ok) return;
      const data = (await res.json()) as TeacherStagesResponse;
      if (Array.isArray(data?.stages)) {
        setStages(data.stages);
      }
    } catch {
      // Handled gracefully
    } finally {
      setIsLoadingStages(false);
    }
  }, []);

  const loadLeaderboard = useCallback(async () => {
    setIsLoadingLeaderboard(true);
    try {
      const res = await fetch('/api/leaderboard', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as LeaderboardResponse;
      setLeaderboard(data);
    } catch {
      // Handled gracefully
    } finally {
      setIsLoadingLeaderboard(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadSettings(), loadStages(), loadLeaderboard()]);
  }, [loadSettings, loadStages, loadLeaderboard]);

  useEffect(() => {
    if (authenticated) {
      void refreshAll();
    }
  }, [authenticated, refreshAll]);

  const handleLogout = async () => {
    try {
      await fetch('/api/teacher/auth', { method: 'DELETE' });
    } catch {
      // Ignore network errors during logout
    } finally {
      setAuthenticated(false);
      setToast(null);
    }
  };

  if (!authChecked) {
    return (
      <div
        role="status"
        className="flex min-h-screen items-center justify-center bg-[#0d121d] text-sm text-slate-400"
      >
        Đang kiểm tra đăng nhập…
      </div>
    );
  }

  if (!authenticated) {
    return (
      <TeacherPinGate
        onAuthenticated={() => {
          setAuthenticated(true);
        }}
      />
    );
  }

  const currentSessionName =
    leaderboard?.sessionName || settings?.sessionName || DEFAULT_SESSION_NAME;

  return (
    <div className="min-h-screen bg-[#0d121d] text-slate-100 [color-scheme:dark]">
      <header className="border-b border-slate-800">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
            <h1 className="font-sans text-xl font-bold tracking-tight">Quản trị lớp học</h1>
            <span
              title={currentSessionName}
              className="max-w-full truncate rounded-full bg-slate-800/80 px-3 py-1 text-xs text-slate-300 sm:max-w-72"
            >
              Ca học: {currentSessionName}
            </span>
          </div>
          <nav
            aria-label="Điều hướng lớp học"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium text-slate-300"
          >
            <Link href="/leaderboard" className="inline-flex items-center gap-2 hover:text-white">
              <Trophy className="h-4 w-4" />
              Bảng xếp hạng
            </Link>
            <Link href="/" className="inline-flex items-center gap-2 hover:text-white">
              <Swords className="h-4 w-4" />
              Vào game
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-slate-200 hover:bg-slate-800"
            >
              <LogOut className="h-4 w-4" />
              Đăng xuất
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <nav
          aria-label="Quản trị lớp học"
          className="grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-[#141b2b] p-1.5 md:grid-cols-4"
        >
          {TEACHER_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 py-2 text-sm transition-colors ${
                  active
                    ? 'bg-amber-500 font-semibold text-slate-950 hover:bg-amber-400'
                    : 'font-medium text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                }`}
              >
                <tab.icon className="h-4 w-4 shrink-0" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {toast && (
          <div
            role="status"
            className="flex items-center gap-3 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm text-slate-100"
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-[18px] w-[18px] shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="h-[18px] w-[18px] shrink-0 text-rose-300" />
            )}
            <span className="min-w-0 flex-1 break-words">{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Đóng thông báo"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {activeTab === 'ai-generate' && (
          <AiStageGeneratorTab
            onStageCreated={loadStages}
            onJumpToQuestionBank={() => setActiveTab('question-bank')}
            onNotify={notify}
          />
        )}

        {activeTab === 'question-bank' && (
          <QuestionBankImportTab
            stages={stages}
            isLoadingStages={isLoadingStages}
            onRefreshStages={loadStages}
            onNotify={notify}
          />
        )}

        {activeTab === 'npc-ai' && (
          <NpcAiSettingsTab
            settings={settings}
            onSettingsUpdated={async (next) => {
              if (next) {
                setSettings(next);
              } else {
                await loadSettings();
              }
            }}
            onNotify={notify}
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
      </main>
    </div>
  );
}
