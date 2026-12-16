import type { Pose } from './types';

export type CanvasContext = CanvasRenderingContext2D;
export type Matrix = (x: number, y: number, rows: string[]) => void;
type Palette = Record<string, string>;
const colors: Palette = {
  k: '#211733', s: '#362b56', m: '#176876', t: '#29c7a5', a: '#65f5ed', h: '#c8fffc',
  p: '#9956d8', w: '#fffdf2', v: '#bfd7ee', b: '#66719a', g: '#ffbf36', o: '#b46327',
  y: '#fff396', f: '#ffca95', d: '#663747', r: '#ff5b68', l: '#89aeff',
};

interface Sprite {
  pixels: string[];
  canvas?: HTMLCanvasElement;
}

const cache = new Map<string, Sprite>();

// Compose transparent layers first, then trace a single contour around the silhouette.
function compile(size: number, palette: Palette, draw: (paint: Matrix) => void, flash: boolean): Sprite {
  const grid = new Array<string>(size * size).fill('');
  draw((x, y, rows) => {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const key = row[i];
        if (key === '.' || x + i < 0 || x + i >= size || y + j < 0 || y + j >= size) continue;
        grid[(y + j) * size + x + i] = flash ? '#fffde4' : palette[key] ?? colors[key];
      }
    });
  });
  const pixels = grid.map((color, i) => {
    if (color) return color;
    const col = i % size;
    return (col && grid[i - 1]) || (col < size - 1 && grid[i + 1]) || grid[i - size] || grid[i + size]
      ? colors.k : '';
  });
  return { pixels };
}

function raster(ctx: CanvasContext, pixels: string[], size: number, width: number, height = width) {
  const unit = width / size;
  const row = height / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size;) {
      const color = pixels[y * size + x];
      const start = x++;
      while (x < size && pixels[y * size + x] === color) x++;
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(start * unit), Math.round(y * row),
          Math.round(x * unit) - Math.round(start * unit), Math.round((y + 1) * row) - Math.round(y * row));
      }
    }
  }
}

export function stamp(ctx: CanvasContext, name: string, size: number, x: number, foot: number,
  width: number, palette: Palette, draw: (paint: Matrix) => void, facing = 1, flash = false, height = width): void {
  ctx.imageSmoothingEnabled = false;
  const key = name + (flash ? ':flash' : '');
  let sprite = cache.get(key);
  if (!sprite) {
    sprite = compile(size, palette, draw, flash);
    cache.set(key, sprite);
  }
  if (!sprite.canvas && typeof document !== 'undefined' && typeof ctx.drawImage === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const offscreen = canvas.getContext('2d');
    if (offscreen) {
      offscreen.imageSmoothingEnabled = false;
      raster(offscreen, sprite.pixels, size, size);
      sprite.canvas = canvas;
    }
  }
  ctx.save();
  ctx.translate(Math.round(x), Math.round(foot));
  if (facing === -1) ctx.scale(-1, 1);
  ctx.translate(-Math.round(width / 2), -Math.round(height));
  if (sprite.canvas && typeof ctx.drawImage === 'function') ctx.drawImage(sprite.canvas, 0, 0, Math.round(width), Math.round(height));
  else raster(ctx, sprite.pixels, size, width, height);
  ctx.restore();
}

