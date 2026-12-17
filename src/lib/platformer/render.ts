import { camera } from './camera';
import { bottom, center, clamp, monsterHop, playerPose } from './physics';
import { drawCoin, drawLandscape, drawMushroom, drawTerrain, glint } from './pixel-tiles';
import { knight, monster, monsterSheetPose, monsterVisualHeight, type ExtendedMonster } from './pixel-sprites';
import { stamp, type CanvasContext as Ctx } from './sprite-cache';
import type {
  AnswerBlock,
  BiomeThemeId,
  Box,
  CommonWorld,
  Player,
  PlayerDeathState,
  QuestionBay,
  StageWorldState,
  TypingPedestal,
  VillageWorldState,
} from './types';
import { teacherGreeting } from './village-world';
import { preloadWorldAssets } from './world-assets';

type ExtendedPlayer = Player & { invincibleTimer?: number };
type DangerPit = { x: number; width: number; warningSignX: number; respawnX: number };
type ExtendedStage = StageWorldState & {
  dangerPits?: DangerPit[];
  bossHazards?: (Box & { id: string; vx: number; active: boolean })[];
  treasureChest?: Box & { opened: boolean; openTimer: number; bonusCoins: number };
  popCoins?: { x: number; y: number; vy: number; life: number; maxLife: number }[];
};

const FONT_STACK = "'Nunito', system-ui, -apple-system, sans-serif";
const bob = [0, -2, -4, -2];
const orbit = [[10, 0], [7, 7], [0, 10], [-7, 7], [-10, 0], [-7, -7], [0, -10], [7, -7]];

function hasPathApi(ctx: Ctx): boolean {
  const c = ctx as CanvasRenderingContext2D;
  return typeof c.beginPath === 'function' && typeof c.fill === 'function';
}

function measureTextWidth(ctx: Ctx, text: string, fontSize: number): number {
  const c = ctx as CanvasRenderingContext2D;
  if (typeof c.measureText === 'function') {
    const measured = c.measureText(text)?.width;
    if (typeof measured === 'number' && Number.isFinite(measured)) {
      return measured;
    }
  }
  return text.length * fontSize * 0.56;
}

function traceRoundedRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + radius, y);
  c.lineTo(x + w - radius, y);
  c.quadraticCurveTo(x + w, y, x + w, y + radius);
  c.lineTo(x + w, y + h - radius);
  c.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  c.lineTo(x + radius, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - radius);
  c.lineTo(x, y + radius);
  c.quadraticCurveTo(x, y, x + radius, y);
  c.closePath();
}

function fillRoundedRect(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
): void {
  if (w <= 0 || h <= 0) return;
  if (hasPathApi(ctx)) {
    traceRoundedRect(ctx, x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
    return;
  }
  ctx.fillStyle = fill;
  const inset = Math.min(4, Math.floor(r / 2));
  ctx.fillRect(Math.round(x + inset), Math.round(y), Math.round(w - inset * 2), Math.round(h));
  ctx.fillRect(Math.round(x), Math.round(y + inset), Math.round(w), Math.round(h - inset * 2));
}

function strokeRoundedRect(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  stroke: string,
  lineWidth = 2,
): void {
  if (w <= 0 || h <= 0) return;
  if (hasPathApi(ctx) && typeof ctx.stroke === 'function') {
    traceRoundedRect(ctx, x, y, w, h, r);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
    return;
  }
  ctx.fillStyle = stroke;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), lineWidth);
  ctx.fillRect(Math.round(x), Math.round(y + h - lineWidth), Math.round(w), lineWidth);
  ctx.fillRect(Math.round(x), Math.round(y), lineWidth, Math.round(h));
  ctx.fillRect(Math.round(x + w - lineWidth), Math.round(y), lineWidth, Math.round(h));
}

function fillFlatOval(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
): void {
  if (rx <= 0 || ry <= 0) return;
  if (hasPathApi(ctx) && typeof ctx.ellipse === 'function') {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    return;
  }
  ctx.fillStyle = fill;
  ctx.fillRect(Math.round(cx - rx), Math.round(cy - ry), Math.round(rx * 2), Math.round(ry * 2));
}

function drawFootShadow(
  ctx: Ctx,
  cx: number,
  groundY: number,
  actorFootY: number,
  baseRx: number,
  baseRy = 6,
): void {
  const airHeight = Math.max(0, groundY - actorFootY);
  if (airHeight > 260) return;
  const scale = clamp(1 - airHeight / 250, 0.35, 1);
  fillFlatOval(
    ctx,
    Math.round(cx),
    Math.round(groundY + 2),
    Math.round(baseRx * scale),
    Math.max(2, Math.round(baseRy * scale)),
    'rgba(15, 23, 42, 0.16)',
  );
}

function rect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function warning(ctx: Ctx, x: number, y: number, quest = false) {
  pixelPanel(ctx, x - 12, y - 14, 24, 28, '#351d43', 4);
  pixelPanel(ctx, x - 10, y - 12, 20, 23, quest ? '#ffcf36' : '#f45647', 4);
  rect(ctx, '#fff2a8', x - 6, y - 11, 12, 2);
  const ink = quest ? '#492447' : '#fffddb';
  rect(ctx, ink, x - 2, y - 7, 4, 9);
  rect(ctx, ink, x - 2, y + 4, 4, 4);
}

function pitMarkers(ctx: Ctx, pit: DangerPit, ground: number, time: number) {
  const sign = Math.round(pit.warningSignX);
  const flag = Math.round(pit.respawnX);
  for (const x of [sign, flag]) {
    rect(ctx, '#432b3b', x - 4, ground - 49, 8, 49);
    rect(ctx, '#c4804f', x - 2, ground - 48, 3, 47);
    rect(ctx, '#784537', x - 7, ground - 6, 14, 6);
  }
  for (let i = 0; i < 9; i++) {
    const half = 3 + 2 * i;
    rect(ctx, '#3e2640', sign - half, ground - 58 + i * 4, 2 * half, 5);
    if (i > 0 && i < 8) rect(ctx, i === 1 ? '#fff293' : '#ffbd28', sign - half + 3, ground - 58 + i * 4, 2 * half - 6, 4);
  }
  rect(ctx, '#382035', sign - 2, ground - 48, 4, 9);
  rect(ctx, '#382035', sign - 2, ground - 37, 4, 4);
  for (let i = -1; i <= 1; i++) rect(ctx, '#ffc432', sign + 10 * i - 2, ground - 25, 5, 3);
  rect(ctx, '#ffe679', flag - 4, ground - 61, 8, 8);
  rect(ctx, '#553049', flag - 3, ground - 54, 6, 9);
  for (let j = 0; j < 7; j++) {
    const y = ground - 53 + bob[(Math.floor(time * 4) + Math.floor(j / 2)) % 4];
    const x = flag + 3 + j * 4;
    rect(ctx, '#164849', x, y + j, 4, 23 - j * 3);
    rect(ctx, '#2ed68a', x, y + j + 2, 4, 19 - j * 3);
    rect(ctx, '#ffdf68', x, y + j, 4, 2);
  }
  glint(ctx, flag + 11, ground - 44, 4);
}

function drawGround(
  ctx: Ctx, theme: BiomeThemeId, scroll: number, y: number, width: number, height: number,
  time: number, pits: DangerPit[] = [],
) {
  drawLandscape(ctx, theme, scroll, y, width, height, time, pits);
  let cursor = 0;
  const depth = height - y;
  const strip = (end: number) => {
    if (end > cursor) drawTerrain(ctx, theme, cursor, y, end - cursor, depth, scroll + cursor);
  };
  const sorted = pits.length > 1 ? pits.slice().sort((a, b) => a.x - b.x) : pits;
  for (const pit of sorted) {
    const left = Math.round(pit.x) - scroll;
    const right = Math.round(pit.x + pit.width) - scroll;
    if (right <= cursor || left >= width || right <= left) continue;
    strip(left);
    const edge = Math.max(0, left);
    const limit = Math.min(width, right);
    rect(ctx, '#251e39', edge, y, limit - edge, depth);
    for (let j = 0; j * 14 < depth; j++) {
      const wall = Math.min(6 + j % 3 * 3, Math.floor((right - left) / 4));
      for (const x of [left, right - wall]) {
        rect(ctx, '#61415b', x, y + j * 14, wall, 12);
        rect(ctx, '#9c6171', x, y + j * 14, wall, 2);
      }
    }
    const tick = Math.floor(time * 6);
    for (let x = left + Math.max(0, Math.floor(-left / 12)) * 12; x < limit; x += 12) {
      const span = Math.min(12, right - x);
      const glow = [11, 14, 17, 14][(tick + (x - left) / 12) % 4];
      rect(ctx, '#a73054', x, height - glow - 4, span, glow + 4);
      rect(ctx, '#ff6944', x, height - glow, span, glow);
      rect(ctx, '#ffdf75', x, height - glow, span, 3);
    }
    cursor = limit;
  }
  strip(width);
}

