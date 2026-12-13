'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Crown,
  Play,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
  getAvatarSpriteUrl,
  getMonsterSpriteUrl,
  resolveRoyalRank,
} from '@/lib/constants';
import {
  camera,
  createStageWorld,
  renderStageWorld,
  startPlayerDeath,
  stepPlayerDeath,
  stepStageWorld,
  tapStageCanvasBlock,
  type StageWorldState,
} from '@/lib/platformer';
import {
  SOUND_MUTE_EVENT,
  isSoundMuted,
  playClick,
  playComboUp,
  playHurt,
  playMarioDeath,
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
  | 'dying'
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

interface FeedbackToastState {
  id: number;
  tone: 'correct' | 'combo' | 'step' | 'wrong';
  title: string;
  detail: string;
}

interface WordOrderHudState {
  chunks: string[];
  step: number;
}

const MAX_HEARTS = 5;

function PixelCornerRivets() {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 left-1 h-1.5 w-1.5 border border-[#451a03] bg-[#fbbf24]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 right-1 h-1.5 w-1.5 border border-[#451a03] bg-[#fbbf24]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1 left-1 h-1.5 w-1.5 border border-[#451a03] bg-[#fbbf24]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-1 bottom-1 h-1.5 w-1.5 border border-[#451a03] bg-[#fbbf24]"
      />
    </>
  );
}

function PixelHeartBadge({ alive }: { alive: boolean }) {
  return (
    <svg
      viewBox="0 0 11 10"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className="h-4 w-4.5 shrink-0 sm:h-4.5 sm:w-5"
    >
      {/* 16-bit dark pixel outline */}
      <rect x="1" y="0" width="3" height="1" fill="#120907" />
      <rect x="7" y="0" width="3" height="1" fill="#120907" />
      <rect x="0" y="1" width="1" height="3" fill="#120907" />
      <rect x="4" y="1" width="3" height="1" fill="#120907" />
      <rect x="10" y="1" width="1" height="3" fill="#120907" />
      <rect x="1" y="4" width="1" height="2" fill="#120907" />
      <rect x="9" y="4" width="1" height="2" fill="#120907" />
      <rect x="2" y="6" width="1" height="1" fill="#120907" />
      <rect x="8" y="6" width="1" height="1" fill="#120907" />
      <rect x="3" y="7" width="1" height="1" fill="#120907" />
      <rect x="7" y="7" width="1" height="1" fill="#120907" />
      <rect x="4" y="8" width="1" height="1" fill="#120907" />
      <rect x="6" y="8" width="1" height="1" fill="#120907" />
      <rect x="5" y="9" width="1" height="1" fill="#120907" />

      {/* Core heart fill */}
      <rect
        x="1"
        y="1"
        width="3"
        height="3"
        fill={alive ? '#e11d48' : '#273449'}
      />
      <rect
        x="7"
        y="1"
        width="3"
        height="3"
        fill={alive ? '#e11d48' : '#273449'}
      />
      <rect
        x="4"
        y="2"
        width="3"
        height="2"
        fill={alive ? '#e11d48' : '#273449'}
      />
      <rect
        x="2"
        y="4"
        width="7"
        height="2"
        fill={alive ? '#e11d48' : '#1e293b'}
      />
      <rect
        x="3"
        y="6"
        width="5"
        height="1"
        fill={alive ? '#be123c' : '#1e293b'}
      />
      <rect
        x="4"
        y="7"
        width="3"
        height="1"
        fill={alive ? '#be123c' : '#1e293b'}
      />
      <rect
        x="5"
        y="8"
        width="1"
        height="1"
        fill={alive ? '#9f1239' : '#0f172a'}
      />

      {/* Top-left 45° specular pixel highlight */}
      {alive ? (
        <>
          <rect x="1" y="1" width="2" height="1" fill="#fecdd3" />
          <rect x="1" y="2" width="1" height="1" fill="#fecdd3" />
        </>
      ) : (
        <rect x="1" y="1" width="2" height="1" fill="#475569" />
      )}
    </svg>
  );
}

function PixelCoinBadge({ pulse }: { pulse?: boolean }) {
  return (
    <svg
      viewBox="0 0 10 10"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className={`h-4 w-4 shrink-0 ${pulse ? '-translate-y-[1px]' : ''}`}
    >
      <rect x="2" y="0" width="6" height="1" fill="#1e0f07" />
      <rect x="1" y="1" width="1" height="1" fill="#1e0f07" />
      <rect x="8" y="1" width="1" height="1" fill="#1e0f07" />
      <rect x="0" y="2" width="1" height="6" fill="#1e0f07" />
      <rect x="9" y="2" width="1" height="6" fill="#1e0f07" />
      <rect x="1" y="8" width="1" height="1" fill="#1e0f07" />
      <rect x="8" y="8" width="1" height="1" fill="#1e0f07" />
      <rect x="2" y="9" width="6" height="1" fill="#1e0f07" />
      <rect x="2" y="1" width="6" height="8" fill="#fbbf24" />
      <rect x="1" y="2" width="8" height="6" fill="#fbbf24" />
      <rect x="2" y="1" width="3" height="1" fill="#fef9c3" />
      <rect x="1" y="2" width="2" height="2" fill="#fef9c3" />
      <rect x="4" y="3" width="2" height="4" fill="#b45309" />
      <rect x="7" y="3" width="1" height="5" fill="#d97706" />
    </svg>
  );
}

function PixelStarMedal({ earned }: { earned: boolean }) {
  return (
    <svg
      viewBox="0 0 15 15"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className={`h-10 w-10 shrink-0 ${earned ? '-translate-y-[1px]' : 'opacity-75'}`}
    >
      {/* Outer pixel star silhouette */}
      <rect x="6" y="0" width="3" height="2" fill="#1e0f07" />
      <rect x="5" y="2" width="5" height="2" fill="#1e0f07" />
      <rect x="0" y="4" width="15" height="3" fill="#1e0f07" />
      <rect x="2" y="7" width="11" height="2" fill="#1e0f07" />
      <rect x="3" y="9" width="9" height="2" fill="#1e0f07" />
      <rect x="2" y="11" width="4" height="2" fill="#1e0f07" />
      <rect x="9" y="11" width="4" height="2" fill="#1e0f07" />
      <rect x="1" y="13" width="3" height="2" fill="#1e0f07" />
      <rect x="11" y="13" width="3" height="2" fill="#1e0f07" />

      {/* Inner gold or stone fill */}
      <rect
        x="7"
        y="1"
        width="1"
        height="3"
        fill={earned ? '#fef08a' : '#334155'}
      />
      <rect
        x="6"
        y="3"
        width="3"
        height="2"
        fill={earned ? '#facc15' : '#334155'}
      />
      <rect
        x="1"
        y="5"
        width="13"
        height="1"
        fill={earned ? '#facc15' : '#273449'}
      />
      <rect
        x="3"
        y="6"
        width="9"
        height="2"
        fill={earned ? '#facc15' : '#1e293b'}
      />
      <rect
        x="4"
        y="8"
        width="7"
        height="2"
        fill={earned ? '#eab308' : '#1e293b'}
      />
      <rect
        x="3"
        y="10"
        width="3"
        height="2"
        fill={earned ? '#eab308' : '#1e293b'}
      />
      <rect
        x="9"
        y="10"
        width="3"
        height="2"
        fill={earned ? '#ca8a04' : '#0f172a'}
      />
      <rect
        x="2"
        y="12"
        width="2"
        height="2"
        fill={earned ? '#ca8a04' : '#0f172a'}
      />
      <rect
        x="11"
        y="12"
        width="2"
        height="2"
        fill={earned ? '#a16207' : '#0f172a'}
      />

      {earned && (
        <>
          <rect x="2" y="5" width="4" height="1" fill="#fef9c3" />
          <rect x="6" y="3" width="1" height="2" fill="#fef9c3" />
        </>
      )}
    </svg>
  );
}

function PixelBrokenHeartCrest() {
  return (
    <svg
      viewBox="0 0 13 11"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className="h-5 w-6 shrink-0"
    >
      {/* Left half outline + fill */}
      <rect x="1" y="0" width="3" height="1" fill="#120907" />
      <rect x="0" y="1" width="1" height="3" fill="#120907" />
      <rect x="4" y="1" width="2" height="1" fill="#120907" />
      <rect x="1" y="4" width="1" height="2" fill="#120907" />
      <rect x="2" y="6" width="1" height="1" fill="#120907" />
      <rect x="3" y="7" width="1" height="1" fill="#120907" />
      <rect x="4" y="8" width="1" height="2" fill="#120907" />
      <rect x="1" y="1" width="3" height="3" fill="#e11d48" />
      <rect x="4" y="2" width="1" height="2" fill="#be123c" />
      <rect x="2" y="4" width="3" height="2" fill="#e11d48" />
      <rect x="3" y="6" width="2" height="1" fill="#be123c" />
      <rect x="4" y="7" width="1" height="1" fill="#9f1239" />
      <rect x="1" y="1" width="2" height="1" fill="#fecdd3" />
      <rect x="1" y="2" width="1" height="1" fill="#fecdd3" />

      {/* Right half shifted 1px down/right for split crack */}
      <rect x="9" y="1" width="3" height="1" fill="#120907" />
      <rect x="7" y="2" width="2" height="1" fill="#120907" />
      <rect x="12" y="2" width="1" height="3" fill="#120907" />
      <rect x="11" y="5" width="1" height="2" fill="#120907" />
      <rect x="10" y="7" width="1" height="1" fill="#120907" />
      <rect x="9" y="8" width="1" height="1" fill="#120907" />
      <rect x="8" y="9" width="1" height="1" fill="#120907" />
      <rect x="7" y="10" width="1" height="1" fill="#120907" />
      <rect x="9" y="2" width="3" height="3" fill="#be123c" />
      <rect x="8" y="3" width="1" height="2" fill="#9f1239" />
      <rect x="7" y="5" width="4" height="2" fill="#be123c" />
      <rect x="7" y="7" width="3" height="1" fill="#9f1239" />
      <rect x="7" y="8" width="2" height="1" fill="#881337" />
      <rect x="7" y="9" width="1" height="1" fill="#881337" />
    </svg>
  );
}

function PixelGoalFlagIcon() {
  return (
    <svg
      viewBox="0 0 11 13"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className="h-4.5 w-4 shrink-0"
    >
      {/* Brass finial & pole */}
      <rect x="2" y="0" width="2" height="2" fill="#fbbf24" />
      <rect x="2" y="2" width="2" height="9" fill="#cbd5e1" />
      <rect x="3" y="2" width="1" height="9" fill="#64748b" />
      {/* Pennant */}
      <rect x="4" y="2" width="6" height="4" fill="#ef4444" />
      <rect x="4" y="2" width="5" height="1" fill="#fca5a5" />
      <rect x="10" y="3" width="1" height="2" fill="#b91c1c" />
      <rect x="5" y="4" width="2" height="1" fill="#fde047" />
      {/* Stone base */}
      <rect x="0" y="11" width="6" height="2" fill="#475569" />
      <rect x="0" y="11" width="5" height="1" fill="#94a3b8" />
    </svg>
  );
}

function PixelRetryIcon() {
  return (
    <svg
      viewBox="0 0 11 11"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className="h-4 w-4 shrink-0"
    >
      <rect x="3" y="1" width="5" height="2" fill="currentColor" />
      <rect x="8" y="2" width="2" height="3" fill="currentColor" />
      <rect x="1" y="2" width="2" height="5" fill="currentColor" />
      <rect x="2" y="7" width="2" height="2" fill="currentColor" />
      <rect x="4" y="8" width="5" height="2" fill="currentColor" />
      {/* Arrowhead top-left */}
      <rect x="6" y="0" width="2" height="4" fill="currentColor" />
      <rect x="5" y="3" width="4" height="1" fill="currentColor" />
    </svg>
  );
}

function PixelMapSignIcon() {
  return (
    <svg
      viewBox="0 0 11 11"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className="h-4 w-4 shrink-0"
    >
      {/* Signpost pole */}
      <rect x="5" y="1" width="2" height="9" fill="currentColor" />
      {/* Wooden sign board pointing left */}
      <rect x="2" y="2" width="8" height="4" fill="currentColor" />
      <rect x="1" y="3" width="1" height="2" fill="currentColor" />
      <rect x="0" y="4" width="1" height="1" fill="currentColor" />
      {/* Base */}
      <rect x="3" y="9" width="6" height="1" fill="currentColor" />
    </svg>
  );
}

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
  const [coinsCollected, setCoinsCollected] = useState<number>(0);
  const [scorePulse, setScorePulse] = useState<boolean>(false);
  const [combo, setCombo] = useState<number>(0);
  const [activeBayIndex, setActiveBayIndex] = useState<number>(0);
  const [clearedBaysCount, setClearedBaysCount] = useState<number>(0);
  const [activeBayIsBoss, setActiveBayIsBoss] = useState<boolean>(false);
  const [activeBayCompleted, setActiveBayCompleted] = useState<boolean>(false);
  const [wordOrderHud, setWordOrderHud] = useState<WordOrderHudState | null>(
    null,
  );
  const [feedbackToast, setFeedbackToast] =
    useState<FeedbackToastState | null>(null);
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
  const coinsRef = useRef<number>(0);
  const comboRef = useRef<number>(0);
  const maxComboRef = useRef<number>(0);
  const goalHandledRef = useRef<boolean>(false);
  const deathSubmittedRef = useRef(false);
  const answersMapRef = useRef<Map<string, BattleAnswerSubmission>>(new Map());
  const scorePulseTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const feedbackSeqRef = useRef<number>(0);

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

  const triggerScorePulse = useCallback(() => {
    setScorePulse(true);
    if (scorePulseTimerRef.current !== null) {
      window.clearTimeout(scorePulseTimerRef.current);
    }
    scorePulseTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setScorePulse(false);
    }, 260);
  }, []);

  const triggerFeedbackToast = useCallback(
    (
      tone: FeedbackToastState['tone'],
      title: string,
      detail: string,
    ) => {
      feedbackSeqRef.current += 1;
      setFeedbackToast({
        id: feedbackSeqRef.current,
        tone,
        title,
        detail,
      });
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      feedbackTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setFeedbackToast(null);
      }, 1700);
    },
    [],
  );

  const syncBayHud = useCallback(
    (world: StageWorldState | null, bayIdx: number) => {
      if (!world || world.bays.length === 0) {
        setActiveBayIsBoss(false);
        setActiveBayCompleted(false);
        setWordOrderHud(null);
        return;
      }
      const clampedIdx = Math.max(
        0,
        Math.min(world.bays.length - 1, bayIdx),
      );
      const bay = world.bays[clampedIdx];
      setActiveBayIsBoss(Boolean(bay?.monster?.isBoss));
      setActiveBayCompleted(Boolean(bay?.completed));
      if (bay && bay.question.questionType === 'word_order') {
        setWordOrderHud({
          chunks: bay.wordOrderChunks,
          step: bay.wordOrderStep,
        });
      } else {
        setWordOrderHud(null);
      }
    },
    [],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      battleAbortRef.current?.abort();
      aiAbortRef.current?.abort();
      if (scorePulseTimerRef.current !== null) {
        window.clearTimeout(scorePulseTimerRef.current);
      }
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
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
      world.hideCanvasQuestionSign = true;

      worldRef.current = world;
      questionsRef.current = loadedQuestions;
      currentQuestionRef.current = loadedQuestions[0] ?? null;
      activeBayIndexRef.current = 0;
      clearedBaysCountRef.current = 0;

      heartsRef.current = MAX_HEARTS;
      scoreRef.current = 0;
      coinsRef.current = 0;
      comboRef.current = 0;
      maxComboRef.current = 0;
      goalHandledRef.current = false;
      deathSubmittedRef.current = false;
      answersMapRef.current = new Map();

      setHearts(MAX_HEARTS);
      setScore(0);
      setCoinsCollected(0);
      setScorePulse(false);
      setCombo(0);
      setActiveBayIndex(0);
      setClearedBaysCount(0);
      setFeedbackToast(null);
      syncBayHud(world, 0);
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
      syncBayHud,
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
    if (runStatusRef.current !== 'playing' || isModalOpenRef.current) return;
    const q =
      currentQuestionRef.current ??
      questionsRef.current[activeBayIndexRef.current] ??
      null;
    if (!q) return;
    playClick();
    speakEnglish(q.ttsText || q.prompt);
  }, []);

  const handleAskTeacherAi = useCallback(async () => {
    if (runStatusRef.current !== 'playing' || isModalOpenRef.current) return;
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
        return;
      }

      if (!e.repeat) {
        const digitSlotMap: Record<string, number> = {
          Digit1: 0,
          Digit2: 1,
          Digit3: 2,
          Digit4: 3,
          Digit5: 4,
          Digit6: 5,
          Numpad1: 0,
          Numpad2: 1,
          Numpad3: 2,
          Numpad4: 3,
          Numpad5: 4,
          Numpad6: 5,
        };
        const altLetterMap: Record<string, number> = {
          KeyA: 0,
          KeyB: 1,
          KeyC: 2,
          KeyD: 3,
        };
        const slotIdx =
          digitSlotMap[e.code] ??
          (['1', '2', '3', '4', '5', '6'].includes(e.key)
            ? Number(e.key) - 1
            : e.altKey
              ? altLetterMap[e.code]
              : undefined);

        if (slotIdx !== undefined && worldRef.current) {
          const activeBay = worldRef.current.bays.find((b) => !b.completed);
          const targetBlock = activeBay?.blocks[slotIdx];
          if (targetBlock && targetBlock.state === 'active') {
            e.preventDefault();
            worldRef.current.autoBonkBlockId = targetBlock.id;
            playClick();
          }
        }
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

        if (runStatusRef.current === 'dying' && !isModalOpenRef.current) {
          // logicalW/H are CSS pixels, independent of the backing canvas's device pixel ratio.
          const view = camera(world, logicalW, logicalH);
          const done = stepPlayerDeath(world, dtSec, view.y + logicalH + 96);
          if (done && mountedRef.current && !deathSubmittedRef.current) {
            deathSubmittedRef.current = true;
            submitRunCompletionRef.current(0, false);
          }
        } else if (canStep) {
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
            syncBayHud(world, stepEvents.activeBayIndex);
          }

          if (stepEvents.clearedBaysCount !== clearedBaysCountRef.current) {
            clearedBaysCountRef.current = stepEvents.clearedBaysCount;
            setClearedBaysCount(stepEvents.clearedBaysCount);
          }

          if (stepEvents.coinsCollectedDelta > 0) {
            coinsRef.current += stepEvents.coinsCollectedDelta;
            scoreRef.current += stepEvents.coinsCollectedDelta * 10;
            setCoinsCollected(coinsRef.current);
            setScore(scoreRef.current);
            triggerScorePulse();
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
              const earnedPts = basePts + comboBonus;
              scoreRef.current += earnedPts;

              setCombo(comboRef.current);
              setScore(scoreRef.current);
              triggerScorePulse();
              syncBayHud(world, activeBayIndexRef.current);

              playSwordHit();
              if (ev.firstTryCorrect && comboRef.current >= 2) {
                playComboUp();
                triggerFeedbackToast(
                  'combo',
                  `COMBO x${comboRef.current}! +${earnedPts} đ`,
                  'Chính xác! Cổng ải đã mở!',
                );
              } else {
                triggerFeedbackToast(
                  'correct',
                  `CHÍNH XÁC! +${earnedPts} đ`,
                  'Cổng thành phía trước đã mở!',
                );
              }

              answersMapRef.current.set(ev.question.id, {
                questionId: ev.question.id,
                answer: ev.question.correctAnswer,
              });

              dismissHintBubble();
            } else if (ev.isCorrect && !ev.bayCompleted) {
              playClick();
              syncBayHud(world, activeBayIndexRef.current);
              triggerFeedbackToast(
                'step',
                'GHÉP ĐÚNG TỪ!',
                ev.submittedAnswer
                  ? `Đã khớp "${ev.submittedAnswer}" — đội tiếp từ kế!`
                  : 'Tiếp tục đội mảnh từ tiếp theo!',
              );
            } else if (!ev.isCorrect) {
              const newHearts = Math.max(0, heartsRef.current - 1);
              heartsRef.current = newHearts;
              comboRef.current = 0;

              setHearts(newHearts);
              setCombo(0);
              syncBayHud(world, activeBayIndexRef.current);
              triggerFeedbackToast(
                'wrong',
                'CHƯA ĐÚNG! -1 TIM',
                newHearts <= 0
                  ? 'Em đã hết tim!'
                  : ev.submittedAnswer
                    ? `"${ev.submittedAnswer}" chưa khớp câu hỏi`
                    : 'Xem gợi ý của Cô Giáo bên dưới nhé!',
              );

              if (newHearts <= 0) {
                clearMovementInputs();
                dismissHintBubble();
                stopSpeaking();
                startPlayerDeath(world);
                playMarioDeath();
                deathSubmittedRef.current = false;
                runStatusRef.current = 'dying';
                setRunStatus('dying');
                break;
              } else {
                playHurt();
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
  }, [
    clearMovementInputs,
    dismissHintBubble,
    syncBayHud,
    triggerFeedbackToast,
    triggerScorePulse,
  ]);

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
  const activeQuestion =
    questions[Math.min(Math.max(0, activeBayIndex), Math.max(0, questions.length - 1))] ??
    null;

  const questionModeLabel =
    activeQuestion?.questionType === 'word_order'
      ? `GHÉP CÂU (1 → ${wordOrderHud?.chunks.length || 4})`
      : activeQuestion?.questionType === 'fill_blank'
        ? 'ĐIỀN TỪ ĐÚNG'
        : 'CHỌN ĐÁP ÁN A-D';

  const wordOrderLine =
    activeQuestion?.questionType === 'word_order' &&
    wordOrderHud &&
    wordOrderHud.chunks.length > 0
      ? wordOrderHud.chunks
          .map((chunk, idx) => (idx < wordOrderHud.step ? chunk : '___'))
          .join(' ')
      : null;

  const accuracyPercent = finalResult
    ? Math.round(
        (finalResult.correctCount / Math.max(1, finalResult.totalQuestions)) *
          100,
      )
    : 0;

  return (
    <div
      ref={containerRef}
      className="relative h-dvh w-screen overflow-hidden bg-[#bae6fd] select-none"
    >
      {/* Full-screen 100vw x 100dvh Continuous 2D Pixel Platformer Canvas */}
      <canvas
        ref={canvasRef}
        onClick={handleCanvasTap}
        aria-label={`Màn chơi ${stage.title}`}
        className="pixel-art block h-full w-full cursor-pointer"
        style={{ imageRendering: 'pixelated' }}
      />

      {/* 16-bit Pixel Arcade Top HUD Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-nowrap items-center justify-between gap-1.5 px-2 pt-2 sm:gap-2 sm:px-3 sm:pt-2.5 [@media(max-height:520px)]:pt-1">
        {/* Left Cluster: Back to Map + 5 Pixel Hearts + Animated Coin/Score + Combo Streak */}
        <div className="pointer-events-auto flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              if (runStatusRef.current === 'dying') worldRef.current = null;
              playClick();
              onExitToMap();
            }}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 border-2 border-[#1e0f07] bg-[#4a2511] px-2.5 text-xs font-extrabold whitespace-nowrap text-[#fef3c7] shadow-[inset_2px_2px_0_#7c4322,inset_-2px_-2px_0_#2b1408,0_4px_0_#1e0f07] hover:bg-[#5c2f16] active:translate-y-[2px] active:shadow-[inset_2px_2px_0_#7c4322,0_2px_0_#1e0f07] sm:px-3 sm:text-sm [@media(max-height:520px)]:h-8"
          >
            <ArrowLeft className="h-4 w-4 shrink-0 text-[#fbbf24]" strokeWidth={2.6} />
            <span className="hidden sm:inline">Chọn ải</span>
          </button>

          {/* 5 Crisp Pixel Heart Badges */}
          <div
            className="flex h-10 shrink-0 items-center gap-1 border-2 border-[#1e0f07] bg-[#1a1310] px-2.5 whitespace-nowrap shadow-[inset_2px_2px_0_#3f2e26,inset_-2px_-2px_0_#090605,0_4px_0_#1e0f07] [@media(max-height:520px)]:h-8"
            aria-label={`${hearts} trên ${MAX_HEARTS} tim`}
          >
            {Array.from({ length: MAX_HEARTS }, (_, i) => (
              <PixelHeartBadge key={i} alive={i < hearts} />
            ))}
          </div>

          {/* Animated Coin & Score Counter Plaque */}
          <div
            className={`flex h-10 shrink-0 items-center gap-2 border-2 px-2.5 whitespace-nowrap shadow-[0_4px_0_#1e0f07] [@media(max-height:520px)]:h-8 ${
              scorePulse
                ? '-translate-y-[1px] border-[#fbbf24] bg-[#3b2506] text-[#fef08a] shadow-[inset_2px_2px_0_#fde68a,inset_-2px_-2px_0_#78350f,0_4px_0_#1e0f07]'
                : 'border-[#1e0f07] bg-[#1e293b] text-[#fef3c7] shadow-[inset_2px_2px_0_#475569,inset_-2px_-2px_0_#0f172a,0_4px_0_#1e0f07]'
            }`}
          >
            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#fbbf24] tabular-nums">
              <PixelCoinBadge pulse={scorePulse} />
              <span>{coinsCollected}</span>
            </span>
            <span aria-hidden="true" className="h-4 w-[2px] bg-[#475569]" />
            <span className="text-xs font-extrabold whitespace-nowrap tabular-nums sm:text-sm">
              {score.toLocaleString('vi-VN')} đ
            </span>
          </div>

          {/* Fiery 16-bit Combo Streak Badge */}
          {combo >= 2 && (
            <div className="inline-flex h-10 shrink-0 items-center gap-1 border-2 border-[#1e0f07] bg-[#f59e0b] px-2.5 text-xs font-extrabold whitespace-nowrap text-[#1c1008] shadow-[inset_2px_2px_0_#fef08a,inset_-2px_-2px_0_#b45309,0_4px_0_#1e0f07] [@media(max-height:520px)]:h-8">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#7c2d12]" strokeWidth={2.6} />
              <span>COMBO x{combo}</span>
            </div>
          )}
        </div>

        {/* Center Cluster: Stage Wave Pips (1/5) */}
        {questions.length > 0 && (
          <div className="pointer-events-none flex h-10 shrink-0 items-center gap-2 border-2 border-[#1e0f07] bg-[#1e293b] px-2.5 whitespace-nowrap text-[#fef3c7] shadow-[inset_2px_2px_0_#475569,inset_-2px_-2px_0_#0f172a,0_4px_0_#1e0f07] sm:px-3 [@media(max-height:520px)]:h-8">
            <span className="text-xs font-extrabold tracking-wide whitespace-nowrap text-[#fde68a] tabular-nums">
              <span className="hidden sm:inline">Ải </span>
              {displayQuestionNum}/{totalQuestions}
            </span>
            <div
              className="hidden items-center gap-1 lg:flex"
              aria-label={`Tiến độ ải ${displayQuestionNum} trên ${totalQuestions}`}
            >
              {questions.map((q, idx) => {
                const isDone = idx < clearedBaysCount;
                const isCurrent = idx === activeBayIndex && !isDone;
                return (
                  <span
                    key={q.id}
                    style={
                      isCurrent
                        ? { animationTimingFunction: 'steps(2, end)' }
                        : undefined
                    }
                    className={`h-3 border border-[#090d16] ${
                      isDone
                        ? 'w-3 bg-[#10b981] shadow-[inset_1px_1px_0_#a7f3d0]'
                        : isCurrent
                          ? 'w-4 animate-pulse border-[#fef08a] bg-[#fbbf24] shadow-[inset_1px_1px_0_#ffffff] motion-reduce:animate-none'
                          : 'w-3 bg-[#0f172a] shadow-[inset_1px_1px_0_#1e293b]'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Right Cluster: Tactile Arcade Speak TTS [R] + Sound Mute Buttons */}
        <div className="pointer-events-auto flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            disabled={runStatus !== 'playing' || isModalOpen}
            onClick={(e) => {
              e.currentTarget.blur();
              handleSpeakCurrentQuestion();
            }}
            aria-label="Nghe đọc câu hỏi tiếng Anh (Phím R)"
            title="Nghe đọc câu hỏi tiếng Anh (Phím R)"
            className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 border-2 border-[#1e0f07] bg-[#fef3c7] px-2.5 text-xs font-extrabold whitespace-nowrap text-[#1c130c] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d97706,0_4px_0_#1e0f07] hover:bg-[#fde68a] active:translate-y-[2px] active:shadow-[inset_2px_2px_0_#ffffff,0_2px_0_#1e0f07] sm:px-3 sm:text-sm [@media(max-height:520px)]:h-8"
          >
            <Volume2 className="h-4 w-4 shrink-0 text-[#047857]" strokeWidth={2.5} />
            <span className="hidden lg:inline">Nghe đọc</span>
            <kbd className="border border-[#1e0f07] bg-[#4a2511] px-1.5 py-0.5 text-[10px] leading-none font-extrabold text-[#fef3c7]">
              R
            </kbd>
          </button>

          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center border-2 border-[#1e0f07] bg-[#fef3c7] text-[#1c130c] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d97706,0_4px_0_#1e0f07] hover:bg-[#fde68a] active:translate-y-[2px] active:shadow-[inset_2px_2px_0_#ffffff,0_2px_0_#1e0f07] [@media(max-height:520px)]:h-8 [@media(max-height:520px)]:w-8"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-[#dc2626]" strokeWidth={2.5} />
            ) : (
              <Volume2 className="h-4 w-4 text-[#0369a1]" strokeWidth={2.5} />
            )}
          </button>
        </div>
      </header>

      {/* Compact 16-bit Carved Wood & Royal Parchment Floating Sky Question Sign */}
      {runStatus === 'playing' && activeQuestion && !activeBayCompleted && (
        <section
          aria-label="Bảng câu hỏi trên bầu trời"
          className="pointer-events-none fixed top-[max(82px,min(24dvh,calc(100dvh-520px)))] left-1/2 z-20 w-[min(95vw,45rem)] -translate-x-1/2 [@media(max-height:520px)]:top-[48px]"
        >
          <div className="relative border-[3px] border-[#1e0f07] bg-[#4a2511] p-1 shadow-[inset_2px_2px_0_#7c4322,inset_-2px_-2px_0_#291307,0_5px_0_#1e0f07] sm:p-1.5 [@media(max-height:520px)]:p-0.5">
            <PixelCornerRivets />

            <div className="border-2 border-[#b45309] bg-[#fff8e7] px-2.5 py-1.5 shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#fde68a] sm:px-3.5 sm:py-2 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-1">
              {/* Header caption row: Câu X/N + Mode Chip + Boss / Stage tag */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="border border-[#1e0f07] bg-[#f59e0b] px-2 py-0.5 text-[11px] leading-tight font-extrabold text-[#1c1008] shadow-[inset_1px_1px_0_#fef08a] tabular-nums">
                    CÂU {displayQuestionNum}/{totalQuestions}
                  </span>
                  <span className="border border-[#b45309] bg-[#fef3c7] px-2 py-0.5 text-[11px] leading-tight font-extrabold text-[#78350f]">
                    {questionModeLabel}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {activeBayIsBoss ? (
                    <span className="border border-[#1e0f07] bg-[#dc2626] px-2 py-0.5 text-[11px] leading-tight font-extrabold text-[#fffbeb] shadow-[inset_1px_1px_0_#fca5a5]">
                      ★ TRÙM CUỐI
                    </span>
                  ) : (
                    <span className="hidden text-[11px] font-bold text-[#78350f] sm:inline">
                      {stage.title}
                    </span>
                  )}
                </div>
              </div>

              {/* Ultra-readable English/Vietnamese Question Prompt */}
              <p className="mt-1 line-clamp-2 text-sm leading-snug font-extrabold text-[#1c130c] sm:text-base md:text-[17px] [@media(max-height:520px)]:mt-0.5 [@media(max-height:520px)]:text-xs">
                {activeQuestion.prompt}
              </p>

              {/* Word-Order Progress Strip */}
              {wordOrderLine && (
                <div className="mt-1 border border-[#047857] bg-[#ecfdf5] px-2 py-0.5 text-xs leading-snug font-extrabold text-[#065f46]">
                  Đã ghép: <span className="tracking-wide">{wordOrderLine}</span>
                </div>
              )}

              {/* Subtle Arcade Keycap Hints Strip */}
              <div className="mt-1.5 hidden flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-[#e5c07b] pt-1 text-[11px] leading-snug font-bold text-[#5c3a1e] sm:flex [@media(max-height:520px)]:hidden">
                <span className="inline-flex items-center gap-1">
                  <kbd className="border border-[#78350f] bg-[#fef3c7] px-1 text-[10px] font-extrabold text-[#291307] shadow-[0_1px_0_#78350f]">
                    ← →
                  </kbd>
                  <span>Di chuyển</span>
                </span>
                <span aria-hidden="true" className="text-[#b45309]">
                  ·
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="border border-[#78350f] bg-[#fef3c7] px-1 text-[10px] font-extrabold text-[#291307] shadow-[0_1px_0_#78350f]">
                    SPACE / ↑
                  </kbd>
                  <span>Nhảy đội đáp án</span>
                </span>
                <span aria-hidden="true" className="text-[#b45309]">
                  ·
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="border border-[#78350f] bg-[#fef3c7] px-1 text-[10px] font-extrabold text-[#291307] shadow-[0_1px_0_#78350f]">
                    1-4 / A-D
                  </kbd>
                  <span>hoặc chạm ô</span>
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Non-Blocking 16-bit Arcade Feedback Toast */}
      {feedbackToast && (runStatus === 'playing' || runStatus === 'dying') && (
        <div
          key={feedbackToast.id}
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed top-[62px] right-2.5 z-20 max-w-[min(88vw,19rem)] border-[3px] border-[#1e0f07] px-3 py-1.5 shadow-[0_4px_0_#1e0f07] sm:right-3.5 [@media(max-height:520px)]:top-[46px] ${
            feedbackToast.tone === 'wrong'
              ? 'bg-[#dc2626] text-[#fffbeb] shadow-[inset_2px_2px_0_#fca5a5,inset_-2px_-2px_0_#991b1b,0_4px_0_#1e0f07]'
              : feedbackToast.tone === 'combo'
                ? 'bg-[#f59e0b] text-[#1c1008] shadow-[inset_2px_2px_0_#fef08a,inset_-2px_-2px_0_#b45309,0_4px_0_#1e0f07]'
                : 'bg-[#059669] text-[#ecfdf5] shadow-[inset_2px_2px_0_#6ee7b7,inset_-2px_-2px_0_#065f46,0_4px_0_#1e0f07]'
          }`}
        >
          <p className="text-xs leading-tight font-extrabold tracking-wide uppercase">
            {feedbackToast.title}
          </p>
          <p className="mt-0.5 text-[11px] leading-snug font-bold opacity-95">
            {feedbackToast.detail}
          </p>
        </div>
      )}

      {/* Non-Blocking Teacher NPC Hint Bar Anchored in Bottom Earthen Band */}
      {hintBubble && runStatus === 'playing' && (
        <aside
          aria-live="polite"
          className="fixed bottom-[5.25rem] left-1/2 z-30 w-[min(94vw,36rem)] -translate-x-1/2 md:bottom-2.5"
        >
          <div className="relative border-[3px] border-[#1e0f07] bg-[#3b1f0e] p-1 shadow-[inset_2px_2px_0_#6b3a1e,inset_-2px_-2px_0_#1e0f07,0_5px_0_#1e0f07]">
            <PixelCornerRivets />

            <div className="flex items-start gap-2.5 border-2 border-[#d97706] bg-[#fffbeb] p-2.5 shadow-[inset_2px_2px_0_#ffffff]">
              {/* Crisp 16-bit Pixel Portrait Frame */}
              <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden border-2 border-[#1e0f07] bg-[#fef3c7] p-0.5 shadow-[inset_2px_2px_0_#ffffff,0_2px_0_#92400e]">
                <img
                  src={teacherSrc}
                  onError={() => {
                    if (!teacherImgFailed) setTeacherImgFailed(true);
                  }}
                  alt={npcName}
                  style={{ imageRendering: 'pixelated' }}
                  className="pixel-art h-full w-full object-contain"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="border border-[#1e0f07] bg-[#4a2511] px-2 py-0.5 text-[11px] leading-tight font-extrabold text-[#fde68a]">
                      {hintBubble.isAi ? 'CÔ GIÁO AI GIẢI THÍCH' : npcName}
                    </span>
                    {hintBubble.wrongAnswer && (
                      <span className="border border-[#dc2626] bg-[#fef2f2] px-1.5 py-0.5 text-[11px] leading-tight font-bold text-[#991b1b]">
                        Chưa khớp: {hintBubble.wrongAnswer}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      dismissHintBubble();
                    }}
                    aria-label="Đóng gợi ý"
                    className="inline-flex h-6 w-6 cursor-pointer items-center justify-center border-2 border-[#1e0f07] bg-[#fef3c7] text-[#1c130c] shadow-[0_2px_0_#1e0f07] hover:bg-[#fde68a] active:translate-y-[1px] active:shadow-none"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2.7} />
                  </button>
                </div>

                <p className="mt-1 text-xs leading-relaxed font-bold text-[#1c130c] sm:text-[13px]">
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
                    className="mt-2 inline-flex h-7 cursor-pointer items-center gap-1.5 border-2 border-[#1e0f07] bg-[#fbbf24] px-2.5 text-[11px] font-extrabold text-[#1c1008] shadow-[inset_1px_1px_0_#fef9c3,0_2px_0_#1e0f07] hover:bg-[#f59e0b] active:translate-y-[1px] active:shadow-none disabled:opacity-60"
                  >
                    <Sparkles className="h-3 w-3 shrink-0" strokeWidth={2.5} />
                    <span>
                      {hintBubble.loadingAi
                        ? 'Cô Giáo AI đang giải thích...'
                        : 'Hỏi Cô Giáo AI [H]'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* Retro Handheld Mobile/Tablet Touch Controls (md:hidden) */}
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

      {/* 16-bit RPG Loading Overlay */}
      {runStatus === 'loading' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0f172a]/70 px-4">
          <div className="relative border-4 border-[#1e0f07] bg-[#4a2511] p-1.5 shadow-[0_8px_0_#090d16]">
            <PixelCornerRivets />
            <div className="border-2 border-[#d97706] bg-[#fff8e7] px-6 py-4 text-center shadow-[inset_2px_2px_0_#ffffff]">
              <p className="text-xs font-extrabold tracking-wider text-[#b45309] uppercase">
                {stage.title}
              </p>
              <p className="mt-1 text-sm font-extrabold text-[#1c130c]">
                Đang mở cổng ải Vương Quốc...
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 16-bit RPG Load Error Modal */}
      {runStatus === 'error' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0f172a]/75 px-4">
          <div className="relative w-full max-w-sm border-4 border-[#1e0f07] bg-[#4a2511] p-1.5 shadow-[0_8px_0_#090d16]">
            <PixelCornerRivets />
            <div className="border-2 border-[#dc2626] bg-[#fff8e7] p-5 text-center shadow-[inset_2px_2px_0_#ffffff]">
              <span className="inline-block border-2 border-[#1e0f07] bg-[#dc2626] px-2.5 py-0.5 text-xs font-extrabold text-[#fffbeb]">
                LỖI KẾT NỐI ẢI
              </span>
              <h2 className="mt-2.5 text-lg font-extrabold text-[#1c130c]">
                Chưa tải được màn chơi
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed font-bold text-[#5c3a1e] sm:text-sm">
                {loadError}
              </p>
              <div className="mt-5 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={loadStageQuestions}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 border-2 border-[#1e0f07] bg-[#10b981] px-4 text-xs font-extrabold text-[#052e16] shadow-[inset_2px_2px_0_#a7f3d0,inset_-2px_-2px_0_#047857,0_4px_0_#1e0f07] hover:bg-[#34d399] active:translate-y-[2px] active:shadow-[0_2px_0_#1e0f07] sm:text-sm"
                >
                  <PixelRetryIcon />
                  <span>Thử lại</span>
                </button>
                <button
                  type="button"
                  onClick={onExitToMap}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 border-2 border-[#1e0f07] bg-[#fef3c7] px-4 text-xs font-extrabold text-[#1c130c] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d97706,0_4px_0_#1e0f07] hover:bg-[#fde68a] active:translate-y-[2px] active:shadow-[0_2px_0_#1e0f07] sm:text-sm"
                >
                  <PixelMapSignIcon />
                  <span>Bản Đồ</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 16-bit RPG Submitting Result Overlay */}
      {runStatus === 'submitting_result' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0f172a]/70 px-4">
          <div className="relative border-4 border-[#1e0f07] bg-[#4a2511] p-1.5 shadow-[0_8px_0_#090d16]">
            <PixelCornerRivets />
            <div className="border-2 border-[#fbbf24] bg-[#fff8e7] px-6 py-4 text-center shadow-[inset_2px_2px_0_#ffffff]">
              <p className="text-sm font-extrabold text-[#1c130c]">
                Đang khắc chiến công lên Bia Đá Vương Quốc...
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 16-bit RPG Battle Diorama Defeat Plaque */}
      {runStatus === 'defeat' &&
        (() => {
          const remainingGates = Math.max(0, totalQuestions - clearedBaysCount);
          const nearGoal = totalQuestions > 0 && remainingGates > 0 && remainingGates <= 2;
          const trackTotal = Math.max(1, Math.min(totalQuestions || 1, 16));
          const trackCleared =
            totalQuestions > 16
              ? Math.round((clearedBaysCount / totalQuestions) * 16)
              : Math.min(clearedBaysCount, trackTotal);
          const knightSprite =
            player.avatarUrl || getAvatarSpriteUrl(player.avatarId);
          const guardianSprite = getMonsterSpriteUrl(stage.monsterSprite);

          return (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0b101d]/80 p-3.5 sm:p-4">
              <div className="relative w-full max-w-[430px] border-4 border-[#180c06] bg-[#3b1d0e] p-1.5 shadow-[0_10px_0_#070a12]">
                <PixelCornerRivets />

                {/* Carved Dark-Oak Stage Banner + Depleted 5-Heart Row */}
                <div className="flex items-center justify-between gap-2 border-2 border-[#180c06] bg-[#231109] px-3 py-1.5 shadow-[inset_0_2px_0_#5c3118]">
                  <span className="truncate text-[11px] font-extrabold tracking-wider text-[#fde68a] uppercase sm:text-xs">
                    {stage.title}
                  </span>
                  <div
                    className="flex shrink-0 items-center gap-0.5"
                    aria-label="Đã cạn 5 tim sinh mệnh"
                  >
                    {Array.from({ length: MAX_HEARTS }).map((_, idx) => (
                      <PixelHeartBadge key={idx} alive={false} />
                    ))}
                  </div>
                </div>

                {/* Inner Parchment Plaque */}
                <div className="mt-1.5 border-2 border-[#180c06] bg-[#fff6df] p-3.5 shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d4b27a] sm:p-4">
                  {/* 16-bit Night-Stone Stage Diorama */}
                  <div className="border-2 border-[#180c06] bg-[#131b2e] px-3 pt-2.5 pb-2.5 text-[#fef3c7] shadow-[inset_0_2px_0_#090d16]">
                    <div className="flex items-end justify-between gap-2">
                      {/* Fallen Knight Plinth */}
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="relative flex h-13 w-13 shrink-0 items-center justify-center border-2 border-[#090d16] bg-[#1e293b] p-1 shadow-[inset_1px_1px_0_#334155]">
                          <img
                            src={knightSprite}
                            alt={player.displayName}
                            className="pixel-art h-10 w-10 -rotate-6 object-contain opacity-90"
                          />
                          <span className="absolute -top-2 -right-2">
                            <PixelBrokenHeartCrest />
                          </span>
                        </div>
                        <div className="min-w-0 text-left">
                          <p className="truncate text-xs font-extrabold text-[#f8fafc]">
                            {player.displayName}
                          </p>
                          <p className="font-pixel text-base leading-none text-[#fda4af]">
                            0 / {MAX_HEARTS} TIM
                          </p>
                        </div>
                      </div>

                      {/* Stage Guardian & Castle Flag */}
                      <div className="flex shrink-0 items-end gap-1.5">
                        <div className="text-right">
                          <p className="font-pixel text-lg leading-none text-[#fbbf24] tabular-nums">
                            {clearedBaysCount}/{totalQuestions}
                          </p>
                          <p className="text-[10px] font-extrabold tracking-wide text-[#94a3b8] uppercase">
                            Cổng ải
                          </p>
                        </div>
                        <div className="relative flex h-13 w-13 items-center justify-center border-2 border-[#090d16] bg-[#1e293b] p-1 shadow-[inset_1px_1px_0_#334155]">
                          <img
                            src={guardianSprite}
                            alt={stage.monsterName}
                            className="pixel-art h-10 w-10 object-contain"
                          />
                          <span className="absolute -top-2 -right-1.5">
                            <PixelGoalFlagIcon />
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Segmented 16-bit Pixel Checkpoint Track */}
                    <div
                      className="mt-2.5 flex items-center gap-1 border-t border-[#263248] pt-2"
                      aria-label={`Đã mở ${clearedBaysCount} trên ${totalQuestions} cổng`}
                    >
                      {Array.from({ length: trackTotal }).map((_, idx) => {
                        const isCleared = idx < trackCleared;
                        const isFallPoint = idx === trackCleared;
                        return (
                          <span
                            key={idx}
                            className={`h-2.5 flex-1 border border-[#070a12] ${
                              isCleared
                                ? 'bg-[#10b981] shadow-[inset_0_1px_0_#6ee7b7]'
                                : isFallPoint
                                  ? 'bg-[#ef4444] shadow-[inset_0_1px_0_#fca5a5]'
                                  : 'bg-[#263248]'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Punchy RPG Defeat Headline (Zero Generic AI Filler) */}
                  <div className="mt-3 text-left">
                    <h2 className="text-lg leading-snug font-extrabold text-[#1c1108] sm:text-xl">
                      {nearGoal
                        ? 'Ngã Ngựa Ngay Sát Cổng Thành!'
                        : clearedBaysCount === 0
                          ? 'Vấp Ngã Ngay Chốt Chặn Đầu!'
                          : 'Gục Ngã Giữa Đường Công Thành!'}
                    </h2>
                    <p className="mt-0.5 text-xs font-bold text-[#5c3a1e] sm:text-[13px]">
                      {nearGoal
                        ? `Chỉ còn đúng ${remainingGates} cổng cuối là vượt qua ${stage.monsterName}.`
                        : `Đã phá ${clearedBaysCount}/${totalQuestions} cổng phòng thủ của ${stage.monsterName}.`}
                    </p>
                  </div>

                  {/* Single Carved Loot Ledger Ribbon */}
                  <div className="mt-3 flex items-center justify-between gap-2 border-2 border-[#180c06] bg-[#f3dfc1] px-3 py-1.5 text-xs font-extrabold text-[#2b170a] shadow-[inset_1px_1px_0_#fffdf7]">
                    <span className="text-[#6b4220]">Chiến lợi phẩm</span>
                    <span className="inline-flex items-center gap-2 tabular-nums">
                      <span className="inline-flex items-center gap-1 text-[#92400e]">
                        <PixelCoinBadge />
                        <span>{coinsCollected} xu</span>
                      </span>
                      <span className="text-[#b48a54]">·</span>
                      <span className="text-[#065f46]">
                        {score.toLocaleString('vi-VN')} đ
                      </span>
                    </span>
                  </div>

                  {syncError && pendingSync && (
                    <div className="mt-3 border-2 border-[#b45309] bg-[#fef3c7] p-2.5 text-left text-xs font-bold text-[#78350f]">
                      <p>{syncError}</p>
                      <button
                        type="button"
                        onClick={() =>
                          submitRunCompletion(
                            pendingSync.finalHearts,
                            pendingSync.isVictory,
                          )
                        }
                        className="mt-2 inline-flex h-8 cursor-pointer items-center border-2 border-[#1e0f07] bg-[#fbbf24] px-3 text-xs font-extrabold text-[#1c1008] shadow-[0_2px_0_#1e0f07] active:translate-y-[1px] active:shadow-none"
                      >
                        Lưu lại điểm
                      </button>
                    </div>
                  )}

                  {/* Tactile 16-bit Arcade Buttons */}
                  <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={handleRetryStage}
                      className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 border-2 border-[#180c06] bg-[#10b981] px-4 text-sm font-extrabold text-[#052e16] shadow-[inset_2px_2px_0_#a7f3d0,inset_-2px_-2px_0_#047857,0_4px_0_#180c06] hover:bg-[#34d399] active:translate-y-[3px] active:shadow-[0_1px_0_#180c06]"
                    >
                      <PixelRetryIcon />
                      <span>Phục Chiến</span>
                      <kbd className="hidden border border-[#052e16]/50 bg-[#052e16]/15 px-1.5 py-0.5 font-pixel text-sm leading-none tracking-wider sm:inline-block">
                        ENTER
                      </kbd>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playClick();
                        onExitToMap();
                      }}
                      className="inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 border-2 border-[#180c06] bg-[#fef3c7] px-4 text-sm font-extrabold text-[#1c130c] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d97706,0_4px_0_#180c06] hover:bg-[#fde68a] active:translate-y-[3px] active:shadow-[0_1px_0_#180c06]"
                    >
                      <PixelMapSignIcon />
                      <span>Rút Về Bản Đồ</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* 16-bit RPG Quest Complete / Stage Clear Modal */}
      {runStatus === 'victory' && finalResult && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0f172a]/75 p-4">
          <div className="relative w-full max-w-md border-4 border-[#1e0f07] bg-[#4a2511] p-1.5 shadow-[0_8px_0_#090d16]">
            <PixelCornerRivets />

            <div className="border-2 border-[#fbbf24] bg-[#fff8e7] p-5 text-center shadow-[inset_2px_2px_0_#ffffff] sm:p-6">
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <span className="inline-flex items-center gap-1 border-2 border-[#1e0f07] bg-[#10b981] px-2.5 py-0.5 text-xs font-extrabold tracking-wide text-[#052e16] uppercase shadow-[inset_1px_1px_0_#a7f3d0]">
                  HOÀN THÀNH ẢI!
                </span>

                {finalResult.isNewRecord && (
                  <span className="inline-flex items-center gap-1 border-2 border-[#1e0f07] bg-[#fbbf24] px-2.5 py-0.5 text-xs font-extrabold text-[#1c1008] shadow-[inset_1px_1px_0_#fef9c3]">
                    <Sparkles className="h-3.5 w-3.5 text-[#92400e]" strokeWidth={2.6} />
                    <span>KỶ LỤC MỚI!</span>
                  </span>
                )}
              </div>

              <h2 className="mt-2 text-2xl font-extrabold text-[#1c130c]">
                Chiến Thắng Vẻ Vang!
              </h2>
              <p className="mt-0.5 text-xs font-bold text-[#78350f] sm:text-sm">
                {stage.title}
              </p>

              {/* 3 Crisp 16-bit Pixel Star Medals */}
              <div
                className="mx-auto mt-3 inline-flex items-center justify-center gap-3 border-2 border-[#1e0f07] bg-[#1e293b] px-5 py-2.5 shadow-[inset_2px_2px_0_#334155,inset_-2px_-2px_0_#090d16,0_3px_0_#1e0f07]"
                aria-label={`${finalResult.stars} trên 3 sao`}
              >
                {[0, 1, 2].map((idx) => (
                  <PixelStarMedal
                    key={idx}
                    earned={idx < (finalResult.stars || 0)}
                  />
                ))}
              </div>

              {/* 16-bit RPG Coin/Score, Accuracy & Royal Rank Tally Boxes */}
              <div className="mt-4 grid grid-cols-2 gap-2 text-left">
                <div className="border-2 border-[#1e0f07] bg-[#1e293b] p-2.5 text-[#fef3c7] shadow-[inset_2px_2px_0_#334155]">
                  <p className="text-[11px] font-bold text-[#94a3b8]">
                    Điểm & Xu thưởng
                  </p>
                  <p className="mt-0.5 text-lg font-extrabold text-[#34d399] tabular-nums">
                    {finalResult.runScore.toLocaleString('vi-VN')} đ
                  </p>
                  <p className="inline-flex items-center gap-1 text-[11px] font-bold text-[#fbbf24] tabular-nums">
                    <PixelCoinBadge />
                    <span>{coinsCollected} xu nhặt trong ải</span>
                  </p>
                </div>

                <div className="border-2 border-[#1e0f07] bg-[#1e293b] p-2.5 text-[#fef3c7] shadow-[inset_2px_2px_0_#334155]">
                  <p className="text-[11px] font-bold text-[#94a3b8]">
                    Độ chính xác
                  </p>
                  <p className="mt-0.5 text-lg font-extrabold text-[#fde68a] tabular-nums">
                    {accuracyPercent}%
                  </p>
                  <p className="text-[11px] font-bold text-[#cbd5e1] tabular-nums">
                    Đúng {finalResult.correctCount}/{finalResult.totalQuestions} câu
                  </p>
                </div>

                <div className="col-span-2 flex items-center justify-between gap-2 border-2 border-[#b45309] bg-[#fef3c7] px-3 py-2 text-[#1c130c] shadow-[inset_2px_2px_0_#ffffff]">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#78350f]">
                      Danh hiệu Hoàng Gia
                    </p>
                    <p className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#1c130c]">
                      <Crown className="h-4 w-4 shrink-0 text-[#d97706]" strokeWidth={2.5} />
                      <span className="truncate">{finalResult.rank.titleVi}</span>
                    </p>
                  </div>
                  <div className="text-right text-xs font-extrabold text-[#0369a1] tabular-nums">
                    <p>Tổng: {finalResult.totalScore.toLocaleString('vi-VN')} đ</p>
                    <p className="text-[11px] text-[#78350f]">
                      Hạng #{finalResult.position}
                    </p>
                  </div>
                </div>
              </div>

              {syncError && pendingSync && (
                <div className="mt-3 border-2 border-[#b45309] bg-[#fef3c7] p-2.5 text-xs font-bold text-[#78350f]">
                  <p>{syncError}</p>
                  <button
                    type="button"
                    onClick={() =>
                      submitRunCompletion(
                        pendingSync.finalHearts,
                        pendingSync.isVictory,
                      )
                    }
                    className="mt-2 inline-flex h-8 cursor-pointer items-center border-2 border-[#1e0f07] bg-[#fbbf24] px-3 text-xs font-extrabold text-[#1c1008] shadow-[0_2px_0_#1e0f07] active:translate-y-[1px] active:shadow-none"
                  >
                    Lưu lại điểm
                  </button>
                </div>
              )}

              {/* Tactile 16-bit Arcade Action Buttons */}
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
                  className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 border-2 border-[#1e0f07] bg-[#10b981] px-4 text-sm font-extrabold text-[#052e16] shadow-[inset_2px_2px_0_#a7f3d0,inset_-2px_-2px_0_#047857,0_4px_0_#1e0f07] hover:bg-[#34d399] active:translate-y-[3px] active:shadow-[0_1px_0_#1e0f07]"
                >
                  <Play className="h-4 w-4 shrink-0 fill-current" strokeWidth={2.4} />
                  <span className="truncate">
                    {nextStageTitle
                      ? `Ải Tiếp Theo: ${nextStageTitle}`
                      : 'Về Bản Đồ Vương Quốc'}
                  </span>
                  <kbd className="hidden shrink-0 border border-[#052e16]/50 bg-[#052e16]/15 px-1.5 py-0.5 font-pixel text-sm leading-none tracking-wider sm:inline-block">
                    ENTER
                  </kbd>
                </button>

                <div
                  className={`grid gap-2 ${
                    nextStageTitle ? 'grid-cols-3' : 'grid-cols-2'
                  }`}
                >
                  <button
                    type="button"
                    onClick={handleRetryStage}
                    className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 border-2 border-[#1e0f07] bg-[#fef3c7] px-2.5 text-xs font-extrabold text-[#1c130c] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d97706,0_3px_0_#1e0f07] hover:bg-[#fde68a] active:translate-y-[2px] active:shadow-[0_1px_0_#1e0f07] sm:text-sm"
                  >
                    <PixelRetryIcon />
                    <span>Chơi Lại</span>
                  </button>

                  {nextStageTitle && (
                    <button
                      type="button"
                      onClick={() => {
                        playClick();
                        onExitToMap();
                      }}
                      className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 border-2 border-[#1e0f07] bg-[#fef3c7] px-2.5 text-xs font-extrabold text-[#1c130c] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d97706,0_3px_0_#1e0f07] hover:bg-[#fde68a] active:translate-y-[2px] active:shadow-[0_1px_0_#1e0f07] sm:text-sm"
                    >
                      <PixelMapSignIcon />
                      <span>Bản Đồ</span>
                    </button>
                  )}

                  <Link
                    href="/leaderboard"
                    onClick={() => playClick()}
                    className="inline-flex h-10 items-center justify-center gap-1.5 border-2 border-[#1e0f07] bg-[#fbbf24] px-2.5 text-xs font-extrabold text-[#1c1008] shadow-[inset_2px_2px_0_#fef9c3,inset_-2px_-2px_0_#b45309,0_3px_0_#1e0f07] hover:bg-[#f59e0b] active:translate-y-[2px] active:shadow-[0_1px_0_#1e0f07] sm:text-sm"
                  >
                    <Trophy className="h-4 w-4 shrink-0" strokeWidth={2.4} />
                    <span className="truncate">Xếp Hạng</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
