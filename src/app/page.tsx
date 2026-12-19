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
import { PageShell } from '@/components/layout/PageShell';
import { PixelBadge, PixelButton, PixelFrame } from '@/components/pixel/PixelFrame';
import { TopHudBar } from '@/components/game/TopHudBar';
import {
  KingdomGate,
  PLAYER_TOKEN_STORAGE_KEY,
  clearStoredPlayer,
  getStoredTokenForSession,
  persistPlayerLocally,
} from '@/components/game/KingdomGate';
import { StageSelectMap } from '@/components/platformer/StageSelectMap';
import { SideScrollerLevel } from '@/components/platformer/SideScrollerLevel';
import {
  TeacherNpcDialog,
  TeacherStudyOpener,
  TeacherPortrait,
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
  const [tutorialTab, setTutorialTab] = useState<'guide' | 'study' | null>(null);
  const tutorialOpen = tutorialTab !== null;
  const openStudy = useCallback(() => setTutorialTab('study'), []);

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

      let data = (await res.json()) as KingdomStateResponse;

      if (data.player) {
        persistPlayerLocally(data.player);
      } else {
        const savedForSession =
          overrideToken === undefined ? getStoredTokenForSession(data.sessionId) : null;
        if (savedForSession && savedForSession !== token) {
          const retryRes = await fetch(
            `/api/kingdom/state?playerToken=${encodeURIComponent(savedForSession)}`,
            { cache: 'no-store' },
          );
          if (retryRes.ok) {
            const retryData = (await retryRes.json()) as KingdomStateResponse;
            if (retryData.player) {
              persistPlayerLocally(retryData.player);
              data = retryData;
            } else if (token) {
              clearStoredPlayer();
            }
          } else if (token) {
            clearStoredPlayer();
          }
        } else if (token) {
          clearStoredPlayer();
        }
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
        setTutorialTab('guide');
      }
    });
  }, [fetchKingdomState]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !activeStage) {
        void fetchKingdomState();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [activeStage, fetchKingdomState]);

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
      setTutorialTab('guide');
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
    return [...list].sort(
      (a, b) =>
        (Number(Boolean(a.isRoyalArena)) - Number(Boolean(b.isRoyalArena))) ||
        (a.sortOrder - b.sortOrder),
    );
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

  const tutorial = (
    <TeacherNpcDialog
      open={tutorialOpen}
      initialTab={tutorialTab ?? undefined}
      npcName={npcName}
      npcSpriteUrl={npcAvatarUrl}
      playerName={currentPlayer?.displayName}
      stages={orderedStages}
      playerToken={currentPlayer?.playerToken}
      inActiveBattle={Boolean(activeStage)}
      onClose={() => setTutorialTab(null)}
    />
  );

  const showBootError = bootError && !kingdomState;
  if (
    activeStage &&
    currentPlayer &&
    !bootLoading &&
    !showBootError &&
    !switchingKnight
  ) {
    return (
      <div className="relative h-dvh w-full overflow-hidden">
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
        {tutorial}
      </div>
    );
  }

  const showGate = !currentPlayer || switchingKnight;
  const centered = bootLoading || showBootError;
  return (
    <PageShell
      variant="kingdom"
      maxWidth={centered || showGate ? 'full' : 'standard'}
      className={showGate ? 'royal-hall-root' : ''}
      mainClassName={
        centered
          ? 'relative flex items-center justify-center px-3 py-4 sm:px-5 sm:py-6'
          : showGate
            ? 'relative flex flex-col'
            : ''
      }
      header={
        <TopHudBar
          sessionName={sessionName}
          player={switchingKnight ? null : currentPlayer}
          theme={showGate ? 'royal' : 'default'}
          onReturnMap={handleReturnToMap}
          onOpenRules={() => setTutorialTab('guide')}
          onOpenStudy={openStudy}
          onSwitchKnight={handleSwitchKnight}
        />
      }
    >
      {bootLoading ? (
        <PixelFrame
          variant="parchment"
          role="status"
          className="flex items-center gap-3 p-5"
        >
          <TeacherPortrait
            npcName={npcName}
            className="pixel-art h-11 w-11 shrink-0 object-contain"
          />
          <p className="font-heading text-base leading-[1.4] font-bold">
            Đang tải bản đồ Vương Quốc…
          </p>
        </PixelFrame>
      ) : showBootError ? (
        <PixelFrame
          variant="parchment"
          role="alert"
          className="flex w-full max-w-md flex-col items-center gap-3 p-6 text-center"
        >
          <PixelBadge variant="crimson">Mất kết nối Vương Quốc</PixelBadge>
          <h1 className="text-lg leading-[1.35] font-bold">Không thể kết nối máy chủ</h1>
          <p className="text-sm leading-[1.4] text-[#5c3a1e]">{bootError}</p>
          <PixelButton
            variant="gold"
            onClick={() => {
              setBootLoading(true);
              fetchKingdomState();
            }}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Kết nối lại
          </PixelButton>
        </PixelFrame>
      ) : showGate ? (
        <TeacherStudyOpener.Provider value={openStudy}>
          <KingdomGate
            npcName={npcName}
            npcGreeting={npcGreeting}
            npcAvatarUrl={npcAvatarUrl}
            existingToken={null}
            previousPlayer={switchingKnight ? currentPlayer : null}
            onCancelSwitch={switchingKnight ? () => setSwitchingKnight(false) : undefined}
            onJoined={handlePlayerJoined}
          />
        </TeacherStudyOpener.Provider>
      ) : (
        <StageSelectMap
          player={currentPlayer}
          stages={kingdomState?.stages ?? []}
          sessionName={sessionName}
          npcName={npcName}
          npcGreeting={npcGreeting}
          npcAvatarUrl={npcAvatarUrl}
          isModalOpen={tutorialOpen}
          onSelectStage={setActiveStage}
          onOpenRules={() => setTutorialTab('guide')}
          onOpenStudy={openStudy}
        />
      )}
      {tutorial}
    </PageShell>
  );
}
