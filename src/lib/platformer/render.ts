import { camera } from './camera';
import { bottom, center, clamp, monsterHop, playerPose } from './physics';
import { drawCoin, drawTerrain } from './pixel-tiles';
import { knight, monster, monsterVisualHeight, type Pose } from './pixel-sprites';
import { stamp, type CanvasContext as Ctx } from './sprite-cache';
import type {
  AnswerBlock,
  BiomeThemeId,
  Box,
  CommonWorld,
  PlayerDeathState,
  QuestionBay,
  StageWorldState,
  TypingPedestal,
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

  const ground = Math.round(groundScreenY);
  drawTerrain(ctx, theme, 0, ground, Math.ceil(width), Math.ceil(height - ground), Math.round(cameraX));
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

function drawHoppingMonster(
  ctx: Ctx, sprite: string, x: number, ground: number, size: number, time: number,
  active = true, flash = false,
) {
  const { lift, squash } = monsterHop(time, active);
  const radius = Math.round(size / 3) + squash - Math.round(lift * 0.55);
  ctx.fillStyle = lift > 8 ? 'rgba(27,18,45,0.10)' : 'rgba(27,18,45,0.21)';
  ctx.fillRect(x - radius, ground, radius * 2, 4);
  ctx.fillRect(x - radius + 6, ground - 2, radius * 2 - 12, 2);
  ctx.fillRect(x - radius + 6, ground + 4, radius * 2 - 12, 2);
  monster(ctx, sprite, x, ground - lift, size, time, flash, squash);
  return ground - lift - monsterVisualHeight(size) + squash;
}

function drawBayMonster(ctx: Ctx, bay: QuestionBay, timeSec: number): void {
  const m = bay.monster;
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

  const top = drawHoppingMonster(
    ctx, m.spriteId, mx, footY, m.width, timeSec + bay.index * 0.25,
    !m.defeated && !m.hurtTimer && !m.counterAttackTimer,
    m.hurtTimer > 0 && Math.ceil(m.hurtTimer * 24) % 2 === 0,
  );

  if (!m.defeated) {
    const labelY = top - 16;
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

function drawHero(ctx: Ctx, world: CommonWorld): void {
  const p = world.player;
  const px = Math.round(center(p));
  const footY = Math.round(bottom(p));

  const pose = playerPose(p);
  drawFootShadow(ctx, px, world.groundY, footY, 22, 5);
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
    p.animState === pose ? p.animFrame : undefined,
  );
}

function drawDyingHero(ctx: Ctx, world: StageWorldState, death: PlayerDeathState): void {
  const p = world.player;
  const frozen = death.phase === 'freeze';
  const t = death.bounceElapsedSec;
  const shake = frozen && death.elapsedSec < 0.24 ? Math.round(Math.sin(death.elapsedSec * 68) * 3) : 0;
  const px = Math.round(center(p)) + shake;
  const footY = Math.round(bottom(p));
  const spin = -(0.22 + t * 5.4) * p.facing;
  const flash = frozen && death.elapsedSec < 0.11;
  knight(ctx, world.playerAvatarId, px, footY, world.timeSec, 'die', p.facing, flash, false, 0, spin);

  if (frozen || (t > 0.16 && t < 0.56)) {
    // Follow the helmet with a short angular lag as the knight turns at the apex.
    const angle = frozen ? spin : spin + 0.32 * p.facing;
    const cx = px + Math.sin(angle) * 50;
    const cy = footY - 39 - Math.cos(angle) * 50;
    const orbit = death.elapsedSec * 13;
    for (const side of [-1, 1]) {
      const x = cx + side * Math.cos(orbit) * (frozen ? 19 : 12);
      const y = cy + side * Math.sin(orbit) * 7;
      drawFlatStar(ctx, x, y, frozen ? 8 : 5, side === 1 ? '#fbbf24' : '#fef08a', orbit * side);
    }
  }
}

function drawProjectilesAndEffects(ctx: Ctx, world: StageWorldState, timeSec: number): void {
  for (const proj of world.projectiles) {
    if (!proj.active) continue;
    drawFlatStar(ctx, proj.x - 10, proj.y + 3, 7, 'rgba(251, 191, 36, 0.45)', timeSec * 6);
    drawFlatStar(ctx, proj.x, proj.y, 14, '#fbbf24', timeSec * 12);
    drawFlatStar(ctx, proj.x, proj.y, 7, '#fef9c3', timeSec * 12);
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
  for (const coin of world.coins) {
    if (!coin.collected && coin.x >= viewX - 16 && coin.x <= viewX + width + 16) {
      drawCoin(ctx, coin.x, coin.y, timeSec);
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

  drawFlatPastelBackdrop(ctx, world.theme, view.x, groundScreenY, width, height);

  const visible = (worldX: number, pad = 180) =>
    worldX >= view.x - pad && worldX <= view.x + width + pad;

  const activeBay = world.bays[clamp(world.activeBayIndex, 0, Math.max(0, world.bays.length - 1))];
  const death = world.deathAnim;
  const aimedBlock = death ? null : findAimedActiveBlock(world, activeBay);
  const sceneTime = world.timeSec - (death?.elapsedSec ?? 0);

  // 2. World-space gameplay layer
  ctx.save();
  ctx.translate(-view.x, -view.y);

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
  drawFlatPastelBackdrop(ctx, 'village', view.x, groundScreenY, width, height);

  ctx.save();
  ctx.translate(-view.x, -view.y);
  drawPlatformsAndCoins(ctx, world, 'village', view.x, width);
  const npc = world.teacherNpc;
  knight(ctx, 'teacher', center(npc), bottom(npc), world.timeSec, 'idle', 1, false, true);
  drawHero(ctx, world);
  drawParticles(ctx, world);
  ctx.restore();
}
