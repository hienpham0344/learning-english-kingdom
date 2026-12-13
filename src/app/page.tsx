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
import { BrassCornerPins } from '@/components/pixel/PixelFrame';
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
    <div className="relative h-dvh w-screen overflow-hidden bg-[#2b1a0e]">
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
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#6ab7f2] via-[#b7e2fa] to-[#63a355] px-4">
            <div className="rpg-parchment flex items-center gap-3.5 rounded-2xl px-6 py-4">
              <BrassCornerPins />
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
                <p className="text-xs font-extrabold tracking-wide text-[#9a3412] uppercase">
                  Tiểu Vương Quốc Phước Tân
                </p>
                <p className="text-sm font-extrabold text-[#2d190b]">
                  Đang mở cổng vương quốc...
                </p>
              </div>
            </div>
          </div>
        ) : bootError && !kingdomState ? (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#6ab7f2] via-[#b7e2fa] to-[#63a355] px-4">
            <div className="rpg-parchment w-full max-w-md rounded-2xl p-6 text-center">
              <BrassCornerPins />
              <h2 className="text-lg font-extrabold text-[#2d190b]">
                Không thể kết nối máy chủ
              </h2>
              <p className="mt-1.5 text-sm font-semibold text-[#6b4c30]">
                {bootError}
              </p>
              <button
                type="button"
                onClick={() => {
                  setBootLoading(true);
                  fetchKingdomState();
                }}
                className="rpg-btn-gold mt-5 inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 text-sm font-extrabold"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={2.2} />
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
