import { describe, expect, it, vi } from 'vitest';
import type { QuestionItem, StageSummary } from '@/types/kingdom';
import { AVATAR_OPTIONS, MONSTER_SPRITE_LIST } from '@/lib/constants';
import {
  createStageWorld, createVillageWorld, handleVillageCanvasTap, playCoinSfx,
  playDoubleJumpSfx, playGateOpenSfx, playJumpSfx, playPortalSfx,
  renderStageWorld, renderTitleBackgroundPreview, renderVillageWorld,
  stepStageWorld, stepVillageWorld, triggerMonsterCounterAttack, triggerPlayerAttackOnMonster,
  type PlatformerInput, type VillageWorldState,
} from '@/lib/platformer';

const stages: StageSummary[] = MONSTER_SPRITE_LIST.map(({ id, nameVi }, i) => ({
  id: 'stage-' + i, slug: id, title: 'Ải ' + (i + 1), monsterName: nameVi, monsterSprite: id,
  monsterSpriteUrl: '', description: '', isRoyalArena: false, isPublished: true,
  sortOrder: i + 1, questionCount: 10, bestScore: 0, stars: i % 4, cleared: i > 1,
}));
const base = { playerAvatarId: 'knight-1', playerName: 'Minh', npcName: 'Cô Giáo', stages };
const idle: PlatformerInput = {
  left: false, right: false, jumpHeld: false, jumpJustPressed: false, interactJustPressed: false,
};
const right = { ...idle, right: true };
const jump = { ...idle, jumpJustPressed: true, jumpHeld: true };
const interact = { ...idle, interactJustPressed: true };
const dt = 1 / 60;

function stageWorld(n = 10, stage = stages[0]) {
  const questions = Array.from({ length: n }, (_, i): QuestionItem => ({
    id: String(i), stageId: stage.id, prompt: 'Q' + i, questionType: 'fill_blank',
    correctAnswer: 'A', explanationVi: '', points: 100,
  }));
  return createStageWorld({ ...base, stage, questions });
}

function walkTo(w: VillageWorldState, x: number) {
  let coins = 0;
  for (let i = 0; i < 400 && w.player.x < x - w.player.width / 2; i++) {
    coins += stepVillageWorld(w, right, dt).coinsCollectedDelta;
  }
  return coins;
}