export interface RgbaBitmap {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface ActorSlices extends RgbaBitmap {
  top: number;
  bottom: number; // exclusive
  torsoY: number;
  legTopY: number;
  splitX: number | null;
  bootLeft: number;
  bootRight: number;
}

// Only remove matching pixels connected to the border. An enclosed highlight
// or a colour on an already transparent PNG must survive unchanged.
function clearBackdrop({ width, height, data }: RgbaBitmap) {
  const [r, g, b] = data;
  const matches = (i: number) => data[i + 3] >= 245 && Math.abs(data[i] - r) <= 8 &&
    Math.abs(data[i + 1] - g) <= 8 && Math.abs(data[i + 2] - b) <= 8;
  if (![0, 4 * (width - 1), data.length - 4 * width, data.length - 4].every(matches)) return;
  const pending: number[] = [];
  const visit = (i: number) => {
    if (!matches(i)) return;
    data[i + 3] = 0;
    pending.push(i);
  };
  for (let x = 0; x < width; x++) {
    visit(4 * x);
    visit(data.length - 4 * (x + 1));
  }
  for (let y = 0; y < height; y++) {
    visit(4 * y * width);
    visit(4 * ((y + 1) * width - 1));
  }
  while (pending.length) {
    const i = pending.pop()!;
    if (i % (4 * width)) visit(i - 4);
    if ((i + 4) % (4 * width)) visit(i + 4);
    if (i >= 4 * width) visit(i - 4 * width);
    if (i + 4 * width < data.length) visit(i + 4 * width);
  }
}

export function analyzeActor(source: RgbaBitmap): ActorSlices {
  const { width, height } = source;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      source.data.length !== width * height * 4) throw new RangeError('Invalid actor RGBA dimensions');
  const data = source.data.slice();
  clearBackdrop({ data, width, height });
  let top = height;
  let bottom = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (!data[i]) continue;
    const y = Math.floor(i / (4 * width));
    top = Math.min(y, top);
    bottom = y + 1;
  }
  if (!bottom) top = 0;
  const h = bottom - top;
  const legTopY = Math.round(bottom - h * 0.22);
  // Tunics bridge both feet at 78–88%. Score only sustained ankle coverage,
  // excluding the very last sole pixels and ranking by mass to reject props.
  const ankle = Math.round(bottom - h * 0.115);
  const end = bottom - Math.round(h * 0.015);
  const clusters: { start: number; end: number; mass: number }[] = [];
  for (let x = 0; x < width && end > ankle; x++) {
    let mass = 0;
    for (let y = ankle; y < end; y++) mass += data[(y * width + x) * 4 + 3] / 255;
    if (mass < (end - ankle) * 0.4) continue;
    const last = clusters.at(-1);
    if (last && last.end === x) {
      last.end++;
      last.mass += mass;
    } else clusters.push({ start: x, end: x + 1, mass });
  }
  const [left, right] = clusters.filter(c => c.end - c.start >= 4)
    .sort((a, b) => b.mass - a.mass).slice(0, 2).sort((a, b) => a.start - b.start);
  return {
    width, height, data, top, bottom, torsoY: Math.round(top + h * 0.38), legTopY,
    splitX: right ? Math.round((left.end + right.start) / 2) : null,
    bootLeft: right ? Math.max(0, left.start - 4) : 0,
    bootRight: right ? Math.min(width, right.end + 4) : width,
  };
}

type Offset = [number, number];
interface Motion { head: Offset; torso: Offset; left: Offset; right: Offset }
const still: Record<Exclude<Pose, 'run' | 'idle'>, Motion> = {
  jump:   { head: [1, -1], torso: [0, -1], left: [2, -3], right: [-1, -2] },
  apex:   { head: [0, -1], torso: [0, 0], left: [1, -1], right: [-1, -1] },
  fall:   { head: [-1, 0], torso: [-1, 1], left: [-1, 1], right: [2, 2] },
  skid:   { head: [-2, 0], torso: [-1, 1], left: [1, -1], right: [4, 0] },
  land:   { head: [0, 3], torso: [0, 2], left: [-2, 0], right: [2, 0] },
  attack: { head: [2, 0], torso: [3, -1], left: [-2, 0], right: [2, 0] },
  hurt:   { head: [-3, 1], torso: [-2, 2], left: [-1, 0], right: [1, -1] },
  die:    { head: [0, -1], torso: [0, 0], left: [-5, -3], right: [5, -1] },
};

export const frameCounts: Record<Pose, number> = {
  run: 6, idle: 4, jump: 1, apex: 1, fall: 1, skid: 1, land: 1, attack: 1, hurt: 1, die: 1,
};

// Offsets are in logical pixels at the hero's on-screen height.
export function actorMotion(pose: Pose, frame: number): Motion {
  if (pose === 'idle') {
    return { head: [0, [0, -1, -1, 0][frame]], torso: [0, frame === 2 ? -1 : 0],
      left: [0, 0], right: [0, 0] };
  }
  if (pose !== 'run') return still[pose];
  const stride = [-4, -2, 2, 4, 2, -2][frame];
  return {
    head: [1, [0, -1, -2][frame % 3]],
    torso: [1 - Math.sign(stride), [0, -2, -1][frame % 3]],
    left: [stride, [0, -3, -2, 0, 0, 0][frame]],
    right: [-stride, [0, 0, 0, 0, -3, -2][frame]],
  };
}

