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

function raster(ctx: CanvasContext, pixels: string[], size: number, width: number) {
  const unit = width / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size;) {
      const color = pixels[y * size + x];
      const start = x++;
      while (x < size && pixels[y * size + x] === color) x++;
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(start * unit), Math.round(y * unit),
          Math.round(x * unit) - Math.round(start * unit), Math.round((y + 1) * unit) - Math.round(y * unit));
      }
    }
  }
}

export function stamp(ctx: CanvasContext, name: string, size: number, x: number, foot: number,
  width: number, palette: Palette, draw: (paint: Matrix) => void, facing = 1, flash = false): void {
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
  ctx.translate(-Math.round(width / 2), -Math.round(width));
  if (sprite.canvas && typeof ctx.drawImage === 'function') ctx.drawImage(sprite.canvas, 0, 0, Math.round(width), Math.round(width));
  else raster(ctx, sprite.pixels, size, width);
  ctx.restore();
}
