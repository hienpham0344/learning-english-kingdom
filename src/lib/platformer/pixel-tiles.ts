import { stamp, type CanvasContext } from './sprite-cache';
import type { BiomeThemeId } from './types';

const coinFaces = [
  [
    '..yyyy..', '.yhyygg.', 'yhgggggo', 'yggoyygo', 'yggoyygo',
    'yggoyygo', 'yggoyygo', 'ygggggoo', '.ygggoo.', '..oooo..',
  ],
  [
    '...yyg..', '..yhogo.', '..yhggo.', '..ygogo.', '..ygogo.',
    '..ygogo.', '..ygogo.', '..ygggo.', '..ygoo..', '...oo...',
  ],
  ['...yg', '...hg', '...hg', '...yg', '...yg', '...yg', '...yg', '...yg', '...go', '...oo'],
];
coinFaces.push(coinFaces[1].map(row => row.padEnd(8, '.').split('').reverse().join('')));

export function drawCoin(ctx: CanvasContext, x: number, y: number, time: number, mini = false, phase = 0) {
  const frame = (Math.floor(time * 10) + phase) % 4;
  const size = mini ? 12 : 24;
  const bob = mini ? 0 : Math.round(Math.sin(time * 3.4 + x * 0.03) * 3);
  stamp(ctx, 'coin' + frame, 12, x, y + size / 2 + bob, size,
    { y: '#ffec65', g: '#ffb719', o: '#c06512', h: '#fffde0' },
    paint => paint(2, 1, coinFaces[frame]));
}

// Both names are used by stage manifests. The current engine calls it school_meadow.
export type Landscape = BiomeThemeId | 'sunny_meadow' | 'school_meadow';

// Turf glint, blade, overhang, sunlit soil, earth, deep stone, mortar.
const meadow = ['#d3fa70', '#79d547', '#338648', '#edac67', '#bb7045', '#865139', '#633b35'];
const terrain: Record<Landscape, string[]> = {
  village: ['#ffef94', '#a8d96b', '#588956', '#f6c990', '#cd9063', '#925950', '#61404a'],
  sunny_meadow: meadow,
  school_meadow: meadow,
  haunted_castle: ['#d7efa1', '#83b16b', '#456363', '#ac9ca9', '#776e88', '#504b67', '#37344e'],
  crystal_forest: ['#ffffff', '#c1f6fa', '#589dd0', '#afa9ee', '#7e84c0', '#566098', '#394371'],
  dragon_cavern: ['#ffdf83', '#fa9551', '#a94139', '#bc6860', '#81444a', '#563449', '#38243d'],
  lightning_tower: ['#d5fff7', '#64c6db', '#4773a6', '#938cc7', '#645d98', '#474573', '#302b54'],
  royal_citadel: ['#fff0ae', '#edc06a', '#c18140', '#f7c58a', '#d68a52', '#ac643c', '#744134'],
};

const tileWidth = 288; // six staggered bricks and four groups of grass tufts
const tileDepth = 256;
const turf = 4;
const strips = new Map<Landscape, HTMLCanvasElement>();

// Bake one repeating strip per biome. Thin moving ledges use the same
// drawing routine directly, as do canvas implementations without a DOM.
export function drawTerrain(
  ctx: CanvasContext, theme: Landscape, x: number, y: number,
  width: number, height: number, scroll = 0,
) {
  if (width <= 0 || height <= 0) return;
  if (height > 24 && height <= tileDepth && typeof document !== 'undefined' && typeof ctx.drawImage === 'function') {
    let strip = strips.get(theme);
    if (!strip) {
      const canvas = document.createElement('canvas');
      canvas.width = tileWidth;
      canvas.height = tileDepth + turf;
      const offscreen = canvas.getContext('2d');
      if (offscreen) {
        offscreen.imageSmoothingEnabled = false;
        paintTerrain(offscreen, theme, 0, turf, tileWidth, tileDepth, 0);
        strips.set(theme, canvas);
        strip = canvas;
      }
    }
    if (strip) {
      ctx.imageSmoothingEnabled = false;
      for (let dx = 0; dx < width;) {
        const sx = ((scroll + dx) % tileWidth + tileWidth) % tileWidth;
        const span = Math.min(width - dx, tileWidth - sx);
        ctx.drawImage(strip, sx, 0, span, height + turf, x + dx, y - turf, span, height + turf);
        dx += span;
      }
      return;
    }
  }
  paintTerrain(ctx, theme, x, y, width, height, scroll);
}

