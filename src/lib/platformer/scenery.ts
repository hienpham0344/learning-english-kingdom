import { prop } from './props';
import { stamp, type CanvasContext as Ctx } from './sprite-cache';
import type { BiomeThemeId, Platform } from './types';

const palettes = {
  // Sky, horizon, cloud, skyline, near ridge, turf, tile, tile shadow, magic.
  village: ['#51b4f5','#ffedba','#fffdf0','#809acb','#62be83','#88e44e','#aa6447','#694055','#6aeaff'],
  school_meadow: ['#479bfa','#fffbd4','#fffffb','#7297b5','#7bbd73','#b4ef49','#b7774a','#70455b','#ffd457'],
  haunted_castle: ['#252258','#cc7daa','#a597d6','#544478','#39335e','#9f94b1','#655781','#363050','#cd8cff'],
  crystal_forest: ['#144875','#49e6bf','#7de6d7','#217d85','#16696b','#6bd99c','#468181','#244452','#56ffde'],
  dragon_cavern: ['#391d49','#ff8140','#ffb34d','#8a3748','#55283e','#ffc363','#563950','#302139','#ff8056'],
  lightning_tower: ['#232564','#929ef0','#c6d4ff','#51488c','#403777','#8ffbff','#a4b4e0','#535081','#69f1ff'],
  royal_citadel: ['#bb395e','#ffdc81','#ffe7a6','#ad526b','#893857','#f34b62','#f1c387','#973d51','#ffd744'],
};

export const magic = (theme: BiomeThemeId) => palettes[theme][8];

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
  slices.forEach(([left, width], i) => rect(c, color, x + left * scale, y + i * scale, width * scale, scale));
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

function castle(c: Ctx, x: number, y: number, theme: BiomeThemeId, time: number) {
  const [, , , stone, shade] = palettes[theme];
  const school = theme === 'school_meadow';
  const storm = theme === 'lightning_tower';
  const dark = theme === 'haunted_castle';
  rect(c, stone, x - 104, y - 70, 208, 120);
  for (let i = -6; i <= 6; i++) rect(c, stone, x + i * 16 - 6, y - 78, 11, 9);
  for (let i = -2; i <= 2; i++) {
    const tx = x + i * 47;
    const top = y - (i === 0 ? 152 : Math.abs(i) === 1 ? 100 : 118);
    const r = i === 0 ? 23 : 16;
    rect(c, stone, tx - r, top, r * 2, y - top);
    rect(c, shade, tx + r - 7, top, 7, y - top);
    rect(c, shade, tx - r - 3, top, r * 2 + 6, 5);
    const rows = storm ? 17 : dark ? 13 : 9;
    for (let j = 0; j < rows; j++) {
      const half = 2 + Math.round((r + 2) * j / rows);
      rect(c, shade, tx - half, top - (rows - j) * 5, half * 2, 5);
    }
    if (storm) {
      rect(c, '#87edff', tx - 2, top - 92, 4, 140);
      sparkle(c, tx, top - 92, '#c0fcff', 4);
    } else if (!dark) {
      rect(c, shade, tx - 1, top - 71, 3, 31);
      banner(c, tx + 2, top - 70, time + i, 2);
    }
    for (let j = 0; j < 3; j++) {
      rect(c, '#ffdf96', tx - 9 + j * 7, top + 14, 4, 13);
    }
    if (!i && school) {
      rect(c, shade, tx - 16, top + 8, 32, 32);
      rect(c, '#ffffdc', tx - 13, top + 11, 26, 26);
      rect(c, shade, tx, top + 13, 3, 12);
      rect(c, shade, tx - 6, top + 23, 9, 3);
    }
  }
}