function drawChest(ctx: Ctx, chest: NonNullable<ExtendedStage['treasureChest']>, time: number) {
  const x = Math.round(chest.x);
  const w = Math.round(chest.width);
  const h = Math.round(chest.height);
  const y = Math.round(bottom(chest)) - h;
  const band = Math.round(h * 0.4);
  const cx = Math.round(center(chest));
  const tick = Math.floor(time * 6);
  const gold = '#ffca42';
  const ink = '#432441';
  const lift = chest.opened ? Math.round(h * 0.36) + bob[Math.floor(chest.openTimer * 6) % 4] : 0;
  if (chest.opened) {
    for (let j = -2; j <= 2; j++) {
      const ray = 12 + (tick + j + 2) % 4 * 4;
      rect(ctx, '#fff38e66', cx + j * 8 - 3, y - lift - ray, 6, ray + lift + band);
    }
  }
  pixelPanel(ctx, x, y - lift, w, band + 6, ink, 4);
  pixelPanel(ctx, x + 3, y - lift + 3, w - 6, band, gold);
  pixelPanel(ctx, x + 8, y - lift + 5, w - 16, band - 3, chest.opened ? '#7c3354' : '#c85339');
  if (chest.opened) {
    rect(ctx, ink, x, y + band - lift, w, lift + 2);
    for (let j = 0; j < w - 9; j += 7) {
      const top = y + band - 4 - (j % 5);
      pixelPanel(ctx, x + j + 3, top, 9, 10, gold);
      rect(ctx, '#fff4ab', x + j + 5, top, 5, 3);
    }
  }
  pixelPanel(ctx, x, y + band, w, h - band, ink);
  rect(ctx, '#a94044', x + 3, y + band + 3, w - 6, h - band - 6);
  rect(ctx, gold, x + 2, y + band + 2, w - 4, 4);
  for (const dx of [5, w - 10]) rect(ctx, gold, x + dx, y + band + 5, 5, h - band - 8);
  pixelPanel(ctx, cx - 7, y + band, 14, 14, gold);
  rect(ctx, ink, cx - 2, y + band + 4, 4, 6);
  for (let j = 0; j < (chest.opened ? 4 : 1); j++) {
    glint(ctx, x + 6 + Math.round((w - 12) * j / 3), y - lift - (tick + j * 3) % 8, 3 + (tick + j) % 4);
  }
}

function drawBonusesAndHazards(ctx: Ctx, world: ExtendedStage, visible: (x: number, pad?: number) => boolean) {
  const tick = Math.floor(world.timeSec * 8);
  for (const coin of world.popCoins ?? []) {
    if (coin.life <= 0 || !visible(coin.x, 24)) continue;
    const age = Math.max(0, coin.maxLife - coin.life);
    const x = Math.round(coin.x);
    const y = Math.round(coin.y);
    drawCoin(ctx, x, y, age * 2);
    glint(ctx, x + (tick % 2 ? -12 : 12), y - 10, 4 + tick % 3);
    glint(ctx, x - 3, y + 12 + tick % 5, 3);
  }
  for (const hazard of world.bossHazards ?? []) {
    if (!hazard.active || !visible(center(hazard), hazard.width + 40)) continue;
    const dir = hazard.vx < 0 ? -1 : 1;
    const x = Math.round(hazard.x);
    const y = Math.round(hazard.y);
    const w = Math.round(hazard.width);
    const h = Math.round(hazard.height);
    const arcane = world.theme === 'lightning_tower' || world.theme === 'crystal_forest';
    const glow = arcane ? '#86eeff' : '#ffbb3b';
    const edge = arcane ? '#704cc8' : '#dc3942';
    for (let j = 0; j < 5; j++) {
      const px = x + (dir === 1 ? 0 : w) - dir * (j * 7 + tick % 5);
      const py = y + Math.round(h / 2) + bob[(tick + j) % 4] * 2;
      rect(ctx, j % 2 ? glow : edge, px, py, 8 - j, 5 - j % 3);
    }
    if (w >= 16 && h >= 14) {
      pixelPanel(ctx, x, y, w, h, '#482146', 4);
      pixelPanel(ctx, x + 2, y + 2, w - 4, h - 4, edge, 4);
      pixelPanel(ctx, x + 5, y + 4, w - 10, h - 8, glow);
    } else {
      rect(ctx, edge, x, y, w, h);
      rect(ctx, glow, x, y, w, 2);
    }
    glint(ctx, Math.round(x + w / 2) + dir * (tick % 3), Math.round(y + h / 2), 5 + tick % 4);
  }
}