function paintTerrain(
  ctx: CanvasContext, theme: Landscape, x: number, y: number,
  width: number, height: number, scroll: number,
) {
  const [glint, grass, root, light, soil, rock, seam] = terrain[theme];
  const rect = (color: string, dx: number, dy: number, w: number, h: number) => {
    const left = Math.max(0, dx);
    const right = Math.min(width, dx + w);
    if (right <= left || dy >= height) return;
    ctx.fillStyle = color;
    ctx.fillRect(x + left, y + dy, right - left, Math.min(h, height - dy));
  };
  const ledge = height <= 24;
  const lip = ledge ? 6 : 12;
  rect(seam, 0, 0, width, height);
  for (let row = 0, top = lip; top < height; top += 22, row++) {
    const shift = row % 2 * 24;
    const start = Math.floor((scroll - shift) / 48);
    const deep = row >= 2;
    for (let col = start; col * 48 + shift < scroll + width; col++) {
      const px = col * 48 + shift - scroll;
      const seed = (((col + 6) % 6) * 37 + row * 17) % 13;
      const face = deep ? rock : soil;
      const shine = deep ? soil : light;
      rect(face, px, top, 46, ledge ? 10 : 20);
      rect(shine, px + 2, top, 40, 2);
      rect(shine, px, top + 2, 2, 6);
      rect(seam, px + 44, top + 16, 2, 4);
      rect(seam, px + 42, top + 18, 2, 2);
      const pebble = px + 6 + seed;
      rect(seam, pebble, top + 8, 8, 4);
      rect(shine, pebble + 2, top + 6, 6, 4);
      rect(shine, px + 34 - seed, top + 14, 4, 2);
      rect(deep ? seam : rock, px + 32 + seed % 6, top + 6, 4, 4);
    }
  }
  rect(root, 0, 0, width, lip);
  rect(grass, 0, 0, width, lip - 3);
  rect(glint, 0, 0, width, 2);
  for (let i = Math.floor(scroll / 24); i * 24 < scroll + width; i++) {
    const px = i * 24 - scroll;
    const tuft = px + (i % 3) * 4;
    rect(grass, tuft + 2, -2, 8, 4);
    rect(grass, tuft, -4, 2, 4);
    rect(glint, tuft + 4, -4, 2, 6);
    rect(glint, tuft + 8, -2, 4, 2);
    rect(root, px + 4, lip - 2, 12, 4);
    rect(root, px + 6, lip + 2, 6, 2);
    rect(grass, px + 6, lip - 4, 8, 4);
    rect(glint, px + 16, 3, 4, 2);
  }
}

// Zenith, sky, horizon, clouds, distant stone, close silhouette, rim light, sun/moon.
const daylight = ['#74b8ed', '#99d8fb', '#d8f5ff', '#f7fdff', '#90cdb3', '#599f79', '#bbe189', '#fff3ae'];
const skies: Record<Landscape, string[]> = {
  sunny_meadow: daylight,
  school_meadow: daylight,
  village: ['#f0a581', '#ffc59a', '#ffebba', '#fff4d5', '#c2918c', '#877b79', '#eaba89', '#fff9d9'],
  crystal_forest: ['#637cc5', '#87cce0', '#d6fff3', '#d4f8ff', '#8baada', '#557caa', '#aefff5', '#dbffff'],
  haunted_castle: ['#30294e', '#534976', '#9989aa', '#756792', '#655c85', '#403f65', '#a296bb', '#fff0be'],
  dragon_cavern: ['#382046', '#793b55', '#f58d5e', '#955166', '#9d504d', '#553448', '#fd956a', '#ffd383'],
  lightning_tower: ['#24376b', '#425d8c', '#85a1c3', '#657caa', '#4d648d', '#344976', '#8fb9e6', '#d8edff'],
  royal_citadel: ['#ab80ce', '#ecacce', '#ffe2ba', '#ffdeea', '#c790ae', '#956b95', '#fbd598', '#fff2b6'],
};

