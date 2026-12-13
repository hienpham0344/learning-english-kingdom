import { camera } from './camera';
import { bottom, center, clamp } from './physics';
import { knight, monster, monsterVisualHeight, type Pose } from './pixel-sprites';
import { coin, prop, worldProp } from './props';
import { banner, foregroundDepth, magic, rect, scenery, sparkle, terrain } from './scenery';
import type { CanvasContext as Ctx } from './sprite-cache';
import { stageTheme } from './stage-world';
import type { BiomeThemeId, Box, CommonWorld, Monster, StageWorldState, VillageWorldState } from './types';
import { proximity, syncPortals } from './village-world';
import { getActorImage, getMonsterImage, preloadWorldAssets } from './world-assets';

const ink = '#1a1008';
const pillBg = 'rgba(26, 16, 9, 0.82)';
const pillRim = 'rgba(218, 165, 75, 0.52)';
const gold = '#fbbf24';
const ivory = '#fff7e6';

const SHORT_STAGE_LABELS: Record<string, string> = {
  'unit-1-my-new-school': 'Unit 1',
  'unit-2-my-house': 'Unit 2',
  'unit-3-my-friends': 'Unit 3',
  'boss-present-simple': 'Hiện Tại Đơn',
  'boss-present-continuous': 'Tiếp Diễn',
  'royal-arena-boss': 'Đấu Trường',
};

function shortPortalLabel(stage: VillageWorldState['portals'][number]['stage']): string {
  const mapped = SHORT_STAGE_LABELS[stage.slug] ?? SHORT_STAGE_LABELS[stage.id];
  if (mapped) return mapped;
  if (stage.title.length <= 16) return stage.title;
  const prefix = stage.title.split(/[:—–-]/)[0]?.trim();
  if (prefix && prefix.length >= 2 && prefix.length <= 16) return prefix;
  return stage.title.slice(0, 15).trimEnd() + '…';
}

function plate(c: Ctx, x: number, y: number, text: string, max: number, color = ivory, size = 11) {
  c.font = '600 ' + size + 'px system-ui, sans-serif';
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  const length = c.measureText?.(text)?.width ?? text.length * size * 0.62;
  const width = Math.min(max, Math.ceil(length) + 14);
  const height = size + 8;
  const left = Math.round(x - width / 2);
  const top = Math.round(y - height / 2);
  rect(c, pillRim, left + 1, top - 1, width - 2, height + 2);
  rect(c, pillBg, left + 2, top, width - 4, height);
  rect(c, pillBg, left, top + 2, width, height - 4);
  c.fillStyle = color;
  c.fillText(text, Math.round(x), Math.round(y), width - 10);
}

function oval(c: Ctx, x: number, y: number, rx: number, ry: number, color: string, unit = 3) {
  if (rx <= 1 || ry <= 0.5) return;
  for (let i = -ry; i < ry; i += unit) {
    const half = Math.round((rx * Math.sqrt(Math.max(0, 1 - (i / ry) ** 2))) / 2) * 2;
    if (half > 0) rect(c, color, x - half, y + i, half * 2, unit);
  }
}

/**
 * Finds the nearest platform surface directly beneath `x` and renders a soft dark elliptical
 * contact drop-shadow that shrinks and fades naturally as the actor jumps into the air.
 */
function contactShadow(c: Ctx, w: CommonWorld | null, x: number, actorFootY: number, baseRx: number, baseRy = 6) {
  let surfaceY = w ? w.groundY : actorFootY;
  if (w) {
    let best = Number.POSITIVE_INFINITY;
    for (const plat of w.platforms) {
      if (x >= plat.x - 10 && x <= plat.x + plat.width + 10 && plat.y >= actorFootY - 5) {
        if (plat.y < best) best = plat.y;
      }
    }
    if (Number.isFinite(best)) surfaceY = best;
  }
  const airHeight = Math.max(0, surfaceY - actorFootY);
  if (airHeight > 260) return;
  const scale = clamp(1 - airHeight / 230, 0.30, 1);
  const rx = Math.round(baseRx * scale);
  const ry = Math.max(2, Math.round(baseRy * scale));

  c.save();
  c.globalAlpha = 0.24 * scale;
  oval(c, x, surfaceY, rx + 5, ry + 2, 'rgba(12, 8, 4, 1)', 2);
  c.globalAlpha = 0.45 * scale;
  oval(c, x, surfaceY, rx, ry, 'rgba(12, 8, 4, 1)', 2);
  c.restore();
}