function wrapTextLines(
  ctx: Ctx,
  text: string,
  maxWidth: number,
  fontSize: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (measureTextWidth(ctx, candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);

  if (lines.length <= maxLines) return lines;

  const clamped = lines.slice(0, maxLines);
  let last = clamped[maxLines - 1] + ' ' + lines.slice(maxLines).join(' ');
  while (last.length > 4 && measureTextWidth(ctx, last + '…', fontSize) > maxWidth) {
    last = last.slice(0, -1).trimEnd();
  }
  clamped[maxLines - 1] = last + '…';
  return clamped;
}

function pixelPanel(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, cut = 2) {
  ctx.fillStyle = color;
  ctx.fillRect(x + cut, y, w - 2 * cut, h);
  ctx.fillRect(x, y + cut, w, h - 2 * cut);
  if (cut === 4) ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
}

function drawBlockLabel(ctx: Ctx, label: string, x: number, cy: number, width: number) {
  const text = label.normalize('NFC').trim();
  const cx = x + Math.round(width / 2);
  ctx.fillStyle = '#2b1608';
  for (const size of [17, 15, 13, 12, 11]) {
    ctx.font = `900 ${size}px ${FONT_STACK}`;
    if (measureTextWidth(ctx, text, size) <= width) {
      ctx.fillText(text, cx, cy + 1, width);
      return;
    }
    if (size > 13) continue;
    // Prefer whole words, with a hard break for an unspaced long token.
    let split = 0;
    let space = 0;
    while (split < text.length && measureTextWidth(ctx, text.slice(0, split + 1), size) <= width) {
      if (text[split] === ' ') space = split;
      split++;
    }
    const end = space || split;
    let rest = text.slice(end).trimStart();
    if (measureTextWidth(ctx, rest, size) > width) {
      if (size > 11) continue;
      rest = rest.slice(0, split);
      while (rest && measureTextWidth(ctx, rest + '…', size) > width) rest = rest.slice(0, -1);
      rest = rest.trimEnd() + '…';
    }
    ctx.fillText(text.slice(0, end), cx, cy - 7, width);
    ctx.fillText(rest, cx, cy + 8, width);
    return;
  }
}

function drawAnswerBlock(
  ctx: Ctx, block: AnswerBlock, isAimed: boolean, time: number, locked = false,
): void {
  const correct = block.state === 'correct';
  const flash = !correct && block.wrongFlashTimer > 0;
  const active = !locked && block.state === 'active' && !flash;
  const aimed = active && isAimed;
  const phase = Math.floor(time * 8 + block.optionIndex);
  const bob = active ? [0, 0, 1, 2, 2, 1, 0, 0][phase % 8] : 0;
  const spring = block.bumpTimer > 0
    ? [0, 8, 14, 12, 7, 2, -2, -1, 0][clamp(Math.floor((0.22 - block.bumpTimer) * 40), 0, 8)]
    : 0;
  const x = Math.round(block.x);
  const y = Math.round(block.y) - spring - bob - (aimed ? 4 : 0);
  const w = Math.round(block.width);
  const h = Math.round(block.height);
  const cy = y + Math.round(h / 2);
  const ink = '#2b1608';
  const [light, face, rim, shade] = flash
    ? ['#fff0da', '#ffb6a7', '#f63850', '#9b1937']
    : correct ? ['#e4ffca', '#90efae', '#1eca79', '#087453']
    : active ? ['#fff8ac', '#ffdb60', '#ffa81e', '#a84a0f']
    : ['#e6d5b8', '#ccbcaa', '#9b8370', '#665050'];

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (aimed) {
    pixelPanel(ctx, x - 4, y - 4, w + 8, h + 10, '#12bd89', 4);
    const py = y + h + 11 + [0, 2, 3, 2, 0, -2, -3, -2][phase % 8];
    const cx = x + Math.round(w / 2);
    pixelPanel(ctx, cx - 49, py, 98, 23, '#074e46', 4);
    pixelPanel(ctx, cx - 47, py + 2, 94, 17, '#087d61');
    ctx.font = `800 11px ${FONT_STACK}`;
    ctx.fillStyle = '#fff';
    ctx.fillText('▲ NHẢY HÚC', cx, py + 11);
  }

  pixelPanel(ctx, x, y, w, h + 2, ink, 4);
  pixelPanel(ctx, x + 2, y + 2, w - 4, h - 2, shade);
  pixelPanel(ctx, x + 2, y + 2, w - 7, h - 7, light);
  pixelPanel(ctx, x + 5, y + 5, w - 11, h - 11, rim);
  // Staggered joints in the top and bottom rails of the cast frame.
  for (let dx = 22; dx < w - 12; dx += 32) {
    ctx.fillStyle = shade;
    ctx.fillRect(x + dx, y + 5, 2, 4);
    ctx.fillRect(x + dx - 8, y + h - 9, 2, 4);
  }
  pixelPanel(ctx, x + 8, y + 9, w - 16, h - 17, light);
  pixelPanel(ctx, x + 8, y + 8, w - 16, h - 17, shade);
  pixelPanel(ctx, x + 9, y + 10, w - 18, h - 20, face);
  for (const rx of [x + 6, x + w - 12]) {
    for (const ry of [y + 6, y + h - 12]) {
      pixelPanel(ctx, rx, ry, 6, 6, ink, 1);
      ctx.fillStyle = rim;
      ctx.fillRect(rx + 1, ry + 1, 4, 4);
      ctx.fillStyle = light;
      ctx.fillRect(rx + 1, ry + 1, 2, 2);
    }
  }
  if (active) {
    const shine = Math.floor(time * 30 + block.optionIndex * 16) % 96 * 4;
    if (shine >= 10 && shine <= w - 18) {
      ctx.fillStyle = '#fffde6';
      ctx.fillRect(x + shine, y + 2, 8, 3);
      ctx.fillRect(x + shine - 3, y + 5, 5, 2);
    }
  }

  const badge = flash || block.state === 'wrong' ? '✕' : correct
    ? block.orderIndex === undefined ? '✓' : '✓' + block.lockedOrder
    : block.badge;
  const bw = badge.length > 1 ? 27 : 23;
  pixelPanel(ctx, x + 10, cy - 12, bw, 25, light);
  pixelPanel(ctx, x + 10, cy - 12, bw, 23, ink);
  pixelPanel(ctx, x + 12, cy - 10, bw - 4, 19, '#3b2b37');
  ctx.fillStyle = light;
  ctx.font = '900 14px monospace';
  ctx.fillText(badge, x + 10 + Math.round(bw / 2), cy, bw - 4);
  const textX = x + 14 + bw;
  drawBlockLabel(ctx, block.label, textX, cy, x + w - 13 - textX);
}

function drawTypingPedestal(
  ctx: Ctx,
  pedestal: TypingPedestal,
  isActive: boolean,
  isNear: boolean,
  timeSec: number,
): void {
  const c = ctx as CanvasRenderingContext2D;
  const px = Math.round(pedestal.x);
  const py = Math.round(pedestal.y);
  const pw = Math.round(pedestal.width);
  const ph = Math.round(pedestal.height);
  const cx = Math.round(px + pw / 2);
  const groundY = py + ph;

  const solved = pedestal.state === 'solved';
  const wrongFlash = !solved && pedestal.wrongFlashTimer > 0;
  const stepPhase = Math.floor(timeSec * 4) % 4;
  const pulseLift =
    pedestal.pulseTimer > 0
      ? [0, 4, 6, 4, 2, 0][clamp(Math.floor((0.45 - pedestal.pulseTimer) * 14), 0, 5)]
      : 0;
  const deskY = py + 24 - pulseLift;

  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };

  // 1. Stepped ground contact shadow & rune glow ring
  rect('rgba(27,18,45,0.28)', px + 6, groundY - 3, pw - 12, 4);
  if (isActive && !solved) {
    const auraColor = wrongFlash
      ? 'rgba(239,68,68,0.45)'
      : isNear
        ? stepPhase % 2 === 0
          ? 'rgba(16,185,129,0.42)'
          : 'rgba(110,231,183,0.52)'
        : stepPhase % 2 === 0
          ? 'rgba(251,191,36,0.32)'
          : 'rgba(254,240,138,0.44)';
    const auraPad = isNear ? 12 + (stepPhase % 2) * 2 : 6;
    rect(auraColor, px - auraPad, groundY - 5, pw + auraPad * 2, 4);
  }

  // 2. Stepped stone base plinth (top-left bevel light, bottom-right deep shadow)
  const plinthX = px + 8;
  const plinthW = pw - 16;
  const plinthY = groundY - 16;
  rect('#180c06', plinthX - 2, plinthY - 2, plinthW + 4, 18);
  rect('#334155', plinthX, plinthY, plinthW, 14);
  rect('#64748b', plinthX, plinthY, plinthW, 3);
  rect('#94a3b8', plinthX, plinthY, 6, 3);
  rect('#1e293b', plinthX, plinthY + 11, plinthW, 3);
  // Brass rivets on plinth
  rect('#fbbf24', plinthX + 4, plinthY + 5, 4, 4);
  rect('#fbbf24', plinthX + plinthW - 8, plinthY + 5, 4, 4);

  // 3. Carved stone pillar with glowing rune core
  const pillarW = 56;
  const pillarX = Math.round(cx - pillarW / 2);
  const pillarY = deskY + 40;
  const pillarH = Math.max(18, plinthY - pillarY);
  rect('#180c06', pillarX - 2, pillarY, pillarW + 4, pillarH);
  rect('#475569', pillarX, pillarY, pillarW, pillarH);
  rect('#64748b', pillarX, pillarY, 6, pillarH);
  rect('#1e293b', pillarX + pillarW - 6, pillarY, 6, pillarH);

  // Glowing rune crystal embedded in pillar
  const runeColor = solved
    ? '#34d399'
    : wrongFlash
      ? '#f87171'
      : isNear
        ? '#6ee7b7'
        : stepPhase % 2 === 0
          ? '#38bdf8'
          : '#fde047';
  const runeY = pillarY + Math.floor(pillarH / 2) - 8;
  rect('#0f172a', cx - 8, runeY - 2, 16, 18);
  rect(runeColor, cx - 6, runeY, 12, 14);
  rect('#ffffff', cx - 4, runeY + 2, 4, 4);

  // 4. 16-bit Brass & Wood Keyboard Altar Desk
  const deskW = pw - 8;
  const deskX = px + 4;
  const deskH = 42;
  const frameOuter = solved ? '#065f46' : wrongFlash ? '#991b1b' : '#4a2511';
  const frameLight = solved ? '#6ee7b7' : wrongFlash ? '#fca5a5' : '#fbbf24';
  const frameMid = solved ? '#10b981' : wrongFlash ? '#ef4444' : '#b45309';

  rect('#180c06', deskX - 2, deskY - 2, deskW + 4, deskH + 4);
  rect(frameOuter, deskX, deskY, deskW, deskH);
  rect(frameMid, deskX + 2, deskY + 2, deskW - 4, deskH - 4);
  // Top-left bevel highlight
  rect(frameLight, deskX + 2, deskY + 2, deskW - 4, 3);
  rect(frameLight, deskX + 2, deskY + 2, 3, deskH - 6);
  // Corner gold rivets
  rect('#fef08a', deskX + 4, deskY + 4, 3, 3);
  rect('#fef08a', deskX + deskW - 7, deskY + 4, 3, 3);
  rect('#fef08a', deskX + 4, deskY + deskH - 7, 3, 3);
  rect('#fef08a', deskX + deskW - 7, deskY + deskH - 7, 3, 3);

  // Recessed slate keyboard screen inside desk
  const trayX = deskX + 10;
  const trayY = deskY + 8;
  const trayW = deskW - 20;
  const trayH = deskH - 16;
  rect('#090d16', trayX, trayY, trayW, trayH);
  rect(solved ? '#064e3b' : '#1e293b', trayX + 2, trayY + 2, trayW - 4, trayH - 4);

  if (solved) {
    // Crisp pixel checkmark glyph
    rect('#6ee7b7', cx - 10, trayY + 12, 4, 4);
    rect('#6ee7b7', cx - 6, trayY + 16, 4, 4);
    rect('#34d399', cx - 2, trayY + 12, 4, 4);
    rect('#34d399', cx + 2, trayY + 8, 4, 4);
    rect('#a7f3d0', cx + 6, trayY + 4, 4, 4);
  } else {
    // Crisp 3-row 16-bit pixel keyboard glyph
    const keyCols = 7;
    const keyW = 8;
    const keyGap = 3;
    const rowSpan = keyCols * keyW + (keyCols - 1) * keyGap;
    const startKeyX = Math.round(cx - rowSpan / 2);
    const activeKeyIdx = isActive ? (stepPhase * 2) % keyCols : -1;

    // Row 1
    for (let col = 0; col < keyCols; col++) {
      const kx = startKeyX + col * (keyW + keyGap);
      const isLit = col === activeKeyIdx;
      rect('#090d16', kx, trayY + 6, keyW, 5);
      rect(isLit ? '#fbbf24' : '#f8fafc', kx, trayY + 4, keyW, 5);
      rect(isLit ? '#fef08a' : '#ffffff', kx, trayY + 4, keyW, 2);
    }
    // Row 2
    for (let col = 0; col < keyCols - 1; col++) {
      const kx = startKeyX + 5 + col * (keyW + keyGap);
      const isLit = (col + 2) % keyCols === activeKeyIdx;
      rect('#090d16', kx, trayY + 13, keyW, 5);
      rect(isLit ? '#38bdf8' : '#e2e8f0', kx, trayY + 11, keyW, 5);
    }
    // Row 3: Spacebar + enter key
    rect('#090d16', cx - 20, trayY + 20, 32, 4);
    rect(isNear ? '#6ee7b7' : '#fde68a', cx - 20, trayY + 18, 32, 4);
    rect('#090d16', cx + 16, trayY + 20, 14, 4);
    rect('#10b981', cx + 16, trayY + 18, 14, 4);
  }

  // 5. Stepped floating nameplate above pedestal
  const bob = isActive && !solved ? [0, -2, -4, -2][stepPhase] : 0;
  const labelText = solved
    ? '✓ ĐÃ MỞ'
    : wrongFlash
      ? 'THỬ LẠI!'
      : isNear
        ? 'GÕ ĐÁP ÁN [E]'
        : pedestal.label;

  c.font = `800 12px ${FONT_STACK}`;
  const tagW = Math.max(94, Math.ceil(measureTextWidth(ctx, labelText, 12)) + 20);
  const tagH = 24;
  const tagX = Math.round(cx - tagW / 2);
  const tagY = Math.round(deskY - tagH - 12 + bob);

  const tagBg = solved
    ? '#ecfdf5'
    : wrongFlash
      ? '#fee2e2'
      : isNear
        ? '#fef3c7'
        : '#fff8e7';
  const tagShadow = solved
    ? '#6ee7b7'
    : wrongFlash
      ? '#fca5a5'
      : isNear
        ? '#f59e0b'
        : '#d4b483';
  const tagInk = solved
    ? '#065f46'
    : wrongFlash
      ? '#991b1b'
      : '#1b120c';

  rect('#180c06', tagX - 2, tagY - 2, tagW + 4, tagH + 4);
  rect(tagBg, tagX, tagY, tagW, tagH);
  rect('#ffffff', tagX, tagY, tagW, 2);
  rect(tagShadow, tagX, tagY + tagH - 3, tagW, 3);

  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = tagInk;
  c.fillText(labelText, cx, Math.round(tagY + tagH / 2));

  // Stepped pixel pointer chevron pointing down to keyboard altar
  if (isActive && !solved) {
    const arrowY = tagY + tagH + 3;
    const arrowColor = isNear ? '#10b981' : '#fbbf24';
    rect('#180c06', cx - 6, arrowY, 12, 2);
    rect(arrowColor, cx - 4, arrowY + 2, 8, 2);
    rect(arrowColor, cx - 2, arrowY + 4, 4, 2);
  }
}

