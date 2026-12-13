'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_NPC_GREETING,
  DEFAULT_NPC_NAME,
  DEFAULT_SESSION_NAME,
  KINGDOM_TITLE,
  NPC_TEACHER_SPRITE,
  SCHOOL_NAME,
} from '@/lib/constants';
import type {
  BattleCompleteResponse,
  KingdomStateResponse,
  PlayerProfile,
  StageSummary,
} from '@/types/kingdom';
import { PixelButton, PixelFrame } from '@/components/pixel/PixelFrame';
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
        // Token belonged to a reset/archived session -> clean up stale token
        clearStoredPlayer();
      }

      setKingdomState(data);
      setBootError(null);
      return data;
    } catch (err) {
      setBootError(
        err instanceof Error
          ? err.message
          : 'Không thể kết nối máy chủ Vương Quốc.',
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

    // Refresh full kingdom state with the joined player's token so stage progress is synced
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
    <div className="kingdom-starfield flex min-h-screen flex-col">
      <TopHudBar
        sessionName={sessionName}
        player={switchingKnight ? null : currentPlayer}
        inBattle={Boolean(activeStage)}
        onReturnMap={handleReturnToMap}
        onOpenRules={() => setTutorialOpen(true)}
        onSwitchKnight={handleSwitchKnight}
      />

      <main className="flex-1 pb-12">
        {bootLoading ? (
          <div className="mx-auto flex max-w-xl flex-col items-center justify-center px-4 py-20 text-center">
            <PixelFrame variant="gold" className="w-full p-8">
              <img
                src={NPC_TEACHER_SPRITE}
                alt={npcName}
                className="pixel-art animate-rpg-float mx-auto h-24 w-24 object-contain"
              />
              <p className="mt-4 font-pixel text-2xl tracking-widest text-amber-300 uppercase">
                🏰 Đang mở cổng {KINGDOM_TITLE}...
              </p>
              <p className="mt-1 text-base font-semibold text-slate-300">
                {SCHOOL_NAME} • Đấu Trường Tiếng Anh 6
              </p>
            </PixelFrame>
          </div>
        ) : bootError && !kingdomState ? (
          <div className="mx-auto max-w-xl px-4 py-16 text-center">
            <PixelFrame variant="crimson" className="p-7">
              <h2 className="text-2xl font-extrabold text-rose-200">
                ⚠️ Chưa Kết Nối Được Cổng Vương Quốc
              </h2>
              <p className="mt-2 text-lg font-semibold text-rose-100">
                {bootError}
              </p>
              <div className="mt-5">
                <PixelButton
                  variant="gold"
                  size="md"
                  onClick={() => {
                    setBootLoading(true);
                    fetchKingdomState();
                  }}
                >
                  🔄 Kết nối lại ngay
                </PixelButton>
              </div>
            </PixelFrame>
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

      <footer className="border-t border-indigo-400/20 bg-[#090d1c]/90 px-4 py-4 text-center text-sm font-semibold text-slate-400">
        🏰 <span className="font-bold text-amber-300">{KINGDOM_TITLE}</span> •{' '}
        {SCHOOL_NAME} — Học Tiếng Anh Lớp 6 Qua Thế Giới RPG 16-Bit
      </footer>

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
