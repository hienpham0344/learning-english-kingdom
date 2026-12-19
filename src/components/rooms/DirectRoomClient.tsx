'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Lock,
  RotateCcw,
  ScrollText,
  Shield,
  Swords,
  Zap,
} from 'lucide-react';
import {
  AVATAR_OPTIONS,
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
  SCHOOL_NAME,
  getAvatarSpriteUrl,
  getMonsterSpriteUrl,
} from '@/lib/constants';
import { PageShell } from '@/components/layout/PageShell';
import {
  PixelBadge,
  PixelButton,
  PixelFrame,
  PixelInput,
} from '@/components/pixel/PixelFrame';
import { SideScrollerLevel } from '@/components/platformer/SideScrollerLevel';
import {
  GAME_ROOM_MODE_META,
  buildRoomJoinPath,
  toKingdomPlayerProfile,
  type CompleteStageGameRoomRequest,
  type CompleteStageGameRoomResponse,
  type JoinStageGameRoomResponse,
  type RoomPlayerProfile,
  type StageBattleSubmitFn,
  type StudentRoomBootstrapResponse,
} from '@/types/game-room';
import type { PlayerProfile, StageSummary } from '@/types/kingdom';
import {
  clearRoomPlayerToken,
  isValidRoomCode,
  normalizeAvatarId,
  normalizeRoomCode,
  persistRoomJoinLocally,
  readRememberedKnightIdentity,
  readRoomPlayerToken,
} from './room-storage';
import { RoomVictoryBoard } from './RoomVictoryBoard';
import { SpeedArenaGame } from './SpeedArenaGame';

export type DirectRoomViewPhase = 'playing' | 'victory';

export interface ActiveKnightRunSnapshot {
  runKey: string;
  stage: StageSummary;
  kingdomPlayer: PlayerProfile;
}

/**
 * Freezes `stage` and `kingdomPlayer` references for the lifetime of one active `'knight'` run
 * (`${roomId}:${playerId}:${playNonce}`) so post-battle state updates in `DirectRoomClient`
 * never pass a mutated `stage` reference that could re-initialize `SideScrollerLevel` mid-modal.
 */
export function getOrFreezeActiveKnightRunSnapshot(
  cache: { current: ActiveKnightRunSnapshot | null },
  runKey: string,
  roomStage: StageSummary,
  player: RoomPlayerProfile,
): ActiveKnightRunSnapshot {
  if (cache.current && cache.current.runKey === runKey) {
    return cache.current;
  }
  const snapshot: ActiveKnightRunSnapshot = {
    runKey,
    stage: {
      ...roomStage,
      bestScore: player.bestScore,
      stars: player.stars,
      cleared: player.cleared,
    },
    kingdomPlayer: toKingdomPlayerProfile(player),
  };
  cache.current = snapshot;
  return snapshot;
}

/**
 * Shared room run completion transport for both `'knight'` (`SideScrollerLevel`) and `'speed'` (`SpeedArenaGame`).
 * On HTTP 409 (`room closed`), awaits `onRoomClosed409` so `DirectRoomClient` transitions immediately
 * to the Closed Room Royal Scroll & final leaderboard instead of getting stuck on a retry banner.
 */
export async function submitRoomCompletionRequest(input: {
  normalizedCode: string;
  payload: CompleteStageGameRoomRequest;
  onRoomClosed409: () => Promise<unknown>;
  fetchImpl?: typeof fetch;
}): Promise<CompleteStageGameRoomResponse> {
  const {
    normalizedCode,
    payload,
    onRoomClosed409,
    fetchImpl = fetch,
  } = input;

  const res = await fetchImpl(
    `/api/rooms/${encodeURIComponent(normalizedCode)}/complete`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );

  if (res.status === 409) {
    await onRoomClosed409();
    throw new Error('Phòng chơi đã được giáo viên khóa sổ.');
  }

  const data = (await res.json().catch(() => ({}))) as
    | CompleteStageGameRoomResponse
    | { error?: string };

  if (!res.ok) {
    throw new Error(
      ('error' in data && data.error) ||
        'Máy chủ chưa lưu được điểm phòng chơi.',
    );
  }

  return data as CompleteStageGameRoomResponse;
}

