import { describe, expect, it, vi } from 'vitest';
import { AVATAR_OPTIONS, MONSTER_SPRITE_LIST } from '@/lib/constants';
import {
  camera,
  createStageWorld,
  createVillageWorld,
  extractOrderedWordChunks,
  playCoinSfx,
  playDoubleJumpSfx,
  playGateOpenSfx,
  playJumpSfx,
  playPortalSfx,
  renderStageWorld,
  renderTitleBackgroundPreview,
  renderVillageWorld,
  startPlayerDeath,
  stepPlayerDeath,
  stepStageWorld,
  stepVillageWorld,
  tapStageCanvasBlock,
  triggerMonsterCounterAttack,
  triggerPlayerAttackOnMonster,
  type AnswerBlock,
  type PlatformerInput,
  type StageWorldState,
  type StepAnswerEvent,
} from '@/lib/platformer';
import {
  isPlayerNearTypingPedestal,
  resolveTypingBay,
  tapStageTypingPedestal,
} from '@/lib/platformer/stage-world';
import { playerPose } from '@/lib/platformer/physics';
import { knight, type Pose } from '@/lib/platformer/pixel-sprites';
import { drawTerrain } from '@/lib/platformer/pixel-tiles';
import { analyzeActor, composeActorFrame, getActorFrame } from '@/lib/platformer/sprite-cache';
import * as worldAssets from '@/lib/platformer/world-assets';
import { playMarioDeath } from '@/lib/audio/sound-8bit';
import type { QuestionItem, StageSummary } from '@/types/kingdom';

const stages: StageSummary[] = MONSTER_SPRITE_LIST.map(({ id, nameVi }, i) => ({
  id: 'stage-' + i,
  slug: id,
  title: 'Ải ' + (i + 1),
  monsterName: nameVi,
  monsterSprite: id,
  monsterSpriteUrl: '',
  description: '',
  isRoyalArena: i === MONSTER_SPRITE_LIST.length - 1,
  isPublished: true,
  sortOrder: i + 1,
  questionCount: 3,
  bestScore: 0,
  stars: i % 4,
  cleared: i > 1,
}));

const idle: PlatformerInput = {
  left: false,
  right: false,
  jumpHeld: false,
  jumpJustPressed: false,
  interactJustPressed: false,
};
const moveRight: PlatformerInput = { ...idle, right: true };
const jumpOnce: PlatformerInput = { ...idle, jumpJustPressed: true, jumpHeld: true };
const dt = 1 / 60;

function sampleQuestions(stageId = stages[0].id): QuestionItem[] {
  return [
    {
      id: 'q-mc-1',
      stageId,
      questionType: 'multiple_choice',
      prompt: 'Excuse me, could you tell me the ___ to Phuoc Tan School?',
      options: ['street', 'way', 'map', 'place'],
      correctAnswer: 'way',
      explanationVi: 'Cụm cố định: tell me the way to...',
      points: 100,
    },
    {
      id: 'q-fb-2',
      stageId,
      questionType: 'fill_blank',
      prompt: 'My grandparents often visit the old ___ on full-moon days.',
      options: null,
      correctAnswer: 'pagoda',
      explanationVi: 'Pagoda là ngôi chùa.',
      points: 100,
    },
    {
      id: 'q-wo-3',
      stageId,
      questionType: 'word_order',
      prompt: 'Sắp xếp câu đúng: Cô ấy thường đi học bằng xe đạp.',
      // Pre-shuffled wordTokens just like DB API returns!
      wordTokens: ['bike', 'She', 'to', 'goes', 'by', 'usually', 'school'],
      options: null,
      correctAnswer: 'She usually goes to school by bike',
      explanationVi: 'Trạng từ tần suất đứng trước động từ thường.',
      points: 100,
    },
  ];
}

function jumpBonkBlock(world: StageWorldState, block: AnswerBlock): StepAnswerEvent[] {
  // Position Knight cleanly on the grass directly beneath target block
  world.player.x = block.x + block.width / 2 - world.player.width / 2;
  world.player.y = world.groundY - world.player.height;
  world.player.vx = 0;
  world.player.vy = 0;
  world.player.grounded = true;
  world.player.jumpsRemaining = world.player.maxJumps;

  const collected: StepAnswerEvent[] = [];
  collected.push(...stepStageWorld(world, jumpOnce, dt).answerEvents);
  for (let frame = 0; frame < 45; frame++) {
    const res = stepStageWorld(world, idle, dt);
    collected.push(...res.answerEvents);
    if (world.player.grounded && frame > 5) break;
  }
  return collected;
}

function createMockCanvas() {
  const labels: { text: string; x: number; y: number; maxWidth?: number }[] = [];
  const rects: { x: number; y: number; w: number; h: number; color: string }[] = [];
  let fills = 0;
  let transform = { x: 0, y: 0, sx: 1, sy: 1 };
  const stack: typeof transform[] = [];

  const ctx = {
    imageSmoothingEnabled: true,
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() {
      stack.push({ ...transform });
    },
    restore() {
      transform = stack.pop()!;
    },
    scale(x: number, y: number) {
      transform.sx *= x;
      transform.sy *= y;
    },
    translate(x: number, y: number) {
      transform.x += x * transform.sx;
      transform.y += y * transform.sy;
    },
    fillRect(x: number, y: number, w: number, h: number) {
      rects.push({
        x: transform.x + x * transform.sx, y: transform.y + y * transform.sy,
        w: w * transform.sx, h: h * transform.sy, color: String(ctx.fillStyle),
      });
      fills++;
    },
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    ellipse() {},
    fill() {
      fills++;
    },
    stroke() {},
    createLinearGradient() {
      return { addColorStop() {} };
    },
    measureText(text: string) {
      return { width: text.length * 8 };
    },
    fillText(text: string, x: number, y: number, maxWidth?: number) {
      labels.push({
        text, maxWidth,
        x: transform.x + x * transform.sx,
        y: transform.y + y * transform.sy,
      });
    },
  } as unknown as CanvasRenderingContext2D;

  return { ctx, labels, rects, stack, fills: () => fills };
}