function drawBarrierGate(ctx: Ctx, bay: QuestionBay, groundY: number): void {
  if (bay.gateOpenProgress >= 1) return;
  const gateHeight = 186;
  const slideOffset = Math.round(bay.gateOpenProgress * (gateHeight + 30));
  const gateW = 20;
  const gx = Math.round(bay.gateX - gateW / 2);
  const gy = Math.round(groundY - gateHeight - slideOffset);

  const c = ctx as CanvasRenderingContext2D;
  c.save();
  if (bay.gateOpenProgress > 0) {
    c.globalAlpha = clamp(1 - bay.gateOpenProgress * 0.85, 0.1, 1);
  }

  // Gate base plinth on ground
  if (!bay.completed) {
    fillRoundedRect(ctx, gx - 5, groundY - 10, gateW + 10, 10, 4, '#475569');
  }

  // Clean vertical striped castle barrier post
  fillRoundedRect(ctx, gx, gy, gateW, gateHeight, 6, '#ffffff');
  const stripeH = 16;
  const stripeColor = bay.completed ? '#10b981' : '#ef4444';
  for (let sy = gy + 8; sy < gy + gateHeight - 8; sy += stripeH * 2) {
    ctx.fillStyle = stripeColor;
    ctx.fillRect(gx + 2, sy, gateW - 4, Math.min(stripeH, gy + gateHeight - 4 - sy));
  }
  strokeRoundedRect(ctx, gx, gy, gateW, gateHeight, 6, '#334155', 2);

  // Top castle finial cap
  fillRoundedRect(ctx, gx - 4, gy - 8, gateW + 8, 12, 5, '#fbbf24');
  strokeRoundedRect(ctx, gx - 4, gy - 8, gateW + 8, 12, 5, '#b45309', 2);

  c.restore();
}

function drawBossCrown(ctx: Ctx, cx: number, cy: number): void {
  if (hasPathApi(ctx)) {
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy + 7);
    ctx.lineTo(cx - 16, cy - 6);
    ctx.lineTo(cx - 6, cy + 1);
    ctx.lineTo(cx, cy - 9);
    ctx.lineTo(cx + 6, cy + 1);
    ctx.lineTo(cx + 16, cy - 6);
    ctx.lineTo(cx + 14, cy + 7);
    ctx.closePath();
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
    if (typeof ctx.stroke === 'function') {
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    return;
  }
  fillRoundedRect(ctx, cx - 12, cy - 6, 24, 12, 3, '#fbbf24');
}

