import { prop } from './props';
import { stamp, type CanvasContext as Ctx } from './sprite-cache';
import type { BiomeThemeId, Platform } from './types';
import { getBgImage, getPropImage, type WorldBgId } from './world-assets';

interface BiomePalette {
  sky: string;
  horizon: string;
  mist: string;
  far: string;
  near: string;
  turfTop: string;
  turfMid: string;
  turfShadow: string;
  brick: string;
  brickHi: string;
  brickShade: string;
  magic: string;
  haze: string;
  beam: string;
  tint: string | null;
  mote: string;
  fgSilhouette: string;
}

const BIOMES: Record<BiomeThemeId, BiomePalette> = {
  village: {
    sky: '#51b4f5', horizon: '#ffedba', mist: '#fffdf0', far: '#7e9bc9', near: '#5cb87c',
    turfTop: '#b6f26d', turfMid: '#6cc24a', turfShadow: '#2e6930',
    brick: '#a86544', brickHi: '#d48d62', brickShade: '#54323b',
    magic: '#6aeaff', haze: 'rgba(255, 244, 214, 0.12)', beam: 'rgba(255, 246, 198, 0.10)',
    tint: null, mote: '#fff2a6', fgSilhouette: '#112419',
  },
  school_meadow: {
    sky: '#479bfa', horizon: '#fff7cf', mist: '#fffffb', far: '#7297b5', near: '#6fc269',
    turfTop: '#c4f772', turfMid: '#74c947', turfShadow: '#2f6d31',
    brick: '#b37148', brickHi: '#df9b6a', brickShade: '#5b3744',
    magic: '#ffd457', haze: 'rgba(255, 246, 214, 0.13)', beam: 'rgba(255, 244, 184, 0.11)',
    tint: 'rgba(255, 242, 186, 0.06)', mote: '#fff3a8', fgSilhouette: '#12261a',
  },
  haunted_castle: {
    sky: '#221e4f', horizon: '#9d6b99', mist: '#a597d6', far: '#4e4073', near: '#352f59',
    turfTop: '#b8aed1', turfMid: '#7a6e99', turfShadow: '#3f3659',
    brick: '#61537d', brickHi: '#8879a8', brickShade: '#2e2745',
    magic: '#cd8cff', haze: 'rgba(182, 152, 235, 0.10)', beam: 'rgba(196, 174, 255, 0.07)',
    tint: 'rgba(42, 26, 88, 0.30)', mote: '#d8b4fe', fgSilhouette: '#120f24',
  },
  crystal_forest: {
    sky: '#144875', horizon: '#49e6bf', mist: '#7de6d7', far: '#217d85', near: '#16696b',
    turfTop: '#8cf7be', turfMid: '#3dc28b', turfShadow: '#1b6356',
    brick: '#43787a', brickHi: '#6aa6a6', brickShade: '#203d4a',
    magic: '#56ffde', haze: 'rgba(130, 250, 224, 0.10)', beam: 'rgba(128, 255, 232, 0.08)',
    tint: 'rgba(14, 92, 98, 0.28)', mote: '#7efce8', fgSilhouette: '#0b2226',
  },
  dragon_cavern: {
    sky: '#32183f', horizon: '#ff7b3d', mist: '#ffb34d', far: '#7d3142', near: '#4d2337',
    turfTop: '#ffcd75', turfMid: '#c96b3b', turfShadow: '#63292d',
    brick: '#59394d', brickHi: '#85576c', brickShade: '#2a1a30',
    magic: '#ff8056', haze: 'rgba(255, 138, 76, 0.10)', beam: 'rgba(255, 166, 94, 0.08)',
    tint: null, mote: '#ff9e5e', fgSilhouette: '#1a0d18',
  },
  lightning_tower: {
    sky: '#1f225c', horizon: '#8896eb', mist: '#c6d4ff', far: '#4b4385', near: '#39316e',
    turfTop: '#a6fcff', turfMid: '#5ca4d6', turfShadow: '#2f4d7d',
    brick: '#6d7ba8', brickHi: '#9cb0de', brickShade: '#34365e',
    magic: '#69f1ff', haze: 'rgba(156, 198, 255, 0.10)', beam: 'rgba(148, 226, 255, 0.08)',
    tint: 'rgba(24, 42, 112, 0.30)', mote: '#8cf4ff', fgSilhouette: '#0e1329',
  },
  royal_citadel: {
    sky: '#9e3356', horizon: '#ffd97d', mist: '#ffe7a6', far: '#9c4b65', near: '#78324e',
    turfTop: '#ffe680', turfMid: '#d94862', turfShadow: '#7a2239',
    brick: '#c99b68', brickHi: '#f2cb96', brickShade: '#6e3447',
    magic: '#ffd744', haze: 'rgba(255, 232, 178, 0.12)', beam: 'rgba(255, 234, 166, 0.11)',
    tint: null, mote: '#ffe074', fgSilhouette: '#1f1021',
  },
};