/**
 * Layered fiery golden-crimson crescent sword-slash arcs + flying hit sparks.
 */
function slash(c: Ctx, x: number, y: number, _avatar: string, progress: number, facing: number) {
  const arcColors = ['#dc2626', '#f97316', '#facc15', '#fff9db'];
  const fade = Math.min(1, (1 - progress) * 3.1);
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.scale(facing, 1);

  for (let layer = 0; layer < 4; layer++) {
    c.globalAlpha = (layer === 0 ? 0.52 : layer === 3 ? 0.95 : 0.85) * fade;
    for (let i = 0; i < 42; i++) {
      const a = i / 41;
      const angle = -1.45 + a * 2.75 + (progress - 0.5) * 1.65;
      const r = 56 + layer * 5;
      const thickness = 3 + Math.round(Math.sin(a * Math.PI) * (15 - layer * 3.4));
      rect(
        c,
        arcColors[layer],
        12 + Math.cos(angle) * r,
        Math.sin(angle) * r * 0.78,
        thickness,
        thickness,
      );
    }
  }

  // Flying golden-crimson hit sparks bursting from the crescent edge
  c.globalAlpha = fade;
  for (let s = 0; s < 6; s++) {
    const sparkAngle = -0.9 + s * 0.36 + progress * 0.7;
    const dist = 66 + progress * 34 + (s % 2) * 10;
    const sx = 14 + Math.cos(sparkAngle) * dist;
    const sy = Math.sin(sparkAngle) * dist * 0.76;
    sparkle(c, sx, sy, s % 2 ? '#fff4b8' : '#ff6b35', 2);
  }
  c.restore();
}

function hero(c: Ctx, w: CommonWorld, showName = true) {
  const p = w.player;
  const pose: Pose = p.attackTimer ? 'attack' : p.hurtTimer ? 'hurt' :
    !p.grounded ? (p.vy < 0 ? 'jump' : 'fall') : Math.abs(p.vx) > 5 ? 'run' : 'idle';
  const progress = 1 - p.attackTimer / 0.32;
  const x = center(p) + p.facing * (Math.sin(progress * Math.PI) * 32 - p.hurtTimer * 24);
  const foot = bottom(p);

  contactShadow(c, w, x, foot, 26, 6);
  knight(
    c,
    w.playerAvatarId,
    x,
    foot,
    w.timeSec,
    pose,
    p.facing,
    Math.ceil(p.hurtTimer * 20) % 2 === 0 && !!p.hurtTimer,
  );
  if (p.attackTimer) slash(c, x, foot - 42, w.playerAvatarId, progress, p.facing);

  const hasPng = !!getActorImage(w.playerAvatarId, false);
  const nameOffset = hasPng ? 96 : 76;
  if (showName && w.playerName && !p.hurtTimer) {
    plate(c, center(p), foot - nameOffset, w.playerName, 122, ivory, 11);
  }
}

