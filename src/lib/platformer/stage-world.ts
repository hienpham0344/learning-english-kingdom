import { MONSTER_SPRITE_LIST } from '@/lib/constants';
import { isAnswerCorrect } from '@/lib/ranking';
import type { QuestionItem, StageSummary } from '@/types/kingdom';
import { camera } from './camera';
import {
  baseWorld, bottom, burst, center, clamp, coinArc, dust, monsterHop, mushroom, platform,
  popCoin, stepPhysics, syncPlayerPose, timestep,
} from './physics';
import { playCoinSfx, playGateOpenSfx, playPortalSfx } from './sfx';
import type {
  AnswerBlock,
  BiomeThemeId,
  Box,
  DangerPit,
  MissionStarsState,
  Monster,
  PlatformerInput,
  QuestionBay,
  StageStepEvents,
  StageWorldState,
  StarProjectile,
  StepAnswerEvent,
  TypingPedestal,
} from './types';

const BADGE_LETTERS = ['A', 'B', 'C', 'D', 'E'];
const DEATH_GRAVITY = 1750;

const GRADE6_VOCAB_FALLBACK = [
  'library',
  'compass',
  'uniform',
  'kitchen',
  'friendly',
  'temple',
  'museum',
  'station',
  'notebook',
  'bicycle',
  'garden',
  'village',
];

const SHORT_TOKEN_FALLBACK = ['B', 'C', 'D', 'E', 'is', 'am', 'are', 'do', 'go'];

const THEMES: BiomeThemeId[] = [
  'school_meadow',
  'haunted_castle',
  'crystal_forest',
  'dragon_cavern',
  'lightning_tower',
  'royal_citadel',
];

export const START_ZONE_WIDTH = 320;
export const PLAYER_SPAWN_X = 120;
// Preserve the block spacing and leave room for even the 120px boss to patrol.
export const BAY_WIDTH_4 = 944;
export const BAY_WIDTH_5 = 1116;
// Leave room to land after a full-speed launch from the far edge of the mushroom.
const INTERLUDE_WIDTH = 688;
const PATROL_SPEED = 48;
export const BAY_WIDTH_TYPING = 640;
export const VICTORY_STRETCH_WIDTH = 360;
export const BLOCK_WIDTH = 136;
export const BLOCK_HEIGHT = 56;
export const BLOCK_GAP = 36;
export const BLOCK_OFFSET_FROM_GROUND = 172;
export const TYPING_PEDESTAL_WIDTH = 120;
export const TYPING_PEDESTAL_HEIGHT = 112;

export function stageTheme(stage: StageSummary): BiomeThemeId {
  if (stage.isRoyalArena) return 'royal_citadel';
  const index = MONSTER_SPRITE_LIST.findIndex((s) => s.id === stage.monsterSprite);
  return THEMES[index] ?? THEMES[stage.sortOrder - 1] ?? 'school_meadow';
}

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function nextRand(state: { s: number }): number {
  let x = state.s || 123456789;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.s = x >>> 0;
  return state.s / 4294967296;
}

function seededShuffle<T>(items: readonly T[], seedText: string): T[] {
  const arr = [...items];
  const state = { s: hashSeed(seedText) || 987654321 };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function normalizeAnswerText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function stripLeadingOptionPrefix(opt: string): string {
  return opt.replace(/^[A-Da-d]\s*[.):-]\s*/, '').trim();
}

function generateSpellingVariants(word: string): string[] {
  const clean = word.trim();
  const variants: string[] = [];
  if (clean.length <= 2) {
    return SHORT_TOKEN_FALLBACK.filter((w) => normalizeAnswerText(w) !== normalizeAnswerText(clean));
  }

  const vowelMap: Record<string, string> = {
    a: 'e',
    e: 'a',
    i: 'e',
    o: 'u',
    u: 'o',
    A: 'E',
    E: 'A',
    I: 'E',
    O: 'U',
    U: 'O',
  };

  // 1. Vowel substitutions at different positions
  for (let i = 1; i < clean.length; i++) {
    const rep = vowelMap[clean[i]];
    if (rep) {
      variants.push(clean.slice(0, i) + rep + clean.slice(i + 1));
    }
  }

  // 2. Double or drop inner consonant
  const consonants = 'bcdfglmnprstvz';
  for (let i = 1; i < clean.length - 1; i++) {
    const ch = clean[i].toLowerCase();
    if (consonants.includes(ch)) {
      if (clean[i] === clean[i + 1]) {
        variants.push(clean.slice(0, i) + clean.slice(i + 1));
      } else {
        variants.push(clean.slice(0, i + 1) + clean[i] + clean.slice(i + 1));
      }
      break;
    }
  }

  // 3. Adjacent inner character transpose
  if (clean.length >= 4) {
    const mid = Math.max(1, Math.min(clean.length - 2, Math.floor(clean.length / 2)));
    if (clean[mid] !== clean[mid + 1]) {
      variants.push(clean.slice(0, mid) + clean[mid + 1] + clean[mid] + clean.slice(mid + 2));
    }
  }

  // 4. Common Grade-6 suffix / silent-e tweaks
  if (clean.endsWith('e') && clean.length >= 4) {
    variants.push(clean.slice(0, -1));
  } else if (clean.endsWith('ful')) {
    variants.push(clean + 'l');
  } else if (clean.endsWith('y') && clean.length >= 4) {
    variants.push(clean.slice(0, -1) + 'ie');
  } else {
    variants.push(clean + 'e');
  }

  return variants;
}

function buildFillBlankOptions(
  question: QuestionItem,
  allQuestions: QuestionItem[],
  bayIndex: number,
): string[] {
  const correct = question.correctAnswer.trim() || 'answer';
  const normCorrect = normalizeAnswerText(correct);
  const correctWordCount = correct.split(/\s+/).length;
  const seen = new Set<string>([normCorrect]);
  const distractors: string[] = [];

  const tryPush = (cand: string) => {
    const trimmed = cand.trim();
    const norm = normalizeAnswerText(trimmed);
    if (!trimmed || seen.has(norm)) return;
    seen.add(norm);
    distractors.push(trimmed);
  };

  // 1. Pull smart sibling answers from the same stage of similar length & word count
  const siblingCandidates = seededShuffle(
    allQuestions
      .map((q) => q.correctAnswer.trim())
      .filter((ans) => {
        if (!ans) return false;
        const wc = ans.split(/\s+/).length;
        return wc === correctWordCount && wc <= 2 && Math.abs(ans.length - correct.length) <= 5;
      }),
    `sib:${question.id}:${bayIndex}`,
  );
  for (const sib of siblingCandidates) {
    if (distractors.length >= 2) break;
    tryPush(sib);
  }

  // 2. Plausible Grade-6 spelling distractors
  for (const variant of generateSpellingVariants(correct)) {
    if (distractors.length >= 3) break;
    tryPush(variant);
  }

  // 3. Fallback Grade-6 core vocabulary bank
  const fallbackPool =
    correct.length <= 2
      ? SHORT_TOKEN_FALLBACK
      : seededShuffle(GRADE6_VOCAB_FALLBACK, `fb:${question.id}:${bayIndex}`);
  for (const fb of fallbackPool) {
    if (distractors.length >= 3) break;
    tryPush(fb);
  }

  while (distractors.length < 3) {
    tryPush(`${correct}${distractors.length + 1}`);
  }

  return seededShuffle([correct, ...distractors.slice(0, 3)], `fill:${question.id}:${bayIndex}`);
}

