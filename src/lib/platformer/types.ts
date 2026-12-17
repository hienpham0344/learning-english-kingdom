import type { QuestionItem, StageSummary } from '@/types/kingdom';

export interface PlatformerInput {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  guidedJump?: boolean;
  interactJustPressed?: boolean;
}

export type BiomeThemeId =
  | 'village'
  | 'school_meadow'
  | 'haunted_castle'
  | 'crystal_forest'
  | 'dragon_cavern'
  | 'lightning_tower'
  | 'royal_citadel';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StageMonsterNode extends Box {
  id: string;
  name: string;
  spriteId: string;
  isBoss: boolean;
  questionIndices: number[];
  currentHp: number;
  maxHp: number;
  defeated: boolean;
  gateX: number;
}

export interface AnswerBlock extends Box {
  id: string;
  bayIndex: number;
  optionIndex: number;
  badge: string;
  label: string;
  value: string;
  isCorrect: boolean;
  orderIndex?: number;
  lockedOrder: number | null;
  state: 'active' | 'correct' | 'wrong';
  wrongTried: boolean;
  wrongTriedAtStep: number;
  wrongFlashTimer: number;
  bumpTimer: number;
}

export interface TypingPedestal extends Box {
  id: string;
  bayIndex: number;
  label: string;
  triggerMinX: number;
  triggerMaxX: number;
  state: 'active' | 'solved';
  pulseTimer: number;
  wrongFlashTimer: number;
}

export interface Monster extends StageMonsterNode {
  homeX: number;
  hurtTimer: number;
  counterAttackTimer: number;
  patrolMinX?: number;
  patrolMaxX?: number;
  vx?: number;
  facing?: 1 | -1;
  shielded?: boolean;
  stunTimer?: number;
  deathPhase?: 0 | 1 | 2 | 3;
  deathTimer?: number;
  deathVx?: number;
  deathVy?: number;
  telegraphTimer?: number;
}

export interface QuestionBay {
  index: number;
  question: QuestionItem;
  startX: number;
  endX: number;
  gateX: number;
  gateOpenProgress: number;
  blocks: AnswerBlock[];
  typingPedestal: TypingPedestal | null;
  monster: Monster;
  completed: boolean;
  hadWrongAttempt: boolean;
  wordOrderChunks: string[];
  wordOrderStep: number;
}

export interface StarProjectile {
  id: string;
  bayIndex: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  active: boolean;
}

export interface StepAnswerEvent {
  bayIndex: number;
  questionIndex: number;
  question: QuestionItem;
  blockId: string;
  submittedAnswer: string;
  isCorrect: boolean;
  firstTryCorrect: boolean;
  bayCompleted: boolean;
}

export interface MissionStarsState {
  clear: boolean;
  accuracy80: boolean;
  coinsAndNoPit: boolean;
  total: 0 | 1 | 2 | 3;
}

export interface StageStepEvents {
  answerEvents: StepAnswerEvent[];
  activeBayIndex: number;
  currentQuestion: QuestionItem | null;
  clearedBaysCount: number;
  activeMonster: StageMonsterNode | null;
  nearTypingBayIndex: number | null;
  reachedGoalFlag: boolean;
  coinsCollectedDelta: number;
  progressRatio: number;
  hazardDamageEvents?: { reason: 'monster' | 'pit' | 'boss_hazard'; x: number; y: number }[];
  wordOrderProgressEvent?: { bayIndex: number; wordOrderStep: number; totalSteps: number } | null;
  chestOpenedDelta?: boolean;
  pitFallCount?: number;
  missionStars?: MissionStarsState;
}

export interface VillageStepEvents {
  nearbyPortalStage: StageSummary | null;
  nearTeacherNpc: boolean;
  nearLeaderboardMonument: boolean;
  triggeredStage: StageSummary | null;
  triggeredTeacherNpc: boolean;
  triggeredLeaderboard: boolean;
  coinsCollectedDelta: number;
}

export interface Platform extends Box {
  oneWay: boolean;
  motion?: { x: number; y: number; dx: number; dy: number };
}

export type Pose = 'idle' | 'run' | 'jump' | 'apex' | 'fall' | 'skid' | 'land' | 'attack' | 'hurt' | 'die';

export interface Player extends Box {
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  standingOn: Platform | null;
  lastSafeX: number;
  coyoteTime: number;
  jumpsRemaining: number;
  maxJumps: number;
  manualJumpActive?: boolean;
  jumpBufferTimer?: number;
  invincibleTimer?: number;
  autoStompBayIndex?: number | null;
  mushroomBounceTimer?: number;
  landSquashTimer?: number;
  skidTimer?: number;
  skidFacing?: 1 | -1;
  walkPhase?: number;
  animFrame?: number;
  animState?: Pose;
  attackTimer: number;
  hurtTimer: number;
}

export interface CommonWorld {
  playerAvatarId: string;
  playerName: string;
  player: Player;
  spawnX: number;
  cameraLagX: number;
  groundY: number;
  worldWidth: number;
  platforms: Platform[];
  mushrooms: (Box & { bounceTimer: number })[];
  coins: { x: number; y: number; collected: boolean }[];
  particles: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    color: string;
    life: number;
    kind: 'spark' | 'coin' | 'star' | 'wing';
    shape?: 'dust';
  }[];
  floatingTexts: { x: number; y: number; text: string; color: string; life: number }[];
  timeSec: number;
}

export interface VillageWorldState extends CommonWorld {
  stages: StageSummary[];
  npcName: string;
  topKingName: string | null;
  portals: (Box & { stage: StageSummary })[];
  teacherNpc: Box;
  leaderboardMonument: Box;
}

export interface PlayerDeathState {
  phase: 'freeze' | 'bounce' | 'done';
  elapsedSec: number;
  freezeDurationSec: number;
  minTotalDurationSec: number;
  bounceElapsedSec: number;
  originX: number;
}

export interface DangerPit {
  x: number;
  width: number;
  warningSignX: number;
  respawnX: number;
}

export interface BossHazard extends Box {
  id: string;
  vx: number;
  active: boolean;
}

export interface TreasureChest extends Box {
  opened: boolean;
  openTimer: number;
  bonusCoins: number;
}

export interface PopCoin {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
}

export interface StageWorldState extends CommonWorld {
  stage: StageSummary;
  questions: QuestionItem[];
  theme: BiomeThemeId;
  bays: QuestionBay[];
  activeBayIndex: number;
  autoBonkBlockId: string | null;
  deathAnim: PlayerDeathState | null;
  projectiles: StarProjectile[];
  flagSlideProgress: number;
  monsters: Monster[];
  engagedMonsterId: string | null;
  goalFlag: Box;
  reachedGoalFlag: boolean;
  hideCanvasQuestionSign?: boolean;
  dangerPits?: DangerPit[];
  bossHazards?: BossHazard[];
  treasureChest?: TreasureChest;
  popCoins?: PopCoin[];
  pitFallCount?: number;
  totalCoinsCount?: number;
  collectedCoinsCount?: number;
  firstTryCorrectCount?: number;
}
