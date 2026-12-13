'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
  getAvatarSpriteUrl,
  getMonsterSpriteUrl,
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
import { isTtsSupported, speakEnglish, stopSpeaking } from '@/lib/tts';
import type {
  AiExplainResponse,
  BattleAnswerSubmission,
  BattleCompleteResponse,
  PlayerProfile,
  QuestionItem,
  StageSummary,
} from '@/types/kingdom';
import {
  PixelButton,
  PixelFrame,
  PixelHearts,
  PixelStars,
  RoyalRankBadge,
} from '@/components/pixel/PixelFrame';
import { NpcSpeechBox } from '@/components/npc/TeacherNpcDialog';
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
  const [ttsReady, setTtsReady] = useState(false);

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
    setTtsReady(isTtsSupported());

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
      if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault();
        keysRef.current.left = true;
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        keysRef.current.right = true;
      } else if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') {
        if (
          code === 'Space' &&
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
      } else if (code === 'KeyE' || code === 'Enter') {
        if (
          code === 'Enter' &&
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
      if (code === 'ArrowLeft' || code === 'KeyA') {
        keysRef.current.left = false;
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        keysRef.current.right = false;
      } else if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') {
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
      canvas.width = Math.floor(viewW * dpr);
      canvas.height = Math.floor(viewH * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;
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
      toastVerb = '💥 Đã hạ gục',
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
            '⚡ MỞ CỔNG!',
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
        const bannerText = `${toastVerb} ${monster.name}! Cổng chắn đã mở — tiếp tục chạy sang phải nào!`;
        setGateOpenBanner(bannerText);
        scheduleTimer(() => {
          setGateOpenBanner((curr) => (curr === bannerText ? null : curr));
        }, 3400);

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
            '💥 Đã hạ gục',
          );
        }, 650);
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
          ? '✨ Cô Giáo AI giải thích chi tiết'
          : data.source === 'cache'
            ? '📚 Bí kíp Cô Giáo Hoàng Gia'
            : '💡 Gợi ý nhanh từ Cô Giáo',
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
          '⚡ Phá vây!',
        )
      : { monsterDefeated: true };

    completeQuestionSlotOnMonster(
      engagedMonster,
      chipAttack,
      '⚡ Đã vượt qua',
    );
  };

  const handleToggleMute = () => {
    const nextMuted = toggleSoundMuted();
    setMuted(nextMuted);
    if (nextMuted) {
      stopSpeaking();
    }
  };

  const handleSpeakQuestion = () => {
    if (!currentQuestion) return;
    playClick();
    const textToRead = (
      currentQuestion.ttsText || currentQuestion.prompt
    ).replace(/_{2,}/g, ' blank ');
    speakEnglish(textToRead);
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

  return (
    <section className="mx-auto w-full max-w-6xl px-2.5 pt-2.5 pb-6 sm:px-5 sm:pt-3">
      {/* Top Arcade Level HUD */}
      <PixelFrame variant="royal" className="mb-2.5 p-2.5 sm:px-3.5 sm:py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Player Knight Badge, 5 Pixel Hearts, Combo xN, Coins & Run Score */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-indigo-400/50 bg-[#0b1126] px-2 py-1">
              <img
                src={player.avatarUrl || getAvatarSpriteUrl(player.avatarId)}
                alt={player.displayName}
                className="pixel-art h-7 w-7 object-contain"
              />
              <span className="max-w-[115px] truncate text-xs font-extrabold text-white sm:text-sm">
                {player.displayName}
              </span>
            </div>

            <PixelHearts
              heartsLeft={heartsLeft}
              maxHearts={MAX_HEARTS}
              shaking={heartsShaking}
            />

            <span
              className={`rounded-lg border px-2 py-0.5 font-pixel text-base tracking-wide transition ${
                combo >= 2
                  ? 'border-amber-300 bg-amber-400/25 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
                  : 'border-slate-600 bg-slate-900/80 text-slate-300'
              }`}
            >
              🔥 Combo x{combo}
            </span>

            <span className="rounded-lg border border-amber-300/60 bg-amber-500/15 px-2.5 py-0.5 text-xs font-extrabold text-amber-200 sm:text-sm">
              🪙 {coinsCollected} Xu • ⚔️ {visualRunScore} đ
            </span>
          </div>

          {/* Center: Visual Side-Scrolling Progress Map (🏃 ─── 👾 ─── 👾 ─── 👾 ─── 🐉🏁) */}
          <div className="order-3 flex w-full items-center gap-2 rounded-xl border border-indigo-400/40 bg-[#090e22]/90 px-3 py-1.5 lg:order-2 lg:w-auto lg:min-w-[300px] lg:flex-1 lg:max-w-md">
            <div className="relative flex w-full flex-col gap-1">
              <div className="flex items-center justify-between text-xs font-extrabold select-none">
                <span title="Điểm xuất phát">🏃</span>
                <span className="text-slate-600">───</span>
                <span title="Quái tuần tra 1">
                  {defeatedCount >= 1 ? '✅' : '👾'}
                </span>
                <span className="text-slate-600">───</span>
                <span title="Quái tuần tra 2">
                  {defeatedCount >= 2 ? '✅' : '👾'}
                </span>
                <span className="text-slate-600">───</span>
                <span title="Quái tuần tra 3">
                  {defeatedCount >= 3 ? '✅' : '👾'}
                </span>
                <span className="text-slate-600">───</span>
                <span title="Trùm Cuối & Cờ Chiến Thắng">
                  {defeatedCount >= 4 ? '👑🏁' : '🐉🏁'}
                </span>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-full border border-indigo-400/40 bg-slate-900">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-rose-400 transition-all duration-150"
                  style={{
                    width: `${Math.min(100, Math.max(4, Math.round(progressRatio * 100)))}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Right: Stage Title, Sound Toggle 🔊/🔇, Về Làng */}
          <div className="order-2 flex items-center gap-1.5 sm:gap-2 lg:order-3">
            <span className="hidden max-w-[180px] truncate rounded-lg border border-amber-300/50 bg-amber-400/10 px-2.5 py-1 text-xs font-extrabold text-amber-200 xl:inline-block">
              {stage.isRoyalArena ? '👑' : '🗺️'} {stage.title}
            </span>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              className="cursor-pointer rounded-lg border-2 border-indigo-400/60 bg-[#101836] px-2.5 py-1 text-sm font-extrabold text-white transition hover:border-amber-300"
            >
              {muted ? '🔇' : '🔊'}
            </button>

            <PixelButton
              variant="slate"
              size="sm"
              onClick={() => {
                stopSpeaking();
                onExitToMap();
              }}
            >
              🏘️ Về Làng
            </PixelButton>
          </div>
        </div>
      </PixelFrame>

      {/* Loading / Error States */}
      {runStatus === 'loading' ? (
        <PixelFrame variant="gold" className="p-10 text-center">
          <img
            src={
              stage.monsterSpriteUrl ||
              getMonsterSpriteUrl(stage.monsterSprite)
            }
            alt={stage.monsterName}
            className="pixel-art animate-rpg-float mx-auto h-20 w-20 object-contain"
          />
          <p className="mt-3 font-pixel text-2xl tracking-wider text-amber-300 uppercase">
            ⚔️ Đang dựng bản đồ đi cảnh: {stage.title}...
          </p>
          <p className="mt-1 text-sm font-bold text-slate-300">
            Chuẩn bị vượt chướng ngại vật và đánh bại {stage.monsterName}!
          </p>
        </PixelFrame>
      ) : runStatus === 'error' ? (
        <PixelFrame variant="crimson" className="p-8 text-center">
          <h3 className="text-xl font-extrabold text-rose-200">
            ⚠️ Không Thể Tải Màn Đi Cảnh
          </h3>
          <p className="mt-2 text-base font-semibold text-rose-100">
            {loadError}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <PixelButton
              variant="gold"
              size="md"
              onClick={() => loadStageQuestions()}
            >
              🔄 Thử tải lại
            </PixelButton>
            <PixelButton variant="slate" size="md" onClick={onExitToMap}>
              🏘️ Về Làng
            </PixelButton>
          </div>
        </PixelFrame>
      ) : (
        <>
          {/* Live 2D Side-Scrolling Stage Canvas (Seamless across Platforming & Combat!) */}
          <PixelFrame
            variant={engagedMonster?.isBoss ? 'crimson' : 'gold'}
            glowBoss={Boolean(engagedMonster?.isBoss)}
            className="relative overflow-hidden bg-[#0a1126] p-1 sm:p-1.5"
          >
            <div
              ref={viewportRef}
              className={`relative w-full overflow-hidden rounded-lg border-2 border-amber-300/45 bg-[#132042] transition-[height] duration-300 ${
                inCombat
                  ? 'h-[225px] sm:h-[255px]'
                  : 'h-[430px] sm:h-[505px]'
              }`}
            >
              <canvas
                ref={canvasRef}
                className="pixel-art block h-full w-full"
              />

              {/* Monster Encounter Status & HP Bar Overlaid at Top of 2D Canvas */}
              {engagedMonster && (
                <div className="pointer-events-none absolute inset-x-2.5 top-2 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-rose-400/85 bg-slate-950/88 px-3 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.85)] backdrop-blur-xs">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={getMonsterSpriteUrl(engagedMonster.spriteId)}
                      alt={engagedMonster.name}
                      className="pixel-art h-9 w-9 rounded-lg border border-rose-400/70 bg-slate-900 p-0.5 object-contain"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-rose-500/30 px-1.5 py-0.2 font-pixel text-xs tracking-wider text-rose-200 uppercase">
                          {engagedMonster.isBoss
                            ? '👑 TRÙM CUỐI CANH CỜ'
                            : '⚔️ ĐỤNG ĐỘ QUÁI VẬT'}
                        </span>
                        <span className="text-sm font-extrabold text-white sm:text-base">
                          {engagedMonster.name}
                        </span>
                      </div>
                      <p className="text-[11px] font-bold text-amber-200 sm:text-xs">
                        Trả lời đúng để tung đòn kiếm phá cổng chắn!
                      </p>
                    </div>
                  </div>

                  {/* Monster HP Bar (Questions remaining on this monster) */}
                  <div className="min-w-[150px] sm:min-w-[190px]">
                    <div className="flex items-center justify-between text-xs font-extrabold text-rose-200">
                      <span>❤️ HP Quái</span>
                      <span>
                        Còn {Math.max(0, engagedMonster.currentHp)}/
                        {Math.max(1, engagedMonster.maxHp)} câu
                      </span>
                    </div>
                    <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full border border-rose-300/60 bg-slate-900">
                      <div
                        className="h-full bg-gradient-to-r from-rose-500 via-orange-400 to-amber-300 transition-all duration-300"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              0,
                              Math.round(
                                (engagedMonster.currentHp /
                                  Math.max(1, engagedMonster.maxHp)) *
                                  100,
                              ),
                            ),
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Snappy Gate-Opened Toast Banner when returning to Platforming Mode */}
              {!inCombat && gateOpenBanner && runStatus === 'playing' && (
                <div className="animate-rpg-float pointer-events-none absolute top-3 left-1/2 z-20 w-[92%] max-w-lg -translate-x-1/2">
                  <div className="rounded-xl border-2 border-emerald-300 bg-emerald-950/92 px-4 py-2 text-center text-sm font-extrabold text-emerald-100 shadow-[0_8px_25px_rgba(0,0,0,0.8)] sm:text-base">
                    {gateOpenBanner}
                  </div>
                </div>
              )}

              {/* Platforming Guidance Pill when running freely */}
              {!inCombat && !gateOpenBanner && runStatus === 'playing' && (
                <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 hidden rounded-xl border border-indigo-300/55 bg-slate-950/75 px-3 py-1 text-xs font-bold text-indigo-100 backdrop-blur-xs sm:block">
                  🏃 Chạy sang phải, nhảy ăn xu 🪙 (+15đ) &amp; chạm quái vật để
                  chiến đấu mở cổng!
                </div>
              )}

              {/* Platforming TouchGamepad (Hidden during Combat / End Overlays) */}
              {!inCombat && runStatus === 'playing' && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
                  <TouchGamepad
                    disabled={isModalOpen}
                    onLeftChange={handleLeftChange}
                    onRightChange={handleRightChange}
                    onJumpPress={handleJumpPress}
                    onJumpRelease={handleJumpRelease}
                    keyboardHint="⬅️➡️ / A D: Chạy • Space / ⬆️: Nhảy đúp (x2) vượt chướng ngại vật"
                  />
                </div>
              )}

              {/* Submitting Final Result Spinner Overlay */}
              {runStatus === 'submitting_result' && (
                <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/80 p-4 text-center backdrop-blur-xs">
                  <p className="font-pixel text-3xl tracking-widest text-amber-300 uppercase">
                    🏰 Đang ghi danh chiến công vào Bảng Phong Thần...
                  </p>
                </div>
              )}

              {/* 16-Bit Stage Clear VICTORY Overlay (Touching Final Royal Castle Flag!) */}
              {runStatus === 'victory' && victoryResult && (
                <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950/82 p-3 backdrop-blur-xs sm:p-5">
                  <PixelFrame
                    variant="gold"
                    className="w-full max-w-xl bg-[#0c132c]/95 p-4 text-center sm:p-6"
                  >
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <span className="rounded-md border border-emerald-300/80 bg-emerald-500/20 px-2.5 py-0.5 font-pixel text-base tracking-widest text-emerald-200 uppercase">
                        🏁 CHẠM CỜ CHIẾN THẮNG!
                      </span>
                      {victoryResult.isNewRecord && (
                        <span className="animate-pulse rounded-md border border-amber-200 bg-amber-400 px-2.5 py-0.5 font-pixel text-base font-bold text-slate-950 uppercase">
                          🏆 KỶ LỤC MỚI!
                        </span>
                      )}
                    </div>

                    <h2 className="mt-2 text-2xl font-extrabold text-amber-300 sm:text-3xl">
                      🎉 Chinh Phục {stage.title}!
                    </h2>

                    <div className="mt-2 flex justify-center">
                      <PixelStars stars={victoryResult.stars} size="lg" />
                    </div>

                    {/* Score & Run Breakdown */}
                    <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl border-2 border-indigo-400/45 bg-[#080d1f] p-3 text-left sm:grid-cols-4">
                      <div>
                        <p className="text-[11px] font-bold text-slate-400 uppercase">
                          Điểm màn này
                        </p>
                        <p className="text-lg font-extrabold text-amber-300">
                          {victoryResult.runScore} đ
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-slate-400 uppercase">
                          Xu đi cảnh
                        </p>
                        <p className="text-lg font-extrabold text-emerald-300">
                          🪙 {coinsCollected} (+{coinsCollected * 15}đ)
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-slate-400 uppercase">
                          Câu chính xác
                        </p>
                        <p className="text-lg font-extrabold text-sky-300">
                          {victoryResult.correctCount}/
                          {victoryResult.totalQuestions}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-slate-400 uppercase">
                          Combo tối đa
                        </p>
                        <p className="text-lg font-extrabold text-orange-300">
                          🔥 x{maxCombo}
                        </p>
                      </div>
                    </div>

                    {/* Updated Royal Rank Badge */}
                    <div className="mt-3 flex flex-col items-center gap-1 rounded-xl border border-amber-300/40 bg-amber-400/10 px-3 py-2.5">
                      <span className="text-xs font-bold text-amber-200">
                        Danh hiệu Hoàng Gia hiện tại • Tổng điểm:{' '}
                        <strong className="text-white">
                          {victoryResult.totalScore}
                        </strong>
                      </span>
                      <RoyalRankBadge
                        rank={victoryResult.rank}
                        position={victoryResult.position}
                        size="lg"
                      />
                    </div>

                    {syncError && pendingSyncParams && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-amber-300 bg-amber-950/80 px-3 py-2 text-left text-xs font-bold text-amber-100">
                        <span>⚠️ {syncError}</span>
                        <PixelButton
                          variant="gold"
                          size="sm"
                          onClick={() =>
                            submitRunCompletion(
                              pendingSyncParams.finalHearts,
                              pendingSyncParams.isVictory,
                            )
                          }
                        >
                          🔄 Lưu lại điểm
                        </PixelButton>
                      </div>
                    )}

                    {/* Victory Action Buttons */}
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                      <PixelButton
                        variant="emerald"
                        size="md"
                        onClick={() => initRunWithQuestions(questions)}
                      >
                        🔄 Chơi lại màn này
                      </PixelButton>
                      <PixelButton
                        variant="royal"
                        size="md"
                        onClick={onExitToMap}
                      >
                        🏘️ Về Làng Phước Tân
                      </PixelButton>
                      <PixelButton
                        variant="gold"
                        size="md"
                        onClick={() => router.push('/leaderboard')}
                      >
                        🏆 Bảng Phong Thần
                      </PixelButton>
                    </div>
                  </PixelFrame>
                </div>
              )}

              {/* 16-Bit DEFEAT Overlay (All 5 Hearts Lost) */}
              {runStatus === 'defeat' && (
                <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950/85 p-3 backdrop-blur-xs sm:p-5">
                  <PixelFrame
                    variant="crimson"
                    className="w-full max-w-lg bg-[#160b18]/95 p-4 text-center sm:p-6"
                  >
                    <span className="inline-block rounded-md border border-rose-300/70 bg-rose-500/20 px-2.5 py-0.5 font-pixel text-base tracking-widest text-rose-200 uppercase">
                      💔 HẾT TIM HIỆP SĨ
                    </span>
                    <h2 className="mt-2 text-2xl font-extrabold text-rose-200">
                      Đừng bỏ cuộc, Hiệp Sĩ {player.displayName} ơi!
                    </h2>

                    <div className="mt-3 text-left">
                      <NpcSpeechBox
                        npcName={npcName}
                        npcSpriteUrl={npcAvatarUrl}
                        badgeText="Cô Giáo Động Viên"
                      >
                        <p className="text-sm font-semibold text-slate-100">
                          &ldquo;Em đã chiến đấu rất dũng cảm và ghi được{' '}
                          <strong className="text-amber-300">
                            {defeatResult?.runScore ?? visualRunScore} điểm
                          </strong>
                          ! Hãy nạp đầy 5 tim ❤️ và phục thù lại màn đi cảnh này
                          nhé!&rdquo;
                        </p>
                      </NpcSpeechBox>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                      <PixelButton
                        variant="emerald"
                        size="lg"
                        onClick={() => initRunWithQuestions(questions)}
                      >
                        🔄 PHỤC THÙ LẠI MÀN NÀY (RETRY)
                      </PixelButton>
                      <PixelButton
                        variant="slate"
                        size="md"
                        onClick={onExitToMap}
                      >
                        🏘️ Về Làng
                      </PixelButton>
                    </div>
                  </PixelFrame>
                </div>
              )}
            </div>
          </PixelFrame>

          {/* 16-Bit Combat Attack Deck (Docked directly below the live 2D Canvas during Monster Encounter!) */}
          {inCombat && engagedMonster && currentQuestion && runStatus === 'playing' && (
            <PixelFrame
              variant={
                combatPhase === 'celebrating_hit'
                  ? 'emerald'
                  : combatPhase === 'feedback_wrong'
                    ? 'crimson'
                    : 'royal'
              }
              className="mt-3 p-3.5 sm:p-5"
            >
              {/* Question Prompt & Audio Speak Header */}
              <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-indigo-400/30 pb-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-amber-300/75 bg-amber-400/15 px-2 py-0.5 font-pixel text-sm tracking-wider text-amber-200 uppercase">
                      {currentQuestion.questionType === 'multiple_choice'
                        ? '⚡ ĐÒN KIẾM TRẮC NGHIỆM'
                        : currentQuestion.questionType === 'fill_blank'
                          ? '🔤 ẤN CHÚ GHÉP KÝ TỰ'
                          : '📜 THẦN CHÚ SẮP XẾP CÂU'}
                    </span>
                    <span className="rounded bg-indigo-500/25 px-2 py-0.5 text-xs font-extrabold text-indigo-200">
                      💥 Sát thương: -{currentQuestion.points} HP
                    </span>
                  </div>

                  <h3 className="mt-2 text-lg font-extrabold text-white sm:text-xl">
                    {currentQuestion.prompt}
                  </h3>
                </div>

                {ttsReady && (
                  <PixelButton
                    variant="royal"
                    size="sm"
                    onClick={handleSpeakQuestion}
                    className="shrink-0"
                  >
                    🔊 Nghe đọc
                  </PixelButton>
                )}
              </div>

              {/* Hit Celebration Banner */}
              {combatPhase === 'celebrating_hit' && (
                <div className="mt-4 rounded-xl border-2 border-emerald-300 bg-emerald-950/85 px-4 py-4 text-center">
                  <p className="font-pixel text-2xl tracking-wider text-emerald-200 uppercase">
                    ⚔️ TUYỆT CHIÊU CHÍNH XÁC! -{currentQuestion.points} HP!
                  </p>
                  <p className="mt-1 text-sm font-bold text-amber-200">
                    {combo >= 2
                      ? `🔥 Chuỗi Combo x${combo}! Sát thương tăng cường!`
                      : 'Đòn chém chuẩn xác làm rung chuyển cổng chắn!'}
                  </p>
                </div>
              )}

              {/* Active Question Input Cards */}
              {combatPhase === 'question' && (
                <div className="mt-3.5">
                  {currentQuestion.questionType === 'multiple_choice' ? (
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
                  )}
                </div>
              )}

              {/* Wrong Answer Coaching Panel from NPC Cô Giáo + AI Explain + Breakthrough Continue */}
              {combatPhase === 'feedback_wrong' && (
                <div className="mt-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-rose-400/70 bg-rose-950/70 px-3.5 py-2.5">
                    <span className="text-sm font-extrabold text-rose-200">
                      💔 Quái phản đòn (-1 Tim)! Câu trả lời của em:{' '}
                      <span className="underline">{lastWrongAnswer}</span>
                    </span>
                    <span className="rounded-lg border border-emerald-300/70 bg-emerald-500/20 px-2.5 py-1 text-sm font-extrabold text-emerald-200">
                      ✅ Đáp án đúng: {currentQuestion.correctAnswer}
                    </span>
                  </div>

                  <NpcSpeechBox
                    npcName={npcName}
                    npcSpriteUrl={npcAvatarUrl}
                    badgeText="Cô Giáo Chỉ Bí Kíp"
                  >
                    <p className="text-sm font-semibold text-slate-100 sm:text-base">
                      {currentQuestion.explanationVi}
                    </p>

                    {aiReply && (
                      <div className="mt-2.5 rounded-xl border border-amber-300/60 bg-amber-400/10 p-3 text-sm font-semibold text-amber-100">
                        <p className="mb-1 text-xs font-extrabold text-amber-300 uppercase">
                          {aiSourceLabel || '✨ Cô Giáo AI giải thích thêm'}
                        </p>
                        <p className="whitespace-pre-line">{aiReply}</p>
                      </div>
                    )}

                    {aiError && (
                      <p className="mt-2 text-xs font-bold text-rose-300">
                        ⚠️ {aiError}
                      </p>
                    )}
                  </NpcSpeechBox>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <PixelButton
                      variant="gold"
                      size="md"
                      disabled={aiLoading || Boolean(aiReply)}
                      onClick={handleAskTeacherAi}
                    >
                      {aiLoading
                        ? '✨ Cô Giáo AI đang viết gợi ý...'
                        : aiReply
                          ? '✅ Cô Giáo AI đã giải thích'
                          : '✨ Hỏi Cô Giáo AI giải thích kỹ hơn'}
                    </PixelButton>

                    <PixelButton
                      variant="emerald"
                      size="lg"
                      onClick={handleContinueAfterWrong}
                    >
                      ⚔️ Tiếp tục chiến đấu ▶
                    </PixelButton>
                  </div>
                </div>
              )}
            </PixelFrame>
          )}
        </>
      )}
    </section>
  );
}
