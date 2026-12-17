import { playCoinSfx, playDoubleJumpSfx, playJumpSfx } from './sfx';
import type { Box, CommonWorld, Platform, PlatformerInput, Player, PopCoin, Pose } from './types';

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const center = (b: Box) => b.x + b.width / 2;
export const bottom = (b: Box) => b.y + b.height;
const overlapsX = (a: Box, b: Box) => a.x < b.x + b.width && a.x + a.width > b.x;
const starPalette = ['#fbbf24', '#fde047', '#34d399', '#38bdf8'];

export const RUN_SPEED = 290;
export const JUMP_VELOCITY = -560;
export const GRAVITY = 1350;

export function baseWorld(
  playerAvatarId: string,
  playerName: string,
  spawnX: number,
  worldWidth: number,
): CommonWorld {
  const groundY = 420;
  const playerHeight = 64;
  return {
    playerAvatarId,
    playerName,
    spawnX,
    groundY,
    worldWidth,
    cameraLagX: 0,
    timeSec: 0,
    player: {
      x: spawnX,
      y: groundY - playerHeight,
      width: 34,
      height: playerHeight,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: true,
      standingOn: null,
      lastSafeX: spawnX,
      coyoteTime: 0.12,
      jumpsRemaining: 2,
      maxJumps: 2,
      manualJumpActive: false,
      jumpBufferTimer: 0,
      invincibleTimer: 0,
      autoStompBayIndex: null,
      mushroomBounceTimer: 0,
      attackTimer: 0,
      hurtTimer: 0,
      landSquashTimer: 0,
      skidTimer: 0,
      skidFacing: 1,
      walkPhase: 0,
      animState: 'idle',
      animFrame: 0,
    },
    platforms: [],
    coins: [],
    mushrooms: [],
    particles: [],
    floatingTexts: [],
  };
}

export function platform(
  w: CommonWorld,
  x: number,
  width: number,
  elevation = 0,
  dx = 0,
  dy = 0,
): Platform {
  const y = w.groundY - elevation;
  const tile: Platform = {
    x,
    y,
    width,
    height: elevation ? 18 : 320,
    oneWay: elevation > 0,
    motion: dx || dy ? { x, y, dx, dy } : undefined,
  };
  w.platforms.push(tile);
  return tile;
}

export function mushroom(w: CommonWorld, x: number, elevation = 0): void {
  w.mushrooms.push({ x, y: w.groundY - 26 - elevation, width: 44, height: 26, bounceTimer: 0 });
}

export function coinArc(w: CommonWorld, x: number, elevation: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const rise = count > 1 ? Math.sin((Math.PI * i) / (count - 1)) * 18 : 0;
    w.coins.push({ x: x + i * 38, y: w.groundY - elevation - rise, collected: false });
  }
}

export function burst(
  w: CommonWorld,
  x: number,
  y: number,
  count: number,
  colors = starPalette,
  kind: 'spark' | 'prize' | 'wing' | 'star' = 'spark',
): void {
  for (let i = 0; i < count; i++) {
    const angle = (i * Math.PI * 2) / Math.max(1, count);
    const speed = 72 + ((i * 31) % 96);
    w.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 86,
      color: colors[i % colors.length],
      life: 0.42 + (i % 4) * 0.08,
      kind: kind === 'prize' ? (i % 2 ? 'star' : 'coin') : kind,
    });
  }
}

export function dust(w: CommonWorld, x: number, foot: number, direction = 0, count = 3) {
  for (const side of direction ? [direction] : [-1, 1]) {
    for (let i = 0; i < count; i++) {
      w.particles.push({
        x: x + side * (7 + i * 3), y: foot - 2,
        vx: side * (38 + i * 22), vy: -26 - (i % 3) * 12,
        color: i % 2 ? '#fff9d9' : '#f6d69a',
        life: 0.25, kind: 'spark', shape: 'dust',
      });
    }
  }
}

// The same stepped arc drives the sprite, its label, shadow and patrol puffs.
export function monsterHop(time: number, active = true) {
  const tick = active ? Math.floor(time * 16) % 14 : 0;
  const lift = [0, 0, 0, 4, 9, 12, 13, 12, 9, 4, 0, 0, 0, 0][tick];
  const squash = [0, 3, 6, -6, -3, 0, 1, 0, -2, -4, 7, 4, 1, 0][tick];
  return { lift, squash };
}

export function playerPose(p: Player): Pose {
  if (p.hurtTimer > 0) return 'hurt';
  if (p.attackTimer > 0) return 'attack';
  if (!p.grounded) return p.vy < -40 ? 'jump' : p.vy > 40 ? 'fall' : 'apex';
  if (p.landSquashTimer) return 'land';
  if (p.skidTimer) return 'skid';
  return Math.abs(p.vx) > 15 ? 'run' : 'idle';
}

export function syncPlayerPose(w: CommonWorld) {
  const p = w.player;
  p.animState = playerPose(p);
  p.animFrame = p.animState === 'run' ? Math.floor(p.walkPhase ?? 0)
    : p.animState === 'idle' ? Math.floor(w.timeSec * 3) % 4 : 0;
}