export function extractOrderedWordChunks(question: QuestionItem): string[] {
  const rawSentence = question.correctAnswer.trim();
  let words: string[];

  if (rawSentence) {
    const optWords = (question.options ?? []).map((s) => s.trim()).filter(Boolean);
    if (
      optWords.length >= 2 &&
      normalizeAnswerText(optWords.join(' ')) === normalizeAnswerText(rawSentence)
    ) {
      words = optWords;
    } else {
      words = rawSentence.split(/\s+/).filter(Boolean);
    }
  } else {
    words = (question.wordTokens ?? []).map((s) => s.trim()).filter(Boolean);
  }

  if (words.length === 0) return ['Hello'];
  if (words.length <= 4) return words;

  // Merge >4 words into 4 clean balanced grammatical phrase chunks
  const chunks: string[] = [];
  for (let i = 0; i < 4; i++) {
    const start = Math.floor((i * words.length) / 4);
    const end = Math.floor(((i + 1) * words.length) / 4);
    chunks.push(words.slice(start, end).join(' '));
  }
  return chunks;
}

function shuffleChunkIndices(chunks: string[], seedText: string): number[] {
  const indices = chunks.map((_, i) => i);
  if (indices.length <= 1) return indices;

  const shuffled = seededShuffle(indices, seedText);
  const inSolvedOrder = shuffled.every((idx, pos) => idx === pos);
  if (inSolvedOrder) {
    for (let i = 0; i < shuffled.length - 1; i++) {
      for (let j = i + 1; j < shuffled.length; j++) {
        if (normalizeAnswerText(chunks[shuffled[i]]) !== normalizeAnswerText(chunks[shuffled[j]])) {
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
          return shuffled;
        }
      }
    }
    // Even if tokens had identical text, swap indices 0 and 1
    [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
  }
  return shuffled;
}

function buildBayBlocks(
  question: QuestionItem,
  allQuestions: QuestionItem[],
  bayIndex: number,
  bayStartX: number,
  bayWidth: number,
  groundY: number,
): { blocks: AnswerBlock[]; wordOrderChunks: string[] } {
  if (question.questionType === 'typing') {
    return { blocks: [], wordOrderChunks: [] };
  }

  const blockY = groundY - BLOCK_OFFSET_FROM_GROUND;

  if (question.questionType === 'word_order') {
    const chunks = extractOrderedWordChunks(question);
    const shuffledOrder = shuffleChunkIndices(chunks, `wo:${question.id}:${bayIndex}`);
    const count = shuffledOrder.length;
    const totalSpan = count * BLOCK_WIDTH + Math.max(0, count - 1) * BLOCK_GAP;
    const usableWidth = bayWidth - 268;
    const firstX = Math.round(bayStartX + Math.max(24, (usableWidth - totalSpan) / 2));

    const blocks: AnswerBlock[] = shuffledOrder.map((grammaticalIdx, slotIdx) => ({
      id: `bay-${bayIndex}-block-${slotIdx}`,
      bayIndex,
      optionIndex: slotIdx,
      badge: BADGE_LETTERS[slotIdx] ?? String(slotIdx + 1),
      label: chunks[grammaticalIdx],
      value: chunks[grammaticalIdx],
      isCorrect: false,
      orderIndex: grammaticalIdx,
      lockedOrder: null,
      state: 'active',
      wrongTried: false,
      wrongTriedAtStep: -1,
      wrongFlashTimer: 0,
      bumpTimer: 0,
      x: firstX + slotIdx * (BLOCK_WIDTH + BLOCK_GAP),
      y: blockY,
      width: BLOCK_WIDTH,
      height: BLOCK_HEIGHT,
    }));

    return { blocks, wordOrderChunks: chunks };
  }

  let options: string[];
  if (question.questionType === 'multiple_choice') {
    const raw = (question.options ?? []).map((s) => s.trim()).filter(Boolean);
    if (raw.length >= 2) {
      options = raw.slice(0, 5);
    } else {
      const padded = buildFillBlankOptions(question, allQuestions, bayIndex);
      const merged = [...raw];
      for (const cand of padded) {
        if (merged.length >= 4) break;
        if (!merged.some((m) => normalizeAnswerText(m) === normalizeAnswerText(cand))) {
          merged.push(cand);
        }
      }
      options = merged.slice(0, 4);
    }
  } else {
    options = buildFillBlankOptions(question, allQuestions, bayIndex);
  }

  const normTarget = normalizeAnswerText(question.correctAnswer);
  let matchedIdx = options.findIndex((opt) => normalizeAnswerText(opt) === normTarget);
  if (matchedIdx < 0) {
    matchedIdx = options.findIndex(
      (opt) => normalizeAnswerText(stripLeadingOptionPrefix(opt)) === normTarget,
    );
  }
  if (matchedIdx < 0 && options.length > 0) {
    options[0] = question.correctAnswer.trim() || options[0];
    matchedIdx = 0;
  }

  const count = options.length;
  const totalSpan = count * BLOCK_WIDTH + Math.max(0, count - 1) * BLOCK_GAP;
  const usableWidth = bayWidth - 268;
  const firstX = Math.round(bayStartX + Math.max(20, (usableWidth - totalSpan) / 2));

  const blocks: AnswerBlock[] = options.map((opt, slotIdx) => ({
    id: `bay-${bayIndex}-block-${slotIdx}`,
    bayIndex,
    optionIndex: slotIdx,
    badge: BADGE_LETTERS[slotIdx] ?? String(slotIdx + 1),
    label: stripLeadingOptionPrefix(opt) || opt,
    value: opt,
    isCorrect: slotIdx === matchedIdx,
    lockedOrder: null,
    state: 'active',
    wrongTried: false,
    wrongTriedAtStep: -1,
    wrongFlashTimer: 0,
    bumpTimer: 0,
    x: firstX + slotIdx * (BLOCK_WIDTH + BLOCK_GAP),
    y: blockY,
    width: BLOCK_WIDTH,
    height: BLOCK_HEIGHT,
  }));

  return { blocks, wordOrderChunks: [] };
}

function buildTypingPedestal(
  bayIndex: number,
  bayStartX: number,
  bayWidth: number,
  gateX: number,
  groundY: number,
): TypingPedestal {
  const centerX = Math.round(bayStartX + (bayWidth - 200) * 0.56);
  const x = Math.round(centerX - TYPING_PEDESTAL_WIDTH / 2);
  const y = Math.round(groundY - TYPING_PEDESTAL_HEIGHT);
  return {
    id: `bay-${bayIndex}-typing-pedestal`,
    bayIndex,
    label: 'GÕ ĐÁP ÁN',
    x,
    y,
    width: TYPING_PEDESTAL_WIDTH,
    height: TYPING_PEDESTAL_HEIGHT,
    triggerMinX: Math.max(bayStartX - 24, x - 96),
    triggerMaxX: Math.min(x + TYPING_PEDESTAL_WIDTH + 72, gateX - 260),
    state: 'active',
    pulseTimer: 0,
    wrongFlashTimer: 0,
  };
}

function buildBayMonster(
  stage: StageSummary,
  bayIndex: number,
  totalBays: number,
  readingEndX: number,
  gateX: number,
  groundY: number,
): Monster {
  const isBoss = bayIndex === totalBays - 1;
  const bossSprite = stage.isRoyalArena ? 'royal-boss' : stage.monsterSprite;
  const minions = MONSTER_SPRITE_LIST.filter((s) => s.id !== 'royal-boss');
  const stageSpriteIdx = Math.max(
    0,
    MONSTER_SPRITE_LIST.findIndex((s) => s.id === bossSprite),
  );
  const pickedMinion = minions[(stageSpriteIdx + bayIndex) % minions.length] ?? MONSTER_SPRITE_LIST[0];

  const size = isBoss ? 120 : 88;
  const patrolMinX = readingEndX + 56;
  const patrolMaxX = gateX - size - 12;
  const homeX = Math.round((patrolMinX + patrolMaxX) / 2);
  const questionIndices = [bayIndex];
  const maxHp = isBoss ? Math.max(2, questionIndices.length) : 1;

  return {
    id: `${stage.id}-monster-${bayIndex}`,
    name: isBoss ? stage.monsterName : pickedMinion.nameVi,
    spriteId: isBoss ? bossSprite : pickedMinion.id,
    isBoss,
    questionIndices,
    currentHp: maxHp,
    maxHp,
    patrolMinX,
    patrolMaxX,
    vx: -PATROL_SPEED,
    facing: -1,
    shielded: true,
    stunTimer: 0,
    deathPhase: 0,
    deathTimer: 0,
    deathVx: 0,
    deathVy: 0,
    telegraphTimer: 0,
    defeated: false,
    x: homeX,
    homeX,
    y: groundY - size,
    width: size,
    height: size,
    gateX,
    hurtTimer: 0,
    counterAttackTimer: 0,
  };
}

export function createStageWorld(params: {
  stage: StageSummary;
  questions: QuestionItem[];
  playerAvatarId: string;
  playerName: string;
}): StageWorldState {
  const base = baseWorld(params.playerAvatarId, params.playerName, PLAYER_SPAWN_X, 0);
  const bays: QuestionBay[] = [];
  const monsters: Monster[] = [];
  const dangerPits: DangerPit[] = [];
  const theme = stageTheme(params.stage);
  const biome = THEMES.indexOf(theme);

  let cursorX = START_ZONE_WIDTH;
  const total = params.questions.length;

  for (let i = 0; i < total; i++) {
    const q = params.questions[i];
    const rawOptsCount =
      q.questionType === 'multiple_choice'
        ? (q.options ?? []).map((s) => s.trim()).filter(Boolean).length
        : 4;
    const bayWidth =
      q.questionType === 'typing'
        ? BAY_WIDTH_TYPING
        : rawOptsCount >= 5
          ? BAY_WIDTH_5
          : BAY_WIDTH_4;
    const bayStartX = cursorX;
    const bayEndX = bayStartX + bayWidth;
    const gateX = bayEndX;

    // 3 fun gold coins leading cleanly into each bay (strictly past the previous gate!)
    const coinStartX = i === 0 ? 196 : bayStartX + 24;
    for (let c = 0; c < 3; c++) {
      base.coins.push({
        x: coinStartX + c * 32,
        y: base.groundY - 38,
        collected: false,
      });
    }

    const { blocks, wordOrderChunks } = buildBayBlocks(
      q,
      params.questions,
      i,
      bayStartX,
      bayWidth,
      base.groundY,
    );
    const typingPedestal =
      q.questionType === 'typing'
        ? buildTypingPedestal(i, bayStartX, bayWidth, gateX, base.groundY)
        : null;
    const readingEndX = typingPedestal?.triggerMaxX ??
      Math.max(bayStartX, ...blocks.map((block) => block.x + block.width));
    const monster = buildBayMonster(params.stage, i, total, readingEndX, gateX, base.groundY);
    monsters.push(monster);

    bays.push({
      index: i,
      question: q,
      startX: bayStartX,
      endX: bayEndX,
      gateX,
      gateOpenProgress: 0,
      blocks,
      typingPedestal,
      monster,
      completed: false,
      hadWrongAttempt: false,
      wordOrderChunks,
      wordOrderStep: 0,
    });

    cursorX = bayEndX;
    if (i < total - 1) {
      const x = gateX + 120;
      dangerPits.push({ x, width: 80, respawnX: x - 56, warningSignX: x - 28 });
      coinArc(base, x - 36, 82, 5);
      // Both props stay on the far bank, even at the ends of the platform's travel.
      const rise = 40 + (biome % 3) * 8;
      platform(base, x + 100, 54, rise, biome % 2 ? 8 : 0, biome % 2 ? 0 : 6);
      mushroom(base, x + 176);
      cursorX += INTERLUDE_WIDTH;
    }
  }

  const flagX = cursorX + 240;
  base.worldWidth = cursorX + VICTORY_STRETCH_WIDTH;

  let slabX = 0;
  for (const pit of dangerPits) {
    platform(base, slabX, pit.x - slabX);
    slabX = pit.x + pit.width;
  }
  platform(base, slabX, base.worldWidth - slabX);
  const treasureChest = {
    x: flagX - 72, y: base.groundY - 36, width: 44, height: 36,
    opened: false, openTimer: 0, bonusCoins: 5,
  };

  return {
    ...base,
    stage: params.stage,
    questions: params.questions,
    theme,
    dangerPits,
    treasureChest,
    bossHazards: [],
    popCoins: [],
    pitFallCount: 0,
    firstTryCorrectCount: 0,
    collectedCoinsCount: 0,
    totalCoinsCount: base.coins.length + treasureChest.bonusCoins,
    bays,
    activeBayIndex: 0,
    autoBonkBlockId: null,
    deathAnim: null,
    projectiles: [],
    flagSlideProgress: 0,
    monsters,
    engagedMonsterId: null,
    goalFlag: {
      x: flagX,
      y: base.groundY - 196,
      width: 56,
      height: 196,
    },
    reachedGoalFlag: false,
  };
}

function solveQuestion(world: StageWorldState, bay: QuestionBay, origin: Box, guided: boolean): void {
  // A solved quiz is locked immediately. Only a stomp clears the combat gate.
  if (!bay.hadWrongAttempt) world.firstTryCorrectCount = (world.firstTryCorrectCount ?? 0) + 1;
  for (const block of bay.blocks) {
    if (block.state === 'active') block.state = 'wrong';
  }
  world.autoBonkBlockId = null;
  if (guided) world.player.autoStompBayIndex = bay.index;
  const m = bay.monster;
  world.player.attackTimer = 0.28;

  const startX = center(origin);
  const startY = origin.y + origin.height * 0.4;
  const targetX = center(m);
  const targetY = m.y + m.height / 2;

  const bolt: StarProjectile = {
    id: `star-${bay.index}-${world.timeSec.toFixed(3)}`,
    bayIndex: bay.index,
    x: startX,
    y: startY,
    startX,
    startY,
    targetX,
    targetY,
    progress: 0,
    active: true,
  };
  world.projectiles.push(bolt);
}

function rewardBonk(world: StageWorldState, block: AnswerBlock) {
  burst(world, center(block), block.y - 6, 8, ['#ffb51b', '#fff3a6', '#ffdf48', '#fffde4'], 'prize');
}

function penalizeWrongBonk(world: StageWorldState, bay: QuestionBay, block: AnswerBlock): void {
  bay.hadWrongAttempt = true;
  block.wrongTried = true;
  block.wrongFlashTimer = 0.55;
  bay.monster.counterAttackTimer = 0.36;
  world.player.hurtTimer = 0.5;

  burst(world, center(world.player), world.player.y + 18, 10, ['#ef4444', '#f59e0b', '#fb7185'], 'spark');
  world.floatingTexts.push({
    x: center(block),
    y: block.y - 12,
    text: 'Chưa đúng!',
    color: '#ef4444',
    life: 0.85,
  });
}

function bonk(world: StageWorldState, bay: QuestionBay, block: AnswerBlock): StepAnswerEvent | null {
  if (block.state !== 'active') return null;
  const guided = world.autoBonkBlockId === block.id;
  if (guided) world.autoBonkBlockId = null;
  const p = world.player;
  p.y = Math.max(p.y, bottom(block) + 2);
  p.vy = 150;
  p.jumpsRemaining = 0;
  p.manualJumpActive = false;
  block.bumpTimer = 0.22;

  const ordered = bay.question.questionType === 'word_order';
  const correct = ordered
    ? normalizeAnswerText(block.value) === normalizeAnswerText(bay.wordOrderChunks[bay.wordOrderStep] ?? '')
    : block.isCorrect;
  const solved = correct && (!ordered || bay.wordOrderStep + 1 === bay.wordOrderChunks.length);
  if (correct) {
    rewardBonk(world, block);
    block.state = 'correct';
    if (ordered) {
      bay.wordOrderStep++;
      for (const sibling of bay.blocks) {
        if (sibling.state === 'active') sibling.wrongTriedAtStep = -1;
      }
    }
    block.lockedOrder = ordered ? bay.wordOrderStep : 1;
    if (solved) solveQuestion(world, bay, block, guided);
    else {
      playCoinSfx();
      world.floatingTexts.push({
        x: center(block), y: block.y - 10, text: `✓ #${bay.wordOrderStep}`, color: '#10b981', life: 0.75,
      });
    }
  } else {
    if (ordered) {
      if (block.wrongTriedAtStep === bay.wordOrderStep) return null;
      block.wrongTriedAtStep = bay.wordOrderStep;
    } else block.state = 'wrong';
    penalizeWrongBonk(world, bay, block);
  }

  return {
    bayIndex: bay.index,
    questionIndex: bay.index,
    question: bay.question,
    blockId: block.id,
    submittedAnswer: solved ? bay.question.correctAnswer : block.value,
    isCorrect: correct,
    firstTryCorrect: correct && !bay.hadWrongAttempt,
    bayCompleted: solved,
  };
}

function obstacleAhead(world: StageWorldState, direction: number): boolean {
  const p = world.player;
  const ahead = (x: number, width: number) => {
    const gap = direction > 0 ? x - (p.x + p.width) : p.x - (x + width);
    return gap >= -p.width && gap <= 60;
  };
  return !!world.dangerPits?.some((pit) => ahead(pit.x, pit.width)) ||
    world.platforms.some((tile) => tile.oneWay && tile.y < bottom(p) - 4 && ahead(tile.x, tile.width));
}

function guidedInput(world: StageWorldState, raw: PlatformerInput, dt: number): PlatformerInput {
  const p = world.player;
  if (raw.left || raw.right || raw.jumpJustPressed) {
    world.autoBonkBlockId = null;
    p.autoStompBayIndex = null;
    return raw;
  }
  if (!world.autoBonkBlockId && p.autoStompBayIndex == null) return raw;
  const bay = world.bays.find((b) => !b.completed);
  const block = bay?.blocks.find((b) => b.id === world.autoBonkBlockId && b.state === 'active');
  if (!block) world.autoBonkBlockId = null;
  const m = bay && p.autoStompBayIndex === bay.index && !bay.monster.defeated && !bay.monster.deathPhase
    ? bay.monster : null;
  if (!m) p.autoStompBayIndex = null;
  if (!block && !m) return raw;

  const target = block ?? m!;
  const dx = center(target) - center(p);
  const distance = Math.abs(dx);
  let direction = Math.sign(dx);
  const wave = world.bossHazards?.some((h) => h.active && h.y < bottom(p) &&
    h.x <= p.x + p.width + 64 && h.x + h.width >= p.x - 64);
  let launch = p.grounded && !!wave;
  if (m?.shielded) {
    // The bolt tracks the patrol. Brake in the reading zone until impact.
    direction = 0;
    p.vx = 0;
  } else if (block && distance <= 24) {
    direction = 0;
    p.vx = 0;
    p.x += dx * Math.min(1, 18 * dt);
    launch ||= p.grounded;
  } else if (m) {
    const gap = distance - (m.width + p.width) / 2;
    launch ||= p.grounded && gap <= 86;
    // A 120px boss is taller than a single jump. Use the second jump on ascent.
    if (gap < 100 && p.jumpsRemaining > 0 && !p.grounded && p.vy < 0 &&
        bottom(p) > m.y && p.vy > -400 && m.isBoss) launch = true;
    if (gap < 32 && bottom(p) > m.y) {
      // Leave headroom even if a resumed patrol is walking into the take-off point.
      direction = gap < 18 ? -direction : 0;
      p.vx = direction * PATROL_SPEED;
    } else if (distance <= 18) {
      direction = 0;
      p.vx = 0;
    }
  }
  if (direction && p.grounded && obstacleAhead(world, direction)) launch = true;
  return { left: direction < 0, right: direction > 0, jumpHeld: true, jumpJustPressed: launch, guidedJump: true };
}

function decayBlockTimers(bay: QuestionBay, dt: number): void {
  for (const block of bay.blocks) {
    block.bumpTimer = Math.max(0, block.bumpTimer - dt);
    block.wrongFlashTimer = Math.max(0, block.wrongFlashTimer - dt);
  }
  if (bay.typingPedestal) {
    bay.typingPedestal.pulseTimer = Math.max(0, bay.typingPedestal.pulseTimer - dt);
    bay.typingPedestal.wrongFlashTimer = Math.max(0, bay.typingPedestal.wrongFlashTimer - dt);
  }
}

export function startPlayerDeath(world: StageWorldState): void {
  if (world.deathAnim) return;
  const p = world.player;
  world.autoBonkBlockId = null;
  p.autoStompBayIndex = null;
  p.manualJumpActive = false;
  p.vx = 0;
  p.vy = 0;
  p.grounded = false;
  p.standingOn = null;
  p.attackTimer = 0;
  p.hurtTimer = 0;
  p.animState = 'die';
  p.animFrame = 0;
  world.deathAnim = {
    phase: 'freeze',
    elapsedSec: 0,
    freezeDurationSec: 0.34,
    minTotalDurationSec: 1.42,
    bounceElapsedSec: 0,
    originX: p.x,
  };
  burst(world, center(p), p.y + 6, 8, ['#fbbf24', '#ef4444', '#ffffff'], 'star');
}

export function stepPlayerDeath(world: StageWorldState, dt: number, exitBelowY?: number): boolean {
  const death = world.deathAnim;
  if (!death || death.phase === 'done') return true;
  const safeDt = timestep(dt);
  death.elapsedSec += safeDt;
  world.timeSec += safeDt;

  // Finish the wrong-answer effects without advancing collisions, pickups or monsters.
  const bay = world.bays[world.activeBayIndex];
  if (bay) decayBlockTimers(bay, safeDt);
  for (const particle of world.particles) {
    particle.life -= safeDt;
    particle.x += particle.vx * safeDt;
    particle.y += particle.vy * safeDt;
    particle.vy += (particle.shape === 'dust' ? 140 : 360) * safeDt;
  }
  for (const text of world.floatingTexts) {
    text.life -= safeDt;
    text.y -= 34 * safeDt;
  }
  if (world.particles.length) world.particles = world.particles.filter((pt) => pt.life > 0);
  if (world.floatingTexts.length) world.floatingTexts = world.floatingTexts.filter((t) => t.life > 0);

  const p = world.player;
  p.x = death.originX;
  if (death.phase === 'freeze') {
    p.vy = 0;
    if (death.elapsedSec >= death.freezeDurationSec) {
      death.phase = 'bounce';
      death.bounceElapsedSec = 0;
      p.vy = -620;
    }
    return false;
  }

  death.bounceElapsedSec += safeDt;
  p.vy += DEATH_GRAVITY * safeDt;
  p.y += p.vy * safeDt;
  const targetExitY = exitBelowY ?? (world.groundY + 420);
  if ((p.y > targetExitY && death.elapsedSec >= death.minTotalDurationSec) || death.elapsedSec >= 2.8) {
    death.phase = 'done';
  }
  return death.phase === 'done';
}

type DamageEvents = NonNullable<StageStepEvents['hazardDamageEvents']>;

function overlaps(a: Box, b: Box) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < bottom(b) && bottom(a) > b.y;
}