describe('Mario 2D Answer-Block course layout & question conversion', () => {
  it('builds a continuous flat runway of 860px Question Bays, lead-in coins, gates, boss, and flagpole', () => {
    const questions = sampleQuestions();
    const world = createStageWorld({
      stage: stages[0],
      questions,
      playerAvatarId: 'knight-1',
      playerName: 'Minh',
    });

    expect(world.player.x).toBe(120);
    expect(world.bays).toHaveLength(3);
    expect(world.coins).toHaveLength(9); // 3 fun lead-in coins per bay

    expect(world.bays[0].startX).toBe(320);
    expect(world.bays[0].endX).toBe(320 + 860);
    expect(world.bays[0].gateX).toBe(1180);
    expect(world.bays[0].monster.isBoss).toBe(false);
    expect(world.bays[0].monster.width).toBe(88);

    const finalBay = world.bays[2];
    expect(finalBay.monster.isBoss).toBe(true);
    expect(finalBay.monster.width).toBe(120);
    expect(world.worldWidth).toBe(finalBay.endX + 360);
    expect(world.goalFlag.x).toBeGreaterThan(finalBay.gateX);
    expect(world.goalFlag.x).toBeLessThan(world.worldWidth);

    // Every block sits cleanly at groundY - 172 (height 56 -> bottom groundY - 116) with 36px gaps
    for (const bay of world.bays) {
      expect(bay.blocks).toHaveLength(4);
      for (let i = 0; i < bay.blocks.length; i++) {
        const b = bay.blocks[i];
        expect(b.y).toBe(world.groundY - 172);
        expect(b.height).toBe(56);
        expect(b.width).toBe(136);
        if (i > 0) {
          expect(b.x - (bay.blocks[i - 1].x + bay.blocks[i - 1].width)).toBe(36);
        }
      }
    }
  });

  it('lets the Knight run freely underneath all 4 [?] blocks without accidental head collision', () => {
    const world = createStageWorld({
      stage: stages[0],
      questions: sampleQuestions(),
      playerAvatarId: 'knight-1',
      playerName: 'Minh',
    });

    let coinsPicked = 0;
    for (let i = 0; i < 260; i++) {
      const ev = stepStageWorld(world, moveRight, dt);
      expect(ev.answerEvents).toHaveLength(0);
      coinsPicked += ev.coinsCollectedDelta;
    }

    expect(coinsPicked).toBe(3);
    // Blocked cleanly right at gateX - 54 while Bay 0 is not yet completed!
    expect(world.player.x).toBe(world.bays[0].gateX - 54);
    expect(world.bays[0].completed).toBe(false);
  });

  it('converts fill_blank into 4 distinct deterministic spelling/vocab blocks and word_order into 4 shuffled grammatical chunks', () => {
    const world = createStageWorld({
      stage: stages[0],
      questions: sampleQuestions(),
      playerAvatarId: 'knight-2',
      playerName: 'Lan',
    });

    const fillBay = world.bays[1];
    const fillValues = fillBay.blocks.map((b) => b.value.toLowerCase());
    expect(new Set(fillValues).size).toBe(4);
    expect(fillValues).toContain('pagoda');
    expect(fillBay.blocks.filter((b) => b.isCorrect)).toHaveLength(1);

    const wordBay = world.bays[2];
    expect(extractOrderedWordChunks(wordBay.question)).toEqual([
      'She',
      'usually goes',
      'to school',
      'by bike',
    ]);
    expect(wordBay.wordOrderChunks).toEqual(['She', 'usually goes', 'to school', 'by bike']);
    // Guaranteed shuffled out of solved 0,1,2,3 order!
    expect(wordBay.blocks.map((b) => b.value)).not.toEqual(wordBay.wordOrderChunks);
  });
});

describe('Mario headbutt physics, wrong-bonk penalty, sequential word_order, tap assist, and flagpole victory', () => {
  it('completes multiple_choice & fill_blank on correct headbutt, fires Star Bolt, opens gate, and disables repeat wrong-block penalties', () => {
    const world = createStageWorld({
      stage: stages[0],
      questions: sampleQuestions(),
      playerAvatarId: 'knight-1',
      playerName: 'Minh',
    });

    // Bay 0 (multiple_choice): bonk a wrong block twice -> only ONE penalty event!
    const bay0 = world.bays[0];
    const wrongMc = bay0.blocks.find((b) => !b.isCorrect)!;
    const wrongEvents1 = jumpBonkBlock(world, wrongMc);
    expect(wrongEvents1).toHaveLength(1);
    expect(wrongEvents1[0]).toMatchObject({
      bayIndex: 0,
      isCorrect: false,
      firstTryCorrect: false,
      bayCompleted: false,
      submittedAnswer: wrongMc.value,
    });
    expect(wrongMc.state).toBe('wrong');
    expect(wrongMc.wrongTried).toBe(true);
    expect(world.player.hurtTimer).toBeGreaterThan(0);

    // Bumping the same disabled grey wrong block again costs ZERO hearts / ZERO events
    const wrongEvents2 = jumpBonkBlock(world, wrongMc);
    expect(wrongEvents2).toHaveLength(0);

    // Now bonk the right block -> bay completes with firstTryCorrect: false!
    const rightMc = bay0.blocks.find((b) => b.isCorrect)!;
    const rightEvents0 = jumpBonkBlock(world, rightMc);
    expect(rightEvents0).toHaveLength(1);
    expect(rightEvents0[0]).toMatchObject({
      bayIndex: 0,
      isCorrect: true,
      firstTryCorrect: false,
      bayCompleted: true,
      submittedAnswer: 'way',
    });
    expect(bay0.completed).toBe(true);
    expect(bay0.monster.defeated).toBe(true);
    expect(rightMc.state).toBe('correct');

    // Player can now run freely past Bay 0's opened gate into Bay 1!
    world.player.x = bay0.gateX - 50;
    for (let i = 0; i < 30; i++) stepStageWorld(world, moveRight, dt);
    expect(world.player.x).toBeGreaterThan(bay0.gateX + 20);

    // Bay 1 (fill_blank): bonk right block on first try -> firstTryCorrect: true!
    const bay1 = world.bays[1];
    const rightFill = bay1.blocks.find((b) => b.isCorrect)!;
    const fillEvents = jumpBonkBlock(world, rightFill);
    expect(fillEvents).toHaveLength(1);
    expect(fillEvents[0]).toMatchObject({
      bayIndex: 1,
      isCorrect: true,
      firstTryCorrect: true,
      bayCompleted: true,
      submittedAnswer: 'pagoda',
    });
    expect(bay1.completed).toBe(true);
  });

  it('handles sequential 4-chunk word_order bonking, protects out-of-order chunks from soft-locking, and reaches Goal Flagpole', () => {
    const world = createStageWorld({
      stage: stages[0],
      questions: sampleQuestions(),
      playerAvatarId: 'knight-3',
      playerName: 'Hùng',
    });

    // Clear bays 0 and 1 first
    jumpBonkBlock(world, world.bays[0].blocks.find((b) => b.isCorrect)!);
    jumpBonkBlock(world, world.bays[1].blocks.find((b) => b.isCorrect)!);

    const bay2 = world.bays[2];
    const chunk3Block = bay2.blocks.find((b) => b.value === 'by bike')!;

    // Bonking chunk #4 ("by bike") early at step 0 emits 1 wrong event, does NOT duplicate on immediate re-bonk,
    // and keeps "by bike" active so it can still be bonked when step 3 arrives!
    const earlyWrong1 = jumpBonkBlock(world, chunk3Block);
    expect(earlyWrong1).toHaveLength(1);
    expect(earlyWrong1[0].isCorrect).toBe(false);
    expect(chunk3Block.state).toBe('active');

    const earlyWrongRepeat = jumpBonkBlock(world, chunk3Block);
    expect(earlyWrongRepeat).toHaveLength(0);

    // Now bonk all 4 chunks in grammatical order: 0 -> 1 -> 2 -> 3
    for (let step = 0; step < bay2.wordOrderChunks.length; step++) {
      const targetChunk = bay2.wordOrderChunks[step];
      const block = bay2.blocks.find((b) => b.state === 'active' && b.value === targetChunk)!;
      const evs = jumpBonkBlock(world, block);

      expect(block.state).toBe('correct');
      expect(block.lockedOrder).toBe(step + 1);

      if (step < 3) {
        expect(evs).toHaveLength(0);
        expect(bay2.completed).toBe(false);
      } else {
        expect(evs).toHaveLength(1);
        expect(evs[0]).toMatchObject({
          bayIndex: 2,
          isCorrect: true,
          firstTryCorrect: false,
          bayCompleted: true,
          submittedAnswer: 'She usually goes to school by bike',
        });
        expect(bay2.completed).toBe(true);
        expect(bay2.monster.defeated).toBe(true);
      }
    }

    // Run across the 360px victory stretch to touch the Mario Goal Flagpole!
    world.player.x = bay2.gateX;
    let reached = false;
    for (let i = 0; i < 180; i++) {
      const res = stepStageWorld(world, moveRight, dt);
      if (res.reachedGoalFlag) {
        reached = true;
      }
    }
    expect(reached).toBe(true);
    expect(world.reachedGoalFlag).toBe(true);
    expect(world.flagSlideProgress).toBeGreaterThan(0.4);
  });

  it('auto-walks and jumps to bonk a tapped [?] block via tapStageCanvasBlock and cancels on manual movement', () => {
    const world = createStageWorld({
      stage: stages[0],
      questions: sampleQuestions(),
      playerAvatarId: 'knight-4',
      playerName: 'Mai',
    });

    const viewW = 1280;
    const viewH = 720;
    const view = camera(world, viewW, viewH);
    const correctBlock = world.bays[0].blocks.find((b) => b.isCorrect)!;

    const screenX = correctBlock.x + correctBlock.width / 2 - view.x;
    const screenY = correctBlock.y + correctBlock.height / 2 - view.y;

    const tapped = tapStageCanvasBlock(world, screenX, screenY, viewW, viewH);
    expect(tapped?.id).toBe(correctBlock.id);
    expect(world.autoBonkBlockId).toBe(correctBlock.id);

    // Manual horizontal input cancels autoBonkBlockId immediately
    stepStageWorld(world, { ...idle, left: true }, dt);
    expect(world.autoBonkBlockId).toBeNull();

    // Re-tap and let auto-bonk walk & jump with idle keyboard input
    tapStageCanvasBlock(world, screenX, screenY, viewW, viewH);
    const events: StepAnswerEvent[] = [];
    for (let i = 0; i < 220 && !world.bays[0].completed; i++) {
      events.push(...stepStageWorld(world, idle, dt).answerEvents);
    }

    expect(world.bays[0].completed).toBe(true);
    expect(events).toHaveLength(1);
    expect(events[0].isCorrect).toBe(true);
  });
});