export const magic = (theme: BiomeThemeId) => BIOMES[theme].magic;

export function rect(c: Ctx, color: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function sparkle(c: Ctx, x: number, y: number, color: string, s = 2) {
  rect(c, color, x - s * 2, y, 5 * s, s);
  rect(c, color, x, y - s * 2, s, 5 * s);
}

function cloud(c: Ctx, x: number, y: number, color: string, scale: number) {
  const slices = [[8, 7], [6, 11], [5, 16], [2, 21], [1, 24], [0, 25], [3, 20]];
  slices.forEach(([left, width], i) =>
    rect(c, color, x + left * scale, y + i * scale, width * scale, scale),
  );
}

export function banner(c: Ctx, x: number, y: number, time: number, scale: number) {
  for (let i = 0; i < 12; i++) {
    const dy = Math.round(Math.sin(time * 5 - i * 0.55)) * scale;
    const h = (9 - Math.max(0, i - 7)) * scale;
    rect(c, i % 6 < 3 ? '#cf2c58' : '#f34a55', x + i * scale, y + dy, scale, h);
    rect(c, '#ffda60', x + i * scale, y + dy + h - scale, scale, scale);
  }
  sparkle(c, x + 4 * scale, y + scale * 4, '#fff4aa', scale);
}

function fallbackTree(c: Ctx, x: number, foot: number, pink: boolean, forest: boolean) {
  const palette = forest
    ? { l: '#69edbb', m: '#28b998', s: '#19617a' }
    : pink
      ? { l: '#fff0cd', m: '#ffabc1', s: '#ce628c' }
      : { l: '#c0ed58', m: '#62c751', s: '#22815e' };
  stamp(c, 'tree' + pink + forest, 24, x, foot, forest ? 206 : 146, palette, paint => {
    paint(5, 11, [
      'do........od', '.do......od', '..doo..ood', '...dooodd', '....dood',
      '....dood', '....dood', '....dood', '....dood', '...ddoood', '..ddoodood', '.dddooodddd',
    ]);
    paint(1, 1, [
      '.........llll', '.......lllllmmm', '......llmlmmmmms', '....llmmmmmmmmmmll', '...llllmmmmmlmmlllm',
      '...llmmmmmmsmmmmmmms', '..mmmmmssmmssmmmsmms', '.llmmssmlmmmmmssmmsss', 'lllmmmmllmmmmmmlmmmllm',
      'lmmmlmmmmmsssmmmmmmlmm', 'mmmmmmsmmssssmmmssmmms', '.mssmssss..ssssmmssms', '..sssss......sssss',
    ]);
  });
}

function bgKeyForTheme(theme: BiomeThemeId): WorldBgId {
  if (theme === 'village' || theme === 'school_meadow') return 'village-sky';
  if (theme === 'royal_citadel') return 'royal-citadel';
  return 'dragon-cavern';
}

/**
 * Draws an image tiled seamlessly across the horizontal viewport by mirroring odd tile indices
 * (`scaleX(-1)`), eliminating any horizontal seam lines.
 */
function drawMirroredParallaxStrip(
  c: Ctx,
  img: HTMLImageElement,
  scrollX: number,
  topY: number,
  tileW: number,
  tileH: number,
  viewW: number,
) {
  if (typeof c.drawImage !== 'function' || tileW <= 4 || tileH <= 4) return;
  const firstIdx = Math.floor(scrollX / tileW) - 1;
  const lastIdx = Math.ceil((scrollX + viewW) / tileW) + 1;
  for (let idx = firstIdx; idx <= lastIdx; idx++) {
    const drawX = Math.round(idx * tileW - scrollX);
    if (drawX + tileW < -2 || drawX > viewW + 2) continue;
    const mirrored = ((idx % 2) + 2) % 2 === 1;
    if (mirrored) {
      c.save();
      c.translate(drawX + tileW + 1, Math.round(topY));
      c.scale(-1, 1);
      c.drawImage(img, 0, 0, tileW + 2, Math.round(tileH));
      c.restore();
    } else {
      c.drawImage(img, drawX, Math.round(topY), tileW + 2, Math.round(tileH));
    }
  }
}

function drawVolumetricSunbeams(
  c: Ctx,
  pal: BiomePalette,
  time: number,
  cameraX: number,
  width: number,
  height: number,
) {
  if (
    typeof c.createLinearGradient !== 'function' ||
    typeof c.beginPath !== 'function' ||
    typeof c.moveTo !== 'function'
  ) {
    return;
  }
  c.save();
  const drift = (cameraX * 0.06) % 340;
  for (let i = 0; i < 4; i++) {
    const baseX = ((i * 330 - drift + width * 0.12) % (width + 420)) - 140;
    const pulse = 0.65 + 0.35 * Math.sin(time * 0.8 + i * 1.7);
    const beamW = 82 + (i % 2) * 44;
    const slant = height * 0.42;
    const grad = c.createLinearGradient(baseX, 0, baseX + slant * 0.5, height * 0.92);
    grad.addColorStop(0, pal.beam);
    grad.addColorStop(0.65, pal.haze);
    grad.addColorStop(1, 'rgba(255, 248, 220, 0)');
    c.globalAlpha = pulse;
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(baseX, -10);
    c.lineTo(baseX + beamW, -10);
    c.lineTo(baseX + beamW * 1.85 + slant, height);
    c.lineTo(baseX + slant * 0.82, height);
    c.closePath();
    c.fill();
  }
  c.restore();
}

/**
 * Renders Planes 1 (0.10x Far Sky & Castle), 2 (0.32x Mid-Hills & Windmill + Atmospheric Haze),
 * and 3 (0.68x Near Cottages, Statues & Background Woodland).
 */
export function scenery(
  c: Ctx,
  theme: BiomeThemeId,
  time: number,
  cameraX: number,
  ground: number,
  width: number,
  height: number,
) {
  const pal = BIOMES[theme];
  const sunny = theme === 'village' || theme === 'school_meadow';
  const cave = theme === 'dragon_cavern';
  const forest = theme === 'crystal_forest';
  const royal = theme === 'royal_citadel';
  const outdoorHills = sunny || forest || royal || theme === 'haunted_castle';

  // Base sky fill (guarantees zero gaps at extreme aspect ratios + headless test coverage)
  rect(c, pal.sky, 0, 0, width + 2, height + 2);

  // ── PLANE 1 (0.10x): Far Sky & Castle Illustrated Backdrop ──
  const bgImg = getBgImage(bgKeyForTheme(theme));
  if (bgImg && typeof c.drawImage === 'function') {
    const bgH = Math.max(height + 16, Math.round(ground + height * 0.24));
    const bgW = Math.max(320, Math.round(bgH * (1280 / 720)));
    const bgTop = Math.min(0, Math.round(ground - bgH * 0.80));
    drawMirroredParallaxStrip(c, bgImg, cameraX * 0.10, bgTop, bgW, bgH, width);
    if (pal.tint) {
      rect(c, pal.tint, 0, 0, width + 2, height + 2);
    }
  } else {
    // Procedural fallback during SSR / Vitest / initial 50ms asset decode
    for (let i = 1; i <= 18; i++) {
      c.globalAlpha = i / 18;
      rect(c, pal.horizon, 0, Math.floor((ground * (i - 1)) / 18), width + 1, Math.ceil(ground / 18));
    }
    c.globalAlpha = 0.72;
    for (let i = -1; i < width / 215 + 2; i++) {
      const x = i * 215 - ((cameraX * 0.10 + time * 8) % 215);
      cloud(c, x, ground * 0.16 + (i % 3) * 29, pal.mist, 4);
      cloud(c, x + 85, ground * 0.42 + (i % 2) * 18, pal.mist, 3);
    }
    c.globalAlpha = 1;
  }

  // Subtle diagonal volumetric golden/biome sunbeams across Plane 1
  drawVolumetricSunbeams(c, pal, time, cameraX, width, height);

  // ── PLANE 2 (0.32x): Mid-Ground Hills & Windmill + Atmospheric Haze ──
  const hillsImg = outdoorHills ? getBgImage('mid-hills') : null;
  if (hillsImg && typeof c.drawImage === 'function') {
    const hillsH = Math.max(320, Math.min(620, Math.round(height * 0.72)));
    const hillsW = Math.round(hillsH * (1280 / 720));
    const hillsTop = Math.round(ground + 46 - hillsH);
    drawMirroredParallaxStrip(c, hillsImg, cameraX * 0.32, hillsTop, hillsW, hillsH, width);
    // Extend deep meadow base below hillsTop + hillsH if camera pans down
    if (hillsTop + hillsH < height) {
      rect(c, '#233b22', 0, hillsTop + hillsH - 2, width + 2, height - (hillsTop + hillsH) + 4);
    }
    if (!sunny && pal.tint) {
      c.globalAlpha = 0.42;
      rect(c, pal.tint, 0, Math.max(0, hillsTop), width + 2, height - Math.max(0, hillsTop));
      c.globalAlpha = 1;
    }
  } else {
    // Parallax cavern crags / storm battlements / fallback hills at 0.32x
    const scroll = Math.round(cameraX * 0.32);
    const step = 12;
    for (let i = -step; i < width + step; i += step) {
      const wx = i + scroll - (scroll % step);
      const wave = Math.sin(wx / 78) + 0.55 * Math.sin(wx / 35);
      const peak = Math.abs((wx % 220) - 110);
      const rise = cave ? peak * 1.35 : 58 + wave * 22;
      const y = ground - Math.round(rise / 4) * 4;
      const px = i - (scroll % step);
      rect(c, pal.far, px, y, step, height - y + 2);
      if (cave && peak < 68) rect(c, '#ff703c', px, y + 10, step, 4);
    }
  }

  // Atmospheric depth haze separating distant landscape from near village & playable stage
  rect(c, pal.haze, 0, Math.max(0, Math.round(ground - height * 0.46)), width + 2, Math.round(height * 0.52));

  // ── PLANE 3 (0.68x): Near Village Cottages & Background Woodland ──
  const cottageImg = getPropImage('cottage');
  const treeImg = getPropImage('oak-tree');
  const statueImg = getPropImage('throne-statue');
  const span3 = 440;
  const scroll3 = cameraX * 0.68;
  const startCell = Math.floor(scroll3 / span3) - 1;
  const endCell = Math.ceil((scroll3 + width) / span3) + 1;

  for (let cell = startCell; cell <= endCell; cell++) {
    const baseX = Math.round(cell * span3 - scroll3);
    const odd = ((cell % 2) + 2) % 2 === 1;

    if (sunny || forest || theme === 'haunted_castle') {
      // Background woodland oak trees at varied depths & scales
      const treeX = baseX + (odd ? 88 : 64);
      const treeH = forest ? 228 : odd ? 196 : 172;
      if (treeImg && typeof c.drawImage === 'function') {
        const treeW = Math.round(treeImg.naturalWidth * (treeH / treeImg.naturalHeight));
        c.save();
        c.globalAlpha = sunny ? 0.90 : 0.72;
        if (odd) {
          c.translate(treeX + Math.round(treeW / 2), Math.round(ground + 10 - treeH));
          c.scale(-1, 1);
          c.drawImage(treeImg, 0, 0, treeW, treeH);
        } else {
          c.drawImage(treeImg, treeX - Math.round(treeW / 2), Math.round(ground + 10 - treeH), treeW, treeH);
        }
        c.restore();
      } else {
        fallbackTree(c, treeX, ground + 6, theme === 'village' && !odd, forest);
      }
    }

    // Cozy half-timbered cottages in Village & School Meadow (with warm window glow + chimney wisps)
    if (sunny && cottageImg && typeof c.drawImage === 'function') {
      if (theme === 'village' || !odd) {
        const cotH = theme === 'village' ? (odd ? 178 : 194) : 168;
        const cotW = Math.round(cottageImg.naturalWidth * (cotH / cottageImg.naturalHeight));
        const cotX = baseX + 278;
        const cotTop = Math.round(ground + 10 - cotH);

        // Soft warm golden hearth glow behind cottage windows
        if (typeof c.createRadialGradient === 'function') {
          const glow = c.createRadialGradient(
            cotX, cotTop + cotH * 0.65, 8,
            cotX, cotTop + cotH * 0.65, cotW * 0.62,
          );
          glow.addColorStop(0, 'rgba(255, 212, 108, 0.28)');
          glow.addColorStop(1, 'rgba(255, 212, 108, 0)');
          c.fillStyle = glow;
          c.fillRect(cotX - cotW, cotTop, cotW * 2, cotH + 16);
        }

        // Gentle drifting chimney smoke motes
        for (let s = 0; s < 3; s++) {
          const phase = (time * 0.45 + s * 0.33 + cell * 0.17) % 1;
          c.globalAlpha = (1 - phase) * 0.28;
          const sx = cotX - cotW * 0.22 + Math.sin(time * 1.4 + s) * 7 + phase * 14;
          const sy = cotTop + 8 - phase * 34;
          rect(c, '#fffaf0', sx, sy, 8 + phase * 8, 6 + phase * 6);
        }
        c.globalAlpha = 0.95;
        c.drawImage(cottageImg, cotX - Math.round(cotW / 2), cotTop, cotW, cotH);
        c.globalAlpha = 1;
      }
    } else if (theme === 'school_meadow') {
      prop(c, 'book', baseX + 240, ground - 135 + Math.sin(time * 2 + cell) * 6, 38);
    } else if (forest) {
      prop(c, 'crystal', baseX + 245, ground + 4, 76);
      prop(c, 'crystal', baseX + 292, ground + 4, 48);
    } else if (royal || theme === 'lightning_tower') {
      // Grand colonnade pillars & distant winged royal statues
      const px = baseX + 180;
      rect(c, '#70557a', px, ground - 236, 42, 240);
      rect(c, '#f5dba0', px + 5, ground - 236, 26, 240);
      rect(c, royal ? '#fff7cf' : '#78faff', px + 10, ground - 236, 8, 240);
      rect(c, '#e8a938', px - 6, ground - 238, 54, 16);
      rect(c, '#e8a938', px - 6, ground - 14, 54, 16);
      if (royal && statueImg && typeof c.drawImage === 'function' && odd) {
        const sh = 142;
        const sw = Math.round(statueImg.naturalWidth * (sh / statueImg.naturalHeight));
        c.globalAlpha = 0.78;
        c.drawImage(statueImg, baseX + 320 - Math.round(sw / 2), Math.round(ground + 8 - sh), sw, sh);
        c.globalAlpha = 1;
      }
    } else if (cave || theme === 'haunted_castle') {
      // Glowing iron torch braziers in Plane 3
      const tx = baseX + 250;
      rect(c, '#2d2442', tx - 5, ground - 98, 10, 102);
      for (let j = 0; j < 4; j++) {
        rect(
          c,
          j % 2 ? '#ffbe42' : '#ff6230',
          tx - 9 + j * 4,
          ground - 112 - j * 3 + Math.sin(time * 13 + j + cell) * 4,
          9,
          20,
        );
      }
    }
  }
  c.globalAlpha = 1;
}

/**
 * PLANE 4 (1.00x): Multi-layered 3D shaded pixel terrain with overhanging grass turf,
 * scalloped roots, staggered running-bond stone/earth masonry, and floating ledge drop-shadows.
 */
export function terrain(
  c: Ctx,
  theme: BiomeThemeId,
  tile: Platform,
  left: number,
  right: number,
  floor: number,
) {
  const pal = BIOMES[theme];
  const grassy = theme === 'village' || theme === 'school_meadow' || theme === 'crystal_forest';
  const y = tile.y;
  const end = Math.min(right + 48, tile.x + tile.width);
  const start = tile.x + Math.max(0, Math.floor((left - tile.x) / 32)) * 32;

  // ── Floating One-Way Timber Bridge Platforms ──
  if (tile.oneWay) {
    // Deep vertical drop-shadow cast beneath floating bridge
    rect(c, 'rgba(10, 14, 24, 0.38)', tile.x + 4, y + 17, tile.width - 6, 8);
    rect(c, 'rgba(10, 14, 24, 0.18)', tile.x + 8, y + 25, tile.width - 14, 6);

    // Dark iron-bound oak frame
    rect(c, '#2b1924', tile.x, y, tile.width, 18);
    rect(c, '#59332a', tile.x + 1, y + 13, tile.width - 2, 4);
    for (let x = tile.x + 2; x < end - 2; x += 20) {
      const w = Math.min(18, end - x - 2);
      rect(c, '#b8663a', x, y + 2, w, 11);
      rect(c, '#ffe094', x, y + 2, w, 3);
      rect(c, '#d98a52', x, y + 5, w, 3);
      rect(c, '#783d27', x, y + 11, w, 2);
      rect(c, '#3d1f24', x + 3, y + 7, 2, 2);
      if (w > 12) rect(c, '#3d1f24', x + w - 5, y + 7, 2, 2);
    }
    // Carved support brackets underneath
    for (const bx of [tile.x + 7, tile.x + tile.width - 19]) {
      if (bx >= tile.x && bx + 12 <= tile.x + tile.width) {
        rect(c, '#472529', bx, y + 16, 12, 11);
        rect(c, '#8c4e36', bx + 2, y + 16, 8, 8);
        if (tile.motion) sparkle(c, bx + 6, y + 22, '#7affff');
      }
    }
    return;
  }

  // ── Thin Solid Stone Shelf (< 32px tall) ──
  if (tile.height < 32) {
    rect(c, 'rgba(10, 14, 24, 0.38)', tile.x + 4, y + tile.height, tile.width - 6, 10);
    rect(c, pal.brickShade, tile.x, y, tile.width, tile.height);
    for (let x = tile.x; x < end; x += 28) {
      const w = Math.min(25, end - x - 2);
      if (w <= 0) continue;
      rect(c, pal.brick, x + 2, y + 2, w, Math.max(8, tile.height - 5));
      rect(c, pal.brickHi, x + 2, y + 2, w, 3);
      rect(c, pal.turfMid, x + 8, y + 7, Math.min(8, w), 4);
    }
    return;
  }

  // ── Floating Thick Stone Block Drop-Shadow (when bottom of block is above floor) ──
  if (y + tile.height < floor - 4) {
    rect(c, 'rgba(10, 14, 24, 0.38)', start + 4, y + tile.height, end - start - 4, 12);
    rect(c, 'rgba(10, 14, 24, 0.18)', start + 8, y + tile.height + 12, end - start - 10, 8);
  }

  // ── Main 3D Playable Ground & Thick Masonry Terrain ──
  const depth = Math.min(tile.height, Math.max(36, floor - y + 4));
  rect(c, pal.brickShade, start, y, end - start, depth);

  // Staggered running-bond stone/earth masonry courses
  let rowIdx = 0;
  for (let j = 15; j < depth; j += 22, rowIdx++) {
    const rowH = Math.min(19, depth - j);
    if (rowH <= 2) break;
    const stagger = (rowIdx % 2) * 16;
    for (let x = start - stagger; x < end; x += 32) {
      const bx = Math.max(start, x + 1);
      const bw = Math.min(x + 30, end) - bx;
      if (bw <= 3) continue;
      // Stone/earth block face + top highlight bevel + embedded pebble details
      rect(c, pal.brick, bx, y + j, bw, rowH);
      rect(c, pal.brickHi, bx + 1, y + j, Math.max(2, bw - 3), Math.min(3, rowH));
      const seed = (Math.floor(x / 32) * 7 + rowIdx * 13) & 3;
      if (bw >= 16 && rowH >= 12) {
        rect(c, pal.brickShade, bx + 4 + seed * 4, y + j + 7, 6, 4);
        rect(c, pal.brickHi, bx + 5 + seed * 4, y + j + 6, 4, 2);
      }
    }
  }

  // Darkened subterranean depth gradient toward the bottom of the ground
  const shadeStart = 28;
  if (depth > shadeStart) {
    const bands = 4;
    const bandH = Math.ceil((depth - shadeStart) / bands);
    for (let b = 0; b < bands; b++) {
      const by = y + shadeStart + b * bandH;
      const bh = Math.min(bandH, y + depth - by);
      if (bh > 0) {
        c.globalAlpha = 0.12 + b * 0.13;
        rect(c, '#090c16', start, by, end - start, bh);
      }
    }
    c.globalAlpha = 1;
  }

  // Deep overhanging root shadow cast onto top masonry course
  rect(c, 'rgba(10, 16, 14, 0.46)', start, y + 13, end - start, 6);

  // Thick overhanging 3-tone sunlit grass turf cap + scalloped tufts
  for (let x = start; x < end; x += 32) {
    const w = Math.min(32, end - x);
    // Overhanging dark root lip
    rect(c, pal.turfShadow, x, y + 9, w, 6);
    // Mid lush turf body
    rect(c, pal.turfMid, x, y + 2, w, 9);
    // Top sunlit rim highlight
    rect(c, pal.turfTop, x, y, w, 4);
    if (w >= 16) {
      // Sun-flecked highlight & scalloped overhanging grass tufts
      rect(c, '#ebffad', x + 3, y, Math.min(10, w - 4), 2);
      rect(c, pal.turfMid, x + 4, y + 10, 9, 4);
      rect(c, pal.turfShadow, x + 5, y + 14, 7, 4);
      if (w >= 28) {
        rect(c, pal.turfMid, x + 19, y + 10, 7, 3);
        rect(c, pal.turfShadow, x + 20, y + 13, 5, 4);
      }
    }
    // Sprouting grass blades & wildflowers on sunny/forest turf
    const cellIdx = Math.floor(x / 32);
    if (grassy && w >= 24) {
      rect(c, pal.turfMid, x + 7, y - 3, 2, 3);
      rect(c, pal.turfTop, x + 9, y - 4, 2, 4);
      if (cellIdx % 5 === 1) prop(c, 'flower', x + 16, y + 1, 24);
    }
  }
}

/**
 * PLANE 5 (1.32x): Foreground silhouetted foliage clusters scrolling faster than the camera,
 * 25 drifting sunlit pollen / firefly bokeh motes, and a warm cinematic edge vignette.
 */
export function foregroundDepth(
  c: Ctx,
  theme: BiomeThemeId,
  time: number,
  cameraX: number,
  width: number,
  height: number,
) {
  const pal = BIOMES[theme];

  // 1) 25 gently drifting atmospheric pollen / firefly / ember bokeh motes across depth planes
  c.save();
  for (let i = 0; i < 25; i++) {
    const depthFactor = 0.55 + (i % 5) * 0.20; // 0.55x .. 1.35x parallax
    const spanW = width + 160;
    const rawX = (i * 173 + time * (11 + (i % 4) * 4) - cameraX * depthFactor) % spanW;
    const mx = ((rawX + spanW) % spanW) - 80;
    const my =
      ((i * 97 + Math.sin(time * 1.3 + i * 0.9) * 26) % Math.max(120, height * 0.86)) +
      height * 0.05;
    const pulse = 0.28 + 0.42 * (0.5 + 0.5 * Math.sin(time * 2.4 + i * 1.7));
    const size = i % 4 === 0 ? 4 : i % 2 === 0 ? 3 : 2;

    c.globalAlpha = pulse * 0.35;
    rect(c, pal.mote, mx - size, my - size, size * 3, size * 3);
    c.globalAlpha = pulse;
    rect(c, '#ffffff', mx, my, size, size);
  }
  c.restore();

  // 2) 1.32x Foreground silhouetted leaf/bush clusters sweeping along the lower edges
  if (height >= 260) {
    c.save();
    const scroll5 = cameraX * 1.32;
    const clusterSpan = 520;
    const first = Math.floor(scroll5 / clusterSpan) - 1;
    const last = Math.ceil((scroll5 + width) / clusterSpan) + 1;
    const bushScale = Math.min(1, height / 640);
    const baseH = Math.round(36 * bushScale);

    c.globalAlpha = 0.62;
    for (let idx = first; idx <= last; idx++) {
      const cx = Math.round(idx * clusterSpan - scroll5);
      // Organic layered foreground bush silhouette mounds
      const mounds = [
        [-44, 0.72], [-16, 1.0], [18, 0.86], [48, 0.62],
      ] as const;
      for (const [dx, hMul] of mounds) {
        const mh = Math.max(10, Math.round(baseH * hMul));
        const mw = Math.round(mh * 1.75);
        const mx = cx + Math.round(dx * bushScale) - Math.round(mw / 2);
        const my = height - mh;
        rect(c, pal.fgSilhouette, mx + 4, my, mw - 8, mh);
        rect(c, pal.fgSilhouette, mx, my + 5, mw, mh - 5);
      }
    }

    // Soft corner framing foliage silhouettes anchored at bottom-left & bottom-right viewport edges
    const cornerH = Math.round(42 * bushScale);
    const cornerW = Math.round(78 * bushScale);
    c.globalAlpha = 0.48;
    rect(c, pal.fgSilhouette, -8, height - cornerH, cornerW, cornerH + 4);
    rect(c, pal.fgSilhouette, -4, height - Math.round(cornerH * 1.35), Math.round(cornerW * 0.58), cornerH);
    rect(c, pal.fgSilhouette, width - cornerW + 8, height - cornerH, cornerW, cornerH + 4);
    rect(
      c,
      pal.fgSilhouette,
      width - Math.round(cornerW * 0.58) + 4,
      height - Math.round(cornerH * 1.35),
      Math.round(cornerW * 0.58),
      cornerH,
    );
    c.restore();
  }

  // 3) Subtle warm cinematic edge vignette
  if (typeof c.createRadialGradient === 'function') {
    c.save();
    const rOuter = Math.hypot(width * 0.55, height * 0.55);
    const vig = c.createRadialGradient(
      width * 0.5, height * 0.46, rOuter * 0.48,
      width * 0.5, height * 0.5, rOuter,
    );
    vig.addColorStop(0, 'rgba(18, 12, 8, 0)');
    vig.addColorStop(1, 'rgba(12, 9, 18, 0.26)');
    c.fillStyle = vig;
    c.fillRect(0, 0, width, height);
    c.restore();
  }
  c.globalAlpha = 1;
}
