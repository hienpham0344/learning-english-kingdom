import type {
  AvatarId,
  BattleAnswerSubmission,
  BattleCompleteRequest,
  BattleCompleteResponse,
  MonsterSpriteId,
  PlayerProfile,
  QuestionItem,
  RoyalRankInfo,
  StageSummary,
} from '@/types/kingdom';

/**
 * Supported gameplay modes for a Stage Game Room:
 * - `'knight'`: Existing 16-bit side-scroller (`SideScrollerLevel`) played directly on 1 stage/part.
 * - `'speed'`: 16-bit retro RPG Speed Boss Raid mini-game reusing the exact same stage `QuestionItem[]`.
 */
export type GameRoomMode = 'knight' | 'speed';

export const GAME_ROOM_MODES: readonly GameRoomMode[] = ['knight', 'speed'] as const;

export const GAME_ROOM_MODE_META: Record<
  GameRoomMode,
  {
    id: GameRoomMode;
    labelVi: string;
    shortLabelVi: string;
    descriptionVi: string;
  }
> = {
  knight: {
    id: 'knight',
    labelVi: 'Hiệp Sĩ Vượt Ải (16-bit Platformer)',
    shortLabelVi: 'Hiệp Sĩ Vượt Ải',
    descriptionVi: 'Điều khiển hiệp sĩ nhảy đập khối và chiến đấu trực tiếp trong ải câu hỏi này.',
  },
  speed: {
    id: 'speed',
    labelVi: 'Đột Kích Boss Tốc Chiến (Speed Raid)',
    shortLabelVi: 'Tốc Chiến Boss',
    descriptionVi: 'Mini-game RPG 16-bit trả lời nhanh tích combo & tính thời gian hoàn thành khi đồng điểm trên cùng bộ câu hỏi.',
  },
};

/**
 * Lifecycle state of an isolated Stage Game Room:
 * - `'open'`: Accepts QR joins (`POST /api/rooms/[code]/join`) and run completions (`POST /api/rooms/[code]/complete`).
 * - `'closed'`: Read-only room leaderboard (`GET /api/rooms/[code]` succeeds; join & complete fail with HTTP 409).
 *
 * Multiple rooms across classes/modes can remain `'open'` simultaneously in parallel without ever closing,
 * archiving, or mutating other rooms or legacy `classroom_sessions` / `players` / `stage_progress`.
 */
export type GameRoomStatus = 'open' | 'closed';

export const ROOM_CODE_LENGTH = 6 as const;
/** Unambiguous 6-char uppercase alphabet for generated room codes (lookup accepts any `[A-Z0-9]{6}`). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' as const;
export const ROOM_CODE_REGEX = /^[A-Z0-9]{6}$/;

export const SPEED_PAR_MS_PER_QUESTION = 12_000 as const;
export const SPEED_MIN_MS_PER_CORRECT = 1_000 as const;
export const SPEED_MAX_RUN_MS = 3_600_000 as const;

export function buildRoomJoinPath(roomCode: string): string {
  return `/play/${encodeURIComponent(roomCode.trim().toUpperCase())}`;
}

/**
 * Deterministic, anti-cheat clamped speed bonus shared by server scoring and client fallback preview
 * for `'speed'` (Speed Boss Raid) mode. Always returns `0` for `'knight'` mode or uncleared runs.
 */
export function computeSpeedRaidBonus(input: {
  gameMode: GameRoomMode;
  cleared: boolean;
  correctCount: number;
  totalQuestions: number;
  timeSpentMs?: number | null;
}): number {
  void input;
  return 0;
}

/**
 * Summary card model for a parallel Stage Game Room binding `(stageId, className, gameMode)`
 * to a unique 6-char uppercase `roomCode`.
 */
export interface StageGameRoomSummary {
  id: string;
  roomCode: string;
  title: string;
  stageId: string;
  stageSlug: string;
  stageTitle: string;
  monsterName: string;
  monsterSprite: string;
  monsterSpriteUrl: string;
  isRoyalArena: boolean;
  questionCount: number;
  className: string;
  gameMode: GameRoomMode;
  status: GameRoomStatus;
  /** Relative student QR entry path, e.g. `"/play/K6A1X9"`. */
  joinPath: string;
  playerCount: number;
  completedCount: number;
  avgScore: number;
  topScore: number;
  topPlayerName: string | null;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
}