export interface DirectRoomClientProps {
  rawCode: string;
  initialBootstrap?: StudentRoomBootstrapResponse | null;
  initialError?: string | null;
  initialPhase?: DirectRoomViewPhase;
  initialEditingIdentity?: boolean;
  onNavigateToRoomPath?: (path: string) => void;
}

function RoomTopBanner({
  roomCode,
  classNameLabel,
  modeLabel,
  isSpeed,
}: {
  roomCode: string;
  classNameLabel?: string | null;
  modeLabel?: string | null;
  isSpeed?: boolean;
}) {
  return (
    <header className="border-b-4 border-[#1b120c] bg-[#2a170e] px-3 py-2.5 text-[#fff8e7] shadow-[0_4px_0_#090d16] sm:px-5">
      <div className="mx-auto flex max-w-[var(--shell-max-w)] flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <PixelBadge variant="gold" size="sm">
            🏰 {SCHOOL_NAME}
          </PixelBadge>
          {classNameLabel && (
            <PixelBadge variant="royal" size="sm">
              Lớp: {classNameLabel}
            </PixelBadge>
          )}
          {modeLabel && (
            <PixelBadge variant={isSpeed ? 'crimson' : 'emerald'} size="sm">
              {isSpeed ? '⚡ ' : '⚔️ '}
              {modeLabel}
            </PixelBadge>
          )}
        </div>

        <PixelBadge variant="parchment" size="sm">
          MÃ PHÒNG: #{roomCode || '------'}
        </PixelBadge>
      </div>
    </header>
  );
}

function ManualRoomCodeJumpForm({
  defaultCode = '',
  onJump,
}: {
  defaultCode?: string;
  onJump: (targetCode: string) => void;
}) {
  const [manualCode, setManualCode] = useState(normalizeRoomCode(defaultCode));
  const valid = isValidRoomCode(manualCode);

  return (
    <form
      className="flex flex-col gap-2 sm:flex-row sm:items-center"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) {
          onJump(normalizeRoomCode(manualCode));
        }
      }}
    >
      <PixelInput
        value={manualCode}
        maxLength={6}
        onChange={(e) => setManualCode(normalizeRoomCode(e.target.value))}
        placeholder="Nhập mã 6 ký tự (VD: K6A1X9)"
        aria-label="Nhập mã phòng 6 ký tự"
        className="text-center font-mono text-base font-black tracking-widest uppercase sm:text-left"
      />
      <PixelButton
        type="submit"
        variant="gold"
        size="md"
        disabled={!valid}
        className="shrink-0"
      >
        <Compass size={16} /> Vào phòng khác →
      </PixelButton>
    </form>
  );
}

