'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Crown,
  Heart,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
  resolveRoyalRank,
} from '@/lib/constants';
import {
  createStageWorld,
  renderStageWorld,
  stepStageWorld,
  tapStageCanvasBlock,
  type StageWorldState,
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
import { speakEnglish, stopSpeaking } from '@/lib/tts';
import type {
  AiExplainResponse,
  BattleAnswerSubmission,
  BattleCompleteResponse,
  PlayerProfile,
  QuestionItem,
  StageSummary,
} from '@/types/kingdom';
import { TouchGamepad } from '@/components/platformer/TouchGamepad';

export interface SideScrollerLevelProps {
  stage: StageSummary;
  player: PlayerProfile;
  npcName?: string;
  npcAvatarUrl?: string;
  isModalOpen?: boolean;
  nextStageTitle?: string | null;
  onNextStage?: () => void;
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

interface HintBubbleState {
  questionId: string;
  wrongAnswer: string;
  tipText: string;
  isAi: boolean;
  loadingAi: boolean;
}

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
  nextStageTitle = null,
  onNextStage,
  onExitToMap,
  onBattleSynced,
}: SideScrollerLevelProps) {
  const [runStatus, setRunStatus] = useState<RunStatus>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);

  const [hearts, setHearts] = useState<number>(MAX_HEARTS);
  const [score, setScore] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [activeBayIndex, setActiveBayIndex] = useState<number>(0);
  const [clearedBaysCount, setClearedBaysCount] = useState<number>(0);
  const [muted, setMuted] = useState<boolean>(false);
  const [teacherImgFailed, setTeacherImgFailed] = useState<boolean>(false);

  const [hintBubble, setHintBubble] = useState<HintBubbleState | null>(null);
  const [finalResult, setFinalResult] = useState<BattleCompleteResponse | null>(
    null,
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingSync, setPendingSync] = useState<{
    finalHearts: number;
    isVictory: boolean;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<StageWorldState | null>(null);
  const mountedRef = useRef<boolean>(true);

  const runStatusRef = useRef<RunStatus>('loading');
  runStatusRef.current = runStatus;
  const isModalOpenRef = useRef<boolean>(isModalOpen);
  isModalOpenRef.current = isModalOpen;

  const questionsRef = useRef<QuestionItem[]>([]);
  questionsRef.current = questions;
  const currentQuestionRef = useRef<QuestionItem | null>(null);
  const activeBayIndexRef = useRef<number>(0);
  const clearedBaysCountRef = useRef<number>(0);

  const heartsRef = useRef<number>(MAX_HEARTS);
  const scoreRef = useRef<number>(0);
  const comboRef = useRef<number>(0);
  const maxComboRef = useRef<number>(0);
  const goalHandledRef = useRef<boolean>(false);
  const answersMapRef = useRef<Map<string, BattleAnswerSubmission>>(new Map());

  const hintBubbleRef = useRef<HintBubbleState | null>(null);
  hintBubbleRef.current = hintBubble;

  // Separate keyboard vs touch states so releasing one doesn't cancel the other
  const keyLeftRef = useRef<boolean>(false);
  const keyRightRef = useRef<boolean>(false);
  const keyJumpHeldRef = useRef<boolean>(false);
  const touchLeftRef = useRef<boolean>(false);
  const touchRightRef = useRef<boolean>(false);
  const touchJumpHeldRef = useRef<boolean>(false);
  const jumpQueuedRef = useRef<boolean>(false);

  const battleAbortRef = useRef<AbortController | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiSeqRef = useRef<number>(0);

  const clearMovementInputs = useCallback(() => {
    keyLeftRef.current = false;
    keyRightRef.current = false;
    keyJumpHeldRef.current = false;
    touchLeftRef.current = false;
    touchRightRef.current = false;
    touchJumpHeldRef.current = false;
    jumpQueuedRef.current = false;
  }, []);

  const dismissHintBubble = useCallback(() => {
    aiAbortRef.current?.abort();
    aiSeqRef.current += 1;
    setHintBubble(null);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      battleAbortRef.current?.abort();
      aiAbortRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    setTeacherImgFailed(false);
  }, [npcAvatarUrl]);

  useEffect(() => {
    setMuted(isSoundMuted());
    const onMuteChange = (event: Event) => {
      const custom = event as CustomEvent<boolean>;
      setMuted(Boolean(custom.detail));
    };
    window.addEventListener(SOUND_MUTE_EVENT, onMuteChange);
    return () => window.removeEventListener(SOUND_MUTE_EVENT, onMuteChange);
  }, []);

  const initRunWithQuestions = useCallback(
    (loadedQuestions: QuestionItem[]) => {
      clearMovementInputs();
      dismissHintBubble();
      stopSpeaking();

      const world = createStageWorld({
        stage,
        questions: loadedQuestions,
        playerAvatarId: player.avatarId,
        playerName: player.displayName,
      });

      worldRef.current = world;
      questionsRef.current = loadedQuestions;
      currentQuestionRef.current = loadedQuestions[0] ?? null;
      activeBayIndexRef.current = 0;
      clearedBaysCountRef.current = 0;

      heartsRef.current = MAX_HEARTS;
      scoreRef.current = 0;
      comboRef.current = 0;
      maxComboRef.current = 0;
      goalHandledRef.current = false;
      answersMapRef.current = new Map();

      setHearts(MAX_HEARTS);
      setScore(0);
      setCombo(0);
      setActiveBayIndex(0);
      setClearedBaysCount(0);
      setFinalResult(null);
      setSyncError(null);
      setPendingSync(null);
      setRunStatus('playing');
      runStatusRef.current = 'playing';
    },
    [
      stage,
      player.avatarId,
      player.displayName,
      clearMovementInputs,
      dismissHintBubble,
    ],
  );

  const loadStageQuestions = useCallback(async () => {
    setRunStatus('loading');
    runStatusRef.current = 'loading';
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
          data.error || 'Chưa tải được bộ câu hỏi của ải này.',
        );
      }

      if (!mountedRef.current) return;
      setQuestions(data.questions);
      initRunWithQuestions(data.questions);
    } catch (err) {
      if (!mountedRef.current) return;
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Không thể kết nối máy chủ Vương Quốc.',
      );
      setRunStatus('error');
      runStatusRef.current = 'error';
    }
  }, [stage.id, player.playerToken, initRunWithQuestions]);

  useEffect(() => {
    loadStageQuestions();
  }, [loadStageQuestions]);

  const submitRunCompletion = useCallback(
    async (finalHearts: number, isVictory: boolean) => {
      battleAbortRef.current?.abort();
      const controller = new AbortController();
      battleAbortRef.current = controller;

      setRunStatus('submitting_result');
      runStatusRef.current = 'submitting_result';
      setSyncError(null);

      const answers = Array.from(answersMapRef.current.values());
      const finalMaxCombo = maxComboRef.current;

      const buildFallbackResult = (): BattleCompleteResponse => {
        const totalQ = Math.max(1, questionsRef.current.length);
        const correctCnt = answers.length;
        const didClear = isVictory && correctCnt > 0;
        const rawScore = didClear
          ? scoreRef.current + finalHearts * 25
          : scoreRef.current;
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

        setPendingSync(null);
        setSyncError(null);
        onBattleSynced(stage.id, result);
        setFinalResult(result);

        const nextStatus: RunStatus =
          isVictory && result.cleared ? 'victory' : 'defeat';
        setRunStatus(nextStatus);
        runStatusRef.current = nextStatus;
      } catch (err) {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }

        const fallback = buildFallbackResult();
        setPendingSync({ finalHearts, isVictory });
        setSyncError(
          'Mạng chập chờn — điểm vừa chơi chưa kịp lưu lên máy chủ. Em bấm "Lưu lại điểm" nhé!',
        );
        setFinalResult(fallback);
        const nextStatus: RunStatus =
          isVictory && fallback.cleared ? 'victory' : 'defeat';
        setRunStatus(nextStatus);
        runStatusRef.current = nextStatus;
      }
    },
    [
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

  const handleRetryStage = useCallback(() => {
    playClick();
    if (questionsRef.current.length > 0) {
      initRunWithQuestions(questionsRef.current);
    } else {
      loadStageQuestions();
    }
  }, [initRunWithQuestions, loadStageQuestions]);

  const handleSpeakCurrentQuestion = useCallback(() => {
    const q =
      currentQuestionRef.current ??
      questionsRef.current[activeBayIndexRef.current] ??
      null;
    if (!q) return;
    playClick();
    speakEnglish(q.ttsText || q.prompt);
  }, []);

  const handleAskTeacherAi = useCallback(async () => {
    const currentHint = hintBubbleRef.current;
    if (!currentHint || currentHint.loadingAi) return;
    playClick();

    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    const reqSeq = aiSeqRef.current + 1;
    aiSeqRef.current = reqSeq;

    setHintBubble((prev) =>
      prev && prev.questionId === currentHint.questionId
        ? { ...prev, loadingAi: true }
        : prev,
    );

    try {
      const res = await fetch('/api/ai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          questionId: currentHint.questionId,
          wrongAnswer: currentHint.wrongAnswer || '(Chưa đúng)',
          playerToken: player.playerToken,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as Partial<
        AiExplainResponse
      > & { error?: string };

      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        reqSeq !== aiSeqRef.current
      ) {
        return;
      }

      if (!res.ok || !data.reply) {
        throw new Error(
          data.error || 'Cô Giáo AI đang bận, em xem gợi ý nhanh ở trên nhé!',
        );
      }

      setHintBubble((prev) =>
        prev && prev.questionId === currentHint.questionId
          ? {
              ...prev,
              tipText: data.reply!,
              isAi: true,
              loadingAi: false,
            }
          : prev,
      );
    } catch (err) {
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        reqSeq !== aiSeqRef.current ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        return;
      }
      setHintBubble((prev) =>
        prev && prev.questionId === currentHint.questionId
          ? { ...prev, loadingAi: false }
          : prev,
      );
    }
  }, [player.playerToken]);

  // Continuous 100% Keyboard Controls (Left/Right/A/D, Space/Up/W, R for TTS, H for Cô Giáo AI)
  useEffect(() => {
    const isLeftKey = (e: KeyboardEvent) =>
      e.code === 'ArrowLeft' ||
      e.code === 'KeyA' ||
      e.key === 'ArrowLeft' ||
      e.key === 'a' ||
      e.key === 'A';

    const isRightKey = (e: KeyboardEvent) =>
      e.code === 'ArrowRight' ||
      e.code === 'KeyD' ||
      e.key === 'ArrowRight' ||
      e.key === 'd' ||
      e.key === 'D';

    const isJumpKey = (e: KeyboardEvent) =>
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'KeyW' ||
      e.key === ' ' ||
      e.key === 'ArrowUp' ||
      e.key === 'w' ||
      e.key === 'W' ||
      e.key === 'ư' ||
      e.key === 'Ư';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isModalOpenRef.current || isEditableElement(e.target)) return;

      const status = runStatusRef.current;

      if (status === 'defeat') {
        if (e.key === 'Enter' || e.code === 'Space' || e.key === ' ') {
          e.preventDefault();
          handleRetryStage();
        }
        return;
      }

      if (status === 'victory') {
        if (e.key === 'Enter') {
          e.preventDefault();
          playClick();
          if (onNextStage) {
            onNextStage();
          } else {
            onExitToMap();
          }
        }
        return;
      }

      if (status !== 'playing') return;

      if (isLeftKey(e)) {
        e.preventDefault();
        keyLeftRef.current = true;
        return;
      }

      if (isRightKey(e)) {
        e.preventDefault();
        keyRightRef.current = true;
        return;
      }

      if (isJumpKey(e)) {
        e.preventDefault();
        if (!keyJumpHeldRef.current && !e.repeat) {
          jumpQueuedRef.current = true;
        }
        keyJumpHeldRef.current = true;
        return;
      }

      if (
        !e.repeat &&
        (e.code === 'KeyR' || e.key === 'r' || e.key === 'R')
      ) {
        e.preventDefault();
        handleSpeakCurrentQuestion();
        return;
      }

      if (
        !e.repeat &&
        (e.code === 'KeyH' || e.key === 'h' || e.key === 'H') &&
        hintBubbleRef.current
      ) {
        e.preventDefault();
        handleAskTeacherAi();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (isLeftKey(e)) {
        keyLeftRef.current = false;
      } else if (isRightKey(e)) {
        keyRightRef.current = false;
      } else if (isJumpKey(e)) {
        keyJumpHeldRef.current = false;
      }
    };

    const onWindowBlur = () => {
      clearMovementInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [
    clearMovementInputs,
    handleAskTeacherAi,
    handleRetryStage,
    handleSpeakCurrentQuestion,
    onExitToMap,
    onNextStage,
  ]);

  // 60fps Continuous Mario Canvas Loop (ZERO form popups!)
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let logicalW = Math.max(320, container.clientWidth || 960);
    let logicalH = Math.max(320, container.clientHeight || 620);

    const syncCanvasSize = () => {
      if (!canvas || !container) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      logicalW = Math.max(320, container.clientWidth || 960);
      logicalH = Math.max(320, container.clientHeight || 620);
      canvas.width = Math.floor(logicalW * dpr);
      canvas.height = Math.floor(logicalH * dpr);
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
      resizeObserver.observe(container);
    } else {
      window.addEventListener('resize', syncCanvasSize);
    }

    let rafId = 0;
    let prevMs = performance.now();

    const frame = (nowMs: number) => {
      const rawDt = (nowMs - prevMs) / 1000;
      prevMs = nowMs;
      const dtSec = Math.min(0.05, Math.max(0.001, rawDt));

      const world = worldRef.current;
      const ctx = canvas.getContext('2d');

      if (world && ctx) {
        const canStep =
          runStatusRef.current === 'playing' && !isModalOpenRef.current;

        if (canStep) {
          const jumpJustPressed = jumpQueuedRef.current;
          jumpQueuedRef.current = false;

          const stepEvents = stepStageWorld(
            world,
            {
              left: keyLeftRef.current || touchLeftRef.current,
              right: keyRightRef.current || touchRightRef.current,
              jumpHeld: keyJumpHeldRef.current || touchJumpHeldRef.current,
              jumpJustPressed,
            },
            dtSec,
          );

          if (stepEvents.currentQuestion) {
            currentQuestionRef.current = stepEvents.currentQuestion;
          }

          if (stepEvents.activeBayIndex !== activeBayIndexRef.current) {
            activeBayIndexRef.current = stepEvents.activeBayIndex;
            setActiveBayIndex(stepEvents.activeBayIndex);
          }

          if (stepEvents.clearedBaysCount !== clearedBaysCountRef.current) {
            clearedBaysCountRef.current = stepEvents.clearedBaysCount;
            setClearedBaysCount(stepEvents.clearedBaysCount);
          }

          if (stepEvents.coinsCollectedDelta > 0) {
            scoreRef.current += stepEvents.coinsCollectedDelta * 10;
            setScore(scoreRef.current);
          }

          for (const ev of stepEvents.answerEvents) {
            if (ev.isCorrect && ev.bayCompleted) {
              if (ev.firstTryCorrect) {
                comboRef.current += 1;
                maxComboRef.current = Math.max(
                  maxComboRef.current,
                  comboRef.current,
                );
              }
              const basePts = ev.question.points || 100;
              const comboBonus =
                ev.firstTryCorrect && comboRef.current >= 2
                  ? Math.min(comboRef.current - 1, 5) * 20
                  : 0;
              scoreRef.current += basePts + comboBonus;

              setCombo(comboRef.current);
              setScore(scoreRef.current);

              playSwordHit();
              if (ev.firstTryCorrect && comboRef.current >= 2) {
                playComboUp();
              }

              answersMapRef.current.set(ev.question.id, {
                questionId: ev.question.id,
                answer: ev.question.correctAnswer,
              });

              dismissHintBubble();
            } else if (!ev.isCorrect) {
              const newHearts = Math.max(0, heartsRef.current - 1);
              heartsRef.current = newHearts;
              comboRef.current = 0;

              setHearts(newHearts);
              setCombo(0);
              playHurt();

              if (newHearts <= 0) {
                clearMovementInputs();
                dismissHintBubble();
                playDefeat();
                submitRunCompletionRef.current(0, false);
                break;
              } else {
                // Non-blocking floating Cô Giáo Hint Bubble — NEVER freezes movement!
                aiAbortRef.current?.abort();
                aiSeqRef.current += 1;
                setHintBubble({
                  questionId: ev.question.id,
                  wrongAnswer: ev.submittedAnswer || '(Chưa đúng)',
                  tipText:
                    ev.question.explanationVi ||
                    'Em đọc kỹ câu hỏi trên trời rồi nhảy húc khối [?] khác nhé!',
                  isAi: false,
                  loadingAi: false,
                });
              }
            }
          }

          if (
            stepEvents.reachedGoalFlag &&
            !goalHandledRef.current &&
            heartsRef.current > 0
          ) {
            goalHandledRef.current = true;
            clearMovementInputs();
            dismissHintBubble();
            playVictoryFanfare();
            submitRunCompletionRef.current(heartsRef.current, true);
          }
        }

        renderStageWorld(ctx, world, logicalW, logicalH);
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener('resize', syncCanvasSize);
      }
    };
  }, [clearMovementInputs, dismissHintBubble]);

  const handleCanvasTap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (runStatusRef.current !== 'playing' || isModalOpenRef.current) return;
    const world = worldRef.current;
    const canvas = canvasRef.current;
    if (!world || !canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const tapped = tapStageCanvasBlock(world, x, y, rect.width, rect.height);
    if (tapped) {
      playClick();
    }
  };

  const handleToggleSound = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const nextMuted = toggleSoundMuted();
    setMuted(nextMuted);
  };

  const useWorldTeacher =
    (!npcAvatarUrl || npcAvatarUrl === NPC_TEACHER_SPRITE) && !teacherImgFailed;
  const teacherSrc = useWorldTeacher
    ? '/world/actors/teacher.png'
    : npcAvatarUrl || NPC_TEACHER_SPRITE;

  const totalQuestions = Math.max(1, questions.length);
  const displayQuestionNum = Math.min(totalQuestions, activeBayIndex + 1);

  return (
    <div
      ref={containerRef}
      className="relative h-dvh w-screen overflow-hidden bg-[#bae6fd] select-none"
    >
      {/* Full-screen 100vw x 100dvh Continuous 2D Mario Canvas */}
      <canvas
        ref={canvasRef}
        onClick={handleCanvasTap}
        aria-label={`Màn chơi ${stage.title}`}
        className="block h-full w-full cursor-pointer"
      />

      {/* Minimal Floating Top HUD */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 p-3">
        {/* Left: ← Chọn ải + 5 Hearts + Score + Combo xN */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              playClick();
              onExitToMap();
            }}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-slate-200 bg-white px-3 text-xs font-extrabold text-slate-700 shadow-[0_3px_0_#cbd5e1] transition hover:bg-sky-50 active:translate-y-[2px] active:shadow-none sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={2.4} />
            <span>Chọn ải</span>
          </button>

          <div className="flex items-center gap-2.5 rounded-xl border-2 border-slate-200 bg-white/95 px-3 py-1.5 shadow-[0_3px_0_#cbd5e1]">
            <div
              className="flex items-center gap-1"
              aria-label={`${hearts} trên ${MAX_HEARTS} tim`}
            >
              {Array.from({ length: MAX_HEARTS }, (_, i) => {
                const alive = i < hearts;
                return (
                  <Heart
                    key={i}
                    className={`h-4 w-4 transition-transform sm:h-4.5 sm:w-4.5 ${
                      alive
                        ? 'fill-rose-500 text-rose-600'
                        : 'fill-slate-100 text-slate-300'
                    }`}
                    strokeWidth={2.3}
                  />
                );
              })}
            </div>

            <span className="h-4 w-0.5 rounded-full bg-slate-200" />

            <span className="text-xs font-extrabold text-slate-900 tabular-nums sm:text-sm">
              {score.toLocaleString('vi-VN')} đ
            </span>
          </div>

          {combo >= 2 && (
            <div className="inline-flex items-center gap-1 rounded-xl border-2 border-amber-500 bg-amber-400 px-2.5 py-1 text-xs font-extrabold text-slate-900 shadow-[0_3px_0_#d97706]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
              <span>Combo x{combo}</span>
            </div>
          )}
        </div>

        {/* Center: Clean minimal dot progress (Câu 1 / 10) */}
        {questions.length > 0 && (
          <div className="pointer-events-none flex items-center gap-2.5 rounded-full border-2 border-sky-200 bg-white/95 px-3 py-1.5 shadow-[0_3px_0_#bae6fd] sm:px-3.5">
            <span className="text-xs font-extrabold text-slate-800 tabular-nums">
              Câu {displayQuestionNum} / {totalQuestions}
            </span>
            <div className="hidden items-center gap-1.5 md:flex">
              {questions.map((q, idx) => {
                const isDone = idx < clearedBaysCount;
                const isCurrent = idx === activeBayIndex && !isDone;
                return (
                  <span
                    key={q.id}
                    className={`h-2.5 rounded-full transition-all ${
                      isDone
                        ? 'w-2.5 bg-emerald-500'
                        : isCurrent
                          ? 'w-4 bg-sky-500'
                          : 'w-2.5 bg-slate-200'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Right: Nghe đọc [R] + Âm thanh mute toggle */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              handleSpeakCurrentQuestion();
            }}
            title="Nghe đọc câu hỏi tiếng Anh (Phím R)"
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-slate-200 bg-white px-2.5 text-xs font-extrabold text-slate-700 shadow-[0_3px_0_#cbd5e1] transition hover:bg-sky-50 active:translate-y-[2px] active:shadow-none sm:px-3 sm:text-sm"
          >
            <Volume2 className="h-4 w-4 shrink-0 text-emerald-600" strokeWidth={2.3} />
            <span className="hidden sm:inline">Nghe đọc</span>
            <kbd className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-600">
              R
            </kbd>
          </button>

          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border-2 border-slate-200 bg-white text-slate-700 shadow-[0_3px_0_#cbd5e1] transition hover:bg-sky-50 active:translate-y-[2px] active:shadow-none"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-rose-500" strokeWidth={2.3} />
            ) : (
              <Volume2 className="h-4 w-4 text-sky-600" strokeWidth={2.3} />
            )}
          </button>
        </div>
      </div>

      {/* Non-Blocking Floating Cô Giáo Hint Bubble (Bottom terracotta band, NEVER freezes player!) */}
      {hintBubble && runStatus === 'playing' && (
        <aside
          aria-live="polite"
          className="animate-scroll-rise fixed bottom-4 left-1/2 z-30 w-[min(92vw,34rem)] -translate-x-1/2 rounded-2xl border-2 border-amber-300 bg-white/95 p-3 shadow-[0_4px_0_#fcd34d]"
        >
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-amber-200 bg-amber-50 p-0.5">
              <img
                src={teacherSrc}
                onError={() => {
                  if (!teacherImgFailed) setTeacherImgFailed(true);
                }}
                alt={npcName}
                className="pixel-art h-full w-full object-contain"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-amber-800">
                  {hintBubble.isAi ? 'Cô Giáo AI giải thích' : npcName}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    dismissHintBubble();
                  }}
                  aria-label="Đóng gợi ý"
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2.5} />
                </button>
              </div>

              <p className="mt-0.5 text-xs leading-relaxed font-semibold text-slate-700">
                {hintBubble.tipText}
              </p>

              {!hintBubble.isAi && (
                <button
                  type="button"
                  disabled={hintBubble.loadingAi}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleAskTeacherAi();
                  }}
                  className="mt-2 inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border-2 border-amber-400 bg-amber-100 px-2.5 text-[11px] font-extrabold text-amber-950 transition hover:bg-amber-200 disabled:opacity-60"
                >
                  <Sparkles className="h-3 w-3 shrink-0" strokeWidth={2.4} />
                  <span>
                    {hintBubble.loadingAi
                      ? 'Cô Giáo AI đang giải thích...'
                      : 'Hỏi Cô Giáo AI [H]'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Clean Mobile/Touch Controls (md:hidden) */}
      <TouchGamepad
        disabled={runStatus !== 'playing' || isModalOpen}
        onLeftChange={(pressed) => {
          touchLeftRef.current = pressed;
        }}
        onRightChange={(pressed) => {
          touchRightRef.current = pressed;
        }}
        onJumpPress={() => {
          if (!touchJumpHeldRef.current) {
            jumpQueuedRef.current = true;
          }
          touchJumpHeldRef.current = true;
        }}
        onJumpRelease={() => {
          touchJumpHeldRef.current = false;
        }}
      />

      {/* Loading / Error / Submitting / Victory / Game Over Overlays */}
      {runStatus === 'loading' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-sky-100/80 px-4 backdrop-blur-xs">
          <div className="rounded-2xl border-2 border-sky-200 bg-white px-6 py-4 text-center shadow-[0_4px_0_#bae6fd]">
            <p className="text-xs font-extrabold tracking-wide text-sky-600 uppercase">
              {stage.title}
            </p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">
              Đang chuẩn bị đường chạy...
            </p>
          </div>
        </div>
      )}

      {runStatus === 'error' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/35 px-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border-2 border-rose-200 bg-white p-6 text-center shadow-[0_6px_0_#cbd5e1]">
            <h2 className="text-lg font-extrabold text-slate-900">
              Chưa tải được màn chơi
            </h2>
            <p className="mt-1.5 text-xs font-semibold text-slate-600 sm:text-sm">
              {loadError}
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={loadStageQuestions}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-emerald-600 bg-emerald-500 px-4 text-xs font-extrabold text-white shadow-[0_3px_0_#059669] transition hover:bg-emerald-400 active:translate-y-[2px] active:shadow-none sm:text-sm"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={2.3} />
                <span>Thử lại</span>
              </button>
              <button
                type="button"
                onClick={onExitToMap}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-slate-200 bg-white px-4 text-xs font-extrabold text-slate-700 shadow-[0_3px_0_#cbd5e1] transition hover:bg-slate-50 active:translate-y-[2px] active:shadow-none sm:text-sm"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={2.3} />
                <span>Về bản đồ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {runStatus === 'submitting_result' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/30 px-4 backdrop-blur-xs">
          <div className="rounded-2xl border-2 border-sky-200 bg-white px-6 py-4 text-center shadow-[0_4px_0_#cbd5e1]">
            <p className="text-sm font-extrabold text-slate-900">
              Đang tổng kết điểm Vương Quốc...
            </p>
          </div>
        </div>
      )}

      {/* Clean Flat White Game Over / Retry Card */}
      {runStatus === 'defeat' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="animate-scroll-rise w-full max-w-md rounded-2xl border-2 border-rose-200 bg-white p-6 text-center shadow-[0_8px_0_rgba(15,23,42,0.16)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-rose-200 bg-rose-50 text-rose-500">
              <Heart className="h-6 w-6" strokeWidth={2.4} />
            </div>

            <h2 className="mt-3 text-xl font-extrabold text-slate-900">
              Hết tim rồi! Đừng nản nhé!
            </h2>
            <p className="mt-1 text-xs font-semibold text-slate-600 sm:text-sm">
              Em đã vượt qua{' '}
              <strong className="text-slate-900">
                {clearedBaysCount} / {totalQuestions}
              </strong>{' '}
              câu hỏi ở {stage.title}. Thử lại một lần nữa là qua ngay!
            </p>

            {syncError && pendingSync && (
              <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs font-bold text-amber-900">
                <p>{syncError}</p>
                <button
                  type="button"
                  onClick={() =>
                    submitRunCompletion(
                      pendingSync.finalHearts,
                      pendingSync.isVictory,
                    )
                  }
                  className="mt-1.5 inline-flex h-8 cursor-pointer items-center rounded-lg border border-amber-500 bg-amber-400 px-3 text-xs font-extrabold text-slate-900"
                >
                  Lưu lại điểm
                </button>
              </div>
            )}

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={handleRetryStage}
                className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-emerald-600 bg-emerald-500 px-4 text-sm font-extrabold text-white shadow-[0_4px_0_#059669] transition hover:bg-emerald-400 active:translate-y-[3px] active:shadow-none"
              >
                <RotateCcw className="h-4 w-4 shrink-0" strokeWidth={2.4} />
                <span>Chơi lại màn này</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playClick();
                  onExitToMap();
                }}
                className="inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-slate-200 bg-white px-4 text-sm font-extrabold text-slate-700 shadow-[0_3px_0_#cbd5e1] transition hover:bg-slate-50 active:translate-y-[2px] active:shadow-none"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={2.3} />
                <span>Về bản đồ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean Flat White Victory Card */}
      {runStatus === 'victory' && finalResult && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="animate-scroll-rise w-full max-w-md rounded-2xl border-2 border-sky-200 bg-white p-6 text-center shadow-[0_8px_0_rgba(14,165,233,0.22)]">
            {finalResult.isNewRecord && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-3 py-0.5 text-xs font-extrabold text-amber-900">
                <Sparkles className="h-3.5 w-3.5 text-amber-600" strokeWidth={2.4} />
                <span>Kỷ lục mới!</span>
              </span>
            )}

            <h2 className="mt-1.5 text-2xl font-extrabold text-slate-900">
              Chiến thắng!
            </h2>
            <p className="mt-0.5 text-xs font-bold text-slate-500 sm:text-sm">
              {stage.title}
            </p>

            {/* 3 Clean SVG Stars */}
            <div
              className="mt-3 flex items-center justify-center gap-2"
              aria-label={`${finalResult.stars} trên 3 sao`}
            >
              {[0, 1, 2].map((idx) => {
                const earned = idx < (finalResult.stars || 0);
                return (
                  <Star
                    key={idx}
                    className={`h-9 w-9 ${
                      earned
                        ? 'fill-amber-400 text-amber-500'
                        : 'fill-slate-100 text-slate-300'
                    }`}
                    strokeWidth={2.2}
                  />
                );
              })}
            </div>

            {/* Score & Updated Royal Rank */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-2xl border-2 border-slate-100 bg-[#fffdf8] p-3 text-left">
              <div>
                <p className="text-[11px] font-bold text-slate-500">Điểm màn này</p>
                <p className="text-lg font-extrabold text-emerald-600 tabular-nums">
                  {finalResult.runScore.toLocaleString('vi-VN')} đ
                </p>
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-500">
                  Danh hiệu Hoàng Gia
                </p>
                <p className="inline-flex items-center gap-1 text-sm font-extrabold text-slate-900">
                  <Crown className="h-4 w-4 shrink-0 text-amber-500" strokeWidth={2.4} />
                  <span className="truncate">{finalResult.rank.titleVi}</span>
                </p>
                <p className="text-[11px] font-bold text-sky-700 tabular-nums">
                  Tổng: {finalResult.totalScore.toLocaleString('vi-VN')} đ · Hạng #
                  {finalResult.position}
                </p>
              </div>
            </div>

            {syncError && pendingSync && (
              <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs font-bold text-amber-900">
                <p>{syncError}</p>
                <button
                  type="button"
                  onClick={() =>
                    submitRunCompletion(
                      pendingSync.finalHearts,
                      pendingSync.isVictory,
                    )
                  }
                  className="mt-1.5 inline-flex h-8 cursor-pointer items-center rounded-lg border border-amber-500 bg-amber-400 px-3 text-xs font-extrabold text-slate-900"
                >
                  Lưu lại điểm
                </button>
              </div>
            )}

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  playClick();
                  if (onNextStage) {
                    onNextStage();
                  } else {
                    onExitToMap();
                  }
                }}
                className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-emerald-600 bg-emerald-500 px-4 text-sm font-extrabold text-white shadow-[0_4px_0_#059669] transition hover:bg-emerald-400 active:translate-y-[3px] active:shadow-none"
              >
                <Play className="h-4 w-4 shrink-0 fill-current" strokeWidth={2.3} />
                <span className="truncate">
                  {nextStageTitle
                    ? 'Chọn ải tiếp theo [Enter]'
                    : 'Về bản đồ chọn ải [Enter]'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleRetryStage}
                  className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-slate-200 bg-white px-3 text-xs font-extrabold text-slate-700 shadow-[0_3px_0_#cbd5e1] transition hover:bg-slate-50 active:translate-y-[2px] active:shadow-none sm:text-sm"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" strokeWidth={2.3} />
                  <span>Chơi lại</span>
                </button>

                <Link
                  href="/leaderboard"
                  onClick={() => playClick()}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border-2 border-amber-500 bg-amber-400 px-3 text-xs font-extrabold text-slate-900 shadow-[0_3px_0_#d97706] transition hover:bg-amber-300 active:translate-y-[2px] active:shadow-none sm:text-sm"
                >
                  <Trophy className="h-4 w-4 shrink-0" strokeWidth={2.3} />
                  <span>Bảng xếp hạng</span>
                </Link>
              </div>

              {nextStageTitle && (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    onExitToMap();
                  }}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1 pt-0.5 text-xs font-extrabold text-slate-500 hover:text-slate-800"
                >
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.4} />
                  <span>Về bản đồ chọn ải</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
