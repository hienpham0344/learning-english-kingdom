import type { Monster, Pose } from './types';
import type { CanvasContext } from './sprite-cache';
import { actorMotion, frameCounts, getActorFrame, getSheetFlash, stamp, type Matrix } from './sprite-cache';
import {
  getActorImage, getActorSheetImage, getFlashSilhouette, getMonsterImage, getMonsterSheetImage,
} from './world-assets';

// Cell sizes and exclusive foot baselines match scripts/generate-sprite-sheets.py.
const actorGrid = { width: 272, height: 160, baseline: 144 };
const monsterGrid = { width: 288, height: 240, baseline: 212 };
const actionColumns = { jump: 0, apex: 1, fall: 2, skid: 3, land: 4, hurt: 5 };

function drawCell(
  ctx: CanvasContext, img: HTMLImageElement, grid: typeof actorGrid, col: number, row: number,
  x: number, foot: number, scale: number, flip: boolean, flash: boolean,
) {
  const { width, height, baseline } = grid;
  const half = Math.round(width * scale / 2);
  const source = flash ? getSheetFlash(img) ?? img : img;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(foot));
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(source, col * width, row * height, width, height,
    -half, -Math.round(baseline * scale), half * 2, Math.round(height * scale));
  ctx.restore();
}

function actorCell(pose: Pose, index: number): [number, number] {
  switch (pose) {
    case 'idle': return [index % 6, 0];
    case 'run': return [index % 6, 1];
    case 'attack': return [index % 4, 3];
    case 'die': return [index % 4, 4];
    default: return [actionColumns[pose], 2];
  }
}

const classes = [
  ['#263987', '#3066cc', '#57adff', '#83f6ff'],
  ['#442066', '#8745c7', '#c28aff', '#ffadff'],
  ['#105142', '#219958', '#80dc54', '#caff65'],
  ['#1c5368', '#17999f', '#61ead1', '#79fff6'],
  ['#781f43', '#c32b4c', '#ff6752', '#ff982e'],
  ['#98602d', '#e7a32c', '#ffe677', '#fff591'],
  ['#233576', '#3658ba', '#67aaff', '#fff577'],
];

const hats = [
  [
    '...aaaal', '..allmmmml', '.allms..sml', '.lmms....sm',
    '..ss..gggg', '....vvlwwvvl', '...vlwwvvvllm', '..mlwvvlllmmms',
    '..mlvllmmmmmms', '.oggggggyyggggo', '.osmsvvvvwwvvvs', '..smsbvbvbvbvbs',
    '..smsbvbvbvbvbs', '...ssbbbbbbbbs',
  ],
  [
    '...llmml', '..lmmmsmm', '.lms..smmm', '.ms...slmm', '.....smlmmm',
    '....smllmmms', '....smlmmmsms', '...smlmmmmmms', '...oggggygggo',
    '..oggygyyygggo', 'smmllmlmymlmmmms', 'ssmmmmmmmmmmmmss',
  ],
  [
    '...........w', '..........wh', '...gy....wh', '...ggg..wh', '....ogywh',
    '....omlllm', '...mllmllmm', '..sllmlmmmms', '..mlmmmmmmsms', '.oggymmmmmmmms',
    '.smggggooogggggg', 'ssmmllllllllmms',
  ],
  [
    '................', '..ww........ww', '..wrw......wrw', '..wrrwwwwwwrrw',
    '..wrowwwwwworw', '..wowwwwwwwwww', '..wwwwwwwoogww', '.wwwwwwwwwoogww',
    '.bddddddddddddb', '.bggaaggddgaagg', '.ogyhhtgoogwhht', '..oggggo..ogggg',
  ],
  [
    '.y............y', '.yg..........gy', '.ggg........ggg', '..ogy..gg..ygo',
    '...ooggllggoo', '....olmlmlmo', '...lmlmmlmmlm', '..lmlmmmgmmmms', '.omlmmmgymmmmmo',
    '.ogmmmgaygmmmgo', '..sgmmggggmmgs', '..ssgssmmssgss', '..mswysssywssm', '..msbvvvvvvbsm',
  ],
  [
    '.......g', '......gyg', '.......g', '...g.......g', '..gyg.....gyg',
    '..ogggggggggo', 'ygodgggygggdogy', '.yggddyayddggy', '..ygdggrgggdgy', '..oyggygygggyo',
    '...oggggggggo', '...ddffddffdd',
  ],
  [
    '........g', '.......gyg', '.....gggyggg', '......gyyyg', '......yg.gy',
    '.....llm', '....llmmm', '...llmmmms', '...lmmlmms', '..ggygggygg',
    'smllmlmmlmlmms', '.ssmmmmmmmmms',
  ],
];