function drawDefeat(ctx: Ctx, m: ExtendedMonster, x: number, foot: number, time: number, loaded: boolean) {
  const tick = Math.floor((m.deathTimer ?? time) * 12);
  const phase = m.deathPhase;
  if (phase === 1) {
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const px = x + side * (Math.round(m.width / 2) + 3 + j * 6);
        rect(ctx, j === 1 ? '#fff2bd' : '#ffbe45', px, foot - 13 + j * 4 - tick % 3, 5, 5);
      }
    }
    if (!loaded) {
      for (const dx of [-9, 9]) {
        for (let j = -1; j <= 1; j++) {
          for (const sign of [-1, 1]) rect(ctx, '#311c3b', x + dx + j * 3, foot - 10 + sign * j * 3, 3, 3);
        }
      }
    }
  } else if (phase === 2 && !loaded) {
    const palette: Record<string, string> = {
      'castle-goblin': '#d46142', 'friendly-slime': '#f291bb', 'chalk-golem': '#d7bfa5',
      'present-continuous-wizard': '#ae8dff', 'present-simple-dragon': '#ea6941', 'royal-boss': '#ffc73b',
    };
    for (let j = 0; j < 8; j++) {
      const [dx, dy] = orbit[(j + tick) % 8];
      const px = x + dx * (3 + tick % 3);
      const py = foot - 58 - (tick % 5) * 5 + dy * 3;
      pixelPanel(ctx, px, py, 10 + j % 3, 10, palette[m.spriteId] ?? '#e4c293');
      rect(ctx, '#fff4c5', px + 2, py + 1, 5, 3);
    }
  } else if (phase === 3) {
    const radius = 24 + Math.min(6, tick) * 5;
    for (let j = 0; j < 6; j++) {
      const angle = j * Math.PI / 3;
      const px = x + Math.round(Math.cos(angle) * radius);
      const py = foot - 52 + Math.round(Math.sin(angle) * radius * 0.8);
      pixelPanel(ctx, px - 9, py - 7, 18, 15, '#c9bdd7', 4);
      pixelPanel(ctx, px - 8, py - 9, 15, 13, '#fff9de', 4);
      if (j % 2 === 0) glint(ctx, px + 10, py - 7, 4);
    }
  }
}

function combatSignals(ctx: Ctx, m: ExtendedMonster, x: number, top: number, foot: number, time: number) {
  const tick = Math.floor(time * 6);
  const r = Math.round(m.width / 2) + 10;
  const facing = m.facing ?? -1;
  if (m.shielded) {
    const tint = ['#75efff', '#bbfbff', '#7cd6ff', '#82e4ff'][tick % 4];
    for (const sign of [-1, 1]) {
      const edge = x + sign * r;
      rect(ctx, '#74edff42', edge - 4, top + 11, 9, foot - top - 23);
      rect(ctx, tint, edge - 1, top + 11, 3, foot - top - 22);
      for (let j = 0; j < 5; j++) {
        const px = edge - sign * (j * 5 + 2);
        rect(ctx, tint, px - 3, top + 9 - j * 4, 7, 4);
        rect(ctx, tint, px - 3, foot - 12 + j * 3, 7, 4);
      }
      glint(ctx, edge, top + 12 + bob[tick % 4], 6 + tick % 3);
      const cy = Math.round((top + foot) / 2);
      for (let j = -2; j <= 2; j++) {
        const d = 8 - 4 * Math.abs(j);
        rect(ctx, '#f1ffff', edge - d, cy + j * 4, 4, 4);
        rect(ctx, '#f1ffff', edge + d, cy + j * 4, 4, 4);
      }
    }
    rect(ctx, tint, x - r + 21, top - 7, 2 * r - 42, 3);
    rect(ctx, tint, x - r + 21, foot, 2 * r - 42, 3);
  } else if ((m.stunTimer ?? 0) > 0) {
    for (const offset of [0, 3, 5]) {
      const [dx, dy] = orbit[(tick + offset) % 8];
      glint(ctx, x + dx * 3, top - 9 + Math.round(dy / 2), 6, '#ffcd32');
    }
    const y = top - 37 + bob[tick % 4];
    for (let j = 0; j < 5; j++) {
      rect(ctx, '#411e45', x - 12 + j * 2, y + j * 3, 24 - j * 4, 4);
      if (j < 4) rect(ctx, '#ffe953', x - 9 + j * 2, y + j * 3 + 1, 18 - j * 4, 3);
    }
  }
  if ((m.telegraphTimer ?? 0) > 0) {
    const start = facing < 0 ? x - r - 112 : x + r;
    rect(ctx, '#8e2c43', start, foot - 4, 112, 6);
    rect(ctx, tick % 2 ? '#ffbb44' : '#ff6954', start + 2, foot - 4, 108, 3);
    warning(ctx, x + facing * (r + 19), top + 8 + bob[tick % 4]);
  }
}

function drawBayMonster(ctx: Ctx, bay: QuestionBay, timeSec: number): void {
  const m: ExtendedMonster = bay.monster;
  if (m.defeated && !m.deathPhase && m.hurtTimer <= 0) return;
  const facing = m.facing ?? -1;
  const time = timeSec + bay.index * 0.25;
  const pose = typeof ctx.drawImage === 'function' ? monsterSheetPose(m.spriteId, time, m) : null;
  const strike = m.counterAttackTimer > 0 && !m.deathPhase
    ? [0, 12, 26, 10][clamp(Math.floor((0.36 - m.counterAttackTimer) * 4 / 0.36), 0, 3)] : 0;
  const mx = Math.round(center(m) + facing * strike);
  const footY = Math.round(bottom(m));
  const active = !m.defeated && !m.hurtTimer && !m.counterAttackTimer && !m.deathPhase && !m.stunTimer;
  const { lift, squash } = pose ? { lift: pose.lift, squash: 0 } : monsterHop(time, active);
  const c = ctx;
  c.save();
  if (m.defeated && !m.deathPhase && m.hurtTimer > 0) {
    c.globalAlpha = clamp(m.hurtTimer / 0.34, 0, 1);
  }
  const radius = Math.round(m.width / 3) + squash - Math.round(lift * 0.55);
  ctx.fillStyle = lift > 8 ? 'rgba(27,18,45,0.10)' : 'rgba(27,18,45,0.21)';
  ctx.fillRect(mx - radius, footY, radius * 2, 4);
  ctx.fillRect(mx - radius + 6, footY - 2, radius * 2 - 12, 2);
  ctx.fillRect(mx - radius + 6, footY + 4, radius * 2 - 12, 2);
  const visualH = monsterVisualHeight(m.width);
  const top = footY - lift - visualH + squash;
  if (pose || (m.deathPhase ?? 0) < 2) {
    monster(ctx, m.spriteId, mx, footY - (pose ? 0 : lift), m.width, time,
      !m.deathPhase && m.hurtTimer > 0 && Math.ceil(m.hurtTimer * 24) % 2 === 0,
      m.deathPhase === 1 ? visualH - 20 : squash, facing, pose);
  }
  if (m.deathPhase) drawDefeat(ctx, m, mx, footY, time, !!pose);
  else if (!m.defeated) combatSignals(ctx, m, mx, top, footY, time);

  if (!m.defeated && !m.deathPhase) {
    const labelY = top - (!m.shielded && (m.stunTimer ?? 0) > 0 ? 56 : m.shielded ? 24 : 16);
    const labelText = m.isBoss ? `BOSS · ${m.name}` : m.name;
    c.font = `800 11px ${FONT_STACK}`;
    const pillW = Math.min(186, Math.ceil(measureTextWidth(ctx, labelText, 11)) + 20);
    const pillH = 22;
    const pillX = Math.round(mx - pillW / 2);
    const pillY = Math.round(labelY - pillH / 2);

    fillRoundedRect(
      ctx,
      pillX,
      pillY,
      pillW,
      pillH,
      11,
      m.isBoss ? '#fef3c7' : 'rgba(255, 255, 255, 0.92)',
    );
    strokeRoundedRect(
      ctx,
      pillX,
      pillY,
      pillW,
      pillH,
      11,
      m.isBoss ? '#f59e0b' : '#cbd5e1',
      2,
    );
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = m.isBoss ? '#92400e' : '#334155';
    c.fillText(labelText, mx, Math.round(pillY + pillH / 2 + 0.5));

    if (m.isBoss) {
      drawBossCrown(ctx, mx, pillY - 11 + Math.round(Math.sin(timeSec * 4) * 2));
    }
  }

  c.restore();
}