function stepMonster(world: StageWorldState, bay: QuestionBay, dt: number) {
  const m = bay.monster;
  m.hurtTimer = Math.max(0, m.hurtTimer - dt);
  m.counterAttackTimer = Math.max(0, m.counterAttackTimer - dt);
  if (m.defeated) return;
  if (m.deathPhase) {
    m.deathTimer = Math.max(0, (m.deathTimer ?? 0) - dt);
    if (m.deathPhase === 2) {
      m.x += (m.deathVx ?? 0) * dt;
      m.y += (m.deathVy ?? 0) * dt;
      m.deathVy = (m.deathVy ?? 0) + 980 * dt;
    }
    if (m.deathTimer > 0) return;
    if (m.deathPhase === 1) {
      m.deathPhase = 2;
      m.deathTimer = 0.38;
      m.deathVx = center(m) >= center(world.player) ? 95 : -95;
      m.deathVy = -260;
    } else if (m.deathPhase === 2) {
      m.deathPhase = 3;
      m.deathTimer = 0.2;
      dust(world, center(m), m.y + m.height / 2, 0, 5);
    } else {
      m.defeated = true;
    }
    return;
  }

  if (m.isBoss && m.telegraphTimer) {
    m.telegraphTimer = Math.max(0, m.telegraphTimer - dt);
    if (m.telegraphTimer <= 0) {
      (world.bossHazards ??= []).push({
        id: `wave-${bay.index}-${world.timeSec}`, x: m.x - 16, y: world.groundY - 24,
        width: 28, height: 24, vx: -220, active: true,
      });
    }
  }
  m.stunTimer = Math.max(0, (m.stunTimer ?? 0) - dt);
  if (m.stunTimer > 0) {
    m.vx = 0;
    return;
  }

  const minX = m.patrolMinX ?? m.homeX;
  const maxX = m.patrolMaxX ?? m.homeX;
  m.vx ||= (m.facing ?? -1) * PATROL_SPEED;
  m.x = clamp(m.x + m.vx * dt, minX, maxX);
  if (m.x === minX) m.vx = Math.abs(m.vx);
  if (m.x === maxX) m.vx = -Math.abs(m.vx);
  m.facing = m.vx > 0 ? 1 : -1;
  if (bay.index === world.activeBayIndex && !m.hurtTimer && !m.counterAttackTimer) {
    const time = world.timeSec + bay.index * 0.25;
    if ((monsterHop(time).lift > 0) !== (monsterHop(time + dt).lift > 0)) {
      dust(world, center(m), world.groundY, 0, 2);
    }
  }
}