const tools = [
  ['.....a', '....awa', '....awa', '...awva', '...awva', '..awva', '..awva', '.awva', '.awva', 'ggwggg', '.gyg', '..d', '..d', '..g'],
  ['...a', '..aya', 'aaywyaa', '.ayyya', '..ygy', '.g.g.g', '...o', '...g', '...o', '...g', '...o', '...g', '...o', '...g', '...o', '...g', '...o', '...g'],
  ['g', 'bg', 'bog', 'b.og', 'b..yg', 'b...g', 'b...og', 'b....g', 'b....o', 'b....g', 'b...og', 'b...g', 'b..yg', 'b.og', 'bog', 'bg', 'g'],
  ['..oo', '..ww', '..vw', '.wvvw', 'whhaaw', 'whattw', 'wattmw', '.wvvw'],
  ['......y', '.....yg', '...r.yg', '...gyyy', '..gywwg', '..gywyg', '.gywwgo', '.gywygr', '.gwwgr', 'oywyg', 'ogwgr', 'ogwg', 'gggggg', '.ogo', '..d', '..d', '..g'],
  ['..y', '.gyg', 'gyayg', '.gyg', 'g.g.g', '.ggg', '..o', '..g', '..o', '..g', '..o', '..g', '..o', '..g', '..o', '..g'],
];

export type { Pose } from './types';

// Source pixels in the six 128px-tall actor PNGs. Keep the helmet and
// splayed boots while cropping the prop held to the right of the torso.
// [body centre, eye centre X/Y, right edges of head, torso and boots]
const panicSlices = [
  [62, 75, 43, 96, 85, 103], [54, 59, 49, 96, 74, 77],
  [64, 74, 41, 99, 85, 94], [53, 62, 43, 88, 74, 88],
  [60, 72, 45, 94, 83, 99], [54, 59, 47, 96, 74, 77],
];

function paintPanic(paint: Matrix, eyeX: number, eyeY: number) {
  paint(eyeX, eyeY, ['kfkffkfk', 'fkffffkf', 'kfkffkfk', 'fffkkfff', 'fffrrfff']);
  const arm = ['.ff', 'ffbf', 'bvvb', '.ggg', '.sllm', '..smlm', '...smgg', '....sgyg', '.....sgg'];
  paint(3, 12, arm);
  paint(19, 12, arm.map(row => row.padEnd(8, '.').split('').reverse().join('')));
}