function updateFootwork(w: CommonWorld, wasGrounded: boolean, distance: number) {
  const p = w.player;
  if (!p.grounded) {
    p.landSquashTimer = p.skidTimer = 0;
  } else if (!wasGrounded) {
    p.landSquashTimer = 0.1;
    dust(w, center(p), bottom(p));
  }
  if (playerPose(p) === 'run') {
    const phase = p.walkPhase ?? 0;
    // One contact every three frames, driven by distance along the floor.
    const next = phase + distance / 18;
    if (Math.floor(phase / 3) !== Math.floor(next / 3)) dust(w, center(p), bottom(p), -p.facing, 2);
    p.walkPhase = next % 6;
  } else p.walkPhase = 0;
  syncPlayerPose(w);
}

type PhysicsWorld = CommonWorld & { popCoins?: PopCoin[] };

export function popCoin(w: PhysicsWorld, x: number, y: number): void {
  w.popCoins?.push({ x, y, vy: -170, life: 0.42, maxLife: 0.42 });
}

function animate(w: PhysicsWorld, dt: number): void {
  w.timeSec += dt;
  const p = w.player;
  p.landSquashTimer = Math.max(0, (p.landSquashTimer ?? 0) - dt);
  p.skidTimer = Math.max(0, (p.skidTimer ?? 0) - dt);
  p.attackTimer = Math.max(0, p.attackTimer - dt);
  p.hurtTimer = Math.max(0, p.hurtTimer - dt);
  p.jumpBufferTimer = Math.max(0, (p.jumpBufferTimer ?? 0) - dt);
  p.invincibleTimer = Math.max(0, (p.invincibleTimer ?? 0) - dt);
  p.mushroomBounceTimer = Math.max(0, (p.mushroomBounceTimer ?? 0) - dt);
  if (w.popCoins?.length) {
    for (const coin of w.popCoins) {
      coin.y += coin.vy * dt;
      coin.vy += 460 * dt;
      coin.life -= dt;
    }
    w.popCoins = w.popCoins.filter((coin) => coin.life > 0);
  }
  for (const m of w.mushrooms) m.bounceTimer = Math.max(0, m.bounceTimer - dt);
  for (const s of w.particles) {
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += (s.shape === 'dust' ? 140 : 360) * dt;
  }
  for (const t of w.floatingTexts) {
    t.life -= dt;
    t.y -= 34 * dt;
  }
  if (w.particles.length) w.particles = w.particles.filter((s) => s.life > 0);
  if (w.floatingTexts.length) w.floatingTexts = w.floatingTexts.filter((t) => t.life > 0);
}

function rescue(w: CommonWorld): void {
  const p = w.player;
  p.x = p.lastSafeX;
  p.y = w.groundY - p.height - 2;
  p.vy = -620;
  p.mushroomBounceTimer = 0.28;
  p.vx = 0;
  p.standingOn = null;
  p.grounded = false;
  p.coyoteTime = 0;
  p.jumpsRemaining = 1;
  p.manualJumpActive = false;
  burst(w, center(p), bottom(p), 12, starPalette, 'wing');
  playDoubleJumpSfx();
}

function jump(w: CommonWorld, manual = true) {
  const p = w.player;
  const air = !p.grounded && p.coyoteTime <= 0;
  p.manualJumpActive = manual;
  p.jumpsRemaining = Math.max(0, p.jumpsRemaining - 1);
  p.jumpBufferTimer = p.mushroomBounceTimer = p.coyoteTime = 0;
  p.grounded = false;
  p.standingOn = null;
  p.vy = JUMP_VELOCITY;
  dust(w, center(p), bottom(p), 0, air ? 2 : 3);
  if (air) {
    burst(w, center(p), bottom(p), 8, starPalette, 'star');
    playDoubleJumpSfx();
  } else playJumpSfx();
}