type Rect = (color: string, x: number, y: number, w: number, h: number) => void;
const sway = [0, 1, 0, -1];

export function glint(ctx: CanvasContext, x: number, y: number, radius: number, color = '#fffcc1') {
  ctx.fillStyle = color;
  ctx.fillRect(x - radius, y - 1, radius * 2, 2);
  ctx.fillRect(x - 1, y - radius, 2, radius * 2);
  ctx.fillRect(x - 2, y - 2, 4, 4);
}

// Stable world indices keep landmarks and their animation phases attached
// to the same positions as the camera crosses the previous repeat boundary.
function repeat(width: number, scroll: number, step: number, draw: (x: number, seed: number) => void) {
  const offset = Math.round(scroll);
  for (let i = Math.floor(offset / step) - 1; i * step < width + offset + step; i++) {
    draw(i * step - offset, Math.abs((i * 73 + 19) % 113));
  }
}

function landmark(rect: Rect, theme: Landscape, x: number, y: number, seed: number, tick: number) {
  const [, , , , far, , rim, light] = skies[theme];
  const roof = (cx: number, top: number, radius: number, color: string) => {
    for (let i = 0; i < radius; i += 4) rect(color, cx - i - 2, top + i * 2, i * 2 + 4, 8);
  };
  switch (theme) {
    case 'crystal_forest':
      for (const dx of [-46, 35, 0]) {
        const h = dx ? 62 + seed % 25 : 117 + seed % 29;
        rect(far, x + dx - 17, y - h + 36, 34, h - 36);
        roof(x + dx, y - h, 18, far);
        rect(rim, x + dx - 10, y - h + 25, 6, h - 38);
        rect('#b3dbef', x + dx + 3, y - h + 22, 8, h - 22);
      }
      break;
    case 'haunted_castle':
      rect(far, x - 66, y - 77, 132, 77);
      for (const dx of [-52, -22, 8, 48]) {
        const top = y - (dx === 8 ? 127 : 86 + (seed + dx + 55) % 25);
        rect(far, x + dx - 12, top, 24, y - top);
        roof(x + dx, top - 32, 16, far);
        rect(far, x + dx - 1, top - 42, 2, 12);
        rect(rim, x + dx - 8, top + 3, 3, 32);
        rect(light, x + dx + 3, top + 10, 3, 8);
      }
      break;
    case 'dragon_cavern':
      for (let i = 0; i < 14; i++) {
        const half = 20 + 7 * i;
        rect(far, x - half, y - 112 + 8 * i, 2 * half, 8);
        if (i < 8) rect(rim, x - 13 + i * 3, y - 112 + 8 * i, 8 - Math.floor(i / 2), 8);
      }
      rect(light, x - 19, y - 113, 38, 5);
      rect('#ec775a', x - 7, y - 121 - tick % 4 * 2, 6, 5);
      break;
    case 'lightning_tower': {
      const top = y - 118 - seed % 24;
      rect(far, x - 24, top, 48, y - top);
      rect(far, x - 32, top - 6, 64, 13);
      for (let j = -1; j <= 1; j++) {
        rect(rim, x + j * 17 - 3, top + 10, 5, 32);
        rect(far, x + j * 20 - 2, top - 30, 4, 28);
      }
      rect(light, x - 4, top - 34, 8, 6);
      // One short, low-contrast fork every six seconds, local to the rod.
      if ((tick + seed) % 24 < 2) {
        for (let i = 0; i < 8; i++) rect('#d7edff91', x + (i < 4 ? -i : 7 - i) * 4, top - 39 - 6 * i, 5, 7);
      }
      break;
    }
    case 'royal_citadel':
      for (const dx of [-54, 54, 0]) {
        const top = y - (dx ? 79 : 126);
        rect(far, x + dx - 26, top, 52, y - top);
        for (let j = 0; j < 6; j++) {
          const r = [7, 14, 20, 24, 27, 28][j];
          rect(rim, x + dx - r, top - 30 + j * 5, r * 2, 5);
        }
        rect(light, x + dx - 2, top - 43, 4, 14);
        for (const k of [-15, 0, 15]) rect(rim, x + dx + k, top + 7, 4, 21);
      }
      break;
    case 'village':
      for (const dx of [-58, 0, 55]) {
        const top = y - 59 - (seed + dx + 64) % 34;
        rect(far, x + dx - 24, top, 48, y - top);
        for (let j = 0; j < 6; j++) rect('#ad7178', x + dx - 6 - j * 5, top - 24 + j * 4, 12 + j * 10, 4);
        rect(rim, x + dx - 14, top + 10, 10, 15);
        rect(light, x + dx + 7, top + 10, 9, 12);
      }
      break;
    default: {
      for (let i = 0; i < 9; i++) rect(far, x - 39 - i * 11, y - 81 + i * 9, 78 + i * 22, 9);
      const top = y - 119;
      rect('#ecedc0', x - 13, top, 26, 39);
      roof(x, top - 24, 16, '#86b5a4');
      rect(far, x - 4, top + 24, 8, 15);
      for (const side of [-1, 1]) {
        for (let j = 0; j < 7; j++) {
          const a = side * (j + 1) * 4;
          const b = Math.round(a * sway[tick % 4] / 2);
          rect('#fffce2', x + a - 3, top + b, 6, 6);
          rect('#fffce2', x - b - 3, top + a, 6, 6);
        }
      }
      rect(rim, x - 4, top - 1, 8, 8);
    }
  }
}