export function knight(
  ctx: CanvasContext,
  avatarId: string,
  x: number,
  foot: number,
  time: number,
  pose: Pose,
  facing: number,
  flash = false,
  teacher = false,
  frameIndex?: number,
  spinRad = 0,
): void {
  ctx.imageSmoothingEnabled = false;
  const sheet = getActorSheetImage(avatarId, teacher);
  if (sheet?.complete && sheet.naturalWidth > 0 && typeof ctx.drawImage === 'function') {
    const index = Math.floor(frameIndex ?? (pose === 'run' ? time * 10 : (time * 4) % 4));
    const [col, row] = actorCell(pose, index);
    drawCell(ctx, sheet, actorGrid, col, row, x, foot, (teacher ? 84 : 78) / 128, facing < 0, flash);
    return;
  }
  const frame = Math.floor(frameIndex ?? time * (pose === 'run' ? 15 : 3)) % frameCounts[pose];
  const id = teacher ? 6 : /^knight-[1-6]$/.test(avatarId) ? Number(avatarId.slice(-1)) - 1 : 0;
  const img = getActorImage(avatarId, teacher);
  const useImage = img && typeof ctx.drawImage === 'function';
  const targetH = useImage ? (teacher ? 84 : 78) : 64;
  const dying = pose === 'die';
  const spinning = dying && spinRad !== 0 && typeof ctx.rotate === 'function';
  if (spinning) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(foot) - targetH / 2);
    ctx.rotate(spinRad);
    x = 0;
    foot = targetH / 2;
  }
  if (useImage) {
    const sprite = getActorFrame(img, pose, frame, flash);
    const scale = targetH / img.naturalHeight;
    const pad = sprite ? Math.round(sprite.pad * scale) : 0;
    const width = Math.round(img.naturalWidth * scale) + 2 * pad;
    const height = targetH + 2 * pad;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(foot));
    if (teacher ? facing > 0 : facing < 0) ctx.scale(-1, 1);
    const left = -Math.round(width / 2);
    if (dying && !teacher && img.naturalHeight === 128) {
      const [bodyX, eyeX, eyeY, head, torso, boots] = panicSlices[id];
      const source = sprite?.canvas ?? (flash ? getFlashSilhouette(img) ?? img : img);
      const sx = (sprite?.x ?? 0) + (sprite?.pad ?? 0);
      const sy = (sprite?.y ?? 0) + (sprite?.pad ?? 0);
      const drawStrip = (top: number, bottom: number, right: number) => {
        const y = Math.round(top * scale);
        ctx.drawImage(source, sx, sy + top, right, bottom - top,
          -Math.round(bodyX * scale), y - targetH, Math.round(right * scale), Math.round(bottom * scale) - y);
      };
      drawStrip(0, 60, head);
      drawStrip(60, 98, torso);
      drawStrip(98, 128, boots);
      const [s, m, l] = classes[id];
      stamp(ctx, 'panic' + id, 32, 0, -6, 64, { s, m, l }, paint => {
        paintPanic(paint, 12 + Math.round((eyeX - bodyX) * scale / 2), Math.round((eyeY * scale - 11) / 2));
      }, 1, flash);
    } else if (sprite) {
      ctx.drawImage(sprite.canvas, sprite.x, sprite.y, sprite.width, sprite.height,
        left, pad - height, width, height);
    } else {
      const source = flash ? getFlashSilhouette(img) ?? img : img;
      ctx.drawImage(source, left, -height, width, height);
    }
    ctx.restore();
    if (spinning) ctx.restore();
    return;
  }

  // Headless / SSR / initial-load procedural fallback
  const [s, m, l, a] = classes[id];
  const motion = actorMotion(pose, frame);
  const air = pose === 'jump' || pose === 'apex' || pose === 'fall' || dying;
  const run = pose === 'run';
  const attack = pose === 'attack';
  // One source cell covers two screen pixels in the procedural sprite.
  const cell = (n: number) => Math.sign(n) * Math.round(Math.abs(n) / 2);
  const bob = cell(motion.torso[1]);
  const lean = cell(motion.torso[0]);
  const stride = motion.left[0];
  stamp(ctx, 'hero' + id + pose + frame, 32, x, foot, 64, { s, m, l, a }, paint => {
    const top = 2 + bob;
    const headY = 2 + cell(motion.head[1]);
    const headX = cell(motion.head[0]);
    const cape = id === 5 ? 'w' : 'm';
    const flap = air || run || attack;
    const cloth = flap ? [
      '.......ssssss', '...ssmmmlmlms', '.sllmmmlmmms', 'smmmmlmmmsms',
      '..smmmlmsms', '.smmlms.ss', 'ssms.s',
    ] : ['.....ssss', '....smlms', '....smlms', '...smlmms', '..smllmms', '..smlmms', '.smlmms', 'smllmms', 'ogggooo'];
    paint(flap ? 1 : 5, (flap ? 16 : 18) + bob + (pose === 'fall' ? -3 : 0) + (air ? frame : 0),
      cloth.map(row => row.replaceAll('m', cape)));
    for (const side of [-1, 1]) {
      const [dx, dy] = side === -1 ? motion.left : motion.right;
      const boot = 13 + side * 3 + cell(dx);
      paint(boot, 24 + cell(dy), ['sss', 'bvb', 'ogo', 'ddd', 'dood', 'kkkk']);
    }
    paint(9 + lean, top + 14, [
      '..gwwwwg', '.ggmwwmgg', 'glymmymllg', 'ommlgymmmg', 'smmmgmlmms',
      '.ddgyggdd', '.ssmggmms', '.lmmlmlml', 'ggoooogggg',
    ]);
    if ([1, 5, 6].includes(id)) {
      paint(8 + lean, top + 20, ['..smmgmmms', '.smlmgmlmms', '.smmlglmmms', 'oggggygggggo']);
    }
    paint(9 + headX, headY + 8, [
      '..dddddddd', '.doooddoood', 'dooffddffood', 'dodffffffffd', 'ddffkkfffkkf',
      'dfffwkfffwkf', 'ddfrfffrffrf', '.ddffffkkff', '...offffff',
    ]);
    if (teacher) {
      paint(8 + headX, headY + 11, ['...kkk..kkk', '..kwvvkkwvvk', '..kvkkvkvkkk', '...kkk..kkk', 'd..rfkkkkfrd', 'do..ffrrffd']);
    }
    paint(7 + headX, headY, hats[id]);
    if (id === 0 || id === 4) {
      paint(10 + lean, top + 13, ['sbbvvvvvvvbs', '.sbvbvbvbbs', '..svvvvvbs', '....bbbb']);
    }
    if (dying) {
      paintPanic(paint, 12, 13);
      return;
    }
    const hand = top + 19 - (attack ? 3 : 0) + (stride < 0 ? 1 : 0);
    paint(17 + lean, hand - 2, ['ggg', 'yglmm', 'ogmsvv', '.ssbff']);
    paint(8 + lean, top + 17 + (stride > 0 ? 1 : 0), ['gygg', 'gllg', 'smms', 'sffb']);
    if (id === 0 || id === 4) {
      paint(6 + lean, top + 18, ['..ggg', 'gglylgg', 'gmlglmg', 'gmgygmg', 'gmmgmmo', '.gmlmg', '..gmg', '...g']);
    } else if (id === 5) {
      paint(5 + lean, top + 18, ['wwww.www', 'gywwgwwyg', 'gryygyyrg', 'grrrgrrrg', 'gggrgrggg', '...ggg']);
    }
    const gear = tools[teacher ? 1 : id];
    paint(attack ? 24 : 21 + lean, hand - (teacher ? 13 : [10, 12, 8, 5, 13, 11][id]), gear);
  }, facing, flash);
  if (spinning) ctx.restore();
}