function drawGoalFlagpole(ctx: Ctx, flag: Box, slideProgress: number, reached: boolean, timeSec: number): void {
  const poleX = Math.round(flag.x);
  const topY = Math.round(flag.y);
  const groundY = Math.round(bottom(flag));
  const c = ctx as CanvasRenderingContext2D;

  // Flat clean Mario finish arch / mini castle block behind flagpole
  const castleX = poleX + 54;
  fillRoundedRect(ctx, castleX, groundY - 84, 78, 84, 8, '#f8fafc');
  strokeRoundedRect(ctx, castleX, groundY - 84, 78, 84, 8, '#cbd5e1', 2);
  fillRoundedRect(ctx, castleX - 4, groundY - 94, 86, 16, 5, '#ef4444');
  fillRoundedRect(ctx, castleX + 24, groundY - 44, 30, 44, 14, '#475569');

  // Pedestal block
  fillRoundedRect(ctx, poleX - 16, groundY - 16, 32, 16, 5, '#e2e8f0');
  strokeRoundedRect(ctx, poleX - 16, groundY - 16, 32, 16, 5, '#94a3b8', 2);

  // Flagpole shaft
  fillRoundedRect(ctx, poleX - 3, topY, 6, flag.height - 14, 3, '#ffffff');
  strokeRoundedRect(ctx, poleX - 3, topY, 6, flag.height - 14, 3, '#94a3b8', 1.5);

  // Golden finial ball at top
  fillFlatOval(ctx, poleX, topY - 4, 9, 9, '#fbbf24');
  if (hasPathApi(ctx) && typeof ctx.stroke === 'function') {
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Classic Mario Pennant Flag (slides smoothly down when reachedGoalFlag!)
  const travelRange = flag.height - 68;
  const flagTopY = Math.round(topY + 8 + clamp(slideProgress, 0, 1) * travelRange);
  const flagW = 54;
  const flagH = 34;

  if (hasPathApi(ctx)) {
    const wave = Math.sin(timeSec * 5) * 2.5;
    ctx.beginPath();
    ctx.moveTo(poleX + 3, flagTopY);
    ctx.lineTo(poleX + 3 + flagW, flagTopY + flagH / 2 + wave);
    ctx.lineTo(poleX + 3, flagTopY + flagH);
    ctx.closePath();
    ctx.fillStyle = reached ? '#10b981' : '#ef4444';
    ctx.fill();
    if (typeof ctx.stroke === 'function') {
      ctx.strokeStyle = reached ? '#047857' : '#b91c1c';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  } else {
    fillRoundedRect(ctx, poleX + 3, flagTopY, flagW, flagH, 4, reached ? '#10b981' : '#ef4444');
  }

  glint(ctx, poleX + 20, Math.round(flagTopY + flagH / 2), 7, '#fef08a');

  if (reached) {
    c.font = `800 12px ${FONT_STACK}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    fillRoundedRect(ctx, poleX - 44, topY - 36, 88, 22, 11, '#10b981');
    c.fillStyle = '#ffffff';
    c.fillText('VỀ ĐÍCH!', poleX, topY - 25);
  }
}

function drawHero(ctx: Ctx, world: CommonWorld): void {
  const p: ExtendedPlayer = world.player;
  const px = Math.round(center(p));
  const footY = Math.round(bottom(p));

  const pose = playerPose(p);
  const overPit = (world as ExtendedStage).dangerPits?.some(pit => px >= pit.x && px < pit.x + pit.width);
  if (!overPit) drawFootShadow(ctx, px, world.groundY, footY, 22, 5);
  if ((p.invincibleTimer ?? 0) > 0 && Math.floor(world.timeSec * 26) % 2 === 1) return;
  knight(
    ctx,
    world.playerAvatarId,
    px,
    footY,
    world.timeSec,
    pose,
    pose === 'skid' ? p.skidFacing ?? p.facing : p.facing,
    p.hurtTimer > 0 && Math.ceil(p.hurtTimer * 22) % 2 === 0,
    false,
    pose === 'attack' ? clamp(Math.floor((0.28 - p.attackTimer) * 4 / 0.28), 0, 3)
      : p.animState === pose ? p.animFrame : undefined,
  );
}

function drawDyingHero(ctx: Ctx, world: StageWorldState, death: PlayerDeathState): void {
  const p = world.player;
  const frozen = death.phase === 'freeze';
  const t = death.bounceElapsedSec;
  const px = Math.round(center(p));
  const footY = Math.round(bottom(p));
  const spin = -(0.22 + t * 5.4) * p.facing;
  const flash = frozen && death.elapsedSec < 0.11;
  const frame = Math.min(3, Math.floor(death.elapsedSec / 0.18));
  knight(ctx, world.playerAvatarId, px, footY, world.timeSec, 'die', p.facing, flash, false, frame, spin);

  if (frozen) {
    for (const side of [-1, 1]) {
      glint(ctx, px + side * 19, footY - 83 + bob[Math.floor(death.elapsedSec * 8) % 4], 6, '#ffce36');
    }
  }
}

function drawProjectilesAndEffects(ctx: Ctx, world: StageWorldState, timeSec: number): void {
  for (const proj of world.projectiles) {
    if (!proj.active) continue;
    const x = Math.round(proj.x);
    const y = Math.round(proj.y);
    const pulse = Math.floor(timeSec * 8) % 3;
    glint(ctx, x - 10, y + 3, 7, 'rgba(251, 191, 36, 0.45)');
    glint(ctx, x, y, 12 + pulse, '#fbbf24');
    glint(ctx, x, y, 7, '#fef9c3');
  }

  drawParticles(ctx, world);
}

function drawParticles(ctx: Ctx, world: CommonWorld) {
  const c = ctx;
  for (const pt of world.particles) {
    const x = Math.round(pt.x);
    const y = Math.round(pt.y);
    c.save();
    c.globalAlpha = clamp(pt.life * 2, 0, 1);
    if (pt.shape === 'dust') {
      const step = clamp(Math.floor((0.25 - pt.life) * 20), 0, 4);
      const radius = [1, 2, 3, 2, 1][step];
      c.globalAlpha = [0.75, 0.9, 0.7, 0.45, 0.25][step];
      c.fillStyle = pt.color;
      c.fillRect(x - radius, y - 1, 2 * radius, 2);
      if (radius > 1) c.fillRect(x - radius + 1, y - radius, 2 * radius - 2, 2 * radius - 1);
    } else if (pt.kind === 'coin') {
      drawCoin(ctx, x, y, world.timeSec, true);
    } else if (pt.kind === 'star') {
      stamp(ctx, 'star' + pt.color, 9, x, y + 5, 10, { g: pt.color }, paint => {
        paint(1, 1, ['...g', '..ghg', 'ggghggg', '.ggggg', '..ggg', '.gg.gg', '.g...g']);
      });
    } else {
      c.fillStyle = pt.color;
      c.fillRect(x - 2, y - 2, 4, 4);
    }
    c.restore();
  }

  for (const ft of world.floatingTexts) {
    c.save();
    c.globalAlpha = clamp(ft.life * 1.6, 0, 1);
    c.font = `800 14px ${FONT_STACK}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const tw = Math.ceil(measureTextWidth(ctx, ft.text, 14)) + 16;
    fillRoundedRect(ctx, Math.round(ft.x - tw / 2), Math.round(ft.y - 12), tw, 24, 12, '#ffffff');
    strokeRoundedRect(ctx, Math.round(ft.x - tw / 2), Math.round(ft.y - 12), tw, 24, 12, ft.color, 2);
    c.fillStyle = ft.color;
    c.fillText(ft.text, Math.round(ft.x), Math.round(ft.y + 0.5));
    c.restore();
  }
}

/**
 * Crystal-Clear Sky Question Sign floating in the calm upper sky above the active bay!
 * Clamped cleanly inside screen bounds so it never clips off the edges or touches answer blocks.
 */
function drawSkyQuestionSign(
  ctx: Ctx,
  bay: QuestionBay,
  totalBays: number,
  cameraX: number,
  cameraY: number,
  viewWidth: number,
  viewHeight: number,
): void {
  if (viewHeight < 230) return;
  const c = ctx as CanvasRenderingContext2D;
  const isWordOrder = bay.question.questionType === 'word_order';
  const compactMobile = viewWidth < 520;

  const signW = clamp(viewWidth - 32, 280, 740);
  const promptFontSize = compactMobile ? 16 : 20;
  const maxPromptLines = compactMobile ? 3 : 2;
  c.font = `800 ${promptFontSize}px ${FONT_STACK}`;
  const promptLines = wrapTextLines(
    ctx,
    bay.question.prompt,
    signW - 36,
    promptFontSize,
    maxPromptLines,
  );

  const lineHeight = compactMobile ? 21 : 25;
  const headerH = 30;
  const progressStripH = isWordOrder ? 32 : 0;
  const signH = 16 + headerH + promptLines.length * lineHeight + (isWordOrder ? progressStripH + 8 : 6);

  // Center horizontally above active bay's blocks (or typing pedestal), clamped cleanly within viewport
  const bayBlocksCenterScreenX =
    bay.blocks.length > 0
      ? (bay.blocks[0].x + bay.blocks[bay.blocks.length - 1].x + bay.blocks[0].width) / 2 - cameraX
      : bay.typingPedestal
        ? center(bay.typingPedestal) - cameraX
        : (bay.startX + bay.endX) / 2 - cameraX;

  const signX = Math.round(
    clamp(bayBlocksCenterScreenX - signW / 2, 16, Math.max(16, viewWidth - signW - 16)),
  );

  // Position comfortably in mid-sky eye zone (~24% viewport height), safely clear of top HUD & answer blocks
  const blockScreenY = (bay.blocks[0]?.y ?? bay.typingPedestal?.y ?? 248) - cameraY;
  const maxSignTop = Math.max(16, blockScreenY - signH - 44);
  const desiredSignTop = compactMobile
    ? 82
    : Math.round(clamp(viewHeight * 0.24, 88, 280));
  const signY = Math.round(Math.min(desiredSignTop, maxSignTop));

  // Subtle 4px flat shadow + crisp rounded white card
  fillRoundedRect(ctx, signX, signY + 4, signW, signH, 16, 'rgba(15, 23, 42, 0.08)');
  fillRoundedRect(ctx, signX, signY, signW, signH, 16, '#ffffff');
  strokeRoundedRect(ctx, signX, signY, signW, signH, 16, '#cbd5e1', 2);

  // Top caption row: Câu {i+1}/{N} + mode hint + TRÙM CUỐI badge on final bay
  const qBadgeText = `Câu ${bay.index + 1}/${totalBays}`;
  c.font = `800 12px ${FONT_STACK}`;
  const qBadgeW = Math.ceil(measureTextWidth(ctx, qBadgeText, 12)) + 18;
  fillRoundedRect(ctx, signX + 14, signY + 10, qBadgeW, 22, 11, '#e0f2fe');
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#0369a1';
  c.fillText(qBadgeText, Math.round(signX + 14 + qBadgeW / 2), signY + 21);

  const modeCaption =
    bay.question.questionType === 'typing'
      ? 'Chạm bệ bàn phím hoặc nhấn Enter để gõ đáp án'
      : bay.question.questionType === 'word_order'
        ? `Nhảy húc theo thứ tự câu (1 → ${bay.wordOrderChunks.length})`
        : bay.question.questionType === 'fill_blank'
          ? 'Nhảy húc khối có từ đúng'
          : 'Nhảy húc khối mang đáp án đúng';
  if (!compactMobile) {
    c.font = `700 12px ${FONT_STACK}`;
    c.textAlign = 'left';
    c.fillStyle = '#64748b';
    c.fillText(modeCaption, signX + 22 + qBadgeW, signY + 21);
  }

  if (bay.monster.isBoss) {
    const bossText = 'TRÙM CUỐI';
    c.font = `800 11px ${FONT_STACK}`;
    const bossW = Math.ceil(measureTextWidth(ctx, bossText, 11)) + 18;
    const bossX = signX + signW - bossW - 14;
    fillRoundedRect(ctx, bossX, signY + 10, bossW, 22, 11, '#fef3c7');
    strokeRoundedRect(ctx, bossX, signY + 10, bossW, 22, 11, '#f59e0b', 1.5);
    c.textAlign = 'center';
    c.fillStyle = '#b45309';
    c.fillText(bossText, Math.round(bossX + bossW / 2), signY + 21);
  }

  // Main Question Prompt in crisp dark-navy 20px bold Nunito
  c.font = `800 ${promptFontSize}px ${FONT_STACK}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#0f172a';
  const promptStartY = signY + 12 + headerH + lineHeight / 2;
  for (let i = 0; i < promptLines.length; i++) {
    c.fillText(promptLines[i], Math.round(signX + signW / 2), Math.round(promptStartY + i * lineHeight));
  }

  // Word-order live sentence assembly progress strip
  if (isWordOrder) {
    const stripY = signY + signH - progressStripH - 8;
    const stripX = signX + 14;
    const stripW = signW - 28;
    fillRoundedRect(ctx, stripX, stripY, stripW, 26, 8, '#f1f5f9');
    strokeRoundedRect(ctx, stripX, stripY, stripW, 26, 8, '#e2e8f0', 1);

    const builtParts = bay.wordOrderChunks.map((chunk, idx) =>
      idx < bay.wordOrderStep ? chunk : '___',
    );
    const progressLine = `Đã ghép: ${builtParts.join(' ')}`;
    c.font = `800 13px ${FONT_STACK}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = bay.wordOrderStep > 0 ? '#059669' : '#475569';
    c.fillText(progressLine, Math.round(signX + signW / 2), Math.round(stripY + 13.5));
  }
}

function findAimedActiveBlock(world: StageWorldState, activeBay: QuestionBay | undefined): AnswerBlock | null {
  if (!activeBay || activeBay.completed) return null;
  const playerCenterX = center(world.player);
  let best: AnswerBlock | null = null;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const block of activeBay.blocks) {
    if (block.state !== 'active') continue;
    const dist = Math.abs(playerCenterX - center(block));
    if (dist <= block.width * 0.52 && dist < bestDist) {
      bestDist = dist;
      best = block;
    }
  }
  return best;
}