function stepProjectiles(world: StageWorldState, dt: number) {
  for (const proj of world.projectiles) {
    if (!proj.active) continue;
    const m = world.bays[proj.bayIndex].monster;
    proj.targetX = center(m);
    proj.targetY = m.y + m.height / 2;
    proj.progress = Math.min(1, proj.progress + dt * 5.6);
    const arc = Math.sin(proj.progress * Math.PI) * -28;
    proj.x = proj.startX + (proj.targetX - proj.startX) * proj.progress;
    proj.y = proj.startY + (proj.targetY - proj.startY) * proj.progress + arc;
    if (proj.progress < 1) continue;
    proj.active = false;
    if (m.defeated || m.deathPhase) continue;
    if (m.isBoss && m.shielded && m.questionIndices.length > m.maxHp) {
      m.maxHp = m.currentHp = m.questionIndices.length;
    }
    m.shielded = false;
    m.stunTimer = 4.5;
    m.hurtTimer = 0.28;
    m.vx = 0;
    if (m.isBoss) {
      m.currentHp = Math.max(0, m.currentHp - 1);
      m.telegraphTimer = 0.75;
    }
    burst(world, proj.targetX, proj.targetY, 12, ['#fbbf24', '#fef08a', '#34d399'], 'star');
  }
  if (world.projectiles.length) world.projectiles = world.projectiles.filter((pr) => pr.active);
}