const beasts: Record<string, string[]> = {
  'chalk-golem': [
    '.......bvvvvvb', '......bwwwwwwvb', '.....bwwvvvwwvbb', '.....bvbbbbbbbvb',
    '.....bvkaakkakvb', '.....bvkaakkakvb', '.....bvvvbbvvvbb', '......bbvvvvbbb',
    '...vvvggoorrgggvvv', '..vwwwvrrgggrrvwwwv', '..bvvvbrgwaagrbvvvb', '...bbbbrgawagrbbbb',
    '......brgawagrb', '......brgwaagrb', '......brrgggrrb', '......ggggooggg',
    '......bvvvvvvvb', '......bbb..bbb', '.....vwwv..vwwv', '....bvvvb..bvvvb',
  ],
  'castle-goblin': [
    '..........g', '.........gyg', '.......ggoggg', '.....ogoorrroog', '....ogrryrryrrog',
    'gg..grrrrrrrrrrg..gg', 'ogygggggggggggggggyo', '.ogttkkkkkkkkkktgo', '..ogtkwwkkkwwkttg',
    '...ottgykkkygttto', '....gttrttttrttg', '....ggwkkwkkwggg', '...gorggoyoggrog',
    '...gorggykyggrog', '...godddoyodddog', '...ggggggggggggg', '.....stt...tts',
    '....ssmt...tmss', '....dooo...oood',
  ],
  'friendly-slime': [
    '.......y...y...y', '.......gg.gyg.gg', '.......gyggaggyg', '.......ogggggggo',
    '.......ttttttttt', '.....tthhhhhhhatt', '....thwwwaaaaaaatt', '...thwwaaaatttaaatt',
    '..thwaaaattttttttatt', '..thaaattttttttttttt', '.thaaatkktttttkktttmt',
    '.taaatkwkttttkwktttmt', '.taatttkktttttkktttmt', '.tatrrrtttkktttrrrtmt',
    '.tatttrttkrrktttrttmt', '..ttttttttttttttttmm', '...tmmmmtttttttmmmt', '.....ttmmmmmmmmmtt',
  ],
  'present-simple-dragon': [
    '.......y......y', '.......yg....gy', '........gg..gg', '.......ttgggttt',
    '......thattattmt', '.....thattmtttmmt', '.....tgytttttygmt', '.....tkgytttygkmt',
    '...ttttttttttttmt', '..thattkttkttttt', '..ttttttttttttmt', '...twwkkkkwwtmm',
    '.....tttttttgmmmt', '......mtggggytmmmt', '.....tmgywvygmttmt..g', '....tttgyvkygtmtmtttg',
    '....mmmgyykygmtmtmmmt', '......mmgggggmtttttt', '.....tmtmmmmmtmt', '....twwt....twwt',
  ],
  'present-continuous-wizard': [
    '..........hhha', '.........hhpppp', '........hppps..p', '.......hppppps', '......ppgppppps',
    '.....ppgygppppps', '....ggggagggggggg', '..hppppppppppppppph', '...ssggggpgggggsss',
    '....sghhggghhhgs', '....pgwkgygkwggp', '....sgkkgygkkggs', '.....pssgogsssp',
    '.....ppggggggpp', '....hppppaapppps', '....ppppgaagppps', '...hpppgppppgppps',
    '...gppgsppppsgppg', '..psggssssssssggsp',
  ],
  'royal-boss': [
    '....y...........y', '....gy.........yg', '....ogy..gyg..ygo', '.....ogg.gag.ggo',
    '......ggggggggg', '.....gooyyyyyyog', '.....ggyggaggygg', '.....owgggygggwo',
    '.....owwkkgkkwwo', '......wrygygyrw', '......wkwgggwkw', '.....gwwygygywwg',
    '....gygwwoogwwgyg', '...gygggwrrrwgggyg', '...oggrgggygggrggo', '....rggrgpapgrggr',
    '....rrgogyaygogrr', '....rrgoggyggogrr', '.....gooowwwooog',
    '.....gygo...ogyg', '....gyygg...ggyyg', '....wwwoo...oowww',
  ],
};

