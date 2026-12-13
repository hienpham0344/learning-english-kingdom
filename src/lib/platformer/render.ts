import { camera } from './camera';
import { bottom, center, clamp } from './physics';
import { knight, monster, type Pose } from './pixel-sprites';
import { coin, prop } from './props';
import { banner, magic, rect, scenery, sparkle, terrain } from './scenery';
import type { CanvasContext as Ctx } from './sprite-cache';
import { stageTheme } from './stage-world';
import type { BiomeThemeId, Box, CommonWorld, Monster, StageWorldState, VillageWorldState } from './types';
import { proximity, syncPortals } from './village-world';

const ink = '#0d121d';
const pillBg = 'rgba(13, 18, 29, 0.75)';
const gold = '#fbbf24';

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

function plate(c: Ctx, x: number, y: number, text: string, max: number, color = '#e2e8f0', size = 11) {
  c.font = '600 ' + size + 'px system-ui, sans-serif';
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  const length = c.measureText?.(text)?.width ?? text.length * size * 0.62;
  const width = Math.min(max, Math.ceil(length) + 14);
  const height = size + 8;
  const left = Math.round(x - width / 2);
  const top = Math.round(y - height / 2);
  rect(c, pillBg, left + 2, top, width - 4, height);
  rect(c, pillBg, left, top + 2, width, height - 4);
  c.fillStyle = color;
  c.fillText(text, Math.round(x), Math.round(y), width - 10);
}

function oval(c: Ctx, x: number, y: number, rx: number, ry: number, color: string, unit = 4) {
  for (let i = -ry; i < ry; i += unit) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (i / ry) ** 2)) / 2) * 2;
    rect(c, color, x - half, y + i, half * 2, unit);
  }
}