function effects(c: Ctx, w: CommonWorld, top: number) {
  for (const s of w.particles) {
    c.globalAlpha = Math.min(1, s.life * 5);
    if (s.kind === 'coin') coin(c, s.x, s.y, w.timeSec, 16);
    else if (s.kind === 'star') prop(c, 'star', s.x, s.y, 24);
    else if (s.kind === 'wing') {
      for (let i = 0; i < 3; i++) rect(c, s.color, s.x + i * Math.sign(s.vx) * 3, s.y - i * 3, 4, 8 - i);
    } else sparkle(c, s.x, s.y, s.color, s.life > 0.3 ? 2 : 1);
  }
  for (const f of w.floatingTexts) {
    c.globalAlpha = Math.min(1, f.life * 4);
    plate(c, f.x, Math.max(top + 17, f.y), f.text, 156, f.color, 13);
  }
  c.globalAlpha = 1;
}

function environment(c: Ctx, w: CommonWorld, theme: BiomeThemeId, width: number, height: number, foe?: Monster) {
  preloadWorldAssets();
  const view = camera(w, width, height, foe);
  const left = view.x;
  const right = left + width / view.zoom;
  const floor = view.y + height / view.zoom;
  const visible = (x: number, margin = 48) => x > left - margin && x < right + margin;

  c.save();
  c.scale(view.zoom, view.zoom);
  scenery(c, theme, w.timeSec, left, w.groundY - view.y, width / view.zoom, height / view.zoom);
  c.translate(-left, -view.y);

  // Foreground-plane (1.00x) scenic oak trees tucked behind platforms & actors
  if (theme === 'school_meadow' || theme === 'crystal_forest') {
    for (let tx = 360; tx < w.worldWidth - 240; tx += 620) {
      if (visible(tx, 160)) {
        contactShadow(c, null, tx, w.groundY + 2, 54, 9);
        worldProp(c, 'oak-tree', tx, w.groundY + 4, 240, (tx / 620) % 2 === 1);
      }
    }
  }

  for (const tile of w.platforms) {
    if (tile.x + tile.width >= left && tile.x <= right) terrain(c, theme, tile, left, right, floor);
  }
  for (const m of w.mushrooms) {
    if (!visible(m.x)) continue;
    contactShadow(c, w, center(m), bottom(m), 18, 4);
    c.save();
    c.translate(Math.round(center(m)), bottom(m));
    c.scale(1 + m.bounceTimer, 1 - m.bounceTimer * 1.6);
    prop(c, 'mushroom', 0, 0, 40);
    c.restore();
  }
  for (const item of w.coins) {
    if (!item.collected && visible(item.x)) {
      coin(c, item.x, item.y + 3 * Math.sin(w.timeSec * 4 + item.x), w.timeSec + item.x);
    }
  }
  return { visible, top: view.y, cameraX: left };
}

function drawMagicGroundPool(c: Ctx, x: number, groundY: number, color: string, rx: number, alpha: number) {
  if (typeof c.createRadialGradient === 'function') {
    c.save();
    c.translate(Math.round(x), Math.round(groundY));
    c.scale(1, 0.24);
    const grad = c.createRadialGradient(0, 0, 6, 0, 0, rx);
    grad.addColorStop(0, color);
    grad.addColorStop(0.55, 'rgba(255, 226, 130, 0.35)');
    grad.addColorStop(1, 'rgba(106, 234, 255, 0)');
    c.globalAlpha = alpha;
    c.fillStyle = grad;
    c.fillRect(-rx, -rx, rx * 2, rx * 2);
    c.restore();
  } else {
    c.save();
    c.globalAlpha = alpha * 0.45;
    oval(c, x, groundY, rx * 0.75, 7, color, 2);
    c.restore();
  }
}

