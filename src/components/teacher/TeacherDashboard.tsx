'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Compass,
  FileSpreadsheet,
  LogOut,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import type {
  LeaderboardResponse,
  TeacherSettingsPublic,
} from '@/types/kingdom';
import { DEFAULT_SESSION_NAME, SCHOOL_NAME } from '@/lib/constants';
import { TeacherPinGate } from '@/components/teacher/TeacherPinGate';
import { AiStageGeneratorTab } from '@/components/teacher/AiStageGeneratorTab';
import { QuestionBankImportTab } from '@/components/teacher/QuestionBankImportTab';
import { NpcAiSettingsTab } from '@/components/teacher/NpcAiSettingsTab';
import { SessionResetTab } from '@/components/teacher/SessionResetTab';
import {
  WORLD_TEACHER_SPRITE,
  getFallbackTeacherSpriteUrl,
  type TeacherStageWithQuestions,
  type TeacherStagesResponse,
} from '@/components/teacher/types';

export type TeacherTabId =
  | 'question-bank'
  | 'import-doc'
  | 'ai-generate'
  | 'session-reset'
  | 'npc-ai';

interface ToastBanner {
  type: 'success' | 'error';
  message: string;
}

interface NavGroup {
  heading: string;
  items: Array<{
    id: TeacherTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'Giáo án & Ngân hàng đề',
    items: [
      {
        id: 'question-bank',
        label: 'Danh sách ải & Đề',
        icon: BookOpen,
      },
      {
        id: 'import-doc',
        label: 'Nạp đề Word / Excel',
        icon: FileSpreadsheet,
      },
      {
        id: 'ai-generate',
        label: 'Soạn ải theo chủ đề',
        icon: Compass,
      },
    ],
  },
  {
    heading: 'Vận hành lớp học',
    items: [
      {
        id: 'session-reset',
        label: 'Ca học & Bảng điểm',
        icon: Users,
      },
      {
        id: 'npc-ai',
        label: 'Trợ giảng & Mã PIN',
        icon: SlidersHorizontal,
      },
    ],
  },
];

