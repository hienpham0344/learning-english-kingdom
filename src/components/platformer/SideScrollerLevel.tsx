'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Crown,
  Keyboard,
  Play,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
  getAvatarSpriteUrl,
  getMonsterSpriteUrl,
  resolveRoyalRank,
} from '@/lib/constants';
import {
  computeScore10,
  formatScore10,
  roundScore10,
  scoreBattleRun,
} from '@/lib/ranking';
import {
  camera,
  createStageWorld,
  renderStageWorld,
  startPlayerDeath,
  stepPlayerDeath,
  stepStageWorld,
  tapStageCanvasBlock,
  type StageStepEvents,
  type StageWorldState,
} from '@/lib/platformer';
import {
  isPlayerNearTypingPedestal,
  resolveTypingBay,
  tapStageTypingPedestal,
} from '@/lib/platformer/stage-world';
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
} from '@/lib/audio/sound-8bit';
import { speakEnglish, stopSpeaking } from '@/lib/audio/tts';
import { redactAnswers } from '@/lib/ai-studio/question-tools';
import { getTutorSourceBadge } from '@/lib/ai-studio/tutor-badge';
import { gameplayTutorAnswer, socraticResponseSchema } from '@/lib/ai-studio/npc-schemas';
import type { SocraticTutorRequest, SocraticTutorResponse } from '@/types/npc-tutor';
import { SocraticTutorCard } from './SocraticTutorCard';
import type {
  BattleAnswerSubmission,
  BattleCompleteResponse,
  PlayerProfile,
  QuestionItem,
  StageSummary,
} from '@/types/kingdom';
import type { StageBattleSubmitFn } from '@/types/game-room';
import { ModalShell } from '@/components/layout/ModalShell';
import {
  PixelBadge,
  PixelButton,
  PixelCoinIcon,
  PixelFrame,
  PixelHearts,
  PixelStars,
} from '@/components/pixel/PixelFrame';
import { playCoinSfx } from '@/lib/platformer/sfx';
import {
  countMissions,
  MissionBadges,
  MissionChecklist,
  MissionGuidePortrait,
  MissionGuideStyles,
  saveStageMissions,
  useMasteryPlayerKey,
  type MissionStars,
} from '@/components/platformer/StageSelectMap';
import { ChapterEntranceScreen } from '@/components/platformer/ChapterEntranceScreen';
import { TouchGamepad } from '@/components/platformer/TouchGamepad';
import {
  TypingAnswerPanel,
  type TypingWrongFeedback,
} from '@/components/platformer/TypingAnswerPanel';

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
  initialQuestions?: QuestionItem[];
  submitBattle?: StageBattleSubmitFn;
  exitLabel?: string;
}

type ExtendedStageStepEvents = StageStepEvents & {
  hazardDamageEvents?: { reason: 'monster' | 'pit' | 'boss_hazard'; x: number; y: number }[];
  wordOrderProgressEvent?: { bayIndex: number; wordOrderStep: number; totalSteps: number } | null;
  chestOpenedDelta?: boolean;
  pitFallCount?: number;
  missionStars?: { clear: boolean; accuracy80: boolean; coinsAndNoPit: boolean; total: 0 | 1 | 2 | 3 };
};

type ExtendedStageWorldState = StageWorldState & {
  dangerPits?: { x: number; width: number; warningSignX: number; respawnX: number }[];
  treasureChest?: { x: number; y: number; width: number; height: number; opened: boolean; openTimer: number; bonusCoins: number };
  pitFallCount?: number;
  totalCoinsCount?: number;
  collectedCoinsCount?: number;
  firstTryCorrectCount?: number;
};

const NO_MISSIONS = countMissions(false, false, false);
const INITIAL_PROGRESS = {
  firstTryCorrect: 0,
  collectedCoins: 0,
  totalCoins: 0,
  pitFalls: 0,
  missions: NO_MISSIONS,
};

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
  tutor?: SocraticTutorResponse;
  aiError?: string;
  loadingAi: boolean;
}

const SAFE_WRONG_BLOCK_HINT =
  'Em đọc kỹ lại câu hỏi rồi chọn khối đáp án khác nhé!';

export function buildSafeWrongBlockHint(question: QuestionItem): string {
  const raw = (question.explanationVi || '').trim();
  if (!raw) return SAFE_WRONG_BLOCK_HINT;
  if (/đáp án\s+(chính xác|đúng)\s+là/i.test(raw)) {
    return SAFE_WRONG_BLOCK_HINT;
  }

  return redactAnswers(raw, question) === raw.normalize('NFC') ? raw : SAFE_WRONG_BLOCK_HINT;
}

interface FeedbackToastState {
  id: number;
  tone: 'correct' | 'combo' | 'step' | 'wrong' | 'chest';
  title: string;
  detail: string;
}

interface WordOrderHudState {
  chunks: string[];
  step: number;
}