function portal(c: Ctx, b: VillageWorldState['portals'][number], time: number, near: boolean) {
  const { stage } = b;
  const x = center(b);
  const foot = bottom(b);
  const y = foot - 58;
  const color = magic(stageTheme(stage));
  const pulse = 0.55 + 0.2 * Math.sin(time * 3.8);

  // Soft radial cyan-gold magic light pool on the grass beneath the portal arch
  drawMagicGroundPool(c, x, foot + 1, stage.isRoyalArena ? '#ffd744' : '#6aeaff', near ? 86 : 70, near ? 0.65 : 0.45);
  contactShadow(c, null, x, foot + 2, 54, 7);

  const drewArch = worldProp(c, 'portal-arch', x, foot + 3, 152);
  if (!drewArch) {
    c.globalAlpha = 0.3 + 0.08 * Math.sin(time * 4);
    oval(c, x, foot - 48, 45, 54, color);
    c.globalAlpha = 1;
    oval(c, x, foot - 48, 37, 49, '#fff9c9');
    oval(c, x, foot - 48, 33, 45, color);
    oval(c, x, foot - 48, 27, 41, '#261e47');
  }

  // Swirling magic rune motes & sparkles around the portal vortex
  c.save();
  for (let i = 0; i < 24; i++) {
    const phase = (i / 24 + time * 0.38) % 1;
    const angle = phase * Math.PI * 4.5 - time * 2.4;
    const rx = (drewArch ? 28 : 25) * (0.35 + phase * 0.75);
    const ry = (drewArch ? 42 : 37) * (0.35 + phase * 0.75);
    c.globalAlpha = (1 - phase * 0.55) * pulse;
    rect(
      c,
      i % 3 === 0 ? '#fff9d6' : i % 2 === 0 ? gold : color,
      x + Math.cos(angle) * rx - 1,
      y + Math.sin(angle) * ry,
      3,
      3,
    );
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 4; i++) {
    const a = time * 1.7 + (i * Math.PI) / 2;
    sparkle(c, x + Math.cos(a) * 44, y + Math.sin(a) * 52, i % 2 ? '#fff7d1' : color);
  }
  c.restore();

  const dy = Math.round(Math.sin(time * 2 + x) * 2);
  const stars = clamp(Math.floor(stage.stars) || 0, 0, 3);

  // Stage label & 3 star gems above portal arch (kept within exact tap hit-box bounds)
  plate(c, x, b.y - 62 + dy, shortPortalLabel(stage), 136, stage.isRoyalArena ? gold : ivory, 11);
  for (let i = 0; i < 3; i++) {
    const dotX = Math.round(x - 10 + i * 8);
    const dotY = Math.round(b.y - 46 + dy);
    rect(c, pillBg, dotX - 1, dotY - 1, 6, 6);
    rect(c, i < stars ? gold : 'rgba(180, 166, 142, 0.35)', dotX, dotY, 4, 4);
  }

  if (near) plate(c, x, foot + 18, '⬆️ / E: VÀO ẢI', 124, gold, 11);
}

function lamp(c: Ctx, x: number, ground: number, time: number) {
  contactShadow(c, null, x, ground, 14, 4);
  rect(c, '#4a2920', x - 4, ground - 96, 8, 96);
  rect(c, '#b87a4b', x - 2, ground - 92, 2, 92);
  rect(c, '#4a2920', x - 6, ground - 98, 34, 6);
  c.globalAlpha = 0.28 + 0.06 * Math.sin(time * 4);
  oval(c, x + 19, ground - 73, 28, 28, '#ffe885');
  c.globalAlpha = 1;
  prop(c, 'lantern', x + 19, ground - 56, 48);
}

function monument(c: Ctx, b: Box, time: number) {
  const x = center(b);
  const y = bottom(b);
  drawMagicGroundPool(c, x, y + 1, '#ffd744', 64, 0.42);
  contactShadow(c, null, x, y + 2, 46, 6);

  const drewStatue = worldProp(c, 'throne-statue', x, y + 3, 128);
  if (!drewStatue) {
    rect(c, ink, x - 34, y - 64, 68, 64);
    rect(c, '#8684a3', x - 29, y - 60, 58, 56);
    rect(c, '#bdbdd3', x - 24, y - 54, 48, 44);
    for (const i of [-1, 1]) rect(c, gold, x + i * 28 - 2, y - 60, 4, 60);
    for (const j of [0, 55]) {
      rect(c, ink, x - 41, y - 13 - j, 82, 13);
      rect(c, gold, x - 38, y - 11 - j, 76, 4);
      rect(c, '#9283a5', x - 38, y - 7 - j, 76, 4);
    }
    prop(c, 'crest', x, y - 17, 66);
    prop(c, 'crown', x, y - 62, 47);
  } else {
    // Warm flickering glow on the statue's twin hanging lanterns
    c.save();
    c.globalAlpha = 0.24 + 0.07 * Math.sin(time * 5);
    oval(c, x - 42, y - 54, 16, 16, '#ffd978');
    oval(c, x + 42, y - 54, 16, 16, '#ffd978');
    c.restore();
  }

  sparkle(c, x + Math.sin(time * 3) * 22, y - 112, '#fff8d6');
  plate(c, x, y - 134, '🏆 BẢNG PHONG THẦN', 156, gold, 11);
}

