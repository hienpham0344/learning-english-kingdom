import type { AiProviderPreflight } from '@/types/ai-studio';

export type QuestionType = 'multiple_choice' | 'fill_blank' | 'word_order' | 'typing';

export type RoyalRankId =
  | 'king'
  | 'prime_minister'
  | 'general'
  | 'knight'
  | 'scholar'
  | 'citizen';

export type MonsterSpriteId =
  | 'chalk-golem'
  | 'castle-goblin'
  | 'friendly-slime'
  | 'present-simple-dragon'
  | 'present-continuous-wizard'
  | 'royal-boss';

export type AvatarId =
  | 'knight-1'
  | 'knight-2'
  | 'knight-3'
  | 'knight-4'
  | 'knight-5'
  | 'knight-6';

export type AiProvider = 'auto' | 'gemini' | 'openai';

export type AiExplainSource = 'ai' | 'cache' | 'fallback';

export interface RoyalRankInfo {
  id: RoyalRankId;
  titleVi: string;
  subtitleVi: string;
  emoji: string;
  badgeBg: string;
  badgeBorder: string;
  textColor: string;
}

export interface AvatarOption {
  id: string;
  nameVi: string;
  spriteUrl: string;
}

export interface MonsterSpriteOption {
  id: MonsterSpriteId;
  nameVi: string;
  spriteUrl: string;
}

export interface StageSummary {
  id: string;
  slug: string;
  title: string;
  monsterName: string;
  monsterSprite: string;
  monsterSpriteUrl: string;
  description: string;
  isRoyalArena: boolean;
  isPublished: boolean;
  sortOrder: number;
  questionCount: number;
  bestScore: number;
  stars: number;
  cleared: boolean;
}

export interface PlayerProfile {
  id: string;
  sessionId: string;
  playerToken: string;
  displayName: string;
  avatarId: string;
  avatarUrl: string;
  totalScore: number;
  stagesCleared: number;
  rank: RoyalRankInfo;
  position?: number;
}

export interface KingdomStateResponse {
  sessionId: string;
  sessionName: string;
  schoolName: string;
  npcName: string;
  npcGreeting: string;
  npcAvatarUrl: string;
  stages: StageSummary[];
  player: PlayerProfile | null;
}

export interface QuestionItem {
  id: string;
  stageId: string;
  questionType: QuestionType;
  prompt: string;
  ttsText?: string | null;
  options?: string[] | null;
  correctAnswer: string;
  acceptedAnswers?: string[] | null;
  explanationVi: string;
  points: number;
  letterTiles?: string[];
  wordTokens?: string[];
}

export interface BattleAnswerSubmission {
  questionId: string;
  answer: string;
}

export interface BattleCompleteRequest {
  playerToken: string;
  stageId: string;
  answers: BattleAnswerSubmission[];
  heartsLeft: number;
  maxCombo: number;
}

export interface BattleCompleteResponse {
  cleared: boolean;
  runScore: number;
  bestScore: number;
  isNewRecord: boolean;
  stars: number;
  correctCount: number;
  totalQuestions: number;
  totalScore: number;
  rank: RoyalRankInfo;
  position: number;
}

export interface LeaderboardEntry {
  playerId: string;
  position: number;
  displayName: string;
  avatarId: string;
  avatarUrl: string;
  totalScore: number;
  stagesCleared: number;
  rank: RoyalRankInfo;
}

export interface LeaderboardResponse {
  sessionId: string;
  sessionName: string;
  updatedAt: string;
  entries: LeaderboardEntry[];
}

export interface AiExplainRequest {
  questionId: string;
  wrongAnswer: string;
  playerToken?: string;
}

export interface AiExplainResponse {
  reply: string;
  source: AiExplainSource;
  npcName: string;
}

export interface TeacherSettingsPublic {
  npcName: string;
  npcGreeting: string;
  npcAvatarId: string;
  sessionId: string;
  sessionName: string;
  aiProvider: AiProvider;
  hasAiKey: boolean;
  preflight?: AiProviderPreflight;
  aiBaseUrl: string;
  aiModel: string;
}

export interface TeacherSettingsUpdateRequest {
  npcName?: string;
  npcGreeting?: string;
  npcAvatarId?: string;
  sessionName?: string;
  newPin?: string;
  aiProvider?: AiProvider;
  aiApiKey?: string;
  aiBaseUrl?: string;
  aiModel?: string;
}

export interface AiGenerateQuestionsRequest {
  topic: string;
  stageTitle: string;
  monsterName: string;
  monsterSprite: string;
  description?: string;
  questionCount: number;
  questionTypes?: QuestionType[];
}

export interface ImportQuestionsRequest {
  stageId?: string;
  newStageTitle?: string;
  monsterName?: string;
  monsterSprite?: string;
  rawText: string;
}
