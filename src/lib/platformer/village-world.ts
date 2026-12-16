import type { StageSummary } from '@/types/kingdom';
import { camera } from './camera';
import { baseWorld, bottom, center, coinArc, mushroom, platform, stepPhysics, timestep } from './physics';
import { playPortalSfx } from './sfx';
import type { Box, PlatformerInput, VillageStepEvents, VillageWorldState } from './types';

const portalX = (i: number) => 700 + i * 230;

export function createVillageWorld(params: {
  stages: StageSummary[];
  playerAvatarId: string;
  playerName: string;
  npcName: string;
  topKingName?: string | null;
}): VillageWorldState {
  const base = baseWorld(params.playerAvatarId, params.playerName, 220, 1200);
  const w: VillageWorldState = {
    ...base, stages: params.stages, npcName: params.npcName, topKingName: params.topKingName ?? null,
    teacherNpc: { x: 330, y: base.groundY - 56, width: 40, height: 56 },
    leaderboardMonument: { x: 466, y: base.groundY - 80, width: 68, height: 80 },
    portals: [],
  };
  platform(w, 0, w.worldWidth);
  platform(w, 46, 132, 82);
  mushroom(w, 100);
  coinArc(w, 265, 24, 3);
  coinArc(w, 56, 110, 4);
  syncPortals(w);
  return w;
}

// Keep collected coins and existing moving ledges when the UI refreshes scores.
export function syncPortals(w: VillageWorldState): void {
  const count = w.stages.length;
  const oldCount = w.portals.length;
  if (count !== oldCount) {
    w.worldWidth = Math.max(1200, portalX(count) + 120);
    w.platforms[0].width = w.worldWidth;
    if (count < oldCount) {
      const keep = (item: { x: number }) => item.x < portalX(count);
      w.platforms = w.platforms.filter(keep);
      w.mushrooms = w.mushrooms.filter(keep);
      w.coins = w.coins.filter(keep);
      w.portals.length = count;
    }
    for (let i = oldCount; i < count; i++) {
      const x = portalX(i);
      w.portals.push({ stage: w.stages[i], x: x - 40, y: w.groundY - 96, width: 80, height: 96 });
      platform(w, x + 56, 116, 129, i % 3 === 1 ? 32 : 0, i % 3 === 2 ? 21 : 0);
      // Leave headroom for an uninterrupted walk between portals.
      platform(w, x + 81, 68, 54);
      mushroom(w, x + 93, 54);
      coinArc(w, x + 46, 198, 5);
    }
  }
  w.portals.forEach((portal, i) => { portal.stage = w.stages[i]; });
}

// Keep the greeting radius independent of the much closer interaction prompt.
export function teacherGreeting(w: VillageWorldState) {
  const dx = center(w.player) - center(w.teacherNpc);
  const nearby = Math.abs(dx) <= 150;
  const blink = w.timeSec % 3.2 < 0.18;
  const wave = nearby && Math.floor(w.timeSec * 4) % 2 === 1;
  return {
    facing: nearby && dx > 0 ? 1 : -1,
    frame: blink ? 4 : wave ? 5 : Math.floor(w.timeSec * 4) % 4,
  };
}

export function proximity(w: VillageWorldState) {
  const x = center(w.player);
  const near = (b: Box, radius: number) =>
    Math.abs(x - center(b)) <= radius && Math.abs(bottom(w.player) - bottom(b)) <= 88;
  let portal = null;
  for (const item of w.portals) {
    if (near(item, 78) && (!portal || Math.abs(x - center(item)) < Math.abs(x - center(portal)))) {
      portal = item;
    }
  }
  return {
    nearbyPortalStage: portal?.stage ?? null,
    nearTeacherNpc: near(w.teacherNpc, 75),
    nearLeaderboardMonument: near(w.leaderboardMonument, 80),
  };
}

export function stepVillageWorld(
  world: VillageWorldState, input: PlatformerInput, dtSec: number,
): VillageStepEvents {
  syncPortals(world);
  const coinsCollectedDelta = stepPhysics(world, input, timestep(dtSec));
  const nearby = proximity(world);
  const interact = Boolean(input.interactJustPressed);
  const triggeredStage = interact ? nearby.nearbyPortalStage : null;
  const triggeredTeacherNpc = interact && !triggeredStage && nearby.nearTeacherNpc;
  if (triggeredStage) playPortalSfx();
  return {
    ...nearby, coinsCollectedDelta, triggeredStage, triggeredTeacherNpc,
    triggeredLeaderboard: interact && !triggeredStage &&
      !triggeredTeacherNpc && nearby.nearLeaderboardMonument,
  };
}

export function handleVillageCanvasTap(
  world: VillageWorldState, canvasX: number, canvasY: number, viewWidth: number, viewHeight: number,
): { clickedStage: StageSummary | null; clickedTeacherNpc: boolean; clickedLeaderboard: boolean } {
  syncPortals(world);
  const view = camera(world, viewWidth, viewHeight);
  const x = canvasX + view.x;
  const y = canvasY + view.y;
  const hit = (b: Box, radius: number, above: number) =>
    Math.abs(x - center(b)) <= radius && y >= b.y - above && y <= bottom(b) + 32;
  const clickedStage = world.portals.find(b => hit(b, 104, 92))?.stage ?? null;
  const clickedTeacherNpc = !clickedStage && hit(world.teacherNpc, 70, 82);
  return {
    clickedStage, clickedTeacherNpc,
    clickedLeaderboard: !clickedStage && !clickedTeacherNpc && hit(world.leaderboardMonument, 94, 76),
  };
}
