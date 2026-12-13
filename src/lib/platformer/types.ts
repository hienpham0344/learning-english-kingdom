import type { QuestionItem, StageSummary } from '@/types/kingdom';

export interface PlatformerInput {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  interactJustPressed: boolean;
}

export type BiomeThemeId =
  | 'village'
  | 'school_meadow'
  | 'haunted_castle'
  | 'crystal_forest'
  | 'dragon_cavern'
  | 'lightning_tower'
  | 'royal_citadel';

export interface StageMonsterNode {
  id: string;
  name: string;
  spriteId: string;
  isBoss: boolean;
  questionIndices: number[];
  currentHp: number;
  maxHp: number;
  defeated: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  gateX: number;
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

export interface StageStepEvents {
  activeMonster: StageMonsterNode | null;
  reachedGoalFlag: boolean;
  coinsCollectedDelta: number;
  progressRatio: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Platform extends Box {
  oneWay: boolean;
  motion?: { x: number; y: number; dx: number; dy: number };
}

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
  attackTimer: number;
  hurtTimer: number;
}

export interface Monster extends StageMonsterNode {
  homeX: number;
  hurtTimer: number;
  counterAttackTimer: number;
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
    x: number; y: number; vx: number; vy: number; color: string; life: number;
    kind: 'spark' | 'coin' | 'star' | 'wing';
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

export interface StageWorldState extends CommonWorld {
  stage: StageSummary;
  questions: QuestionItem[];
  theme: BiomeThemeId;
  monsters: Monster[];
  engagedMonsterId: string | null;
  goalFlag: Box;
  reachedGoalFlag: boolean;
}