describe('village movement and controls', () => {
  it('accelerates, turns, bounds time steps and lands on the floor', () => {
    const w = createVillageWorld(base);
    const p = w.player;
    stepVillageWorld(w, right, -1);
    expect(p.x).toBe(w.spawnX);
    stepVillageWorld(w, right, 9999);
    expect(w.timeSec).toBe(0.05);
    expect(p.x).toBeGreaterThan(w.spawnX);
    for (let i = 0; i < 15; i++) stepVillageWorld(w, { ...idle, left: true }, dt);
    expect(p.vx).toBe(-270);
    expect(p.x).toBeLessThan(w.spawnX);
    expect(p.facing).toBe(-1);
    p.x = w.spawnX;
    p.vx = 0;
    p.y -= 65;
    stepVillageWorld(w, idle, dt);
    expect(p.vy).toBeGreaterThan(0);
    for (let i = 0; i < 12; i++) stepVillageWorld(w, idle, 0.05);
    expect(p.y + p.height).toBe(w.groundY);
    expect(p.grounded).toBe(true);
  });

  it('allows two jumps and rejects a third until landing', () => {
    const w = createVillageWorld(base);
    const p = w.player;
    expect(p.maxJumps).toBe(2);
    stepVillageWorld(w, jump, dt);
    expect(p.vy).toBeLessThan(0);
    expect(p.jumpsRemaining).toBe(1);
    for (let i = 0; i < 12; i++) stepVillageWorld(w, idle, dt);
    const before = p.vy;
    stepVillageWorld(w, jump, dt);
    expect(p.vy).toBeLessThan(before);
    expect(p.jumpsRemaining).toBe(0);
    const second = p.vy;
    stepVillageWorld(w, jump, dt);
    expect(p.vy).toBeGreaterThan(second);
    expect(w.particles.length).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) stepVillageWorld(w, idle, dt);
    expect(p.jumpsRemaining).toBe(2);
  });

  it('walks to each landmark, picks up each coin once and requires an interaction edge', () => {
    const w = createVillageWorld(base);
    expect(w.portals).toHaveLength(stages.length);
    const coins = walkTo(w, 350);
    expect(coins).toBeGreaterThan(0);
    expect(w.coins.filter(c => c.collected)).toHaveLength(coins);
    expect(stepVillageWorld(w, idle, 0)).toMatchObject({
      nearTeacherNpc: true, triggeredTeacherNpc: false, coinsCollectedDelta: 0,
    });
    expect(stepVillageWorld(w, interact, 0).triggeredTeacherNpc).toBe(true);
    walkTo(w, 500);
    expect(stepVillageWorld(w, interact, 0)).toMatchObject({
      nearTeacherNpc: false, nearLeaderboardMonument: true, triggeredLeaderboard: true,
    });
    walkTo(w, 700);
    expect(stepVillageWorld(w, idle, 0)).toMatchObject({ nearbyPortalStage: stages[0], triggeredStage: null });
    expect(stepVillageWorld(w, interact, 0).triggeredStage).toBe(stages[0]);
    w.player.y -= 150;
    expect(stepVillageWorld(w, interact, 0).triggeredStage).toBeNull();
  });

  it.each([0.05, 1 / 30, dt, 1 / 120])('can walk past every portal at dt = %f', step => {
    const w = createVillageWorld(base);
    const seen = new Set<string>();
    for (let i = 0; i < 8 / step; i++) {
      const nearby = stepVillageWorld(w, right, step).nearbyPortalStage;
      if (nearby) seen.add(nearby.id);
    }
    expect([...seen]).toEqual(stages.map(s => s.id));
  });

  it('refreshes metadata, adds and removes portals without resetting movement or collected coins', () => {
    const w = createVillageWorld({ ...base, stages: [] });
    expect(w.portals).toEqual([]);
    walkTo(w, 700);
    const x = w.player.x;
    w.stages = stages;
    stepVillageWorld(w, idle, 0);
    expect(w.portals).toHaveLength(6);
    w.stages = [{ ...stages[2], stars: 3 }];
    w.topKingName = 'An';
    w.playerAvatarId = 'knight-6';
    expect(stepVillageWorld(w, interact, 0).triggeredStage).toBe(w.stages[0]);
    expect(w.player.x).toBe(x);
    expect(w.coins[0].collected).toBe(true);
    expect(w.portals).toHaveLength(1);
    w.stages = [];
    expect(stepVillageWorld(w, interact, 0).nearbyPortalStage).toBeNull();
  });

  it('passes through a bridge from below, lands, then rides horizontally and vertically', () => {
    for (const axis of ['dx', 'dy'] as const) {
      const w = createVillageWorld(base);
      const tile = w.platforms.find(t => t.motion?.[axis])!;
      const p = w.player;
      p.x = tile.x + 35;
      w.mushrooms = [];
      stepVillageWorld(w, jump, dt);
      for (let i = 0; i < 15; i++) stepVillageWorld(w, idle, dt);
      stepVillageWorld(w, jump, dt);
      let above = false;
      for (let i = 0; i < 60 && !p.grounded; i++) {
        stepVillageWorld(w, idle, dt);
        if (p.y + p.height < tile.y) above = true;
      }
      expect(above).toBe(true);
      expect(p.standingOn).toBe(tile);
      const delta = p.x - tile.x;
      for (let i = 0; i < 120; i++) {
        stepVillageWorld(w, idle, dt);
        expect(p.x - tile.x).toBeCloseTo(delta);
        expect(p.y + p.height).toBeCloseTo(tile.y);
      }
    }
  });

  it.each([0.1, 0.15])('grants coyote time for 120ms after leaving a ledge (%ss)', elapsed => {
    const w = createVillageWorld(base);
    const p = w.player;
    const bridge = w.platforms[1];
    p.x = bridge.x + bridge.width - 5;
    p.y = bridge.y - p.height;
    p.vx = 270;
    for (let i = 0; i < Math.round(elapsed / dt); i++) stepVillageWorld(w, right, dt);
    expect(p.grounded).toBe(false);
    stepVillageWorld(w, jump, dt);
    expect(p.vy).toBeLessThan(0);
    expect(p.jumpsRemaining).toBe(elapsed < 0.12 ? 1 : 0);
  });

  it('bounces off a mushroom and preserves an air jump', () => {
    const w = createVillageWorld(base);
    const m = w.mushrooms[0];
    w.player.x = m.x;
    stepVillageWorld(w, idle, dt);
    expect(w.player.vy).toBe(-620);
    expect(w.player.jumpsRemaining).toBe(1);
    expect(m.bounceTimer).toBeGreaterThan(0);
    stepVillageWorld(w, jump, dt);
    expect(w.player.jumpsRemaining).toBe(0);
  });
});