export function renderVillageWorld(
  ctx: CanvasRenderingContext2D, world: VillageWorldState, width: number, height: number,
): void {
  ctx.imageSmoothingEnabled = false;
  if (width <= 0 || height <= 0) return;
  syncPortals(world);
  const { visible, top, cameraX } = environment(ctx, world, 'village', width, height);
  const near = proximity(world);
  const t = world.timeSec;
  const y = world.groundY;

  // Plane 4 (1.00x) scenic village oak trees framing the spawn courtyard & portal boulevard
  const oakSpots = [124, 600];
  for (let i = 1; i < world.portals.length; i += 2) {
    oakSpots.push(center(world.portals[i]) + 116);
  }
  for (const ox of oakSpots) {
    if (visible(ox, 150)) {
      contactShadow(ctx, null, ox, y + 2, 56, 8);
      worldProp(ctx, 'oak-tree', ox, y + 4, 246, ox % 2 === 1);
    }
  }

  lamp(ctx, 182, y, t);
  lamp(ctx, 576, y, t);
  contactShadow(ctx, null, 55, y, 16, 4);
  prop(ctx, 'sign', 55, y, 66);

  // Cô Giáo NPC (turns warmly toward the student knight + wand starlight)
  const npcX = center(world.teacherNpc);
  contactShadow(ctx, world, npcX, y, 22, 5);
  const hasTeacherPng = !!getActorImage('teacher', true);
  // teacher.png faces left when facing=1; procedural fallback faces right when facing=1
  const playerToRight = center(world.player) > npcX + 12;
  const npcFacing = hasTeacherPng ? (playerToRight ? -1 : 1) : (playerToRight ? 1 : -1);
  knight(ctx, 'teacher', npcX, y, t, 'idle', npcFacing, false, true);
  sparkle(
    ctx,
    npcX + (playerToRight ? 26 : -26),
    y - 68 + Math.sin(t * 3.5) * 3,
    '#ffe885',
    1,
  );
  plate(ctx, npcX, y - (hasTeacherPng ? 96 : 78), '👩‍🏫 ' + world.npcName, 128, ivory, 11);

  monument(ctx, world.leaderboardMonument, t);
  for (const b of world.portals) {
    if (visible(center(b), 124)) portal(ctx, b, t, near.nearbyPortalStage === b.stage);
  }
  hero(ctx, world, !near.nearTeacherNpc && !near.nearLeaderboardMonument && !near.nearbyPortalStage);
  effects(ctx, world, top);
  ctx.restore();

  // Plane 5 (1.32x): Foreground silhouetted foliage, drifting pollen motes & warm vignette
  foregroundDepth(ctx, 'village', t, cameraX, width, height);
}