function tree(c: Ctx, x: number, foot: number, pink: boolean, forest: boolean) {
  const palette = forest ? { l: '#69edbb', m: '#28b998', s: '#19617a' } :
    pink ? { l: '#fff0cd', m: '#ffabc1', s: '#ce628c' } :
      { l: '#c0ed58', m: '#62c751', s: '#22815e' };
  stamp(c, 'tree' + pink + forest, 24, x, foot, forest ? 206 : 146, palette, paint => {
    paint(5, 11, ['do........od', '.do......od', '..doo..ood', '...dooodd', '....dood',
      '....dood', '....dood', '....dood', '....dood', '...ddoood', '..ddoodood', '.dddooodddd']);
    paint(1, 1, [
      '.........llll', '.......lllllmmm', '......llmlmmmmms', '....llmmmmmmmmmmll', '...llllmmmmmlmmlllm',
      '...llmmmmmmsmmmmmmms', '..mmmmmssmmssmmmsmms', '.llmmssmlmmmmmssmmsss', 'lllmmmmllmmmmmmlmmmllm',
      'lmmmlmmmmmsssmmmmmmlmm', 'mmmmmmsmmssssmmmssmmms', '.mssmssss..ssssmmssms', '..sssss......sssss',
    ]);
  });
}

export function scenery(c: Ctx, theme: BiomeThemeId, time: number, cameraX: number,
  ground: number, width: number, height: number) {
  const [sky, horizon, mist, far, near] = palettes[theme];
  const cave = theme === 'dragon_cavern';
  const forest = theme === 'crystal_forest';
  const sunny = theme === 'village' || theme === 'school_meadow';
  const royal = theme === 'royal_citadel';
  rect(c, sky, 0, 0, width + 1, height + 1);
  for (let i = 1; i <= 20; i++) {
    c.globalAlpha = i / 20;
    rect(c, horizon, 0, Math.floor(ground * (i - 1) / 20), width + 1, Math.ceil(ground / 20));
  }
  c.globalAlpha = 1;
  if (!cave && !forest) {
    const r = theme === 'haunted_castle' ? 40 : 29;
    const cx = Math.round(width * 0.76);
    for (let i = -r; i < r; i += 4) {
      const half = Math.round(Math.sqrt(r * r - i * i));
      rect(c, sunny || royal ? '#fff9b4' : '#fff4ea', cx - half, ground * 0.21 + i, half * 2, 4);
    }
  }
  c.globalAlpha = 0.7;
  for (let i = -1; i < width / 215 + 2; i++) {
    const x = i * 215 - ((cameraX * 0.1 + time * 9) % 215);
    cloud(c, x, ground * 0.16 + (i % 3) * 31, mist, 4);
    cloud(c, x + 85, ground * 0.44 + (i % 2) * 19, mist, 3);
  }
  c.globalAlpha = 1;
  if (!cave && !forest) {
    for (let x = 355 - cameraX * 0.21 % 770; x < width + 130; x += 770) {
      castle(c, x, ground - 60, theme, time);
    }
  }
  for (const layer of [0, 1]) {
    const scroll = Math.round(cameraX * (layer ? 0.49 : 0.31));
    const step = cave ? 10 : 12;
    for (let i = -step; i < width + step; i += step) {
      const x = i + scroll - scroll % step;
      const wave = Math.sin(x / 75 + layer * 5) + 0.6 * Math.sin(x / 37);
      const peak = Math.abs((x + layer * 70) % 220 - 110);
      const rise = cave ? peak * 1.5 : 50 + wave * 19;
      const y = ground - Math.round((rise + (layer ? 0 : 41)) / 4) * 4;
      const px = i - scroll % step;
      rect(c, layer ? near : (sunny ? '#99dca0' : far), px, y, step, height - y + 1);
      if (sunny) rect(c, layer ? '#a3df6b' : '#cfed9d', px, y, step, 5);
      if (cave && peak < 75) rect(c, '#ff703c', px, y + 10, step, 5);
    }
  }
  for (let i = -1; i < width / 260 + 2; i++) {
    const index = i + Math.floor(cameraX * 0.66 / 260);
    const x = i * 260 - cameraX * 0.66 % 260;
    if (sunny || forest) tree(c, x + 65, ground + 6, theme === 'village' && index % 2 === 0, forest);
    if (theme === 'school_meadow') {
      prop(c, 'book', x + 176, ground - 139 + Math.sin(time * 2 + index) * 6, 38);
      rect(c, '#fff', x + 143, ground - 123, 18, 5);
    } else if (forest) {
      prop(c, 'crystal', x + 139, ground, 78);
      prop(c, 'crystal', x + 182, ground, 49);
    } else if (royal || theme === 'lightning_tower') {
      rect(c, '#9b7ba3', x + 22, ground - 244, 46, 244);
      rect(c, '#ffe7ab', x + 26, ground - 244, 30, 244);
      rect(c, royal ? '#fff9d1' : '#70faff', x + 31, ground - 244, 9, 244);
      for (const y of [0, 222]) rect(c, '#ffbd47', x + 14, ground - 246 + y, 60, 18);
      if (royal) {
        rect(c, '#86274a', x + 69, ground - 232, 64, 122);
        rect(c, '#e33e56', x + 75, ground - 232, 52, 119);
        prop(c, 'crest', x + 101, ground - 150, 54);
      }
    } else if (!cave && !sunny) {
      rect(c, '#362d55', x + 27, ground - 100, 12, 100);
      for (let j = 0; j < 4; j++) {
        rect(c, j % 2 ? '#ffb43d' : '#ff6537', x + 21 + j * 4, ground - 112 - j * 4 + Math.sin(time * 15 + j) * 5, 10, 22);
      }
    }
    if (!sunny) sparkle(c, x + 168, ground - 74 + Math.sin(time + index) * 15, mist);
  }
}

