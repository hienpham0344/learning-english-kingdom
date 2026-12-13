import { center, clamp } from './physics';
import type { CommonWorld, StageMonsterNode, StageWorldState } from './types';

interface SmoothCameraState {
  x: number;
  y: number;
  lastTimeSec: number;
  width: number;
  height: number;
}

const camStates = new WeakMap<CommonWorld, SmoothCameraState>();

function isStageWorld(world: CommonWorld): world is StageWorldState {
  return 'bays' in world && Array.isArray((world as StageWorldState).bays);
}

/**
 * Clean 1:1 flat-pastel Mario camera.
 * Keeps zoom strictly at 1 so vector shapes, text, and sprites render razor-sharp
 * and `tapStageCanvasBlock` maps CSS pixels 1:1 with world space.
 */
export function camera(
  world: CommonWorld,
  width: number,
  height: number,
  _foe?: StageMonsterNode,
) {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const p = world.player;
  const playerCenterX = center(p);

  // Place ground ribbon comfortably near the lower ~18% of viewport so:
  // - [?] Answer Blocks (groundY - 172) sit in the crisp mid-lower jump zone
  // - Sky Question Sign (y ~ 68..154) floats in calm open pastel sky above!
  const groundScreenY =
    safeH <= 360
      ? Math.round(safeH * 0.8)
      : clamp(
          Math.round(safeH - clamp(safeH * 0.18, 76, 152)),
          Math.min(376, safeH - 56),
          Math.max(220, safeH - 64),
        );
  const targetY = Math.round(world.groundY - groundScreenY);

  let focusX = playerCenterX + p.facing * 24;

  if (isStageWorld(world) && world.bays.length > 0) {
    const bay = world.bays[clamp(world.activeBayIndex, 0, world.bays.length - 1)];
    if (bay && !bay.completed && playerCenterX >= bay.startX - 180 && playerCenterX <= bay.endX + 40) {
      const bayCenter = (bay.startX + 40 + bay.gateX - 40) / 2;
      if (safeW >= 860) {
        focusX = bayCenter * 0.56 + playerCenterX * 0.44;
      } else {
        focusX = playerCenterX + p.facing * 20;
      }
    }
  }

  let targetX = focusX - safeW / 2;
  // Guarantee player is always comfortably visible inside the viewport
  const minPlayerMargin = Math.min(130, safeW * 0.24);
  const maxPlayerMargin = Math.min(170, safeW * 0.28);
  if (playerCenterX - targetX < minPlayerMargin) {
    targetX = playerCenterX - minPlayerMargin;
  } else if (targetX + safeW - playerCenterX < maxPlayerMargin) {
    targetX = playerCenterX + maxPlayerMargin - safeW;
  }

  targetX = clamp(targetX, 0, Math.max(0, world.worldWidth - safeW));

  const prev = camStates.get(world);
  if (
    !prev ||
    prev.width !== safeW ||
    prev.height !== safeH ||
    Math.abs(targetX - prev.x) > safeW * 0.75
  ) {
    const snapped: SmoothCameraState = {
      x: targetX,
      y: targetY,
      lastTimeSec: world.timeSec,
      width: safeW,
      height: safeH,
    };
    camStates.set(world, snapped);
    return {
      x: Math.round(targetX),
      y: targetY,
      zoom: 1,
      viewW: safeW,
      viewH: safeH,
    };
  }

  const dt = clamp(world.timeSec - prev.lastTimeSec, 0, 0.08);
  prev.lastTimeSec = world.timeSec;
  if (dt > 0) {
    const alpha = 1 - Math.exp(-10 * dt);
    prev.x += (targetX - prev.x) * alpha;
    prev.y += (targetY - prev.y) * alpha;
  }

  return {
    x: Math.round(prev.x),
    y: Math.round(prev.y),
    zoom: 1,
    viewW: safeW,
    viewH: safeH,
  };
}
