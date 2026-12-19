import type {
  AvatarOption,
  MonsterSpriteId,
  MonsterSpriteOption,
  RoyalRankId,
  RoyalRankInfo,
} from '@/types/kingdom';

export const SCHOOL_NAME = 'Trường THCS Phước Tân';
export const KINGDOM_TITLE = 'Tiểu Vương Quốc Phước Tân';
export const DEFAULT_SESSION_NAME = 'Đấu Trường Tiếng Anh 6';
export const DEFAULT_NPC_NAME = 'Cô Pháp Sư Hoàng Gia';
export const DEFAULT_NPC_GREETING =
  'Chào mừng các hiệp sĩ lớp 6 đến với Tiểu Vương Quốc Phước Tân! Hãy chinh phục từng ải quái vật để giành ngôi Quốc Vương nhé!';

export const NPC_TEACHER_SPRITE = '/sprites/npc-teacher.png';

export const AVATAR_OPTIONS: AvatarOption[] = [
  {
    id: 'knight-1',
    nameVi: 'Kỵ Sĩ Áo Lam',
    spriteUrl: '/sprites/avatars/knight-1.png',
  },
  {
    id: 'knight-2',
    nameVi: 'Pháp Sư Sao Đêm',
    spriteUrl: '/sprites/avatars/knight-2.png',
  },
  {
    id: 'knight-3',
    nameVi: 'Cung Thủ Rừng Xanh',
    spriteUrl: '/sprites/avatars/knight-3.png',
  },
  {
    id: 'knight-4',
    nameVi: 'Giả Kim Mèo Nhỏ',
    spriteUrl: '/sprites/avatars/knight-4.png',
  },
  {
    id: 'knight-5',
    nameVi: 'Thánh Kỵ Sĩ Rồng',
    spriteUrl: '/sprites/avatars/knight-5.png',
  },
  {
    id: 'knight-6',
    nameVi: 'Học Giả Hoàng Kim',
    spriteUrl: '/sprites/avatars/knight-6.png',
  },
];

export const AVATAR_SPRITES: Record<string, string> = Object.fromEntries(
  AVATAR_OPTIONS.map((item) => [item.id, item.spriteUrl]),
);

export function getAvatarSpriteUrl(avatarId?: string | null): string {
  if (avatarId && AVATAR_SPRITES[avatarId]) {
    return AVATAR_SPRITES[avatarId];
  }
  return AVATAR_OPTIONS[0].spriteUrl;
}

export const MONSTER_SPRITES: Record<MonsterSpriteId, string> = {
  'chalk-golem': '/sprites/monsters/chalk-golem.png',
  'castle-goblin': '/sprites/monsters/castle-goblin.png',
  'friendly-slime': '/sprites/monsters/friendly-slime.png',
  'present-simple-dragon': '/sprites/monsters/present-simple-dragon.png',
  'present-continuous-wizard': '/sprites/monsters/present-continuous-wizard.png',
  'royal-boss': '/sprites/monsters/royal-boss.png',
};

export const MONSTER_SPRITE_LIST: MonsterSpriteOption[] = [
  {
    id: 'chalk-golem',
    nameVi: 'Người Đá Phấn Trắng',
    spriteUrl: MONSTER_SPRITES['chalk-golem'],
  },
  {
    id: 'castle-goblin',
    nameVi: 'Yêu Tinh Lâu Đài',
    spriteUrl: MONSTER_SPRITES['castle-goblin'],
  },
  {
    id: 'friendly-slime',
    nameVi: 'Slime Hoàng Gia',
    spriteUrl: MONSTER_SPRITES['friendly-slime'],
  },
  {
    id: 'present-simple-dragon',
    nameVi: 'Rồng Hiện Tại Đơn',
    spriteUrl: MONSTER_SPRITES['present-simple-dragon'],
  },
  {
    id: 'present-continuous-wizard',
    nameVi: 'Phù Thủy Tiếp Diễn',
    spriteUrl: MONSTER_SPRITES['present-continuous-wizard'],
  },
  {
    id: 'royal-boss',
    nameVi: 'Trùm Hoàng Gia Phước Tân',
    spriteUrl: MONSTER_SPRITES['royal-boss'],
  },
];