export function terrain(c: Ctx, theme: BiomeThemeId, tile: Platform, left: number, right: number, floor: number) {
  const [, , , , , turf, brick, shade] = palettes[theme];
  const grass = theme === 'village' || theme === 'school_meadow' || theme === 'crystal_forest';
  const y = tile.y;
  const end = Math.min(right + 40, tile.x + tile.width);
  const start = tile.x + Math.max(0, Math.floor((left - tile.x) / 32)) * 32;
  if (tile.oneWay) {
    rect(c, '#432840', tile.x, y, tile.width, 17);
    for (let x = tile.x + 2; x < end - 2; x += 20) {
      const width = Math.min(18, end - x - 2);
      rect(c, '#be693e', x, y + 2, width, 12);
      rect(c, '#ffd587', x, y + 2, width, 4);
      rect(c, '#653548', x + 3, y + 7, 3, 3);
    }
    for (const x of [tile.x + 6, tile.x + tile.width - 18]) {
      rect(c, '#7c4340', x, y + 13, 12, 11);
      if (tile.motion) sparkle(c, x + 4, y + 18, '#7affff');
    }
    return;
  }
  if (tile.height < 32) {
    rect(c, shade, tile.x, y, tile.width, tile.height);
    for (let x = tile.x; x < end; x += 27) {
      rect(c, brick, x + 2, y + 2, 24, 13);
      rect(c, '#ffe595', x + 2, y + 2, 24, 3);
      rect(c, turf, x + 10, y + 7, 6, 5);
    }
    return;
  }
  const depth = Math.min(tile.height, floor - y + 2);
  rect(c, shade, start, y, end - start, depth);
  for (let x = start; x < end; x += 32) {
    const width = Math.min(32, end - x);
    for (let j = 13; j < depth; j += 22) {
      const inset = (j + Math.floor(x / 32)) % 3;
      rect(c, brick, x + 1, y + j, width - 2, 19);
      rect(c, shade, x + 5 + 5 * inset, y + j + 5, 6, 4);
      rect(c, grass ? '#d89158' : turf, x + 2, y + j, width - 5, 3);
    }
    rect(c, grass ? '#368446' : '#643c5f', x, y, width, 14);
    rect(c, turf, x, y, width, 9);
    rect(c, grass ? '#d7fa77' : '#ffe3a3', x, y, width, 3);
    if (width >= 24 && grass) {
      rect(c, turf, x + 5, y + 7, 11, 6);
      rect(c, turf, x + 12, y + 12, 4, 5);
      if (Math.floor(x / 32) % 4 === 1) prop(c, 'flower', x + 12, y, 28);
    }
  }
}
