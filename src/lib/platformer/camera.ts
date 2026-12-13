import { bottom, center, clamp } from './physics';
import type { CommonWorld, StageMonsterNode } from './types';

export function camera(world: CommonWorld, width: number, height: number, foe?: StageMonsterNode) {
  const p = world.player;
  const foot = bottom(p);
  const focus = foe ? (center(p) + center(foe)) / 2 : center(p) - world.cameraLagX;
  const floor = foe ? Math.max(foot, bottom(foe)) : world.groundY;
  const margin = clamp(height * 0.2, 30, 104);
  // In short combat views, fit both actors even when engagement begins mid-jump.
  const span = foe ? floor - Math.min(p.y - 60, foe.y - 102) : 0;
  const zoom = foe ? Math.min(1, (height - 24) / Math.max(1, span),
    width / (Math.abs(center(foe) - center(p)) + 164)) : 1;
  const viewWidth = width / zoom;
  const viewHeight = height / zoom;
  const feetY = foe ? Math.max(viewHeight - margin, span) : viewHeight - margin;
  const top = foe ? floor - feetY :
    clamp(floor - feetY, foot - viewHeight + 20, p.y - 50);
  return {
    x: Math.round(clamp(focus - viewWidth / 2, 0, Math.max(0, world.worldWidth - viewWidth))),
    y: Math.round(top), zoom,
  };
}