function stomp(world: StageWorldState, bay: QuestionBay) {
  const p = world.player;
  const m = bay.monster;
  p.vy = -410;
  p.manualJumpActive = false;
  p.grounded = false;
  p.standingOn = null;
  p.coyoteTime = 0;
  p.jumpsRemaining = Math.max(1, p.jumpsRemaining);
  if (p.autoStompBayIndex === bay.index) p.autoStompBayIndex = null;
  bay.completed = true;
  m.currentHp = m.stunTimer = m.telegraphTimer = m.vx = 0;
  m.deathPhase = 1;
  m.deathTimer = 0.12;
  world.floatingTexts.push({
    x: bay.gateX - 40, y: m.y - 16, text: 'CỔNG MỞ!', color: '#10b981', life: 1,
  });
  playGateOpenSfx();
}

function damagePlayer(world: StageWorldState, events: DamageEvents, reason: DamageEvents[number]['reason']) {
  const p = world.player;
  events.push({ reason, x: center(p), y: reason === 'pit' ? world.groundY + 36 : p.y + p.height / 2 });
  p.manualJumpActive = false;
  p.grounded = false;
  p.standingOn = null;
  p.coyoteTime = 0;
  p.hurtTimer = 0.45;
  p.invincibleTimer = 1.2;
}

