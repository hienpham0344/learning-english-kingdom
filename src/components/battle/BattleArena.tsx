'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
  getAvatarSpriteUrl,
  getMonsterSpriteUrl,
  resolveRoyalRank,
} from '@/lib/constants';
import {
  playClick,
  playComboUp,
  playDefeat,
  playHurt,
  playSwordHit,
  playVictoryFanfare,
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
import {
  PixelButton,
  PixelFrame,
  PixelHearts,
  PixelStars,
  RoyalRankBadge,
} from '@/components/pixel/PixelFrame';
import { NpcSpeechBox } from '@/components/npc/TeacherNpcDialog';
import { evaluateStudentAnswer } from '@/components/battle/answer-utils';
import { MultipleChoiceCard } from '@/components/battle/MultipleChoiceCard';
import { LetterTilesCard } from '@/components/battle/LetterTilesCard';
import { WordOrderCard } from '@/components/battle/WordOrderCard';

const MAX_HEARTS = 5;

type BattlePhase =
  | 'loading'
  | 'error'
  | 'question'
  | 'feedback_correct'
  | 'feedback_wrong'
  | 'submitting_result'
  | 'victory'
  | 'defeat';

interface BattleArenaProps {
  stage: StageSummary;
  player: PlayerProfile;
  npcName?: string;
  npcAvatarUrl?: string;
  onExitToMap: () => void;
  onBattleSynced: (stageId: string, result: BattleCompleteResponse) => void;
}

export function BattleArena({
  stage,
  player,
  npcName = DEFAULT_NPC_NAME,
  npcAvatarUrl = NPC_TEACHER_SPRITE,
  onExitToMap,
  onBattleSynced,
}: BattleArenaProps) {
  const [activeStage, setActiveStage] = useState<StageSummary>(stage);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [phase, setPhase] = useState<BattlePhase>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);

  // Combat stats
  const [currentIndex, setCurrentIndex] = useState(0);
  const [heartsLeft, setHeartsLeft] = useState(MAX_HEARTS);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctPoints, setCorrectPoints] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answers, setAnswers] = useState<BattleAnswerSubmission[]>([]);

  // Combat VFX state
  const [monsterMaxHp, setMonsterMaxHp] = useState(1000);
  const [monsterHp, setMonsterHp] = useState(1000);
  const [hitPopupKey, setHitPopupKey] = useState(0);
  const [lastDamage, setLastDamage] = useState(100);
  const [knightAttacking, setKnightAttacking] = useState(false);
  const [monsterDamaged, setMonsterDamaged] = useState(false);
  const [monsterAttacking, setMonsterAttacking] = useState(false);
  const [playerShaking, setPlayerShaking] = useState(false);

  // Wrong answer & Live AI Teacher Mentor state
  const [lastWrongAnswer, setLastWrongAnswer] = useState('');
  const [lastMissedQuestion, setLastMissedQuestion] =
    useState<QuestionItem | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReply, setAiReply] = useState<AiExplainResponse | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Final server battle result
  const [battleResult, setBattleResult] =
    useState<BattleCompleteResponse | null>(null);

  const advanceTimerRef = useRef<number | null>(null);

  const clearPendingTimer = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearPendingTimer();
      stopSpeaking();
    };
  }, [clearPendingTimer]);

  const resetCombatCounters = useCallback((loadedQuestions: QuestionItem[]) => {
    const totalHp =
      loadedQuestions.reduce((acc, q) => acc + (q.points || 100), 0) || 100;
    setCurrentIndex(0);
    setHeartsLeft(MAX_HEARTS);
    setCombo(0);
    setMaxCombo(0);
    setCorrectPoints(0);
    setCorrectCount(0);
    setAnswers([]);
    setMonsterMaxHp(totalHp);
    setMonsterHp(totalHp);
    setKnightAttacking(false);
    setMonsterDamaged(false);
    setMonsterAttacking(false);
    setPlayerShaking(false);
    setLastWrongAnswer('');
    setLastMissedQuestion(null);
    setAiLoading(false);
    setAiReply(null);
    setAiError(null);
    setBattleResult(null);
  }, []);

  const loadStageQuestions = useCallback(async () => {
    clearPendingTimer();
    stopSpeaking();
    setPhase('loading');
    setLoadError(null);

    try {
      const res = await fetch(
        `/api/stages/${encodeURIComponent(stage.id)}/questions`,
        { cache: 'no-store' },
      );
      const data = (await res.json().catch(() => ({}))) as {
        stage?: StageSummary;
        questions?: QuestionItem[];
        error?: string;
      };

      if (!res.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error(
          data.error ||
            'Ải này hiện chưa có câu hỏi nào. Hãy quay lại Bản Đồ hoặc báo Giáo Viên nhé!',
        );
      }

      if (data.stage) {
        setActiveStage(data.stage);
      }
      setQuestions(data.questions);
      resetCombatCounters(data.questions);
      setPhase('question');
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Không thể tải câu hỏi của ải. Em hãy bấm thử lại nhé!',
      );
      setPhase('error');
    }
  }, [clearPendingTimer, resetCombatCounters, stage.id]);

  useEffect(() => {
    loadStageQuestions();
  }, [loadStageQuestions]);

  const finishBattleRun = useCallback(
    async (params: {
      finalAnswers: BattleAnswerSubmission[];
      finalHearts: number;
      finalMaxCombo: number;
      finalCorrectPoints: number;
      finalCorrectCount: number;
    }) => {
      clearPendingTimer();
      stopSpeaking();
      const isVictory = params.finalHearts > 0 && params.finalCorrectCount > 0;
      setPhase('submitting_result');

      try {
        const res = await fetch('/api/battle/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playerToken: player.playerToken,
            stageId: activeStage.id,
            answers: params.finalAnswers,
            heartsLeft: params.finalHearts,
            maxCombo: params.finalMaxCombo,
          }),
        });

        const data = (await res.json().catch(() => null)) as
          | BattleCompleteResponse
          | null;

        if (res.ok && data && typeof data.runScore === 'number') {
          setBattleResult(data);
          onBattleSynced(activeStage.id, data);
          if (data.cleared && params.finalHearts > 0) {
            playVictoryFanfare();
            setPhase('victory');
          } else {
            playDefeat();
            setPhase('defeat');
          }
          return;
        }
      } catch {
        // Fallback smoothly below if network hiccups
      }

      // Resilient client fallback summary if server response failed
      const fallbackRunScore = isVictory
        ? params.finalCorrectPoints +
          Math.min(params.finalMaxCombo, 15) * 25 +
          Math.min(params.finalHearts, 5) * 40
        : 0;
      const fallbackStars = !isVictory
        ? 0
        : params.finalCorrectCount === questions.length &&
            params.finalHearts >= 4
          ? 3
          : params.finalCorrectCount >= Math.ceil(questions.length * 0.7)
            ? 2
            : 1;
      const prevBest = activeStage.bestScore || 0;
      const newBest = Math.max(prevBest, fallbackRunScore);
      const updatedTotal = player.totalScore + Math.max(0, newBest - prevBest);

      const fallbackResult: BattleCompleteResponse = {
        cleared: isVictory,
        runScore: fallbackRunScore,
        bestScore: newBest,
        isNewRecord: isVictory && fallbackRunScore > prevBest,
        stars: fallbackStars,
        correctCount: params.finalCorrectCount,
        totalQuestions: questions.length,
        totalScore: updatedTotal,
        rank: resolveRoyalRank(updatedTotal, player.position),
        position: player.position ?? 1,
      };

      setBattleResult(fallbackResult);
      onBattleSynced(activeStage.id, fallbackResult);
      if (isVictory) {
        playVictoryFanfare();
        setPhase('victory');
      } else {
        playDefeat();
        setPhase('defeat');
      }
    },
    [
      activeStage.bestScore,
      activeStage.id,
      clearPendingTimer,
      onBattleSynced,
      player.playerToken,
      player.position,
      player.totalScore,
      questions.length,
    ],
  );

  const currentQuestion = questions[currentIndex] ?? null;

  const advanceToNextOrVictory = useCallback(
    (snapshot: {
      nextAnswers: BattleAnswerSubmission[];
      nextHearts: number;
      nextMaxCombo: number;
      nextCorrectPoints: number;
      nextCorrectCount: number;
    }) => {
      clearPendingTimer();
      setKnightAttacking(false);
      setMonsterDamaged(false);
      setMonsterAttacking(false);
      setPlayerShaking(false);
      setAiReply(null);
      setAiError(null);
      setAiLoading(false);

      if (currentIndex + 1 >= questions.length) {
        finishBattleRun({
          finalAnswers: snapshot.nextAnswers,
          finalHearts: snapshot.nextHearts,
          finalMaxCombo: snapshot.nextMaxCombo,
          finalCorrectPoints: snapshot.nextCorrectPoints,
          finalCorrectCount: snapshot.nextCorrectCount,
        });
      } else {
        setCurrentIndex((prev) => prev + 1);
        setPhase('question');
      }
    },
    [clearPendingTimer, currentIndex, finishBattleRun, questions.length],
  );

  const handleAnswerSubmit = useCallback(
    (studentRaw: string, optionIndex?: number) => {
      if (!currentQuestion || phase !== 'question') return;
      stopSpeaking();

      const { isCorrect, submissionAnswer } = evaluateStudentAnswer(
        currentQuestion,
        studentRaw,
        optionIndex,
      );

      const updatedAnswers: BattleAnswerSubmission[] = [
        ...answers,
        {
          questionId: currentQuestion.id,
          answer: submissionAnswer,
        },
      ];
      setAnswers(updatedAnswers);

      if (isCorrect) {
        const dmg = currentQuestion.points || 100;
        const nextCombo = combo + 1;
        const nextMaxCombo = Math.max(maxCombo, nextCombo);
        const nextCorrectPts = correctPoints + dmg;
        const nextCorrectCnt = correctCount + 1;

        setCombo(nextCombo);
        setMaxCombo(nextMaxCombo);
        setCorrectPoints(nextCorrectPts);
        setCorrectCount(nextCorrectCnt);
        setLastDamage(dmg);
        setMonsterHp((prev) => Math.max(0, prev - dmg));
        setHitPopupKey((prev) => prev + 1);
        setKnightAttacking(true);
        setMonsterDamaged(true);
        setPhase('feedback_correct');

        playSwordHit();
        if (nextCombo >= 2) {
          window.setTimeout(() => playComboUp(), 160);
        }

        const snapshot = {
          nextAnswers: updatedAnswers,
          nextHearts: heartsLeft,
          nextMaxCombo,
          nextCorrectPoints: nextCorrectPts,
          nextCorrectCount: nextCorrectCnt,
        };

        advanceTimerRef.current = window.setTimeout(() => {
          advanceToNextOrVictory(snapshot);
        }, 1050);
      } else {
        // Wrong answer: monster counter-attacks, lose 1 heart, reset combo
        const nextHearts = Math.max(0, heartsLeft - 1);
        setHeartsLeft(nextHearts);
        setCombo(0);
        setLastWrongAnswer(studentRaw);
        setLastMissedQuestion(currentQuestion);
        setAiReply(null);
        setAiError(null);
        setMonsterAttacking(true);
        setPlayerShaking(true);

        if (nextHearts <= 0) {
          // 0 Hearts mid-battle -> immediate Defeat sequence after brief hit shake
          playHurt();
          setPhase('submitting_result');
          advanceTimerRef.current = window.setTimeout(() => {
            finishBattleRun({
              finalAnswers: updatedAnswers,
              finalHearts: 0,
              finalMaxCombo: maxCombo,
              finalCorrectPoints: correctPoints,
              finalCorrectCount: correctCount,
            });
          }, 420);
        } else {
          playHurt();
          setPhase('feedback_wrong');
        }
      }
    },
    [
      advanceToNextOrVictory,
      answers,
      combo,
      correctCount,
      correctPoints,
      currentQuestion,
      finishBattleRun,
      heartsLeft,
      maxCombo,
      phase,
    ],
  );

  const handleAskTeacherAi = async (targetQuestion: QuestionItem) => {
    if (aiLoading) return;
    playClick();
    setAiLoading(true);
    setAiError(null);

    try {
      const res = await fetch('/api/ai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionId: targetQuestion.id,
          wrongAnswer: lastWrongAnswer || '(chưa đúng)',
          playerToken: player.playerToken,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as Partial<AiExplainResponse> & {
        error?: string;
      };

      if (!res.ok || !data.reply) {
        throw new Error(
          data.error || 'Cô Giáo AI đang bận một chút, em xem lời giải bên trên nhé!',
        );
      }

      setAiReply({
        reply: data.reply,
        source: data.source ?? 'ai',
        npcName: data.npcName || npcName,
      });
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Không thể kết nối Cô Giáo AI lúc này. Em thử lại nhé!',
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleRetryBattle = () => {
    clearPendingTimer();
    stopSpeaking();
    if (questions.length > 0) {
      resetCombatCounters(questions);
      setPhase('question');
    } else {
      loadStageQuestions();
    }
  };

  const liveProjectedScore =
    correctPoints + Math.min(maxCombo, 15) * 25;

  const monsterHpPercent =
    monsterMaxHp > 0
      ? Math.max(0, Math.min(100, Math.round((monsterHp / monsterMaxHp) * 100)))
      : 0;

  const hpBarColor =
    monsterHpPercent > 55
      ? 'from-emerald-400 to-emerald-600'
      : monsterHpPercent > 25
        ? 'from-amber-400 to-amber-600'
        : 'from-rose-500 to-rose-700';

  const monsterSpriteUrl =
    activeStage.monsterSpriteUrl ||
    getMonsterSpriteUrl(activeStage.monsterSprite);

  // 1. Loading Screen
  if (phase === 'loading') {
    return (
      <section className="mx-auto max-w-3xl px-3 py-12 text-center sm:px-6">
        <PixelFrame variant="gold" className="p-8">
          <img
            src={monsterSpriteUrl}
            alt={activeStage.monsterName}
            className="pixel-art animate-rpg-float mx-auto h-28 w-28 object-contain"
          />
          <p className="mt-4 font-pixel text-xl tracking-widest text-amber-300 uppercase">
            ⚔️ Đang tiến vào đấu trường...
          </p>
          <h2 className="mt-1 text-2xl font-extrabold text-white">
            {activeStage.title} — {activeStage.monsterName}
          </h2>
        </PixelFrame>
      </section>
    );
  }

  // 2. Error Screen
  if (phase === 'error') {
    return (
      <section className="mx-auto max-w-2xl px-3 py-12 text-center sm:px-6">
        <PixelFrame variant="crimson" className="p-7">
          <h2 className="text-2xl font-extrabold text-rose-200">
            ⚠️ Chưa Thể Mở Cổng Đấu Trường
          </h2>
          <p className="mt-3 text-lg font-semibold text-rose-100">
            {loadError}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <PixelButton variant="gold" size="md" onClick={loadStageQuestions}>
              🔄 Thử tải lại
            </PixelButton>
            <PixelButton variant="slate" size="md" onClick={onExitToMap}>
              🗺️ Về Bản Đồ Vương Quốc
            </PixelButton>
          </div>
        </PixelFrame>
      </section>
    );
  }

  // 3. Defeat Screen (heartsLeft === 0)
  if (phase === 'defeat') {
    return (
      <section className="mx-auto max-w-3xl space-y-5 px-3 py-8 sm:px-6">
        <PixelFrame variant="crimson" className="p-6 text-center sm:p-8">
          <span className="inline-block rounded-md border border-rose-300/60 bg-rose-950 px-3 py-1 font-pixel text-lg tracking-widest text-rose-200 uppercase">
            💔 Hết 5 Tim Sinh Mệnh (0 / 5 ❤️)
          </span>
          <h2 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">
            Đừng Nản Lòng, Hiệp Sĩ {player.displayName}!
          </h2>
          <p className="mt-2 text-lg font-semibold text-rose-100">
            Quái vật <span className="font-extrabold text-amber-300">{activeStage.monsterName}</span> rất mạnh, nhưng mỗi lần thử sức em lại nhớ từ vựng chắc hơn!
          </p>

          <div className="my-6 flex items-center justify-center gap-6">
            <img
              src={player.avatarUrl || getAvatarSpriteUrl(player.avatarId)}
              alt={player.displayName}
              className="pixel-art h-20 w-20 rounded-xl border-2 border-rose-300/50 bg-black/40 object-contain p-1.5 opacity-85"
            />
            <span className="font-pixel text-3xl text-rose-300">⚡ VS ⚡</span>
            <img
              src={monsterSpriteUrl}
              alt={activeStage.monsterName}
              className="pixel-art animate-rpg-float h-24 w-24 object-contain"
            />
          </div>

          <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
            <PixelButton
              variant="emerald"
              size="xl"
              onClick={handleRetryBattle}
              className="w-full sm:w-auto"
            >
              🔄 PHỤC THÙ NGAY (RETRY)
            </PixelButton>
            <PixelButton
              variant="wood"
              size="lg"
              onClick={onExitToMap}
              className="w-full sm:w-auto"
            >
              🗺️ Về Bản Đồ
            </PixelButton>
          </div>
        </PixelFrame>

        <NpcSpeechBox
          npcName={npcName}
          npcSpriteUrl={npcAvatarUrl}
          badgeText="Cô Giáo Động Viên"
        >
          <p>
            &ldquo;Thất bại là mẹ thành công! Kỷ lục cũ của em trên Bảng Phong Thần vẫn được giữ nguyên an toàn. Hãy xem lại câu vừa nhầm rồi bấm{' '}
            <strong className="text-emerald-300">PHỤC THÙ NGAY</strong> nhé!&rdquo;
          </p>

          {lastMissedQuestion && (
            <div className="mt-3 space-y-2.5 rounded-xl border-2 border-amber-400/50 bg-black/40 p-3.5 text-base">
              <p className="font-bold text-slate-200">
                📌 Câu vừa gặp: <span className="text-white">{lastMissedQuestion.prompt}</span>
              </p>
              <p className="font-extrabold text-emerald-300">
                ✅ Đáp án đúng: {lastMissedQuestion.correctAnswer}
              </p>
              <p className="font-semibold text-amber-100">
                💡 Giải thích: {lastMissedQuestion.explanationVi}
              </p>

              {!aiReply && (
                <div className="pt-1">
                  <PixelButton
                    variant="gold"
                    size="sm"
                    disabled={aiLoading}
                    onClick={() => handleAskTeacherAi(lastMissedQuestion)}
                  >
                    {aiLoading
                      ? '⏳ Cô Giáo AI đang soạn lời giải...'
                      : '✨ Hỏi Cô Giáo AI giải thích kỹ hơn'}
                  </PixelButton>
                </div>
              )}

              {aiReply && (
                <div className="mt-2 rounded-xl border-2 border-amber-300 bg-indigo-950/90 p-3.5 text-base font-semibold text-amber-50">
                  <p className="mb-1 text-xs font-extrabold tracking-wider text-amber-300 uppercase">
                    ✨ Lời giảng riêng từ {aiReply.npcName}:
                  </p>
                  <p className="whitespace-pre-line">{aiReply.reply}</p>
                </div>
              )}
            </div>
          )}
        </NpcSpeechBox>
      </section>
    );
  }

  // 4. Victory Screen (heartsLeft > 0 after clearing final question)
  if (phase === 'victory' && battleResult) {
    return (
      <section className="mx-auto max-w-3xl space-y-5 px-3 py-8 sm:px-6">
        <PixelFrame variant="gold" glowBoss className="p-6 text-center sm:p-8">
          <span className="inline-block rounded-md border border-yellow-200 bg-amber-400 px-3.5 py-1 font-pixel text-lg font-bold tracking-widest text-slate-950 uppercase">
            🏆 CHIẾN THẮNG VANG DỘI!
          </span>

          <h2 className="mt-3 text-3xl font-extrabold text-white sm:text-4xl">
            Đã Hạ Gục {activeStage.monsterName}!
          </h2>
          <p className="mt-1 text-base font-bold text-amber-200 sm:text-lg">
            {activeStage.title}
          </p>

          {/* Earned 16-Bit Stars */}
          <div className="mt-5 flex justify-center">
            <PixelStars stars={battleResult.stars} size="lg" />
          </div>

          {battleResult.isNewRecord && (
            <div className="mt-3 inline-flex animate-bounce items-center gap-1.5 rounded-full border-2 border-emerald-300 bg-emerald-500/25 px-4 py-1 text-sm font-extrabold text-emerald-200">
              🎉 KỶ LỤC MỚI CỦA ẢI!
            </div>
          )}

          {/* Score & Royal Rank Grid */}
          <div className="mt-6 grid grid-cols-2 gap-3 rounded-xl border-2 border-amber-300/40 bg-[#10162f] p-4 sm:grid-cols-4">
            <div>
              <p className="font-pixel text-sm text-slate-400 uppercase">
                Điểm Trận Này
              </p>
              <p className="font-heading text-2xl font-extrabold text-amber-300">
                {battleResult.runScore.toLocaleString('vi-VN')}
              </p>
            </div>
            <div>
              <p className="font-pixel text-sm text-slate-400 uppercase">
                Kỷ Lục Ải
              </p>
              <p className="font-heading text-2xl font-extrabold text-emerald-300">
                {battleResult.bestScore.toLocaleString('vi-VN')}
              </p>
            </div>
            <div>
              <p className="font-pixel text-sm text-slate-400 uppercase">
                Câu Đúng
              </p>
              <p className="font-heading text-2xl font-extrabold text-sky-300">
                {battleResult.correctCount}/{battleResult.totalQuestions}
              </p>
            </div>
            <div>
              <p className="font-pixel text-sm text-slate-400 uppercase">
                Tổng Điểm Vương Quốc
              </p>
              <p className="font-heading text-2xl font-extrabold text-yellow-200">
                {battleResult.totalScore.toLocaleString('vi-VN')}
              </p>
            </div>
          </div>

          {/* Updated Royal Rank & Leaderboard Position */}
          <div className="mt-5 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-indigo-400/50 bg-[#151d3d] p-4 sm:flex-row sm:gap-4">
            <img
              src={player.avatarUrl || getAvatarSpriteUrl(player.avatarId)}
              alt={player.displayName}
              className="pixel-art animate-rpg-float h-16 w-16 rounded-xl border-2 border-amber-300 bg-[#0b1022] object-contain p-1"
            />
            <div className="text-center sm:text-left">
              <p className="text-sm font-bold text-slate-300">
                Tước hiệu Hoàng Gia & Thứ hạng hiện tại của{' '}
                <strong className="text-white">{player.displayName}</strong>:
              </p>
              <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <RoyalRankBadge
                  rank={battleResult.rank}
                  position={battleResult.position}
                  size="lg"
                />
                {battleResult.position > 0 && (
                  <span className="rounded-lg border border-amber-300/60 bg-amber-400/20 px-3 py-1 font-heading text-sm font-extrabold text-amber-200">
                    Hạng #{battleResult.position} Toàn Vương Quốc
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 3 Post-Victory CTAs */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <PixelButton
              variant="emerald"
              size="lg"
              onClick={onExitToMap}
            >
              🗺️ Về Bản Đồ Vương Quốc
            </PixelButton>

            <PixelButton
              variant="royal"
              size="lg"
              onClick={handleRetryBattle}
            >
              🔄 Đánh lại phá kỷ lục
            </PixelButton>

            <Link
              href="/leaderboard"
              onClick={() => playClick()}
              className="pixel-arcade-btn inline-flex min-h-[52px] items-center justify-center gap-2 rounded-lg border-2 border-yellow-200 bg-gradient-to-b from-amber-400 to-amber-600 px-6 py-3 text-lg font-extrabold text-slate-950"
            >
              <span>🏆</span>
              <span>Xem Bảng Phong Thần</span>
            </Link>
          </div>
        </PixelFrame>
      </section>
    );
  }

  // 5. Submitting Result Interstitial
  if (phase === 'submitting_result') {
    return (
      <section className="mx-auto max-w-2xl px-3 py-14 text-center sm:px-6">
        <PixelFrame variant="gold" className="p-8">
          <p className="font-pixel text-2xl tracking-widest text-amber-300 uppercase">
            📜 Đang khắc chiến công lên Bảng Phong Thần...
          </p>
        </PixelFrame>
      </section>
    );
  }

  // 6. Active 16-Bit Monster Battle Arena
  return (
    <section className="mx-auto w-full max-w-4xl space-y-4 px-3 py-4 sm:px-6 sm:py-6">
      {/* Top Arena Navigation & Stage Progress Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-indigo-400/40 bg-[#0d1329]/90 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => {
            playClick();
            onExitToMap();
          }}
          className="pixel-arcade-btn inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border-2 border-slate-500 bg-slate-800 px-3 py-1.5 text-sm font-bold text-slate-200 hover:border-amber-300"
        >
          <span>🗺️</span>
          <span>Về Bản Đồ</span>
        </button>

        <div className="text-center">
          <p className="font-heading text-sm font-extrabold text-amber-300 sm:text-base">
            {activeStage.isRoyalArena ? '👑 ' : '⚔️ '}
            {activeStage.title}
          </p>
        </div>

        <span className="inline-flex min-h-[38px] items-center rounded-lg border-2 border-amber-400/60 bg-amber-500/15 px-3 py-1 font-heading text-sm font-extrabold text-amber-200">
          Câu {currentIndex + 1} / {questions.length}
        </span>
      </div>

      {/* 16-Bit RPG Combat Stage: Knight (Left) vs Monster Boss (Right) */}
      <PixelFrame
        variant={activeStage.isRoyalArena ? 'gold' : 'royal'}
        className="overflow-hidden p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
          {/* Player Knight Side */}
          <div className="flex flex-col items-center rounded-xl border-2 border-indigo-400/35 bg-[#0c1228]/90 p-3.5 sm:col-span-5 sm:items-start">
            <div className="flex w-full items-center justify-between gap-2">
              <span className="truncate text-base font-extrabold text-white">
                🛡️ {player.displayName}
              </span>
              <span className="rounded-md border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 font-heading text-xs font-extrabold text-amber-300 sm:text-sm">
                ⚡ {liveProjectedScore.toLocaleString('vi-VN')} đ
              </span>
            </div>

            {/* 5 Pixel Hearts ❤️❤️❤️❤️❤️ */}
            <div className="mt-2">
              <PixelHearts
                heartsLeft={heartsLeft}
                maxHearts={MAX_HEARTS}
                shaking={playerShaking}
              />
            </div>

            <div className="mt-3 flex w-full items-center justify-between gap-3">
              <div
                className={`rounded-xl border-2 border-indigo-300/60 bg-[#141e42] p-2 ${
                  knightAttacking
                    ? 'animate-knight-attack'
                    : playerShaking
                      ? 'animate-hurt-shake border-rose-400 bg-rose-950/60'
                      : ''
                }`}
              >
                <img
                  src={player.avatarUrl || getAvatarSpriteUrl(player.avatarId)}
                  alt={player.displayName}
                  className="pixel-art animate-rpg-float h-20 w-20 object-contain sm:h-24 sm:w-24"
                />
              </div>

              {/* Combo Fire Streak Counter */}
              <div className="flex flex-1 flex-col items-center justify-center text-center">
                {combo >= 2 ? (
                  <div className="animate-bounce rounded-xl border-2 border-orange-300 bg-gradient-to-b from-orange-500/35 to-rose-600/35 px-3 py-2 shadow-[0_0_18px_rgba(249,115,22,0.5)]">
                    <p className="font-heading text-base font-extrabold text-amber-200 sm:text-lg">
                      🔥 Combo x{combo}!
                    </p>
                    <p className="text-xs font-bold text-orange-200">
                      Đòn chém rực lửa!
                    </p>
                  </div>
                ) : combo === 1 ? (
                  <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2">
                    <p className="font-heading text-sm font-extrabold text-emerald-300">
                      ⚡ Chuỗi thắng x1
                    </p>
                    <p className="text-xs font-semibold text-slate-300">
                      Đúng tiếp để lên Combo!
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-700 bg-slate-900/60 px-3 py-2">
                    <p className="font-pixel text-base text-slate-400 uppercase">
                      Sẵn sàng tung chiêu
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Center VS Emblem */}
          <div className="hidden flex-col items-center justify-center sm:col-span-2 sm:flex">
            <span className="rounded-full border-2 border-amber-300/70 bg-slate-950 px-3 py-1.5 font-pixel text-2xl font-bold text-amber-300 shadow-lg">
              ⚔️ VS
            </span>
          </div>

          {/* Monster Boss Side */}
          <div className="flex flex-col items-center rounded-xl border-2 border-rose-400/40 bg-gradient-to-b from-[#1a1333] to-[#110d24] p-3.5 sm:col-span-5">
            <div className="flex w-full items-center justify-between gap-2">
              <span className="truncate text-base font-extrabold text-rose-200">
                👾 {activeStage.monsterName}
              </span>
              <span className="font-pixel text-base font-bold text-amber-300">
                HP {monsterHp}/{monsterMaxHp}
              </span>
            </div>

            {/* Retro 16-Bit Monster HP Bar */}
            <div
              aria-label={`Máu quái vật còn ${monsterHp} trên ${monsterMaxHp}`}
              className="mt-2 h-5 w-full overflow-hidden rounded-md border-2 border-slate-300/70 bg-slate-950 p-0.5"
            >
              <div
                style={{ width: `${monsterHpPercent}%` }}
                className={`h-full rounded-xs bg-gradient-to-r ${hpBarColor} transition-all duration-500`}
              />
            </div>

            {/* Monster Sprite + Sword Slash Beam + Floating -100 HP! Popup */}
            <div className="relative mt-3 flex h-28 w-full items-center justify-center sm:h-32">
              <img
                src={monsterSpriteUrl}
                alt={activeStage.monsterName}
                className={`pixel-art h-24 w-24 object-contain sm:h-28 sm:w-28 ${
                  monsterDamaged
                    ? 'animate-monster-hit'
                    : monsterAttacking
                      ? 'animate-monster-attack'
                      : 'animate-rpg-float'
                }`}
              />

              {/* Diagonal Sword Slash Flash VFX */}
              {monsterDamaged && (
                <div
                  key={`slash-${hitPopupKey}`}
                  aria-hidden="true"
                  className="animate-slash-beam pointer-events-none absolute h-3 w-32 rounded-full bg-gradient-to-r from-transparent via-yellow-200 to-cyan-300 shadow-[0_0_20px_#fef08a]"
                />
              )}

              {/* Floating -100 HP! Damage Number */}
              {monsterDamaged && (
                <div
                  key={`dmg-${hitPopupKey}`}
                  className="animate-damage-popup pointer-events-none absolute top-2 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-lg border-2 border-yellow-200 bg-rose-600 px-3 py-0.5 font-heading text-xl font-extrabold text-yellow-100 shadow-xl"
                >
                  ⚔️ -{lastDamage} HP!
                </div>
              )}
            </div>
          </div>
        </div>
      </PixelFrame>

      {/* Active Question Card (Multiple Choice | 16-Bit Letter Tiles | Word Order) */}
      {currentQuestion && (
        <PixelFrame variant="royal" className="p-4 sm:p-6">
          {currentQuestion.questionType === 'multiple_choice' && (
            <MultipleChoiceCard
              question={currentQuestion}
              locked={phase !== 'question'}
              onSubmitAnswer={(ans, idx) => handleAnswerSubmit(ans, idx)}
            />
          )}

          {currentQuestion.questionType === 'fill_blank' && (
            <LetterTilesCard
              question={currentQuestion}
              locked={phase !== 'question'}
              onSubmitAnswer={(ans) => handleAnswerSubmit(ans)}
            />
          )}

          {currentQuestion.questionType === 'word_order' && (
            <WordOrderCard
              question={currentQuestion}
              locked={phase !== 'question'}
              onSubmitAnswer={(ans) => handleAnswerSubmit(ans)}
            />
          )}

          {/* Celebratory Correct Hit Banner (auto-advances + instant Continue button) */}
          {phase === 'feedback_correct' && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-emerald-300 bg-emerald-900/65 px-4 py-3">
              <div>
                <p className="text-lg font-extrabold text-emerald-200">
                  ⚔️ TUYỆT CHIÊU CHÍNH XÁC! (-{lastDamage} HP Quái Vật)
                </p>
                <p className="text-base font-semibold text-emerald-50">
                  💡 {currentQuestion.explanationVi}
                </p>
              </div>
              <PixelButton
                variant="gold"
                size="sm"
                onClick={() =>
                  advanceToNextOrVictory({
                    nextAnswers: answers,
                    nextHearts: heartsLeft,
                    nextMaxCombo: maxCombo,
                    nextCorrectPoints: correctPoints,
                    nextCorrectCount: correctCount,
                  })
                }
              >
                {currentIndex + 1 >= questions.length
                  ? '🏆 Xem Chiến Thắng ▶'
                  : 'Câu tiếp theo ▶'}
              </PixelButton>
            </div>
          )}

          {/* Wrong Answer Feedback: NPC Cô Giáo + Live "✨ Hỏi Cô Giáo AI giải thích kỹ hơn" */}
          {phase === 'feedback_wrong' && (
            <div className="mt-5 space-y-4">
              <NpcSpeechBox
                npcName={npcName}
                npcSpriteUrl={npcAvatarUrl}
                badgeText="Cô Giáo Chỉ Điểm"
              >
                <div className="space-y-2">
                  <p className="text-base font-extrabold text-rose-300">
                    💔 Chưa chính xác rồi (-1 Tim ❤️ • Còn {heartsLeft} Tim)!
                  </p>

                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-400/50 bg-emerald-950/70 px-3.5 py-2">
                    <span className="text-lg font-extrabold text-emerald-300">
                      ✅ Đáp án đúng: {currentQuestion.correctAnswer}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playClick();
                        speakEnglish(
                          currentQuestion.ttsText || currentQuestion.correctAnswer,
                        );
                      }}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-md border border-amber-300/60 bg-amber-500/20 px-2.5 py-1 text-xs font-extrabold text-amber-200 hover:bg-amber-500/35"
                    >
                      🔊 Nghe phát âm
                    </button>
                  </div>

                  <p className="text-lg leading-relaxed font-semibold text-amber-50">
                    📖 <strong>Lời giải:</strong> {currentQuestion.explanationVi}
                  </p>
                </div>

                {/* Live AI Teacher Mentor Button & Reply */}
                <div className="mt-4 space-y-3 border-t border-amber-400/30 pt-3">
                  {!aiReply && (
                    <PixelButton
                      variant="gold"
                      size="md"
                      disabled={aiLoading}
                      onClick={() => handleAskTeacherAi(currentQuestion)}
                      className="shadow-[0_0_20px_rgba(251,191,36,0.4)]"
                    >
                      {aiLoading
                        ? '⏳ Cô Giáo AI đang phân tích câu trả lời của em...'
                        : '✨ Hỏi Cô Giáo AI giải thích kỹ hơn'}
                    </PixelButton>
                  )}

                  {aiError && (
                    <p className="rounded-lg border border-rose-400/60 bg-rose-950/70 px-3 py-2 text-sm font-bold text-rose-200">
                      ⚠️ {aiError}
                    </p>
                  )}

                  {aiReply && (
                    <div className="rounded-xl border-2 border-amber-300 bg-gradient-to-b from-indigo-950/95 to-slate-950/95 p-4 shadow-lg">
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-heading text-sm font-extrabold text-amber-300">
                          ✨ {aiReply.npcName} giảng thêm cho riêng em:
                        </span>
                        <span className="rounded bg-amber-400/20 px-2 py-0.5 text-xs font-bold text-amber-200">
                          {aiReply.source === 'ai'
                            ? 'Trợ lý AI Trực Tiếp'
                            : aiReply.source === 'cache'
                              ? 'Sổ Tay AI Tức Thì'
                              : 'Trợ Lý Sư Phạm Lớp 6'}
                        </span>
                      </div>
                      <p className="whitespace-pre-line text-lg leading-relaxed font-semibold text-slate-100">
                        {aiReply.reply}
                      </p>
                    </div>
                  )}

                  <div className="flex justify-end pt-1">
                    <PixelButton
                      variant="emerald"
                      size="lg"
                      onClick={() =>
                        advanceToNextOrVictory({
                          nextAnswers: answers,
                          nextHearts: heartsLeft,
                          nextMaxCombo: maxCombo,
                          nextCorrectPoints: correctPoints,
                          nextCorrectCount: correctCount,
                        })
                      }
                    >
                      {currentIndex + 1 >= questions.length
                        ? '🏆 Hoàn thành trận đấu ▶'
                        : 'Câu tiếp theo ▶'}
                    </PixelButton>
                  </div>
                </div>
              </NpcSpeechBox>
            </div>
          )}
        </PixelFrame>
      )}
    </section>
  );
}