function slash(c: Ctx, x: number, y: number, avatar: string, progress: number, facing: number) {
  const colors = ['#48ceff', '#d597ff', '#91ff63', '#59ffe1', '#ff6634', '#ffcb33'];
  const color = colors[Number(avatar.slice(-1)) - 1] ?? colors[0];
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.scale(facing, 1);
  for (let layer = 0; layer < 3; layer++) {
    c.globalAlpha = (layer ? 1 : 0.5) * Math.min(1, (1 - progress) * 3);
    for (let i = 0; i < 39; i++) {
      const a = i / 38;
      const angle = -1.4 + a * 2.6 + (progress - 0.5) * 1.6;
      const r = 58 + layer * 6;
      const s = 3 + Math.round(Math.sin(a * Math.PI) * (14 - layer * 5));
      rect(c, layer === 2 ? '#fff' : color, 10 + Math.cos(angle) * r, Math.sin(angle) * r * 0.76, s, s);
    }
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
  if (p.grounded) oval(c, center(p), foot - 2, 22, 4, '#38254078', 2);
  knight(c, w.playerAvatarId, x, foot, w.timeSec, pose, p.facing, Math.ceil(p.hurtTimer * 20) % 2 === 0 && !!p.hurtTimer);
  if (p.attackTimer) slash(c, x, foot - 32, w.playerAvatarId, progress, p.facing);
  if (showName && w.playerName && !p.hurtTimer) plate(c, center(p), foot - 76, w.playerName, 116, '#f1f5f9', 11);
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
  const view = camera(w, width, height, foe);
  const left = view.x;
  const right = left + width / view.zoom;
  const floor = view.y + height / view.zoom;
  const visible = (x: number, margin = 40) => x > left - margin && x < right + margin;
  c.save();
  c.scale(view.zoom, view.zoom);
  scenery(c, theme, w.timeSec, left, w.groundY - view.y, width / view.zoom, height / view.zoom);
  c.translate(-left, -view.y);
  for (const tile of w.platforms) {
    if (tile.x + tile.width >= left && tile.x <= right) terrain(c, theme, tile, left, right, floor);
  }
  for (const m of w.mushrooms) {
    if (!visible(m.x)) continue;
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
  return { visible, top: view.y };
}

function portal(c: Ctx, b: VillageWorldState['portals'][number], time: number, near: boolean) {
  const { stage } = b;
  const x = center(b);
  const y = bottom(b) - 48;
  const color = magic(stageTheme(stage));
  c.globalAlpha = 0.3 + 0.08 * Math.sin(time * 4);
  oval(c, x, y, 45, 54, color);
  c.globalAlpha = 1;
  oval(c, x, y, 37, 49, '#fff9c9');
  oval(c, x, y, 33, 45, color);
  oval(c, x, y, 27, 41, '#261e47');
  for (let i = 0; i < 40; i++) {
    const phase = (i / 40 + time * 0.45) % 1;
    const angle = phase * Math.PI * 5 - time * 3;
    rect(c, i % 3 ? color : '#fff', x + Math.cos(angle) * phase * 25 - 2,
      y + Math.sin(angle) * phase * 37, 3, 3);
  }
  for (let i = 0; i < 4; i++) {
    const a = time * 1.8 + i * Math.PI / 2;
    sparkle(c, x + Math.cos(a) * 38, y + Math.sin(a) * 48, '#fff');
  }
  const dy = Math.round(Math.sin(time * 2 + x) * 2);
  const stars = clamp(Math.floor(stage.stars) || 0, 0, 3);

  // Single minimal pill above portal + 3 crisp star dots
  plate(c, x, b.y - 58 + dy, shortPortalLabel(stage), 132, stage.isRoyalArena ? gold : '#f1f5f9', 11);
  for (let i = 0; i < 3; i++) {
    const dotX = Math.round(x - 10 + i * 8);
    const dotY = Math.round(b.y - 42 + dy);
    rect(c, pillBg, dotX - 1, dotY - 1, 6, 6);
    rect(c, i < stars ? gold : 'rgba(148, 163, 184, 0.35)', dotX, dotY, 4, 4);
  }

  if (near) plate(c, x, bottom(b) + 18, '⬆️ / E: VÀO ẢI', 120, gold, 11);
}

function lamp(c: Ctx, x: number, ground: number, time: number) {
  rect(c, '#633649', x - 4, ground - 94, 8, 94);
  rect(c, '#c08052', x - 2, ground - 90, 2, 90);
  rect(c, '#633649', x - 6, ground - 96, 33, 6);
  c.globalAlpha = 0.26 + 0.06 * Math.sin(time * 4);
  oval(c, x + 19, ground - 72, 25, 25, '#fff57a');
  c.globalAlpha = 1;
  prop(c, 'lantern', x + 19, ground - 55, 48);
}

function monument(c: Ctx, b: Box, time: number) {
  const x = center(b);
  const y = bottom(b);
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
  sparkle(c, x + Math.sin(time * 3) * 18, y - 84, '#fff');
  plate(c, x, y - 128, '🏆 BẢNG PHONG THẦN', 152, gold, 11);
}

export function renderVillageWorld(
  ctx: CanvasRenderingContext2D, world: VillageWorldState, width: number, height: number,
): void {
  ctx.imageSmoothingEnabled = false;
  if (width <= 0 || height <= 0) return;
  syncPortals(world);
  const { visible, top } = environment(ctx, world, 'village', width, height);
  const near = proximity(world);
  const t = world.timeSec;
  const y = world.groundY;
  lamp(ctx, 170, y, t);
  lamp(ctx, 581, y, t);
  prop(ctx, 'sign', 55, y, 66);
  const x = center(world.teacherNpc);
  knight(ctx, 'teacher', x, y, t, 'idle', 1, false, true);
  plate(ctx, x, y - 78, '👩‍🏫 ' + world.npcName, 124, '#e2e8f0', 11);
  monument(ctx, world.leaderboardMonument, t);
  for (const b of world.portals) {
    if (visible(center(b), 116)) portal(ctx, b, t, near.nearbyPortalStage === b.stage);
  }
  hero(ctx, world, !near.nearTeacherNpc && !near.nearLeaderboardMonument && !near.nearbyPortalStage);
  effects(ctx, world, top);
  ctx.restore();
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
    if (i % 48 === 0) sparkle(c, x - offset, y - i - (time * 38) % 48, color);
  }
  c.globalAlpha = 1;
}

function enemy(c: Ctx, m: Monster, t: number) {
  const strike = Math.sin(m.counterAttackTimer / 0.36 * Math.PI);
  const x = center(m) + Math.sin(m.hurtTimer * 110) * m.hurtTimer * 17 - strike * 68;
  const y = bottom(m);
  const boss = m.isBoss;
  const size = m.width;
  if (boss) {
    c.globalAlpha = 0.22 + Math.sin(t * 5) * 0.06;
    oval(c, x, y - 45, 58, 48, '#f59e0b');
    c.globalAlpha = 1;
  }
  oval(c, x, y, size * 0.42, 4, '#33203b77', 2);
  monster(c, m.spriteId, x, y, size, t, m.hurtTimer > 0 && Math.ceil(m.hurtTimer * 25) % 2 === 0);
  if (m.defeated) return;
  const mid = center(m);
  const bar = boss ? 96 : 64;
  const top = m.y - 8;
  rect(c, ink, mid - bar / 2 - 2, top - 2, bar + 4, 9);
  rect(c, '#334155', mid - bar / 2, top, bar, 5);
  rect(c, boss ? '#fb7185' : '#34d399', mid - bar / 2, top, bar * m.currentHp / m.maxHp, 5);
  if (m.maxHp <= 10) {
    for (let j = 1; j < m.maxHp; j++) rect(c, ink, mid - bar / 2 + j * bar / m.maxHp, top, 2, 5);
  }
  plate(c, mid, top - 14, m.name, boss ? 176 : 140, boss ? gold : '#f1f5f9', 11);
  if (boss) prop(c, 'crown', mid, top - 25 + Math.sin(t * 4) * 2, 32);
}

function finish(c: Ctx, flag: Box, time: number, reached: boolean) {
  const { x, y } = flag;
  const ground = bottom(flag);
  rect(c, ink, x - 5, y, 10, flag.height);
  rect(c, gold, x - 2, y, 4, flag.height);
  banner(c, x + 5, y + 8, time, 6);
  prop(c, 'crown', x, y + 6, 39);
  prop(c, 'chest', x + 57, ground, 67);
  sparkle(c, x + 54 + Math.sin(time * 3) * 22, ground - 47, '#fff');
  if (reached) plate(c, x + 56, ground - 80, 'Hoàn thành', 132, gold, 12);
}

export function renderStageWorld(
  ctx: CanvasRenderingContext2D, world: StageWorldState, width: number, height: number,
): void {
  ctx.imageSmoothingEnabled = false;
  if (width <= 0 || height <= 0) return;
  const foe = world.monsters.find(m => m.id === world.engagedMonsterId && !m.defeated);
  const { visible, top } = environment(ctx, world, world.theme, width, height, foe);
  for (const m of world.monsters) {
    if (m.defeated && !m.hurtTimer) continue;
    if (visible(m.gateX)) barrier(ctx, m, world.timeSec, top, world.theme);
    if (visible(m.x, 180)) enemy(ctx, m, world.timeSec);
  }
  if (visible(world.goalFlag.x, 120)) finish(ctx, world.goalFlag, world.timeSec, world.reachedGoalFlag);
  hero(ctx, world);
  effects(ctx, world, top);
  ctx.restore();
}

export function renderTitleBackgroundPreview(
  ctx: CanvasRenderingContext2D, timeSec: number, selectedAvatarId: string, width: number, height: number,
): void {
  ctx.imageSmoothingEnabled = false;
  if (width <= 0 || height <= 0) return;
  ctx.save();
  const t = Math.max(0, timeSec);
  const ground = Math.round(height * 0.82);
  const x = width * 0.34 + Math.sin(t * 0.8) * width * 0.07;
  const travel = t * 170;
  const period = 544;
  const phase = travel % period;
  scenery(ctx, 'village', t, travel, ground, width, height);
  ctx.save();
  ctx.translate(-Math.round(travel), 0);
  terrain(ctx, 'village', { x: 0, y: ground, width: travel + width + 40, height, oneWay: false },
    travel, travel + width, height);
  ctx.restore();
  const heightScale = Math.min(1, height / 270);
  function lift(seconds: number) {
    if (seconds < 0 || seconds >= 1.35) return 0;
    if (seconds < 0.45) return (395 * seconds - 500 * seconds * seconds) * heightScale;
    const air = seconds - 0.45;
    return (76.5 + 365 * air - 500 * air * air) * heightScale;
  }
  const elapsed = phase / 170;
  const offset = lift(elapsed);
  for (let i = -1; i <= Math.ceil(width / period) + 1; i++) {
    const start = x + i * period - phase;
    prop(ctx, 'mushroom', start + 58, ground, 46);
    lamp(ctx, start + 420, ground, t);
    for (let j = 1; j <= 6; j++) {
      const seconds = j * 0.19;
      coin(ctx, start + seconds * 170, ground - lift(seconds) - 28, t + j);
    }
    monster(ctx, i % 2 ? 'present-simple-dragon' : 'friendly-slime',
      start + 330 + Math.sin(t * 3) * 15, ground, 48, t);
  }
  const attack = (elapsed - 1.47) / 0.34;
  const attacking = attack >= 0 && attack < 1;
  const pose: Pose = offset ? (lift(elapsed + 0.01) > offset ? 'jump' : 'fall') : attacking ? 'attack' : 'run';
  if (offset) {
    for (let j = 1; j < 8; j++) {
      sparkle(ctx, x - j * 7, ground - lift(elapsed - 0.04 * j), j % 2 ? '#fff' : gold, j < 4 ? 2 : 1);
    }
  }
  knight(ctx, selectedAvatarId, x, ground - offset, t, pose, 1);
  if (attacking) slash(ctx, x, ground - 32, selectedAvatarId, attack, 1);
  ctx.restore();
}
