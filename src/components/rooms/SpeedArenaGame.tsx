'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  Keyboard,
  RotateCcw,
  Swords,
  Timer,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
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
} from '@/lib/audio/sound-8bit';
import { isTtsSupported, speakEnglish, stopSpeaking } from '@/lib/audio/tts';
import { getAvatarSpriteUrl, getMonsterSpriteUrl } from '@/lib/constants';
import { computeScore10, formatScore10, roundScore10 } from '@/lib/ranking';
import {
  PixelBadge,
  PixelButton,
  PixelFrame,
  PixelHearts,
  PixelInput,
} from '@/components/pixel/PixelFrame';
import type {
  CompleteStageGameRoomRequest,
  CompleteStageGameRoomResponse,
  RoomPlayerProfile,
  StageGameRoomDetail,
} from '@/types/game-room';
import type { BattleAnswerSubmission, QuestionItem } from '@/types/kingdom';
import {
  SPEED_ARENA_MAX_HEARTS,
  SPEED_ARENA_QUESTION_MS,
  assembleLetterTilesAnswer,
  assembleWordTokensAnswer,
  buildLocalSpeedRaidResult,
  computeBossHpState,
  evaluateSpeedArenaAnswer,
  resolveSpeedQuestionMode,
} from './speed-arena-helpers';

export * from './speed-arena-helpers';

export interface SpeedArenaGameProps {
  room: StageGameRoomDetail;
  player: RoomPlayerProfile;
  questions: QuestionItem[];
  questionTimerMs?: number;
  exitLabel?: string;
  onExitToBoard?: () => void;
  submitCompletion?: (
    payload: CompleteStageGameRoomRequest,
  ) => Promise<CompleteStageGameRoomResponse>;
  onComplete: (result: CompleteStageGameRoomResponse) => void;
}

interface ArenaParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface AnswerFeedbackState {
  isCorrect: boolean;
  timedOut: boolean;
  submittedAnswer: string;
  earnedPoints: number;
  question: QuestionItem;
}

const CANVAS_W = 320;
const CANVAS_H = 104;
const AUTO_ADVANCE_CORRECT_MS = 1800;

function drawProceduralKnight(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bob: number,
  flashHurt: boolean,
) {
  const px = Math.round(x);
  const py = Math.round(y + bob);
  // Shadow
  ctx.fillStyle = 'rgba(9, 13, 22, 0.55)';
  ctx.fillRect(px + 3, Math.round(y) + 27, 20, 3);

  // Boots
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(px + 5, py + 23, 5, 5);
  ctx.fillRect(px + 14, py + 23, 5, 5);

  // Cape
  ctx.fillStyle = flashHurt ? '#fda4af' : '#be123c';
  ctx.fillRect(px + 1, py + 11, 5, 13);

  // Armor torso
  ctx.fillStyle = flashHurt ? '#fff1f2' : '#38bdf8';
  ctx.fillRect(px + 5, py + 11, 14, 12);
  ctx.fillStyle = '#bae6fd';
  ctx.fillRect(px + 6, py + 12, 10, 3);

  // Helmet & visor
  ctx.fillStyle = flashHurt ? '#ffe4e6' : '#e2e8f0';
  ctx.fillRect(px + 6, py + 2, 12, 10);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(px + 11, py + 6, 6, 3);
  // Plume
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(px + 7, py - 1, 7, 3);

  // Sword
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(px + 19, py + 14, 4, 3);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(px + 22, py + 6, 3, 11);
}

function drawProceduralBoss(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bob: number,
  flashHit: boolean,
  defeated: boolean,
) {
  const px = Math.round(x);
  const py = Math.round(y + bob + (defeated ? 6 : 0));

  ctx.fillStyle = 'rgba(9, 13, 22, 0.6)';
  ctx.fillRect(px + 2, Math.round(y) + 33, 30, 4);

  // Horns
  ctx.fillStyle = flashHit ? '#ffffff' : '#fbbf24';
  ctx.fillRect(px + 4, py, 4, 6);
  ctx.fillRect(px + 24, py, 4, 6);

  // Body
  ctx.fillStyle = flashHit ? '#ffffff' : defeated ? '#475569' : '#7c3aed';
  ctx.fillRect(px + 4, py + 6, 24, 24);
  ctx.fillStyle = flashHit ? '#fef08a' : defeated ? '#334155' : '#a78bfa';
  ctx.fillRect(px + 6, py + 8, 18, 5);

  // Glowing Eyes
  ctx.fillStyle = flashHit ? '#dc2626' : '#fde047';
  ctx.fillRect(px + 8, py + 13, 4, 4);
  ctx.fillRect(px + 18, py + 13, 4, 4);

  // Fangs / Mouth
  ctx.fillStyle = '#1e1b4b';
  ctx.fillRect(px + 9, py + 20, 12, 4);
  ctx.fillStyle = '#fff8e7';
  ctx.fillRect(px + 10, py + 20, 2, 2);
  ctx.fillRect(px + 18, py + 20, 2, 2);

  // Feet
  ctx.fillStyle = '#2e1065';
  ctx.fillRect(px + 6, py + 30, 7, 4);
  ctx.fillRect(px + 19, py + 30, 7, 4);
}

