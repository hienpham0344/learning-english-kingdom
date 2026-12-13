'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Crown,
  Flame,
  RotateCcw,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
  resolveRoyalRank,
} from '@/lib/constants';
import {
  type StageMonsterNode,
  createStageWorld,
  renderStageWorld,
  stepStageWorld,
  triggerMonsterCounterAttack,
  triggerPlayerAttackOnMonster,
} from '@/lib/platformer';
import {
  SOUND_MUTE_EVENT,
  isSoundMuted,
  playClick,
  playComboUp,
  playDefeat,
  playHurt,
  playSwordHit,
  playVictoryFanfare,
  toggleSoundMuted,
} from '@/lib/sound-8bit';
import { stopSpeaking } from '@/lib/tts';
import type {
  AiExplainResponse,
  BattleAnswerSubmission,
  BattleCompleteResponse,
  PlayerProfile,
  QuestionItem,
  StageSummary,
} from '@/types/kingdom';
import {
  BrassCornerPins,
  PixelHearts,
  PixelStars,
  RoyalRankBadge,
} from '@/components/pixel/PixelFrame';
import { MultipleChoiceCard } from '@/components/battle/MultipleChoiceCard';
import { LetterTilesCard } from '@/components/battle/LetterTilesCard';
import { WordOrderCard } from '@/components/battle/WordOrderCard';
import { evaluateStudentAnswer } from '@/components/battle/answer-utils';
import { TouchGamepad } from '@/components/platformer/TouchGamepad';

export interface SideScrollerLevelProps {
  stage: StageSummary;
  player: PlayerProfile;
  npcName?: string;
  npcAvatarUrl?: string;
  isModalOpen?: boolean;
  onExitToMap: () => void;
  onBattleSynced: (stageId: string, result: BattleCompleteResponse) => void;
}

type RunStatus =
  | 'loading'
  | 'error'
  | 'playing'
  | 'submitting_result'
  | 'victory'
  | 'defeat';

type CombatPhase =
  | 'none'
  | 'question'
  | 'celebrating_hit'
  | 'feedback_wrong'
  | 'defeat_anim';

