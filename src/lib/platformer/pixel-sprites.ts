import type { Pose } from './types';
import type { CanvasContext } from './sprite-cache';
import { actorMotion, frameCounts, getActorFrame, stamp, type Matrix } from './sprite-cache';
import { getActorImage, getFlashSilhouette, getMonsterImage } from './world-assets';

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
): void {
  ctx.imageSmoothingEnabled = false;
  const frame = Math.floor(frameIndex ?? time * (pose === 'run' ? 15 : 3)) % frameCounts[pose];
  const img = getActorImage(avatarId, teacher);
  if (img && typeof ctx.drawImage === 'function') {
    const sprite = getActorFrame(img, pose, frame, flash);
    const targetH = teacher ? 84 : 78;
    const scale = targetH / img.naturalHeight;
    const pad = sprite ? Math.round(sprite.pad * scale) : 0;
    const width = Math.round(img.naturalWidth * scale) + 2 * pad;
    const height = targetH + 2 * pad;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(foot));
    if (facing < 0) ctx.scale(-1, 1);
    const left = -Math.round(width / 2);
    if (sprite) {
      ctx.drawImage(sprite.canvas, sprite.x, sprite.y, sprite.width, sprite.height,
        left, pad - height, width, height);
    } else {
      const source = flash ? getFlashSilhouette(img) ?? img : img;
      ctx.drawImage(source, left, -height, width, height);
    }
    ctx.restore();
    return;
  }

  // Headless / SSR / initial-load procedural fallback
  const id = teacher ? 6 : /^knight-[1-6]$/.test(avatarId) ? Number(avatarId.slice(-1)) - 1 : 0;
  const [s, m, l, a] = classes[id];
  const motion = actorMotion(pose, frame);
  const air = pose === 'jump' || pose === 'apex' || pose === 'fall';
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

export function monster(
  ctx: CanvasContext,
  spriteId: string,
  x: number,
  foot: number,
  size: number,
  time: number,
  flash = false,
  squash = 0,
): void {
  ctx.imageSmoothingEnabled = false;
  const id = Object.hasOwn(beasts, spriteId) ? spriteId : 'chalk-golem';
  const img = getMonsterImage(id);
  const baseHeight = monsterVisualHeight(size);
  const height = baseHeight - squash;
  if (img && typeof ctx.drawImage === 'function') {
    const width = Math.max(36, Math.round(img.naturalWidth * baseHeight / img.naturalHeight) + squash);
    const source = flash ? getFlashSilhouette(img) ?? img : img;
    ctx.drawImage(source, Math.round(x - width / 2), Math.round(foot) - height, width, height);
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
  }, 1, flash, height);
}
