import { bottom, center, clamp } from './physics';
import type { CommonWorld, StageMonsterNode } from './types';

interface SmoothCameraState {
  x: number;
  y: number;
  zoom: number;
  lastTimeSec: number;
  width: number;
  height: number;
}

const camStates = new WeakMap<CommonWorld, SmoothCameraState>();

export function camera(
  world: CommonWorld,
  width: number,
  height: number,
  foe?: StageMonsterNode,
) {
  const p = world.player;
  const foot = bottom(p);
  const focus = foe ? (center(p) + center(foe)) / 2 : center(p) - world.cameraLagX;
  const floor = foe ? Math.max(foot, bottom(foe)) : world.groundY;

  let targetZoom = 1;
  let targetTop = 0;

  if (foe) {
    // Full-screen 100dvh combat floats the parchment scroll over the lower ~42% of the viewport,
    // so frame the Knight vs Monster duel cleanly inside the upper ~54% of the canvas.
    const fullScreenCombat = height >= 540;
    const arenaHeight = fullScreenCombat ? height * 0.55 : height;

    const playerTop = foot - 110;
    const foeTop = bottom(foe) - (foe.isBoss ? 186 : 144);
    const highestY = Math.min(playerTop, foeTop, p.y - 60, foe.y - 104);
    const span = Math.max(120, floor - highestY);

    const horizDist = Math.abs(center(foe) - center(p)) + 210;
    const vertZoomCap = (arenaHeight - 28) / Math.max(1, span);
    const horizZoomCap = (width * 0.9) / Math.max(180, horizDist);

    // Gentle 1.18x cinematic duel zoom when space allows, zooming out smoothly for high jumps
    targetZoom = clamp(Math.min(1.18, vertZoomCap, horizZoomCap), 0.45, 1.18);

    const viewHeight = height / targetZoom;
    const arenaViewH = arenaHeight / targetZoom;
    if (fullScreenCombat) {
      // Center the duel span cleanly inside the upper ~54% arena window
      const bottomPad = clamp((arenaViewH - span) * 0.36, 18, 68);
      targetTop = floor - (arenaViewH - bottomPad);
    } else {
      const margin = clamp(height * 0.16, 20, 72) / targetZoom;
      const feetY = Math.max(viewHeight - margin, span + 14 / targetZoom);
      targetTop = floor - feetY;
    }
    // Never clip airborne heads or overhead boss plates above top of screen
    targetTop = Math.min(targetTop, highestY - 14 / targetZoom);
  } else {
    const margin = clamp(height * 0.21, 32, 136);
    const viewHeight = height;
    const feetY = viewHeight - margin;
    targetTop = clamp(floor - feetY, foot - viewHeight + 24, p.y - 64);
  }

  const targetViewW = width / targetZoom;
  const targetX = clamp(
    focus - targetViewW / 2,
    0,
    Math.max(0, world.worldWidth - targetViewW),
  );

  const prev = camStates.get(world);
  if (
    !prev ||
    prev.width !== width ||
    prev.height !== height ||
    Math.abs(targetX - prev.x) > width * 0.72
  ) {
    const snapped: SmoothCameraState = {
      x: targetX,
      y: targetTop,
      zoom: targetZoom,
      lastTimeSec: world.timeSec,
      width,
      height,
    };
    camStates.set(world, snapped);
    return { x: Math.round(snapped.x), y: Math.round(snapped.y), zoom: snapped.zoom };
  }

  const dt = world.timeSec - prev.lastTimeSec;
  if (Math.abs(dt) <= 1e-6) {
    // Same-frame query (e.g. handleVillageCanvasTap): if no duel transition occurred, keep exact coords
    if (Math.abs(targetZoom - prev.zoom) < 0.001 && !foe) {
      prev.x = targetX;
      prev.y = targetTop;
      return { x: Math.round(prev.x), y: Math.round(prev.y), zoom: prev.zoom };
    }
  }

  const stepDt = dt > 0 ? clamp(dt, 0.001, 0.1) : 0.032;
  const blend = 1 - Math.exp(-stepDt * 8.5);
  const nextZoom = prev.zoom + (targetZoom - prev.zoom) * blend;
  const nextViewW = width / nextZoom;
  const clampedTargetX = clamp(
    focus - nextViewW / 2,
    0,
    Math.max(0, world.worldWidth - nextViewW),
  );
  const nextX = foe ? prev.x + (clampedTargetX - prev.x) * blend : clampedTargetX;
  const nextY = prev.y + (targetTop - prev.y) * blend;

  prev.x = nextX;
  prev.y = nextY;
  prev.zoom = nextZoom;
  prev.lastTimeSec = world.timeSec;

  return {
    x: Math.round(nextX),
    y: Math.round(nextY),
    zoom: nextZoom,
  };
}
