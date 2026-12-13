import { camera } from './camera';
import { bottom, center, clamp } from './physics';
import { knight, monster, monsterVisualHeight, type Pose } from './pixel-sprites';
import type { CanvasContext as Ctx } from './sprite-cache';
import type {
  AnswerBlock,
  BiomeThemeId,
  Box,
  Monster,
  QuestionBay,
  StageWorldState,
  StarProjectile,
  VillageWorldState,
} from './types';
import { preloadWorldAssets } from './world-assets';

interface FlatBiomePalette {
  skyTop: string;
  skyBottom: string;
  hillBack: string;
  hillFront: string;
  cloud: string;
  isNight: boolean;
}

const FONT_STACK = "'Nunito', system-ui, -apple-system, sans-serif";

function getBiomePalette(theme: BiomeThemeId): FlatBiomePalette {
  switch (theme) {
    case 'crystal_forest':
    case 'haunted_castle':
      return {
        skyTop: '#92d5c6',
        skyBottom: '#dff7f0',
        hillBack: '#9fd984',
        hillFront: '#7fc668',
        cloud: 'rgba(255, 255, 255, 0.80)',
        isNight: false,
      };
    case 'dragon_cavern':
    case 'lightning_tower':
      return {
        skyTop: '#3b376b',
        skyBottom: '#635c9e',
        hillBack: '#554f8a',
        hillFront: '#464175',
        cloud: 'rgba(255, 255, 255, 0.16)',
        isNight: true,
      };
    case 'royal_citadel':
      return {
        skyTop: '#f6b26b',
        skyBottom: '#fde5b4',
        hillBack: '#9fd984',
        hillFront: '#7fc668',
        cloud: 'rgba(255, 255, 255, 0.75)',
        isNight: false,
      };
    case 'village':
    case 'school_meadow':
    default:
      return {
        skyTop: '#7cc7f7',
        skyBottom: '#d6f1ff',
        hillBack: '#9fd984',
        hillFront: '#7fc668',
        cloud: 'rgba(255, 255, 255, 0.82)',
        isNight: false,
      };
  }
}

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

/**
 * 100% Zero-Texture Flat-Pastel Background:
 * - Smooth 2-stop flat pastel sky (90% empty calm upper sky!)
 * - Sparse simple flat-white rounded clouds high near top
 * - Only 2 smooth low-contrast rounded hill curves (ZERO texture lines!)
 * - Clean 10px #56c242 grass + 3px #3d992e edge over 100% solid #c78858 terracotta earth!
 */
function drawFlatPastelBackdrop(
  ctx: Ctx,
  theme: BiomeThemeId,
  cameraX: number,
  groundScreenY: number,
  width: number,
  height: number,
): void {
  const palette = getBiomePalette(theme);
  const c = ctx as CanvasRenderingContext2D;

  // 1. Smooth 2-stop flat pastel sky
  const skyEnd = Math.max(1, groundScreenY);
  if (typeof c.createLinearGradient === 'function') {
    const grad = c.createLinearGradient(0, 0, 0, skyEnd);
    grad.addColorStop(0, palette.skyTop);
    grad.addColorStop(1, palette.skyBottom);
    c.fillStyle = grad;
    c.fillRect(0, 0, width, skyEnd + 4);
  } else {
    ctx.fillStyle = palette.skyTop;
    ctx.fillRect(0, 0, width, Math.ceil(skyEnd * 0.5));
    ctx.fillStyle = palette.skyBottom;
    ctx.fillRect(0, Math.floor(skyEnd * 0.5), width, Math.ceil(skyEnd * 0.5) + 4);
  }

  // 2. Sparse simple flat-white rounded clouds high in upper sky
  const cloudSpacing = 440;
  const cloudScroll = cameraX * 0.12;
  const firstCloudIdx = Math.floor(cloudScroll / cloudSpacing) - 1;
  const lastCloudIdx = Math.ceil((cloudScroll + width) / cloudSpacing) + 1;

  for (let idx = firstCloudIdx; idx <= lastCloudIdx; idx++) {
    const cx = Math.round(idx * cloudSpacing - cloudScroll + ((idx * 97) % 120));
    const cy = 36 + (Math.abs(idx * 37) % 44);
    if (cy > groundScreenY - 190) continue;
    const cw = 76 + (Math.abs(idx * 23) % 28);
    fillRoundedRect(ctx, cx, cy + 8, cw, 20, 10, palette.cloud);
    fillFlatOval(ctx, cx + cw * 0.34, cy + 8, 17, 13, palette.cloud);
    fillFlatOval(ctx, cx + cw * 0.64, cy + 10, 14, 11, palette.cloud);
  }

  // 3. Only 2 super-clean, smooth, flat-color rounded hill curves near ground
  drawSmoothHillRibbon(ctx, groundScreenY, width, cameraX * 0.18, 62, 520, 0.4, palette.hillBack);
  drawSmoothHillRibbon(ctx, groundScreenY, width, cameraX * 0.3, 38, 390, 2.1, palette.hillFront);

  // 4. Clean flat bright-green grass ribbon + 100% solid flat terracotta earth (ZERO texture lines!)
  const gY = Math.round(groundScreenY);
  if (gY < height) {
    ctx.fillStyle = '#56c242';
    ctx.fillRect(0, gY, width, 10);
    ctx.fillStyle = '#3d992e';
    ctx.fillRect(0, gY + 10, width, 3);
    if (gY + 13 < height) {
      ctx.fillStyle = '#c78858';
      ctx.fillRect(0, gY + 13, width, height - (gY + 13));
    }
  }
}