describe('arenas and combat', () => {
  it.each([0, 1, 2, 3, 4, 5, 10, 27])('partitions %i questions contiguously', n => {
    const w = stageWorld(n);
    expect(w.monsters).toHaveLength(Math.max(1, Math.min(n, 4)));
    expect(w.monsters.flatMap(m => m.questionIndices)).toEqual(Array.from({ length: n }, (_, i) => i));
    w.monsters.forEach((m, index) => {
      expect(m.maxHp).toBe(m.questionIndices.length);
      expect(m.currentHp).toBe(m.maxHp);
      expect(m.defeated).toBe(n === 0);
      expect(m.isBoss).toBe(index === w.monsters.length - 1);
      expect(m.gateX).toBeGreaterThan(m.x + m.width);
    });
    if (n === 10) {
      expect(w.monsters.map(m => m.maxHp)).toEqual([2, 3, 2, 3]);
      expect(w.monsters[3].width).toBeCloseTo(w.monsters[0].width * 1.55);
      expect(new Set(w.monsters.slice(0, 3).map(m => m.spriteId)).size).toBe(3);
    }
  });

  it('resolves sprite, royal override, and unknown sprite order fallback', () => {
    expect(stages.map(s => stageWorld(1, { ...s, sortOrder: 6 }).theme)).toEqual([
      'school_meadow', 'haunted_castle', 'crystal_forest', 'dragon_cavern', 'lightning_tower', 'royal_citadel',
    ]);
    const royal = stageWorld(1, { ...stages[0], isRoyalArena: true });
    expect(royal.monsters[0].spriteId).toBe('royal-boss');
    expect(royal.theme).toBe('royal_citadel');
    expect(stageWorld(1, { ...stages[2], monsterSprite: '?' }).theme).toBe('crystal_forest');
  });

  it('blocks the ceiling and sides of solid blocks and supports landing on top', () => {
    const w = stageWorld();
    const shelf = w.platforms.find(t => !t.oneWay && t.y < w.groundY)!;
    const p = w.player;
    p.x = shelf.x + 10;
    stepStageWorld(w, jump, 0.05);
    stepStageWorld(w, idle, 0.05);
    expect(p.y).toBe(shelf.y + shelf.height);
    expect(p.vy).toBe(0);
    p.x = shelf.x - p.width - 1;
    p.y = shelf.y - 10;
    stepStageWorld(w, right, 0.05);
    expect(p.x + p.width).toBe(shelf.x);
    p.x = shelf.x + 10;
    p.y = shelf.y - p.height - 5;
    p.vy = 780;
    stepStageWorld(w, idle, 0.05);
    expect(p.standingOn).toBe(shelf);
    expect(p.y + p.height).toBe(shelf.y);
  });

  it('finishes on the leading edge of the player and reports full progress immediately', () => {
    const w = stageWorld(0);
    w.player.x = w.goalFlag.x - w.player.width;
    expect(stepStageWorld(w, idle, 0)).toMatchObject({ reachedGoalFlag: true, progressRatio: 1 });
  });

  it('clamps even an airborne player beyond the barrier and pauses movement', () => {
    const w = stageWorld();
    const m = w.monsters[0];
    w.player.x = m.gateX + 100;
    w.player.y -= 150;
    expect(stepStageWorld(w, right, 0).activeMonster).toBe(m);
    expect(w.player.x + w.player.width).toBe(m.gateX);
    for (let i = 0; i < 50; i++) {
      expect(stepStageWorld(w, { ...jump, left: true }, dt).activeMonster).toBe(m);
      expect(w.player.x + w.player.width).toBeLessThanOrEqual(m.gateX);
    }
    expect(w.player.vx).toBe(0);
    expect(w.player.grounded).toBe(true);
  });

  it('engages on approach, animates counter and hits, opens the gate once and resumes running', () => {
    const w = stageWorld();
    const m = w.monsters[0];
    for (let i = 0; i < 130 && !w.engagedMonsterId; i++) stepStageWorld(w, right, dt);
    expect(w.engagedMonsterId).toBe(m.id);
    expect(w.player.facing).toBe(1);
    const x = w.player.x;
    triggerMonsterCounterAttack(w, m.id);
    expect(w.player.x).toBeCloseTo(x - 14);
    expect(w.player.hurtTimer).toBeGreaterThan(0);
    expect(m.counterAttackTimer).toBeGreaterThan(0);
    expect(w.floatingTexts.at(-1)?.text).toBe('-1 ❤️');
    for (let i = 0; i < 25; i++) stepStageWorld(w, right, dt);
    expect(w.player.hurtTimer).toBe(0);
    expect(m.counterAttackTimer).toBe(0);
    expect(w.player.x).toBeCloseTo(x - 14);
    expect(triggerPlayerAttackOnMonster(w, m.id, 'Tốt!')).toEqual({ monsterDefeated: false });
    expect(w.floatingTexts.at(-1)?.text).toBe('Tốt!');
    expect(m.currentHp).toBe(1);
    expect(m.hurtTimer).toBeGreaterThan(0);
    expect(w.player.attackTimer).toBeGreaterThan(0);
    expect(stepStageWorld(w, idle, dt).activeMonster).toBe(m);
    expect(triggerPlayerAttackOnMonster(w, m.id)).toEqual({ monsterDefeated: true });
    expect(m.currentHp).toBe(0);
    expect(m.defeated).toBe(true);
    expect(w.engagedMonsterId).toBeNull();
    expect(stepStageWorld(w, idle, 0).activeMonster).toBeNull();
    expect(w.floatingTexts.slice(-2).map(f => f.text)).toEqual(['-100 HP!', 'CỔNG MỞ!']);
    const count = w.particles.length;
    for (const id of [m.id, 'missing']) {
      expect(triggerPlayerAttackOnMonster(w, id).monsterDefeated).toBe(true);
      triggerMonsterCounterAttack(w, id);
    }
    expect(w.particles).toHaveLength(count);
    for (let i = 0; i < 75; i++) stepStageWorld(w, right, dt);
    expect(w.player.x).toBeGreaterThan(m.gateX);
  });

  it.each([0, 2, 10])('can run the whole course with %i questions and celebrates once', n => {
    const w = stageWorld(n);
    const hits: number[] = [];
    let event = stepStageWorld(w, idle, 0);
    expect(event.progressRatio).toBe(0);
    for (let frame = 0; frame < 1500 && event.progressRatio < 1; frame++) {
      event = stepStageWorld(w, right, dt);
      if (event.activeMonster) {
        const m = event.activeMonster;
        hits.push(m.questionIndices[m.maxHp - m.currentHp]);
        triggerPlayerAttackOnMonster(w, m.id);
      }
    }
    expect(hits).toEqual(Array.from({ length: n }, (_, i) => i));
    expect(w.monsters.every(m => m.defeated)).toBe(true);
    expect(event.reachedGoalFlag).toBe(true);
    expect(event.progressRatio).toBe(1);
    const count = w.particles.length;
    expect(count).toBeGreaterThanOrEqual(60);
    stepStageWorld(w, idle, 0);
    expect(w.particles).toHaveLength(count);
  });

  it('rescues a fall into a real gap and keeps the last safe ledge reachable', () => {
    const w = stageWorld();
    const first = w.monsters[0];
    while (!first.defeated) triggerPlayerAttackOnMonster(w, first.id);
    w.player.x = first.gateX + 205;
    stepStageWorld(w, idle, dt);
    const safe = w.player.lastSafeX;
    w.player.x += 60;
    for (let i = 0; i < 60 && w.player.vy >= 0; i++) stepStageWorld(w, idle, dt);
    expect(w.player.vy).toBe(-680);
    expect(w.player.x).toBe(safe);
    expect(w.player.jumpsRemaining).toBe(1);
    expect(w.particles.some(s => s.kind === 'wing')).toBe(true);
  });
});

