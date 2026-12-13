import { playCoinSfx, playDoubleJumpSfx, playJumpSfx } from './sfx';
import type { Box, CommonWorld, Platform, PlatformerInput } from './types';

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const center = (b: Box) => b.x + b.width / 2;
export const bottom = (b: Box) => b.y + b.height;
const overlapsX = (a: Box, b: Box) => a.x < b.x + b.width && a.x + a.width > b.x;
const rainbow = ['#ff719b', '#ffe267', '#82ffb0', '#58edff', '#c195ff'];

export function baseWorld(playerAvatarId: string, playerName: string, spawnX: number,
  worldWidth: number): CommonWorld {
  const groundY = 400;
  return {
    playerAvatarId, playerName, spawnX, groundY, worldWidth, cameraLagX: 0, timeSec: 0,
    player: {
      x: spawnX, y: groundY - 44, width: 30, height: 44, vx: 0, vy: 0, facing: 1,
      grounded: true, standingOn: null, lastSafeX: spawnX, coyoteTime: 0.12,
      jumpsRemaining: 2, maxJumps: 2, attackTimer: 0, hurtTimer: 0,
    },
    platforms: [], coins: [], mushrooms: [], particles: [], floatingTexts: [],
  };
}

export function platform(w: CommonWorld, x: number, width: number, elevation = 0,
  dx = 0, dy = 0): Platform {
  const y = w.groundY - elevation;
  const tile = {
    x, y, width, height: elevation ? 18 : 300, oneWay: elevation > 0,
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
    const rise = Math.sin(Math.PI * i / Math.max(1, count - 1)) * 35;
    w.coins.push({ x: x + i * 34, y: w.groundY - elevation - rise, collected: false });
  }
}

export function burst(w: CommonWorld, x: number, y: number, count: number,
  colors = rainbow, kind: 'spark' | 'prize' | 'wing' = 'spark'): void {
  for (let i = 0; i < count; i++) {
    const angle = i * Math.PI * 2 / count;
    const speed = 68 + (i * 31) % 95;
    w.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 90,
      color: colors[i % colors.length], life: 0.45 + (i % 4) * 0.09,
      kind: kind === 'prize' ? (i % 2 ? 'star' : 'coin') : kind,
    });
  }
}

function animate(w: CommonWorld, dt: number): void {
  w.timeSec += dt;
  const p = w.player;
  p.attackTimer = Math.max(0, p.attackTimer - dt);
  p.hurtTimer = Math.max(0, p.hurtTimer - dt);
  for (const m of w.mushrooms) m.bounceTimer = Math.max(0, m.bounceTimer - dt);
  for (const s of w.particles) {
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 370 * dt;
  }
  for (const t of w.floatingTexts) {
    t.life -= dt;
    t.y -= 35 * dt;
  }
  if (w.particles.length) w.particles = w.particles.filter(s => s.life > 0);
  if (w.floatingTexts.length) w.floatingTexts = w.floatingTexts.filter(t => t.life > 0);
}

function rescue(w: CommonWorld): void {
  const p = w.player;
  p.x = p.lastSafeX;
  p.y = w.groundY - p.height - 2;
  p.vy = -680;
  p.vx = 0;
  p.standingOn = null;
  p.grounded = false;
  p.coyoteTime = 0;
  p.jumpsRemaining = 1;
  burst(w, center(p), bottom(p), 18, rainbow, 'wing');
  playDoubleJumpSfx();
}

function move(w: CommonWorld, input: PlatformerInput, dt: number, limit: number, locked: boolean) {
  const p = w.player;
  const direction = locked ? 0 : Number(input.right) - Number(input.left);
  const accel = (p.grounded ? 2600 : 1900) * dt;
  p.vx = locked ? 0 : p.vx + clamp(direction * 270 - p.vx, -accel, accel);
  if (direction) p.facing = direction > 0 ? 1 : -1;

  if (!locked && input.jumpJustPressed && p.jumpsRemaining > 0) {
    const air = !p.grounded && p.coyoteTime <= 0;
    p.jumpsRemaining--;
    p.coyoteTime = 0;
    p.grounded = false;
    p.standingOn = null;
    p.vy = -520;
    burst(w, center(p), bottom(p), air ? 12 : 6, air ? rainbow : ['#fff7be', '#ffffff']);
    if (air) playDoubleJumpSfx();
    else playJumpSfx();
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
  p.x = clamp(p.x, 0, limit - p.width);
  if (p.x + p.width >= limit && p.vx > 0) p.vx = 0;

  const prevBottom = bottom(p);
  const prevTop = p.y;
  p.vy = Math.min(780, p.vy + 1350 * dt);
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
    p.coyoteTime = 0.12;
    p.jumpsRemaining = p.maxJumps;
    const tile = p.standingOn!;
    if (!tile.oneWay) {
      p.lastSafeX = clamp(p.x, tile.x + 4, tile.x + tile.width - p.width - 4);
    }
  } else {
    p.coyoteTime = Math.max(0, p.coyoteTime - dt);
    if (!p.coyoteTime) p.jumpsRemaining = Math.min(p.jumpsRemaining, p.maxJumps - 1);
  }

  for (const m of w.mushrooms) {
    if (m.bounceTimer || p.vy < 0 || !overlapsX(p, m) || bottom(p) < m.y || p.y >= bottom(m)) continue;
    p.y = m.y - p.height;
    p.vy = -620;
    p.jumpsRemaining = 1;
    p.coyoteTime = 0;
    p.grounded = false;
    p.standingOn = null;
    m.bounceTimer = 0.26;
    burst(w, center(m), m.y, 10);
    playJumpSfx();
    break;
  }
}

// Moving ledges carry their rider before input. Landing tests use the previous
// platform top so a rising ledge can catch a descending player.
export function stepPhysics(w: CommonWorld, input: PlatformerInput, dt: number,
  limit = w.worldWidth, locked = false): number {
  animate(w, dt);
  const p = w.player;
  const startX = p.x;
  const ride = p.standingOn;
  if (p.grounded && ride?.motion && overlapsX(p, ride) && Math.abs(bottom(p) - ride.y) < 1) {
    const phase = Math.sin(w.timeSec * 1.8);
    if (!locked) p.x += ride.motion.x + ride.motion.dx * phase - ride.x;
    // A descending platform can move faster than gravity on the first frame.
    p.vy = Math.max(0, (ride.motion.y + ride.motion.dy * phase - ride.y) / (dt || 1));
  }
  if (p.y > w.groundY + 180) rescue(w);
  else {
    move(w, input, dt, limit, locked);
    if (p.y > w.groundY + 180) rescue(w);
  }
  p.x = clamp(p.x, 0, limit - p.width);
  // Ease lateral motion once per simulation tick. Drawing and taps stay pure.
  const dx = p.x - startX;
  w.cameraLagX = locked || Math.abs(dx) > 32 ? 0 : (w.cameraLagX + dx) * Math.exp(-14 * dt);
  let count = 0;
  for (const c of w.coins) {
    if (c.collected || Math.abs(c.x - center(p)) > p.width / 2 + 9 ||
      c.y < p.y - 9 || c.y > bottom(p) + 9) continue;
    c.collected = true;
    count++;
    burst(w, c.x, c.y, 5, ['#ffba32', '#ffffbf']);
  }
  if (count) playCoinSfx();
  return count;
}

export const timestep = (dt: number) => clamp(dt || 0, 0, 0.05);