export const MONSTER_SPRITE_OPTIONS = MONSTER_SPRITE_LIST;

export function resolveMonsterSprite(raw: unknown, fallback: MonsterSpriteId = 'chalk-golem'): MonsterSpriteId {
  const sprite = String(raw ?? '').trim();
  return Object.hasOwn(MONSTER_SPRITES, sprite) ? sprite as MonsterSpriteId : fallback;
}

export function getMonsterSpriteUrl(monsterSprite?: string | null): string {
  return MONSTER_SPRITES[resolveMonsterSprite(monsterSprite)];
}

export const ROYAL_RANKS: Record<RoyalRankId, RoyalRankInfo> = {
  king: {
    id: 'king',
    titleVi: 'Quốc Vương',
    subtitleVi: 'Hạng 1 Toàn Vương Quốc (Điểm > 0)',
    emoji: '👑',
    badgeBg: 'bg-amber-500/20',
    badgeBorder: 'border-amber-400',
    textColor: 'text-amber-300',
  },
  prime_minister: {
    id: 'prime_minister',
    titleVi: 'Tể Tướng',
    subtitleVi: 'Hạng 2 - 3 Toàn Vương Quốc (Điểm > 0)',
    emoji: '📜',
    badgeBg: 'bg-purple-500/20',
    badgeBorder: 'border-purple-400',
    textColor: 'text-purple-300',
  },
  general: {
    id: 'general',
    titleVi: 'Đại Tướng Quân',
    subtitleVi: 'Hạng 4 - 6 Toàn Vương Quốc (Điểm > 0)',
    emoji: '⚔️',
    badgeBg: 'bg-rose-500/20',
    badgeBorder: 'border-rose-400',
    textColor: 'text-rose-300',
  },
  knight: {
    id: 'knight',
    titleVi: 'Hiệp Sĩ Hoàng Gia',
    subtitleVi: 'Đạt từ 8,0 điểm trở lên (thang 10)',
    emoji: '🛡️',
    badgeBg: 'bg-sky-500/20',
    badgeBorder: 'border-sky-400',
    textColor: 'text-sky-300',
  },
  scholar: {
    id: 'scholar',
    titleVi: 'Học Giả Tập Sự',
    subtitleVi: 'Đạt từ 5,0 điểm trở lên (thang 10)',
    emoji: '📖',
    badgeBg: 'bg-emerald-500/20',
    badgeBorder: 'border-emerald-400',
    textColor: 'text-emerald-300',
  },
  citizen: {
    id: 'citizen',
    titleVi: 'Dân Thường',
    subtitleVi: 'Khởi đầu hành trình (< 5,0 điểm)',
    emoji: '🌱',
    badgeBg: 'bg-slate-500/20',
    badgeBorder: 'border-slate-400',
    textColor: 'text-slate-300',
  },
};

export const ROYAL_RANK_LIST: RoyalRankInfo[] = [
  ROYAL_RANKS.king,
  ROYAL_RANKS.prime_minister,
  ROYAL_RANKS.general,
  ROYAL_RANKS.knight,
  ROYAL_RANKS.scholar,
  ROYAL_RANKS.citizen,
];

export function resolveRoyalRank(
  totalScore: number,
  position?: number | null,
): RoyalRankInfo {
  if (totalScore > 0 && position != null && position > 0) {
    if (position === 1) {
      return ROYAL_RANKS.king;
    }
    if (position === 2 || position === 3) {
      return ROYAL_RANKS.prime_minister;
    }
    if (position >= 4 && position <= 6) {
      return ROYAL_RANKS.general;
    }
  }
  if (totalScore >= 8) {
    return ROYAL_RANKS.knight;
  }
  if (totalScore >= 5) {
    return ROYAL_RANKS.scholar;
  }
  return ROYAL_RANKS.citizen;
}

export const calculateRoyalRank = resolveRoyalRank;