// Record actual screen-space text coordinates independently of the camera module.
function canvas() {
  const labels: { text: string; x: number; y: number }[] = [];
  let fills = 0;
  let transform = { x: 0, y: 0, sx: 1, sy: 1 };
  const stack: typeof transform[] = [];
  const ctx = {
    imageSmoothingEnabled: true,
    save() { stack.push({ ...transform }); },
    restore() { transform = stack.pop()!; },
    scale(x: number, y: number) { transform.sx *= x; transform.sy *= y; },
    translate(x: number, y: number) { transform.x += x * transform.sx; transform.y += y * transform.sy; },
    fillRect() { fills++; },
    fillText(text: string, x: number, y: number) {
      labels.push({ text, x: transform.x + x * transform.sx, y: transform.y + y * transform.sy });
    },
  } as unknown as CanvasRenderingContext2D;
  return { ctx, labels, stack, fills: () => fills };
}

describe('camera, sprites and browser fallbacks', () => {
  it.each([520, 250])('hit-tests rendered labels and bodies in a %ipx view, including after scrolling', height => {
    const w = createVillageWorld(base);
    for (const [index, stage] of [[0, stages[0]], [4, stages[4]]] as const) {
      if (index) w.player.x = w.portals[index].x - 60;
      const { ctx, labels } = canvas();
      renderVillageWorld(ctx, w, 900, height);
      const tap = (label: string, offset = 0) => {
        const item = labels.find(l => l.text === label)!;
        expect(item.x).toBeGreaterThan(0);
        expect(item.x).toBeLessThan(900);
        expect(item.y + offset).toBeGreaterThan(0);
        expect(item.y + offset).toBeLessThan(height);
        return handleVillageCanvasTap(w, item.x, item.y + offset, 900, height);
      };
      for (const offset of [0, 117]) expect(tap(stage.title, offset).clickedStage).toBe(stage);
      if (!index) {
        for (const offset of [0, 50]) expect(tap('👩‍🏫 ' + base.npcName, offset).clickedTeacherNpc).toBe(true);
        for (const offset of [0, 94]) expect(tap('🏆 BẢNG PHONG THẦN', offset).clickedLeaderboard).toBe(true);
      }
      expect(handleVillageCanvasTap(w, 2, 2, 900, height)).toEqual({
        clickedStage: null, clickedTeacherNpc: false, clickedLeaderboard: false,
      });
    }
  });

  it('uses the same moving camera for a tap on the entry prompt and the rendered sign', () => {
    const w = createVillageWorld(base);
    walkTo(w, 1160);
    const { ctx, labels } = canvas();
    renderVillageWorld(ctx, w, 800, 250);
    for (const text of [stages[2].title, '⬆️ / E: VÀO ẢI']) {
      const label = labels.find(l => l.text === text)!;
      expect(handleVillageCanvasTap(w, label.x, label.y, 800, 250).clickedStage).toBe(stages[2]);
    }
  });

  it.each([230, 240, 500])('frames boss name, damage, and airborne player at %ipx', height => {
    const w = stageWorld(10);
    for (const m of w.monsters.slice(0, 3)) m.defeated = true;
    const boss = w.monsters[3];
    w.player.x = boss.x - 90;
    w.player.y -= 195;
    stepStageWorld(w, idle, 0);
    triggerPlayerAttackOnMonster(w, boss.id);
    const { ctx, labels } = canvas();
    renderStageWorld(ctx, w, 800, height);
    for (const name of [base.playerName, boss.name, '-100 HP!']) {
      const label = labels.find(l => l.text === name)!;
      expect(label.x).toBeGreaterThan(0);
      expect(label.x).toBeLessThan(800);
      expect(label.y).toBeGreaterThan(8);
      expect(label.y).toBeLessThan(height - 8);
    }
  });

  it('renders all heroes, enemies, biomes and the title loop with no DOM', () => {
    const { ctx, stack, fills } = canvas();
    for (const [i, avatar] of [...AVATAR_OPTIONS, { id: 'unknown' }].entries()) {
      const hub = createVillageWorld({ ...base, playerAvatarId: avatar.id });
      hub.player.facing = -1;
      renderVillageWorld(ctx, hub, 1050, 520);
      const w = stageWorld(1, stages[i] ?? { ...stages[0], monsterSprite: 'unknown' });
      w.playerAvatarId = avatar.id;
      renderStageWorld(ctx, w, 950, 500);
      w.player.x = w.monsters[0].x - 50;
      stepStageWorld(w, idle, dt);
      triggerMonsterCounterAttack(w, w.monsters[0].id);
      renderStageWorld(ctx, w, 950, 240);
      for (const time of [0.2, 0.44, 1.6, 2.3]) renderTitleBackgroundPreview(ctx, time, avatar.id, 800, 420);
      expect(ctx.imageSmoothingEnabled).toBe(false);
      expect(stack).toHaveLength(0);
    }
    expect(fills()).toBeGreaterThan(1000);
  });

  it('reuses offscreen sprite canvases for identical frames', () => {
    const drawImage = vi.fn();
    const createElement = vi.fn(() => ({ getContext: () => canvas().ctx }));
    vi.stubGlobal('document', { createElement });
    try {
      const { ctx } = canvas();
      ctx.drawImage = drawImage;
      const w = createVillageWorld(base);
      renderVillageWorld(ctx, w, 950, 520);
      const initial = createElement.mock.calls.length;
      expect(initial).toBeGreaterThan(0);
      expect(drawImage).toHaveBeenCalled();
      renderVillageWorld(ctx, w, 950, 520);
      expect(createElement).toHaveBeenCalledTimes(initial);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps audio optional, respects mute and debounces coins', () => {
    for (const play of [playCoinSfx, playJumpSfx, playDoubleJumpSfx, playGateOpenSfx, playPortalSfx]) {
      expect(play).not.toThrow();
    }
    const tone = vi.fn(() => ({
      type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect() {}, start() {}, stop() {},
    }));
    const audio = {
      currentTime: 1, state: 'running', createOscillator: tone,
      createGain: () => ({
        connect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
      }),
    };
    let muted = true;
    vi.stubGlobal('window', {
      localStorage: { getItem: () => String(muted) },
      AudioContext: class { constructor() { return audio; } },
    });
    try {
      playCoinSfx();
      expect(tone).not.toHaveBeenCalled();
      muted = false;
      playCoinSfx();
      playCoinSfx();
      expect(tone).toHaveBeenCalledTimes(2);
      audio.currentTime += 0.04;
      playCoinSfx();
      expect(tone).toHaveBeenCalledTimes(4);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
