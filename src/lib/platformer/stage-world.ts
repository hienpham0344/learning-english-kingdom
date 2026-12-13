import { MONSTER_SPRITE_LIST } from '@/lib/constants';
import type { QuestionItem, StageSummary } from '@/types/kingdom';
import { baseWorld, bottom, burst, center, clamp, coinArc, mushroom, platform, stepPhysics, timestep } from './physics';
import { playGateOpenSfx } from './sfx';
import type { BiomeThemeId, Monster, PlatformerInput, StageStepEvents, StageWorldState } from './types';

const themes: BiomeThemeId[] = [
  'school_meadow', 'haunted_castle', 'crystal_forest', 'dragon_cavern', 'lightning_tower', 'royal_citadel',
];

export function stageTheme(stage: StageSummary): BiomeThemeId {
  if (stage.isRoyalArena) return 'royal_citadel';
  const index = MONSTER_SPRITE_LIST.findIndex(s => s.id === stage.monsterSprite);
  return themes[index] ?? themes[stage.sortOrder - 1] ?? 'school_meadow';
}

function encounters(stage: StageSummary, total: number, floor: number): Monster[] {
  const count = clamp(total, 1, 4);
  const bossSprite = stage.isRoyalArena ? 'royal-boss' : stage.monsterSprite;
  const minions = MONSTER_SPRITE_LIST.filter(s => s.id !== 'royal-boss');
  const first = Math.max(0, MONSTER_SPRITE_LIST.findIndex(s => s.id === bossSprite));
  return Array.from({ length: count }, (_, i) => {
    const isBoss = i === count - 1;
    const sprite = minions[(first + i + 1) % minions.length];
    const start = Math.floor(i * total / count);
    const maxHp = Math.floor((i + 1) * total / count) - start;
    const size = 56 * (isBoss ? 1.55 : 1);
    const homeX = 500 + i * 780;
    return {
      id: stage.id + '-' + i, name: isBoss ? stage.monsterName : sprite.nameVi,
      spriteId: isBoss ? bossSprite : sprite.id, isBoss,
      questionIndices: Array.from({ length: maxHp }, (_, j) => start + j),
      currentHp: maxHp, maxHp, defeated: !maxHp,
      x: homeX, homeX, y: floor - size, width: size, height: size, gateX: homeX + 154,
      hurtTimer: 0, counterAttackTimer: 0,
    };
  });
}

export function createStageWorld(params: {
  stage: StageSummary;
  questions: QuestionItem[];
  playerAvatarId: string;
  playerName: string;
}): StageWorldState {
  const world = baseWorld(params.playerAvatarId, params.playerName, 112, 0);
  const monsters = encounters(params.stage, params.questions.length, world.groundY);
  const goalX = monsters[monsters.length - 1].gateX + 220;
  world.worldWidth = goalX + 230;
  // A low stone shelf teaches solid ceilings before the first one-way bridge.
  const shelf = platform(world, 232, 108, 86);
  shelf.oneWay = false;
  coinArc(world, 195, 18, 6);
  coinArc(world, 252, 111, 3);
  let start = 0;
  for (const [i, m] of monsters.entries()) {
    if (m.isBoss) break;
    const x = m.gateX;
    platform(world, start, x + 220 - start);
    start = x + 348;
    platform(world, x + 14, 112, 86);
    platform(world, x + 262, 126, 90, i % 2 ? 0 : 54, i % 2 ? 32 : 0);
    mushroom(world, x + 144);
    coinArc(world, x + 20, 110, 4);
    coinArc(world, x + 178, 142, 8);
    coinArc(world, x + 405, 28, 4);
  }
  platform(world, start, world.worldWidth - start);
  coinArc(world, goalX - 160, 30, 4);
  return {
    ...world, stage: params.stage, questions: params.questions, theme: stageTheme(params.stage),
    monsters, engagedMonsterId: null, reachedGoalFlag: false,
    goalFlag: { x: goalX, y: world.groundY - 145, width: 92, height: 145 },
  };
}

export function stepStageWorld(
  world: StageWorldState, input: PlatformerInput, dtSec: number,
): StageStepEvents {
  const dt = timestep(dtSec);
  const p = world.player;
  const next = world.monsters.find(m => !m.defeated);
  const locked = !!next && next.id === world.engagedMonsterId;
  for (const m of world.monsters) {
    m.hurtTimer = Math.max(0, m.hurtTimer - dt);
    m.counterAttackTimer = Math.max(0, m.counterAttackTimer - dt);
    if (!m.defeated && m.id !== world.engagedMonsterId) {
      m.x = m.homeX + Math.sin((world.timeSec + dt) * 1.55) * 27;
    }
  }
  const coinsCollectedDelta = stepPhysics(world, input, dt, next?.gateX, locked);
  const activeMonster = next && (locked || p.x + p.width >= next.x - 75) ? next : null;
  world.engagedMonsterId = activeMonster?.id ?? null;
  if (activeMonster) {
    p.vx = 0;
    p.facing = 1;
  }
  const goalX = world.goalFlag.x;
  if (!next && !world.reachedGoalFlag && p.x + p.width >= goalX) {
    world.reachedGoalFlag = true;
    for (let i = -1; i <= 1; i++) {
      burst(world, goalX + 50 + i * 80, world.groundY - 90 - (1 - Math.abs(i)) * 55, 20);
    }
  }
  return {
    activeMonster, coinsCollectedDelta, reachedGoalFlag: world.reachedGoalFlag,
    progressRatio: world.reachedGoalFlag ? 1 : clamp((p.x - world.spawnX) / (goalX - world.spawnX), 0, 1),
  };
}

export function triggerPlayerAttackOnMonster(
  world: StageWorldState, monsterId: string, damageLabel?: string,
): { monsterDefeated: boolean } {
  const m = world.monsters.find(item => item.id === monsterId);
  if (!m || m.defeated) return { monsterDefeated: true };
  world.player.attackTimer = 0.32;
  m.hurtTimer = 0.32;
  const x = center(m);
  burst(world, x, m.y + m.height / 2, 12, ['#fff', '#ffea68', '#70fbff']);
  world.floatingTexts.push({ x, y: m.y - (m.isBoss ? 74 : 52), text: damageLabel || '-100 HP!', color: '#ffef70', life: 0.85 });
  m.currentHp = Math.max(0, m.currentHp - 1);
  if (!m.currentHp) {
    m.defeated = true;
    if (world.engagedMonsterId === m.id) world.engagedMonsterId = null;
    burst(world, x, m.y, 10, ['#fff899', '#ffb939'], 'prize');
    world.floatingTexts.push({
      x: m.gateX, y: m.y - 8, text: 'CỔNG MỞ!', color: '#91ffbd', life: 1.2,
    });
    playGateOpenSfx();
  }
  return { monsterDefeated: m.defeated };
}

export function triggerMonsterCounterAttack(world: StageWorldState, monsterId: string): void {
  const m = world.monsters.find(item => item.id === monsterId);
  if (!m || m.defeated) return;
  const p = world.player;
  m.counterAttackTimer = 0.36;
  p.hurtTimer = 0.4;
  const floor = p.standingOn ?? world.platforms.find(t =>
    Math.abs(t.y - bottom(p)) < 1 && center(p) >= t.x && center(p) <= t.x + t.width);
  if (floor) p.x = Math.min(p.x, Math.max(floor.x, p.x - 14));
  burst(world, center(p), p.y + 18, 12, ['#9b1635', '#f52b53', '#ff8454']);
  world.floatingTexts.push({ x: center(p), y: p.y - 30, text: '-1 ❤️', color: '#ff8898', life: 0.85 });
}