function move(w: CommonWorld, input: PlatformerInput, dt: number, maxPlayerX: number, locked: boolean) {
  const p = w.player;
  const direction = locked ? 0 : Number(Boolean(input.right)) - Number(Boolean(input.left));
  if (p.grounded && direction * p.vx < -90 && !p.skidTimer && !input.jumpJustPressed) {
    p.skidTimer = 0.11;
    p.skidFacing = p.vx > 0 ? 1 : -1;
    dust(w, center(p), bottom(p), p.skidFacing, 4);
  }
  const rate = direction === 0 ? (p.grounded ? 3900 : 2100) : p.grounded ? 3200 : 2400;
  const maxStep = rate * dt;
  p.vx = locked ? 0 : p.vx + clamp(direction * RUN_SPEED - p.vx, -maxStep, maxStep);
  if (direction) p.facing = direction > 0 ? 1 : -1;

  if (!locked && input.jumpJustPressed) {
    if (p.grounded || p.coyoteTime > 0 || p.jumpsRemaining > 0) jump(w, !input.guidedJump);
    else if (!input.guidedJump) p.jumpBufferTimer = 0.18;
  } else if (!locked && !p.grounded && !input.jumpHeld && !p.mushroomBounceTimer && p.vy < -260) {
    p.vy += (-260 - p.vy) * Math.min(1, 22 * dt);
  }

  const oldX = p.x;
  p.x += p.vx * dt;
  for (const tile of w.platforms) {
    if (tile.oneWay || bottom(p) <= tile.y || p.y >= bottom(tile) || !overlapsX(p, tile)) continue;
    if (oldX + p.width <= tile.x) p.x = tile.x - p.width;
    else if (oldX >= tile.x + tile.width) p.x = tile.x + tile.width;
    else continue;
    p.vx = 0;
  }
  p.x = clamp(p.x, 0, Math.max(0, maxPlayerX));
  if (p.x >= maxPlayerX && p.vx > 0) p.vx = 0;

  const prevBottom = bottom(p);
  const prevTop = p.y;
  p.vy = Math.min(780, p.vy + GRAVITY * dt);
  p.y += p.vy * dt;
  p.standingOn = null;
  for (const tile of w.platforms) {
    const oldY = tile.y;
    if (tile.motion) {
      const { x, y, dx, dy } = tile.motion;
      const phase = Math.sin(w.timeSec * 1.8);
      tile.x = x + dx * phase;
      tile.y = y + dy * phase;
    }
    if (!overlapsX(p, tile)) continue;
    if (p.vy >= 0 && prevBottom <= oldY + 0.5 && bottom(p) >= tile.y) {
      p.y = tile.y - p.height;
      p.vy = 0;
      p.standingOn = tile;
    } else if (!tile.oneWay && p.vy < 0 && prevTop >= oldY + tile.height && p.y <= bottom(tile)) {
      p.y = bottom(tile);
      p.vy = 0;
    }
  }
  p.grounded = !!p.standingOn;
  if (p.grounded) {
    p.manualJumpActive = false;
    p.coyoteTime = 0.12;
    p.jumpsRemaining = p.maxJumps;
    const tile = p.standingOn!;
    if (!tile.oneWay) {
      p.lastSafeX = clamp(p.x, tile.x + 4, Math.max(tile.x + 4, tile.x + tile.width - p.width - 4));
    }
    if (!locked && p.jumpBufferTimer) jump(w, true);
  } else {
    p.coyoteTime = Math.max(0, p.coyoteTime - dt);
    if (!p.coyoteTime) p.jumpsRemaining = Math.min(p.jumpsRemaining, p.maxJumps - 1);
  }

  for (const m of w.mushrooms) {
    if (m.bounceTimer || p.vy < 0 || !overlapsX(p, m) || bottom(p) < m.y || p.y >= bottom(m)) continue;
    p.y = m.y - p.height;
    p.vy = -620;
    p.mushroomBounceTimer = 0.28;
    p.jumpsRemaining = 1;
    p.manualJumpActive = false;
    p.coyoteTime = 0;
    p.grounded = false;
    p.standingOn = null;
    m.bounceTimer = 0.26;
    burst(w, center(m), m.y, 8);
    playJumpSfx();
    break;
  }
}

export function stepPhysics(
  w: PhysicsWorld,
  input: PlatformerInput,
  dt: number,
  maxPlayerX = w.worldWidth - w.player.width,
  locked = false,
): number {
  animate(w, dt);
  const p = w.player;
  const startX = p.x;
  const wasGrounded = p.grounded;
  const ride = p.standingOn;
  if (p.grounded && ride?.motion && overlapsX(p, ride) && Math.abs(bottom(p) - ride.y) < 1) {
    const phase = Math.sin(w.timeSec * 1.8);
    if (!locked) p.x += ride.motion.x + ride.motion.dx * phase - ride.x;
    p.vy = Math.max(0, (ride.motion.y + ride.motion.dy * phase - ride.y) / (dt || 1));
  }
  // Stage worlds apply their own pit penalty and checkpoint respawn.
  const rescueEnabled = !('bays' in w);
  if (rescueEnabled && p.y > w.groundY + 180) rescue(w);
  else {
    move(w, input, dt, maxPlayerX, locked);
    if (rescueEnabled && p.y > w.groundY + 180) rescue(w);
  }
  p.x = clamp(p.x, 0, Math.max(0, maxPlayerX));
  const dx = p.x - startX;
  updateFootwork(w, wasGrounded, Math.min(Math.abs(dx), Math.abs(p.vx) * dt));
  w.cameraLagX = locked || Math.abs(dx) > 32 ? 0 : (w.cameraLagX + dx) * Math.exp(-14 * dt);

  let count = 0;
  for (const c of w.coins) {
    if (
      c.collected ||
      Math.abs(c.x - center(p)) > p.width / 2 + 14 ||
      c.y < p.y - 12 ||
      c.y > bottom(p) + 12
    ) {
      continue;
    }
    c.collected = true;
    popCoin(w, c.x, c.y);
    count++;
    burst(w, c.x, c.y, 5, ['#fbbf24', '#fef08a'], 'star');
  }
  if (count) playCoinSfx();
  return count;
}

export const timestep = (dt: number) => clamp(dt || 0, 0, 0.05);