function resolveContacts(world: StageWorldState, previousBottom: number, events: DamageEvents) {
  const p = world.player;
  if (p.y > world.groundY + 72) {
    world.pitFallCount = (world.pitFallCount ?? 0) + 1;
    damagePlayer(world, events, 'pit');
    let nearest: DangerPit | undefined;
    let distance = Infinity;
    for (const pit of world.dangerPits ?? []) {
      const gap = Math.abs(center(p) - (pit.x + pit.width / 2));
      if (gap < distance) {
        nearest = pit;
        distance = gap;
      }
    }
    p.x = nearest?.respawnX ?? p.lastSafeX;
    p.y = world.groundY - p.height - 6;
    p.vx = p.vy = p.jumpBufferTimer = p.mushroomBounceTimer = 0;
    return;
  }

  for (const bay of world.bays) {
    const m = bay.monster;
    if (m.defeated || m.deathPhase || !overlaps(p, m)) continue;
    if (m.shielded === false && p.vy > 0 && previousBottom <= m.y + m.height * 0.62) {
      stomp(world, bay);
    } else if (!p.invincibleTimer) {
      damagePlayer(world, events, 'monster');
      const side = center(p) <= center(m) ? -1 : 1;
      p.vx = side * 230;
      p.vy = -240;
      p.x = clamp(p.x + side * 12, 0, bay.gateX - 54);
      m.counterAttackTimer = 0.32;
    }
  }
  for (const h of world.bossHazards ?? []) {
    if (!h.active || p.invincibleTimer || !overlaps(p, h)) continue;
    h.active = false;
    damagePlayer(world, events, 'boss_hazard');
    p.vy = -210;
  }
}

function openChest(world: StageWorldState): number {
  const chest = world.treasureChest;
  if (!chest || chest.opened || !overlaps(world.player, chest)) return 0;
  chest.opened = true;
  chest.openTimer = 0.01;
  for (let i = 0; i < chest.bonusCoins; i++) {
    popCoin(world, center(chest) + (i - (chest.bonusCoins - 1) / 2) * 10, chest.y);
  }
  burst(world, center(chest), chest.y, 14, ['#fbbf24', '#fff3a6', '#fffde4'], 'prize');
  playCoinSfx();
  return chest.bonusCoins;
}

function missionStars(world: StageWorldState): MissionStarsState {
  const clear = world.reachedGoalFlag;
  const accuracy80 = !world.questions.length ||
    (world.firstTryCorrectCount ?? 0) / world.questions.length >= 0.8;
  const coinsAndNoPit = (!world.totalCoinsCount ||
    (world.collectedCoinsCount ?? 0) / world.totalCoinsCount >= 0.85) && !world.pitFallCount;
  const total = (Number(clear) + Number(accuracy80) + Number(coinsAndNoPit)) as MissionStarsState['total'];
  return { clear, accuracy80, coinsAndNoPit, total };
}

