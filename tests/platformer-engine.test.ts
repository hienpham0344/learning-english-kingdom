import { describe, expect, it, vi } from 'vitest';
import { AVATAR_OPTIONS, MONSTER_SPRITE_LIST } from '@/lib/constants';
import {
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
  stepStageWorld,
  stepVillageWorld,
  tapStageCanvasBlock,
  type AnswerBlock,
  type PlatformerInput,
  type StageWorldState,
  type StepAnswerEvent,
} from '@/lib/platformer';
import { camera } from '@/lib/platformer/camera';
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
  const labels: { text: string; x: number; y: number }[] = [];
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
    fillRect() {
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
    fillText(text: string, x: number, y: number) {
      labels.push({
        text,
        x: transform.x + x * transform.sx,
        y: transform.y + y * transform.sy,
      });
    },
  } as unknown as CanvasRenderingContext2D;

  return { ctx, labels, stack, fills: () => fills };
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

describe('Zero-texture flat-pastel 2D renderer & audio helpers', () => {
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

    const tone = vi.fn(() => ({
      type: '',
      frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect() {},
      start() {},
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
      expect(tone).not.toHaveBeenCalled();
      muted = false;
      playCoinSfx();
      playCoinSfx();
      expect(tone).toHaveBeenCalledTimes(2);
      audio.currentTime += 0.05;
      playCoinSfx();
      expect(tone).toHaveBeenCalledTimes(4);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