export function SpeedArenaGame({
  room,
  player,
  questions,
  questionTimerMs = SPEED_ARENA_QUESTION_MS,
  exitLabel = 'Xem Bảng Vàng Phòng',
  onExitToBoard,
  submitCompletion,
  onComplete,
}: SpeedArenaGameProps) {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [heartsLeft, setHeartsLeft] = useState<number>(SPEED_ARENA_MAX_HEARTS);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [liveScore, setLiveScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answers, setAnswers] = useState<BattleAnswerSubmission[]>([]);

  // Per-question interactive input states
  const [pickedTokenIndices, setPickedTokenIndices] = useState<number[]>([]);
  const [pickedTileIndices, setPickedTileIndices] = useState<number[]>([]);
  const [typedText, setTypedText] = useState('');
  const [useKeyboardFallback, setUseKeyboardFallback] = useState(false);

  // Timer & combat feedback state
  const [remainingMs, setRemainingMs] = useState(questionTimerMs);
  const [feedback, setFeedback] = useState<AnswerFeedbackState | null>(null);
  const [combatPose, setCombatPose] = useState<'idle' | 'slash' | 'hurt'>('idle');
  const [submittingRun, setSubmittingRun] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(false);
  const [ttsReady, setTtsReady] = useState<boolean>(false);

  // Refs for frame-accurate timing & canvas animation
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const knightImgRef = useRef<HTMLImageElement | null>(null);
  const bossImgRef = useRef<HTMLImageElement | null>(null);
  const particlesRef = useRef<ArenaParticle[]>([]);
  const animActionRef = useRef<{ kind: 'idle' | 'slash' | 'hurt'; untilMs: number }>({
    kind: 'idle',
    untilMs: 0,
  });

  const questionStartMsRef = useRef<number>(Date.now());
  const accumulatedActiveMsRef = useRef<number>(0);
  const answeredCurrentRef = useRef<boolean>(false);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const mountedRef = useRef<boolean>(true);

  const currentQuestion: QuestionItem | null = questions[questionIndex] ?? null;
  const resolvedMode = useMemo(
    () => (currentQuestion ? resolveSpeedQuestionMode(currentQuestion) : null),
    [currentQuestion],
  );

  const bossHp = useMemo(
    () => computeBossHpState(questions.length, correctCount),
    [questions.length, correctCount],
  );

  useEffect(() => {
    mountedRef.current = true;
    setMuted(isSoundMuted());
    setTtsReady(isTtsSupported());

    const handleMute = (event: Event) => {
      const detail = (event as CustomEvent<boolean>).detail;
      setMuted(typeof detail === 'boolean' ? detail : isSoundMuted());
    };
    window.addEventListener(SOUND_MUTE_EVENT, handleMute);

    return () => {
      mountedRef.current = false;
      stopSpeaking();
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
      }
      window.removeEventListener(SOUND_MUTE_EVENT, handleMute);
    };
  }, []);

  // Preload Knight & Boss sprites for the 16-bit canvas header
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const knightImg = new window.Image();
    knightImg.decoding = 'async';
    knightImg.src = player.avatarUrl || getAvatarSpriteUrl(String(player.avatarId));
    knightImg.onload = () => {
      knightImgRef.current = knightImg;
    };

    const bossImg = new window.Image();
    bossImg.decoding = 'async';
    bossImg.src = room.monsterSpriteUrl || getMonsterSpriteUrl(room.monsterSprite);
    bossImg.onload = () => {
      bossImgRef.current = bossImg;
    };
  }, [player.avatarId, player.avatarUrl, room.monsterSprite, room.monsterSpriteUrl]);

  // Spawn crisp integer-snapped pixel particles on hit / hurt
  const spawnBurst = useCallback((target: 'boss' | 'knight') => {
    const originX = target === 'boss' ? 236 : 80;
    const originY = 58;
    const palette =
      target === 'boss'
        ? ['#fde047', '#38bdf8', '#ffffff', '#fb923c']
        : ['#fb7185', '#e11d48', '#fef08a'];

    const next: ArenaParticle[] = [];
    for (let i = 0; i < 16; i += 1) {
      const angle = (Math.PI * 2 * i) / 16;
      const speed = 1.1 + (i % 4) * 0.65;
      next.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        size: i % 3 === 0 ? 3 : 2,
        color: palette[i % palette.length],
        life: 0,
        maxLife: 18 + (i % 8),
      });
    }
    particlesRef.current = [...particlesRef.current.slice(-24), ...next];
  }, []);

  // Crisp 16-bit integer-snapped <canvas> render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    let rafId = 0;
    let tick = 0;

    const renderFrame = () => {
      tick += 1;
      const now = Date.now();
      ctx.imageSmoothingEnabled = false;

      // 1. Night-stone sky gradient bands (crisp integer bands)
      ctx.fillStyle = '#0c1324';
      ctx.fillRect(0, 0, CANVAS_W, 42);
      ctx.fillStyle = '#141e36';
      ctx.fillRect(0, 42, CANVAS_W, 38);

      // Stepped pixel stars
      const starCoords = [
        [24, 14],
        [68, 22],
        [116, 11],
        [164, 19],
        [204, 12],
        [258, 20],
        [296, 13],
      ];
      for (let i = 0; i < starCoords.length; i += 1) {
        const twinkle = (Math.floor(tick / 20) + i) % 3 === 0;
        ctx.fillStyle = twinkle ? '#fde68a' : '#64748b';
        ctx.fillRect(starCoords[i][0], starCoords[i][1], twinkle ? 2 : 1, twinkle ? 2 : 1);
      }

      // Distant castle battlements
      ctx.fillStyle = '#1e293b';
      for (let bx = 0; bx < CANVAS_W; bx += 16) {
        ctx.fillRect(bx, 60, 10, 20);
        ctx.fillRect(bx + 10, 66, 6, 14);
      }

      // 2-frame stepped wall torches
      const flameStep = Math.floor(tick / 12) % 2;
      for (const tx of [42, 160, 278]) {
        ctx.fillStyle = '#5c351f';
        ctx.fillRect(tx, 52, 3, 10);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(tx - 1, 47 + flameStep, 5, 5);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(tx, 49, 3, 3 - flameStep);
      }

      // 2. Top-left directional shaded dungeon floor tiles
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 80, CANVAS_W, 24);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(0, 80, CANVAS_W, 2);
      for (let tx = 0; tx < CANVAS_W; tx += 20) {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(tx + 1, 80, 17, 1);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(tx, 80, 1, 24);
        ctx.fillRect(tx, 92, 20, 1);
      }

      const activeAnim =
        now < animActionRef.current.untilMs ? animActionRef.current.kind : 'idle';
      const knightBob = activeAnim === 'idle' ? (Math.floor(tick / 16) % 2 === 0 ? 0 : -1) : 0;
      const bossBob = activeAnim === 'idle' ? (Math.floor((tick + 8) / 18) % 2 === 0 ? 0 : -2) : 0;

      const knightLungeX =
        activeAnim === 'slash' ? 22 : activeAnim === 'hurt' ? -5 : 0;
      const bossRecoilX =
        activeAnim === 'slash' ? 6 : activeAnim === 'hurt' ? -14 : 0;

      const knightBaseX = Math.round(56 + knightLungeX);
      const knightBaseY = 46;
      const bossBaseX = Math.round(220 + bossRecoilX);
      const bossBaseY = 40;

      // 3. Draw Knight (loaded bitmap snapped to integers, or procedural fallback)
      const kImg = knightImgRef.current;
      if (kImg && kImg.complete && kImg.naturalWidth > 0) {
        ctx.fillStyle = 'rgba(9, 13, 22, 0.55)';
        ctx.fillRect(knightBaseX + 6, 78, 24, 3);
        ctx.drawImage(
          kImg,
          knightBaseX,
          Math.round(knightBaseY + knightBob),
          36,
          36,
        );
      } else {
        drawProceduralKnight(
          ctx,
          knightBaseX + 4,
          knightBaseY + 6,
          knightBob,
          activeAnim === 'hurt',
        );
      }

      // 4. Draw Stage Boss (loaded bitmap snapped to integers, or procedural fallback)
      const bossDefeated = bossHp.currentHp <= 0;
      const bImg = bossImgRef.current;
      if (bImg && bImg.complete && bImg.naturalWidth > 0) {
        ctx.fillStyle = 'rgba(9, 13, 22, 0.6)';
        ctx.fillRect(bossBaseX + 6, 78, 32, 4);
        ctx.save();
        if (bossDefeated) {
          ctx.globalAlpha = 0.45;
        }
        ctx.drawImage(
          bImg,
          bossBaseX,
          Math.round(bossBaseY + bossBob + (bossDefeated ? 5 : 0)),
          42,
          42,
        );
        if (activeAnim === 'slash') {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.fillRect(bossBaseX + 4, Math.round(bossBaseY + bossBob + 4), 34, 34);
        }
        ctx.restore();
      } else {
        drawProceduralBoss(
          ctx,
          bossBaseX + 4,
          bossBaseY + 6,
          bossBob,
          activeAnim === 'slash',
          bossDefeated,
        );
      }

      // 5. Pixel Sword Slash Arc on active hit
      if (activeAnim === 'slash') {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(bossBaseX - 8, 46, 4, 24);
        ctx.fillRect(bossBaseX - 4, 42, 6, 4);
        ctx.fillRect(bossBaseX - 4, 70, 6, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bossBaseX - 6, 48, 2, 20);
      } else if (activeAnim === 'hurt') {
        ctx.fillStyle = 'rgba(225, 29, 72, 0.25)';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }

      // 6. Step & draw integer-snapped pixel particles
      const alive: ArenaParticle[] = [];
      for (const p of particlesRef.current) {
        const nextLife = p.life + 1;
        if (nextLife < p.maxLife) {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.14;
          p.life = nextLife;
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
          alive.push(p);
        }
      }
      particlesRef.current = alive;

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [bossHp.currentHp]);

  // Reset per-question inputs whenever questionIndex changes
  useEffect(() => {
    answeredCurrentRef.current = false;
    questionStartMsRef.current = Date.now();
    setPickedTokenIndices([]);
    setPickedTileIndices([]);
    setTypedText('');
    setUseKeyboardFallback(false);
    setRemainingMs(questionTimerMs);
    setFeedback(null);
    setCombatPose('idle');
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, [questionIndex, questionTimerMs]);

  const finishRaidAndSubmit = useCallback(
    async (
      finalAnswers: BattleAnswerSubmission[],
      finalHearts: number,
      finalMaxCombo: number,
      finalCorrectCount: number,
    ) => {
      stopSpeaking();
      setSubmittingRun(true);
      setSyncError(null);

      const timeSpentMs = Math.max(1, Math.round(accumulatedActiveMsRef.current));
      if (finalHearts > 0 && finalCorrectCount > 0) {
        playVictoryFanfare();
      } else {
        playDefeat();
      }

      const payload: CompleteStageGameRoomRequest = {
        playerToken: player.playerToken,
        answers: finalAnswers,
        heartsLeft: Math.max(0, finalHearts),
        maxCombo: finalMaxCombo,
        timeSpentMs,
      };

      try {
        let result: CompleteStageGameRoomResponse;
        if (submitCompletion) {
          result = await submitCompletion(payload);
        } else {
          const res = await fetch(
            `/api/rooms/${encodeURIComponent(room.roomCode)}/complete`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            },
          );
          const data = (await res.json().catch(() => ({}))) as
            | CompleteStageGameRoomResponse
            | { error?: string };

          if (!res.ok) {
            throw new Error(
              ('error' in data && data.error) ||
                'Không thể lưu điểm trận Tốc Chiến lên Bảng Vàng Phòng.',
            );
          }
          result = data as CompleteStageGameRoomResponse;
        }

        if (!mountedRef.current) return;
        setSubmittingRun(false);
        onComplete(result);
      } catch (err) {
        if (!mountedRef.current) return;
        setSubmittingRun(false);
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Mất kết nối khi lưu kết quả Tốc Chiến.',
        );
      }
    },
    [onComplete, player.playerToken, room.roomCode, submitCompletion],
  );

  // Refs holding latest totals so advance callback always sees fresh state
  const latestRaidStateRef = useRef({
    answers,
    heartsLeft,
    maxCombo,
    correctCount,
  });
  latestRaidStateRef.current = { answers, heartsLeft, maxCombo, correctCount };

  const handleAdvanceNext = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    stopSpeaking();

    const {
      answers: curAnswers,
      heartsLeft: curHearts,
      maxCombo: curMaxCombo,
      correctCount: curCorrect,
    } = latestRaidStateRef.current;

    const isOutOfHearts = curHearts <= 0;
    const isLastQuestion = questionIndex + 1 >= questions.length;

    if (isOutOfHearts || isLastQuestion) {
      void finishRaidAndSubmit(curAnswers, curHearts, curMaxCombo, curCorrect);
      return;
    }

    setQuestionIndex((prev) => prev + 1);
  }, [finishRaidAndSubmit, questionIndex, questions.length]);

  const commitAnswer = useCallback(
    (rawSubmitted: string, timedOut = false) => {
      if (answeredCurrentRef.current || !currentQuestion) return;
      answeredCurrentRef.current = true;

      const elapsedQuestionMs = Math.max(
        1,
        Math.min(questionTimerMs, Date.now() - questionStartMsRef.current),
      );
      accumulatedActiveMsRef.current += elapsedQuestionMs;

      const cleanSubmitted = timedOut ? '' : rawSubmitted.trim();
      const isCorrect =
        !timedOut && evaluateSpeedArenaAnswer(currentQuestion, cleanSubmitted);

      const nextAnswers: BattleAnswerSubmission[] = [
        ...latestRaidStateRef.current.answers,
        {
          questionId: currentQuestion.id,
          answer: cleanSubmitted,
        },
      ];
      setAnswers(nextAnswers);

      if (isCorrect) {
        const nextCombo = combo + 1;
        const nextMaxCombo = Math.max(maxCombo, nextCombo);
        const nextCorrectCount = correctCount + 1;
        const nextLiveScore = computeScore10(nextCorrectCount, questions.length);
        const pts = roundScore10(Math.max(0, nextLiveScore - liveScore));

        setCombo(nextCombo);
        setMaxCombo(nextMaxCombo);
        setCorrectCount(nextCorrectCount);
        setLiveScore(nextLiveScore);
        setCombatPose('slash');
        animActionRef.current = { kind: 'slash', untilMs: Date.now() + 460 };
        spawnBurst('boss');

        playSwordHit();
        if (nextCombo >= 2) {
          playComboUp();
        }

        latestRaidStateRef.current = {
          answers: nextAnswers,
          heartsLeft,
          maxCombo: nextMaxCombo,
          correctCount: nextCorrectCount,
        };

        setFeedback({
          isCorrect: true,
          timedOut: false,
          submittedAnswer: cleanSubmitted,
          earnedPoints: pts,
          question: currentQuestion,
        });

        // Gentle auto-advance on correct hit so fast raiders stay in flow
        autoAdvanceTimerRef.current = window.setTimeout(() => {
          handleAdvanceNext();
        }, AUTO_ADVANCE_CORRECT_MS);
      } else {
        const nextHearts = Math.max(0, heartsLeft - 1);
        setHeartsLeft(nextHearts);
        setCombo(0);
        setCombatPose('hurt');
        animActionRef.current = { kind: 'hurt', untilMs: Date.now() + 520 };
        spawnBurst('knight');
        playHurt();

        latestRaidStateRef.current = {
          answers: nextAnswers,
          heartsLeft: nextHearts,
          maxCombo,
          correctCount,
        };

        setFeedback({
          isCorrect: false,
          timedOut,
          submittedAnswer: cleanSubmitted,
          earnedPoints: 0,
          question: currentQuestion,
        });
      }
    },
    [
      combo,
      correctCount,
      currentQuestion,
      handleAdvanceNext,
      heartsLeft,
      maxCombo,
      questionTimerMs,
      spawnBurst,
    ],
  );

  // Per-question countdown timer (12s-15s visual bar)
  useEffect(() => {
    if (!currentQuestion || feedback || submittingRun || syncError) return;

    const intervalId = window.setInterval(() => {
      if (answeredCurrentRef.current) return;
      const elapsed = Date.now() - questionStartMsRef.current;
      const left = Math.max(0, questionTimerMs - elapsed);
      setRemainingMs(left);
      if (left <= 0) {
        window.clearInterval(intervalId);
        commitAnswer('', true);
      }
    }, 80);

    return () => window.clearInterval(intervalId);
  }, [commitAnswer, currentQuestion, feedback, questionTimerMs, submittingRun, syncError]);

  // Assemble live preview answer for word_tokens / letter_tiles / typing
  const assembledBuilderAnswer = useMemo(() => {
    if (!currentQuestion || !resolvedMode) return '';
    if (useKeyboardFallback || resolvedMode.mode === 'typing') {
      return typedText;
    }
    if (resolvedMode.mode === 'word_tokens') {
      const words = pickedTokenIndices.map((idx) => resolvedMode.wordTokens[idx] ?? '');
      return assembleWordTokensAnswer(words);
    }
    if (resolvedMode.mode === 'letter_tiles') {
      const chars = pickedTileIndices.map((idx) => resolvedMode.letterTiles[idx] ?? '');
      return assembleLetterTilesAnswer(chars, currentQuestion.correctAnswer);
    }
    return typedText;
  }, [
    currentQuestion,
    pickedTileIndices,
    pickedTokenIndices,
    resolvedMode,
    typedText,
    useKeyboardFallback,
  ]);

  // Keyboard shortcuts: 1-4 for options, Enter for advancing feedback card
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (submittingRun || syncError) return;
      const target = event.target as HTMLElement | null;
      const isInputFocused =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if (feedback) {
        if (event.key === 'Enter') {
          event.preventDefault();
          playClick();
          handleAdvanceNext();
        }
        return;
      }

      if (
        !isInputFocused &&
        resolvedMode?.mode === 'options' &&
        ['1', '2', '3', '4'].includes(event.key)
      ) {
        const idx = Number(event.key) - 1;
        const chosen = resolvedMode.options[idx];
        if (chosen) {
          event.preventDefault();
          playClick();
          commitAnswer(chosen, false);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commitAnswer, feedback, handleAdvanceNext, resolvedMode, submittingRun, syncError]);

  const handleSpeakQuestion = useCallback(
    (q: QuestionItem | null) => {
      if (!q) return;
      if (autoAdvanceTimerRef.current !== null) {
        // Cancel auto-advance if student clicks listen on the feedback card!
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
      playClick();
      speakEnglish(q.ttsText || q.prompt);
    },
    [],
  );

  const timerRatio = Math.max(0, Math.min(1, remainingMs / questionTimerMs));
  const timerSecondsLabel = `${(remainingMs / 1000).toFixed(1)}s`;
  const timerBarColor =
    timerRatio > 0.45
      ? 'bg-[#10b981]'
      : timerRatio > 0.2
        ? 'bg-[#fbbf24]'
        : 'bg-[#e11d48]';

  if (questions.length === 0) {
    return (
      <PixelFrame variant="parchment" className="mx-auto max-w-xl p-6 text-center text-[#1c130c]">
        <p className="font-heading text-lg font-extrabold">
          Ải này chưa có câu hỏi nào để bắt đầu Tốc Chiến.
        </p>
        {onExitToBoard && (
          <PixelButton variant="wood" className="mt-4" onClick={onExitToBoard}>
            <ArrowLeft size={16} /> {exitLabel}
          </PixelButton>
        )}
      </PixelFrame>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
      {/* 1. Compact Top Combat Status Strip */}
      <PixelFrame
        variant="wood"
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <PixelBadge variant="gold" size="sm">
            ⚔️ {player.displayName}
          </PixelBadge>
          <PixelHearts
            heartsLeft={heartsLeft}
            maxHearts={SPEED_ARENA_MAX_HEARTS}
            shaking={combatPose === 'hurt'}
          />
          <PixelBadge
            variant={combo >= 2 ? 'crimson' : 'slate'}
            size="sm"
            icon={<Flame size={13} />}
          >
            Combo x{combo}
          </PixelBadge>
        </div>

        <div className="flex items-center gap-2">
          <PixelBadge variant="royal" size="sm" icon={<Zap size={13} />}>
            {formatScore10(liveScore)}/10
          </PixelBadge>
          <PixelBadge variant="parchment" size="sm">
            Câu {Math.min(questions.length, questionIndex + 1)}/{questions.length}
          </PixelBadge>
          <button
            type="button"
            onClick={() => setMuted(toggleSoundMuted())}
            aria-label={muted ? 'Bật âm thanh 8-bit' : 'Tắt âm thanh 8-bit'}
            title={muted ? 'Bật âm thanh 8-bit' : 'Tắt âm thanh 8-bit'}
            className="rpg-btn-tile grid h-9 w-9 cursor-pointer place-items-center rounded-[2px]"
          >
            {muted ? (
              <VolumeX size={16} className="text-[#fda4af]" />
            ) : (
              <Volume2 size={16} />
            )}
          </button>
          {onExitToBoard && (
            <button
              type="button"
              onClick={() => {
                playClick();
                stopSpeaking();
                onExitToBoard();
              }}
              aria-label={exitLabel}
              title={exitLabel}
              className="rpg-btn-gold grid h-9 w-9 cursor-pointer place-items-center rounded-[2px] text-[#1c130c]"
            >
              <ArrowLeft size={16} strokeWidth={2.8} />
            </button>
          )}
        </div>
      </PixelFrame>

      {/* 2. Crisp 16-bit Integer-Snapped <canvas> Boss Raid Arena Header */}
      <div className="relative overflow-hidden rounded-[2px] border-4 border-[#1b120c] bg-[#0c1324] shadow-[0_6px_0_#090d16]">
        {/* Boss HP Overlay Strip pinned cleanly to top of arena */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#1b120c] bg-[#161f35]/95 px-3 py-1.5 text-xs">
          <div className="flex items-center gap-2 font-heading font-extrabold text-[#fef08a]">
            <Swords size={14} className="text-[#f43f5e]" />
            <span>BOSS: {room.monsterName}</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              role="progressbar"
              aria-label={`Máu Boss ${room.monsterName}`}
              aria-valuenow={bossHp.currentHp}
              aria-valuemin={0}
              aria-valuemax={bossHp.maxHp}
              className="h-3.5 w-32 overflow-hidden border-2 border-[#090d16] bg-[#1e293b] sm:w-44"
            >
              <div
                className="h-full bg-[#e11d48] shadow-[inset_0_2px_0_#fda4af] transition-[width] duration-200 ease-linear"
                style={{ width: `${Math.round(bossHp.hpRatio * 100)}%` }}
              />
            </div>
            <span className="font-mono text-[11px] font-bold text-[#fda4af] tabular-nums">
              HP {bossHp.currentHp}/{bossHp.maxHp}
            </span>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          aria-label={`Đấu trường 16-bit: ${player.displayName} đối đầu ${room.monsterName}`}
          className="block h-[128px] w-full sm:h-[156px]"
          style={{ imageRendering: 'pixelated' }}
        />

        {/* Per-Question 15s Visual Timer Bar */}
        <div className="border-t-2 border-[#1b120c] bg-[#0f172a] px-3 py-1.5">
          <div className="mb-1 flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1 text-[#fde68a]">
              <Timer size={13} /> Tốc chiến mỗi câu (tính thời gian phân hạng!)
            </span>
            <span
              className={`font-mono tabular-nums ${
                timerRatio <= 0.2 ? 'text-[#fb7185]' : 'text-[#fef08a]'
              }`}
            >
              {feedback ? 'Đã chốt đòn' : timerSecondsLabel}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden border-2 border-[#090d16] bg-[#1e293b]">
            <div
              className={`h-full ${timerBarColor} transition-[width] duration-75 ease-linear`}
              style={{ width: `${Math.round(timerRatio * 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* 3. Question Prompt + Interactive Input / Instant Feedback Card */}
      {currentQuestion && resolvedMode && (
        <PixelFrame variant="parchment" className="p-4 text-[#1c130c] sm:p-5">
          {/* Question Header + TTS Speak Button */}
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <PixelBadge variant="royal" size="sm">
                Ải: {room.stageTitle}
              </PixelBadge>
              <PixelBadge variant="gold" size="sm">
                Thang 10 · +{formatScore10(10 / Math.max(1, questions.length))} đ/câu
              </PixelBadge>
            </div>

            {ttsReady && (currentQuestion.ttsText || currentQuestion.prompt) && (
              <PixelButton
                variant="tile"
                size="sm"
                silent
                onClick={() => handleSpeakQuestion(currentQuestion)}
                aria-label="Nghe đọc câu hỏi tiếng Anh"
              >
                <Volume2 size={15} /> Nghe 🔊
              </PixelButton>
            )}
          </div>

          {/* Vietnamese-safe high-contrast question prompt */}
          <div className="mb-4 rounded-[2px] border-2 border-[#3b2316] bg-[#fffdf7] px-4 py-3.5 shadow-[inset_2px_2px_0_#ffffff]">
            <p className="font-sans text-lg leading-[1.45] font-extrabold text-[#1c130c] sm:text-xl">
              {currentQuestion.prompt}
            </p>
          </div>

          {/* A) Active Answering Controls */}
          {!feedback && (
            <div className="space-y-3.5">
              {/* MODE 1: Multiple Choice / True-False Option Buttons */}
              {resolvedMode.mode === 'options' && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {resolvedMode.options.map((opt, idx) => {
                    const badgeLetter = String.fromCharCode(65 + idx);
                    return (
                      <PixelButton
                        key={`${idx}-${opt}`}
                        variant="royal"
                        size="lg"
                        onClick={() => commitAnswer(opt, false)}
                        className="justify-start! px-3.5! py-3! text-left!"
                      >
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border-2 border-[#1b120c] bg-[#fbbf24] font-heading text-xs font-black text-[#1b120c]">
                          {badgeLetter}
                        </span>
                        <span className="font-sans text-[15px] leading-[1.35] font-bold">
                          {opt}
                        </span>
                      </PixelButton>
                    );
                  })}
                </div>
              )}

              {/* MODE 2: Word Order Tap-Builder + Keyboard Fallback */}
              {resolvedMode.mode === 'word_tokens' && (
                <div className="space-y-3">
                  {!useKeyboardFallback ? (
                    <>
                      <div className="min-h-14 rounded-[2px] border-2 border-[#3b2316] bg-[#f5ead2] p-2.5">
                        <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-[#5c351f]">
                          <span>Câu đang ghép (chạm từ để bỏ ra):</span>
                          {pickedTokenIndices.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                playClick();
                                setPickedTokenIndices([]);
                              }}
                              className="inline-flex cursor-pointer items-center gap-1 underline"
                            >
                              <RotateCcw size={12} /> Xóa hết
                            </button>
                          )}
                        </div>
                        <div className="flex min-h-9 flex-wrap gap-1.5">
                          {pickedTokenIndices.length === 0 ? (
                            <span className="text-sm text-[#78533a] italic">
                              Chạm các thẻ từ bên dưới theo đúng thứ tự...
                            </span>
                          ) : (
                            pickedTokenIndices.map((tokenIdx, orderIdx) => (
                              <button
                                key={`picked-${orderIdx}-${tokenIdx}`}
                                type="button"
                                onClick={() => {
                                  playClick();
                                  setPickedTokenIndices((prev) =>
                                    prev.filter((_, i) => i !== orderIdx),
                                  );
                                }}
                                className="rpg-btn-gold cursor-pointer rounded-[2px] px-2.5 py-1.5 font-sans text-sm font-extrabold text-[#1c130c]"
                              >
                                {resolvedMode.wordTokens[tokenIdx]}
                              </button>
                            ))
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {resolvedMode.wordTokens.map((token, idx) => {
                          const used = pickedTokenIndices.includes(idx);
                          return (
                            <PixelButton
                              key={`bank-${idx}-${token}`}
                              variant="tile"
                              size="sm"
                              disabled={used}
                              onClick={() =>
                                setPickedTokenIndices((prev) => [...prev, idx])
                              }
                            >
                              {token}
                            </PixelButton>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (typedText.trim()) commitAnswer(typedText, false);
                      }}
                    >
                      <PixelInput
                        autoFocus
                        value={typedText}
                        onChange={(e) => setTypedText(e.target.value)}
                        placeholder="Nhập đầy đủ câu tiếng Anh đã sắp xếp..."
                        aria-label="Nhập câu trả lời sắp xếp từ"
                      />
                    </form>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <PixelButton
                      variant="slate"
                      size="sm"
                      onClick={() => {
                        setUseKeyboardFallback((prev) => {
                          const next = !prev;
                          if (next && !typedText && assembledBuilderAnswer) {
                            setTypedText(assembledBuilderAnswer);
                          }
                          return next;
                        });
                      }}
                    >
                      <Keyboard size={14} />{' '}
                      {useKeyboardFallback ? 'Dùng thẻ ghép từ' : 'Nhập bàn phím'}
                    </PixelButton>

                    <PixelButton
                      variant="emerald"
                      size="lg"
                      disabled={!assembledBuilderAnswer.trim()}
                      onClick={() => commitAnswer(assembledBuilderAnswer, false)}
                    >
                      <Swords size={16} /> Tung Đòn Chém Boss ⚔️
                    </PixelButton>
                  </div>
                </div>
              )}

              {/* MODE 3: Fill-Blank / Spelling Letter Tiles Tap-Builder + Keyboard Fallback */}
              {resolvedMode.mode === 'letter_tiles' && (
                <div className="space-y-3">
                  {!useKeyboardFallback ? (
                    <>
                      <div className="rounded-[2px] border-2 border-[#3b2316] bg-[#f5ead2] p-3">
                        <div className="mb-2 flex items-center justify-between text-xs font-bold text-[#5c351f]">
                          <span>
                            Ghép chữ cái ({pickedTileIndices.length}/
                            {resolvedMode.totalLetterCount || '?'} ký tự):
                          </span>
                          {pickedTileIndices.length > 0 && (
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => {
                                  playClick();
                                  setPickedTileIndices((prev) => prev.slice(0, -1));
                                }}
                                className="cursor-pointer underline"
                              >
                                Xóa 1 chữ
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  playClick();
                                  setPickedTileIndices([]);
                                }}
                                className="cursor-pointer underline"
                              >
                                Xóa hết
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Render word-grouped character slots so multi-word blanks show clear word gaps */}
                        <div className="flex flex-wrap items-center gap-3">
                          {(() => {
                            let globalOffset = 0;
                            const slots =
                              resolvedMode.wordSlotLengths.length > 0
                                ? resolvedMode.wordSlotLengths
                                : [Math.max(4, pickedTileIndices.length)];

                            return slots.map((wordLen, wordIdx) => {
                              const start = globalOffset;
                              globalOffset += wordLen;
                              return (
                                <div key={`word-${wordIdx}`} className="flex flex-wrap gap-1">
                                  {Array.from({ length: wordLen }, (_, charIdx) => {
                                    const pickPos = start + charIdx;
                                    const tileIdx = pickedTileIndices[pickPos];
                                    const letter =
                                      tileIdx !== undefined
                                        ? resolvedMode.letterTiles[tileIdx]
                                        : '';
                                    return (
                                      <button
                                        key={`slot-${pickPos}`}
                                        type="button"
                                        disabled={tileIdx === undefined}
                                        onClick={() => {
                                          playClick();
                                          setPickedTileIndices((prev) =>
                                            prev.filter((_, i) => i !== pickPos),
                                          );
                                        }}
                                        className={`grid h-10 w-9 place-items-center rounded-[2px] border-2 font-heading text-base font-black ${
                                          letter
                                            ? 'cursor-pointer border-[#1b120c] bg-[#fbbf24] text-[#1b120c] shadow-[inset_1px_1px_0_#fef08a]'
                                            : 'border-dashed border-[#85583a] bg-[#fff8e7] text-[#a87e5e]'
                                        }`}
                                      >
                                        {letter || '_'}
                                      </button>
                                    );
                                  })}
                                </div>
                              );
                            });
                          })()}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {resolvedMode.letterTiles.map((letter, idx) => {
                          const used = pickedTileIndices.includes(idx);
                          const reachedMax =
                            resolvedMode.totalLetterCount > 0 &&
                            pickedTileIndices.length >= resolvedMode.totalLetterCount;
                          return (
                            <PixelButton
                              key={`tile-${idx}-${letter}`}
                              variant="tile"
                              size="sm"
                              disabled={used || reachedMax}
                              onClick={() =>
                                setPickedTileIndices((prev) => [...prev, idx])
                              }
                              className="min-w-10! px-2.5! font-mono text-base font-black"
                            >
                              {letter}
                            </PixelButton>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (typedText.trim()) commitAnswer(typedText, false);
                      }}
                    >
                      <PixelInput
                        autoFocus
                        value={typedText}
                        onChange={(e) => setTypedText(e.target.value)}
                        placeholder="Gõ từ / cụm từ tiếng Anh cần điền..."
                        aria-label="Nhập từ điền vào chỗ trống"
                      />
                    </form>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <PixelButton
                      variant="slate"
                      size="sm"
                      onClick={() => {
                        setUseKeyboardFallback((prev) => {
                          const next = !prev;
                          if (next && !typedText && assembledBuilderAnswer) {
                            setTypedText(assembledBuilderAnswer);
                          }
                          return next;
                        });
                      }}
                    >
                      <Keyboard size={14} />{' '}
                      {useKeyboardFallback ? 'Dùng ô chữ gợi ý' : 'Gõ bàn phím'}
                    </PixelButton>

                    <PixelButton
                      variant="emerald"
                      size="lg"
                      disabled={!assembledBuilderAnswer.trim()}
                      onClick={() => commitAnswer(assembledBuilderAnswer, false)}
                    >
                      <Swords size={16} /> Tung Đòn Chém Boss ⚔️
                    </PixelButton>
                  </div>
                </div>
              )}

              {/* MODE 4: Direct Typing Input */}
              {resolvedMode.mode === 'typing' && (
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (typedText.trim()) {
                      commitAnswer(typedText, false);
                    }
                  }}
                >
                  <PixelInput
                    autoFocus
                    value={typedText}
                    onChange={(e) => setTypedText(e.target.value)}
                    placeholder="Gõ đáp án tiếng Anh của em rồi nhấn Enter..."
                    aria-label="Nhập đáp án tiếng Anh"
                  />
                  <div className="flex justify-end">
                    <PixelButton
                      type="submit"
                      variant="emerald"
                      size="lg"
                      disabled={!typedText.trim()}
                    >
                      <Swords size={16} /> Tung Đòn Chém Boss ⚔️
                    </PixelButton>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* B) Instant Feedback Card after each answer */}
          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className={`space-y-3 rounded-[2px] border-2 p-3.5 ${
                feedback.isCorrect
                  ? 'border-[#065f46] bg-[#ecfdf5] text-[#064e3b]'
                  : 'border-[#9f1239] bg-[#fff1f2] text-[#881337]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-heading text-base font-extrabold">
                  {feedback.isCorrect
                    ? `⚔️ ĐÒN CHÍ MẠNG! +${formatScore10(feedback.earnedPoints)} ĐIỂM`
                    : feedback.timedOut
                      ? '⏰ HẾT GIỜ RA ĐÒN! (-1 TIM)'
                      : '🛡️ BOSS PHẢN ĐÒN! (-1 TIM)'}
                </div>
                {ttsReady && (feedback.question.ttsText || feedback.question.prompt) && (
                  <PixelButton
                    variant="tile"
                    size="sm"
                    silent
                    onClick={() => handleSpeakQuestion(feedback.question)}
                  >
                    <Volume2 size={14} /> Nghe phát âm 🔊
                  </PixelButton>
                )}
              </div>

              <div className="rounded-[2px] border border-current/25 bg-white/80 px-3 py-2 text-sm text-[#1c130c]">
                <p className="font-bold">
                  Đáp án chuẩn:{' '}
                  <span className="font-extrabold text-[#065f46]">
                    {feedback.question.correctAnswer}
                  </span>
                </p>
                {!feedback.isCorrect && feedback.submittedAnswer && (
                  <p className="mt-0.5 text-xs text-[#9f1239]">
                    Em đã nhập: <span className="font-semibold">{feedback.submittedAnswer}</span>
                  </p>
                )}
                {feedback.question.explanationVi && (
                  <p className="mt-1.5 leading-[1.45] text-[#2c1810]">
                    💡 {feedback.question.explanationVi}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs font-semibold opacity-80">
                  {feedback.isCorrect
                    ? 'Đang tự chuyển câu nhanh (hoặc nhấn Enter)...'
                    : 'Đọc kỹ mẹo ngữ pháp rồi tiến lên nhé!'}
                </span>
                <PixelButton
                  variant={
                    heartsLeft <= 0 || questionIndex + 1 >= questions.length
                      ? 'gold'
                      : 'emerald'
                  }
                  size="md"
                  onClick={handleAdvanceNext}
                >
                  {heartsLeft <= 0 || questionIndex + 1 >= questions.length
                    ? 'Tổng kết trận đấu →'
                    : 'Câu tiếp theo →'}
                </PixelButton>
              </div>
            </div>
          )}
        </PixelFrame>
      )}

      {/* 4. Submitting Overlay / Sync Retry Banner */}
      {submittingRun && (
        <PixelFrame
          variant="gold"
          className="p-4 text-center font-heading text-sm font-extrabold text-[#1c130c]"
        >
          ⚡ Đang khắc điểm Tốc Chiến & thời gian hoàn thành lên Bảng Vàng {room.className}...
        </PixelFrame>
      )}

      {syncError && (
        <PixelFrame variant="crimson" className="space-y-3 p-4 text-[#fff1f2]">
          <p className="font-heading text-sm font-extrabold">⚠️ {syncError}</p>
          <div className="flex flex-wrap gap-2">
            <PixelButton
              variant="gold"
              size="sm"
              onClick={() =>
                void finishRaidAndSubmit(answers, heartsLeft, maxCombo, correctCount)
              }
            >
              <RotateCcw size={14} /> Thử gửi lại kết quả
            </PixelButton>
            <PixelButton
              variant="wood"
              size="sm"
              onClick={() => {
                const localFallback = buildLocalSpeedRaidResult({
                  room,
                  player,
                  questions,
                  answers,
                  heartsLeft,
                  maxCombo,
                  timeSpentMs: Math.max(1, Math.round(accumulatedActiveMsRef.current)),
                });
                onComplete(localFallback);
              }}
            >
              Xem Bảng Tổng Kết Tạm Thời →
            </PixelButton>
          </div>
        </PixelFrame>
      )}
    </div>
  );
}