export function stepStageWorld(
  world: StageWorldState,
  input: PlatformerInput,
  dtSec: number,
): StageStepEvents {
  if (world.deathAnim) {
    return {
      answerEvents: [],
      activeBayIndex: world.activeBayIndex,
      currentQuestion: null,
      clearedBaysCount: world.bays.filter((bay) => bay.completed).length,
      activeMonster: null,
      nearTypingBayIndex: null,
      reachedGoalFlag: false,
      coinsCollectedDelta: 0,
      progressRatio: 0,
      hazardDamageEvents: [],
      wordOrderProgressEvent: null,
      chestOpenedDelta: false,
      pitFallCount: world.pitFallCount ?? 0,
      missionStars: missionStars(world),
    };
  }
  const dt = timestep(dtSec);
  const answerEvents: StepAnswerEvent[] = [];
  const hazardDamageEvents: DamageEvents = [];
  let wordOrderProgressEvent: StageStepEvents['wordOrderProgressEvent'] = null;

  if (world.bossHazards?.length) {
    const bossBay = world.bays.find((bay) => bay.monster.isBoss);
    for (const hazard of world.bossHazards) {
      if (!hazard.active) continue;
      hazard.x += hazard.vx * dt;
      if (hazard.x < (bossBay?.startX ?? 0) - 40) hazard.active = false;
    }
    world.bossHazards = world.bossHazards.filter((hazard) => hazard.active);
  }

  for (const bay of world.bays) {
    if (bay.completed && bay.gateOpenProgress < 1) {
      bay.gateOpenProgress = Math.min(1, bay.gateOpenProgress + dt * 3.8);
    }
    stepMonster(world, bay, dt);
    decayBlockTimers(bay, dt);
  }
  stepProjectiles(world, dt);

  const effectiveInput = guidedInput(world, input, dt);
  const blockingBay = world.bays.find((b) => !b.completed);
  const maxPlayerX = blockingBay
    ? blockingBay.gateX - 54
    : world.worldWidth - world.player.width;

  const prevTop = world.player.y;
  const wasRisingBeforeStep = world.player.vy < 0;
  let coinsCollectedDelta =
    dt > 0 ? stepPhysics(world, effectiveInput, dt, maxPlayerX, false) : 0;

  // Passive launches and cancelled traversal hops cannot select an answer.
  const p = world.player;
  const canBonk = Boolean(p.manualJumpActive) || world.autoBonkBlockId != null;
  if (dt > 0 && canBonk && p.autoStompBayIndex == null && (p.vy < 0 || (wasRisingBeforeStep && p.vy <= 20))) {
    const bay = blockingBay;
    if (bay) {
      let closest: AnswerBlock | undefined;
      let bestDistance = Infinity;
      for (const block of bay.blocks) {
        if (block.state !== 'active') continue;
        const dx = Math.abs(center(p) - center(block));
        // Traversal hops must not submit an answer on the way to the selected target.
        if (world.autoBonkBlockId && (block.id !== world.autoBonkBlockId || dx > 24)) continue;
        if (dx > block.width * 0.55 || dx >= bestDistance) continue;
        const underside = bottom(block);
        if (p.y <= underside + 14 && (p.y >= underside - 18 || (prevTop >= underside - 18 && p.y >= block.y - 16))) {
          closest = block;
          bestDistance = dx;
        }
      }
      if (closest) {
        const event = bonk(world, bay, closest);
        if (event) answerEvents.push(event);
        if (event?.isCorrect && !event.bayCompleted) {
          wordOrderProgressEvent = {
            bayIndex: bay.index, wordOrderStep: bay.wordOrderStep, totalSteps: bay.wordOrderChunks.length,
          };
        }
      }
    }
  }

  resolveContacts(world, prevTop + p.height, hazardDamageEvents);
  syncPlayerPose(world);

  // Re-evaluate active bay and flagpole victory
  const nextBlockingBay = world.bays.find((b) => !b.completed);
  world.activeBayIndex = nextBlockingBay
    ? nextBlockingBay.index
    : Math.max(0, world.bays.length - 1);
  world.engagedMonsterId = nextBlockingBay ? nextBlockingBay.monster.id : null;

  const chest = world.treasureChest;
  if (chest?.opened) chest.openTimer += dt;
  const bonus = nextBlockingBay ? 0 : openChest(world);
  coinsCollectedDelta += bonus;
  world.collectedCoinsCount = world.coins.reduce((sum, c) => sum + Number(c.collected), 0)
    + (chest?.opened ? chest.bonusCoins : 0);

  const flagX = world.goalFlag.x;
  if (!nextBlockingBay && !world.reachedGoalFlag && p.x >= flagX - 24) {
    world.reachedGoalFlag = true;
    world.flagSlideProgress = Math.max(world.flagSlideProgress, 0.18);
    burst(world, flagX, world.goalFlag.y + 36, 18, ['#fbbf24', '#10b981', '#38bdf8', '#ffffff'], 'star');
    playPortalSfx();
  }
  if (world.reachedGoalFlag && world.flagSlideProgress < 1) {
    world.flagSlideProgress = Math.min(1, world.flagSlideProgress + dt * 2.5);
  }

  const clearedBaysCount = world.bays.filter((b) => b.completed).length;
  const currentQuestion =
    world.bays[world.activeBayIndex]?.question ?? world.questions[0] ?? null;
  const nearTypingBayIndex =
    nextBlockingBay && isPlayerNearTypingPedestal(world, nextBlockingBay)
      ? nextBlockingBay.index
      : null;

  return {
    answerEvents,
    hazardDamageEvents,
    wordOrderProgressEvent,
    chestOpenedDelta: bonus > 0,
    pitFallCount: world.pitFallCount ?? 0,
    missionStars: missionStars(world),
    activeBayIndex: world.activeBayIndex,
    currentQuestion,
    clearedBaysCount,
    activeMonster: nextBlockingBay ? nextBlockingBay.monster : null,
    nearTypingBayIndex,
    reachedGoalFlag: world.reachedGoalFlag,
    coinsCollectedDelta,
    progressRatio: world.reachedGoalFlag
      ? 1
      : clamp((p.x - world.spawnX) / Math.max(1, flagX - 24 - world.spawnX), 0, 1),
  };
}

export function isPlayerNearTypingPedestal(
  world: StageWorldState,
  bay?: QuestionBay | null,
): boolean {
  const targetBay = bay ?? world.bays[world.activeBayIndex];
  if (!targetBay || targetBay.completed || targetBay.typingPedestal?.state !== 'active') return false;
  const playerCenterX = center(world.player);
  return (
    playerCenterX >= targetBay.typingPedestal.triggerMinX &&
    playerCenterX <= targetBay.typingPedestal.triggerMaxX
  );
}

export function tapStageTypingPedestal(
  world: StageWorldState,
  canvasX: number,
  canvasY: number,
  viewWidth: number,
  viewHeight: number,
): QuestionBay | null {
  if (world.deathAnim || viewWidth <= 0 || viewHeight <= 0 || world.reachedGoalFlag) return null;
  const firstUncompleted = world.bays.find((b) => !b.completed);
  const pedestal = firstUncompleted?.typingPedestal;
  if (!firstUncompleted || pedestal?.state !== 'active') return null;

  const view = camera(world, viewWidth, viewHeight);
  const worldX = canvasX / view.zoom + view.x;
  const worldY = canvasY / view.zoom + view.y;

  const padX = 24;
  const withinX = worldX >= pedestal.x - padX && worldX <= pedestal.x + pedestal.width + padX;
  const withinY = worldY >= pedestal.y - 36 && worldY <= pedestal.y + pedestal.height + 16;
  if (!withinX || !withinY) return null;

  pedestal.pulseTimer = 0.35;
  return firstUncompleted;
}

export interface ResolveTypingBayResult {
  event: StepAnswerEvent | null;
  isCorrect: boolean;
  bayCompleted: boolean;
  activeBayIndex: number;
  clearedBaysCount: number;
}