function foreground(rect: Rect, theme: Landscape, x: number, y: number, seed: number) {
  const [, , , , , mid, rim] = skies[theme];
  const top = y - 43 - seed % 23;
  if (theme === 'crystal_forest' || theme === 'dragon_cavern') {
    for (let j = 0; j < 5; j++) {
      const h = 22 + (seed * (j + 1) + 31 * j) % 44;
      const px = x + j * 26;
      rect(mid, px, y - h, 26, h);
      rect(rim, px, y - h, 21, 3);
      if (theme === 'crystal_forest') {
        for (let k = 0; k < 4; k++) rect(mid, px + 3 * k, y - h - k * 5, 24 - 6 * k, 5);
        rect(rim, px + 4, y - h, 4, h);
      }
    }
  } else if (theme === 'haunted_castle' || theme === 'royal_citadel') {
    for (const dx of [0, 64]) {
      rect(mid, x + dx, top, 13, y - top);
      rect(mid, x + dx - 4, top, 21, 9);
      if (theme === 'royal_citadel') rect(rim, x + dx + 3, top + 10, 2, y - top - 10);
      if (theme === 'haunted_castle' && seed % 3 === 0) continue;
      for (let k = 0; k < 4; k++) {
        rect(mid, x + dx + k * 6, top - k * 5, 17, 6);
        rect(mid, x + dx + 60 - k * 6, top - k * 5, 17, 6);
      }
      rect(mid, x + dx + 25, top - 19, 27, 5);
    }
  } else if (theme === 'lightning_tower') {
    rect(mid, x, top + 11, 128, y - top - 11);
    for (let j = 0; j < 4; j++) rect(mid, x + 32 * j, top, 17, 12);
    rect(rim, x, top + 15, 128, 2);
  } else {
    const trunk = x + 28 + seed % 6;
    rect(mid, trunk - 5, top + 15, 10, y - top - 15);
    for (const dx of [-19, 18, 0]) {
      const ty = top + (dx ? 13 : 0);
      rect(mid, trunk + dx - 15, ty, 30, 29);
      rect(mid, trunk + dx - 21, ty + 6, 42, 17);
      rect(rim, trunk + dx - 11, ty - 4, 22, 6);
    }
    rect(mid, x, y - 13, 128, 13);
  }
}

