'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  DEFAULT_NPC_GREETING,
  DEFAULT_NPC_NAME,
  DEFAULT_SESSION_NAME,
  NPC_TEACHER_SPRITE,
  SCHOOL_NAME,
} from '@/lib/constants';
import type {
  BattleCompleteResponse,
  KingdomStateResponse,
  PlayerProfile,
  StageSummary,
} from '@/types/kingdom';
import { TopHudBar } from '@/components/game/TopHudBar';
import {
  KingdomGate,
  PLAYER_TOKEN_STORAGE_KEY,
  clearStoredPlayer,
  persistPlayerLocally,
} from '@/components/game/KingdomGate';
import { StageSelectMap } from '@/components/platformer/StageSelectMap';
import { SideScrollerLevel } from '@/components/platformer/SideScrollerLevel';
import {
  TeacherNpcDialog,
  hasSeenTutorial,
} from '@/components/npc/TeacherNpcDialog';

export default function HomePage() {
  const [kingdomState, setKingdomState] = useState<KingdomStateResponse | null>(
    null,
  );
  const [bootLoading, setBootLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  const [switchingKnight, setSwitchingKnight] = useState(false);
  const [activeStage, setActiveStage] = useState<StageSummary | null>(null);
  const [tutorialOpen, setTutorialOpen] = useState(false);

  const fetchKingdomState = useCallback(async (overrideToken?: string | null) => {
    try {
      let token = overrideToken;
      if (token === undefined && typeof window !== 'undefined') {
        token = window.localStorage.getItem(PLAYER_TOKEN_STORAGE_KEY);
      }

      const query = token
        ? `?playerToken=${encodeURIComponent(token)}`
        : '';
      const res = await fetch(`/api/kingdom/state${query}`, {
        cache: 'no-store',
      });

      if (!res.ok) {
        throw new Error('Không thể tải dữ liệu Tiểu Vương Quốc Phước Tân.');
      }

      const data = (await res.json()) as KingdomStateResponse;

      if (data.player) {
        persistPlayerLocally(data.player);
      } else if (token) {
        clearStoredPlayer();
      }

      setKingdomState(data);
      setBootError(null);
      return data;
    } catch (err) {
      setBootError(
        err instanceof Error
          ? err.message
          : 'Không thể kết nối máy chủ.',
      );
      return null;
    } finally {
      setBootLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchKingdomState().then((data) => {
      if (data?.player && !hasSeenTutorial()) {
        setTutorialOpen(true);
      }
    });
  }, [fetchKingdomState]);

  const handlePlayerJoined = async (joinedPlayer: PlayerProfile) => {
    setSwitchingKnight(false);
    setActiveStage(null);
    persistPlayerLocally(joinedPlayer);

    const refreshed = await fetchKingdomState(joinedPlayer.playerToken);
    if (!refreshed) {
      setKingdomState((prev) =>
        prev
          ? { ...prev, player: joinedPlayer }
          : {
              sessionId: joinedPlayer.sessionId,
              sessionName: DEFAULT_SESSION_NAME,
              schoolName: SCHOOL_NAME,
              npcName: DEFAULT_NPC_NAME,
              npcGreeting: DEFAULT_NPC_GREETING,
              npcAvatarUrl: NPC_TEACHER_SPRITE,
              stages: [],
              player: joinedPlayer,
            },
      );
    }

    if (!hasSeenTutorial()) {
      setTutorialOpen(true);
    }
  };

  const handleBattleSynced = useCallback(
    (
      stageId: string,
      result: BattleCompleteResponse,
      expectedPlayerId?: string,
    ) => {
      setKingdomState((prev) => {
        if (!prev) return prev;
        if (
          expectedPlayerId &&
          prev.player &&
          prev.player.id !== expectedPlayerId
        ) {
          return prev;
        }

        const updatedStages = prev.stages.map((st) => {
          if (st.id !== stageId) return st;
          return {
            ...st,
            bestScore: Math.max(st.bestScore || 0, result.bestScore),
            stars: Math.max(st.stars || 0, result.stars),
            cleared: st.cleared || result.cleared,
          };
        });

        const clearedCount = updatedStages.filter(
          (st) => st.isPublished !== false && st.cleared,
        ).length;

        const updatedPlayer: PlayerProfile | null = prev.player
          ? {
              ...prev.player,
              totalScore: result.totalScore,
              stagesCleared: Math.max(prev.player.stagesCleared, clearedCount),
              rank: result.rank,
              position: result.position,
            }
          : null;

        if (updatedPlayer) {
          persistPlayerLocally(updatedPlayer);
        }

        return {
          ...prev,
          stages: updatedStages,
          player: updatedPlayer,
        };
      });
    },
    [],
  );

  const handleReturnToMap = useCallback(() => {
    setActiveStage(null);
    fetchKingdomState();
  }, [fetchKingdomState]);

  const orderedStages = useMemo(() => {
    const all = kingdomState?.stages ?? [];
    const pub = all.filter((s) => s.isPublished !== false);
    const list = pub.length > 0 ? pub : all;
    return [...list].sort((a, b) => a.sortOrder - b.sortOrder);
  }, [kingdomState?.stages]);

  const nextStage = useMemo(() => {
    if (!activeStage) return null;
    const idx = orderedStages.findIndex((s) => s.id === activeStage.id);
    if (idx >= 0 && idx + 1 < orderedStages.length) {
      return orderedStages[idx + 1];
    }
    return null;
  }, [activeStage, orderedStages]);

  const handleContinueNextStage = useCallback(() => {
    if (nextStage) {
      setActiveStage(nextStage);
    } else {
      handleReturnToMap();
    }
  }, [nextStage, handleReturnToMap]);

  const handleSwitchKnight = () => {
    setActiveStage(null);
    setSwitchingKnight(true);
  };

  const currentPlayer = kingdomState?.player ?? null;
  const sessionName = kingdomState?.sessionName || DEFAULT_SESSION_NAME;
  const npcName = kingdomState?.npcName || DEFAULT_NPC_NAME;
  const npcGreeting = kingdomState?.npcGreeting || DEFAULT_NPC_GREETING;
  const npcAvatarUrl = kingdomState?.npcAvatarUrl || NPC_TEACHER_SPRITE;

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#e0f2fe]">
      <TopHudBar
        sessionName={sessionName}
        player={switchingKnight ? null : currentPlayer}
        inBattle={Boolean(activeStage)}
        onReturnMap={handleReturnToMap}
        onOpenRules={() => setTutorialOpen(true)}
        onSwitchKnight={handleSwitchKnight}
      />

      <main className="relative h-full w-full overflow-hidden">
        {bootLoading ? (
          <div className="kingdom-starfield flex h-full w-full items-center justify-center px-4">
            <div className="border-4 border-[#180c06] bg-[#3b1d0e] p-1.5 shadow-[0_8px_0_#070a12]">
              <div className="flex items-center gap-3.5 border-2 border-[#fbbf24] bg-[#fff8e7] px-5 py-3.5 shadow-[inset_2px_2px_0_#ffffff]">
                <img
                  src="/world/actors/teacher.png"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.src.endsWith(NPC_TEACHER_SPRITE)) {
                      img.src = NPC_TEACHER_SPRITE;
                    }
                  }}
                  alt={npcName}
                  className="pixel-art h-11 w-11 shrink-0 object-contain"
                />
                <div>
                  <p className="text-xs font-extrabold tracking-wider text-[#b45309] uppercase">
                    Tiểu Vương Quốc Phước Tân
                  </p>
                  <p className="text-sm font-extrabold text-[#1c130c]">
                    Đang trải bản đồ Vương Quốc...
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : bootError && !kingdomState ? (
          <div className="kingdom-starfield flex h-full w-full items-center justify-center px-4">
            <div className="w-full max-w-md border-4 border-[#180c06] bg-[#3b1d0e] p-1.5 shadow-[0_8px_0_#070a12]">
              <div className="border-2 border-[#dc2626] bg-[#fff8e7] p-5 text-center shadow-[inset_2px_2px_0_#ffffff]">
                <span className="inline-block border-2 border-[#180c06] bg-[#dc2626] px-2.5 py-0.5 text-xs font-extrabold text-[#fffbeb]">
                  MẤT KẾT NỐI VƯƠNG QUỐC
                </span>
                <h2 className="mt-2.5 text-lg font-extrabold text-[#1c130c]">
                  Không thể kết nối máy chủ
                </h2>
                <p className="mt-1.5 text-sm font-bold text-[#5c3a1e]">
                  {bootError}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setBootLoading(true);
                    fetchKingdomState();
                  }}
                  className="mt-5 inline-flex h-11 cursor-pointer items-center justify-center gap-2 border-2 border-[#180c06] bg-[#10b981] px-5 text-sm font-extrabold text-[#052e16] shadow-[inset_2px_2px_0_#a7f3d0,inset_-2px_-2px_0_#047857,0_4px_0_#180c06] hover:bg-[#34d399] active:translate-y-[3px] active:shadow-[0_1px_0_#180c06]"
                >
                  <RotateCcw className="h-4 w-4" strokeWidth={2.5} />
                  <span>Kết nối lại</span>
                </button>
              </div>
            </div>
          </div>
        ) : !currentPlayer || switchingKnight ? (
          <KingdomGate
            npcName={npcName}
            npcGreeting={npcGreeting}
            npcAvatarUrl={npcAvatarUrl}
            existingToken={null}
            previousPlayer={switchingKnight ? currentPlayer : null}
            onCancelSwitch={
              switchingKnight ? () => setSwitchingKnight(false) : undefined
            }
            onJoined={handlePlayerJoined}
          />
        ) : activeStage ? (
          <SideScrollerLevel
            key={activeStage.id}
            stage={activeStage}
            player={currentPlayer}
            npcName={npcName}
            npcAvatarUrl={npcAvatarUrl}
            isModalOpen={tutorialOpen}
            nextStageTitle={nextStage?.title ?? null}
            onNextStage={handleContinueNextStage}
            onExitToMap={handleReturnToMap}
            onBattleSynced={(stageId, result) =>
              handleBattleSynced(stageId, result, currentPlayer.id)
            }
          />
        ) : (
          <StageSelectMap
            player={currentPlayer}
            stages={kingdomState?.stages ?? []}
            sessionName={sessionName}
            npcName={npcName}
            npcGreeting={npcGreeting}
            npcAvatarUrl={npcAvatarUrl}
            isModalOpen={tutorialOpen}
            onSelectStage={(stage) => setActiveStage(stage)}
            onOpenRules={() => setTutorialOpen(true)}
          />
        )}
      </main>

      <TeacherNpcDialog
        open={tutorialOpen}
        npcName={npcName}
        npcSpriteUrl={npcAvatarUrl}
        playerName={currentPlayer?.displayName}
        onClose={() => setTutorialOpen(false)}
      />
    </div>
  );
}