function barrier(c: Ctx, m: Monster, time: number, top: number, theme: BiomeThemeId) {
  const x = m.gateX;
  const color = magic(theme);
  const y = bottom(m);
  const alpha = m.defeated ? m.hurtTimer / 0.32 : 1;
  c.globalAlpha = alpha * (0.24 + Math.sin(time * 6) * 0.06);
  rect(c, color, x - 9, top, 21, y - top);
  c.globalAlpha = alpha;
  rect(c, color, x, top, 3, y - top);
  for (let i = 0; i < y - top; i += 8) {
    const offset = Math.round(Math.sin(i * 0.06 + time * 5) * 6);
    rect(c, '#fff', x + offset, y - i - 8, 3, 8);
    if (i % 48 === 0) sparkle(c, x - offset, y - i - ((time * 38) % 48), color);
  }
  c.globalAlpha = 1;
}

function enemy(c: Ctx, w: StageWorldState, m: Monster, t: number) {
  const strike = Math.sin((m.counterAttackTimer / 0.36) * Math.PI);
  const x = center(m) + Math.sin(m.hurtTimer * 110) * m.hurtTimer * 17 - strike * 68;
  const y = bottom(m);
  const boss = m.isBoss;
  const size = m.width;

  if (boss) {
    drawMagicGroundPool(c, x, y + 1, '#f59e0b', 78, 0.50);
    c.globalAlpha = 0.20 + Math.sin(t * 5) * 0.06;
    oval(c, x, y - 58, 66, 54, '#f59e0b');
    c.globalAlpha = 1;
  }

  const hoverShadowOffset = m.spriteId === 'present-continuous-wizard' ? 10 : 0;
  contactShadow(c, w, x, y - hoverShadowOffset, boss ? 46 : 32, boss ? 8 : 6);
  monster(
    c,
    m.spriteId,
    x,
    y,
    size,
    t,
    m.hurtTimer > 0 && Math.ceil(m.hurtTimer * 25) % 2 === 0,
  );
  if (m.defeated) return;

  const mid = center(m);
  const bar = boss ? 98 : 66;
  const hasPng = !!getMonsterImage(m.spriteId);
  const visHeight = hasPng ? monsterVisualHeight(size) : size;
  const barTop = y - visHeight - 10;

  rect(c, ink, mid - bar / 2 - 2, barTop - 2, bar + 4, 9);
  rect(c, '#3b2618', mid - bar / 2, barTop, bar, 5);
  rect(c, boss ? '#fb7185' : '#34d399', mid - bar / 2, barTop, (bar * m.currentHp) / m.maxHp, 5);
  if (m.maxHp <= 10) {
    for (let j = 1; j < m.maxHp; j++) rect(c, ink, mid - bar / 2 + (j * bar) / m.maxHp, barTop, 2, 5);
  }
  plate(c, mid, barTop - 14, m.name, boss ? 182 : 144, boss ? gold : ivory, 11);
  if (boss) prop(c, 'crown', mid, barTop - 25 + Math.sin(t * 4) * 2, 32);
}

function finish(c: Ctx, flag: Box, time: number, reached: boolean) {
  const { x, y } = flag;
  const ground = bottom(flag);
  drawMagicGroundPool(c, x + 36, ground + 1, '#ffd744', 72, 0.45);
  contactShadow(c, null, x, ground, 18, 4);
  contactShadow(c, null, x + 57, ground, 28, 5);
  worldProp(c, 'throne-statue', x + 104, ground + 2, 134);
  rect(c, ink, x - 5, y, 10, flag.height);
  rect(c, gold, x - 2, y, 4, flag.height);
  banner(c, x + 5, y + 8, time, 6);
  prop(c, 'crown', x, y + 6, 39);
  prop(c, 'chest', x + 57, ground, 67);
  sparkle(c, x + 54 + Math.sin(time * 3) * 22, ground - 47, '#fff');
  if (reached) plate(c, x + 56, ground - 84, 'Hoàn thành', 132, gold, 12);
}