export function DirectRoomClient({
  rawCode,
  initialBootstrap,
  initialError,
  initialPhase,
  initialEditingIdentity = false,
  onNavigateToRoomPath,
}: DirectRoomClientProps) {
  const normalizedCode = useMemo(() => normalizeRoomCode(rawCode), [rawCode]);
  const hasHydratedProps =
    initialBootstrap !== undefined || initialError !== undefined;

  const initialRemembered = useMemo(() => {
    if (initialBootstrap?.player) {
      return {
        displayName: initialBootstrap.player.displayName,
        avatarId: normalizeAvatarId(String(initialBootstrap.player.avatarId)),
      };
    }
    return readRememberedKnightIdentity();
  }, [initialBootstrap]);

  const [bootstrap, setBootstrap] = useState<StudentRoomBootstrapResponse | null>(
    initialBootstrap ?? null,
  );
  const [loading, setLoading] = useState<boolean>(() => {
    if (hasHydratedProps) return false;
    return isValidRoomCode(normalizedCode);
  });
  const [bootError, setBootError] = useState<string | null>(() => {
    if (initialError !== undefined) return initialError;
    if (!isValidRoomCode(normalizedCode)) {
      return `Mã phòng "${rawCode || '...'}" không hợp lệ (cần đúng 6 chữ cái/chữ số).`;
    }
    return null;
  });

  const [displayName, setDisplayName] = useState<string>(
    initialRemembered.displayName,
  );
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>(
    String(initialRemembered.avatarId),
  );
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [editingIdentity, setEditingIdentity] = useState<boolean>(
    initialEditingIdentity,
  );

  const [phase, setPhase] = useState<DirectRoomViewPhase>(() => {
    if (initialPhase) return initialPhase;
    if (initialBootstrap?.player && initialBootstrap.player.attempts > 0) {
      return 'victory';
    }
    return 'playing';
  });
  const [playNonce, setPlayNonce] = useState(0);
  const [lastRunResult, setLastRunResult] =
    useState<CompleteStageGameRoomResponse | null>(null);
  const [refreshingBoard, setRefreshingBoard] = useState(false);
  const activeKnightRunRef = useRef<ActiveKnightRunSnapshot | null>(null);

  const navigateToRoom = useCallback(
    (nextCode: string) => {
      const targetPath = buildRoomJoinPath(nextCode);
      if (onNavigateToRoomPath) {
        onNavigateToRoomPath(targetPath);
        return;
      }
      if (typeof window !== 'undefined') {
        window.location.assign(targetPath);
      }
    },
    [onNavigateToRoomPath],
  );

  const fetchRoomBootstrap = useCallback(
    async (options?: { silentRefresh?: boolean }) => {
      if (!isValidRoomCode(normalizedCode)) {
        setLoading(false);
        setBootError(
          `Mã phòng "${rawCode || '...'}" không hợp lệ (cần đúng 6 chữ cái/chữ số).`,
        );
        return null;
      }

      if (options?.silentRefresh) {
        setRefreshingBoard(true);
      } else {
        setLoading(true);
      }

      try {
        const storedRoomToken = readRoomPlayerToken(normalizedCode);
        const qs = storedRoomToken
          ? `?playerToken=${encodeURIComponent(storedRoomToken)}`
          : '';
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(normalizedCode)}${qs}`,
          { cache: 'no-store' },
        );
        const payload = (await res.json().catch(() => ({}))) as
          | StudentRoomBootstrapResponse
          | { error?: string };

        if (!res.ok) {
          throw new Error(
            ('error' in payload && payload.error) ||
              `Không tìm thấy phòng chơi với mã #${normalizedCode}.`,
          );
        }

        const data = payload as StudentRoomBootstrapResponse;
        if (data.player) {
          persistRoomJoinLocally(normalizedCode, data.player);
          setDisplayName(data.player.displayName);
          setSelectedAvatarId(normalizeAvatarId(String(data.player.avatarId)));
          if (!options?.silentRefresh && initialPhase === undefined) {
            setPhase(data.player.attempts > 0 ? 'victory' : 'playing');
          }
        } else {
          if (storedRoomToken) {
            clearRoomPlayerToken(normalizedCode);
          }
          const remembered = readRememberedKnightIdentity();
          setDisplayName(remembered.displayName);
          setSelectedAvatarId(normalizeAvatarId(String(remembered.avatarId)));
        }

        setBootstrap(data);
        setBootError(null);
        return data;
      } catch (err) {
        if (!options?.silentRefresh) {
          setBootError(
            err instanceof Error
              ? err.message
              : 'Không thể kết nối tới phòng chơi.',
          );
        }
        return null;
      } finally {
        setLoading(false);
        setRefreshingBoard(false);
      }
    },
    [initialPhase, normalizedCode, rawCode],
  );

  useEffect(() => {
    if (hasHydratedProps) return;
    void fetchRoomBootstrap();
  }, [fetchRoomBootstrap, hasHydratedProps]);

  const handleJoinRoom = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (!bootstrap || joining) return;

      const cleanName = displayName.trim();
      if (cleanName.length < 2) {
        setJoinError('Em hãy nhập tên hiển thị ít nhất 2 ký tự nhé!');
        return;
      }

      setJoining(true);
      setJoinError(null);

      try {
        const existingToken =
          bootstrap.player?.playerToken ?? readRoomPlayerToken(normalizedCode);
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(normalizedCode)}/join`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              displayName: cleanName,
              avatarId: selectedAvatarId,
              ...(existingToken ? { playerToken: existingToken } : {}),
            }),
          },
        );

        const payload = (await res.json().catch(() => ({}))) as
          | JoinStageGameRoomResponse
          | { error?: string };

        if (res.status === 409) {
          // Room was closed by teacher right as student tapped join -> refresh to closed leaderboard
          await fetchRoomBootstrap();
          return;
        }

        if (!res.ok) {
          throw new Error(
            ('error' in payload && payload.error) ||
              'Chưa thể ghi danh vào phòng chơi. Em thử lại nhé!',
          );
        }

        const joined = payload as JoinStageGameRoomResponse;
        persistRoomJoinLocally(normalizedCode, joined.player);

        const wasEditingExisting = editingIdentity && joined.player.attempts > 0;
        setBootstrap((prev) =>
          prev
            ? {
                ...prev,
                room: joined.room,
                player: joined.player,
              }
            : null,
        );
        setEditingIdentity(false);
        setLastRunResult(null);
        setPlayNonce((n) => n + 1);
        setPhase(wasEditingExisting ? 'victory' : 'playing');
      } catch (err) {
        setJoinError(
          err instanceof Error
            ? err.message
            : 'Không thể kết nối máy chủ khi vào phòng.',
        );
      } finally {
        setJoining(false);
      }
    },
    [
      bootstrap,
      displayName,
      editingIdentity,
      fetchRoomBootstrap,
      joining,
      normalizedCode,
      selectedAvatarId,
    ],
  );

  // Shared completion handler for both `'knight'` (`SideScrollerLevel`) and `'speed'` (`SpeedArenaGame`)
  const submitRoomRunCompletion = useCallback(
    async (
      reqBody: CompleteStageGameRoomRequest,
    ): Promise<CompleteStageGameRoomResponse> => {
      const completed = await submitRoomCompletionRequest({
        normalizedCode,
        payload: reqBody,
        onRoomClosed409: () => fetchRoomBootstrap(),
      });

      persistRoomJoinLocally(normalizedCode, completed.player);
      setLastRunResult(completed);
      setBootstrap((prev) =>
        prev
          ? {
              ...prev,
              player: completed.player,
              room: {
                ...prev.room,
                leaderboard: completed.leaderboard,
              },
            }
          : null,
      );

      return completed;
    },
    [fetchRoomBootstrap, normalizedCode],
  );

  // Submit adapter for `'knight'` mode (`SideScrollerLevel`)
  const handleKnightBattleSubmit: StageBattleSubmitFn = useCallback(
    async (payload) =>
      submitRoomRunCompletion({
        playerToken: payload.playerToken,
        answers: payload.answers,
        heartsLeft: payload.heartsLeft,
        maxCombo: payload.maxCombo,
        timeSpentMs: payload.timeSpentMs ?? null,
      }),
    [submitRoomRunCompletion],
  );

  const handleSpeedArenaComplete = useCallback(
    (completed: CompleteStageGameRoomResponse) => {
      persistRoomJoinLocally(normalizedCode, completed.player);
      setLastRunResult(completed);
      setBootstrap((prev) =>
        prev
          ? {
              ...prev,
              player: completed.player,
              room: {
                ...prev.room,
                leaderboard: completed.leaderboard,
              },
            }
          : null,
      );
      setPhase('victory');
    },
    [normalizedCode],
  );

  // ==========================================================================
  // STATE 1: Loading / Not Found (with retry & manual 6-char room code jump!)
  // ==========================================================================
  if (loading) {
    return (
      <PageShell
        variant="kingdom"
        header={<RoomTopBanner roomCode={normalizedCode} />}
        mainClassName="flex items-center justify-center"
      >
        <PixelFrame
          variant="parchment"
          role="status"
          className="mx-auto max-w-md p-6 text-center text-[#1c130c]"
        >
          <p className="font-heading text-lg font-black">
            ⚔️ Đang mở cổng Phòng Đấu #{normalizedCode}...
          </p>
          <p className="mt-1.5 text-sm font-semibold text-[#5c351f]">
            Chuẩn bị vũ khí và bộ câu hỏi cho hiệp sĩ!
          </p>
        </PixelFrame>
      </PageShell>
    );
  }

  if (bootError || !bootstrap) {
    return (
      <PageShell
        variant="kingdom"
        header={<RoomTopBanner roomCode={normalizedCode} />}
        mainClassName="flex items-center justify-center"
      >
        <PixelFrame
          variant="parchment"
          role="alert"
          className="mx-auto w-full max-w-lg space-y-4 p-6 text-[#1c130c]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PixelBadge variant="crimson">Không tìm thấy phòng chơi</PixelBadge>
            {normalizedCode && (
              <PixelBadge variant="slate" size="sm">
                Mã đã nhập: {normalizedCode}
              </PixelBadge>
            )}
          </div>

          <div>
            <h1 className="font-heading text-xl font-black text-[#1c130c]">
              Chưa vào được cổng phòng QR
            </h1>
            <p className="mt-1 text-sm leading-[1.45] font-semibold text-[#5c351f]">
              {bootError ?? 'Phòng chơi không tồn tại hoặc mã QR đã bị gõ sai.'}
            </p>
          </div>

          {isValidRoomCode(normalizedCode) && (
            <div>
              <PixelButton
                variant="royal"
                size="md"
                onClick={() => void fetchRoomBootstrap()}
              >
                <RotateCcw size={15} /> Thử tải lại phòng #{normalizedCode}
              </PixelButton>
            </div>
          )}

          <div className="rounded-[2px] border-2 border-[#3b2316] bg-[#f5ead2] p-3.5">
            <p className="mb-2 text-xs font-extrabold tracking-wide text-[#5c351f] uppercase">
              Hoặc nhập mã phòng 6 ký tự trên bảng lớp:
            </p>
            <ManualRoomCodeJumpForm
              defaultCode={isValidRoomCode(normalizedCode) ? '' : normalizedCode}
              onJump={navigateToRoom}
            />
          </div>
        </PixelFrame>
      </PageShell>
    );
  }

  const { room, questions, player, npcName, npcGreeting, npcAvatarUrl } =
    bootstrap;
  const modeMeta = GAME_ROOM_MODE_META[room.gameMode] ?? GAME_ROOM_MODE_META.knight;
  const isSpeedMode = room.gameMode === 'speed';

  // ==========================================================================
  // STATE 2: Closed Room (`room.status === 'closed'`) -> Royal Scroll + Final Leaderboard
  // ==========================================================================
  if (room.status === 'closed') {
    return (
      <PageShell
        variant="hall"
        header={
          <RoomTopBanner
            roomCode={room.roomCode}
            classNameLabel={room.className}
            modeLabel={modeMeta.shortLabelVi}
            isSpeed={isSpeedMode}
          />
        }
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
          {/* 16-bit Royal Scroll Closed Room Banner */}
          <PixelFrame
            variant="gold"
            role="status"
            className="p-5 text-[#1c130c] sm:p-6"
          >
            <div className="flex flex-wrap items-center gap-2">
              <PixelBadge variant="crimson" icon={<Lock size={13} />}>
                PHÒNG ĐÃ KHÓA SỔ
              </PixelBadge>
              <PixelBadge variant="wood" size="sm">
                Ải: {room.stageTitle}
              </PixelBadge>
            </div>

            <h1 className="mt-3 flex items-center gap-2 font-heading text-xl font-black text-[#1c130c] sm:text-2xl">
              <ScrollText className="h-6 w-6 shrink-0 text-[#92400e]" />
              <span>Phòng chơi của {room.className} hiện đã đóng</span>
            </h1>
            <p className="mt-1.5 text-sm leading-[1.45] font-semibold text-[#5c351f]">
              Giáo viên đã khép lại phòng đấu này. Các hiệp sĩ có thể xem Bảng Vàng
              chung cuộc bên dưới hoặc nhập mã phòng mới để tiếp tục!
            </p>
          </PixelFrame>

          <RoomVictoryBoard
            room={room}
            player={player}
            leaderboard={room.leaderboard}
            isClosed
            refreshing={refreshingBoard}
            onRefreshBoard={() =>
              void fetchRoomBootstrap({ silentRefresh: true })
            }
          />

          <PixelFrame variant="parchment" className="p-4 text-[#1c130c]">
            <p className="mb-2 text-xs font-extrabold tracking-wide text-[#5c351f] uppercase">
              Cô giáo vừa mở mã phòng mới? Nhập ngay tại đây:
            </p>
            <ManualRoomCodeJumpForm onJump={navigateToRoom} />
          </PixelFrame>
        </div>
      </PageShell>
    );
  }

  // ==========================================================================
  // STATE 3: Quick Room Gate (`!player || editingIdentity`) -> 1-Tap Direct Game Entry!
  // ==========================================================================
  if (!player || editingIdentity) {
    return (
      <PageShell
        variant="kingdom"
        header={
          <RoomTopBanner
            roomCode={room.roomCode}
            classNameLabel={room.className}
            modeLabel={modeMeta.shortLabelVi}
            isSpeed={isSpeedMode}
          />
        }
      >
        <div className="mx-auto w-full max-w-2xl">
          <PixelFrame variant="parchment" className="p-5 text-[#1c130c] sm:p-6">
            {/* Room Context Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <PixelBadge variant="gold">Lớp {room.className}</PixelBadge>
                <PixelBadge
                  variant={isSpeedMode ? 'crimson' : 'emerald'}
                  icon={isSpeedMode ? <Zap size={13} /> : <Swords size={13} />}
                >
                  {modeMeta.labelVi}
                </PixelBadge>
              </div>
              <PixelBadge variant="wood" size="sm">
                {room.questionCount} câu hỏi
              </PixelBadge>
            </div>

            {/* Stage + Monster Preview Card */}
            <div className="mt-4 flex items-center gap-3.5 rounded-[2px] border-2 border-[#1b120c] bg-[#131b2e] p-3.5 text-[#fff8e7]">
              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-[2px] border-2 border-[#fbbf24] bg-[#1e293b] p-1">
                <img
                  src={room.monsterSpriteUrl || getMonsterSpriteUrl(room.monsterSprite)}
                  alt={room.monsterName}
                  width={48}
                  height={48}
                  className="h-11 w-11 object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold tracking-wider text-[#fbbf24] uppercase">
                  Ải Thử Thách Trực Tiếp · Đối thủ: {room.monsterName}
                </p>
                <h1 className="truncate font-heading text-lg font-black text-[#fff8e7] sm:text-xl">
                  {room.stageTitle}
                </h1>
                <p className="mt-0.5 text-xs text-[#cbd5e1]">
                  {modeMeta.descriptionVi}
                </p>
              </div>
            </div>

            {/* Optional NPC Welcome Strip */}
            {npcGreeting && (
              <div className="mt-3 flex items-center gap-2.5 rounded-[2px] border-2 border-[#d4b483] bg-[#fff8e7] px-3 py-2 text-xs text-[#442918]">
                <img
                  src={npcAvatarUrl || NPC_TEACHER_SPRITE}
                  alt={npcName || DEFAULT_NPC_NAME}
                  width={32}
                  height={32}
                  className="h-8 w-8 shrink-0 object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
                <p className="leading-[1.4] font-semibold">
                  <strong className="text-[#1c130c]">
                    {npcName || DEFAULT_NPC_NAME}:
                  </strong>{' '}
                  {npcGreeting}
                </p>
              </div>
            )}

            {/* Quick 1-Tap Sign-In Form */}
            <form onSubmit={handleJoinRoom} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="room-student-name"
                  className="mb-1.5 block font-heading text-sm font-extrabold text-[#1c130c]"
                >
                  1. Tên Hiệp Sĩ Của Em (Lớp {room.className}):
                </label>
                <PixelInput
                  id="room-student-name"
                  value={displayName}
                  maxLength={32}
                  hasError={Boolean(joinError)}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    if (joinError) setJoinError(null);
                  }}
                  placeholder="Nhập họ tên hoặc biệt danh của em..."
                />
              </div>

              <div>
                <span className="mb-2 block font-heading text-sm font-extrabold text-[#1c130c]">
                  2. Chọn Chiến Binh 16-bit Xuất Trận:
                </span>
                <div
                  role="radiogroup"
                  aria-label="Chọn hình đại diện hiệp sĩ"
                  className="grid grid-cols-3 gap-2 sm:grid-cols-6"
                >
                  {AVATAR_OPTIONS.map((opt) => {
                    const active = selectedAvatarId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setSelectedAvatarId(opt.id)}
                        className={`flex cursor-pointer flex-col items-center gap-1 rounded-[2px] border-2 p-2 text-center transition-transform active:translate-y-[1px] ${
                          active
                            ? 'border-[#1b120c] bg-[#fbbf24] text-[#1b120c] shadow-[inset_2px_2px_0_#fef08a,0_3px_0_#1b120c]'
                            : 'border-[#5c351f] bg-[#fff8e7] text-[#3b2316] hover:bg-[#fef3c7]'
                        }`}
                      >
                        <img
                          src={getAvatarSpriteUrl(opt.id)}
                          alt={opt.nameVi}
                          width={40}
                          height={40}
                          className="h-10 w-10 object-contain"
                          style={{ imageRendering: 'pixelated' }}
                        />
                        <span className="line-clamp-2 text-[11px] leading-[1.2] font-extrabold">
                          {opt.nameVi}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {joinError && (
                <div
                  role="alert"
                  className="rounded-[2px] border-2 border-[#9f1239] bg-[#fff1f2] px-3 py-2 text-xs font-extrabold text-[#9f1239]"
                >
                  ⚠️ {joinError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <PixelButton
                  type="submit"
                  variant="emerald"
                  size="xl"
                  disabled={joining}
                  className="w-full flex-1"
                >
                  <Shield size={18} />
                  <span>
                    {joining
                      ? 'Đang mở cổng đấu trường...'
                      : 'Vào thẳng Game ngay →'}
                  </span>
                  <ArrowRight size={18} />
                </PixelButton>

                {editingIdentity && player && (
                  <PixelButton
                    type="button"
                    variant="wood"
                    size="lg"
                    disabled={joining}
                    onClick={() => {
                      setDisplayName(player.displayName);
                      setSelectedAvatarId(
                        normalizeAvatarId(String(player.avatarId)),
                      );
                      setJoinError(null);
                      setEditingIdentity(false);
                    }}
                  >
                    Hủy
                  </PixelButton>
                )}
              </div>
            </form>
          </PixelFrame>
        </div>
      </PageShell>
    );
  }

  // ==========================================================================
  // STATE 4: Active Gameplay (`'knight'` SideScrollerLevel OR `'speed'` SpeedArenaGame)
  // ==========================================================================
  if (phase === 'playing') {
    const runKey = `${room.id}:${player.id}:${playNonce}`;
    if (room.gameMode === 'knight') {
      const frozenRun = getOrFreezeActiveKnightRunSnapshot(
        activeKnightRunRef,
        runKey,
        room.stage,
        player,
      );

      return (
        <div className="relative h-dvh w-full overflow-hidden">
          <SideScrollerLevel
            key={runKey}
            stage={frozenRun.stage}
            player={frozenRun.kingdomPlayer}
            npcName={npcName || DEFAULT_NPC_NAME}
            npcAvatarUrl={npcAvatarUrl || NPC_TEACHER_SPRITE}
            initialQuestions={questions}
            submitBattle={handleKnightBattleSubmit}
            exitLabel="Xem Bảng Vàng Phòng"
            onExitToMap={() => setPhase('victory')}
            onBattleSynced={(_stageId, result) => {
              if ('leaderboard' in result) {
                const roomResult = result as CompleteStageGameRoomResponse;
                setLastRunResult(roomResult);
              }
            }}
          />
        </div>
      );
    }

    return (
      <PageShell
        variant="kingdom"
        header={
          <RoomTopBanner
            roomCode={room.roomCode}
            classNameLabel={room.className}
            modeLabel={modeMeta.shortLabelVi}
            isSpeed
          />
        }
      >
        <SpeedArenaGame
          key={runKey}
          room={room}
          player={player}
          questions={questions}
          exitLabel="Xem Bảng Vàng Phòng"
          submitCompletion={submitRoomRunCompletion}
          onExitToBoard={() => setPhase('victory')}
          onComplete={handleSpeedArenaComplete}
        />
      </PageShell>
    );
  }

  // ==========================================================================
  // STATE 5: RoomVictoryBoard (Celebration + Per-Room Leaderboard + Replay / Switch)
  // ==========================================================================
  return (
    <PageShell
      variant="hall"
      header={
        <RoomTopBanner
          roomCode={room.roomCode}
          classNameLabel={room.className}
          modeLabel={modeMeta.shortLabelVi}
          isSpeed={isSpeedMode}
        />
      }
    >
      <RoomVictoryBoard
        room={room}
        player={player}
        leaderboard={room.leaderboard}
        lastRun={lastRunResult}
        refreshing={refreshingBoard}
        onPlayAgain={() => {
          setLastRunResult(null);
          setPlayNonce((n) => n + 1);
          setPhase('playing');
        }}
        onSwitchIdentity={() => {
          setDisplayName(player.displayName);
          setSelectedAvatarId(normalizeAvatarId(String(player.avatarId)));
          setJoinError(null);
          setEditingIdentity(true);
        }}
        onRefreshBoard={() =>
          void fetchRoomBootstrap({ silentRefresh: true })
        }
      />
    </PageShell>
  );
}
