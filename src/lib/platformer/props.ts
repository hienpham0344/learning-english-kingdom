import { stamp, type CanvasContext } from './sprite-cache';
import { getPropImage, type WorldPropId } from './world-assets';

const props = {
  crown: [
    '......y', '.y...gyg...y', '.gg..ogo..gg', '.gygggygggyg', '.ogyggaggygo', '..gygrrrgyg',
    '..ogggggggo', '..gyygayyyg', '..ooooooooo',
  ],
  mushroom: [
    '.....wwww', '...rrwwwwrr', '..rrrwwwwrrr', '.wwrrrrrrrrww', '.wwrrrrwwrrww',
    'rrrrrrwwwwrrrr', 'rrrwwrrwwrrrdr', 'ddrrrrrrrrrrdd', '..dddddddddd', '....offffo',
    '....fwkkwf', '....ffkkff', '....offffo',
  ],
  chest: [
    '...gggggggg', '.gggrrrrrrggg', 'gggyrrrrrrgygg', 'gogroooooorgog', 'gggggyyyyggggg',
    'odddogkkgodddo', 'ggggggkkgggggg', 'gygrooggoorgyg', 'gogrooddoorgog',
    'gggggggggggggg', 'oo..........oo',
  ],
  crest: [
    'ww......gg......ww', 'vwww...gyyg...wwwv', 'wvvww.ggyygg.wwvvw',
    '.wwwvgyyggyygvwww', '.vvwwgyhaahygwwvv', '..wwwgyahhaygwww',
    '...vvgyahhaygvv', '....wgyhaahygw', '......ggyygg', '.......gyyg', '........gg',
  ],
  star: ['...y', '..gyg', 'ggywygg', '.gyyyg', '..ygy', '.gg.gg'],
  lantern: [
    '....g', '...gog', '..ogggg', '.ddododd', '..gyyyg', '..gywyg', '..gywyg', '..gyryg',
    '.odgggdo', '...ogo', '....g',
  ],
  book: ['wwww..wwww', 'gywwggwwyg', 'gryygyyyrg', 'grrrgrrrrg', 'gggrgrrggg', '...gggg'],
  crystal: [
    '......h', '.....haw', '....hhaa', '....hhat', '....haat.h', '....haat.ha', '.h..haat.hat',
    '.ha.hatt.hat', '.hathatt.hat', '..hatatthat', '..tattthatt', '...mtttmtm',
  ],
  flower: ['..w', '.wyw', '..w', 't.m.t', '.tmt'],
  sign: ['.....o', 'ooooooo', 'offfoooog', 'offffggggo', 'odddoooog', 'ooooooo', '....do', '....do', '....do', '....do'],
};

export function prop(ctx: CanvasContext, name: keyof typeof props, x: number, foot: number, width: number) {
  const rows = props[name];
  const size = name === 'crest' ? 20 : 16;
  stamp(ctx, name, size, x, foot, width, {}, paint =>
    paint(Math.floor((size - Math.max(...rows.map(row => row.length))) / 2), size - 1 - rows.length, rows));
}

/**
 * Draws an extracted high-craft 16-bit world prop (`oak-tree`, `cottage`, `portal-arch`, `throne-statue`)
 * bottom-aligned at `(x, foot)` with proportional width. Returns true if drawn from PNG.
 */
export function worldProp(
  ctx: CanvasContext,
  id: WorldPropId,
  x: number,
  foot: number,
  targetHeight: number,
  flipX = false,
): boolean {
  const img = getPropImage(id);
  if (!img || typeof ctx.drawImage !== 'function') return false;
  const targetWidth = Math.max(16, Math.round(img.naturalWidth * (targetHeight / img.naturalHeight)));
  ctx.save();
  ctx.translate(Math.round(x), Math.round(foot));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(img, -Math.round(targetWidth / 2), -Math.round(targetHeight), targetWidth, Math.round(targetHeight));
  ctx.restore();
  return true;
}

export function coin(ctx: CanvasContext, x: number, y: number, t: number, size = 22) {
  const frame = Math.floor(t * 9) % 4;
  stamp(ctx, 'coin' + frame, 16, x, y + size / 2, size, {}, paint => {
    const width = [12, 8, 4, 8][frame];
    for (let i = 0; i < 14; i++) {
      const inset = Math.min((width - 2) / 2, i === 0 || i === 13 ? 3 : i < 3 || i > 10 ? 1 : 0);
      const line = Array.from({ length: width - 2 * inset }, (_, j) => {
        if (j === 0 || i === 0) return 'y';
        if (j === width - 2 * inset - 1 || i > 11) return 'o';
        if ((i + j + frame * 3) % 14 === 4) return 'w';
        if (i > 3 && i < 10 && j === width / 2 - 1) return 'o';
        return 'g';
      });
      paint(8 - width / 2 + inset, i + 1, [line.join('')]);
    }
  });
}