function drawPlatformsAndCoins(
  ctx: Ctx, world: CommonWorld, theme: BiomeThemeId, viewX: number, width: number, timeSec = world.timeSec,
) {
  for (const tile of world.platforms) {
    if (tile.y === world.groundY || tile.x + tile.width < viewX || tile.x > viewX + width) continue;
    drawTerrain(ctx, theme, Math.round(tile.x), Math.round(tile.y), Math.round(tile.width), Math.round(tile.height));
  }
  for (const m of world.mushrooms) {
    if (m.x + m.width + 2 < viewX || m.x - 2 > viewX + width) continue;
    drawMushroom(ctx, center(m), bottom(m), m.bounceTimer);
  }
  for (const coin of world.coins) {
    if (!coin.collected && coin.x >= viewX - 16 && coin.x <= viewX + width + 16) {
      const offset = Math.floor(Math.abs(coin.x - (world.coins[0]?.x ?? coin.x)) / 32);
      drawCoin(ctx, coin.x, coin.y, timeSec, false, offset);
    }
  }
}

export function renderStageWorld(
  ctx: CanvasRenderingContext2D,
  world: StageWorldState,
  width: number,
  height: number,
): void {
  ctx.imageSmoothingEnabled = false;
  if (width <= 0 || height <= 0) return;
  preloadWorldAssets();

  const view = camera(world, width, height);
  const groundScreenY = world.groundY - view.y;

  const stage: ExtendedStage = world;
  drawGround(ctx, world.theme, view.x, groundScreenY, width, height, world.timeSec, stage.dangerPits);

  const visible = (worldX: number, pad = 180) =>
    worldX >= view.x - pad && worldX <= view.x + width + pad;

  const activeBay = world.bays[clamp(world.activeBayIndex, 0, Math.max(0, world.bays.length - 1))];
  const death = world.deathAnim;
  const aimedBlock = death ? null : findAimedActiveBlock(world, activeBay);
  const sceneTime = world.timeSec;

  // 2. World-space gameplay layer
  ctx.save();
  ctx.translate(-view.x, -view.y);

  for (const pit of stage.dangerPits ?? []) {
    if (visible(pit.warningSignX) || visible(pit.respawnX)) pitMarkers(ctx, pit, world.groundY, sceneTime);
  }
  drawPlatformsAndCoins(ctx, world, world.theme, view.x, width, sceneTime);

  for (const bay of world.bays) {
    if (bay.endX < view.x - 220 || bay.startX > view.x + width + 220) continue;

    for (const block of bay.blocks) {
      if (visible(block.x + block.width / 2, 120)) {
        const locked = bay !== activeBay || bay.completed || block.wrongTriedAtStep === bay.wordOrderStep;
        drawAnswerBlock(ctx, block, aimedBlock?.id === block.id, sceneTime, locked);
      }
    }

    if (bay.typingPedestal && visible(center(bay.typingPedestal), 160)) {
      const isBayActive = bay === activeBay && !bay.completed;
      const isNear =
        isBayActive &&
        !death &&
        center(world.player) >= bay.typingPedestal.triggerMinX &&
        center(world.player) <= bay.typingPedestal.triggerMaxX;
      drawTypingPedestal(ctx, bay.typingPedestal, isBayActive, isNear, sceneTime);
    }

    if (visible(bay.gateX, 80)) {
      drawBarrierGate(ctx, bay, world.groundY);
    }

    if (visible(center(bay.monster), 160)) {
      drawBayMonster(ctx, bay, sceneTime);
    }
  }

  if (visible(world.goalFlag.x, 180)) {
    drawGoalFlagpole(
      ctx,
      world.goalFlag,
      world.flagSlideProgress,
      world.reachedGoalFlag,
      sceneTime,
    );
  }

  if (stage.treasureChest && visible(center(stage.treasureChest))) drawChest(ctx, stage.treasureChest, sceneTime);
  drawBonusesAndHazards(ctx, stage, visible);
  if (!death) drawHero(ctx, world);
  drawProjectilesAndEffects(ctx, world, sceneTime);
  // Keep the falling hero in front of the runway, without a grounded shadow.
  if (death && death.phase !== 'done') drawDyingHero(ctx, world, death);
  ctx.restore();

  // 3. Screen-space Crystal-Clear Sky Question Sign for the active bay
  if (!death && activeBay && !world.reachedGoalFlag && !activeBay.completed && !world.hideCanvasQuestionSign) {
    drawSkyQuestionSign(ctx, activeBay, world.bays.length, view.x, view.y, width, height);
  }
}