function drawSmoothHillRibbon(
  ctx: Ctx,
  groundScreenY: number,
  width: number,
  scrollX: number,
  amplitude: number,
  wavelength: number,
  phaseOffset: number,
  color: string,
): void {
  const baseLift = amplitude * 0.65;
  if (hasPathApi(ctx)) {
    ctx.beginPath();
    ctx.moveTo(0, groundScreenY + 2);
    const step = 24;
    for (let sx = 0; sx <= width + step; sx += step) {
      const worldPhase = (sx + scrollX) / wavelength + phaseOffset;
      const hillY =
        groundScreenY -
        baseLift -
        Math.sin(worldPhase * Math.PI * 2) * (amplitude * 0.48) -
        Math.cos(worldPhase * Math.PI) * (amplitude * 0.2);
      ctx.lineTo(sx, Math.round(hillY));
    }
    ctx.lineTo(width + step, groundScreenY + 2);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    return;
  }

  ctx.fillStyle = color;
  ctx.fillRect(0, Math.round(groundScreenY - baseLift), width, Math.round(baseLift) + 2);
}

function drawFlatCoin(ctx: Ctx, x: number, y: number, timeSec: number): void {
  const spin = Math.abs(Math.cos(timeSec * 3.8 + x * 0.02));
  const rx = Math.max(3, Math.round(10 * (0.35 + spin * 0.65)));
  const bob = Math.sin(timeSec * 3.4 + x * 0.03) * 3;
  const cy = Math.round(y + bob);

  fillFlatOval(ctx, Math.round(x), cy + 2, rx, 11, '#d97706');
  fillFlatOval(ctx, Math.round(x), cy, rx, 11, '#fbbf24');
  if (rx >= 6) {
    fillRoundedRect(ctx, Math.round(x - 2), cy - 5, 4, 10, 2, '#fef08a');
  }
}