const MAX_HEARTS = 5;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function SideScrollerLevel({
  stage,
  player,
  npcName = DEFAULT_NPC_NAME,
  npcAvatarUrl = NPC_TEACHER_SPRITE,
  isModalOpen = false,
  onExitToMap,
  onBattleSynced,
}: SideScrollerLevelProps) {
  const router = useRouter();

  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [runStatus, setRunStatus] = useState<RunStatus>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);

  const [heartsLeft, setHeartsLeft] = useState(MAX_HEARTS);
  const [heartsShaking, setHeartsShaking] = useState(false);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [coinsCollected, setCoinsCollected] = useState(0);
  const [combatPoints, setCombatPoints] = useState(0);
  const [correctCountLocal, setCorrectCountLocal] = useState(0);
  const [progressRatio, setProgressRatio] = useState(0);
  const [defeatedMonsterIds, setDefeatedMonsterIds] = useState<string[]>([]);

  const [engagedMonster, setEngagedMonster] = useState<StageMonsterNode | null>(
    null,
  );
  const [combatPhase, setCombatPhase] = useState<CombatPhase>('none');
  const [monsterCursors, setMonsterCursors] = useState<Record<string, number>>(
    {},
  );
  const [gateOpenBanner, setGateOpenBanner] = useState<string | null>(null);

  // Wrong-answer coaching + AI Explain state
  const [lastWrongAnswer, setLastWrongAnswer] = useState<string>('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [aiSourceLabel, setAiSourceLabel] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Victory / Defeat final synced results
  const [victoryResult, setVictoryResult] =
    useState<BattleCompleteResponse | null>(null);
  const [defeatResult, setDefeatResult] =
    useState<BattleCompleteResponse | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingSyncParams, setPendingSyncParams] = useState<{
    finalHearts: number;
    isVictory: boolean;
  } | null>(null);

  // Sound Mute state synced with TopHudBar & sound-8bit
  const [muted, setMuted] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<ReturnType<typeof createStageWorld> | null>(null);

  const mountedRef = useRef(true);
  const battleAbortRef = useRef<AbortController | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiRequestSeqRef = useRef(0);

  const answersMapRef = useRef<Map<string, BattleAnswerSubmission>>(new Map());
  const goalTriggeredRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const progressRef = useRef(0);

  // Live refs for 60fps loop access
  const runStatusRef = useRef<RunStatus>(runStatus);
  runStatusRef.current = runStatus;
  const combatPhaseRef = useRef<CombatPhase>(combatPhase);
  combatPhaseRef.current = combatPhase;
  const engagedMonsterRef = useRef<StageMonsterNode | null>(engagedMonster);
  engagedMonsterRef.current = engagedMonster;
  const isModalOpenRef = useRef(isModalOpen);
  isModalOpenRef.current = isModalOpen;

  const heartsLeftRef = useRef(heartsLeft);
  heartsLeftRef.current = heartsLeft;
  const maxComboRef = useRef(maxCombo);
  maxComboRef.current = maxCombo;
  const combatPointsRef = useRef(combatPoints);
  combatPointsRef.current = combatPoints;
  const coinsCollectedRef = useRef(coinsCollected);
  coinsCollectedRef.current = coinsCollected;
  const correctCountRef = useRef(correctCountLocal);
  correctCountRef.current = correctCountLocal;

  const keysRef = useRef({
    left: false,
    right: false,
    jumpHeld: false,
    jumpQueued: false,
    interactQueued: false,
  });
  const touchRef = useRef({
    left: false,
    right: false,
    jumpHeld: false,
    jumpQueued: false,
    interactQueued: false,
  });

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  const resetHeldInputs = useCallback(() => {
    keysRef.current.left = false;
    keysRef.current.right = false;
    keysRef.current.jumpHeld = false;
    keysRef.current.jumpQueued = false;
    keysRef.current.interactQueued = false;
    touchRef.current.left = false;
    touchRef.current.right = false;
    touchRef.current.jumpHeld = false;
    touchRef.current.jumpQueued = false;
    touchRef.current.interactQueued = false;
  }, []);

  useEffect(() => {
    setMuted(isSoundMuted());

    const onMuteEvent = (ev: Event) => {
      const custom = ev as CustomEvent<boolean>;
      if (typeof custom.detail === 'boolean') {
        setMuted(custom.detail);
      } else {
        setMuted(isSoundMuted());
      }
    };

    mountedRef.current = true;
    window.addEventListener(SOUND_MUTE_EVENT, onMuteEvent);
    return () => {
      mountedRef.current = false;
      battleAbortRef.current?.abort();
      aiAbortRef.current?.abort();
      window.removeEventListener(SOUND_MUTE_EVENT, onMuteEvent);
      stopSpeaking();
      clearAllTimers();
    };
  }, [clearAllTimers]);

  const initRunWithQuestions = useCallback(
    (loadedQuestions: QuestionItem[]) => {
      battleAbortRef.current?.abort();
      aiAbortRef.current?.abort();
      aiRequestSeqRef.current += 1;
      clearAllTimers();
      stopSpeaking();
      resetHeldInputs();

      answersMapRef.current = new Map();
      goalTriggeredRef.current = false;
      progressRef.current = 0;

      setHeartsLeft(MAX_HEARTS);
      setHeartsShaking(false);
      setCombo(0);
      setMaxCombo(0);
      setCoinsCollected(0);
      setCombatPoints(0);
      setCorrectCountLocal(0);
      setProgressRatio(0);
      setDefeatedMonsterIds([]);
      setEngagedMonster(null);
      setCombatPhase('none');
      setMonsterCursors({});
      setGateOpenBanner(null);
      setLastWrongAnswer('');
      setAiLoading(false);
      setAiReply(null);
      setAiSourceLabel(null);
      setAiError(null);
      setVictoryResult(null);
      setDefeatResult(null);
      setSyncError(null);
      setPendingSyncParams(null);

      worldRef.current = createStageWorld({
        stage,
        questions: loadedQuestions,
        playerAvatarId: player.avatarId,
        playerName: player.displayName,
      });

      setRunStatus('playing');
    },
    [
      clearAllTimers,
      resetHeldInputs,
      stage,
      player.avatarId,
      player.displayName,
    ],
  );

  // Fetch GET /api/stages/[stageId]/questions
  const loadStageQuestions = useCallback(async () => {
    setRunStatus('loading');
    setLoadError(null);
    try {
      const qs = player.playerToken
        ? `?playerToken=${encodeURIComponent(player.playerToken)}`
        : '';
      const res = await fetch(
        `/api/stages/${encodeURIComponent(stage.id)}/questions${qs}`,
        { cache: 'no-store' },
      );
      const data = (await res.json().catch(() => ({}))) as {
        questions?: QuestionItem[];
        error?: string;
      };
      if (!res.ok || !data.questions || data.questions.length === 0) {
        throw new Error(
          data.error || 'Chưa tải được bộ câu hỏi của màn đi cảnh này.',
        );
      }
      setQuestions(data.questions);
      initRunWithQuestions(data.questions);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Không thể kết nối máy chủ Vương Quốc.',
      );
      setRunStatus('error');
    }
  }, [stage.id, player.playerToken, initRunWithQuestions]);

  useEffect(() => {
    loadStageQuestions();
  }, [loadStageQuestions]);

  // Submit Battle Result to POST /api/battle/complete (with abort safety & honest retry UI)
  const submitRunCompletion = useCallback(
    async (finalHearts: number, isVictory: boolean) => {
      battleAbortRef.current?.abort();
      const controller = new AbortController();
      battleAbortRef.current = controller;

      setRunStatus('submitting_result');
      setSyncError(null);
      const answers = Array.from(answersMapRef.current.values());
      const finalMaxCombo = maxComboRef.current;

      const buildFallbackResult = (): BattleCompleteResponse => {
        const totalQ = Math.max(1, questions.length);
        const correctCnt = correctCountRef.current;
        const didClear = isVictory && correctCnt > 0;
        const rawScore = didClear
          ? combatPointsRef.current + finalHearts * 25
          : combatPointsRef.current;
        const best = Math.max(stage.bestScore || 0, rawScore);
        const ratio = correctCnt / totalQ;
        const stars = !didClear
          ? 0
          : ratio >= 0.9 && finalHearts >= 3
            ? 3
            : ratio >= 0.65
              ? 2
              : 1;
        const newTotal =
          player.totalScore + Math.max(0, best - (stage.bestScore || 0));
        return {
          cleared: didClear,
          runScore: rawScore,
          bestScore: best,
          isNewRecord: didClear && rawScore > (stage.bestScore || 0),
          stars,
          correctCount: correctCnt,
          totalQuestions: totalQ,
          totalScore: newTotal,
          rank: resolveRoyalRank(newTotal, player.position ?? null),
          position: player.position ?? 1,
        };
      };

      try {
        const res = await fetch('/api/battle/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            playerToken: player.playerToken,
            stageId: stage.id,
            answers,
            heartsLeft: finalHearts,
            maxCombo: finalMaxCombo,
          }),
        });

        if (!res.ok) {
          throw new Error('Máy chủ chưa phản hồi kết quả.');
        }

        const result = (await res.json()) as BattleCompleteResponse;
        if (!mountedRef.current || controller.signal.aborted) return;

        setPendingSyncParams(null);
        setSyncError(null);
        onBattleSynced(stage.id, result);

        if (isVictory && result.cleared) {
          setVictoryResult(result);
          setRunStatus('victory');
        } else {
          setDefeatResult(result);
          setRunStatus('defeat');
        }
      } catch (err) {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
        const fallback = buildFallbackResult();
        setPendingSyncParams({ finalHearts, isVictory });
        setSyncError(
          'Mạng chập chờn — điểm vừa chơi chưa kịp lưu lên Bảng Phong Thần. Em bấm "Lưu lại điểm" nhé!',
        );
        if (isVictory && fallback.cleared) {
          setVictoryResult(fallback);
          setRunStatus('victory');
        } else {
          setDefeatResult(fallback);
          setRunStatus('defeat');
        }
      }
    },
    [
      questions.length,
      stage.bestScore,
      stage.id,
      player.totalScore,
      player.position,
      player.playerToken,
      onBattleSynced,
    ],
  );

  const submitRunCompletionRef = useRef(submitRunCompletion);
  submitRunCompletionRef.current = submitRunCompletion;

  // Physical Keyboard Controls (Active ONLY during Platforming Mode!)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const canControlPlatformer =
        runStatusRef.current === 'playing' &&
        combatPhaseRef.current === 'none' &&
        !engagedMonsterRef.current &&
        !isModalOpenRef.current;

      if (!canControlPlatformer || isEditableElement(e.target)) return;

      const code = e.code;
      const key = e.key;
      if (
        code === 'ArrowDown' ||
        key === 'ArrowDown'
      ) {
        e.preventDefault();
      }

      if (
        code === 'ArrowLeft' ||
        key === 'ArrowLeft' ||
        code === 'KeyA' ||
        key === 'a' ||
        key === 'A'
      ) {
        e.preventDefault();
        keysRef.current.left = true;
      } else if (
        code === 'ArrowRight' ||
        key === 'ArrowRight' ||
        code === 'KeyD' ||
        key === 'd' ||
        key === 'D'
      ) {
        e.preventDefault();
        keysRef.current.right = true;
      } else if (
        code === 'ArrowUp' ||
        key === 'ArrowUp' ||
        code === 'KeyW' ||
        key === 'w' ||
        key === 'W' ||
        code === 'Space' ||
        key === ' '
      ) {
        if (
          (code === 'Space' || key === ' ') &&
          e.target instanceof HTMLElement &&
          (e.target.tagName === 'BUTTON' || e.target.tagName === 'A')
        ) {
          return;
        }
        e.preventDefault();
        if (!e.repeat) {
          keysRef.current.jumpQueued = true;
        }
        keysRef.current.jumpHeld = true;
      } else if (
        code === 'KeyE' ||
        key === 'e' ||
        key === 'E' ||
        code === 'Enter' ||
        key === 'Enter'
      ) {
        if (
          (code === 'Enter' || key === 'Enter') &&
          e.target instanceof HTMLElement &&
          (e.target.tagName === 'BUTTON' || e.target.tagName === 'A')
        ) {
          return;
        }
        e.preventDefault();
        if (!e.repeat) {
          keysRef.current.interactQueued = true;
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      const key = e.key;
      if (
        code === 'ArrowLeft' ||
        key === 'ArrowLeft' ||
        code === 'KeyA' ||
        key === 'a' ||
        key === 'A'
      ) {
        keysRef.current.left = false;
      } else if (
        code === 'ArrowRight' ||
        key === 'ArrowRight' ||
        code === 'KeyD' ||
        key === 'd' ||
        key === 'D'
      ) {
        keysRef.current.right = false;
      } else if (
        code === 'ArrowUp' ||
        key === 'ArrowUp' ||
        code === 'KeyW' ||
        key === 'w' ||
        key === 'W' ||
        code === 'Space' ||
        key === ' '
      ) {
        keysRef.current.jumpHeld = false;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', resetHeldInputs);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', resetHeldInputs);
    };
  }, [resetHeldInputs]);

  // Live 60fps 2D Side-Scrolling Stage Loop (Runs across BOTH Platforming & Combat Modes!)
  useEffect(() => {
    if (runStatus === 'loading' || runStatus === 'error') return;

    const canvas = canvasRef.current;
    const viewport = viewportRef.current;
    if (!canvas || !viewport) return;

    let viewW = Math.max(320, viewport.clientWidth || 960);
    let viewH = Math.max(220, viewport.clientHeight || 480);

    const syncCanvasSize = () => {
      if (!canvas || !viewport) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewW = Math.max(320, viewport.clientWidth || 960);
      viewH = Math.max(220, viewport.clientHeight || 480);
      const width = Math.floor(viewW * dpr);
      const height = Math.floor(viewH * dpr);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;
        // Resizing clears the buffer, so repaint before the next animation frame.
        if (worldRef.current) {
          renderStageWorld(ctx, worldRef.current, viewW, viewH);
        }
      }
    };

    syncCanvasSize();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => syncCanvasSize());
      resizeObserver.observe(viewport);
    } else {
      window.addEventListener('resize', syncCanvasSize);
    }

    let rafId = 0;
    let lastMs = performance.now();

    const loop = (nowMs: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      if (
        viewport.clientWidth > 0 &&
        viewport.clientHeight > 0 &&
        (Math.abs(viewport.clientWidth - viewW) > 1 ||
          Math.abs(viewport.clientHeight - viewH) > 1)
      ) {
        syncCanvasSize();
      }

      const world = worldRef.current;
      if (world) {
        const allowMove =
          runStatusRef.current === 'playing' &&
          combatPhaseRef.current === 'none' &&
          !engagedMonsterRef.current &&
          !isModalOpenRef.current;

        const jumpJustPressed =
          allowMove &&
          (keysRef.current.jumpQueued || touchRef.current.jumpQueued);
        const interactJustPressed =
          allowMove &&
          (keysRef.current.interactQueued || touchRef.current.interactQueued);

        keysRef.current.jumpQueued = false;
        touchRef.current.jumpQueued = false;
        keysRef.current.interactQueued = false;
        touchRef.current.interactQueued = false;

        const input = allowMove
          ? {
              left: keysRef.current.left || touchRef.current.left,
              right: keysRef.current.right || touchRef.current.right,
              jumpHeld: keysRef.current.jumpHeld || touchRef.current.jumpHeld,
              jumpJustPressed,
              interactJustPressed,
            }
          : {
              left: false,
              right: false,
              jumpHeld: false,
              jumpJustPressed: false,
              interactJustPressed: false,
            };

        const events = stepStageWorld(world, input, dtSec);

        if (events.coinsCollectedDelta > 0) {
          setCoinsCollected((c) => c + events.coinsCollectedDelta);
        }

        if (Math.abs(events.progressRatio - progressRef.current) >= 0.008) {
          progressRef.current = events.progressRatio;
          setProgressRatio(events.progressRatio);
        }

        // Engage monster encounter when colliding with Patrol Monster or Final Boss!
        if (
          runStatusRef.current === 'playing' &&
          combatPhaseRef.current === 'none' &&
          !engagedMonsterRef.current &&
          events.activeMonster &&
          !events.activeMonster.defeated
        ) {
          resetHeldInputs();
          const snapshot: StageMonsterNode = {
            ...events.activeMonster,
            questionIndices: [...events.activeMonster.questionIndices],
          };
          engagedMonsterRef.current = snapshot;
          combatPhaseRef.current = 'question';
          setEngagedMonster(snapshot);
          setCombatPhase('question');
          setAiReply(null);
          setAiError(null);
        }

        // Touching the Final Royal Castle Flag after Boss defeated!
        if (
          runStatusRef.current === 'playing' &&
          events.reachedGoalFlag &&
          !goalTriggeredRef.current
        ) {
          goalTriggeredRef.current = true;
          resetHeldInputs();
          stopSpeaking();
          playVictoryFanfare();
          submitRunCompletionRef.current(heartsLeftRef.current, true);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          renderStageWorld(ctx, world, viewW, viewH);
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener('resize', syncCanvasSize);
      }
    };
  }, [runStatus, resetHeldInputs]);

  // Active Question Resolution for the Engaged Monster
  const currentCursor = engagedMonster
    ? (monsterCursors[engagedMonster.id] ?? 0)
    : 0;

  const currentQuestion: QuestionItem | null = useMemo(() => {
    if (!engagedMonster || questions.length === 0) return null;
    if (engagedMonster.questionIndices.length === 0) {
      return questions[0] ?? null;
    }
    const clampedCursor = Math.min(
      currentCursor,
      engagedMonster.questionIndices.length - 1,
    );
    const qIdx = engagedMonster.questionIndices[clampedCursor] ?? 0;
    return questions[qIdx] ?? questions[0] ?? null;
  }, [engagedMonster, questions, currentCursor]);

  // Advance or finish monster encounter cleanly (guarantees zero soft-lock!)
  const completeQuestionSlotOnMonster = useCallback(
    (
      monster: StageMonsterNode,
      alreadyAttackedResult?: { monsterDefeated: boolean },
      toastVerb = 'Đã vượt qua',
    ) => {
      const nextCursor = (monsterCursors[monster.id] ?? 0) + 1;
      const totalMonsterQs = Math.max(1, monster.questionIndices.length);
      const outOfQuestions = nextCursor >= totalMonsterQs;

      let defeatedNow = alreadyAttackedResult?.monsterDefeated ?? false;

      // Guarantee world gate opens if this was the monster's final assigned question
      if (outOfQuestions && !defeatedNow && worldRef.current) {
        const maxSwings = Math.max(12, (monster.maxHp || 4) + 4);
        for (let guard = 0; guard < maxSwings && !defeatedNow; guard += 1) {
          const res = triggerPlayerAttackOnMonster(
            worldRef.current,
            monster.id,
            'MỞ CỔNG!',
          );
          defeatedNow = res.monsterDefeated;
        }
      }

      setMonsterCursors((prev) => ({
        ...prev,
        [monster.id]: nextCursor,
      }));

      aiAbortRef.current?.abort();
      aiRequestSeqRef.current += 1;
      setAiLoading(false);
      setAiReply(null);
      setAiSourceLabel(null);
      setAiError(null);
      setLastWrongAnswer('');

      if (defeatedNow || outOfQuestions) {
        setDefeatedMonsterIds((prev) =>
          prev.includes(monster.id) ? prev : [...prev, monster.id],
        );
        const bannerText = `${toastVerb} ${monster.name} · Cổng chắn đã mở`;
        setGateOpenBanner(bannerText);
        scheduleTimer(() => {
          setGateOpenBanner((curr) => (curr === bannerText ? null : curr));
        }, 2800);

        engagedMonsterRef.current = null;
        combatPhaseRef.current = 'none';
        setEngagedMonster(null);
        setCombatPhase('none');
      } else {
        setEngagedMonster((prev: StageMonsterNode | null) =>
          prev
            ? {
                ...prev,
                currentHp: Math.max(1, totalMonsterQs - nextCursor),
              }
            : null,
        );
        combatPhaseRef.current = 'question';
        setCombatPhase('question');
      }
    },
    [monsterCursors, scheduleTimer],
  );

  // Handle Student Answer Submission in Combat Deck
  const handleAnswerSubmit = useCallback(
    (rawAnswer: string, chosenOptionIndex?: number) => {
      if (
        !engagedMonster ||
        !currentQuestion ||
        combatPhase !== 'question' ||
        runStatus !== 'playing'
      ) {
        return;
      }

      stopSpeaking();
      const outcome = evaluateStudentAnswer(
        currentQuestion,
        rawAnswer,
        chosenOptionIndex,
      );

      answersMapRef.current.set(currentQuestion.id, {
        questionId: currentQuestion.id,
        answer: outcome.submissionAnswer,
      });

      if (outcome.isCorrect) {
        const nextCombo = combo + 1;
        const nextMaxCombo = Math.max(maxCombo, nextCombo);
        const comboBonus = nextCombo >= 2 ? Math.min(nextCombo - 1, 5) * 15 : 0;

        setCombo(nextCombo);
        setMaxCombo(nextMaxCombo);
        setCorrectCountLocal((c) => c + 1);
        setCombatPoints((pts) => pts + currentQuestion.points + comboBonus);

        playSwordHit();
        if (nextCombo >= 2) {
          playComboUp();
        }

        const attackOutcome = worldRef.current
          ? triggerPlayerAttackOnMonster(
              worldRef.current,
              engagedMonster.id,
              `-${currentQuestion.points} HP!`,
            )
          : { monsterDefeated: true };

        setEngagedMonster((prev: StageMonsterNode | null) =>
          prev
            ? { ...prev, currentHp: Math.max(0, prev.currentHp - 1) }
            : null,
        );
        combatPhaseRef.current = 'celebrating_hit';
        setCombatPhase('celebrating_hit');

        const activeSnap = engagedMonster;
        scheduleTimer(() => {
          completeQuestionSlotOnMonster(
            activeSnap,
            attackOutcome,
            'Đã hạ gục',
          );
        }, 550);
      } else {
        // Wrong Answer -> Monster Counter-Attacks & Deduct 1 Heart
        const nextHearts = Math.max(0, heartsLeft - 1);
        setHeartsLeft(nextHearts);
        setCombo(0);
        setHeartsShaking(true);
        scheduleTimer(() => setHeartsShaking(false), 420);

        playHurt();
        if (worldRef.current) {
          triggerMonsterCounterAttack(worldRef.current, engagedMonster.id);
        }

        setLastWrongAnswer(outcome.submissionAnswer || rawAnswer || '(Bỏ trống)');
        setAiReply(null);
        setAiSourceLabel(null);
        setAiError(null);

        if (nextHearts <= 0) {
          combatPhaseRef.current = 'defeat_anim';
          setCombatPhase('defeat_anim');
          scheduleTimer(() => {
            playDefeat();
            engagedMonsterRef.current = null;
            combatPhaseRef.current = 'none';
            setEngagedMonster(null);
            setCombatPhase('none');
            submitRunCompletionRef.current(0, false);
          }, 480);
        } else {
          combatPhaseRef.current = 'feedback_wrong';
          setCombatPhase('feedback_wrong');
        }
      }
    },
    [
      engagedMonster,
      currentQuestion,
      combatPhase,
      runStatus,
      combo,
      maxCombo,
      heartsLeft,
      scheduleTimer,
      completeQuestionSlotOnMonster,
    ],
  );

  // Ask NPC Cô Giáo AI for deeper explanation on wrong answer
  const handleAskTeacherAi = async () => {
    if (!currentQuestion || aiLoading) return;
    playClick();

    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    const reqSeq = aiRequestSeqRef.current + 1;
    aiRequestSeqRef.current = reqSeq;
    const targetQuestionId = currentQuestion.id;

    setAiLoading(true);
    setAiError(null);

    try {
      const res = await fetch('/api/ai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          questionId: targetQuestionId,
          wrongAnswer: lastWrongAnswer || '(Chưa đúng)',
          playerToken: player.playerToken,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as Partial<
        AiExplainResponse
      > & { error?: string };

      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        reqSeq !== aiRequestSeqRef.current
      ) {
        return;
      }

      if (!res.ok || !data.reply) {
        throw new Error(
          data.error ||
            'Cô Giáo AI đang bận chút xíu, em xem gợi ý bên trên trước nhé!',
        );
      }

      setAiReply(data.reply);
      setAiSourceLabel(
        data.source === 'ai'
          ? 'Cô Giáo AI giải thích thêm'
          : 'Gợi ý từ Cô Giáo',
      );
    } catch (err) {
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        reqSeq !== aiRequestSeqRef.current ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        return;
      }
      setAiError(
        err instanceof Error
          ? err.message
          : 'Không thể kết nối Cô Giáo AI lúc này.',
      );
    } finally {
      if (mountedRef.current && reqSeq === aiRequestSeqRef.current) {
        setAiLoading(false);
      }
    }
  };

  // Continue fighting after wrong answer (deals chip breakthrough damage so never soft-locked!)
  const handleContinueAfterWrong = () => {
    if (!engagedMonster) return;
    playSwordHit();
    const chipAttack = worldRef.current
      ? triggerPlayerAttackOnMonster(
          worldRef.current,
          engagedMonster.id,
          'Phá vây!',
        )
      : { monsterDefeated: true };

    completeQuestionSlotOnMonster(
      engagedMonster,
      chipAttack,
      'Đã vượt qua',
    );
  };

  const handleLeftChange = useCallback((pressed: boolean) => {
    touchRef.current.left = pressed;
  }, []);

  const handleRightChange = useCallback((pressed: boolean) => {
    touchRef.current.right = pressed;
  }, []);

  const handleJumpPress = useCallback(() => {
    touchRef.current.jumpHeld = true;
    touchRef.current.jumpQueued = true;
  }, []);

  const handleJumpRelease = useCallback(() => {
    touchRef.current.jumpHeld = false;
  }, []);

  const visualRunScore = combatPoints + coinsCollected * 15;
  const inCombat = engagedMonster !== null;
  const defeatedCount = defeatedMonsterIds.length;
  const totalCheckpoints = 4;
  const teacherPortraitSrc =
    !npcAvatarUrl || npcAvatarUrl === NPC_TEACHER_SPRITE
      ? '/world/actors/teacher.png'
      : npcAvatarUrl;

  return (
    <section className="relative h-dvh w-screen overflow-hidden bg-[#2b1a0e]">
      {/* Top-Center Floating Compact Carved-Wood Level Progress Plaque */}
      <div className="pointer-events-none fixed top-14 left-1/2 z-30 flex max-w-[96vw] -translate-x-1/2 items-center justify-center md:top-3.5">
        <div className="rpg-wood-slim pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 rounded-2xl px-3 py-1.5">
          {/* 5 Glossy Crimson Hearts */}
          <PixelHearts
            heartsLeft={heartsLeft}
            maxHearts={MAX_HEARTS}
            shaking={heartsShaking}
          />

          <span
            className="h-4 w-px shrink-0 bg-[#c99668]/40"
            aria-hidden="true"
          />

          {/* Stage Progress Gems: 1 — 2 — 3 — Boss */}
          <div
            aria-label={`Đã vượt ${defeatedCount} trên ${totalCheckpoints} chặng`}
            className="flex items-center gap-1"
          >
            {Array.from({ length: totalCheckpoints }, (_, idx) => {
              const isBossGem = idx === totalCheckpoints - 1;
              const cleared = idx < defeatedCount;
              const current = idx === defeatedCount && runStatus === 'playing';
              return (
                <React.Fragment key={idx}>
                  {idx > 0 && (
                    <span
                      aria-hidden="true"
                      className={`h-0.5 w-1.5 rounded-full sm:w-2 ${
                        idx <= defeatedCount
                          ? 'bg-[#34d399]'
                          : 'bg-[#3b2113]'
                      }`}
                    />
                  )}
                  <span
                    className={`inline-flex h-6 items-center justify-center gap-1 rounded-lg border text-[11px] font-extrabold transition-all select-none ${
                      isBossGem ? 'px-2' : 'w-6'
                    } ${
                      cleared
                        ? 'border-[#064e3b] bg-gradient-to-b from-[#34d399] to-[#059669] text-white shadow-[0_2px_0_#064e3b]'
                        : current
                          ? 'scale-105 border-[#78350f] bg-gradient-to-b from-[#fde047] to-[#d97706] text-[#2d1604] shadow-[0_2px_0_#78350f] [text-shadow:none]'
                          : 'border-[#241106] bg-[#3b2113] text-[#d6b388]'
                    }`}
                  >
                    {cleared ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                    ) : isBossGem ? (
                      <>
                        <Crown className="h-3 w-3" strokeWidth={2.4} />
                        <span>Boss</span>
                      </>
                    ) : (
                      idx + 1
                    )}
                  </span>
                </React.Fragment>
              );
            })}
          </div>

          <span
            className="hidden h-4 w-px shrink-0 bg-[#c99668]/40 sm:inline-block"
            aria-hidden="true"
          />

          <span className="hidden text-xs font-extrabold text-[#fef08a] tabular-nums sm:inline">
            +{visualRunScore.toLocaleString('vi-VN')} đ
          </span>

          {/* Combo xN Flame Badge */}
          {combo >= 2 && (
            <span className="inline-flex items-center gap-1 rounded-xl border border-[#7c2d12] bg-gradient-to-b from-[#fde047] via-[#f97316] to-[#ea580c] px-2 py-0.5 text-xs font-extrabold text-white shadow-[0_2px_0_#7c2d12] tabular-nums">
              <Flame
                className="h-3.5 w-3.5 shrink-0 fill-yellow-200 text-yellow-100"
                strokeWidth={2.2}
              />
              <span>Combo x{combo}</span>
            </span>
          )}
        </div>
      </div>

      {/* Loading / Error / Full-Bleed 100vw x 100dvh 2D Level World */}
      {runStatus === 'loading' ? (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#559ce0] via-[#a3d5f5] to-[#56944b] p-4">
          <div className="rpg-parchment rounded-2xl px-6 py-5 text-center">
            <BrassCornerPins />
            <p className="text-xs font-extrabold tracking-wider text-[#9a3412] uppercase">
              Chuẩn bị vào ải
            </p>
            <p className="mt-1 text-base font-extrabold text-[#2d190b]">
              Đang tải {stage.title}...
            </p>
          </div>
        </div>
      ) : runStatus === 'error' ? (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#559ce0] via-[#a3d5f5] to-[#56944b] p-4">
          <div className="rpg-parchment w-full max-w-md rounded-2xl p-6 text-center">
            <BrassCornerPins />
            <h3 className="text-lg font-extrabold text-[#2d190b]">
              Không thể tải màn chơi
            </h3>
            <p className="mt-1.5 text-sm font-semibold text-[#6b4c30]">
              {loadError}
            </p>
            <div className="mt-5 flex justify-center gap-2.5">
              <button
                type="button"
                onClick={() => loadStageQuestions()}
                className="rpg-btn-gold inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold sm:text-sm"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={2.3} />
                <span>Thử lại</span>
              </button>
              <button
                type="button"
                onClick={onExitToMap}
                className="rpg-btn-wood h-10 cursor-pointer rounded-xl px-4 text-xs font-extrabold sm:text-sm"
              >
                Về làng
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          ref={viewportRef}
          className="absolute inset-0 h-full w-full overflow-hidden"
        >
          {/* CRITICAL: Full-bleed 100vw x 100dvh 2D Canvas AT ALL TIMES (never shrinks to 240px!) */}
          <canvas
            ref={canvasRef}
            className="pixel-art absolute inset-0 block h-full w-full"
          />

          {/* Gate Open Toast Plaque */}
          {!inCombat && gateOpenBanner && runStatus === 'playing' && (
            <div className="rpg-parchment pointer-events-none absolute top-28 left-1/2 z-20 -translate-x-1/2 rounded-2xl px-4 py-2 text-xs font-extrabold text-[#065f46] md:top-16 sm:text-sm">
              {gateOpenBanner}
            </div>
          )}

          {/* Subtle Desktop Controls Pill during platforming exploration */}
          {!inCombat && runStatus === 'playing' && (
            <div className="rpg-wood-slim pointer-events-none absolute bottom-3 left-14 sm:left-16 z-20 hidden items-center gap-2 rounded-2xl px-3.5 py-1.5 text-xs font-bold text-[#fdf3df] md:flex">
              <span>{stage.title}</span>
              <span className="text-[#c99668]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#f5dec0]">
                A/D: Di chuyển · Space: Nhảy · Chạm quái vật để giao chiến
              </span>
            </div>
          )}

          {/* Mobile TouchGamepad during platformer exploration (md:hidden) */}
          {!inCombat && runStatus === 'playing' && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
              <TouchGamepad
                disabled={isModalOpen}
                onLeftChange={handleLeftChange}
                onRightChange={handleRightChange}
                onJumpPress={handleJumpPress}
                onJumpRelease={handleJumpRelease}
              />
            </div>
          )}

          {/* Floating Warm Parchment Combat Scroll anchored near bottom of full-screen duel */}
          {engagedMonster &&
            currentQuestion &&
            runStatus === 'playing' &&
            combatPhase !== 'defeat_anim' && (
              <div className="animate-scroll-rise absolute inset-x-2.5 bottom-2.5 z-30 mx-auto max-w-2xl sm:inset-x-4 sm:bottom-3.5">
                {/* Slim Carved-Wood Header Tab showing Monster Name & Remaining HP Bar */}
                <div className="rpg-wood-slim relative z-20 mx-auto -mb-2.5 flex w-[95%] flex-wrap items-center justify-between gap-2 rounded-t-2xl px-3.5 pt-2 pb-4 sm:px-4">
                  <div className="flex min-w-0 items-center gap-2">
                    <Swords
                      className="h-4 w-4 shrink-0 text-[#fcd34d]"
                      strokeWidth={2.3}
                    />
                    <span className="truncate text-xs font-extrabold text-[#fffbeb] sm:text-sm">
                      {engagedMonster.name}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <div
                      aria-label={`Máu quái vật còn ${Math.max(0, engagedMonster.currentHp)} trên ${Math.max(1, engagedMonster.maxHp)}`}
                      className="h-3 w-24 overflow-hidden rounded-full border-2 border-[#241106] bg-[#2a1508] p-0.5 shadow-inner sm:w-32"
                    >
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#be123c] via-[#f43f5e] to-[#fb7185] transition-all duration-300"
                        style={{
                          width: `${Math.max(
                            0,
                            Math.min(
                              100,
                              (Math.max(0, engagedMonster.currentHp) /
                                Math.max(1, engagedMonster.maxHp)) *
                                100,
                            ),
                          )}%`,
                        }}
                      />
                    </div>
                    <span className="text-xs font-extrabold text-[#fde68a] tabular-nums">
                      {Math.max(0, engagedMonster.currentHp)}/
                      {Math.max(1, engagedMonster.maxHp)} HP
                    </span>
                  </div>
                </div>

                {/* Warm Cream Adventure Parchment Combat Body */}
                <div className="rpg-parchment relative z-30 max-h-[48dvh] overflow-y-auto rounded-2xl p-3.5 text-[#2d190b] sm:p-5">
                  <BrassCornerPins />

                  {combatPhase === 'celebrating_hit' && (
                    <div className="py-3 text-center">
                      <p className="text-lg font-extrabold text-[#065f46]">
                        Đòn kiếm chính xác! -{currentQuestion.points} HP
                      </p>
                      {combo >= 2 && (
                        <p className="mt-1 text-xs font-extrabold text-[#b45309]">
                          Chuỗi đúng liên tiếp x{combo}
                        </p>
                      )}
                    </div>
                  )}

                  {combatPhase === 'question' &&
                    (currentQuestion.questionType === 'multiple_choice' ? (
                      <MultipleChoiceCard
                        key={`${engagedMonster.id}-${currentQuestion.id}-${currentCursor}`}
                        question={currentQuestion}
                        locked={isModalOpen}
                        onSubmitAnswer={(raw, idx) =>
                          handleAnswerSubmit(raw, idx)
                        }
                      />
                    ) : currentQuestion.questionType === 'fill_blank' ? (
                      <LetterTilesCard
                        key={`${engagedMonster.id}-${currentQuestion.id}-${currentCursor}`}
                        question={currentQuestion}
                        locked={isModalOpen}
                        onSubmitAnswer={(raw) => handleAnswerSubmit(raw)}
                      />
                    ) : (
                      <WordOrderCard
                        key={`${engagedMonster.id}-${currentQuestion.id}-${currentCursor}`}
                        question={currentQuestion}
                        locked={isModalOpen}
                        onSubmitAnswer={(raw) => handleAnswerSubmit(raw)}
                      />
                    ))}

                  {combatPhase === 'feedback_wrong' && (
                    <div className="rounded-xl border-2 border-[#d4b483] bg-[#fffaf0] p-3.5 shadow-[inset_0_1px_0_#ffffff]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center rounded-lg border border-[#059669]/50 bg-[#ecfdf5] px-2.5 py-1 text-xs font-extrabold text-[#065f46] sm:text-sm">
                          Đáp án đúng: {currentQuestion.correctAnswer}
                        </span>
                        <span className="text-xs font-bold text-[#9f1239]">
                          Em đã chọn: {lastWrongAnswer}
                        </span>
                      </div>

                      {currentQuestion.explanationVi && (
                        <div className="mt-2.5 flex items-start gap-2.5">
                          <img
                            src={teacherPortraitSrc}
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (
                                !img.src.endsWith(
                                  npcAvatarUrl || NPC_TEACHER_SPRITE,
                                )
                              ) {
                                img.src = npcAvatarUrl || NPC_TEACHER_SPRITE;
                              }
                            }}
                            alt={npcName}
                            className="pixel-art h-9 w-9 shrink-0 rounded-lg border border-[#854d0e] bg-[#fef3c7] p-0.5 object-contain"
                          />
                          <p className="text-sm leading-relaxed font-semibold text-[#3d2310]">
                            <span className="font-extrabold text-[#9a3412]">
                              {npcName}:
                            </span>{' '}
                            {currentQuestion.explanationVi}
                          </p>
                        </div>
                      )}

                      {aiReply && (
                        <div className="mt-2.5 rounded-xl border border-[#e5c489] bg-[#fef9ec] p-3 text-sm leading-relaxed font-semibold text-[#3d2310]">
                          {aiSourceLabel && (
                            <p className="mb-1 text-xs font-extrabold text-[#b45309]">
                              {aiSourceLabel}
                            </p>
                          )}
                          <p className="whitespace-pre-line">{aiReply}</p>
                        </div>
                      )}

                      {aiError && (
                        <p className="mt-2 text-xs font-bold text-[#be123c]">
                          {aiError}
                        </p>
                      )}

                      <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2.5">
                        <button
                          type="button"
                          disabled={aiLoading || Boolean(aiReply)}
                          onClick={handleAskTeacherAi}
                          className="rpg-btn-gold inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Sparkles className="h-3.5 w-3.5" strokeWidth={2.3} />
                          <span>
                            {aiLoading
                              ? 'Đang hỏi Cô Giáo AI...'
                              : aiReply
                                ? 'Đã có gợi ý AI'
                                : 'Hỏi Cô Giáo AI'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={handleContinueAfterWrong}
                          className="rpg-btn-emerald h-9 cursor-pointer rounded-xl px-4 text-xs font-extrabold"
                        >
                          Tiếp tục
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

          {/* Submitting Final Result Overlay */}
          {runStatus === 'submitting_result' && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#1c1008]/65 p-4 text-center backdrop-blur-xs">
              <div className="rpg-parchment rounded-2xl px-6 py-4 text-sm font-extrabold text-[#2d190b]">
                <BrassCornerPins />
                Đang ghi chiến công vào sổ vàng...
              </div>
            </div>
          )}

          {/* Stage Clear Victory Royal Scroll Overlay */}
          {runStatus === 'victory' && victoryResult && (
            <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-[#1c1008]/70 p-4 backdrop-blur-xs">
              <div className="animate-scroll-rise w-full max-w-md">
                <div className="rpg-wood relative z-20 mx-auto -mb-3 w-[90%] rounded-2xl px-4 py-2 text-center">
                  <BrassCornerPins />
                  <p className="text-[11px] font-extrabold tracking-wider text-[#fcd34d] uppercase">
                    {victoryResult.isNewRecord
                      ? 'Kỷ lục mới xuất sắc'
                      : 'Chiến thắng vẻ vang'}
                  </p>
                  <h2 className="text-lg font-extrabold text-[#fffbeb] sm:text-xl">
                    Hoàn thành {stage.title}
                  </h2>
                </div>

                <div className="rpg-parchment-gold rounded-2xl px-5 pt-6 pb-5 text-center">
                  <BrassCornerPins />

                  <div className="flex justify-center">
                    <PixelStars stars={victoryResult.stars} size="lg" />
                  </div>

                  <div className="rpg-parchment-well mt-4 grid grid-cols-3 gap-2 rounded-xl p-3 text-center">
                    <div>
                      <p className="text-xs font-bold text-[#6b4c30]">
                        Điểm màn
                      </p>
                      <p className="mt-0.5 text-base font-extrabold text-[#b45309] tabular-nums">
                        {victoryResult.runScore} đ
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#6b4c30]">
                        Chính xác
                      </p>
                      <p className="mt-0.5 text-base font-extrabold text-[#2d190b] tabular-nums">
                        {victoryResult.correctCount}/
                        {victoryResult.totalQuestions}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#6b4c30]">
                        Tổng điểm
                      </p>
                      <p className="mt-0.5 text-base font-extrabold text-[#065f46] tabular-nums">
                        {victoryResult.totalScore} đ
                      </p>
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center justify-center gap-2">
                    <RoyalRankBadge
                      rank={victoryResult.rank}
                      position={victoryResult.position}
                      size="md"
                    />
                  </div>

                  {syncError && pendingSyncParams && (
                    <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border-2 border-[#be123c]/50 bg-[#fff1f2] px-3 py-2 text-left text-xs font-bold text-[#881337]">
                      <span>{syncError}</span>
                      <button
                        type="button"
                        onClick={() =>
                          submitRunCompletion(
                            pendingSyncParams.finalHearts,
                            pendingSyncParams.isVictory,
                          )
                        }
                        className="rpg-btn-gold shrink-0 cursor-pointer rounded-lg px-2.5 py-1 font-extrabold"
                      >
                        Lưu lại
                      </button>
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={onExitToMap}
                      className="rpg-btn-emerald h-10 cursor-pointer rounded-xl px-5 text-sm font-extrabold"
                    >
                      Về làng
                    </button>
                    <button
                      type="button"
                      onClick={() => initRunWithQuestions(questions)}
                      className="rpg-btn-wood h-10 cursor-pointer rounded-xl px-4 text-sm font-extrabold"
                    >
                      Chơi lại
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push('/leaderboard')}
                      className="rpg-btn-gold inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-sm font-extrabold"
                    >
                      <Trophy className="h-4 w-4" strokeWidth={2.3} />
                      <span>Bảng vàng</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Defeat Scroll Overlay */}
          {runStatus === 'defeat' && (
            <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-[#1c1008]/70 p-4 backdrop-blur-xs">
              <div className="animate-scroll-rise w-full max-w-md">
                <div className="rpg-wood relative z-20 mx-auto -mb-3 w-[88%] rounded-2xl px-4 py-2 text-center">
                  <BrassCornerPins />
                  <h2 className="text-lg font-extrabold text-[#fffbeb] sm:text-xl">
                    Hết lượt tim
                  </h2>
                </div>

                <div className="rpg-parchment rounded-2xl px-5 pt-6 pb-5 text-center">
                  <BrassCornerPins />
                  <p className="text-sm leading-relaxed font-semibold text-[#3d2310]">
                    Hiệp sĩ{' '}
                    <span className="font-extrabold text-[#2d190b]">
                      {player.displayName}
                    </span>{' '}
                    đã ghi được{' '}
                    <span className="font-extrabold text-[#b45309]">
                      {defeatResult?.runScore ?? visualRunScore} đ
                    </span>
                    . Hãy rèn kiếm thử lại để đánh bại {stage.monsterName}!
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => initRunWithQuestions(questions)}
                      className="rpg-btn-emerald inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-5 text-sm font-extrabold"
                    >
                      <RotateCcw className="h-4 w-4" strokeWidth={2.3} />
                      <span>Chơi lại</span>
                    </button>
                    <button
                      type="button"
                      onClick={onExitToMap}
                      className="rpg-btn-wood h-10 cursor-pointer rounded-xl px-4 text-sm font-extrabold"
                    >
                      Về làng
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