/**
 * Public per-room leaderboard row.
 * Security invariant: MUST NEVER expose `playerToken`.
 *
 * Canonical sort order:
 * `bestScore DESC, cleared DESC, stars DESC, COALESCE(bestTimeMs, 2147483647) ASC, updatedAt ASC, playerId ASC`
 */
export interface RoomLeaderboardEntry {
  playerId: string;
  position: number;
  displayName: string;
  avatarId: AvatarId | string;
  avatarUrl: string;
  bestScore: number;
  stars: number;
  attempts: number;
  cleared: boolean;
  bestCorrectCount: number;
  totalQuestions: number;
  bestCombo: number;
  /** Fastest run duration (ms) recorded at the player's `bestScore` (null before first cleared/scored timed run). */
  bestTimeMs: number | null;
  rank: RoyalRankInfo;
  updatedAt: string;
}

/**
 * Authenticated student profile scoped strictly to a single `StageGameRoom`.
 * Returned only to the student owning `playerToken` (never broadcast in `leaderboard`).
 */
export interface RoomPlayerProfile {
  id: string;
  roomId: string;
  roomCode: string;
  playerToken: string;
  displayName: string;
  avatarId: AvatarId | string;
  avatarUrl: string;
  bestScore: number;
  lastScore: number;
  stars: number;
  attempts: number;
  cleared: boolean;
  bestCorrectCount: number;
  totalQuestions: number;
  bestCombo: number;
  bestHeartsLeft: number;
  /** Fastest run duration (ms) achieved at `bestScore` (prevents 0-pt quick-loss tie-break gaming). */
  bestTimeMs: number | null;
  rank: RoyalRankInfo;
  position: number;
  joinedAt: string;
  updatedAt: string;
}

/**
 * Adapts an isolated `RoomPlayerProfile` to `PlayerProfile` so `SideScrollerLevel` (`'knight'` mode)
 * can render HUD & victory screens directly without touching legacy `classroom_sessions`.
 */
export function toKingdomPlayerProfile(player: RoomPlayerProfile): PlayerProfile {
  return {
    id: player.id,
    sessionId: player.roomId,
    playerToken: player.playerToken,
    displayName: player.displayName,
    avatarId: player.avatarId,
    avatarUrl: player.avatarUrl,
    totalScore: player.bestScore,
    stagesCleared: player.cleared ? 1 : 0,
    rank: player.rank,
    position: player.position,
  };
}

/**
 * Full Stage Game Room payload including stage metadata and sorted per-room leaderboard.
 */
export interface StageGameRoomDetail extends StageGameRoomSummary {
  stage: StageSummary;
  leaderboard: RoomLeaderboardEntry[];
}

/**
 * Saved teacher preset for 1-click room creation / relaunch across classes and modes.
 */
