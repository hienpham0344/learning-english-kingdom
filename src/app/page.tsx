'use client';

import React, { useCallback, useEffect, useState } from 'react';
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
import { KingdomVillageCanvas } from '@/components/platformer/KingdomVillageCanvas';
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
    <div className="flex min-h-dvh flex-col bg-[#0d121d] text-slate-100">
      <TopHudBar
        sessionName={sessionName}
        player={switchingKnight ? null : currentPlayer}
        inBattle={Boolean(activeStage)}
        onReturnMap={handleReturnToMap}
        onOpenRules={() => setTutorialOpen(true)}
        onSwitchKnight={handleSwitchKnight}
      />

      <main className="flex-1">
        {bootLoading ? (
          <div className="flex min-h-[calc(100dvh-3rem)] items-center justify-center px-4">
            <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-[#151c2c] px-5 py-4">
              <img
                src={NPC_TEACHER_SPRITE}
                alt={npcName}
                className="pixel-art h-8 w-8 object-contain"
              />
              <span className="text-sm font-medium text-slate-300">
                Đang tải dữ liệu...
              </span>
            </div>
          </div>
        ) : bootError && !kingdomState ? (
          <div className="mx-auto max-w-md px-4 py-16 text-center">
            <div className="rounded-xl border border-slate-700/90 bg-[#151c2c] p-6">
              <h2 className="text-base font-bold text-slate-100">
                Không thể kết nối máy chủ
              </h2>
              <p className="mt-1.5 text-sm text-slate-400">{bootError}</p>
              <button
                type="button"
                onClick={() => {
                  setBootLoading(true);
                  fetchKingdomState();
                }}
                className="mt-4 inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={2} />
                <span>Thử lại</span>
              </button>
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
            stage={activeStage}
            player={currentPlayer}
            npcName={npcName}
            npcAvatarUrl={npcAvatarUrl}
            isModalOpen={tutorialOpen}
            onExitToMap={handleReturnToMap}
            onBattleSynced={(stageId, result) =>
              handleBattleSynced(stageId, result, currentPlayer.id)
            }
          />
        ) : (
          <KingdomVillageCanvas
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
