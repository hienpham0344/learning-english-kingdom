import type { CanvasContext } from './sprite-cache';
import { stamp, type Matrix } from './sprite-cache';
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

export type Pose = 'idle' | 'run' | 'jump' | 'fall' | 'attack' | 'hurt';

function drawDustTrail(ctx: CanvasContext, x: number, foot: number, time: number, facing: number, air: boolean) {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const phase = (time * (air ? 4.5 : 6.5) + i * 0.33) % 1;
    const size = Math.max(2, Math.round((1 - phase) * (air ? 5 : 6)));
    const dx = -facing * (12 + phase * 24 + i * 5);
    const dy = air ? -8 + phase * 14 + i * 3 : -2 - Math.sin(phase * Math.PI) * 8;
    ctx.globalAlpha = (1 - phase) * (air ? 0.36 : 0.45);
    ctx.fillStyle = air ? '#fff6cf' : '#e8d7b4';
    ctx.fillRect(Math.round(x + dx - size / 2), Math.round(foot + dy - size), size, size);
  }
  ctx.restore();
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
): void {
  const img = getActorImage(avatarId, teacher);
  if (img && typeof ctx.drawImage === 'function') {
    const air = pose === 'jump' || pose === 'fall';
    const run = pose === 'run';

    if (run || air) {
      drawDustTrail(ctx, x, foot, time, facing >= 0 ? 1 : -1, air);
    }

    const targetH = teacher ? 92 : 88;
    const targetW = Math.max(32, Math.round(img.naturalWidth * (targetH / img.naturalHeight)));

    let sx = 1;
    let sy = 1;
    let bob = 0;
    let tilt = 0;

    if (pose === 'run') {
      const cycle = time * 13.5;
      bob = Math.abs(Math.sin(cycle)) * 5.5;
      sx = 1 + Math.cos(cycle * 2) * 0.045;
      sy = 1 - Math.cos(cycle * 2) * 0.045;
      tilt = 0.065 + Math.sin(cycle) * 0.038;
    } else if (pose === 'jump') {
      sx = 0.93;
      sy = 1.08;
      tilt = -0.055;
    } else if (pose === 'fall') {
      sx = 0.96;
      sy = 1.04;
      tilt = 0.05;
    } else if (pose === 'attack') {
      sx = 1.08;
      sy = 0.92;
      tilt = 0.10;
    } else if (pose === 'hurt') {
      sx = 1.06;
      sy = 0.93;
      tilt = -0.11;
    } else {
      // Smooth breathing idle
      const breath = Math.sin(time * (teacher ? 2.6 : 3.4));
      sx = 1 - breath * 0.015;
      sy = 1 + breath * 0.022;
      bob = Math.max(0, breath) * 1.2;
    }

    ctx.save();
    ctx.translate(Math.round(x), Math.round(foot - bob));
    // knight-1..6 face right (+1) natively; teacher.png faces left (+1 = facing left toward spawn)
    const dir = facing < 0 ? -1 : 1;
    ctx.scale(dir * sx, sy);
    if (tilt !== 0 && typeof ctx.rotate === 'function') {
      ctx.rotate(tilt);
    }

    const left = -Math.round(targetW / 2);
    const top = -targetH;
    ctx.drawImage(img, left, top, targetW, targetH);

    if (flash) {
      const sil = getFlashSilhouette(img);
      if (sil) {
        ctx.globalAlpha = 0.86;
        ctx.drawImage(sil, left, top, targetW, targetH);
      }
    }
    ctx.restore();
    return;
  }

  // Headless / SSR / initial-load procedural fallback
  const id = teacher ? 6 : /^knight-[1-6]$/.test(avatarId) ? Number(avatarId.slice(-1)) - 1 : 0;
  const [s, m, l, a] = classes[id];
  const frame = Math.floor(time * (pose === 'run' ? 12 : 3)) % (pose === 'run' ? 4 : 2);
  const air = pose === 'jump' || pose === 'fall';
  const run = pose === 'run';
  const attack = pose === 'attack';
  const bob = air || attack ? 0 : frame % 2;
  const lean = attack ? 2 : pose === 'hurt' ? -2 : run ? 1 : 0;
  const stride = run ? [2, 0, -2, 0][frame] : attack ? 2 : 0;
  stamp(ctx, 'hero' + id + pose + frame, 32, x, foot, 64, { s, m, l, a }, paint => {
    const top = 2 + bob;
    const cape = id === 5 ? 'w' : 'm';
    const flap = air || run || attack;
    const cloth = flap ? [
      '.......ssssss', '...ssmmmlmlms', '.sllmmmlmmms', 'smmmmlmmmsms',
      '..smmmlmsms', '.smmlms.ss', 'ssms.s',
    ] : ['.....ssss', '....smlms', '....smlms', '...smlmms', '..smllmms', '..smlmms', '.smlmms', 'smllmms', 'ogggooo'];
    paint(flap ? 1 : 5, (flap ? 16 : 18) + bob + (pose === 'fall' ? -3 : 0) + (air ? frame : 0),
      cloth.map(row => row.replaceAll('m', cape)));
    for (const side of [-1, 1]) {
      const lift = air ? (side === 1 ? 3 : 1) : run && (frame === 1 ? side < 0 : frame === 3 && side > 0) ? 2 : 0;
      const boot = 13 + side * (3 + stride);
      paint(boot, 25 - lift, ['sss', 'bvb', 'ogo', 'ddd', 'dood', 'kkkk']);
    }
    paint(9 + lean, top + 14, [
      '..gwwwwg', '.ggmwwmgg', 'glymmymllg', 'ommlgymmmg', 'smmmgmlmms',
      '.ddgyggdd', '.ssmggmms', '.lmmlmlml', 'ggoooogggg',
    ]);
    if ([1, 5, 6].includes(id)) {
      paint(8 + lean, top + 20, ['..smmgmmms', '.smlmgmlmms', '.smmlglmmms', 'oggggygggggo']);
    }
    paint(9 + lean, top + 8, [
      '..dddddddd', '.doooddoood', 'dooffddffood', 'dodffffffffd', 'ddffkkfffkkf',
      'dfffwkfffwkf', 'ddfrfffrffrf', '.ddffffkkff', '...offffff',
    ]);
    if (teacher) {
      paint(8 + lean, top + 11, ['...kkk..kkk', '..kwvvkkwvvk', '..kvkkvkvkkk', '...kkk..kkk', 'd..rfkkkkfrd', 'do..ffrrffd']);
    }
    paint(7 + lean, top - (run && frame === 2 ? 1 : 0), hats[id]);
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
    paint(attack ? 24 : 21, hand - (teacher ? 13 + frame * 3 : [10, 12, 8, 5, 13, 11][id]), gear);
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
  if (size >= 75) return 145; // Final stage bosses
  if (size >= 52) return 106; // Stage minions
  return Math.round(size * 1.85); // Title preview monsters
}

export function monster(
  ctx: CanvasContext,
  spriteId: string,
  x: number,
  foot: number,
  size: number,
  time: number,
  flash = false,
): void {
  const id = Object.hasOwn(beasts, spriteId) ? spriteId : 'chalk-golem';
  const img = getMonsterImage(id);
  if (img && typeof ctx.drawImage === 'function') {
    const targetH = monsterVisualHeight(size);
    const targetW = Math.max(36, Math.round(img.naturalWidth * (targetH / img.naturalHeight)));
    const floating = id === 'present-continuous-wizard';
    const jelly = id === 'friendly-slime';
    const winged = id === 'royal-boss' || id === 'present-simple-dragon';

    let hover = 0;
    let sx = 1;
    let sy = 1;
    let tilt = 0;

    if (floating) {
      hover = 7 + Math.sin(time * 3.6) * 4.5;
      tilt = Math.sin(time * 2.2) * 0.03;
    } else if (jelly) {
      const bounce = Math.sin(time * 5.2);
      sx = 1 + bounce * 0.065;
      sy = 1 - bounce * 0.065;
      hover = Math.max(0, -bounce) * 3;
    } else if (winged) {
      const breath = Math.sin(time * 3.8);
      sx = 1 - breath * 0.02;
      sy = 1 + breath * 0.032;
      hover = Math.max(0, breath) * 3;
    } else {
      const prowl = Math.sin(time * 4.4);
      hover = Math.abs(prowl) * 2.5;
      tilt = prowl * 0.025;
      sx = 1 + Math.cos(time * 8.8) * 0.02;
      sy = 1 - Math.cos(time * 8.8) * 0.02;
    }

    if (flash) {
      sx *= 1.07;
      sy *= 0.93;
      tilt = 0.08;
    }

    ctx.save();
    ctx.translate(Math.round(x), Math.round(foot - hover));
    ctx.scale(sx, sy);
    if (tilt !== 0 && typeof ctx.rotate === 'function') {
      ctx.rotate(tilt);
    }

    const left = -Math.round(targetW / 2);
    const top = -targetH;
    ctx.drawImage(img, left, top, targetW, targetH);

    if (flash) {
      const sil = getFlashSilhouette(img);
      if (sil) {
        ctx.globalAlpha = 0.88;
        ctx.drawImage(sil, left, top, targetW, targetH);
      }
    }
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
  stamp(ctx, id + frame, 24, x, foot - (floating ? 4 + bob * 2 : 0), size, palette, paint => {
    appendages(id, paint, frame % 2);
    const skip = jelly ? bob : frame % 2;
    paint(1, 23 - rows.length + skip, rows.filter((_, i) => i < 6 || i >= 6 + skip));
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
  }, 1, flash);
}