export function renderStageWorld(
  ctx: CanvasRenderingContext2D, world: StageWorldState, width: number, height: number,
): void {
  ctx.imageSmoothingEnabled = false;
  if (width <= 0 || height <= 0) return;
  const foe = world.monsters.find(m => m.id === world.engagedMonsterId && !m.defeated);
  const { visible, top, cameraX } = environment(ctx, world, world.theme, width, height, foe);
  for (const m of world.monsters) {
    if (m.defeated && !m.hurtTimer) continue;
    if (visible(m.gateX)) barrier(ctx, m, world.timeSec, top, world.theme);
    if (visible(m.x, 190)) enemy(ctx, world, m, world.timeSec);
  }
  if (visible(world.goalFlag.x, 150)) finish(ctx, world.goalFlag, world.timeSec, world.reachedGoalFlag);
  hero(ctx, world);
  effects(ctx, world, top);
  ctx.restore();

  // Plane 5 (1.32x): Foreground silhouetted foliage, drifting biome motes & warm vignette
  foregroundDepth(ctx, world.theme, world.timeSec, cameraX, width, height);
}

export function renderTitleBackgroundPreview(
  ctx: CanvasRenderingContext2D, timeSec: number, selectedAvatarId: string, width: number, height: number,
): void {
  ctx.imageSmoothingEnabled = false;
  if (width <= 0 || height <= 0) return;
  preloadWorldAssets();
  ctx.save();
  const t = Math.max(0, timeSec);
  const ground = Math.round(height * 0.82);
  const x = width * 0.24 + Math.sin(t * 0.8) * width * 0.05;
  const travel = t * 156;
  const period = 580;
  const phase = travel % period;

  scenery(ctx, 'village', t, travel, ground, width, height);
  ctx.save();
  ctx.translate(-Math.round(travel), 0);
  terrain(ctx, 'village', { x: 0, y: ground, width: travel + width + 48, height, oneWay: false },
    travel, travel + width, height);
  ctx.restore();

  const heightScale = Math.min(1, height / 270);
  function lift(seconds: number) {
    if (seconds < 0 || seconds >= 1.35) return 0;
    if (seconds < 0.45) return (395 * seconds - 500 * seconds * seconds) * heightScale;
    const air = seconds - 0.45;
    return (76.5 + 365 * air - 500 * air * air) * heightScale;
  }
  const elapsed = phase / 156;
  const offset = lift(elapsed);

  for (let i = -1; i <= Math.ceil(width / period) + 1; i++) {
    const start = x + i * period - phase;
    contactShadow(ctx, null, start - 36, ground + 2, 52, 8);
    worldProp(ctx, 'oak-tree', start - 36, ground + 4, 232, i % 2 === 0);
    contactShadow(ctx, null, start + 58, ground, 18, 4);
    prop(ctx, 'mushroom', start + 58, ground, 46);
    lamp(ctx, start + 440, ground, t);
    for (let j = 1; j <= 6; j++) {
      const seconds = j * 0.19;
      coin(ctx, start + seconds * 156, ground - lift(seconds) - 28, t + j);
    }
    const mobX = start + 345 + Math.sin(t * 3) * 15;
    contactShadow(ctx, null, mobX, ground, 28, 5);
    monster(
      ctx,
      i % 2 ? 'present-simple-dragon' : 'friendly-slime',
      mobX,
      ground,
      52,
      t,
    );
  }

  const attack = (elapsed - 1.47) / 0.34;
  const attacking = attack >= 0 && attack < 1;
  const pose: Pose = offset ? (lift(elapsed + 0.01) > offset ? 'jump' : 'fall') : attacking ? 'attack' : 'run';
  if (offset) {
    for (let j = 1; j < 8; j++) {
      sparkle(ctx, x - j * 7, ground - lift(elapsed - 0.04 * j), j % 2 ? '#fff' : gold, j < 4 ? 2 : 1);
    }
  }
  contactShadow(ctx, null, x, ground - offset, 26, 6);
  knight(ctx, selectedAvatarId, x, ground - offset, t, pose, 1);
  if (attacking) slash(ctx, x, ground - 40, selectedAvatarId, attack, 1);
  ctx.restore();

  foregroundDepth(ctx, 'village', t, travel, width, height);
}