// Loop the same sprites, tiles and block feedback on the title screen.
export function renderTitleBackgroundPreview(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  _selectedAvatarId: string,
  width: number,
  height: number,
): void {
  ctx.imageSmoothingEnabled = false;
  if (width <= 0 || height <= 0) return;
  preloadWorldAssets();

  // Keep the landscape on a single pixel grid, including the drifting clouds.
  const unit = Math.max(2, Math.round(Math.min(width, height) / 180));
  const cols = Math.ceil(width / unit);
  const rows = Math.ceil(height / unit);
  const ground = Math.round(rows * 0.89);
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x * unit, y * unit, w * unit, h * unit);
  };

  ctx.save();
  const sky = ctx.createLinearGradient(0, 0, 0, ground * unit);
  sky.addColorStop(0, '#385899');
  sky.addColorStop(0.5, '#91bde5');
  sky.addColorStop(0.85, '#ffdcab');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, cols * unit, ground * unit);

  for (let i = 0; i < cols / 9; i++) {
    const x = (i * 73 + 17) % cols;
    const y = (i * 29 + 11) % Math.max(1, Math.floor(rows / 3));
    rect('#fff8dc99', x, y, 1, 1);
  }
  const sunX = Math.round(cols * 0.84);
  const sunY = Math.round(rows * 0.35);
  for (const radius of [18, 13, 9]) {
    for (let y = -radius; y <= radius; y++) {
      const half = Math.round(Math.sqrt(radius * radius - y * y));
      rect(radius === 9 ? '#ffefbd' : '#ffe8ab30', sunX - half, sunY + y, 2 * half + 1, 1);
    }
  }

  const drift = Math.floor(Math.max(0, timeSec) * 2);
  const cloudCount = Math.ceil((cols + 46) / 78);
  for (let i = 0; i < cloudCount; i++) {
    const x = (Math.round(i * (cols + 46) / cloudCount) + drift) % (cols + 46) - 46;
    const y = Math.round(rows * (0.18 + ((i * 7) % 5) * 0.063));
    rect('#fff7e5', x + 10, y, 12, 3);
    rect('#fff7e5', x + 5, y + 3, 23, 3);
    rect('#ffefdb', x, y + 6, 36, 2);
    rect('#ffefdb', x + 9, y + 9, 31, 1);
  }

  const hills = (color: string, lift: number, phase: number) => {
    ctx.fillStyle = color;
    for (let x = 0; x < cols; x++) {
      const wave = Math.sin(x / 23 + phase) * 0.05 + Math.cos(x / 11 + phase) * 0.018;
      const top = Math.round(rows * (lift + wave));
      ctx.fillRect(x * unit, top * unit, unit, (ground - top) * unit);
    }
  };
  hills('#8699be', 0.61, 0);

  // The hilltop keep and its pennant sit to the left of the gate.
  const keep = Math.round(cols * 0.15);
  const base = Math.round(rows * 0.62);
  rect('#575e91', keep - 17, base - 11, 35, 11 + Math.ceil(rows * 0.07));
  for (const offset of [-14, -7, 0, 7, 14]) {
    const top = base - (offset === 0 ? 27 : Math.abs(offset) === 14 ? 17 : 13);
    rect('#575e91', keep + offset - 3, top, 7, base - top);
    rect('#757dad', keep + offset + 1, top, 3, base - top);
    rect('#ffdf9d', keep + offset, top + 3, 1, 3);
    for (let i = 0; i < 5; i++) {
      rect('#454b79', keep + offset - i, top - 10 + 2 * i, 2 * i + 1, 2);
    }
  }
  rect('#454b79', keep, base - 44, 1, 8);
  rect('#d06962', keep + 1, base - 44, 7, 3);
  rect('#d06962', keep + 1, base - 41, 4, 1);
  hills('#537f98', 0.62, 3.5 - keep / 23);
  hills('#346e70', 0.76, 1.3);

  const foliage = (x: number, y: number, r: number) => {
    rect('#174b50', x - r + 3, y - 5, 2 * r - 6, 13);
    rect('#174b50', x - r, y - 3, 2 * r, 9);
    rect('#32795c', x - r + 1, y - 4, 2 * r - 2, 7);
    rect('#32795c', x - r + 3, y - 6, 2 * r - 6, 11);
    rect('#6ba764', x - r + 4, y - 7, 2 * r - 9, 3);
    rect('#6ba764', x + r - 5, y - 4, 4, 2);
    rect('#9ac75e', x + 1, y - 6, 2, 1);
  };
  for (let i = 0; i * 37 < cols; i++) {
    const x = i * 37 + 11 + (i * 7) % 13;
    const top = ground - 22 - (i * 11) % 16;
    rect('#46384a', x - 2, top, 5, ground - top);
    rect('#926248', x + 1, top, 1, ground - top);
    foliage(x - 6, top + 4, 8);
    foliage(x + 6, top + 3, 9);
    foliage(x, top - 5, 10);
    foliage(x + 14, ground - 3, 7);
    if (i % 3 !== 0) foliage(x + 23, ground - 1, 6);
  }
  drawTerrain(ctx, 'school_meadow', 0, ground * unit, Math.ceil(width), Math.ceil(height) - ground * unit);
  const bounceTimer = Math.max(0, 0.26 - (timeSec % 2.4));
  drawMushroom(ctx, Math.round(cols * 0.24) * unit, ground * unit, bounceTimer, unit);
  ctx.restore();
}

export function renderVillageWorld(
  ctx: CanvasRenderingContext2D,
  world: VillageWorldState,
  width: number,
  height: number,
): void {
  ctx.imageSmoothingEnabled = false;
  if (width <= 0 || height <= 0) return;
  const view = camera(world, width, height);
  const groundScreenY = world.groundY - view.y;
  drawGround(ctx, 'village', view.x, groundScreenY, width, height, world.timeSec);

  ctx.save();
  ctx.translate(-view.x, -view.y);
  drawPlatformsAndCoins(ctx, world, 'village', view.x, width);
  const npc = world.teacherNpc;
  const { facing, frame } = teacherGreeting(world);
  const x = Math.round(center(npc));
  const foot = Math.round(bottom(npc));
  rect(ctx, 'rgba(24,16,40,0.22)', x - 22, foot, 44, 3);
  rect(ctx, 'rgba(24,16,40,0.18)', x - 16, foot - 2, 32, 7);
  knight(ctx, 'teacher', x, foot, world.timeSec, 'idle', facing, false, true, frame);
  warning(ctx, x, foot - 105 + bob[Math.floor(world.timeSec * 4) % 4], true);
  drawHero(ctx, world);
  drawParticles(ctx, world);
  ctx.restore();
}
