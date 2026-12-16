import { MONSTER_SPRITE_LIST } from '@/lib/constants';
import { isAnswerCorrect } from '@/lib/ranking';
import type { QuestionItem, StageSummary } from '@/types/kingdom';
import { camera } from './camera';
import {
  baseWorld, burst, center, clamp, dust, monsterHop, platform, stepPhysics, syncPlayerPose, timestep,
} from './physics';
import { playCoinSfx, playGateOpenSfx, playPortalSfx } from './sfx';
import type {
  AnswerBlock,
  BiomeThemeId,
  Box,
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
export const BAY_WIDTH_4 = 860;
export const BAY_WIDTH_5 = 960;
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
    const usableWidth = bayWidth - 150;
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
  const usableWidth = bayWidth - 150;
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
    triggerMaxX: gateX - 20,
    state: 'active',
    pulseTimer: 0,
    wrongFlashTimer: 0,
  };
}

function buildBayMonster(
  stage: StageSummary,
  bayIndex: number,
  totalBays: number,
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
  const centerX = gateX - 80;
  const homeX = Math.round(centerX - size / 2);

  return {
    id: `${stage.id}-monster-${bayIndex}`,
    name: isBoss ? stage.monsterName : pickedMinion.nameVi,
    spriteId: isBoss ? bossSprite : pickedMinion.id,
    isBoss,
    questionIndices: [bayIndex],
    currentHp: 1,
    maxHp: 1,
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
    const monster = buildBayMonster(params.stage, i, total, gateX, base.groundY);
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
  }

  const flagX = cursorX + 240;
  base.worldWidth = cursorX + VICTORY_STRETCH_WIDTH;

  // Single continuous, completely flat, comfortable Mario grass runway
  platform(base, 0, base.worldWidth);

  return {
    ...base,
    stage: params.stage,
    questions: params.questions,
    theme: stageTheme(params.stage),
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

function completeBayWithStarBolt(world: StageWorldState, bay: QuestionBay, origin: Box): void {
  bay.completed = true;
  const m = bay.monster;
  m.currentHp = 0;
  m.defeated = true;
  m.hurtTimer = 0.34;
  world.player.attackTimer = 0.28;

  const startX = center(origin);
  const startY = origin.y + origin.height * 0.4;
  const targetX = center(m);
  const targetY = m.y + m.height * 0.45;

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

  burst(world, targetX, targetY, 14, ['#fbbf24', '#fde047', '#ffffff', '#34d399'], 'star');
  world.floatingTexts.push({
    x: bay.gateX - 40,
    y: m.y - 16,
    text: 'CỔNG MỞ!',
    color: '#10b981',
    life: 1.0,
  });
  playGateOpenSfx();
}

function bumpBlock(world: StageWorldState, block: AnswerBlock) {
  block.bumpTimer = 0.22;
  burst(world, center(block), block.y - 6, 8, ['#ffb51b', '#fff3a6', '#ffdf48', '#fffde4'], 'prize');
}

function penalizeWrongBonk(world: StageWorldState, bay: QuestionBay, block: AnswerBlock): void {
  bay.hadWrongAttempt = true;
  block.wrongTried = true;
  block.wrongFlashTimer = 0.55;
  bay.monster.counterAttackTimer = 0.36;
  world.player.hurtTimer = 0.5;

  burst(world, center(world.player), world.player.y + 18, 10, ['#ef4444', '#fb7185', '#fca5a5'], 'spark');
  world.floatingTexts.push({
    x: center(block),
    y: block.y - 12,
    text: 'Chưa đúng!',
    color: '#ef4444',
    life: 0.85,
  });
}

function resolveAutoBonkInput(world: StageWorldState, rawInput: PlatformerInput): PlatformerInput {
  if (world.deathAnim) return { left: false, right: false, jumpHeld: false, jumpJustPressed: false };
  if (rawInput.left || rawInput.right) {
    world.autoBonkBlockId = null;
    return rawInput;
  }
  if (!world.autoBonkBlockId) return rawInput;

  let targetBay: QuestionBay | undefined;
  let targetBlock: AnswerBlock | undefined;
  for (const bay of world.bays) {
    const found = bay.blocks.find((b) => b.id === world.autoBonkBlockId);
    if (found) {
      targetBay = bay;
      targetBlock = found;
      break;
    }
  }

  const firstUncompleted = world.bays.find((b) => !b.completed);
  if (
    !targetBay ||
    !targetBlock ||
    targetBay.completed ||
    (firstUncompleted && targetBay.index > firstUncompleted.index) ||
    targetBlock.state !== 'active'
  ) {
    world.autoBonkBlockId = null;
    return rawInput;
  }

  const p = world.player;
  const dx = center(targetBlock) - center(p);
  if (Math.abs(dx) > 12) {
    return {
      left: dx < 0,
      right: dx > 0,
      jumpHeld: false,
      jumpJustPressed: false,
      interactJustPressed: false,
    };
  }

  const readyToJump = p.grounded || p.coyoteTime > 0;
  return {
    left: false,
    right: false,
    jumpHeld: readyToJump || p.vy < 0,
    jumpJustPressed: readyToJump,
    interactJustPressed: false,
  };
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
    };
  }
  const dt = timestep(dtSec);
  const answerEvents: StepAnswerEvent[] = [];

  for (const bay of world.bays) {
    if (bay.completed && bay.gateOpenProgress < 1) {
      bay.gateOpenProgress = Math.min(1, bay.gateOpenProgress + dt * 3.8);
    }
    const m = bay.monster;
    m.hurtTimer = Math.max(0, m.hurtTimer - dt);
    m.counterAttackTimer = Math.max(0, m.counterAttackTimer - dt);
    if (!m.defeated) {
      m.x = m.homeX + Math.round(Math.sin((world.timeSec + dt) * 2.1 + bay.index) * 8);
      if (bay.index === world.activeBayIndex && !m.hurtTimer && !m.counterAttackTimer) {
        const time = world.timeSec + bay.index * 0.25;
        const airborne = monsterHop(time).lift > 0;
        if (airborne !== (monsterHop(time + dt).lift > 0)) {
          dust(world, center(m), world.groundY, 0, 2);
        }
      }
    }
    decayBlockTimers(bay, dt);
  }

  for (const proj of world.projectiles) {
    if (!proj.active) continue;
    proj.progress = Math.min(1, proj.progress + dt * 5.6);
    const arc = Math.sin(proj.progress * Math.PI) * -28;
    proj.x = proj.startX + (proj.targetX - proj.startX) * proj.progress;
    proj.y = proj.startY + (proj.targetY - proj.startY) * proj.progress + arc;
    if (proj.progress >= 1) {
      proj.active = false;
      burst(world, proj.targetX, proj.targetY, 12, ['#fbbf24', '#fef08a', '#34d399'], 'star');
    }
  }
  if (world.projectiles.length > 0) {
    world.projectiles = world.projectiles.filter((pr) => pr.active);
  }

  const effectiveInput = resolveAutoBonkInput(world, input);
  const blockingBay = world.bays.find((b) => !b.completed);
  const maxPlayerX = blockingBay
    ? blockingBay.gateX - 54
    : world.worldWidth - world.player.width;

  const prevTop = world.player.y;
  const wasRisingBeforeStep = world.player.vy < 0;
  const coinsCollectedDelta =
    dt > 0 ? stepPhysics(world, effectiveInput, dt, maxPlayerX, false) : 0;

  // Check the underside of answer blocks only while rising.
  const p = world.player;
  if (dt > 0 && (p.vy < 0 || (wasRisingBeforeStep && p.vy <= 20))) {
    const playerCenterX = center(p);
    const playerTop = p.y;

    let closestBlock: AnswerBlock | null = null;
    let closestBay: QuestionBay | null = null;
    let closestDist = Number.POSITIVE_INFINITY;

    for (const bay of world.bays) {
      if (bay.completed) continue;
      if (blockingBay && bay.index > blockingBay.index) break;
      for (const block of bay.blocks) {
        const horizDist = Math.abs(playerCenterX - center(block));
        if (horizDist > block.width * 0.55) continue;

        const blockBottom = block.y + block.height;
        const inBonkBand =
          playerTop >= blockBottom - 18 && playerTop <= blockBottom + 14;
        const sweptIntoUnderside =
          prevTop >= blockBottom - 18 &&
          playerTop <= blockBottom + 14 &&
          playerTop >= block.y - 16;

        if ((inBonkBand || sweptIntoUnderside) && horizDist < closestDist) {
          closestDist = horizDist;
          closestBlock = block;
          closestBay = bay;
        }
      }
    }

    if (closestBlock && closestBay) {
      if (world.autoBonkBlockId === closestBlock.id) {
        world.autoBonkBlockId = null;
      }

      p.y = Math.max(p.y, closestBlock.y + closestBlock.height + 2);
      p.vy = 150;
      p.jumpsRemaining = 0;
      if (closestBlock.state === 'active') bumpBlock(world, closestBlock);
      else closestBlock.bumpTimer = 0.22;

      if (closestBlock.state === 'correct' || closestBlock.state === 'wrong') {
        // Already locked green or disabled grey — rebound cleanly with zero duplicate penalty
      } else if (closestBay.question.questionType === 'word_order') {
        const expectedChunk = closestBay.wordOrderChunks[closestBay.wordOrderStep] ?? '';
        const matchesNextStep =
          normalizeAnswerText(closestBlock.value) === normalizeAnswerText(expectedChunk);

        if (matchesNextStep) {
          closestBay.wordOrderStep += 1;
          closestBlock.state = 'correct';
          closestBlock.lockedOrder = closestBay.wordOrderStep;

          // Clear per-step wrong locks on remaining active chunks so they can be bonked in later steps
          for (const sibling of closestBay.blocks) {
            if (sibling.state === 'active') {
              sibling.wrongTriedAtStep = -1;
            }
          }

          if (closestBay.wordOrderStep >= closestBay.wordOrderChunks.length) {
            const firstTryCorrect = !closestBay.hadWrongAttempt;
            completeBayWithStarBolt(world, closestBay, closestBlock);
            answerEvents.push({
              bayIndex: closestBay.index,
              questionIndex: closestBay.index,
              question: closestBay.question,
              blockId: closestBlock.id,
              submittedAnswer: closestBay.question.correctAnswer,
              isCorrect: true,
              firstTryCorrect,
              bayCompleted: true,
            });
          } else {
            playCoinSfx();
            burst(
              world,
              center(closestBlock),
              closestBlock.y,
              7,
              ['#10b981', '#fbbf24', '#ffffff'],
              'star',
            );
            world.floatingTexts.push({
              x: center(closestBlock),
              y: closestBlock.y - 10,
              text: `✓ #${closestBay.wordOrderStep}`,
              color: '#10b981',
              life: 0.75,
            });
          }
        } else if (closestBlock.wrongTriedAtStep !== closestBay.wordOrderStep) {
          closestBlock.wrongTriedAtStep = closestBay.wordOrderStep;
          penalizeWrongBonk(world, closestBay, closestBlock);
          answerEvents.push({
            bayIndex: closestBay.index,
            questionIndex: closestBay.index,
            question: closestBay.question,
            blockId: closestBlock.id,
            submittedAnswer: closestBlock.value,
            isCorrect: false,
            firstTryCorrect: false,
            bayCompleted: false,
          });
        }
      } else {
        // multiple_choice & fill_blank
        if (closestBlock.isCorrect) {
          const firstTryCorrect = !closestBay.hadWrongAttempt;
          closestBlock.state = 'correct';
          closestBlock.lockedOrder = 1;
          completeBayWithStarBolt(world, closestBay, closestBlock);
          answerEvents.push({
            bayIndex: closestBay.index,
            questionIndex: closestBay.index,
            question: closestBay.question,
            blockId: closestBlock.id,
            submittedAnswer: closestBay.question.correctAnswer,
            isCorrect: true,
            firstTryCorrect,
            bayCompleted: true,
          });
        } else if (!closestBlock.wrongTried) {
          closestBlock.state = 'wrong';
          penalizeWrongBonk(world, closestBay, closestBlock);
          answerEvents.push({
            bayIndex: closestBay.index,
            questionIndex: closestBay.index,
            question: closestBay.question,
            blockId: closestBlock.id,
            submittedAnswer: closestBlock.value,
            isCorrect: false,
            firstTryCorrect: false,
            bayCompleted: false,
          });
        }
      }
      syncPlayerPose(world);
    }
  }

  // Re-evaluate active bay and flagpole victory
  const nextBlockingBay = world.bays.find((b) => !b.completed);
  world.activeBayIndex = nextBlockingBay
    ? nextBlockingBay.index
    : Math.max(0, world.bays.length - 1);
  world.engagedMonsterId = nextBlockingBay ? nextBlockingBay.monster.id : null;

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
  if (!targetBay || targetBay.completed || !targetBay.typingPedestal) return false;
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
  if (!firstUncompleted || !pedestal) return null;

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

  const bay =
    bayIndex !== undefined
      ? world.bays[bayIndex]
      : world.bays.find((b) => !b.completed);

  if (!bay || bay.completed || bay.question.questionType !== 'typing') {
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
  const origin: Box = pedestal ?? world.player;
  const correct = isAnswerCorrect(bay.question, trimmed);

  if (correct) {
    const firstTryCorrect = !bay.hadWrongAttempt;
    if (pedestal) {
      pedestal.state = 'solved';
      pedestal.pulseTimer = 0.45;
      pedestal.wrongFlashTimer = 0;
    }
    completeBayWithStarBolt(world, bay, origin);
    burst(world, center(origin), origin.y + 10, 10, ['#fbbf24', '#34d399', '#fef08a', '#ffffff'], 'prize');

    const nextBlockingBay = world.bays.find((b) => !b.completed);
    world.activeBayIndex = nextBlockingBay
      ? nextBlockingBay.index
      : Math.max(0, world.bays.length - 1);
    world.engagedMonsterId = nextBlockingBay ? nextBlockingBay.monster.id : null;
    syncPlayerPose(world);

    const event: StepAnswerEvent = {
      bayIndex: bay.index,
      questionIndex: bay.index,
      question: bay.question,
      blockId: pedestal?.id ?? `bay-${bay.index}-typing`,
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
      clearedBaysCount: world.bays.filter((b) => b.completed).length,
    };
  }

  bay.hadWrongAttempt = true;
  if (pedestal) {
    pedestal.wrongFlashTimer = 0.55;
    pedestal.pulseTimer = 0.25;
  }
  bay.monster.counterAttackTimer = 0.36;
  world.player.hurtTimer = 0.5;
  world.player.x = Math.max(
    bay.index === 0 ? 40 : bay.startX + 12,
    world.player.x - 18,
  );
  burst(world, center(world.player), world.player.y + 18, 10, ['#ef4444', '#fb7185', '#fca5a5'], 'spark');
  world.floatingTexts.push({
    x: center(origin),
    y: origin.y - 16,
    text: 'Chưa đúng!',
    color: '#ef4444',
    life: 0.9,
  });
  syncPlayerPose(world);

  const event: StepAnswerEvent = {
    bayIndex: bay.index,
    questionIndex: bay.index,
    question: bay.question,
    blockId: pedestal?.id ?? `bay-${bay.index}-typing`,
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
    if (!hit.bumpTimer) bumpBlock(world, hit);
    world.autoBonkBlockId = hit.id;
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