function appendages(id: string, paint: Matrix, frame: number) {
  if (id === 'royal-boss' || id === 'present-simple-dragon') {
    const wing = id === 'royal-boss'
      ? ['w', 'ww', 'vww', 'wwww', '.wwww', 'vvwwwg', '.vwwwgg', '..vvwwg', '...vvwg']
      : ['t', 'tt', 'tgt', 'tggt', 'tgggt', 'tgoogt', 'toooot', 't..oot', '....ot'];
    paint(1, 1 + frame * 3, wing);
    paint(16, 1 + frame * 3, wing.map(row => row.padEnd(7, '.').split('').reverse().join('')));
  }
  if (id === 'chalk-golem') {
    for (const x of [1, 18]) {
      paint(x, 13 + (x === 1 ? frame : 1 - frame), ['bvvb', 'vwwv', 'bvvb', 'baab', 'vwwv', 'vwwv', 'bbbb']);
    }
  }
}

export function monsterVisualHeight(size: number): number {
  if (size >= 110) return 120; // Final stage boss
  if (size >= 75) return 88; // Regular bay guarding monster
  return Math.max(52, Math.round(size));
}

export type ExtendedMonster = Monster & {
  patrolMinX?: number; patrolMaxX?: number; vx?: number; facing?: 1 | -1;
  shielded?: boolean; stunTimer?: number; deathPhase?: 0 | 1 | 2 | 3;
  deathTimer?: number; telegraphTimer?: number;
};

const monsterCycles: Record<string, { height: number; fps: number; lift: number[] }> = {
  'friendly-slime': { height: 150, fps: 8, lift: [0, 0, 0, 4, 11, 6] },
  'present-simple-dragon': { height: 176, fps: 7, lift: [9, 6, 4, 8, 14, 13] },
  'present-continuous-wizard': { height: 170, fps: 5, lift: [9, 12, 14, 12, 9, 7] },
  'chalk-golem': { height: 150, fps: 5, lift: [0, 0, 2, 0, 0, 1] },
  'castle-goblin': { height: 149, fps: 9, lift: [0, 1, 3, 0, 1, 4] },
  'royal-boss': { height: 190, fps: 4, lift: [0, 0, 1, 2, 0, 1] },
};