describe('Last-heart animation', () => {
  function createWorld() {
    return createStageWorld({
      stage: stages[0],
      questions: sampleQuestions(),
      playerAvatarId: 'knight-1',
      playerName: 'Minh',
    });
  }

  it('locks inputs on impact, finishes wrong-answer effects and falls through the runway', () => {
    const world = createWorld();
    expect(world.deathAnim).toBeNull();
    expect(stepPlayerDeath(world, dt)).toBe(true);
    const bay = world.bays[0];
    const wrong = bay.blocks.find((block) => !block.isCorrect)!;
    const right = bay.blocks.find((block) => block.isCorrect)!;
    const view = camera(world, 1280, 720);
    const tap = (block: AnswerBlock) => tapStageCanvasBlock(
      world, block.x + block.width / 2 - view.x, block.y + block.height / 2 - view.y, 1280, 720,
    );
    expect(tap(wrong)).toBe(wrong);
    for (let i = 0; i < 220 && !wrong.wrongTried; i++) stepStageWorld(world, idle, dt);
    expect(wrong.wrongFlashTimer).toBeGreaterThan(0);
    expect(world.floatingTexts.some((text) => text.text === 'Chưa đúng!')).toBe(true);
    expect(tap(right)).toBe(right);
    const { x, y } = world.player;
    const monster = { ...bay.monster };
    const particleCount = world.particles.length;
    startPlayerDeath(world);
    const death = world.deathAnim!;
    expect(death).toMatchObject({ phase: 'freeze', originX: x, elapsedSec: 0 });
    expect(world.particles).toHaveLength(particleCount + 8);
    expect(world.player).toMatchObject({
      vx: 0, vy: 0, grounded: false, standingOn: null, attackTimer: 0, hurtTimer: 0,
    });
    expect(tap(right)).toBeNull();
    expect(world.autoBonkBlockId).toBeNull();
    const frozen = structuredClone(world);
    expect(stepStageWorld(world, { ...jumpOnce, right: true }, dt)).toMatchObject({
      answerEvents: [], coinsCollectedDelta: 0, reachedGoalFlag: false,
    });
    expect(world).toEqual(frozen);

    for (let i = 0; i < 20; i++) expect(stepPlayerDeath(world, dt)).toBe(false);
    expect(death.phase).toBe('freeze');
    expect(world.player).toMatchObject({ x, y, vy: 0 });
    expect(wrong.bumpTimer).toBe(0);
    expect(wrong.wrongFlashTimer).toBeLessThan(0.55);
    expect(stepPlayerDeath(world, dt)).toBe(false);
    expect(death.phase).toBe('bounce');
    expect(world.player.vy).toBe(-620);
    stepPlayerDeath(world, dt);
    expect(world.player.y).toBeLessThan(y);

    const exitBelowY = view.y + 720 + 96;
    let done = false;
    for (let i = 0; i < 100 && !done; i++) {
      done = stepPlayerDeath(world, dt, exitBelowY);
      expect(done).toBe(world.player.y > exitBelowY && death.elapsedSec >= 1.42);
    }
    expect(done).toBe(true);
    expect(death.phase).toBe('done');
    expect(world.player.y).toBeGreaterThan(world.groundY + 180);
    expect(world.player).toMatchObject({ x, grounded: false, standingOn: null });
    expect(bay.monster).toEqual(monster);
    expect(wrong.wrongFlashTimer).toBe(0);
    expect(world.floatingTexts).toHaveLength(0);
    expect(world.particles).toHaveLength(0);
    const finalY = world.player.y;
    expect(stepPlayerDeath(world, dt)).toBe(true);
    stepStageWorld(world, moveRight, dt);
    expect(world.player.y).toBe(finalY);
  });

  it('clamps frame time, waits for the default exit and times out for an unreachable exit', () => {
    const world = createWorld();
    startPlayerDeath(world);
    stepPlayerDeath(world, -1);
    stepPlayerDeath(world, Number.NaN);
    stepPlayerDeath(world, 10);
    expect(world.timeSec).toBe(0.05);
    for (let i = 0; i < 100 && world.player.y <= world.groundY + 420; i++) {
      const done = stepPlayerDeath(world, dt);
      expect(done).toBe(world.player.y > world.groundY + 420);
    }
    expect(world.deathAnim?.phase).toBe('done');
    const retry = createWorld();
    expect(retry.deathAnim).toBeNull();
    startPlayerDeath(retry);
    for (let i = 0; i < 55; i++) expect(stepPlayerDeath(retry, 0.05, 1e6)).toBe(false);
    stepPlayerDeath(retry, 0.05, 1e6);
    expect(stepPlayerDeath(retry, 0.05, 1e6)).toBe(true);
    expect(retry.deathAnim?.phase).toBe('done');
  });

  it('renders both phases headlessly without the question sign or aim prompt', () => {
    const world = createWorld();
    const { ctx, labels, stack } = createMockCanvas();
    const block = world.bays[0].blocks[0];
    world.player.x = block.x + (block.width - world.player.width) / 2;
    startPlayerDeath(world);
    expect(() => renderStageWorld(ctx, world, 1280, 720)).not.toThrow();
    ctx.rotate = vi.fn();
    for (let i = 0; i < 42; i++) stepPlayerDeath(world, dt);
    expect(world.deathAnim?.phase).toBe('bounce');
    expect(() => renderStageWorld(ctx, world, 1280, 720)).not.toThrow();
    expect(ctx.rotate).toHaveBeenCalledWith(-(0.22 + world.deathAnim!.bounceElapsedSec * 5.4));
    expect(stack).toHaveLength(0);
    expect(labels.some(({ text }) => text === 'Câu 1/3' || text === '▲ NHẢY HÚC')).toBe(false);
  });

  it('pivots the loaded sprite at mid-body and flashes only on impact', () => {
    const world = createWorld();
    world.player.facing = -1;
    const { ctx, stack } = createMockCanvas();
    ctx.rotate = vi.fn();
    ctx.drawImage = vi.fn();
    const translate = vi.spyOn(ctx, 'translate');
    const img = { naturalWidth: 64, naturalHeight: 78 } as HTMLImageElement;
    const actor = vi.spyOn(worldAssets, 'getActorImage').mockReturnValue(img);
    const flash = vi.spyOn(worldAssets, 'getFlashSilhouette').mockReturnValue(null);
    try {
      startPlayerDeath(world);
      renderStageWorld(ctx, world, 1280, 720);
      expect(translate).toHaveBeenCalledWith(world.player.x + world.player.width / 2, world.groundY - 39);
      expect(ctx.rotate).toHaveBeenCalledWith(0.22);
      expect(flash).toHaveBeenCalledWith(img);
      for (let i = 0; i < 8; i++) stepPlayerDeath(world, dt);
      renderStageWorld(ctx, world, 1280, 720);
      expect(flash).toHaveBeenCalledTimes(1);
      expect(stack).toHaveLength(0);
    } finally {
      actor.mockRestore();
      flash.mockRestore();
    }
  });
});