export function resolveTypingBay(
  world: StageWorldState,
  submittedAnswer: string,
  bayIndex?: number,
): ResolveTypingBayResult {
  const clearedBefore = world.bays.filter((b) => b.completed).length;
  if (world.deathAnim) {
    return {
      event: null,
      isCorrect: false,
      bayCompleted: false,
      activeBayIndex: world.activeBayIndex,
      clearedBaysCount: clearedBefore,
    };
  }

  const bay = world.bays.find((b) => !b.completed);
  if (!bay || (bayIndex !== undefined && bay.index !== bayIndex) || bay.typingPedestal?.state !== 'active') {
    return {
      event: null,
      isCorrect: false,
      bayCompleted: false,
      activeBayIndex: world.activeBayIndex,
      clearedBaysCount: clearedBefore,
    };
  }

  const trimmed = submittedAnswer.trim();
  world.autoBonkBlockId = null;
  world.player.vx = 0;

  const pedestal = bay.typingPedestal;
  const correct = isAnswerCorrect(bay.question, trimmed);

  if (correct) {
    const firstTryCorrect = !bay.hadWrongAttempt;
    pedestal.state = 'solved';
    pedestal.pulseTimer = 0.45;
    pedestal.wrongFlashTimer = 0;
    solveQuestion(world, bay, pedestal, true);
    burst(world, center(pedestal), pedestal.y + 10, 10, ['#fbbf24', '#34d399', '#fef08a', '#ffffff'], 'prize');

    world.activeBayIndex = bay.index;
    world.engagedMonsterId = bay.monster.id;
    syncPlayerPose(world);

    const event: StepAnswerEvent = {
      bayIndex: bay.index,
      questionIndex: bay.index,
      question: bay.question,
      blockId: pedestal.id,
      submittedAnswer: trimmed,
      isCorrect: true,
      firstTryCorrect,
      bayCompleted: true,
    };

    return {
      event,
      isCorrect: true,
      bayCompleted: true,
      activeBayIndex: world.activeBayIndex,
      clearedBaysCount: clearedBefore,
    };
  }

  bay.hadWrongAttempt = true;
  pedestal.wrongFlashTimer = 0.55;
  pedestal.pulseTimer = 0.25;
  bay.monster.counterAttackTimer = 0.36;
  world.player.hurtTimer = 0.5;
  world.player.x = Math.max(
    bay.index === 0 ? 40 : bay.startX + 12,
    world.player.x - 18,
  );
  burst(world, center(world.player), world.player.y + 18, 10, ['#ef4444', '#fb7185', '#fca5a5'], 'spark');
  world.floatingTexts.push({
    x: center(pedestal),
    y: pedestal.y - 16,
    text: 'Chưa đúng!',
    color: '#ef4444',
    life: 0.9,
  });
  syncPlayerPose(world);

  const event: StepAnswerEvent = {
    bayIndex: bay.index,
    questionIndex: bay.index,
    question: bay.question,
    blockId: pedestal.id,
    submittedAnswer: trimmed,
    isCorrect: false,
    firstTryCorrect: false,
    bayCompleted: false,
  };

  return {
    event,
    isCorrect: false,
    bayCompleted: false,
    activeBayIndex: world.activeBayIndex,
    clearedBaysCount: clearedBefore,
  };
}

/**
 * Direct touch/click assist: tapping an active answer block sets `world.autoBonkBlockId`
 * so the Knight smoothly runs beneath that block and jumps up to bonk it!
 */
export function tapStageCanvasBlock(
  world: StageWorldState,
  canvasX: number,
  canvasY: number,
  viewWidth: number,
  viewHeight: number,
): AnswerBlock | null {
  if (world.deathAnim || viewWidth <= 0 || viewHeight <= 0 || world.reachedGoalFlag) return null;
  const view = camera(world, viewWidth, viewHeight);
  const worldX = canvasX / view.zoom + view.x;
  const worldY = canvasY / view.zoom + view.y;

  const firstUncompleted = world.bays.find((b) => !b.completed);
  if (!firstUncompleted) return null;

  const padX = 14;
  const padY = 18;
  let hit: AnswerBlock | null = null;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const block of firstUncompleted.blocks) {
    if (block.state !== 'active') continue;
    const withinX = worldX >= block.x - padX && worldX <= block.x + block.width + padX;
    const withinY = worldY >= block.y - padY && worldY <= block.y + block.height + padY + 18;
    if (withinX && withinY) {
      const dist = Math.hypot(worldX - center(block), worldY - (block.y + block.height / 2));
      if (dist < bestDist) {
        bestDist = dist;
        hit = block;
      }
    }
  }

  if (hit) {
    world.autoBonkBlockId = hit.id;
    world.player.autoStompBayIndex = null;
  } else {
    const m = firstUncompleted.monster;
    if (m.shielded === false && !m.defeated && !m.deathPhase &&
        worldX >= m.x && worldX <= m.x + m.width && worldY >= m.y && worldY <= bottom(m)) {
      world.autoBonkBlockId = null;
      world.player.autoStompBayIndex = firstUncompleted.index;
    }
  }
  return hit;
}

/**
 * Legacy helper kept for backward compatibility.
 */
export function triggerPlayerAttackOnMonster(
  world: StageWorldState,
  monsterId: string,
  damageLabel?: string,
): { monsterDefeated: boolean } {
  const bay = world.bays.find((b) => b.monster.id === monsterId);
  const m = bay?.monster ?? world.monsters.find((item) => item.id === monsterId);
  if (!m || m.defeated) return { monsterDefeated: true };
  world.player.attackTimer = 0.28;
  syncPlayerPose(world);
  // Legacy callers may still request an attack pose, but cannot bypass a combat gate.
  if (bay && m.shielded !== undefined) return { monsterDefeated: false };
  m.hurtTimer = 0.3;
  m.currentHp = Math.max(0, m.currentHp - 1);
  if (m.currentHp <= 0) {
    m.defeated = true;
    if (bay) bay.completed = true;
    world.floatingTexts.push({
      x: m.gateX,
      y: m.y - 10,
      text: damageLabel || 'CỔNG MỞ!',
      color: '#10b981',
      life: 1.0,
    });
    playGateOpenSfx();
  }
  return { monsterDefeated: m.defeated };
}

/**
 * Legacy helper kept for backward compatibility.
 */
export function triggerMonsterCounterAttack(world: StageWorldState, monsterId: string): void {
  const m = world.monsters.find((item) => item.id === monsterId);
  if (!m || m.defeated) return;
  m.counterAttackTimer = 0.36;
  world.player.hurtTimer = 0.5;
  syncPlayerPose(world);
  burst(world, center(world.player), world.player.y + 18, 10, ['#ef4444', '#fb7185'], 'spark');
}