export function TeacherDashboard() {
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<TeacherTabId>('question-bank');
  const [importTargetStageId, setImportTargetStageId] = useState<string | null>(
    null,
  );
  const [teacherSpriteFallback, setTeacherSpriteFallback] =
    useState<boolean>(false);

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

  const totalQuestions = useMemo(
    () =>
      stages.reduce(
        (sum, st) => sum + (st.questions?.length ?? st.questionCount ?? 0),
        0,
      ),
    [stages],
  );

  const activeSessionName =
    leaderboard?.sessionName || settings?.sessionName || DEFAULT_SESSION_NAME;
  const participantCount = leaderboard?.entries?.length ?? 0;

  if (!authChecked) {
    return (
      <div className="flex min-h-screen flex-col bg-[#F6F5F0] text-[#18181B]">
        <div className="h-14 border-b border-[#E5E2DA] bg-[#FAF9F5]" />
        <div className="flex flex-1 items-center justify-center px-4">
          <div className="w-full max-w-[420px] rounded-xl border border-[#E2DFD7] bg-white p-8">
            <div className="flex items-center gap-3.5">
              <div className="h-12 w-12 animate-pulse rounded-xl bg-[#EFECE4]" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-28 animate-pulse rounded bg-[#EFECE4]" />
                <div className="h-5 w-44 animate-pulse rounded bg-[#E8E4DA]" />
              </div>
            </div>
            <div className="mt-6 h-10 w-full animate-pulse rounded-lg bg-[#F2EFE8]" />
          </div>
        </div>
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

  const allNavItems = NAV_GROUPS.flatMap((g) => g.items);

  return (
    <div className="min-h-screen bg-[#F6F5F0] text-[#18181B] lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* Desktop Left Editorial Rail */}
      <aside className="hidden border-r border-[#E2DFD7] bg-[#F0EEE7] lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="border-b border-[#E2DFD7] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#DFDCD2] bg-white p-1">
              <img
                src={
                  teacherSpriteFallback
                    ? getFallbackTeacherSpriteUrl()
                    : WORLD_TEACHER_SPRITE
                }
                alt="Cô giáo"
                onError={() => {
                  if (!teacherSpriteFallback) setTeacherSpriteFallback(true);
                }}
                className="h-full w-full object-contain [image-rendering:pixelated]"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#78736A]">
                {SCHOOL_NAME}
              </p>
              <p className="truncate font-heading text-[16px] font-bold tracking-tight text-[#18181B]">
                Sổ Giáo Án Lớp 6
              </p>
            </div>
          </div>
        </div>

        {/* Active Classroom Status Block */}
        <div className="px-3.5 pt-3.5">
          <div className="rounded-lg border border-[#E2DFD7] bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#047857]">
                <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                Ca đang mở
              </span>
              <span className="text-[11.5px] font-medium text-[#71717A]">
                {participantCount} học sinh
              </span>
            </div>
            <p
              title={activeSessionName}
              className="mt-1 truncate text-[13.5px] font-semibold text-[#18181B]"
            >
              {activeSessionName}
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t border-[#F0EEE8] pt-2.5">
              <Link
                href="/leaderboard"
                className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2 text-[12px] font-medium text-[#27272A] transition-colors hover:border-[#C9C4B8] hover:bg-white"
              >
                <span>Bảng Vàng</span>
                <ArrowUpRight className="h-3 w-3 text-[#71717A]" />
              </Link>
              <Link
                href="/"
                className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2 text-[12px] font-medium text-[#27272A] transition-colors hover:border-[#C9C4B8] hover:bg-white"
              >
                <span>Vào game</span>
                <ArrowUpRight className="h-3 w-3 text-[#71717A]" />
              </Link>
            </div>
          </div>
        </div>

        {/* Grouped Navigation */}
        <nav
          aria-label="Danh mục giáo án"
          className="flex-1 space-y-5 overflow-y-auto px-3.5 py-5"
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.heading}>
              <p className="mb-1.5 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#7D786E]">
                {group.heading}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`group relative flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13.5px] ${
                        isActive
                          ? 'bg-white font-semibold text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.05)] ring-1 ring-[#DFDCD3]'
                          : 'font-medium text-[#52504A] hover:bg-[#E7E4DC]/70 hover:text-[#18181B]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        {isActive ? (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#1D4ED8]"
                          />
                        ) : null}
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive
                              ? 'text-[#1D4ED8]'
                              : 'text-[#7D786E] group-hover:text-[#3F3F46]'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>

                      {item.id === 'question-bank' && stages.length > 0 ? (
                        <span
                          className={`ml-2 shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                            isActive
                              ? 'bg-[#EFF6FF] text-[#1E40AF]'
                              : 'bg-[#E5E2D9] text-[#52504A]'
                          }`}
                        >
                          {stages.length}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-[#E2DFD7] p-3.5">
          <div className="mb-2 flex items-center justify-between px-2 text-[11.5px] text-[#78736A]">
            <span>Tổng ngân hàng đề</span>
            <span className="font-semibold tabular-nums text-[#3F3F46]">
              {stages.length} ải · {totalQuestions} câu
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#DCD8CE] bg-white px-3 text-[13px] font-medium text-[#52525B] transition-colors hover:border-[#C5C0B4] hover:bg-[#FAF9F5] hover:text-[#18181B]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Compact Header */}
      <div className="sticky top-0 z-30 border-b border-[#E2DFD7] bg-[#FAF9F5]/95 backdrop-blur-xs lg:hidden">
        <div className="flex h-13 items-center justify-between gap-2 px-4">
          <div className="min-w-0 flex-1">
            <p className="truncate font-heading text-[14.5px] font-bold text-[#18181B]">
              Sổ Giáo Án Lớp 6
            </p>
            <p className="truncate text-[11px] text-[#6B675E]">
              {activeSessionName} ({participantCount} HS)
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              href="/leaderboard"
              className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-md border border-[#DCD8CE] bg-white px-2 text-[12px] font-medium text-[#18181B]"
            >
              Bảng Vàng
            </Link>
            <Link
              href="/"
              className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-md border border-[#DCD8CE] bg-white px-2 text-[12px] font-medium text-[#18181B]"
            >
              Vào game
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Đăng xuất"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[#DCD8CE] bg-white text-[#52525B]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex gap-1 overflow-x-auto border-t border-[#ECE9E1] px-3 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {allNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] ${
                  isActive
                    ? 'bg-[#18181B] font-semibold text-white'
                    : 'font-medium text-[#52525B] hover:bg-[#EFECE4]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Editorial Work Surface */}
      <main className="min-w-0">
        <div className="mx-auto max-w-[1000px] px-4 py-5 sm:px-7 lg:px-10 lg:py-7">
          {toast ? (
            <div
              role="status"
              className={`mb-6 flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-[13.5px] ${
                toast.type === 'success'
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                  : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {toast.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
                )}
                <span className="font-medium">{toast.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Đóng thông báo"
                className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-current/70 hover:bg-black/5 hover:text-current"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {activeTab === 'question-bank' ? (
            <QuestionBankImportTab
              mode="library"
              stages={stages}
              isLoadingStages={isLoadingStages}
              onRefreshStages={loadStages}
              onNotify={notify}
              onRequestImportForStage={(stageId) => {
                setImportTargetStageId(stageId || null);
                setActiveTab('import-doc');
              }}
              onRequestAiGenerate={() => {
                setActiveTab('ai-generate');
              }}
            />
          ) : null}

          {activeTab === 'import-doc' ? (
            <QuestionBankImportTab
              mode="import"
              stages={stages}
              isLoadingStages={isLoadingStages}
              preselectedStageId={importTargetStageId}
              onRefreshStages={loadStages}
              onNotify={notify}
              onOpenStageLibrary={() => {
                setActiveTab('question-bank');
              }}
            />
          ) : null}

          {activeTab === 'ai-generate' ? (
            <AiStageGeneratorTab
              onStageCreated={loadStages}
              onNotify={notify}
              onOpenStageLibrary={() => {
                setActiveTab('question-bank');
              }}
            />
          ) : null}

          {activeTab === 'session-reset' ? (
            <SessionResetTab
              leaderboard={leaderboard}
              settings={settings}
              isLoadingLeaderboard={isLoadingLeaderboard}
              onRefreshAll={refreshAll}
              onNotify={notify}
            />
          ) : null}

          {activeTab === 'npc-ai' ? (
            <NpcAiSettingsTab
              settings={settings}
              onSettingsUpdated={async (updated) => {
                if (updated) {
                  setSettings(updated);
                } else {
                  await loadSettings();
                }
              }}
              onNotify={notify}
            />
          ) : null}
        </div>
      </main>
    </div>
  );
}