describe('Canvas renderer & audio helpers', () => {
  it('renders Sky Question Sign, Aim Indicator (▲ NHẢY HÚC), all biomes, and Title Preview cleanly without DOM', () => {
    const { ctx, labels, stack, fills } = createMockCanvas();

    for (const [idx, stage] of stages.entries()) {
      const world = createStageWorld({
        stage,
        questions: sampleQuestions(stage.id),
        playerAvatarId: AVATAR_OPTIONS[idx % AVATAR_OPTIONS.length].id,
        playerName: 'Minh',
      });

      // Stand directly underneath Block A so Aim Indicator ▲ NHẢY HÚC triggers!
      const blockA = world.bays[0].blocks[0];
      world.player.x = blockA.x + blockA.width / 2 - world.player.width / 2;

      renderStageWorld(ctx, world, 1280, 720);
      expect(ctx.imageSmoothingEnabled).toBe(false);
      expect(stack).toHaveLength(0);
    }

    expect(labels.some((l) => l.text === '▲ NHẢY HÚC')).toBe(true);
    expect(labels.some((l) => l.text === 'Câu 1/3')).toBe(true);

    // Render word_order bay (Final Boss bay) to verify TRÙM CUỐI badge & Đã ghép progress strip
    const bossWorld = createStageWorld({
      stage: stages[5],
      questions: sampleQuestions(stages[5].id),
      playerAvatarId: 'knight-6',
      playerName: 'Minh',
    });
    bossWorld.bays[0].completed = true;
    bossWorld.bays[1].completed = true;
    bossWorld.activeBayIndex = 2;
    bossWorld.bays[2].wordOrderStep = 2;
    bossWorld.player.x = bossWorld.bays[2].blocks[0].x;
    renderStageWorld(ctx, bossWorld, 1280, 720);

    expect(labels.some((l) => l.text === 'TRÙM CUỐI')).toBe(true);
    expect(labels.some((l) => l.text.includes('Đã ghép: She usually goes ___ ___'))).toBe(true);

    // Title screen flat-pastel Mario demo preview + legacy village stub
    for (const t of [0, 0.5, 1.35, 1.55, 2.4]) {
      renderTitleBackgroundPreview(ctx, t, 'knight-1', 1024, 640);
      expect(stack).toHaveLength(0);
    }
    const village = createVillageWorld({
      stages,
      playerAvatarId: 'knight-1',
      playerName: 'Minh',
      npcName: 'Cô Giáo',
    });
    stepVillageWorld(village, moveRight, dt);
    renderVillageWorld(ctx, village, 960, 540);
    expect(stack).toHaveLength(0);
    expect(fills()).toBeGreaterThan(200);
  });

  it('keeps audio optional, respects mute and debounces rapid coin pickups', () => {
    for (const fn of [playCoinSfx, playJumpSfx, playDoubleJumpSfx, playGateOpenSfx, playPortalSfx]) {
      expect(fn).not.toThrow();
    }

    const starts: number[] = [];
    const tone = vi.fn(() => ({
      type: '',
      frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect() {},
      start(time: number) { starts.push(time); },
      stop() {},
    }));
    const audio = {
      currentTime: 1,
      state: 'running',
      createOscillator: tone,
      createGain: () => ({
        connect() {},
        gain: {
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
      }),
    };
    let muted = true;
    vi.stubGlobal('window', {
      localStorage: { getItem: () => String(muted) },
      AudioContext: class {
        constructor() {
          return audio;
        }
      },
    });
    try {
      playCoinSfx();
      playMarioDeath();
      expect(tone).not.toHaveBeenCalled();
      muted = false;
      playCoinSfx();
      playCoinSfx();
      expect(tone).toHaveBeenCalledTimes(2);
      audio.currentTime += 0.05;
      playCoinSfx();
      expect(tone).toHaveBeenCalledTimes(4);
      starts.length = 0;
      playMarioDeath();
      const waves = tone.mock.results.slice(4).map(({ value }) => value.type);
      expect(waves).toContain('square');
      expect(waves).toContain('triangle');
      expect(Math.min(...starts.slice(1)) - starts[0]).toBeCloseTo(0.33);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

function animationWorld(questions = sampleQuestions()) {
  return createStageWorld({
    stage: stages[0], questions, playerAvatarId: 'knight-1', playerName: 'Minh',
  });
}

describe('Player animation and contact particles', () => {
  it('cycles through six distance-driven steps, then breathes through four planted idle frames', () => {
    const world = animationWorld();
    const p = world.player;
    const steps: number[] = [];
    const contacts: number[] = [];
    for (let i = 0; i < 32; i++) {
      stepStageWorld(world, moveRight, dt);
      expect(p.animState).toBe('run');
      if (steps.at(-1) !== p.animFrame) steps.push(p.animFrame!);
      if (world.particles.some(pt => pt.shape === 'dust' && pt.life === 0.25 && pt.x < p.x + p.width)) {
        contacts.push(p.animFrame!);
      }
    }
    expect(steps.slice(0, 7)).toEqual([0, 1, 2, 3, 4, 5, 0]);
    expect(contacts).toEqual([3, 0]);
    const breathing = new Set<number>();
    for (let i = 0; i < 90; i++) {
      stepStageWorld(world, idle, dt);
      if (p.animState === 'idle') breathing.add(p.animFrame!);
    }
    expect(p.walkPhase).toBe(0);
    expect([...breathing].sort()).toEqual([0, 1, 2, 3]);
  });

  it('tucks on launch and double jump, passes the apex, extends and lands with a two-sided puff', () => {
    const world = animationWorld();
    const p = world.player;
    const puff = () => world.particles.filter(pt => pt.shape === 'dust' && pt.x < 300 && pt.life === 0.25);
    for (const remaining of [1, 0]) {
      stepStageWorld(world, jumpOnce, dt);
      expect(p.jumpsRemaining).toBe(remaining);
      expect(p.animState).toBe('jump');
      expect(p.vy).toBeLessThan(-40);
      expect(puff().length).toBeGreaterThan(0);
      for (let i = 0; i < 6; i++) stepStageWorld(world, idle, dt);
    }
    for (const vy of [-40, 0, 40]) expect(playerPose({ ...p, vy })).toBe('apex');
    const poses = new Set<string>();
    for (let i = 0; i < 90 && !p.grounded; i++) {
      stepStageWorld(world, idle, dt);
      if (p.grounded) break;
      expect(p.animState).toBe(p.vy < -40 ? 'jump' : p.vy > 40 ? 'fall' : 'apex');
      poses.add(p.animState!);
    }
    expect([...poses]).toEqual(['jump', 'apex', 'fall']);
    expect(p.animState).toBe('land');
    expect(p.landSquashTimer).toBeGreaterThan(0);
    expect(puff().some(pt => pt.vx < 0)).toBe(true);
    expect(puff().some(pt => pt.vx > 0)).toBe(true);
    for (let i = 0; i < 9; i++) stepStageWorld(world, idle, dt);
    expect(p.landSquashTimer).toBe(0);
    expect(p.animState).toBe('idle');
  });

  it('brakes facing the original travel direction, kicks dust once and resumes running', () => {
    const world = animationWorld();
    const p = world.player;
    for (let i = 0; i < 8; i++) stepStageWorld(world, moveRight, dt);
    const left = { ...idle, left: true };
    stepStageWorld(world, left, dt);
    expect(p.animState).toBe('skid');
    expect(p.skidTimer).toBeGreaterThan(0);
    expect(p.skidFacing).toBe(1);
    const fresh = () => world.particles.filter(pt => pt.shape === 'dust' && pt.x < 300 && pt.life === 0.25);
    expect(fresh()).toHaveLength(4);
    stepStageWorld(world, left, dt);
    expect(fresh()).toHaveLength(0);
    for (let i = 0; i < 8; i++) stepStageWorld(world, left, dt);
    expect(p).toMatchObject({ animState: 'run', skidTimer: 0, facing: -1 });
    expect(p.vx).toBeLessThan(0);
  });

  it('keeps combat poses in sync with legacy attacks and suppresses patrol puffs on defeat', () => {
    const world = animationWorld();
    const m = world.monsters[0];
    triggerMonsterCounterAttack(world, m.id);
    expect(world.player.animState).toBe('hurt');
    for (let i = 0; i < 32; i++) stepStageWorld(world, idle, dt);
    triggerPlayerAttackOnMonster(world, m.id);
    expect(world.player.animState).toBe('attack');
    world.particles = [];
    for (let i = 0; i < 45; i++) stepStageWorld(world, idle, dt);
    expect(world.particles.some(pt => pt.shape === 'dust' && Math.abs(pt.x - m.x) < m.width)).toBe(false);
  });
});

function actorBitmap(robe = false, keyed = false) {
  const width = 80;
  const height = 100;
  const data = new Uint8ClampedArray(width * height * 4);
  function paint(x: number, y: number, w: number, h: number, red: number) {
    for (let row = y; row < y + h; row++) {
      for (let col = x; col < x + w; col++) data.set([red, 44, 88, 255], (row * width + col) * 4);
    }
  }
  if (keyed) paint(0, 0, width, height, 250);
  paint(18, 2, 32, 38, 60);
  paint(10, 40, 48, 48, 90); // solid cape across both boots, including 78–88%
  paint(22, 20, 2, 2, 250); // enclosed patch matching the backdrop
  if (robe) paint(10, 88, 48, 10, 120);
  else {
    paint(12, 88, 12, 10, 120);
    paint(40, 88, 14, 10, 160);
    paint(60, 88, 7, 10, 190); // narrow accessory
    paint(74, 88, 3, 10, 220);
  }
  return { width, height, data };
}

describe('Integer RGBA animation frames', () => {
  it('finds the valley below the tunic, preserves transparent PNGs and removes only connected chroma', () => {
    for (const keyed of [false, true]) {
      const input = actorBitmap(false, keyed);
      const actor = analyzeActor(input);
      expect(input.data[3]).toBe(keyed ? 255 : 0);
      expect(actor.data[3]).toBe(0);
      expect(actor.data[(20 * input.width + 22) * 4 + 3]).toBe(255);
      expect(actor).toMatchObject({ top: 2, bottom: 98, torsoY: 38, legTopY: 77, splitX: 32 });
    }
    expect(() => analyzeActor({ ...actorBitmap(), width: 0 })).toThrow(RangeError);
  });

  it('moves opposite boots over six steps, breathes without drifting, and keeps all poses on the pixel grid', () => {
    const actor = analyzeActor(actorBitmap());
    const frame = (pose: Parameters<typeof composeActorFrame>[1], i = 0) => composeActorFrame(actor, pose, i);
    function footprint(sprite: ReturnType<typeof frame>, color: number) {
      const { width, height, data, pad } = sprite;
      for (let y = height - 1; y >= 0; y--) {
        for (let x = 0; x < width; x++) {
          if (data[(y * width + x) * 4] === color) return { x: x - pad, y: y - pad };
        }
      }
      throw new Error('Missing actor region');
    }
    const run = Array.from({ length: 6 }, (_, i) => frame('run', i));
    const idle = Array.from({ length: 4 }, (_, i) => frame('idle', i));
    const poses = (['jump', 'apex', 'fall', 'skid', 'land', 'attack', 'hurt', 'die'] as const).map(p => frame(p));
    for (const sprite of [...run, ...idle, ...poses]) {
      expect(sprite.data.every((v, i) => i % 4 !== 3 || v === 0 || v === 255)).toBe(true);
    }
    const signature = (s: ReturnType<typeof frame>) => [60, 90, 120, 160].map(c => footprint(s, c));
    expect(new Set(run.map(s => JSON.stringify(signature(s)))).size).toBe(6);
    expect(new Set(poses.map(s => JSON.stringify(signature(s)))).size).toBe(8);
    expect(footprint(run[0], 120).x).toBeLessThan(footprint(run[3], 120).x);
    expect(footprint(run[0], 160).x).toBeGreaterThan(footprint(run[3], 160).x);
    expect(footprint(run[1], 120).y).toBeLessThan(footprint(run[1], 160).y);
    expect(footprint(run[4], 120).y).toBeGreaterThan(footprint(run[4], 160).y);
    expect(idle.map(s => footprint(s, 60).y)).toEqual([39, 38, 38, 39]);
    expect(idle.map(s => footprint(s, 120).y)).toEqual([97, 97, 97, 97]);
    expect(footprint(poses[0], 120).y).toBeLessThan(footprint(poses[1], 120).y);
    expect(footprint(poses[2], 160).y).toBeGreaterThan(97);
    expect(footprint(poses[4], 60).y).toBeGreaterThan(39);
  });

  it('keeps a single-column hem continuous on every stride', () => {
    const robe = analyzeActor(actorBitmap(true));
    expect(robe.splitX).toBeNull();
    for (let i = 0; i < 6; i++) {
      const { width, data, pad } = composeActorFrame(robe, 'run', i);
      const start = (pad + 90) * width * 4;
      const row = data.slice(start, start + width * 4).filter((_, idx) => idx % 4 === 3);
      expect(row.lastIndexOf(255) - row.indexOf(255)).toBe(47);
      expect(row.filter(a => a === 255)).toHaveLength(48);
    }
  });

  it('reads an image once and reuses pre-baked normal and flash rows', () => {
    const source = actorBitmap();
    const ctx = {
      getImageData: vi.fn(() => source), putImageData: vi.fn(), drawImage: vi.fn(),
      fillRect: vi.fn(), imageSmoothingEnabled: true, globalCompositeOperation: '', fillStyle: '',
    };
    const canvas = { getContext: () => ctx, width: 0, height: 0 };
    vi.stubGlobal('document', { createElement: () => canvas });
    vi.stubGlobal('ImageData', class {});
    try {
      const img = { naturalWidth: 80, naturalHeight: 100, src: '/knight-2.png' } as HTMLImageElement;
      const normal = getActorFrame(img, 'run', 4, false)!;
      const flash = getActorFrame(img, 'run', 4, true)!;
      expect(getActorFrame(img, 'run', 4, false)).toBe(normal);
      expect(normal.canvas).toBe(flash.canvas);
      expect(flash.x).toBe(normal.x);
      expect(flash.y).toBe(normal.height);
      expect(ctx.getImageData).toHaveBeenCalledTimes(1);
      const death = getActorFrame(img, 'die', 0, false)!;
      expect(death.canvas).toBe(normal.canvas);
      expect(getActorFrame(img, 'die', 0, true)).toMatchObject({ x: death.x, y: death.height });
      expect(ctx.putImageData).toHaveBeenCalledTimes(18);
      expect(ctx.imageSmoothingEnabled).toBe(false);
      expect(ctx.globalCompositeOperation).toBe('source-atop');
      expect(ctx.fillStyle).toBe('#fffde4');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Pixel gameplay rendering', () => {
  const width = 1280;
  const height = 640;
  function render(world: StageWorldState) {
    const canvas = createMockCanvas();
    renderStageWorld(canvas.ctx, world, width, height);
    expect(canvas.ctx.imageSmoothingEnabled).toBe(false);
    expect(canvas.stack).toHaveLength(0);
    return canvas;
  }

  it('keeps the procedural knight animated on integer cells without browser images', () => {
    const draw = (pose: Pose, frame = 0) => {
      const { ctx, rects } = createMockCanvas();
      knight(ctx, 'knight-3', 120.3, 320.6, 0, pose, -1, false, false, frame);
      expect(ctx.imageSmoothingEnabled).toBe(false);
      expect(rects.every(r => [r.x, r.y, r.w, r.h].every(Number.isInteger))).toBe(true);
      return JSON.stringify(rects);
    };
    expect(new Set(Array.from({ length: 6 }, (_, i) => draw('run', i))).size).toBe(6);
    expect(draw('idle', 0)).not.toBe(draw('idle', 2));
    const poses: Pose[] = ['jump', 'apex', 'fall', 'skid', 'land', 'attack', 'hurt', 'die'];
    expect(new Set(poses.map(pose => draw(pose))).size).toBe(poses.length);
  });

  it('reuses the biome strip and exactly covers a camera pan across a tile seam', () => {
    const offscreen = createMockCanvas();
    const strip = { getContext: () => offscreen.ctx, width: 0, height: 0 };
    const createElement = vi.fn(() => strip);
    vi.stubGlobal('document', { createElement });
    try {
      const { ctx } = createMockCanvas();
      const draw = vi.fn();
      ctx.drawImage = draw;
      drawTerrain(ctx, 'crystal_forest', 0, 420, 300, 100, 287);
      expect(draw.mock.calls.map(call => call.slice(1))).toEqual([
        [287, 0, 1, 104, 0, 416, 1, 104],
        [0, 0, 288, 104, 1, 416, 288, 104],
        [0, 0, 11, 104, 289, 416, 11, 104],
      ]);
      drawTerrain(ctx, 'crystal_forest', 0, 420, 300, 100, 288);
      expect(createElement).toHaveBeenCalledTimes(1);
      expect(offscreen.ctx.imageSmoothingEnabled).toBe(false);
      expect(offscreen.rects.some(r => r.color === '#c1f6fa')).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('draws riveted, stepped answer blocks with fitted bilingual labels and no extra question mark', () => {
    const world = animationWorld(sampleQuestions().slice(0, 1));
    const block = world.bays[0].blocks[0];
    block.label = 'Từ tiếng Việt rất dài và nhiều dấu';
    world.bays[0].blocks[1].label = 'uncharacteristicallylonganswer';
    const { labels, rects } = render(world);
    const view = camera(world, width, height);
    const x = block.x - view.x;
    const y = block.y - view.y;
    const keycaps = labels.filter(l => /^[A-D]$/.test(l.text));
    expect(keycaps.map(l => l.text)).toEqual(['A', 'B', 'C', 'D']);
    expect(labels.some(l => l.text === '?')).toBe(false);
    expect(rects).toContainEqual({ color: '#2b1608', x: x + 4, y, w: block.width - 8, h: block.height + 2 });
    const rivets = rects.filter(r => r.x >= x && r.x <= x + block.width &&
      r.color === '#2b1608' && r.w === 4 && r.h === 6);
    expect(rivets).toHaveLength(4);
    const lines = labels.filter(l => l.maxWidth && l.maxWidth > 30 && l.x < x + 2 * 172);
    expect(lines).toHaveLength(4);
    expect(lines.some(l => l.text.includes('Việt'))).toBe(true);
    for (const l of lines) expect(l.text.length * 8).toBeLessThanOrEqual(l.maxWidth!);
    expect(rects.some(r => r.color === '#d3fa70')).toBe(true);
    expect(rects.some(r => r.color === '#865139')).toBe(true);
    world.bays[0].blocks[0].wrongFlashTimer = 0.2;
    world.bays[0].blocks[1].state = 'correct';
    world.bays[0].blocks[2].state = 'wrong';
    const colors = new Set(render(world).rects.map(r => r.color));
    for (const color of ['#f63850', '#1eca79', '#9b8370']) expect(colors.has(color)).toBe(true);
  });

  it('spins a bordered coin through full, opposing three-quarter faces and an edge', () => {
    const world = animationWorld();
    const coin = world.coins[0];
    const frames = Array.from({ length: 5 }, (_, i) => {
      world.timeSec = i / 10;
      const { rects } = render(world);
      const pixels = rects.filter(r => Math.abs(r.x - coin.x) <= 12 && r.y > 400 && r.y < 520);
      expect(pixels.some(r => r.color === '#211733')).toBe(true);
      expect(pixels.every(r => [r.x, r.y, r.w, r.h].every(Number.isInteger))).toBe(true);
      return {
        width: Math.max(...pixels.map(r => r.x + r.w)) - Math.min(...pixels.map(r => r.x)),
        glint: pixels.find(r => r.color === '#fffde0')!.x,
      };
    });
    expect(frames.map(f => f.width)).toEqual([20, 14, 8, 14, 20]);
    expect(frames[1].glint).not.toBe(frames[3].glint);
    expect(frames[4]).toEqual(frames[0]);
  });

  it('shrinks the stepped shadow in flight and emits monster dust at launch and impact', () => {
    const world = animationWorld();
    const m = world.monsters[0];
    const shadow = () => {
      const { rects } = render(world);
      return rects.find(r => r.color.startsWith('rgba(27,18,45,') && r.h === 4)!;
    };
    const normal = shadow();
    world.timeSec = 0.18;
    expect(shadow().w).toBeGreaterThan(normal.w);
    const monsterDust = () => world.particles.filter(pt => pt.shape === 'dust' && pt.x > m.x);
    stepStageWorld(world, idle, dt);
    expect(monsterDust()).toHaveLength(4);
    world.timeSec = 6 / 16;
    const apex = shadow();
    expect(apex.w).toBeLessThan(normal.w);
    expect(apex.color).not.toBe(normal.color);
    expect(apex.y).toBe(normal.y);
    world.particles = [];
    world.timeSec = 0.62;
    stepStageWorld(world, idle, dt);
    expect(monsterDust()).toHaveLength(4);
    expect(shadow().w).toBeGreaterThan(normal.w);
  });

  it('springs and emits stars and mini-coins both on tap and on actual contact', () => {
    const world = animationWorld();
    const block = world.bays[0].blocks.find(b => !b.isCorrect)!;
    const view = camera(world, width, height);
    tapStageCanvasBlock(world, block.x + 40 - view.x, block.y + 20 - view.y, width, height);
    const prizes = () => new Set(world.particles.map(pt => pt.kind));
    expect(prizes()).toContain('coin');
    expect(prizes()).toContain('star');
    expect(block.bumpTimer).toBeGreaterThan(0);
    const badgeY = () => render(world).labels.find(l => l.text === block.badge)!.y;
    const y = badgeY();
    stepStageWorld(world, idle, 0.05);
    expect(badgeY()).toBeLessThan(y - 8);
    world.particles = [];
    world.autoBonkBlockId = null;
    jumpBonkBlock(world, block);
    expect(block.wrongTried).toBe(true);
    expect(prizes()).toContain('coin');
    expect(prizes()).toContain('star');
  });

  it('respects hideCanvasQuestionSign while drawing the canvas question sign by default', () => {
    const world = animationWorld(sampleQuestions().slice(0, 1));
    expect(render(world).labels.some(l => l.text === 'Câu 1/1')).toBe(true);
    world.hideCanvasQuestionSign = true;
    expect(render(world).labels.some(l => l.text === 'Câu 1/1')).toBe(false);
  });
});

describe('Typing question bay, pedestal, resolution, and rendering', () => {
  function typingQuestion(
    overrides: Partial<QuestionItem> = {},
    stageId = stages[0].id,
  ): QuestionItem {
    return {
      id: 'q-typing-1',
      stageId,
      questionType: 'typing',
      prompt: 'Quả táo tiếng Anh là gì?',
      options: null,
      correctAnswer: 'apple',
      acceptedAnswers: ['an apple'],
      explanationVi: 'Từ vựng trái cây quen thuộc trong tiếng Anh.',
      points: 100,
      ...overrides,
    };
  }

  it('spawns a typing pedestal with zero 4-choice blocks while keeping other question types unchanged', () => {
    const mixed: QuestionItem[] = [
      typingQuestion({ id: 'q-typing-bay' }),
      ...sampleQuestions(),
    ];
    const world = createStageWorld({
      stage: stages[0],
      questions: mixed,
      playerAvatarId: AVATAR_OPTIONS[0].id,
      playerName: 'Minh',
    });

    const typingBay = world.bays[0];
    expect(typingBay.blocks).toHaveLength(0);
    expect(typingBay.wordOrderChunks).toEqual([]);
    expect(typingBay.typingPedestal).not.toBeNull();

    const ped = typingBay.typingPedestal!;
    expect(ped.state).toBe('active');
    expect(ped.label).toBe('GÕ ĐÁP ÁN');
    expect([ped.x, ped.y, ped.width, ped.height].every(Number.isInteger)).toBe(true);
    expect(ped.y + ped.height).toBe(world.groundY);
    expect(ped.x + ped.width).toBeLessThan(typingBay.monster.x);
    expect(ped.triggerMinX).toBeLessThan(ped.x);
    expect(ped.triggerMaxX).toBeLessThan(typingBay.gateX);

    // Existing multiple_choice, fill_blank, word_order bays remain untouched
    expect(world.bays[1].typingPedestal).toBeNull();
    expect(world.bays[1].blocks).toHaveLength(4);
    expect(world.bays[2].typingPedestal).toBeNull();
    expect(world.bays[2].blocks).toHaveLength(4);
    expect(world.bays[3].typingPedestal).toBeNull();
    expect(world.bays[3].blocks.length).toBeGreaterThanOrEqual(2);
  });

  it('detects pedestal proximity, canvas tap hit-testing, and ignores block auto-bonk on typing bays', () => {
    const world = createStageWorld({
      stage: stages[0],
      questions: [typingQuestion()],
      playerAvatarId: AVATAR_OPTIONS[0].id,
      playerName: 'An',
    });
    const ped = world.bays[0].typingPedestal!;

    // At initial spawn (x = 120), player is not yet near the pedestal
    expect(isPlayerNearTypingPedestal(world, world.bays[0])).toBe(false);
    expect(stepStageWorld(world, idle, dt).nearTypingBayIndex).toBeNull();

    // Walking right into trigger zone activates nearTypingBayIndex
    world.player.x = ped.x - 10;
    expect(isPlayerNearTypingPedestal(world, world.bays[0])).toBe(true);
    expect(stepStageWorld(world, idle, dt).nearTypingBayIndex).toBe(0);

    // Clicking the pedestal hits the typing bay; clicking far away misses
    const vw = 960;
    const vh = 600;
    const view = camera(world, vw, vh);
    const hitBay = tapStageTypingPedestal(
      world,
      ped.x + ped.width / 2 - view.x,
      ped.y + ped.height / 2 - view.y,
      vw,
      vh,
    );
    expect(hitBay?.index).toBe(0);
    expect(ped.pulseTimer).toBeGreaterThan(0);

    expect(tapStageTypingPedestal(world, 10, 10, vw, vh)).toBeNull();
    expect(
      tapStageCanvasBlock(
        world,
        ped.x + ped.width / 2 - view.x,
        ped.y + ped.height / 2 - view.y,
        vw,
        vh,
      ),
    ).toBeNull();
  });

  it('penalizes wrong typed answers and unlocks gate, defeats monster, and advances progress on exact/accepted answers', () => {
    const questions = [
      typingQuestion({ id: 'q-t-1', correctAnswer: 'apple', acceptedAnswers: ['an apple'] }),
      sampleQuestions()[0],
    ];
    const world = createStageWorld({
      stage: stages[0],
      questions,
      playerAvatarId: AVATAR_OPTIONS[0].id,
      playerName: 'Linh',
    });
    const bay0 = world.bays[0];
    const ped = bay0.typingPedestal!;
    world.player.x = ped.x;

    // Wrong spelling triggers recoil/flash without unlocking gate
    const startX = world.player.x;
    const wrongRes = resolveTypingBay(world, 'aple', 0);
    expect(wrongRes.isCorrect).toBe(false);
    expect(wrongRes.bayCompleted).toBe(false);
    expect(wrongRes.event?.submittedAnswer).toBe('aple');
    expect(wrongRes.activeBayIndex).toBe(0);
    expect(bay0.completed).toBe(false);
    expect(bay0.hadWrongAttempt).toBe(true);
    expect(bay0.monster.defeated).toBe(false);
    expect(ped.state).toBe('active');
    expect(ped.wrongFlashTimer).toBeGreaterThan(0);
    expect(world.player.hurtTimer).toBeGreaterThan(0);
    expect(world.player.x).toBeLessThan(startX);

    // Accepted alias with surrounding whitespace & mixed case resolves bay cleanly
    const rightRes = resolveTypingBay(world, '  An Apple  ', 0);
    expect(rightRes.isCorrect).toBe(true);
    expect(rightRes.bayCompleted).toBe(true);
    expect(rightRes.event?.submittedAnswer).toBe('An Apple');
    expect(rightRes.event?.firstTryCorrect).toBe(false);
    expect(rightRes.clearedBaysCount).toBe(1);
    expect(rightRes.activeBayIndex).toBe(1);
    expect(bay0.completed).toBe(true);
    expect(bay0.monster.defeated).toBe(true);
    expect(bay0.monster.currentHp).toBe(0);
    expect(ped.state).toBe('solved');
    expect(world.projectiles.length).toBeGreaterThanOrEqual(1);
    expect(world.activeBayIndex).toBe(1);

    // Stepping simulation slides gate open and lets the knight walk past gate 0 into bay 1
    for (let f = 0; f < 30; f++) {
      stepStageWorld(world, moveRight, dt);
    }
    expect(bay0.gateOpenProgress).toBeGreaterThan(0.9);
    for (let f = 0; f < 160; f++) {
      stepStageWorld(world, moveRight, dt);
    }
    expect(world.player.x).toBeGreaterThan(bay0.gateX);
  });

  it('tracks firstTryCorrect when solved on the first typed attempt', () => {
    const world = createStageWorld({
      stage: stages[0],
      questions: [typingQuestion()],
      playerAvatarId: AVATAR_OPTIONS[0].id,
      playerName: 'Nam',
    });

    const res = resolveTypingBay(world, 'apple', 0);
    expect(res.isCorrect).toBe(true);
    expect(res.event?.firstTryCorrect).toBe(true);
    expect(res.event?.submittedAnswer).toBe('apple');
    expect(world.bays[0].completed).toBe(true);
    expect(world.engagedMonsterId).toBeNull();
  });

  it('renders an integer-snapped 16-bit typing pedestal with dynamic labels and zero A-D blocks', () => {
    const world = createStageWorld({
      stage: stages[0],
      questions: [typingQuestion()],
      playerAvatarId: AVATAR_OPTIONS[0].id,
      playerName: 'Khoa',
    });
    const ped = world.bays[0].typingPedestal!;
    const vw = 960;
    const vh = 600;

    const renderSnap = () => {
      const { ctx, labels, rects } = createMockCanvas();
      renderStageWorld(ctx, world, vw, vh);
      return { labels, rects };
    };

    // Active pedestal (far)
    world.player.x = ped.x - 160;
    const farSnap = renderSnap();
    expect(farSnap.labels.some((l) => l.text === 'GÕ ĐÁP ÁN')).toBe(true);
    expect(farSnap.labels.some((l) => /^[A-D]$/.test(l.text))).toBe(false);
    expect(
      farSnap.rects.every((r) => [r.x, r.y, r.w, r.h].every(Number.isInteger)),
    ).toBe(true);

    // Active pedestal (near)
    world.player.x = ped.x;
    const nearSnap = renderSnap();
    expect(nearSnap.labels.some((l) => l.text === 'GÕ ĐÁP ÁN [E]')).toBe(true);

    // Solved pedestal
    resolveTypingBay(world, 'apple', 0);
    const solvedSnap = renderSnap();
    expect(solvedSnap.labels.some((l) => l.text === '✓ ĐÃ MỞ')).toBe(true);
  });

  it('spawns exact 2 and 3 choice blocks for 2-option and 3-option multiple_choice questions without fake distractors', () => {
    const mcQuestions: QuestionItem[] = [
      {
        id: 'q-mc-2opt',
        stageId: stages[0].id,
        questionType: 'multiple_choice',
        prompt: 'The sun rises in the East.',
        options: ['True', 'False'],
        correctAnswer: 'True',
        explanationVi: '',
        points: 100,
      },
      {
        id: 'q-mc-3opt',
        stageId: stages[0].id,
        questionType: 'multiple_choice',
        prompt: 'She ___ to school every morning.',
        options: ['go', 'goes', 'going'],
        correctAnswer: 'goes',
        explanationVi: '',
        points: 100,
      },
    ];

    const world = createStageWorld({
      stage: stages[0],
      questions: mcQuestions,
      playerAvatarId: AVATAR_OPTIONS[0].id,
      playerName: 'Linh',
    });

    expect(world.bays).toHaveLength(2);
    expect(world.bays[0].blocks).toHaveLength(2);
    expect(world.bays[0].blocks.map((b) => b.label)).toEqual(['True', 'False']);
    expect(world.bays[0].blocks.filter((b) => b.isCorrect).map((b) => b.label)).toEqual(['True']);

    expect(world.bays[1].blocks).toHaveLength(3);
    expect(world.bays[1].blocks.map((b) => b.label)).toEqual(['go', 'goes', 'going']);
    expect(world.bays[1].blocks.filter((b) => b.isCorrect).map((b) => b.label)).toEqual(['goes']);
  });
});