function drawFlatStar(
  ctx: Ctx,
  cx: number,
  cy: number,
  outerR: number,
  fill: string,
  rotation = 0,
): void {
  if (hasPathApi(ctx)) {
    const innerR = outerR * 0.46;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = rotation - Math.PI / 2 + (i * Math.PI) / 5;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    return;
  }
  ctx.fillStyle = fill;
  ctx.fillRect(Math.round(cx - outerR), Math.round(cy - outerR), outerR * 2, outerR * 2);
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

function drawAnswerBlock(
  ctx: Ctx,
  block: AnswerBlock,
  isAimed: boolean,
  timeSec: number,
): void {
  const c = ctx as CanvasRenderingContext2D;
  const bumpLift =
    block.bumpTimer > 0 ? Math.round(Math.sin((block.bumpTimer / 0.22) * Math.PI) * 14) : 0;
  const aimLift = isAimed && block.state === 'active' ? 4 : 0;
  const bx = Math.round(block.x);
  const by = Math.round(block.y - bumpLift - aimLift);
  const bw = block.width;
  const bh = block.height;
  const r = 12;

  // Aim Highlight ring + bouncing upward pointer beneath the block
  if (isAimed && block.state === 'active') {
    fillRoundedRect(ctx, bx - 5, by - 5, bw + 10, bh + 12, r + 4, 'rgba(16, 185, 129, 0.22)');
    strokeRoundedRect(ctx, bx - 4, by - 4, bw + 8, bh + 10, r + 3, '#10b981', 3);

    const bounce = Math.round(Math.sin(timeSec * 8) * 3.5);
    const pillW = 98;
    const pillH = 22;
    const pillX = Math.round(bx + (bw - pillW) / 2);
    const pillY = Math.round(by + bh + 11 + bounce);

    fillRoundedRect(ctx, pillX, pillY + 2, pillW, pillH, 11, '#047857');
    fillRoundedRect(ctx, pillX, pillY, pillW, pillH, 11, '#10b981');
    c.font = `800 11px ${FONT_STACK}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#ffffff';
    c.fillText('▲ NHẢY HÚC', Math.round(bx + bw / 2), Math.round(pillY + pillH / 2));
  }

  let bodyFill = '#fbbf24';
  let borderStroke = '#d97706';
  let bottomLip = '#b45309';
  let topHighlight = '#fef3c7';
  let textColor = '#1e293b';
  let badgeBg = '#1e293b';
  let badgeText = block.badge;
  let badgeColor = '#fbbf24';

  if (block.state === 'correct') {
    bodyFill = '#10b981';
    borderStroke = '#059669';
    bottomLip = '#047857';
    topHighlight = '#6ee7b7';
    textColor = '#ffffff';
    badgeBg = '#ffffff';
    badgeText = block.lockedOrder && block.orderIndex !== undefined ? `✓${block.lockedOrder}` : '✓';
    badgeColor = '#059669';
  } else if (block.state === 'wrong') {
    bodyFill = '#e2e8f0';
    borderStroke = '#94a3b8';
    bottomLip = '#cbd5e1';
    topHighlight = '#f1f5f9';
    textColor = '#64748b';
    badgeBg = '#fee2e2';
    badgeText = '✗';
    badgeColor = '#ef4444';
  } else if (block.wrongFlashTimer > 0) {
    bodyFill = '#fee2e2';
    borderStroke = '#ef4444';
    bottomLip = '#b91c1c';
    topHighlight = '#ffffff';
    textColor = '#991b1b';
    badgeBg = '#ef4444';
    badgeText = '✗';
    badgeColor = '#ffffff';
  }

  // Flat 0 4px 0 solid Mario bottom lip
  fillRoundedRect(ctx, bx, by + 4, bw, bh, r, bottomLip);
  // Main block body
  fillRoundedRect(ctx, bx, by, bw, bh, r, bodyFill);
  // Crisp inner top highlight ribbon
  fillRoundedRect(ctx, bx + 4, by + 3, bw - 8, 5, 3, topHighlight);
  // Crisp 3px border
  strokeRoundedRect(ctx, bx, by, bw, bh, r, borderStroke, block.state === 'wrong' ? 2 : 3);

  // Subtle Mario corner bolts on active gold block
  if (block.state === 'active' && block.wrongFlashTimer <= 0) {
    ctx.fillStyle = '#d97706';
    ctx.fillRect(bx + 6, by + 6, 3, 3);
    ctx.fillRect(bx + bw - 9, by + 6, 3, 3);
    ctx.fillRect(bx + 6, by + bh - 9, 3, 3);
    ctx.fillRect(bx + bw - 9, by + bh - 9, 3, 3);
  }

  // Compact badge pill on left of block
  const badgeW = badgeText.length > 1 ? 26 : 22;
  const badgeH = 22;
  const badgeX = bx + 8;
  const badgeY = Math.round(by + (bh - badgeH) / 2);
  fillRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 7, badgeBg);

  c.font = `800 12px ${FONT_STACK}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = badgeColor;
  c.fillText(badgeText, Math.round(badgeX + badgeW / 2), Math.round(badgeY + badgeH / 2 + 0.5));

  // Subtle '?' corner tag on active block
  if (block.state === 'active' && block.wrongFlashTimer <= 0) {
    c.font = `800 11px ${FONT_STACK}`;
    c.textAlign = 'right';
    c.fillStyle = 'rgba(146, 64, 14, 0.45)';
    c.fillText('?', bx + bw - 7, by + 13);
  }

  // Auto-sized crisp answer text so it NEVER overflows the block!
  const textAreaLeft = badgeX + badgeW + 6;
  const textAreaWidth = Math.max(40, bx + bw - 8 - textAreaLeft);
  const textCenterX = Math.round(textAreaLeft + textAreaWidth / 2);

  let fontSize = 17;
  c.font = `800 ${fontSize}px ${FONT_STACK}`;
  if (measureTextWidth(ctx, block.label, fontSize) > textAreaWidth) {
    fontSize = 15;
    c.font = `800 ${fontSize}px ${FONT_STACK}`;
  }

  if (measureTextWidth(ctx, block.label, fontSize) <= textAreaWidth) {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = textColor;
    c.fillText(block.label, textCenterX, Math.round(by + bh / 2 + 1));
  } else {
    fontSize = 13;
    c.font = `800 ${fontSize}px ${FONT_STACK}`;
    const lines = wrapTextLines(ctx, block.label, textAreaWidth, fontSize, 2);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = textColor;
    if (lines.length === 1) {
      c.fillText(lines[0], textCenterX, Math.round(by + bh / 2 + 1));
    } else {
      c.fillText(lines[0], textCenterX, Math.round(by + bh / 2 - 7));
      c.fillText(lines[1], textCenterX, Math.round(by + bh / 2 + 8));
    }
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

function drawBayMonster(ctx: Ctx, world: StageWorldState, m: Monster): void {
  if (m.defeated && m.hurtTimer <= 0) return;

  const strike = m.counterAttackTimer > 0 ? Math.sin((m.counterAttackTimer / 0.36) * Math.PI) * 34 : 0;
  const shake = m.hurtTimer > 0 ? Math.sin(m.hurtTimer * 95) * 9 : 0;
  const mx = Math.round(center(m) + shake - strike);
  const footY = Math.round(bottom(m));

  const c = ctx as CanvasRenderingContext2D;
  c.save();
  if (m.defeated && m.hurtTimer > 0) {
    c.globalAlpha = clamp(m.hurtTimer / 0.34, 0, 1);
  }

  drawFootShadow(ctx, mx, world.groundY, footY, m.isBoss ? 40 : 28, m.isBoss ? 7 : 5);
  monster(
    ctx,
    m.spriteId,
    mx,
    footY,
    m.width,
    world.timeSec,
    m.hurtTimer > 0 && Math.ceil(m.hurtTimer * 24) % 2 === 0,
  );

  if (!m.defeated) {
    const visH = monsterVisualHeight(m.width);
    const labelY = footY - visH - 16;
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
      drawBossCrown(ctx, mx, pillY - 11 + Math.sin(world.timeSec * 4) * 2);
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

  drawFlatStar(ctx, poleX + 20, flagTopY + flagH / 2, 7, '#fef08a');

  if (reached) {
    c.font = `800 12px ${FONT_STACK}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    fillRoundedRect(ctx, poleX - 44, topY - 36, 88, 22, 11, '#10b981');
    c.fillStyle = '#ffffff';
    c.fillText('VỀ ĐÍCH!', poleX, topY - 25);
  }
}

function drawHero(ctx: Ctx, world: StageWorldState): void {
  const p = world.player;
  const px = Math.round(center(p));
  const footY = Math.round(bottom(p));

  const pose: Pose = p.hurtTimer > 0
    ? 'hurt'
    : p.attackTimer > 0
      ? 'attack'
      : !p.grounded
        ? p.vy < 0
          ? 'jump'
          : 'fall'
        : Math.abs(p.vx) > 15
          ? 'run'
          : 'idle';

  drawFootShadow(ctx, px, world.groundY, footY, 22, 5);
  knight(
    ctx,
    world.playerAvatarId,
    px,
    footY,
    world.timeSec,
    pose,
    p.facing,
    p.hurtTimer > 0 && Math.ceil(p.hurtTimer * 22) % 2 === 0,
  );
}

function drawProjectilesAndEffects(ctx: Ctx, world: StageWorldState): void {
  const c = ctx as CanvasRenderingContext2D;

  for (const proj of world.projectiles) {
    if (!proj.active) continue;
    drawFlatStar(ctx, proj.x - 10, proj.y + 3, 7, 'rgba(251, 191, 36, 0.45)', world.timeSec * 6);
    drawFlatStar(ctx, proj.x, proj.y, 14, '#fbbf24', world.timeSec * 12);
    drawFlatStar(ctx, proj.x, proj.y, 7, '#fef9c3', world.timeSec * 12);
  }

  for (const pt of world.particles) {
    c.save();
    c.globalAlpha = clamp(pt.life * 2, 0, 1);
    if (pt.kind === 'star') {
      drawFlatStar(ctx, pt.x, pt.y, 6, pt.color, pt.life * 8);
    } else {
      fillFlatOval(ctx, Math.round(pt.x), Math.round(pt.y), 4, 4, pt.color);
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
 * Clamped cleanly inside screen bounds so it never clips off the edges or touches `[?]` blocks.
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

  // Center horizontally above active bay's [?] blocks, clamped cleanly within viewport
  const bayBlocksCenterScreenX =
    bay.blocks.length > 0
      ? (bay.blocks[0].x + bay.blocks[bay.blocks.length - 1].x + bay.blocks[0].width) / 2 - cameraX
      : (bay.startX + bay.endX) / 2 - cameraX;

  const signX = Math.round(
    clamp(bayBlocksCenterScreenX - signW / 2, 16, Math.max(16, viewWidth - signW - 16)),
  );

  // Float high in calm upper sky (y ~ 66..158), guaranteed >= 24px above [?] blocks!
  const blockScreenY = (bay.blocks[0]?.y ?? 248) - cameraY;
  const maxSignTop = Math.max(12, blockScreenY - signH - 22);
  const signY = Math.round(Math.min(66, maxSignTop));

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
    bay.question.questionType === 'word_order'
      ? `Nhảy húc theo thứ tự câu (1 → ${bay.wordOrderChunks.length})`
      : bay.question.questionType === 'fill_blank'
        ? 'Nhảy húc khối [?] đúng từ vựng'
        : 'Nhảy húc khối [?] mang đáp án đúng';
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

  // 1. Screen-space zero-texture flat-pastel sky, sparse clouds, 2 soft rounded hills & solid grass/earth
  drawFlatPastelBackdrop(ctx, world.theme, view.x, groundScreenY, width, height);

  const visible = (worldX: number, pad = 180) =>
    worldX >= view.x - pad && worldX <= view.x + width + pad;

  const activeBay = world.bays[clamp(world.activeBayIndex, 0, Math.max(0, world.bays.length - 1))];
  const aimedBlock = findAimedActiveBlock(world, activeBay);

  // 2. World-space gameplay layer
  ctx.save();
  ctx.translate(-view.x, -view.y);

  for (const coinItem of world.coins) {
    if (!coinItem.collected && visible(coinItem.x, 40)) {
      drawFlatCoin(ctx, coinItem.x, coinItem.y, world.timeSec);
    }
  }

  for (const bay of world.bays) {
    if (bay.endX < view.x - 220 || bay.startX > view.x + width + 220) continue;

    for (const block of bay.blocks) {
      if (visible(block.x + block.width / 2, 120)) {
        drawAnswerBlock(ctx, block, aimedBlock?.id === block.id, world.timeSec);
      }
    }

    if (visible(bay.gateX, 80)) {
      drawBarrierGate(ctx, bay, world.groundY);
    }

    if (visible(center(bay.monster), 160)) {
      drawBayMonster(ctx, world, bay.monster);
    }
  }

  if (visible(world.goalFlag.x, 180)) {
    drawGoalFlagpole(
      ctx,
      world.goalFlag,
      world.flagSlideProgress,
      world.reachedGoalFlag,
      world.timeSec,
    );
  }

  drawHero(ctx, world);
  drawProjectilesAndEffects(ctx, world);
  ctx.restore();

  // 3. Screen-space Crystal-Clear Sky Question Sign for the active bay
  if (activeBay && !world.reachedGoalFlag && !activeBay.completed) {
    drawSkyQuestionSign(ctx, activeBay, world.bays.length, view.x, view.y, width, height);
  }
}

/**
 * Clean flat-pastel Mario demo preview for the Start Screen (`KingdomGate`).
 * Zero oak-tree/cottage texture clutter — shows a joyful Knight running & bonking [?] Answer Blocks!
 */
export function renderTitleBackgroundPreview(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  selectedAvatarId: string,
  width: number,
  height: number,
): void {
  ctx.imageSmoothingEnabled = false;
  if (width <= 0 || height <= 0) return;
  preloadWorldAssets();

  const t = Math.max(0, timeSec);
  const groundScreenY = Math.round(height * 0.8);
  const scrollX = t * 135;

  drawFlatPastelBackdrop(ctx, 'school_meadow', scrollX, groundScreenY, width, height);

  ctx.save();
  const period = 680;
  const phase = scrollX % period;
  const heroX = Math.round(width * 0.22);

  // Jump cycle aligned cleanly with passing under Block B every `period`
  const cycleT = phase / 135;
  const jumpWindow = cycleT >= 1.15 && cycleT <= 1.75;
  const jumpNorm = jumpWindow ? (cycleT - 1.15) / 0.6 : 0;
  const jumpHeight = jumpWindow ? Math.sin(jumpNorm * Math.PI) * 96 : 0;
  const bonkedNow = jumpWindow && jumpNorm >= 0.45;

  for (let i = -1; i <= Math.ceil(width / period) + 1; i++) {
    const groupX = Math.round(heroX + i * period - phase);
    const blockY = groundScreenY - 166;
    const demoLabels = ['am', 'goes', 'are'];

    for (let b = 0; b < 3; b++) {
      const isTargetB = i === 0 && b === 1;
      const demoBlock: AnswerBlock = {
        id: `demo-${i}-${b}`,
        bayIndex: 0,
        optionIndex: b,
        badge: ['A', 'B', 'C'][b],
        label: demoLabels[b],
        value: demoLabels[b],
        isCorrect: b === 1,
        lockedOrder: isTargetB && bonkedNow ? 1 : null,
        state: isTargetB && bonkedNow ? 'correct' : 'active',
        wrongTried: false,
        wrongTriedAtStep: -1,
        wrongFlashTimer: 0,
        bumpTimer: isTargetB && jumpWindow && jumpNorm >= 0.42 && jumpNorm <= 0.68 ? 0.11 : 0,
        x: groupX + 40 + b * 144,
        y: blockY,
        width: 120,
        height: 50,
      };
      if (demoBlock.x + demoBlock.width >= -40 && demoBlock.x <= width + 40) {
        drawAnswerBlock(ctx, demoBlock, false, t);
      }
    }

    for (let cIdx = 0; cIdx < 3; cIdx++) {
      const cx = groupX - 96 + cIdx * 34;
      if (cx >= -20 && cx <= width + 20) {
        drawFlatCoin(ctx, cx, groundScreenY - 36, t + cIdx);
      }
    }

    const mobX = groupX + 510;
    if (mobX >= -80 && mobX <= width + 80) {
      drawFootShadow(ctx, mobX, groundScreenY, groundScreenY, 26, 5);
      monster(
        ctx,
        Math.abs(i) % 2 === 0 ? 'friendly-slime' : 'present-simple-dragon',
        mobX,
        groundScreenY,
        76,
        t,
      );
    }

    if (i === 0 && bonkedNow) {
      const boltProg = clamp((jumpNorm - 0.45) / 0.55, 0, 1);
      const sx = groupX + 40 + 144 + 60;
      const sy = blockY + 20;
      const tx = mobX;
      const ty = groundScreenY - 40;
      drawFlatStar(
        ctx,
        sx + (tx - sx) * boltProg,
        sy + (ty - sy) * boltProg - Math.sin(boltProg * Math.PI) * 24,
        13,
        '#fbbf24',
        t * 10,
      );
    }
  }

  const pose: Pose = jumpHeight > 2 ? (jumpNorm < 0.5 ? 'jump' : 'fall') : 'run';
  drawFootShadow(ctx, heroX, groundScreenY, groundScreenY - jumpHeight, 22, 5);
  knight(ctx, selectedAvatarId, heroX, Math.round(groundScreenY - jumpHeight), t, pose, 1);
  ctx.restore();
}

/**
 * Lightweight flat-pastel legacy village renderer kept for backward compatibility.
 */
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
  drawFlatPastelBackdrop(ctx, 'village', view.x, groundScreenY, width, height);

  ctx.save();
  ctx.translate(-view.x, -view.y);
  const p = world.player;
  const pose: Pose = !p.grounded ? (p.vy < 0 ? 'jump' : 'fall') : Math.abs(p.vx) > 10 ? 'run' : 'idle';
  drawFootShadow(ctx, center(p), world.groundY, bottom(p), 22, 5);
  knight(ctx, world.playerAvatarId, center(p), bottom(p), world.timeSec, pose, p.facing);
  ctx.restore();
}