export function composeActorFrame(actor: ActorSlices, pose: Pose, frame = 0) {
  const motion = actorMotion(pose, frame % frameCounts[pose]);
  const { top, bottom, torsoY, legTopY, splitX, bootLeft, bootRight } = actor;
  const scale = Math.max(1, (bottom - top) / 78);
  const pad = Math.ceil(5 * scale);
  const width = actor.width + 2 * pad;
  const height = actor.height + 2 * pad;
  const data = new Uint8ClampedArray(width * height * 4);
  const source = new Uint32Array(actor.data.buffer, actor.data.byteOffset, actor.width * actor.height);
  const result = new Uint32Array(data.buffer);
  // Join adjacent regions at the same destination row. Integer nearest-row
  // sampling keeps the neck and waist sealed even when the boots tuck up.
  function strip(x0: number, x1: number, y0: number, y1: number, from: Offset, to: Offset) {
    const start = y0 + Math.round(from[1] * scale);
    const rows = y1 + Math.round(to[1] * scale) - start;
    if (y0 >= y1 || x0 >= x1) return;
    for (let row = 0; row < rows; row++) {
      const t = row / rows;
      const y = y0 + Math.floor((row + 0.5) * (y1 - y0) / rows);
      const dx = Math.round((from[0] + (to[0] - from[0]) * t) * scale);
      const src = y * actor.width;
      const dst = (pad + start + row) * width + pad + dx;
      for (let x = x0; x < x1; x++) {
        if (actor.data[(src + x) * 4 + 3]) result[dst + x] = source[src + x];
      }
    }
  }
  const { head, torso, left, right } = motion;
  strip(0, actor.width, top, torsoY, head, head);
  strip(0, actor.width, torsoY, legTopY, [torso[0], head[1]], torso);
  if (splitX === null) {
    const hem: Offset = [Math.sign(left[0]), Math.round((left[1] + right[1]) / 2)];
    strip(0, actor.width, legTopY, bottom, torso, hem);
  } else {
    // The shared fabric above the ankles and outlying gear follow the torso.
    const hemY = Math.round(legTopY + (bottom - legTopY) * 0.36);
    strip(0, actor.width, legTopY, hemY, torso, torso);
    strip(0, bootLeft, hemY, bottom, torso, torso);
    strip(bootRight, actor.width, hemY, bottom, torso, torso);
    strip(bootLeft, splitX, hemY, bottom, torso, left);
    strip(splitX, bootRight, hemY, bottom, torso, right);
  }
  return { width, height, data, pad };
}

interface ActorFrame {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
  pad: number;
}
const actorCache = new WeakMap<HTMLImageElement, Map<string, ActorFrame> | null>();

function bakeActor(img: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx?.getImageData || !ctx.putImageData || !canvas.width || !canvas.height) return null;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  const actor = analyzeActor(ctx.getImageData(0, 0, canvas.width, canvas.height));
  if (!actor.bottom) return null;
  // Keep the long teacher's robe together, even if shoe tips peek out.
  if (img.src.endsWith('/teacher.png')) actor.splitX = null;
  const frames = new Map<string, ActorFrame>();
  let x = 0;
  for (const pose of Object.keys(frameCounts) as Pose[]) {
    for (let i = 0; i < frameCounts[pose]; i++) {
      const { data, width, height, pad } = composeActorFrame(actor, pose, i);
      if (!x) {
        canvas.width = width * Object.values(frameCounts).reduce((sum, n) => sum + n, 0);
        canvas.height = 2 * height;
        ctx.imageSmoothingEnabled = false;
      }
      const key = pose + i;
      ctx.putImageData(new ImageData(data, width, height), x, 0);
      frames.set(key, { canvas, x, y: 0, width, height, pad });
      frames.set(key + ':flash', { canvas, x, y: height, width, height, pad });
      x += width;
    }
  }
  const half = canvas.height / 2;
  ctx.drawImage(canvas, 0, 0, x, half, 0, half, x, half);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = '#fffde4';
  ctx.fillRect(0, half, x, half);
  return frames;
}

export function getActorFrame(img: HTMLImageElement, pose: Pose, frame: number, flash: boolean) {
  if (typeof document === 'undefined') return null;
  if (!actorCache.has(img)) {
    try {
      actorCache.set(img, bakeActor(img));
    } catch {
      // Cross-origin canvases may forbid readback. Avoid retrying every tick.
      actorCache.set(img, null);
    }
  }
  return actorCache.get(img)?.get(pose + frame + (flash ? ':flash' : '')) ?? null;
}

const sheetFlashes = new WeakMap<HTMLImageElement, HTMLCanvasElement | null>();

// Tint the entire atlas once so all frames share the same source rectangle.
export function getSheetFlash(img: HTMLImageElement): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || !img.naturalWidth || !img.naturalHeight) return null;
  if (sheetFlashes.has(img)) return sheetFlashes.get(img) ?? null;
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof ctx.drawImage !== 'function') {
    sheetFlashes.set(img, null);
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = '#fffde4';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  sheetFlashes.set(img, canvas);
  return canvas;
}