export function monsterSheetPose(spriteId: string, time: number, m?: ExtendedMonster) {
  const sheet = getMonsterSheetImage(spriteId);
  if (!sheet?.complete || !sheet.naturalWidth) return null;
  const { height, fps, lift } = monsterCycles[spriteId] ?? monsterCycles['chalk-golem'];
  const tick = Math.floor(time * fps) % 6;
  let row = 0;
  let col = tick;
  if (m?.deathPhase) {
    row = 3;
    col = m.deathPhase === 2 ? 1 + Math.floor((m.deathTimer ?? time) * 10) % 2
      : m.deathPhase === 1 ? 0 : 3;
  } else if (m && (m.hurtTimer > 0 || (!m.shielded && (m.stunTimer ?? 0) > 0))) {
    row = 2;
    col = Math.floor(time * 8) % 2;
  } else if (m && (m.counterAttackTimer > 0 || (m.telegraphTimer ?? 0) > 0)) {
    row = 1;
    col = m.counterAttackTimer > 0 ? Math.max(0, Math.min(3, Math.floor((0.36 - m.counterAttackTimer) * 4 / 0.36)))
      : (m.telegraphTimer ?? 0) > 0.16 ? 0 : 1;
  }
  return { sheet, height, row, col, lift: row === 0 ? lift[tick] : 0 };
}

export function monster(
  ctx: CanvasContext,
  spriteId: string,
  x: number,
  foot: number,
  size: number,
  time: number,
  flash = false,
  squash = 0,
  facing: 1 | -1 = -1,
  pose = monsterSheetPose(spriteId, time),
): void {
  ctx.imageSmoothingEnabled = false;
  if (pose && typeof ctx.drawImage === 'function') {
    drawCell(ctx, pose.sheet, monsterGrid, pose.col, pose.row, x, foot - pose.lift,
      monsterVisualHeight(size) / pose.height, facing === 1, flash);
    return;
  }
  const id = Object.hasOwn(beasts, spriteId) ? spriteId : 'chalk-golem';
  const img = getMonsterImage(id);
  const baseHeight = monsterVisualHeight(size);
  const height = baseHeight - squash;
  if (img && typeof ctx.drawImage === 'function') {
    const width = Math.max(36, Math.round(img.naturalWidth * baseHeight / img.naturalHeight) + squash);
    const source = flash ? getFlashSilhouette(img) ?? img : img;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(foot));
    if (facing === 1) ctx.scale(-1, 1);
    ctx.drawImage(source, -Math.round(width / 2), -height, width, height);
    ctx.restore();
    return;
  }

  // Headless / SSR / initial-load procedural fallback
  const rows = beasts[id];
  const frame = Math.floor(time * 5) % 4;
  const bob = [0, 1, 2, 1][frame];
  const floating = id === 'present-continuous-wizard';
  const jelly = id === 'friendly-slime';
  const palette: Record<string, string> = jelly ? { t: '#29c7a5dc', a: '#65f5ede6' } : {};
  stamp(ctx, id + frame, 24, x, foot, size + squash, palette, paint => {
    appendages(id, paint, frame % 2);
    paint(1, 23 - rows.length, rows);
    if (id === 'castle-goblin') {
      paint(17, 11, ['.tttt', 't...tg', '...ggg', '...g.g', '..ggggg', '..gyryg', '..gywyg', '..ggggg']);
    } else if (floating) {
      paint(16, 10 + bob, ['...a', '..a..a', '.ahhha', 'ahwwhha', '.ahhha', '..aaa', '.a..a', '...a']);
    } else if (id === 'present-simple-dragon') {
      paint(1, 13 + frame % 2, ['.y', 'ryry', '.ggyr', '..r']);
    } else if (jelly) {
      paint(1 + frame, 16, ['h', 'a']);
    } else if (id === 'royal-boss') {
      paint(1, 14 + bob, ['r', 'gy.r', 'ryyg', '.ryg', '..r']);
    }
  }, -facing, flash, height);
}