export function drawLandscape(
  ctx: CanvasContext, theme: Landscape, cameraX: number, y: number, width: number, height: number,
  time: number, pits: readonly { x: number; width: number }[] = [],
) {
  const [top, sky, horizon, cloud, , mid, rim, sun] = skies[theme];
  const rect: Rect = (color, x, py, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, py, w, h);
  };
  const tick = Math.floor(time * 4);
  // 1. Fixed bands, with a stepped sun or crescent, behind the quiz sign.
  rect(horizon, 0, 0, width, height);
  rect(sky, 0, 0, width, Math.round(y * 0.65));
  rect(top, 0, 0, width, Math.round(y * 0.31));
  const sunX = Math.round(width * 0.82);
  const sunY = Math.round(y * 0.19);
  for (let k = -6; k <= 6; k++) {
    const r = [33, 33, 31, 29, 25, 20, 13][Math.abs(k)];
    rect(sun, sunX - r, sunY + k * 5, r * 2, 5);
    if (theme === 'haunted_castle' && k < 4) rect(top, sunX - r + 14, sunY + k * 5, r * 2 - 14, 5);
  }
  // 2. Clouds keep moving while the camera is parked.
  repeat(width, cameraX * 0.08 - time * 7, 308, (x, seed) => {
    const cy = Math.round(y * 0.19) + seed % Math.max(1, Math.round(y * 0.28));
    rect(cloud, x, cy, 116, 10);
    rect(cloud, x + 15, cy - 9, 79, 10);
    rect(cloud, x + 27, cy - 16, 33, 8);
    rect(cloud, x + 32, cy + 14, 102, 4);
  });
  // 3–4. Widely spaced skyline, then a faster low silhouette.
  repeat(width, cameraX * 0.16, 372, (x, seed) => landmark(rect, theme, x + 86, y, seed, tick));
  repeat(width, cameraX * 0.33, 128, (x, seed) => foreground(rect, theme, x, y, seed));

  // 5. World-anchored flowers, braziers, embers and heraldry.
  repeat(width, cameraX, 144, (x, seed) => {
    x += 20 + seed % 10;
    if (pits.some(p => x + cameraX > p.x - 30 && x + cameraX < p.x + p.width + 12)) return;
    const f = (tick + seed) % 4;
    const s = sway[f];
    if (theme === 'crystal_forest') {
      glint(ctx, x, y - 17 - seed % 29, [3, 5, 8, 5][f], '#dcffff');
      glint(ctx, x + 19, y - 13, 4 - s, rim);
    } else if (theme === 'haunted_castle') {
      rect('#44304d', x, y - 31, 5, 31);
      rect('#ad7158', x - 5, y - 35, 15, 7);
      rect('#f16b43', x - 3, y - 46, 12, 12);
      rect('#ffbc52', x + s * 3, y - 50 - f, 6, 13);
      rect('#fff2ac', x + 1, y - 42, 4, 7);
      rect('#cfc9f036', x - 32 + (tick + seed) % 45, y - 17, 78, 5);
    } else if (theme === 'dragon_cavern') {
      const t = Math.floor(time * 6) + seed;
      rect('#ff7741', x - 7, y - 5, 34, 6);
      rect('#ffdf74', x + 3, y - 5 - t % 5, 8, 6);
      for (let j = 0; j < 3; j++) rect(j ? '#ffb54a' : '#ffe999', x + j * 8 + s * 2, y - 8 - (t * 3 + j * 13) % 47, 3, 4);
    } else if (theme === 'lightning_tower') {
      rect(mid, x, y - 40, 5, 40);
      rect(rim, x - 4, y - 42, 13, 4);
      glint(ctx, x + 2, y - 46, 4 + s, '#b5dbff');
    } else if (theme === 'royal_citadel') {
      rect('#69436b', x, y - 64, 4, 64);
      for (let j = 0; j < 6; j++) {
        const ty = y - 59 + 2 * sway[(f + Math.floor(j / 2)) % 4];
        rect('#923b64', x + 4 + j * 5, ty, 5, 20);
        rect('#ffd579', x + 4 + j * 5, ty + 16, 5, 3);
      }
      glint(ctx, x + 16, y - 51 + s, 5);
    } else {
      rect('#438546', x, y - 14, 3, 14);
      rect('#66a646', x - 7 + s, y - 10, 5, 9);
      rect('#488b41', x + 4 + s * 2, y - 9, 4, 9);
      rect(seed % 2 ? '#ffac9b' : '#fff6e0', x - 3 + s, y - 17, 9, 6);
      rect('#f8ba43', x + s, y - 16, 3, 4);
    }
  });
}
