'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Crown,
  GraduationCap,
  LogOut,
  Settings,
  Sparkles,
  Swords,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import type {
  LeaderboardResponse,
  TeacherSettingsPublic,
} from '@/types/kingdom';
import {
  DEFAULT_SESSION_NAME,
  KINGDOM_TITLE,
  NPC_TEACHER_SPRITE,
  SCHOOL_NAME,
} from '@/lib/constants';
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
    label: '✨ AI Tạo Đề Nhanh',
    icon: Sparkles,
  },
  {
    id: 'question-bank',
    label: '📥 Kho Câu Hỏi & Nạp Đề Có Sẵn',
    icon: Upload,
  },
  {
    id: 'npc-ai',
    label: '👩‍🏫 NPC Cô Giáo & Cấu Hình AI',
    icon: Settings,
  },
  {
    id: 'session-reset',
    label: '👑 Ca Học & Reset Bảng Xếp Hạng',
    icon: Crown,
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
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0f172a] p-6 text-center text-slate-100">
        <div className="h-20 w-20 border-4 border-amber-300 bg-[#0b1022] p-2">
          <img
            src={NPC_TEACHER_SPRITE}
            alt="NPC Cô Giáo"
            className="h-full w-full object-contain [image-rendering:pixelated]"
          />
        </div>
        <p className="mt-4 font-[family-name:var(--font-heading)] text-lg font-bold text-amber-200">
          Đang kiểm tra ấn tín Cổng Giáo Viên...
        </p>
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
    <div
      className="min-h-screen bg-gradient-to-b from-[#0f172a] via-[#161838] to-[#1e1b4b] text-slate-100"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 0%, rgba(251, 191, 36, 0.12), transparent 55%), linear-gradient(180deg, #0f172a 0%, #1e1b4b 100%)',
      }}
    >
      {/* Teacher Admin Header */}
      <header className="border-b-4 border-amber-500/80 bg-[#0b1120]/95 shadow-[0_6px_0_0_rgba(120,53,15,0.5)]">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="h-14 w-14 shrink-0 border-4 border-amber-300 bg-[#0b1022] p-1.5 shadow-[0_4px_0_0_#78350f]">
              <img
                src={NPC_TEACHER_SPRITE}
                alt="NPC Cô Giáo"
                className="h-full w-full object-contain [image-rendering:pixelated]"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="border border-amber-400/70 bg-amber-500/15 px-2 py-0.5 font-[family-name:var(--font-heading)] text-xs font-bold text-amber-300 uppercase">
                  🏰 {SCHOOL_NAME}
                </span>
                <span className="border border-emerald-400/60 bg-emerald-500/15 px-2.5 py-0.5 font-[family-name:var(--font-heading)] text-xs font-bold text-emerald-200">
                  Ca học: {currentSessionName}
                </span>
              </div>
              <h1 className="mt-1 flex items-center gap-2 font-[family-name:var(--font-heading)] text-xl font-bold text-amber-200 sm:text-2xl">
                <GraduationCap className="h-6 w-6 text-amber-300" />
                <span>Trang Giáo Viên — {KINGDOM_TITLE}</span>
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex min-h-[42px] items-center gap-1.5 border-2 border-emerald-400 bg-emerald-600/90 px-3.5 py-1.5 font-[family-name:var(--font-heading)] text-xs font-bold text-white shadow-[0_3px_0_0_#064e3b] hover:bg-emerald-500 active:translate-y-0.5"
            >
              <Swords className="h-4 w-4" />
              <span>⚔️ Đấu Trường HS</span>
            </Link>

            <Link
              href="/leaderboard"
              className="inline-flex min-h-[42px] items-center gap-1.5 border-2 border-amber-300 bg-amber-400 px-3.5 py-1.5 font-[family-name:var(--font-heading)] text-xs font-extrabold text-slate-950 shadow-[0_3px_0_0_#92400e] hover:bg-amber-300 active:translate-y-0.5"
            >
              <Trophy className="h-4 w-4" />
              <span>🏆 Bảng Phong Thần</span>
            </Link>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 border-2 border-rose-400/70 bg-rose-950/70 px-3.5 py-1.5 font-[family-name:var(--font-heading)] text-xs font-bold text-rose-200 shadow-[0_3px_0_0_#4c0519] hover:border-rose-300 hover:bg-rose-900/70 active:translate-y-0.5"
            >
              <LogOut className="h-4 w-4" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Clean 4-Tab Navigation Bar */}
        <nav
          aria-label="Các phân mục quản trị Giáo Viên"
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          {TEACHER_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-[50px] cursor-pointer items-center justify-center gap-2 border-2 px-3.5 py-2.5 text-center font-[family-name:var(--font-heading)] text-sm font-bold transition active:translate-y-0.5 ${
                  active
                    ? 'border-amber-200 bg-amber-400 text-slate-950 shadow-[0_4px_0_0_#92400e]'
                    : 'border-indigo-400/50 bg-[#141c36]/90 text-slate-200 shadow-[0_4px_0_0_#0b1120] hover:border-amber-300/80 hover:text-amber-200'
                }`}
              >
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Feedback Toast Banner */}
        {toast && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 border-2 px-4 py-3 text-sm font-bold ${
              toast.type === 'success'
                ? 'border-emerald-400 bg-emerald-950/90 text-emerald-200'
                : 'border-rose-400 bg-rose-950/90 text-rose-200'
            }`}
          >
            <span>
              {toast.type === 'success' ? '✅ ' : '⚠️ '}
              {toast.message}
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Đóng thông báo"
              className="cursor-pointer p-1 opacity-80 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Active Tab Content */}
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
