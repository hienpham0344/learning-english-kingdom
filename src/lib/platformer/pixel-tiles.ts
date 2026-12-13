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

export function drawCoin(ctx: CanvasContext, x: number, y: number, time: number, mini = false) {
  const frame = Math.floor(time * 10) % 4;
  const size = mini ? 12 : 24;
  const bob = mini ? 0 : Math.round(Math.sin(time * 3.4 + x * 0.03) * 3);
  stamp(ctx, 'coin' + frame, 12, x, y + size / 2 + bob, size,
    { y: '#ffec65', g: '#ffb719', o: '#c06512', h: '#fffde0' },
    paint => paint(2, 1, coinFaces[frame]));
}

// Turf glint, blade, overhang, sunlit soil, earth, deep stone, mortar.
const meadow = ['#d3fa70', '#79d547', '#338648', '#edac67', '#bb7045', '#865139', '#633b35'];
const terrain: Record<BiomeThemeId, string[]> = {
  village: meadow,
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
const strips = new Map<BiomeThemeId, HTMLCanvasElement>();

// Bake one repeating strip per biome. Thin moving ledges use the same
// drawing routine directly, as do canvas implementations without a DOM.
export function drawTerrain(
  ctx: CanvasContext, theme: BiomeThemeId, x: number, y: number,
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
        const sx = (scroll + dx) % tileWidth;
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
  ctx: CanvasContext, theme: BiomeThemeId, x: number, y: number,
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