interface TypingFeedbackState extends TypingWrongFeedback {
  questionId: string;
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
  isModalOpen: isExternalModalOpen = false,
  nextStageTitle = null,
  onNextStage,
  onExitToMap,
  onBattleSynced,
  initialQuestions,
  submitBattle,
  exitLabel,
}: SideScrollerLevelProps) {
  const hasInitialQuestions = Boolean(initialQuestions && initialQuestions.length > 0);
  const [runStatus, setRunStatus] = useState<RunStatus>(
    hasInitialQuestions ? 'playing' : 'loading',
  );
  const [entrancePhase, setEntrancePhase] = useState<'entering' | 'exiting' | 'hidden'>(
    hasInitialQuestions ? 'hidden' : 'entering',
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuestionItem[]>(
    hasInitialQuestions ? initialQuestions! : [],
  );

  const [hearts, setHearts] = useState<number>(MAX_HEARTS);
  const [score, setScore] = useState<number>(0);
  const playerKey = useMasteryPlayerKey(player);
  const [missionProgress, setMissionProgress] = useState(INITIAL_PROGRESS);
  const { firstTryCorrect, collectedCoins: coinsCollected, totalCoins, pitFalls } = missionProgress;
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [chestOpened, setChestOpened] = useState(false);
  const [scorePulse, setScorePulse] = useState<boolean>(false);
  const [combo, setCombo] = useState<number>(0);
  const [activeBayIndex, setActiveBayIndex] = useState<number>(0);
  const [clearedBaysCount, setClearedBaysCount] = useState<number>(0);
  const [answerBadges, setAnswerBadges] = useState<string[]>([]);
  const [activeBayIsBoss, setActiveBayIsBoss] = useState<boolean>(false);
  const [activeBayCompleted, setActiveBayCompleted] = useState<boolean>(false);
  const [wordOrderHud, setWordOrderHud] = useState<WordOrderHudState | null>(
    null,
  );
  const [feedbackToast, setFeedbackToast] =
    useState<FeedbackToastState | null>(null);
  const [muted, setMuted] = useState<boolean>(false);

  const [hintBubble, setHintBubble] = useState<HintBubbleState | null>(null);
  const [isTypingOpen, setIsTypingOpen] = useState<boolean>(false);
  const [nearTypingBayIndex, setNearTypingBayIndex] = useState<number | null>(
    null,
  );
  const [typingFeedback, setTypingFeedback] =
    useState<TypingFeedbackState | null>(null);
  const isExplanationModalOpen = Boolean(hintBubble) && runStatus === 'playing';
  const hintBadge = getTutorSourceBadge('local_hint');
  const isTypingPanelOpen = isTypingOpen && runStatus === 'playing';
  const isModalOpen =
    isExternalModalOpen || isExplanationModalOpen || isTypingPanelOpen;
  const [finalResult, setFinalResult] = useState<
    (BattleCompleteResponse & { missions: MissionStars }) | null
  >(null);
  const [pendingSync, setPendingSync] = useState<{
    finalHearts: number;
    isVictory: boolean;
    retrying: boolean;
  } | null>(null);
  const retryingSync = pendingSync?.retrying ?? false;
  const closeResult = pendingSync || retryingSync ? undefined : onExitToMap;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<ExtendedStageWorldState | null>(null);
  const pendingWrongModalTimerRef = useRef<number | null>(null);
  const isWrongModalPendingRef = useRef<boolean>(false);
  const entranceTimerRef = useRef<number | null>(null);
  const entranceLockedRef = useRef(!hasInitialQuestions);
  const mountedRef = useRef<boolean>(true);

  const runStatusRef = useRef<RunStatus>('loading');
  runStatusRef.current = runStatus;
  const isModalOpenRef = useRef<boolean>(isModalOpen);
  isModalOpenRef.current = isModalOpen;
  const isTypingActiveRef = useRef<boolean>(isTypingPanelOpen);
  isTypingActiveRef.current = isTypingPanelOpen;
  const nearTypingBayIndexRef = useRef<number | null>(null);
  const autoOpenedTypingBaysRef = useRef<Set<number>>(new Set());
  const typingFeedbackRef = useRef<TypingFeedbackState | null>(null);
  typingFeedbackRef.current = typingFeedback;

  const questionsRef = useRef<QuestionItem[]>([]);
  questionsRef.current = questions;
  const stageRef = useRef<StageSummary>(stage);
  stageRef.current = stage;
  const initialQuestionsRef = useRef<QuestionItem[] | undefined>(initialQuestions);
  initialQuestionsRef.current = initialQuestions;
  const currentQuestionRef = useRef<QuestionItem | null>(null);
  const activeBayIndexRef = useRef<number>(0);
  const clearedBaysCountRef = useRef<number>(0);

  const heartsRef = useRef<number>(MAX_HEARTS);
  const scoreRef = useRef<number>(0);
  const attemptedQuestionIdsRef = useRef(new Set<string>());
  const firstTryCorrectIdsRef = useRef(new Set<string>());
  const pitFallCountRef = useRef(0);
  const chestOpenedRef = useRef(false);
  const missionProgressRef = useRef(INITIAL_PROGRESS);
  const comboRef = useRef<number>(0);
  const maxComboRef = useRef<number>(0);
  const goalHandledRef = useRef<boolean>(false);
  const deathSubmittedRef = useRef(false);
  const runStartedAtRef = useRef<number>(Date.now());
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

  const clearPendingWrongModal = useCallback(() => {
    if (pendingWrongModalTimerRef.current !== null) {
      window.clearTimeout(pendingWrongModalTimerRef.current);
      pendingWrongModalTimerRef.current = null;
    }
    isWrongModalPendingRef.current = false;
  }, []);

  const stopWorldMotionForTyping = useCallback(() => {
    clearMovementInputs();
    const world = worldRef.current;
    if (world) {
      world.autoBonkBlockId = null;
      world.player.vx = 0;
    }
  }, [clearMovementInputs]);

  useEffect(() => {
    if (isModalOpen) clearMovementInputs();
  }, [clearMovementInputs, isModalOpen]);

  const openTypingPanel = useCallback(
    (bayIndex?: number) => {
      if (runStatusRef.current !== 'playing' || entranceLockedRef.current ||
          isExternalModalOpen || isWrongModalPendingRef.current) return;
      const world = worldRef.current;
      if (!world) return;
      const targetIdx = bayIndex ?? world.activeBayIndex;
      const bay = world.bays[targetIdx];
      if (!bay || bay.completed || bay.question.questionType !== 'typing') {
        return;
      }

      isTypingActiveRef.current = true;
      isModalOpenRef.current = true;
      stopWorldMotionForTyping();
      autoOpenedTypingBaysRef.current.add(bay.index);
      setTypingFeedback((prev) =>
        prev && prev.questionId === bay.question.id ? prev : null,
      );
      setIsTypingOpen(true);
      playClick();
    },
    [isExternalModalOpen, stopWorldMotionForTyping],
  );

  const openTypingPanelRef = useRef(openTypingPanel);
  openTypingPanelRef.current = openTypingPanel;

  const closeTypingPanel = useCallback(
    (options?: { restoreFocus?: boolean }) => {
      isTypingActiveRef.current = false;
      isModalOpenRef.current =
        isExternalModalOpen || Boolean(hintBubbleRef.current);
      setIsTypingOpen(false);
      stopWorldMotionForTyping();
      aiAbortRef.current?.abort();
      aiSeqRef.current += 1;
      setTypingFeedback((prev) =>
        prev ? { ...prev, loadingAi: false } : null,
      );
      if (options?.restoreFocus !== false) {
        window.requestAnimationFrame(() => {
          containerRef.current?.focus({ preventScroll: true });
        });
      }
    },
    [isExternalModalOpen, stopWorldMotionForTyping],
  );

  useEffect(() => {
    if (isExternalModalOpen && isTypingOpen) {
      closeTypingPanel({ restoreFocus: false });
    }
  }, [closeTypingPanel, isExternalModalOpen, isTypingOpen]);

  const dismissHintBubble = useCallback(() => {
    clearPendingWrongModal();
    aiAbortRef.current?.abort();
    aiSeqRef.current += 1;
    hintBubbleRef.current = null;
    setHintBubble(null);
  }, [clearPendingWrongModal]);

  const loseHeart = useCallback(() => {
    const newHearts = Math.max(0, heartsRef.current - 1);
    heartsRef.current = newHearts;
    comboRef.current = 0;
    setHearts(newHearts);
    setCombo(0);
    return newHearts;
  }, []);

  const beginDeath = useCallback((world: StageWorldState) => {
    clearMovementInputs();
    dismissHintBubble();
    isTypingActiveRef.current = false;
    isModalOpenRef.current = false;
    setIsTypingOpen(false);
    setTypingFeedback(null);
    stopSpeaking();
    startPlayerDeath(world);
    playMarioDeath();
    deathSubmittedRef.current = false;
    runStatusRef.current = 'dying';
    setRunStatus('dying');
  }, [clearMovementInputs, dismissHintBubble]);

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
      setMissionsOpen(false);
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
    (world: StageWorldState | null, bayIdx: number, wordOrderStep?: number) => {
      if (!world || world.bays.length === 0) {
        setAnswerBadges([]);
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
      setAnswerBadges(bay.blocks.map((block) => block.badge));
      setActiveBayIsBoss(Boolean(bay?.monster?.isBoss));
      setActiveBayCompleted(Boolean(bay?.completed));
      if (bay && bay.question.questionType === 'word_order') {
        setWordOrderHud({
          chunks: bay.wordOrderChunks,
          step: wordOrderStep ?? bay.wordOrderStep,
        });
      } else {
        setWordOrderHud(null);
      }
    },
    [],
  );

  const recordAttempt = useCallback((ev: StageStepEvents['answerEvents'][number]) => {
    // A correct fragment is still part of the same word-order attempt.
    if (ev.isCorrect && !ev.bayCompleted) return;
    const id = ev.question.id;
    if (attemptedQuestionIdsRef.current.has(id)) return;
    attemptedQuestionIdsRef.current.add(id);
    if (ev.isCorrect && ev.firstTryCorrect) firstTryCorrectIdsRef.current.add(id);
  }, []);

  const syncMissionProgress = useCallback((
    world: ExtendedStageWorldState,
    events?: ExtendedStageStepEvents,
  ) => {
    const previous = missionProgressRef.current;
    const chest = world.treasureChest;
    const totalQ = questionsRef.current.length;
    const firstTryCorrect = world.firstTryCorrectCount ?? firstTryCorrectIdsRef.current.size;
    const totalCoins = world.totalCoinsCount ?? world.coins.length + (chest?.bonusCoins ?? 0);
    const collectedCoins = world.collectedCoinsCount ?? (
      !events || events.coinsCollectedDelta || events.chestOpenedDelta
        ? world.coins.filter((coin) => coin.collected).length + (chest?.opened ? chest.bonusCoins || 0 : 0)
        : previous.collectedCoins
    );
    const pitFalls = world.pitFallCount ?? events?.pitFallCount ?? pitFallCountRef.current;
    pitFallCountRef.current = pitFalls;
    const clear = events?.reachedGoalFlag ?? false;
    const accuracy80 = events?.missionStars?.accuracy80 ?? (totalQ === 0 || firstTryCorrect / totalQ >= 0.8);
    const coinsAndNoPit = events?.missionStars?.coinsAndNoPit ??
      ((totalCoins === 0 || collectedCoins / totalCoins >= 0.85) && pitFalls === 0);

    // The engine can report its counters every frame. Only render a changed HUD.
    if (
      previous.firstTryCorrect === firstTryCorrect && previous.totalCoins === totalCoins &&
      previous.collectedCoins === collectedCoins && previous.pitFalls === pitFalls &&
      previous.missions.clear === clear && previous.missions.accuracy80 === accuracy80 &&
      previous.missions.coinsAndNoPit === coinsAndNoPit
    ) return;
    const next = {
      firstTryCorrect, totalCoins, collectedCoins, pitFalls,
      missions: countMissions(clear, accuracy80, coinsAndNoPit),
    };
    missionProgressRef.current = next;
    setMissionProgress(next);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearPendingWrongModal();
      battleAbortRef.current?.abort();
      aiAbortRef.current?.abort();
      if (scorePulseTimerRef.current !== null) {
        window.clearTimeout(scorePulseTimerRef.current);
      }
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      if (entranceTimerRef.current !== null) {
        window.clearTimeout(entranceTimerRef.current);
      }
      stopSpeaking();
    };
  }, [clearPendingWrongModal]);

  useEffect(() => {
    if (entranceTimerRef.current !== null) {
      window.clearTimeout(entranceTimerRef.current);
      entranceTimerRef.current = null;
    }
    if (runStatus === 'loading') {
      setEntrancePhase('entering');
      return;
    }
    // Replaying an already loaded stage skips the entrance.
    if (runStatus !== 'playing' || !entranceLockedRef.current ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setEntrancePhase('hidden');
      return;
    }
    setEntrancePhase('exiting');
    entranceTimerRef.current = window.setTimeout(() => {
      entranceTimerRef.current = null;
      setEntrancePhase('hidden');
    }, 280);
  }, [runStatus]);

  useEffect(() => {
    entranceLockedRef.current = entrancePhase !== 'hidden';
    if (!entranceLockedRef.current) clearMovementInputs();
  }, [entrancePhase, clearMovementInputs]);

  useEffect(() => {
    if (!missionsOpen) return;
    const timer = window.setTimeout(() => setMissionsOpen(false), 6500);
    return () => window.clearTimeout(timer);
  }, [missionsOpen]);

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
      isTypingActiveRef.current = false;
      nearTypingBayIndexRef.current = null;
      autoOpenedTypingBaysRef.current = new Set();
      setIsTypingOpen(false);
      setNearTypingBayIndex(null);
      setTypingFeedback(null);

      const world = createStageWorld({
        stage: stageRef.current,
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
      attemptedQuestionIdsRef.current.clear();
      firstTryCorrectIdsRef.current.clear();
      pitFallCountRef.current = 0;
      chestOpenedRef.current = false;
      comboRef.current = 0;
      maxComboRef.current = 0;
      goalHandledRef.current = false;
      deathSubmittedRef.current = false;
      runStartedAtRef.current = Date.now();
      answersMapRef.current = new Map();

      setHearts(MAX_HEARTS);
      setScore(0);
      setMissionsOpen(false);
      setChestOpened(false);
      syncMissionProgress(world);
      setScorePulse(false);
      setCombo(0);
      setActiveBayIndex(0);
      setClearedBaysCount(0);
      setFeedbackToast(null);
      syncBayHud(world, 0);
      setFinalResult(null);
      setPendingSync(null);
      setRunStatus('playing');
      runStatusRef.current = 'playing';
    },
    [
      player.avatarId,
      player.displayName,
      clearMovementInputs,
      dismissHintBubble,
      syncBayHud,
      syncMissionProgress,
    ],
  );

  const loadStageQuestions = useCallback(async () => {
    clearPendingWrongModal();
    setLoadError(null);

    const seededQuestions = initialQuestionsRef.current;
    if (seededQuestions && seededQuestions.length > 0) {
      setQuestions(seededQuestions);
      initRunWithQuestions(seededQuestions);
      return;
    }

    setRunStatus('loading');
    runStatusRef.current = 'loading';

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
  }, [stage.id, player.playerToken, initRunWithQuestions, clearPendingWrongModal]);

  const loadStageQuestionsRef = useRef(loadStageQuestions);
  loadStageQuestionsRef.current = loadStageQuestions;

  useEffect(() => {
    void loadStageQuestionsRef.current();
  }, [stage.id, player.playerToken]);

  const submitRunCompletion = useCallback(
    async (finalHearts: number, isVictory: boolean) => {
      if (pendingSync?.retrying) return;
      battleAbortRef.current?.abort();
      const controller = new AbortController();
      battleAbortRef.current = controller;

      if (pendingSync) {
        // Keep the result dialog mounted while saving again.
        setPendingSync({ ...pendingSync, retrying: true });
      } else {
        setRunStatus('submitting_result');
        runStatusRef.current = 'submitting_result';
      }

      const answers = Array.from(answersMapRef.current.values());
      const finalMaxCombo = maxComboRef.current;

      const { accuracy80, coinsAndNoPit } = missionProgressRef.current.missions;
      const missionsForRun = (didClear: boolean) =>
        didClear ? countMissions(true, accuracy80, coinsAndNoPit) : NO_MISSIONS;

      const buildFallbackResult = (): BattleCompleteResponse => {
        const totalQ = questionsRef.current.length;
        const correctCnt = answers.length;
        const scored = scoreBattleRun({
          correctPoints: 0,
          correctCount: correctCnt,
          totalQuestions: totalQ,
          heartsLeft: finalHearts,
          maxCombo: finalMaxCombo,
        });
        const didClear = isVictory && scored.cleared;
        const rawScore = scored.runScore;
        const best = Math.max(stage.bestScore || 0, rawScore);
        const clearedSoFar = Math.max(0, player.stagesCleared || 0);
        let newTotal = player.totalScore;
        if (didClear) {
          if (clearedSoFar === 0) {
            newTotal = best;
          } else if (!stage.cleared) {
            newTotal = roundScore10(
              (player.totalScore * clearedSoFar + best) / (clearedSoFar + 1),
            );
          } else {
            newTotal = roundScore10(
              (player.totalScore * clearedSoFar - (stage.bestScore || 0) + best) /
                clearedSoFar,
            );
          }
        }

        return {
          cleared: didClear,
          runScore: rawScore,
          bestScore: best,
          isNewRecord: didClear && rawScore > (stage.bestScore || 0),
          stars: missionsForRun(didClear).total,
          correctCount: correctCnt,
          totalQuestions: totalQ,
          totalScore: newTotal,
          rank: resolveRoyalRank(newTotal, player.position ?? null),
          position: player.position ?? 1,
        };
      };

      const showResult = (result: BattleCompleteResponse, synced: boolean) => {
        const didClear = isVictory && result.cleared;
        const runMissions = missionsForRun(didClear);
        const mergedMissions = saveStageMissions(stage, playerKey, runMissions);
        if (synced) {
          onBattleSynced(stage.id, { ...result, stars: mergedMissions.total });
        }
        setFinalResult({
          ...result,
          runScore: result.runScore,
          stars: runMissions.total,
          missions: runMissions,
        });
        const nextStatus = didClear ? 'victory' : 'defeat';
        setRunStatus(nextStatus);
        runStatusRef.current = nextStatus;
      };

      let timedOut = false;
      const timeoutId = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 15_000);

      try {
        const elapsedMs = Math.max(1, Date.now() - runStartedAtRef.current);
        let result: BattleCompleteResponse;
        if (submitBattle) {
          result = await submitBattle({
            playerToken: player.playerToken,
            stageId: stage.id,
            answers,
            heartsLeft: finalHearts,
            maxCombo: finalMaxCombo,
            timeSpentMs: elapsedMs,
          });
        } else {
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

          result = (await res.json()) as BattleCompleteResponse;
        }
        if (!mountedRef.current || controller.signal.aborted) return;

        setPendingSync(null);
        showResult(result, true);
      } catch (err) {
        if (
          !mountedRef.current ||
          (!timedOut &&
            (controller.signal.aborted ||
              (err instanceof DOMException && err.name === 'AbortError')))
        ) {
          return;
        }

        const fallback = buildFallbackResult();
        setPendingSync({ finalHearts, isVictory, retrying: false });
        showResult(fallback, false);
      } finally {
        window.clearTimeout(timeoutId);
      }
    },
    [
      stage,
      playerKey,
      player.totalScore,
      player.position,
      player.playerToken,
      onBattleSynced,
      submitBattle,
      pendingSync,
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

  const handleSpeakCurrentQuestion = useCallback(
    (allowWhileTyping = false) => {
      if (runStatusRef.current !== 'playing' || entranceLockedRef.current || isWrongModalPendingRef.current) return;
      if (isModalOpenRef.current && !(allowWhileTyping && isTypingActiveRef.current)) {
        return;
      }
      const q =
        currentQuestionRef.current ??
        questionsRef.current[activeBayIndexRef.current] ??
        null;
      if (!q) return;
      playClick();
      speakEnglish(q.ttsText || q.prompt);
    },
    [],
  );

  const requestGuidance = useCallback(async (target: 'typing' | 'block') => {
    if (!mountedRef.current || runStatusRef.current !== 'playing' || isExternalModalOpen) return;
    const typing = target === 'typing';
    if (typing !== isTypingActiveRef.current) return;
    const attempt = typing ? typingFeedbackRef.current : hintBubbleRef.current;
    if (!attempt || attempt.loadingAi || attempt.tutor) return;
    const bay = worldRef.current?.bays.find((item) => item.question.id === attempt.questionId);
    if (!bay || bay.completed) return;

    playClick();
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    const seq = ++aiSeqRef.current;
    const update = (patch: { loadingAi: boolean; tutor?: SocraticTutorResponse; aiError?: string }) => {
      if (!mountedRef.current || controller.signal.aborted || seq !== aiSeqRef.current) return;
      const matches = (item: TypingFeedbackState | HintBubbleState) =>
        item.questionId === attempt.questionId && item.wrongAnswer === attempt.wrongAnswer;
      if (typing) {
        setTypingFeedback((prev) => prev && matches(prev) ? { ...prev, ...patch } : prev);
      } else {
        setHintBubble((prev) => prev && matches(prev) ? { ...prev, ...patch } : prev);
      }
    };
    update({ loadingAi: true, aiError: undefined });
    const input: SocraticTutorRequest = {
      questionId: attempt.questionId, wrongAnswer: gameplayTutorAnswer(attempt.wrongAnswer),
      canRetry: heartsRef.current > 0,
    };
    try {
      const response = await fetch('/api/ai/socratic', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal: controller.signal, body: JSON.stringify(input),
      });
      if (!response.ok) {
        const errors: Record<number, string> = {
          400: 'Cô chưa đọc được câu trả lời này. Em thử trả lời lại bằng một cụm từ ngắn nhé.',
          404: 'Câu hỏi này không còn trong ải đang phát hành.',
          429: 'Em đợi một chút rồi hỏi lại cô nhé!',
        };
        update({ loadingAi: false, aiError: errors[response.status] ?? 'Cô chưa nhận được câu hỏi. Em thử lại nhé!' });
        return;
      }
      const tutor = socraticResponseSchema.parse(await response.json());
      update({ loadingAi: false, tutor });
    } catch {
      update({ loadingAi: false, aiError: 'Chưa kết nối được với cô. Em thử lại nhé!' });
    } finally {
      if (controller === aiAbortRef.current) aiAbortRef.current = null;
    }
  }, [isExternalModalOpen]);

  const handleAskTypingTeacherAi = useCallback(() => void requestGuidance('typing'), [requestGuidance]);
  const handleAskTeacherAi = useCallback(() => void requestGuidance('block'), [requestGuidance]);

  const handleSubmitTypingAnswer = useCallback(
    (rawInput: string) => {
      if (runStatusRef.current !== 'playing' || entranceLockedRef.current || isWrongModalPendingRef.current) return;
      const world = worldRef.current;
      if (!world) return;

      const bay = world.bays.find((b) => !b.completed);
      if (!bay || bay.question.questionType !== 'typing') return;

      const trimmed = rawInput.trim();
      if (!trimmed) return;

      const result = resolveTypingBay(world, trimmed, bay.index);
      const ev = result.event;
      if (!ev) return;
      recordAttempt(ev);
      syncMissionProgress(world);

      if (ev.isCorrect && ev.bayCompleted) {
        if (ev.firstTryCorrect) {
          comboRef.current += 1;
          maxComboRef.current = Math.max(maxComboRef.current, comboRef.current);
        }
        const nextSolvedCount = answersMapRef.current.has(ev.question.id)
          ? answersMapRef.current.size
          : answersMapRef.current.size + 1;
        const prevScore = scoreRef.current;
        const nextScore = computeScore10(
          nextSolvedCount,
          questionsRef.current.length,
        );
        const earnedPts = roundScore10(Math.max(0, nextScore - prevScore));
        scoreRef.current = nextScore;

        setCombo(comboRef.current);
        setScore(nextScore);
        triggerScorePulse();

        activeBayIndexRef.current = result.activeBayIndex;
        setActiveBayIndex(result.activeBayIndex);
        clearedBaysCountRef.current = result.clearedBaysCount;
        setClearedBaysCount(result.clearedBaysCount);
        currentQuestionRef.current =
          world.bays[result.activeBayIndex]?.question ?? null;
        nearTypingBayIndexRef.current = null;
        setNearTypingBayIndex(null);
        syncBayHud(world, result.activeBayIndex);

        playSwordHit();
        if (ev.firstTryCorrect && comboRef.current >= 2) {
          playComboUp();
          triggerFeedbackToast(
            'combo',
            `COMBO x${comboRef.current}! +${formatScore10(earnedPts)} đ`,
            'Chính xác! Cổng ải đã mở!',
          );
        } else {
          triggerFeedbackToast(
            'correct',
            `CHÍNH XÁC! +${formatScore10(earnedPts)} đ`,
            'Cổng thành phía trước đã mở!',
          );
        }

        // Record the student's ACTUAL trimmed typed string so /api/battle/complete re-grades authentically
        answersMapRef.current.set(ev.question.id, {
          questionId: ev.question.id,
          answer: trimmed,
        });

        setTypingFeedback(null);
        dismissHintBubble();
        closeTypingPanel({ restoreFocus: true });
        return;
      }

      const newHearts = loseHeart();
      syncBayHud(world, activeBayIndexRef.current);
      triggerFeedbackToast(
        'wrong',
        'Chưa đúng! -1 tim',
        newHearts <= 0
          ? 'Em đã hết tim!'
          : `"${trimmed}" chưa khớp — thử gõ lại nhé!`,
      );

      if (newHearts <= 0) {
        beginDeath(world);
        return;
      }

      playHurt();
      aiAbortRef.current?.abort();
      aiSeqRef.current += 1;
      setTypingFeedback((prev) => ({
        questionId: ev.question.id,
        wrongAnswer: trimmed,
        shakeSeq: (prev?.shakeSeq ?? 0) + 1,
        loadingAi: false,
      }));
    },
    [
      beginDeath,
      closeTypingPanel,
      dismissHintBubble,
      loseHeart,
      recordAttempt,
      syncBayHud,
      syncMissionProgress,
      triggerFeedbackToast,
      triggerScorePulse,
    ],
  );

  // Route dialog shortcuts before gameplay controls.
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
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      // CRITICAL: Synchronous typing isolation before ANY movement/hotkey or preventDefault()
      if (entranceLockedRef.current || isTypingActiveRef.current || isWrongModalPendingRef.current) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isExternalModalOpen || isEditableElement(e.target)) return;

      const status = runStatusRef.current;
      if (isExplanationModalOpen) {
        const resume = e.key === 'Enter' || e.code === 'Space' || e.key === ' ';
        const askTeacher = e.code === 'KeyH' || e.key === 'h' || e.key === 'H';
        if (resume && e.target instanceof Element && e.target.closest('button, a')) {
          return;
        }
        if (resume || askTeacher) {
          e.preventDefault();
          e.stopPropagation();
          if (e.repeat) return;
          if (resume) dismissHintBubble();
          else handleAskTeacherAi();
        }
        return;
      }
      // An unsaved result requires an explicit choice in the dialog.
      if (isModalOpenRef.current || pendingSync) return;

      // Let a focused result action handle its own Enter/Space activation.
      if (
        status !== 'playing' &&
        e.target instanceof Element &&
        e.target.closest('button, a')
      ) {
        return;
      }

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
      if (e.target instanceof Element && e.target.closest('button') &&
          (e.key === 'Enter' || e.code === 'Space')) return;
      // A key held across a pause must be released before it can move the hero.
      if (e.repeat && (isLeftKey(e) || isRightKey(e) || isJumpKey(e))) {
        e.preventDefault();
        return;
      }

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
        if (!keyJumpHeldRef.current) {
          jumpQueuedRef.current = true;
        }
        keyJumpHeldRef.current = true;
        return;
      }

      if (
        !e.repeat &&
        (e.key === 'Enter' ||
          e.code === 'KeyE' ||
          e.key === 'e' ||
          e.key === 'E')
      ) {
        const world = worldRef.current;
        const activeBay = world?.bays.find((b) => !b.completed);
        if (
          world &&
          activeBay &&
          activeBay.question.questionType === 'typing' &&
          isPlayerNearTypingPedestal(world, activeBay)
        ) {
          e.preventDefault();
          openTypingPanel(activeBay.index);
          return;
        }
      }

      if (
        !e.repeat &&
        (e.code === 'KeyR' || e.key === 'r' || e.key === 'R')
      ) {
        e.preventDefault();
        handleSpeakCurrentQuestion();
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
      if (isModalOpenRef.current || isTypingActiveRef.current || e.isComposing) return;
      if (isLeftKey(e)) {
        keyLeftRef.current = false;
      } else if (isRightKey(e)) {
        keyRightRef.current = false;
      } else if (isJumpKey(e)) {
        keyJumpHeldRef.current = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearMovementInputs);
    document.addEventListener('visibilitychange', clearMovementInputs);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearMovementInputs);
      document.removeEventListener('visibilitychange', clearMovementInputs);
    };
  }, [
    clearMovementInputs,
    dismissHintBubble,
    isExplanationModalOpen,
    isExternalModalOpen,
    handleAskTeacherAi,
    handleRetryStage,
    handleSpeakCurrentQuestion,
    onExitToMap,
    onNextStage,
    openTypingPanel,
    pendingSync,
  ]);

  // Keep the RAF clock current while dialogs pause the simulation.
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
        if (isModalOpenRef.current || isTypingActiveRef.current) {
          clearMovementInputs();
          world.autoBonkBlockId = null;
          world.player.vx = 0;
        } else if (runStatusRef.current === 'dying') {
          // logicalW/H are CSS pixels, independent of the backing canvas's device pixel ratio.
          const view = camera(world, logicalW, logicalH);
          const done = stepPlayerDeath(world, dtSec, view.y + logicalH + 96);
          if (done && mountedRef.current && !deathSubmittedRef.current) {
            deathSubmittedRef.current = true;
            submitRunCompletionRef.current(0, false);
          }
        } else if (runStatusRef.current === 'playing' && !entranceLockedRef.current) {
          // Keep the physics clock moving through recoil, without accepting new actions.
          const locked = isWrongModalPendingRef.current;
          if (locked) world.autoBonkBlockId = null;
          const jumpJustPressed = !locked && jumpQueuedRef.current;
          jumpQueuedRef.current = false;
          const activeBay = world.bays[world.activeBayIndex];
          const previousWordStep = activeBay?.wordOrderStep;
          const stepEvents: ExtendedStageStepEvents = stepStageWorld(
            world,
            {
              left: !locked && (keyLeftRef.current || touchLeftRef.current),
              right: !locked && (keyRightRef.current || touchRightRef.current),
              jumpHeld: !locked && (keyJumpHeldRef.current || touchJumpHeldRef.current),
              jumpJustPressed,
            },
            dtSec,
          );

          for (const ev of stepEvents.hazardDamageEvents ?? []) {
            if (runStatusRef.current !== 'playing' || heartsRef.current <= 0) break;
            if (ev.reason === 'pit') pitFallCountRef.current += 1;
            const newHearts = loseHeart();
            const reason = ev.reason === 'pit'
              ? 'Rơi hố nguy hiểm'
              : ev.reason === 'boss_hazard' ? 'Trúng đòn của Trùm' : 'Chạm quái vật';
            triggerFeedbackToast('wrong', `${reason}! -1 tim`, newHearts ? 'Cẩn thận nhé!' : 'Em đã hết tim!');
            if (!newHearts) {
              beginDeath(world);
              break;
            }
            playHurt();
          }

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

          if (stepEvents.nearTypingBayIndex !== nearTypingBayIndexRef.current) {
            nearTypingBayIndexRef.current = stepEvents.nearTypingBayIndex;
            setNearTypingBayIndex(stepEvents.nearTypingBayIndex);
          }

          if (heartsRef.current > 0 && stepEvents.coinsCollectedDelta > 0) {
            if (!stepEvents.hazardDamageEvents?.length && !stepEvents.chestOpenedDelta) {
              triggerFeedbackToast('step', `+${stepEvents.coinsCollectedDelta} xu`, 'Nhặt được xu!');
            }
          }

          for (const ev of stepEvents.answerEvents) {
            if (heartsRef.current <= 0) break;
            recordAttempt(ev);
            if (ev.isCorrect && ev.bayCompleted) {
              if (ev.firstTryCorrect) {
                comboRef.current += 1;
                maxComboRef.current = Math.max(
                  maxComboRef.current,
                  comboRef.current,
                );
              }
              const nextSolvedCount = answersMapRef.current.has(ev.question.id)
                ? answersMapRef.current.size
                : answersMapRef.current.size + 1;
              const prevScore = scoreRef.current;
              const nextScore = computeScore10(
                nextSolvedCount,
                questionsRef.current.length,
              );
              const earnedPts = roundScore10(Math.max(0, nextScore - prevScore));
              scoreRef.current = nextScore;

              setCombo(comboRef.current);
              setScore(nextScore);
              triggerScorePulse();
              syncBayHud(world, activeBayIndexRef.current);

              playSwordHit();
              if (ev.firstTryCorrect && comboRef.current >= 2) {
                playComboUp();
                triggerFeedbackToast(
                  'combo',
                  `COMBO x${comboRef.current}! +${formatScore10(earnedPts)} đ`,
                  'Chính xác! Cổng ải đã mở!',
                );
              } else {
                triggerFeedbackToast(
                  'correct',
                  `CHÍNH XÁC! +${formatScore10(earnedPts)} đ`,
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
                'Ghép đúng từ!',
                ev.submittedAnswer
                  ? `Đã khớp "${ev.submittedAnswer}" — đội tiếp từ kế!`
                  : 'Tiếp tục đội mảnh từ tiếp theo!',
              );
            } else if (!ev.isCorrect) {
              const newHearts = loseHeart();
              syncBayHud(world, activeBayIndexRef.current);
              triggerFeedbackToast(
                'wrong',
                'Chưa đúng! -1 tim',
                newHearts <= 0
                  ? 'Em đã hết tim!'
                  : ev.submittedAnswer
                    ? `"${ev.submittedAnswer}" chưa khớp câu hỏi`
                    : 'Xem gợi ý của Cô Giáo nhé!',
              );

              if (newHearts <= 0) {
                beginDeath(world);
                break;
              }
              if (isWrongModalPendingRef.current) continue;
              playHurt();
              clearMovementInputs();
              world.autoBonkBlockId = null;
              aiAbortRef.current?.abort();
              aiSeqRef.current += 1;
              isWrongModalPendingRef.current = true;
              pendingWrongModalTimerRef.current = window.setTimeout(() => {
                pendingWrongModalTimerRef.current = null;
                isWrongModalPendingRef.current = false;
                if (
                  !mountedRef.current || runStatusRef.current !== 'playing' ||
                  heartsRef.current <= 0 || worldRef.current !== world
                ) return;

                isModalOpenRef.current = true;
                clearMovementInputs();
                world.autoBonkBlockId = null;
                setHintBubble({
                  questionId: ev.question.id,
                  wrongAnswer: ev.submittedAnswer || '(Chưa đúng)',
                  tipText: buildSafeWrongBlockHint(ev.question),
                  loadingAi: false,
                });
              }, 260);
            }
          }

          const progress = stepEvents.wordOrderProgressEvent;
          if (progress) {
            // A matching answer event already owns any click/toast for this step.
            syncBayHud(world, progress.bayIndex, progress.wordOrderStep);
            if (progress.bayIndex !== stepEvents.activeBayIndex) {
              syncBayHud(world, stepEvents.activeBayIndex);
            }
          } else if (activeBay && !activeBay.completed && activeBay.wordOrderStep !== previousWordStep) {
            // Older engines only mutate the bay on intermediate word-order hits.
            syncBayHud(world, activeBay.index);
          }

          if (heartsRef.current > 0 && stepEvents.chestOpenedDelta && !chestOpenedRef.current) {
            chestOpenedRef.current = true;
            setChestOpened(true);
            playCoinSfx();
            triggerFeedbackToast('chest', 'Rương Hoàng Gia!', 'Đã mở rương báu!');
          }
          syncMissionProgress(world, stepEvents);

          if (
            heartsRef.current > 0 &&
            !isWrongModalPendingRef.current &&
            stepEvents.nearTypingBayIndex !== null &&
            !isTypingActiveRef.current &&
            !isModalOpenRef.current &&
            !autoOpenedTypingBaysRef.current.has(stepEvents.nearTypingBayIndex)
          ) {
            const typingBay = world.bays[stepEvents.nearTypingBayIndex];
            const ped = typingBay?.typingPedestal;
            if (ped && world.player.x + world.player.width / 2 >= ped.x - 28) {
              openTypingPanelRef.current(typingBay.index);
            }
          }

          if (
            !isModalOpenRef.current &&
            !isWrongModalPendingRef.current &&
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
    beginDeath,
    clearMovementInputs,
    dismissHintBubble,
    loseHeart,
    recordAttempt,
    syncBayHud,
    syncMissionProgress,
    triggerFeedbackToast,
    triggerScorePulse,
  ]);

  const handleCanvasTap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (
      runStatusRef.current !== 'playing' ||
      entranceLockedRef.current ||
      isWrongModalPendingRef.current ||
      isModalOpenRef.current ||
      isTypingActiveRef.current
    ) {
      return;
    }
    const world = worldRef.current;
    const canvas = canvasRef.current;
    if (!world || !canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const tappedTypingBay = tapStageTypingPedestal(
      world,
      x,
      y,
      rect.width,
      rect.height,
    );
    if (tappedTypingBay) {
      openTypingPanel(tappedTypingBay.index);
      return;
    }

    const tapped = tapStageCanvasBlock(world, x, y, rect.width, rect.height);
    if (tapped) {
      playClick();
    }
  };

  const handleToggleSound = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    const nextMuted = toggleSoundMuted();
    setMuted(nextMuted);
  };

  const totalQuestions = questions.length;
  const displayQuestionNum = Math.min(totalQuestions, activeBayIndex + 1);
  const activeQuestion =
    questions[Math.min(Math.max(0, activeBayIndex), Math.max(0, questions.length - 1))] ??
    null;

  const questionModeLabel =
    activeQuestion?.questionType === 'typing'
      ? 'GÕ ĐÁP ÁN'
      : activeQuestion?.questionType === 'word_order'
        ? `GHÉP CÂU (1 → ${wordOrderHud?.chunks.length || 4})`
        : activeQuestion?.questionType === 'fill_blank'
          ? 'ĐIỀN TỪ ĐÚNG'
          : 'CHỌN ĐÁP ÁN';

  const wordOrderLine =
    activeQuestion?.questionType === 'word_order' &&
    wordOrderHud &&
    wordOrderHud.chunks.length > 0
      ? wordOrderHud.chunks
          .map((chunk, idx) => (idx < wordOrderHud.step ? chunk : '___'))
          .join(' ')
      : null;

  const feedbackChip = feedbackToast && (
    <PixelBadge
      key={feedbackToast.id}
      role="status"
      aria-live="polite"
      size="sm"
      variant={
        feedbackToast.tone === 'wrong'
          ? 'crimson'
          : feedbackToast.tone === 'combo' || feedbackToast.tone === 'chest'
            ? 'gold'
            : 'emerald'
      }
      title={feedbackToast.detail}
      className="shrink-0 whitespace-nowrap text-[13px]! max-sm:px-1!"
    >
      {feedbackToast.title}
      <span className="sr-only">{feedbackToast.detail}</span>
    </PixelBadge>
  );

  const missionMetrics = (summary: boolean) => (
    <div className="flex flex-wrap items-center gap-x-3 text-[14px] leading-[1.4] font-bold tabular-nums">
      <span>Đúng lần đầu {firstTryCorrect}/{totalQuestions}</span>
      <span>Xu {coinsCollected}/{totalCoins} · {summary ? 'Rơi hố' : 'Hố:'} {pitFalls}</span>
    </div>
  );

  const accuracyPercent = finalResult
    ? Math.round(
        (finalResult.correctCount / Math.max(1, finalResult.totalQuestions)) *
          100,
      )
    : 0;

  const remainingGates = Math.max(0, totalQuestions - clearedBaysCount);
  const nearGoal = totalQuestions > 0 && remainingGates > 0 && remainingGates <= 2;
  const trackTotal = Math.max(1, Math.min(totalQuestions, 16));
  const trackCleared =
    totalQuestions > 16
      ? Math.round((clearedBaysCount / totalQuestions) * 16)
      : Math.min(clearedBaysCount, trackTotal);
  const knightSprite =
    player.avatarUrl || getAvatarSpriteUrl(player.avatarId);
  const guardianSprite = getMonsterSpriteUrl(stage.monsterSprite);

  const syncNotice = pendingSync && (
    <div role="alert" className="mt-3 border-2 border-[#b45309] bg-[#fef3c7] p-2.5 text-sm font-bold text-[#78350f]">
      <p>Điểm chưa được lưu. Nếu rời ải hoặc chơi lại, em sẽ mất điểm lượt này.</p>
      <PixelButton
        variant="gold"
        size="sm"
        className="mt-2"
        disabled={retryingSync}
        onClick={() => submitRunCompletion(pendingSync.finalHearts, pendingSync.isVictory)}
      >
        {retryingSync ? 'Đang lưu điểm…' : 'Lưu lại điểm'}
      </PixelButton>
    </div>
  );

  const showCombatHud = runStatus !== 'loading' && runStatus !== 'error';

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      className="relative h-dvh w-screen overflow-hidden bg-[#bae6fd] select-none focus:outline-none"
    >
      {/* Full-screen 100vw x 100dvh Continuous 2D Pixel Platformer Canvas */}
      <canvas
        ref={canvasRef}
        onClick={handleCanvasTap}
        aria-label={`Màn chơi ${stage.title}`}
        className="pixel-art block h-full w-full cursor-pointer"
        style={{ imageRendering: 'pixelated' }}
      />

      <MissionGuideStyles />
      <style>{`
        .stage-hud {
          display: flex; flex-direction: column; gap: 6px; max-height: 20dvh;
          padding-block: 5px; margin-inline: auto; max-width: 60rem;
        }
        .stage-hud-panel { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
        @media (max-height: 560px) and (min-width: 580px) {
          .stage-hud { flex-direction: row; align-items: start; }
          .stage-hud .stage-controls { display: flex; flex-direction: column; gap: 0; padding: 2px 6px; }
          .stage-hud-panel { flex: 1; max-height: calc(20dvh - 10px); }
          .stage-controls > div:first-child { height: 20px; }
          .stage-controls > div:last-child { height: 30px; }
        }
        @media (max-height: 560px) and (max-width: 579px) {
          .stage-hud { overflow-y: auto; pointer-events: auto; }
          .stage-hud-panel { flex-shrink: 0; }
        }
      `}</style>
      {showCombatHud && (
        <header
          className={`fixed inset-x-0 top-0 z-30 pointer-events-none px-2 sm:px-4 transition-opacity duration-200 ${
            entrancePhase === 'entering' ? 'opacity-0' : 'opacity-100'
          }`}
        >
        <div className="stage-hud">
          <div className="stage-controls rpg-wood-slim pointer-events-auto grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1 rounded-[2px] px-1.5 py-1 sm:gap-2 sm:px-3.5">
            <div className="min-w-0 flex items-center gap-1.5 sm:gap-3 overflow-hidden">
              <div className="flex shrink-0 max-sm:[&>div]:gap-0.5 max-sm:[&_svg]:size-3 max-[360px]:[&_svg]:size-2.5">
                <PixelHearts heartsLeft={hearts} maxHearts={MAX_HEARTS} />
              </div>
              <span
                className={`flex shrink-0 items-center gap-1 font-bold ${scorePulse ? 'text-white' : 'text-[#fde68a]'}`}
              >
                <span className="sr-only sm:not-sr-only sm:text-[13px] sm:leading-[1.4]">Điểm</span>
                <span className="font-[family-name:var(--font-pixel)] text-xl leading-none tabular-nums sm:text-2xl sm:leading-none">
                  {formatScore10(score)}/10
                </span>
              </span>
              <span
                className={`hidden items-center gap-1 text-[#fbbf24] ${
                  combo >= 2 ? 'min-[480px]:flex' : 'min-[390px]:flex'
                }`}
              >
                <PixelCoinIcon className="h-4 w-4 shrink-0" />
                <span className="font-[family-name:var(--font-pixel)] text-xl leading-none tabular-nums">
                  {coinsCollected}
                </span>
                <span className="sr-only">xu</span>
              </span>
              {combo >= 2 && (
                <PixelBadge variant="gold" size="sm" className="shrink-0 px-1! sm:px-2!">
                  <span className="sr-only sm:not-sr-only">COMBO</span>
                  <span className="font-[family-name:var(--font-pixel)] text-lg leading-none tabular-nums">
                    x{combo}
                  </span>
                </PixelBadge>
              )}
            </div>

            {/* The 44px buttons extend through the padding of the 30px track. */}
            <div className="flex h-[30px] items-center gap-0.5 shrink-0 sm:gap-1.5">
              <button
                type="button"
                aria-label="Nhiệm vụ 3 sao"
                aria-expanded={missionsOpen}
                aria-controls={missionsOpen ? 'stage-mission-drawer' : undefined}
                disabled={runStatus !== 'playing' || isModalOpen || entrancePhase !== 'hidden'}
                onClick={(event) => {
                  if (entranceLockedRef.current || isWrongModalPendingRef.current) return;
                  if (event.detail) event.currentTarget.blur();
                  setMissionsOpen((open) => !open);
                }}
                className="inline-flex h-11 cursor-pointer items-center active:translate-y-[2px]"
              >
                <MissionBadges missions={missionProgress.missions} />
              </button>
              {totalQuestions > 0 && (
                <span className="hidden items-center gap-1 font-heading text-[13px] leading-[1.4] font-bold whitespace-nowrap min-[460px]:flex sm:text-sm">
                  Câu
                  <span className="font-[family-name:var(--font-pixel)] text-xl leading-none text-[#fde68a] tabular-nums">
                    {displayQuestionNum}/{totalQuestions}
                  </span>
                </span>
              )}
              <button
                type="button"
                onClick={handleToggleSound}
                aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                className="grid h-11 w-11 cursor-pointer place-items-center rounded-[2px] active:translate-y-[2px]"
              >
                <span className="rpg-btn-tile grid h-[30px] w-10 place-items-center">
                  {muted ? <VolumeX size={18} className="text-[#9f1239]" /> : <Volume2 size={18} />}
                </span>
              </button>
              <button
                type="button"
                aria-label={exitLabel ?? 'Thoát về bản đồ'}
                title={exitLabel ?? 'Thoát về bản đồ'}
                disabled={runStatus === 'submitting_result' || retryingSync}
                onClick={() => {
                  if (runStatusRef.current === 'dying') worldRef.current = null;
                  playClick();
                  onExitToMap();
                }}
                className="grid h-11 w-11 cursor-pointer place-items-center rounded-[2px] active:translate-y-[2px]"
              >
                <span className="rpg-btn-gold grid h-[30px] w-10 place-items-center">
                  <ArrowLeft size={18} strokeWidth={3} />
                </span>
              </button>
            </div>
          </div>

          {missionsOpen && runStatus === 'playing' && !isModalOpen ? (
            <div
              id="stage-mission-drawer"
              role="region"
              aria-label="Tiến độ nhiệm vụ 3 sao"
              tabIndex={0}
              className="stage-hud-panel pointer-events-auto border-2 border-[#241307] bg-[#fff8e7] px-2 py-1 text-[#241307] shadow-[inset_2px_2px_0_#ffffff,0_3px_0_#472817]"
            >
              <div className="mb-1 flex items-center gap-2">
                <span className="hidden sm:contents">
                  <MissionGuidePortrait name={npcName} src={npcAvatarUrl} small />
                  <PixelBadge variant="royal" className="mastery-guide">Nhiệm vụ</PixelBadge>
                </span>
                {missionMetrics(false)}
              </div>
              <MissionChecklist missions={missionProgress.missions} wide />
            </div>
          ) : (runStatus === 'playing' || runStatus === 'dying') &&
            !isTypingPanelOpen &&
            ((activeQuestion && !activeBayCompleted) || feedbackToast) && (
              <PixelFrame
                variant="parchment"
                withCorners={false}
                className={`stage-hud-panel pointer-events-auto px-2.5 sm:px-3.5 ${
                  activeQuestion && !activeBayCompleted
                    ? 'py-1.5 sm:py-2'
                    : 'flex justify-center py-1'
                }`}
              >
                {activeQuestion && !activeBayCompleted ? (
                  <>
                    <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 sm:gap-1.5">
                      <PixelBadge variant="wood" size="sm" className="text-[13px]! max-sm:px-1!">
                        {questionModeLabel}
                      </PixelBadge>
                      {activeBayIsBoss && (
                        <PixelBadge variant="crimson" size="sm" className="text-[13px]! max-sm:px-1!">
                          TRÙM
                        </PixelBadge>
                      )}
                      {activeQuestion.questionType === 'typing' ? (
                        <button
                          type="button"
                          disabled={runStatus !== 'playing' || isModalOpen || entrancePhase !== 'hidden'}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            openTypingPanel(activeBayIndex);
                          }}
                          className={`relative flex h-6 cursor-pointer items-center justify-center gap-1 rounded-[2px] px-2 text-[13px] leading-[1.4] font-extrabold after:absolute after:-inset-y-3 after:inset-x-0 ${
                            nearTypingBayIndex === activeBayIndex
                              ? 'rpg-btn-emerald'
                              : 'rpg-btn-gold'
                          }`}
                        >
                          <Keyboard size={14} strokeWidth={2.5} />
                          <span>Gõ đáp án</span>
                          {nearTypingBayIndex === activeBayIndex && (
                            <kbd className="hidden text-[11px] sm:inline">
                              [Enter]
                            </kbd>
                          )}
                        </button>
                      ) : wordOrderLine ? (
                        <div className="order-last w-full rounded-[2px] border border-[#047857] bg-[#ecfdf5] px-1.5 text-[13px] leading-[1.35] font-bold wrap-anywhere text-[#241307] sm:order-none sm:min-w-0 sm:flex-1 sm:text-sm">
                          Đã ghép: {wordOrderLine}
                        </div>
                      ) : (
                        <span className="hidden items-center gap-1 text-[13px] leading-[1.4] font-bold text-[#241307] sm:flex">
                          {answerBadges.map((badge, index) => (
                            <kbd key={badge} className="rounded-[2px] border border-[#78350f] bg-[#fef3c7] px-1 shadow-[0_1px_0_#78350f]">
                              {index + 1}·{badge}
                            </kbd>
                          ))}
                          <span className="hidden lg:inline">hoặc chạm ô</span>
                        </span>
                      )}
                      {feedbackChip}
                      <button
                        type="button"
                        disabled={runStatus !== 'playing' || isModalOpen || entrancePhase !== 'hidden'}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          handleSpeakCurrentQuestion();
                        }}
                        aria-label="Nghe đọc câu hỏi tiếng Anh (Phím R)"
                        className="rpg-btn-royal relative ml-auto flex h-6 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-[2px] px-2 text-[13px] leading-[1.4] font-bold after:absolute after:-inset-y-3 after:inset-x-0"
                      >
                        <Volume2 size={16} strokeWidth={2.5} />
                        <span className="hidden sm:inline">Nghe đọc [R]</span>
                      </button>
                    </div>
                    <p className="mt-0.5 text-[15px] sm:text-[18px] md:text-[20px] font-bold leading-[1.4] wrap-anywhere text-[#241307]">
                      {activeQuestion.prompt}
                    </p>
                  </>
                ) : feedbackChip}
              </PixelFrame>
            )}
        </div>
        </header>
      )}

      <ModalShell
        open={isExplanationModalOpen}
        onClose={dismissHintBubble}
        size="md"
        variant="parchment"
        title="Cùng cô tìm manh mối"
        footer={
          <PixelButton variant="gold" size="md" className="w-full" onClick={dismissHintBubble}>
            Tiếp tục chinh phục
          </PixelButton>
        }
      >
        {hintBubble && (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <MissionGuidePortrait name={npcName} src={npcAvatarUrl} />
              <div className="flex min-w-0 flex-wrap gap-1.5 wrap-anywhere">
                {!hintBubble.tutor && <PixelBadge variant="wood" className="text-sm! leading-relaxed!">
                  {hintBadge.labelVi}
                </PixelBadge>}
                {hintBubble.wrongAnswer && (
                  <PixelBadge variant="crimson">Chưa khớp: {hintBubble.wrongAnswer}</PixelBadge>
                )}
              </div>
            </div>
            {hintBubble.tutor ? <SocraticTutorCard key={hintBubble.questionId} data={hintBubble.tutor} /> : (
              <p aria-live="polite" className="text-[15px] leading-relaxed font-semibold wrap-anywhere text-[#241307]">
                {hintBubble.tipText}
              </p>
            )}
            {hintBubble.aiError && <p role="alert" className="text-sm text-rose-900">{hintBubble.aiError}</p>}
            {!hintBubble.tutor && (
              <PixelButton
                silent
                variant="royal"
                type="button"
                disabled={hintBubble.loadingAi}
                onClick={handleAskTeacherAi}
              >
                <Sparkles size={16} />
                {hintBubble.loadingAi ? 'Cô đang tìm manh mối…' : 'Hỏi Cô Giáo AI [H]'}
              </PixelButton>
            )}
          </div>
        )}
      </ModalShell>

      <TypingAnswerPanel
        open={isTypingPanelOpen}
        question={
          activeQuestion?.questionType === 'typing' && !activeBayCompleted
            ? activeQuestion
            : null
        }
        questionNumber={displayQuestionNum}
        totalQuestions={totalQuestions}
        isBoss={activeBayIsBoss}
        heartsLeft={hearts}
        feedback={
          typingFeedback &&
          activeQuestion &&
          typingFeedback.questionId === activeQuestion.id
            ? typingFeedback
            : null
        }
        onSubmit={handleSubmitTypingAnswer}
        onClose={() => closeTypingPanel({ restoreFocus: true })}
        onSpeakPrompt={() => handleSpeakCurrentQuestion(true)}
        onAskAi={handleAskTypingTeacherAi}
      />

      {showCombatHud && (
        <TouchGamepad
          disabled={runStatus !== 'playing' || isModalOpen || entrancePhase !== 'hidden'}
          hidden={isTypingPanelOpen}
          onLeftChange={(pressed) => {
            touchLeftRef.current = pressed && !entranceLockedRef.current && !isWrongModalPendingRef.current;
          }}
          onRightChange={(pressed) => {
            touchRightRef.current = pressed && !entranceLockedRef.current && !isWrongModalPendingRef.current;
          }}
          onJumpPress={() => {
            if (entranceLockedRef.current || isWrongModalPendingRef.current) return;
            if (!touchJumpHeldRef.current) {
              jumpQueuedRef.current = true;
            }
            touchJumpHeldRef.current = true;
          }}
          onJumpRelease={() => {
            touchJumpHeldRef.current = false;
          }}
        />
      )}

      {(runStatus === 'loading' || runStatus === 'error' || entrancePhase !== 'hidden') && (
        <ChapterEntranceScreen
          stage={stage}
          player={player}
          exiting={runStatus === 'playing' && entrancePhase === 'exiting'}
          errorBackdropOnly={runStatus === 'error'}
          muted={muted}
          onToggleSound={() => handleToggleSound()}
          onExitToMap={onExitToMap}
        />
      )}

      <ModalShell
        open={runStatus === 'error'}
        onClose={onExitToMap}
        size="md"
        variant="parchment"
        eyebrow="Lỗi kết nối ải"
        title="Chưa tải được màn chơi"
        closeLabel={exitLabel ?? 'Về bản đồ'}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <PixelButton variant="gold" onClick={loadStageQuestions}>
              <PixelRetryIcon /> Thử lại
            </PixelButton>
            <PixelButton variant="wood" onClick={onExitToMap}>
              <PixelMapSignIcon /> {exitLabel ?? 'Bản Đồ'}
            </PixelButton>
          </div>
        }
      >
        <p className="font-semibold wrap-anywhere text-[#241307]">{loadError}</p>
      </ModalShell>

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

      {runStatus === 'defeat' && (
        <ModalShell
          open
          onClose={closeResult}
          closeOnBackdrop={!pendingSync && !retryingSync}
          size="md"
          variant="parchment"
          eyebrow={stage.title}
          title={
            nearGoal
              ? 'Ngã Ngựa Ngay Sát Cổng Thành!'
              : clearedBaysCount === 0
                ? 'Vấp Ngã Ngay Chốt Chặn Đầu!'
                : 'Gục Ngã Giữa Đường Công Thành!'
          }
          closeLabel={exitLabel ?? 'Về bản đồ'}
          footer={
            <div className="grid grid-cols-2 gap-2">
              <PixelButton silent variant="gold" disabled={retryingSync} onClick={handleRetryStage} className="px-2!">
                <PixelRetryIcon /> Phục Chiến
                {!pendingSync && <kbd className="hidden text-xs sm:inline">[Enter]</kbd>}
              </PixelButton>
              <PixelButton variant="wood" disabled={retryingSync} onClick={onExitToMap} className="px-2!">
                <PixelMapSignIcon /> {exitLabel ?? 'Rút Về Bản Đồ'}
              </PixelButton>
            </div>
          }
        >
          {/* 16-bit Night-Stone Stage Diorama */}
          <div className="border-2 border-[#180c06] bg-[#131b2e] px-3 pt-2.5 pb-2.5 text-[#fef3c7] shadow-[inset_0_2px_0_#090d16]">
            <div className="flex items-end justify-between gap-2">
              {/* Fallen Knight Plinth */}
              <div className="flex items-center gap-2 min-w-0">
                <div className="relative flex h-13 w-13 shrink-0 items-center justify-center border-2 border-[#090d16] bg-[#1e293b] p-1 shadow-[inset_1px_1px_0_#334155]">
                  <img
                    src={knightSprite}
                    alt={player.displayName}
                    className="pixel-art h-10 w-10 object-contain"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <span className="absolute -top-2 -right-2">
                    <PixelBrokenHeartCrest />
                  </span>
                </div>
                <div className="min-w-0 text-left">
                  <p className="wrap-anywhere text-xs font-extrabold text-[#f8fafc]">
                    {player.displayName}
                  </p>
                  <p className="text-xs font-bold text-[#fda4af] tabular-nums">
                    0 / {MAX_HEARTS} TIM
                  </p>
                </div>
              </div>

              {/* Stage Guardian & Castle Flag */}
              <div className="flex shrink-0 items-end gap-1.5">
                <div className="text-right">
                  <p className="font-[family-name:var(--font-pixel)] text-lg leading-none text-[#fbbf24] tabular-nums">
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
                    style={{ imageRendering: 'pixelated' }}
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
          <div className="mt-3 flex items-center gap-3">
            <PixelHearts heartsLeft={0} maxHearts={MAX_HEARTS} />
            <p className="text-sm font-bold text-[#5c3a1e]">
              {nearGoal
                ? `Chỉ còn đúng ${remainingGates} cổng cuối là vượt qua ${stage.monsterName}.`
                : `Đã phá ${clearedBaysCount}/${totalQuestions} cổng phòng thủ của ${stage.monsterName}.`}
            </p>
          </div>
          {/* Single Carved Loot Ledger Ribbon */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-2 border-[#180c06] bg-[#f3dfc1] px-3 py-1.5 text-xs font-extrabold text-[#2b170a] shadow-[inset_1px_1px_0_#fffdf7]">
            <span className="text-[#6b4220]">Chiến lợi phẩm</span>
            <span className="inline-flex items-center gap-2 tabular-nums">
              <span className="inline-flex items-center gap-1 text-[#92400e]">
                <PixelCoinIcon />
                <span>{coinsCollected} xu</span>
              </span>
              <span className="text-[#b48a54]">·</span>
              <span className="text-[#065f46]">
                {formatScore10(score)} / 10 điểm
              </span>
            </span>
          </div>
          {syncNotice}
        </ModalShell>
      )}

      {runStatus === 'victory' && finalResult && (
        <ModalShell
          open
          onClose={closeResult}
          closeOnBackdrop={!pendingSync && !retryingSync}
          size="md"
          variant="parchment"
          eyebrow={stage.title}
          title="Chiến Thắng Vẻ Vang!"
          closeLabel={exitLabel ?? 'Về bản đồ'}
          footer={
            <div className="space-y-2.5">
              <PixelButton
                variant="gold"
                className="w-full"
                disabled={retryingSync}
                onClick={onNextStage ?? onExitToMap}
              >
                <Play size={16} className="shrink-0" />
                <span className="min-w-0 wrap-anywhere">
                  {nextStageTitle ? `Ải Tiếp Theo: ${nextStageTitle}` : (exitLabel ?? 'Về Bản Đồ Vương Quốc')}
                </span>
                {!pendingSync && <kbd className="hidden text-xs sm:inline">[Enter]</kbd>}
              </PixelButton>
              <div className={`grid gap-2 ${nextStageTitle ? 'grid-cols-3' : 'grid-cols-2'}`}>
                <PixelButton silent variant="tile" size="sm" className="min-h-11 px-1!" disabled={retryingSync} onClick={handleRetryStage}>
                  <PixelRetryIcon /> Chơi Lại
                </PixelButton>
                {nextStageTitle && (
                  <PixelButton variant="tile" size="sm" className="min-h-11 px-1!" disabled={retryingSync} onClick={onExitToMap}>
                    <PixelMapSignIcon /> {exitLabel ?? 'Bản Đồ'}
                  </PixelButton>
                )}
                {retryingSync ? (
                  <PixelButton variant="royal" size="sm" className="min-h-11 px-1!" disabled>
                    <Trophy size={16} className="shrink-0" /> Xếp Hạng
                  </PixelButton>
                ) : submitBattle ? (
                  <PixelButton variant="royal" size="sm" className="min-h-11 px-1!" onClick={onExitToMap}>
                    <Trophy size={16} className="shrink-0" /> Xếp Hạng
                  </PixelButton>
                ) : (
                  <Link
                    href="/leaderboard"
                    onClick={() => playClick()}
                    className="rpg-btn-royal inline-flex min-h-11 items-center justify-center gap-1 rounded-[2px] px-1 text-center font-heading text-[13px] font-extrabold"
                  >
                    <Trophy size={16} className="shrink-0" /> Xếp Hạng
                  </Link>
                )}
              </div>
            </div>
          }
        >
          <div className="flex flex-wrap items-center justify-center gap-3">
            <div className="rpg-wood-slim flex px-4 py-2">
              <PixelStars stars={finalResult.stars} size="lg" />
            </div>
            {finalResult.isNewRecord && (
              <PixelBadge variant="gold" icon={<Sparkles size={16} />}>KỶ LỤC MỚI!</PixelBadge>
            )}
          </div>
          <section className="mt-3 space-y-2 border-2 border-[#241307] bg-[#fff8e7] p-2.5 text-[#241307] shadow-[inset_2px_2px_0_#ffffff,0_3px_0_#92501c]">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h3 className="text-base leading-[1.4] font-extrabold">Nhiệm vụ 3 sao</h3>
              {chestOpened && (
                <PixelBadge variant="gold" icon={<PixelCoinIcon />}>Rương Hoàng Gia</PixelBadge>
              )}
            </div>
            <MissionChecklist missions={finalResult.missions} />
            {missionMetrics(true)}
          </section>
          <div className="mt-4 grid grid-cols-2 gap-2 text-left">
            <div className="border-2 border-[#1e0f07] bg-[#1e293b] p-2.5 text-[#fef3c7] shadow-[inset_2px_2px_0_#334155]">
              <p className="text-xs font-bold text-[#94a3b8]">
                Điểm đạt được
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-[#34d399] tabular-nums">
                {formatScore10(finalResult.runScore)} / 10 điểm
              </p>
              <p className="inline-flex items-center gap-1 text-xs font-bold text-[#fbbf24] tabular-nums">
                <PixelCoinIcon />
                <span>{coinsCollected} xu nhặt trong ải</span>
              </p>
            </div>

            <div className="border-2 border-[#1e0f07] bg-[#1e293b] p-2.5 text-[#fef3c7] shadow-[inset_2px_2px_0_#334155]">
              <p className="text-xs font-bold text-[#94a3b8]">
                Độ chính xác
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-[#fde68a] tabular-nums">
                {accuracyPercent}%
              </p>
              <p className="text-xs font-bold text-[#cbd5e1] tabular-nums">
                Đúng {finalResult.correctCount}/{finalResult.totalQuestions} câu
              </p>
            </div>

            <div className="col-span-2 flex items-center justify-between gap-2 border-2 border-[#b45309] bg-[#fef3c7] px-3 py-2 text-[#1c130c] shadow-[inset_2px_2px_0_#ffffff]">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#78350f]">
                  Danh hiệu Hoàng Gia
                </p>
                <p className="flex items-center gap-1.5 text-sm font-extrabold text-[#1c130c]">
                  <Crown className="h-4 w-4 shrink-0 text-[#d97706]" strokeWidth={2.5} />
                  <span className="wrap-anywhere">{finalResult.rank.titleVi}</span>
                </p>
              </div>
              <div className="text-right text-xs font-extrabold text-[#0369a1] tabular-nums">
                <p>Điểm TB: {formatScore10(finalResult.totalScore)} / 10</p>
                <p className="text-xs text-[#78350f]">
                  Hạng #{finalResult.position}
                </p>
              </div>
            </div>
          </div>
          {syncNotice}
        </ModalShell>
      )}
    </div>
  );
}