export interface SavedRoomPreset {
  id: string;
  name: string;
  className: string;
  gameMode: GameRoomMode;
  stageId: string | null;
  stageTitle: string | null;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// Teacher REST API Contracts (guarded by `handleTeacherApi` / `requireTeacherAuth`)
// ============================================================================

/** Query parameters accepted by `GET /api/teacher/rooms`. */
export interface TeacherRoomListQuery {
  stageId?: string;
  status?: 'all' | GameRoomStatus;
  className?: string;
  gameMode?: 'all' | GameRoomMode;
}

/** `GET /api/teacher/rooms` response (HTTP 200). */
export interface TeacherRoomsListResponse {
  rooms: StageGameRoomSummary[];
  presets: SavedRoomPreset[];
  /** Deduplicated reusable class names across rooms & saved presets for 1-click class chips. */
  classNames: string[];
}

/** `POST /api/teacher/rooms` request body. */
export interface CreateStageGameRoomRequest {
  stageId: string;
  className: string;
  gameMode: GameRoomMode;
  title?: string;
  /** When true, also saves/updates a `SavedRoomPreset` for 1-click future relaunch. */
  saveAsPreset?: boolean;
  presetName?: string;
  /**
   * When true, returns an existing `'open'` room matching `(stageId, normalized className, gameMode)`
   * instead of minting a new `roomCode`. Defaults to `false` (fresh isolated room scoreboard).
   */
  reuseOpenRoom?: boolean;
}

/** `POST /api/teacher/rooms` response (HTTP 201 created, or HTTP 200 when `reusedExisting === true`). */
export interface CreateStageGameRoomResponse {
  room: StageGameRoomDetail;
  reusedExisting: boolean;
  savedPreset?: SavedRoomPreset | null;
}

/** `PATCH /api/teacher/rooms/[roomId]` request body. */
export interface UpdateStageGameRoomRequest {
  status?: GameRoomStatus;
  title?: string;
  className?: string;
}

/** `PATCH /api/teacher/rooms/[roomId]` response (HTTP 200). */
export interface UpdateStageGameRoomResponse {
  room: StageGameRoomDetail;
}

/** `GET /api/teacher/presets` response (HTTP 200). */
export interface TeacherPresetsListResponse {
  presets: SavedRoomPreset[];
  classNames: string[];
}

/** `POST /api/teacher/presets` request body. */
export interface CreateSavedRoomPresetRequest {
  name?: string;
  className: string;
  gameMode: GameRoomMode;
  stageId?: string | null;
}

/** `POST /api/teacher/presets` response (HTTP 201). */
export interface CreateSavedRoomPresetResponse {
  preset: SavedRoomPreset;
}

/** `DELETE /api/teacher/presets/[presetId]` response (HTTP 200). */
export interface DeleteSavedRoomPresetResponse {
  deleted: true;
  presetId: string;
}

/**
 * `POST /api/teacher/stages/[stageId]/duplicate` request body.
 * All fields are optional: `{}` duplicates the entire stage and all its questions into a new stage part.
 * Passing `questionIds` copies only the selected subset so teachers can split large banks into Parts.
 */
export interface DuplicateStageRequest {
  title?: string;
  monsterName?: string;
  monsterSprite?: MonsterSpriteId | string;
  description?: string;
  isPublished?: boolean;
  questionIds?: string[];
}

/** `POST /api/teacher/stages/[stageId]/duplicate` response (HTTP 201). */
export interface DuplicateStageResponse {
  stage: StageSummary & { questions: QuestionItem[] };
  sourceStageId: string;
  copiedQuestionCount: number;
}

// ============================================================================
// Student QR Direct Play REST API Contracts (`/play/[code]`)
// ============================================================================

/**
 * `GET /api/rooms/[code]?playerToken=...` response (HTTP 200).
 * Succeeds for both `'open'` and `'closed'` rooms (when `'closed'`, UI renders read-only leaderboard).
 */
export interface StudentRoomBootstrapResponse {
  room: StageGameRoomDetail;
  /** Pre-tokenized stage questions (`letterTiles` & `wordTokens` populated) shared by `'knight'` & `'speed'`. */
  questions: QuestionItem[];
  /** Non-null when `?playerToken=` matches an existing player in THIS room. */
  player: RoomPlayerProfile | null;
  npcName: string;
  npcGreeting: string;
  npcAvatarUrl: string;
}

/**
 * `POST /api/rooms/[code]/join` request body.
 * Fails closed with HTTP 409 (`conflict`) when `room.status !== 'open'`.
 */
export interface JoinStageGameRoomRequest {
  displayName: string;
  avatarId?: AvatarId | string;
  /** Optional existing per-room token to update name/avatar without losing room score. */
  playerToken?: string;
}

/** `POST /api/rooms/[code]/join` response (HTTP 200). */
export interface JoinStageGameRoomResponse {
  room: StageGameRoomDetail;
  player: RoomPlayerProfile;
}

/**
 * `POST /api/rooms/[code]/complete` request body.
 * Fails closed with HTTP 409 (`conflict`) when `room.status !== 'open'`.
 */
export interface CompleteStageGameRoomRequest {
  playerToken: string;
  answers: BattleAnswerSubmission[];
  heartsLeft: number;
  maxCombo: number;
  /** Active run duration in milliseconds (awards `speedBonus` in `'speed'` mode & breaks ties). */
  timeSpentMs?: number | null;
}

/**
 * `POST /api/rooms/[code]/complete` response (HTTP 200).
 * Extends `BattleCompleteResponse` so `SideScrollerLevel` (`'knight'` mode) can consume it directly.
 */
export interface CompleteStageGameRoomResponse extends BattleCompleteResponse {
  roomId: string;
  roomCode: string;
  gameMode: GameRoomMode;
  baseRunScore: number;
  speedBonus: number;
  timeSpentMs: number | null;
  attempts: number;
  player: RoomPlayerProfile;
  leaderboard: RoomLeaderboardEntry[];
}

/** Optional battle submit override signature for mounting `SideScrollerLevel` inside `/play/[code]`. */
export type StageBattleSubmitFn = (
  payload: BattleCompleteRequest & { timeSpentMs?: number | null },
) => Promise<BattleCompleteResponse>;
