import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlayRoomPage, { generateMetadata } from '@/app/play/[code]/page';
import {
  DirectRoomClient,
  getOrFreezeActiveKnightRunSnapshot,
  submitRoomCompletionRequest,
  type ActiveKnightRunSnapshot,
} from '@/components/rooms/DirectRoomClient';
import { RoomVictoryBoard } from '@/components/rooms/RoomVictoryBoard';
import {
  SpeedArenaGame,
  assembleLetterTilesAnswer,
  assembleWordTokensAnswer,
  buildLocalSpeedRaidResult,
  computeBossHpState,
  evaluateSpeedArenaAnswer,
  resolveSpeedQuestionMode,
} from '@/components/rooms/SpeedArenaGame';
import {
  MAIN_KINGDOM_PROFILE_STORAGE_KEY,
  MAIN_KINGDOM_TOKEN_STORAGE_KEY,
  ROOM_KNIGHT_IDENTITY_STORAGE_KEY,
  clearRoomPlayerToken,
  getRoomTokenStorageKey,
  isValidRoomCode,
  normalizeRoomCode,
  persistRoomJoinLocally,
  readRememberedKnightIdentity,
  readRoomPlayerToken,
  type StorageLike,
  writeRoomPlayerToken,
} from '@/components/rooms/room-storage';
import { resolveRoyalRank } from '@/lib/constants';
import {
  computeSpeedRaidBonus,
  toKingdomPlayerProfile,
  type CompleteStageGameRoomResponse,
  type RoomLeaderboardEntry,
  type RoomPlayerProfile,
  type StageGameRoomDetail,
  type StudentRoomBootstrapResponse,
} from '@/types/game-room';
import type { QuestionItem, QuestionType } from '@/types/kingdom';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  dump: () => Record<string, string>;
} {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

const sampleQuestions: QuestionItem[] = [
  {
    id: 'q-mcq-1',
    stageId: 'stage-unit-1-part-1',
    questionType: 'multiple_choice',
    prompt: 'She ___ to school every morning.',
    options: ['go', 'goes', 'going', 'went'],
    correctAnswer: 'goes',
    explanationVi: 'Chủ ngữ ngôi thứ 3 số ít (She) dùng động từ thêm -es ở thì hiện tại đơn.',
    points: 100,
  },
  {
    id: 'q-fill-1',
    stageId: 'stage-unit-1-part-1',
    questionType: 'fill_blank',
    prompt: 'They usually ___ after 4 p.m.',
    correctAnswer: 'go home',
    explanationVi: 'Cụm từ cố định "go home" (về nhà) không dùng giới từ "to".',
    points: 120,
    letterTiles: ['H', 'G', 'O', 'M', 'O', 'E', 'T', 'S'],
  },
  {
    id: 'q-order-1',
    stageId: 'stage-unit-1-part-1',
    questionType: 'word_order',
    prompt: 'Sắp xếp thành câu hoàn chỉnh:',
    options: ['is', 'My', 'school', 'big'],
    wordTokens: ['school', 'My', 'big', 'is'],
    correctAnswer: 'My school is big',
    explanationVi: 'Cấu trúc S + to be + Adj: My school is big.',
    points: 130,
  },
  {
    id: 'q-typing-1',
    stageId: 'stage-unit-1-part-1',
    questionType: 'typing',
    prompt: 'Viết tiếng Anh cho từ "tủ quần áo":',
    correctAnswer: 'wardrobe',
    acceptedAnswers: ['a wardrobe', 'closet'],
    explanationVi: 'Wardrobe (hoặc closet) nghĩa là tủ quần áo trong phòng ngủ.',
    points: 150,
  },
];

function buildFixtureRoom(
  overrides: Partial<StageGameRoomDetail> = {},
): StageGameRoomDetail {
  const leaderboard: RoomLeaderboardEntry[] = [
    {
      playerId: 'room-player-1',
      position: 1,
      displayName: 'Bảo Ngọc',
      avatarId: 'knight-2',
      avatarUrl: '/sprites/avatars/knight-2.png',
      bestScore: 8.75,
      stars: 3,
      attempts: 2,
      cleared: true,
      bestCorrectCount: 4,
      totalQuestions: 4,
      bestCombo: 4,
      bestTimeMs: 19400,
      rank: resolveRoyalRank(8.75, 1),
      updatedAt: '2026-12-18T10:00:00.000Z',
    },
    {
      playerId: 'room-player-2',
      position: 2,
      displayName: 'Gia Huy',
      avatarId: 'knight-5',
      avatarUrl: '/sprites/avatars/knight-5.png',
      bestScore: 7.5,
      stars: 2,
      attempts: 1,
      cleared: true,
      bestCorrectCount: 3,
      totalQuestions: 4,
      bestCombo: 2,
      bestTimeMs: 26800,
      rank: resolveRoyalRank(7.5, 2),
      updatedAt: '2026-12-18T10:02:00.000Z',
    },
  ];

  return {
    id: '11111111-1111-4111-8111-111111111111',
    roomCode: 'K6A1X9',
    title: 'Unit 1 Part 1 - Lớp 6A1',
    stageId: 'stage-unit-1-part-1',
    stageSlug: 'unit-1-part-1',
    stageTitle: 'Ải 1 (Phần 1): Ngôi Trường Mới',
    monsterName: 'Rồng Hiện Tại Đơn',
    monsterSprite: 'present-simple-dragon',
    monsterSpriteUrl: '/sprites/monsters/present-simple-dragon.png',
    isRoyalArena: false,
    questionCount: 4,
    className: 'Lớp 6A1',
    gameMode: 'speed',
    status: 'open',
    joinPath: '/play/K6A1X9',
    playerCount: 2,
    completedCount: 2,
    avgScore: 630,
    topScore: 720,
    topPlayerName: 'Bảo Ngọc',
    createdAt: '2026-12-18T09:00:00.000Z',
    updatedAt: '2026-12-18T10:05:00.000Z',
    closedAt: null,
    stage: {
      id: 'stage-unit-1-part-1',
      slug: 'unit-1-part-1',
      title: 'Ải 1 (Phần 1): Ngôi Trường Mới',
      monsterName: 'Rồng Hiện Tại Đơn',
      monsterSprite: 'present-simple-dragon',
      monsterSpriteUrl: '/sprites/monsters/present-simple-dragon.png',
      description: 'Ôn tập thì hiện tại đơn & từ vựng trường học.',
      isRoyalArena: false,
      isPublished: true,
      sortOrder: 1,
      questionCount: 4,
      bestScore: 0,
      stars: 0,
      cleared: false,
    },
    leaderboard,
    ...overrides,
  };
}

function buildFixturePlayer(
  overrides: Partial<RoomPlayerProfile> = {},
): RoomPlayerProfile {
  return {
    id: 'room-player-1',
    roomId: '11111111-1111-4111-8111-111111111111',
    roomCode: 'K6A1X9',
    playerToken: 'secret_room_token_6a1_never_leak',
    displayName: 'Bảo Ngọc',
    avatarId: 'knight-2',
    avatarUrl: '/sprites/avatars/knight-2.png',
    bestScore: 720,
    lastScore: 720,
    stars: 3,
    attempts: 2,
    cleared: true,
    bestCorrectCount: 4,
    totalQuestions: 4,
    bestCombo: 4,
    bestHeartsLeft: 3,
    bestTimeMs: 19400,
    rank: resolveRoyalRank(720, 1),
    position: 1,
    joinedAt: '2026-12-18T09:50:00.000Z',
    updatedAt: '2026-12-18T10:00:00.000Z',
    ...overrides,
  };
}

const originalWindow = globalThis.window;

beforeEach(() => {
  // Vitest uses classic JSX transform for shared components such as PageShell.
  vi.stubGlobal('React', React);
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (originalWindow === undefined) {
    delete (globalThis as { window?: unknown }).window;
  } else {
    globalThis.window = originalWindow;
  }
});

describe('Per-Room Student Token Storage & 1-Tap Identity Memory', () => {
  it('normalizes 6-char room codes and isolates tokens per room without touching pt_player_token', () => {
    expect(normalizeRoomCode('  k6a1-x9 ')).toBe('K6A1X9');
    expect(isValidRoomCode('k6a1x9')).toBe(true);
    expect(isValidRoomCode('ABC')).toBe(false);
    expect(getRoomTokenStorageKey('k6a1x9')).toBe('pt_room_player_token_K6A1X9');

    const storage = createMemoryStorage({
      [MAIN_KINGDOM_TOKEN_STORAGE_KEY]: 'main_kingdom_token_keep_intact',
      [MAIN_KINGDOM_PROFILE_STORAGE_KEY]: JSON.stringify({
        displayName: 'Minh Khôi',
        avatarId: 'knight-3',
      }),
    });

    // Fallback reads main kingdom profile before any room join
    expect(readRememberedKnightIdentity(storage)).toEqual({
      displayName: 'Minh Khôi',
      avatarId: 'knight-3',
    });

    // Join Room 1 (Lớp 6A1)
    persistRoomJoinLocally(
      'k6a1x9',
      {
        playerToken: 'tok_room_6a1',
        displayName: 'Bảo Ngọc 6A1',
        avatarId: 'knight-4',
      },
      storage,
    );

    // Join Room 2 (Part 2 Speed Raid)
    persistRoomJoinLocally(
      'p2sped',
      {
        playerToken: 'tok_room_part2',
        displayName: 'Bảo Ngọc 6A1',
        avatarId: 'knight-5',
      },
      storage,
    );

    expect(readRoomPlayerToken('K6A1X9', storage)).toBe('tok_room_6a1');
    expect(readRoomPlayerToken('P2SPED', storage)).toBe('tok_room_part2');
    // Main kingdom token & profile remain 100% untouched!
    expect(storage.getItem(MAIN_KINGDOM_TOKEN_STORAGE_KEY)).toBe(
      'main_kingdom_token_keep_intact',
    );
    expect(storage.getItem(MAIN_KINGDOM_PROFILE_STORAGE_KEY)).toContain('Minh Khôi');

    // Scanning a 3rd QR room pre-fills latest chosen knight identity
    expect(readRememberedKnightIdentity(storage)).toEqual({
      displayName: 'Bảo Ngọc 6A1',
      avatarId: 'knight-5',
    });

    // Clearing Room 1 token never clears Room 2 or main kingdom token
    clearRoomPlayerToken('k6a1x9', storage);
    expect(readRoomPlayerToken('K6A1X9', storage)).toBeNull();
    expect(readRoomPlayerToken('P2SPED', storage)).toBe('tok_room_part2');
    expect(storage.getItem(MAIN_KINGDOM_TOKEN_STORAGE_KEY)).toBe(
      'main_kingdom_token_keep_intact',
    );

    // Invalid avatarId safely normalizes back to knight-1
    writeRoomPlayerToken('Z9Y8X7', 'tok_z9', storage);
    storage.setItem(
      ROOM_KNIGHT_IDENTITY_STORAGE_KEY,
      JSON.stringify({ displayName: '  An Nhiên  ', avatarId: 'invalid-avatar' }),
    );
    expect(readRememberedKnightIdentity(storage)).toEqual({
      displayName: 'An Nhiên',
      avatarId: 'knight-1',
    });
  });

  it('adapts RoomPlayerProfile into Kingdom PlayerProfile for SideScrollerLevel knight mode', () => {
    const roomPlayer = buildFixturePlayer();
    const adapted = toKingdomPlayerProfile(roomPlayer);
    expect(adapted).toMatchObject({
      id: roomPlayer.id,
      sessionId: roomPlayer.roomId,
      playerToken: roomPlayer.playerToken,
      displayName: 'Bảo Ngọc',
      avatarId: 'knight-2',
      totalScore: 720,
      stagesCleared: 1,
      position: 1,
    });
  });
});

describe('SpeedArenaGame Question Input Modes & Scoring Integration', () => {
  it('supports every teacher bank QuestionItem mode (multiple_choice, true_false, fill_blank, word_order, spelling, typing)', () => {
    // 1. Multiple choice
    const mcqMode = resolveSpeedQuestionMode(sampleQuestions[0]);
    expect(mcqMode.mode).toBe('options');
    expect(mcqMode.options).toEqual(['go', 'goes', 'going', 'went']);
    expect(evaluateSpeedArenaAnswer(sampleQuestions[0], 'goes')).toBe(true);
    expect(evaluateSpeedArenaAnswer(sampleQuestions[0], 'go')).toBe(false);

    // 2. True / False alias (even when options array was omitted)
    const tfQuestion: QuestionItem = {
      id: 'q-tf',
      stageId: 'stage-1',
      questionType: 'true_false' as QuestionType,
      prompt: 'The sun rises in the east.',
      correctAnswer: 'True',
      explanationVi: 'Mặt trời mọc ở hướng Đông là đúng.',
      points: 100,
    };
    const tfMode = resolveSpeedQuestionMode(tfQuestion);
    expect(tfMode.mode).toBe('options');
    expect(tfMode.options).toEqual(['True', 'False']);
    expect(evaluateSpeedArenaAnswer(tfQuestion, 'true')).toBe(true);

    // 3. Multi-word Fill-Blank with letterTiles tap-builder
    const fillMode = resolveSpeedQuestionMode(sampleQuestions[1]);
    expect(fillMode.mode).toBe('letter_tiles');
    expect(fillMode.wordSlotLengths).toEqual([2, 4]);
    expect(fillMode.totalLetterCount).toBe(6);
    const assembledFill = assembleLetterTilesAnswer(
      ['G', 'O', 'H', 'O', 'M', 'E'],
      sampleQuestions[1].correctAnswer,
    );
    expect(assembledFill).toBe('GO HOME');
    expect(evaluateSpeedArenaAnswer(sampleQuestions[1], assembledFill)).toBe(true);

    // 4. Word Order (options column holds tokens in DB, must resolve to word_tokens, NOT MCQ!)
    const orderMode = resolveSpeedQuestionMode(sampleQuestions[2]);
    expect(orderMode.mode).toBe('word_tokens');
    expect(orderMode.wordTokens).toEqual(['school', 'My', 'big', 'is']);
    const assembledSentence = assembleWordTokensAnswer(['My', 'school', 'is', 'big']);
    expect(assembledSentence).toBe('My school is big');
    expect(evaluateSpeedArenaAnswer(sampleQuestions[2], assembledSentence)).toBe(true);

    // 5. Spelling alias -> letter_tiles + Unikey Telex tolerance
    const spellingQuestion: QuestionItem = {
      id: 'q-spell',
      stageId: 'stage-1',
      questionType: 'spelling' as QuestionType,
      prompt: 'Spell the word for "luôn luôn":',
      correctAnswer: 'always',
      explanationVi: 'Always là trạng từ tần suất nghĩa là luôn luôn.',
      points: 100,
    };
    const spellMode = resolveSpeedQuestionMode(spellingQuestion);
    expect(spellMode.mode).toBe('letter_tiles');
    expect(spellMode.totalLetterCount).toBe(6);
    expect(
      evaluateSpeedArenaAnswer(
        spellingQuestion,
        assembleLetterTilesAnswer(['A', 'L', 'W', 'A', 'Y', 'S'], 'always'),
      ),
    ).toBe(true);
    expect(evaluateSpeedArenaAnswer(spellingQuestion, 'alưays')).toBe(true);

    // 6. Typing with acceptedAnswers
    const typingMode = resolveSpeedQuestionMode(sampleQuestions[3]);
    expect(typingMode.mode).toBe('typing');
    expect(evaluateSpeedArenaAnswer(sampleQuestions[3], 'wardrobe')).toBe(true);
    expect(evaluateSpeedArenaAnswer(sampleQuestions[3], 'closet')).toBe(true);
  });

  it('computes Boss HP shrinkage, anti-cheat speed bonus, and sorted room leaderboard', () => {
    expect(computeBossHpState(4, 0)).toEqual({
      maxHp: 400,
      currentHp: 400,
      hpRatio: 1,
    });
    expect(computeBossHpState(4, 3)).toEqual({
      maxHp: 400,
      currentHp: 100,
      hpRatio: 0.25,
    });
    expect(computeBossHpState(4, 4)).toEqual({
      maxHp: 400,
      currentHp: 0,
      hpRatio: 0,
    });

    // Speed bonus is disabled on the pure 10-point scale (timeSpentMs is kept for tie-breaking)
    const fastBonus = computeSpeedRaidBonus({
      gameMode: 'speed',
      cleared: true,
      correctCount: 4,
      totalQuestions: 4,
      timeSpentMs: 16_000,
    });
    expect(fastBonus).toBe(0);

    const botClampedBonus = computeSpeedRaidBonus({
      gameMode: 'speed',
      cleared: true,
      correctCount: 4,
      totalQuestions: 4,
      timeSpentMs: 50,
    });
    expect(botClampedBonus).toBe(0);

    // Knight mode & uncleared runs never award speedBonus
    expect(
      computeSpeedRaidBonus({
        gameMode: 'knight',
        cleared: true,
        correctCount: 4,
        totalQuestions: 4,
        timeSpentMs: 12_000,
      }),
    ).toBe(0);
    expect(
      computeSpeedRaidBonus({
        gameMode: 'speed',
        cleared: false,
        correctCount: 0,
        totalQuestions: 4,
        timeSpentMs: 12_000,
      }),
    ).toBe(0);

    // Full Speed Raid run scoring & leaderboard ranking update
    const room = buildFixtureRoom();
    const challenger = buildFixturePlayer({
      id: 'room-player-2',
      displayName: 'Gia Huy',
      avatarId: 'knight-5',
      bestScore: 7.5,
      lastScore: 7.5,
      stars: 2,
      attempts: 1,
      position: 2,
    });

    const raidResult = buildLocalSpeedRaidResult({
      room,
      player: challenger,
      questions: sampleQuestions,
      answers: [
        { questionId: 'q-mcq-1', answer: 'goes' },
        { questionId: 'q-fill-1', answer: 'go home' },
        { questionId: 'q-order-1', answer: 'My school is big' },
        { questionId: 'q-typing-1', answer: 'wardrobe' },
      ],
      heartsLeft: 3,
      maxCombo: 4,
      timeSpentMs: 16_000,
    });

    // Pure 10-point accuracy: 4/4 -> 10 (no combo/hearts/speed bonus), overtakes 8.75 -> #1!
    expect(raidResult.cleared).toBe(true);
    expect(raidResult.baseRunScore).toBe(10);
    expect(raidResult.speedBonus).toBe(0);
    expect(raidResult.runScore).toBe(10);
    expect(raidResult.bestScore).toBe(10);
    expect(raidResult.isNewRecord).toBe(true);
    expect(raidResult.position).toBe(1);
    expect(raidResult.leaderboard[0].displayName).toBe('Gia Huy');
  });
});

describe('SSR Markup Checks for Direct QR Route, Gate, Closed Banner, SpeedArena & VictoryBoard', () => {
  it('normalizes room code in /play/[code] route metadata and renders error + manual 6-char code jump', async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ code: 'k6a1x9' }),
    });
    expect(meta.title).toContain('#K6A1X9');

    const pageEl = await PlayRoomPage({
      params: Promise.resolve({ code: 'bad' }),
    });
    const badCodeHtml = renderToStaticMarkup(pageEl);
    expect(badCodeHtml).toContain('Không tìm thấy phòng chơi');
    expect(badCodeHtml).toContain('Nhập mã 6 ký tự');

    const notFoundHtml = renderToStaticMarkup(
      React.createElement(DirectRoomClient, {
        rawCode: 'ZX9999',
        initialError: 'Không tìm thấy phòng chơi với mã #ZX9999.',
      }),
    );
    expect(notFoundHtml).toContain('Không tìm thấy phòng chơi với mã #ZX9999.');
    expect(notFoundHtml).toContain('Thử tải lại phòng #ZX9999');
    expect(notFoundHtml).toContain('Vào phòng khác →');
  });

  it('renders Quick Room Gate with pre-filled knight identity and 1-tap direct entry without 8-stage map', () => {
    const memStorage = createMemoryStorage({
      [ROOM_KNIGHT_IDENTITY_STORAGE_KEY]: JSON.stringify({
        displayName: 'Khánh Linh 6A1',
        avatarId: 'knight-6',
      }),
    });
    (globalThis as unknown as { window: { localStorage: StorageLike } }).window = {
      localStorage: memStorage,
    };

    const bootstrap: StudentRoomBootstrapResponse = {
      room: buildFixtureRoom(),
      questions: sampleQuestions,
      player: null,
      npcName: 'Cô Pháp Sư Hoàng Gia',
      npcGreeting: 'Chúc lớp 6A1 bứt phá điểm tốc độ!',
      npcAvatarUrl: '/sprites/npc-teacher.png',
    };

    const html = renderToStaticMarkup(
      React.createElement(DirectRoomClient, {
        rawCode: 'k6a1x9',
        initialBootstrap: bootstrap,
      }),
    );

    expect(html).toContain('Lớp 6A1');
    expect(html).toContain('Đột Kích Boss Tốc Chiến (Speed Raid)');
    expect(html).toContain('Ải 1 (Phần 1): Ngôi Trường Mới');
    expect(html).toContain('4 câu hỏi');
    expect(html).toContain('value="Khánh Linh 6A1"');
    expect(html).toContain('Vào thẳng Game ngay →');
    // Must NOT leak any playerToken
    expect(html).not.toMatch(/secret_room_token/i);
  });

  it('renders Closed Room Royal Scroll banner and final room leaderboard without play/join buttons', () => {
    const closedRoom = buildFixtureRoom({
      status: 'closed',
      closedAt: '2026-12-18T11:00:00.000Z',
    });
    const bootstrap: StudentRoomBootstrapResponse = {
      room: closedRoom,
      questions: sampleQuestions,
      player: buildFixturePlayer(),
      npcName: 'Cô Pháp Sư Hoàng Gia',
      npcGreeting: '',
      npcAvatarUrl: '/sprites/npc-teacher.png',
    };

    const html = renderToStaticMarkup(
      React.createElement(DirectRoomClient, {
        rawCode: 'K6A1X9',
        initialBootstrap: bootstrap,
      }),
    );

    expect(html).toContain('Phòng chơi của Lớp 6A1 hiện đã đóng');
    expect(html).toContain('Bảng Vàng Lớp 6A1');
    expect(html).toContain('Bảo Ngọc');
    expect(html).toContain('Gia Huy');
    expect(html).not.toContain('Vào thẳng Game ngay →');
    expect(html).not.toContain('Chơi lại nâng điểm ↻');
    expect(html).not.toMatch(/secret_room_token/i);
  });

  it('renders SpeedArenaGame 16-bit canvas header, Boss HP bar, 3 hearts, combo badge, and RoomVictoryBoard celebration', () => {
    const room = buildFixtureRoom();
    const player = buildFixturePlayer();

    const arenaHtml = renderToStaticMarkup(
      React.createElement(SpeedArenaGame, {
        room,
        player,
        questions: sampleQuestions,
        onComplete: () => {},
      }),
    );

    expect(arenaHtml).toContain('<canvas');
    expect(arenaHtml).toContain('BOSS: Rồng Hiện Tại Đơn');
    expect(arenaHtml).toContain('HP 400/400');
    expect(arenaHtml).toContain('3 trên 3 tim');
    expect(arenaHtml).toContain('Combo x0');
    expect(arenaHtml).toContain('She ___ to school every morning.');

    const lastRun: CompleteStageGameRoomResponse = {
      roomId: room.id,
      roomCode: room.roomCode,
      gameMode: 'speed',
      cleared: true,
      baseRunScore: 8.75,
      speedBonus: 0,
      runScore: 8.75,
      bestScore: 8.75,
      isNewRecord: true,
      stars: 3,
      correctCount: 4,
      totalQuestions: 4,
      totalScore: 8.75,
      rank: resolveRoyalRank(8.75, 1),
      position: 1,
      timeSpentMs: 16_000,
      attempts: 3,
      player: { ...player, bestScore: 8.75, lastScore: 8.75, attempts: 3 },
      leaderboard: room.leaderboard,
    };

    const victoryHtml = renderToStaticMarkup(
      React.createElement(RoomVictoryBoard, {
        room,
        player: lastRun.player,
        leaderboard: room.leaderboard,
        lastRun,
        onPlayAgain: () => {},
        onSwitchIdentity: () => {},
      }),
    );

    expect(victoryHtml).toContain('KỶ LỤC MỚI!');
    expect(victoryHtml).toContain('Thời gian hoàn thành');
    expect(victoryHtml).toContain('16.0s');
    expect(victoryHtml).toContain('Phân hạng khi đồng điểm');
    expect(victoryHtml).toContain('8,75 / 10');
    expect(victoryHtml).toContain('Hạng #1 trong Lớp 6A1');
    expect(victoryHtml).toContain('Chơi lại nâng điểm ↻');
    expect(victoryHtml).toContain('Đổi tên / Hiệp sĩ');
    expect(victoryHtml).not.toMatch(/secret_room_token/i);
  });

  it('mounts SideScrollerLevel directly in knight mode with initialQuestions, submitBattle, and custom exitLabel', () => {
    const knightRoom = buildFixtureRoom({ gameMode: 'knight' });
    const freshKnightPlayer = buildFixturePlayer({
      attempts: 0,
      bestScore: 0,
      lastScore: 0,
      cleared: false,
    });
    const bootstrap: StudentRoomBootstrapResponse = {
      room: knightRoom,
      questions: sampleQuestions,
      player: freshKnightPlayer,
      npcName: 'Cô Pháp Sư Hoàng Gia',
      npcGreeting: 'Tiến lên hiệp sĩ!',
      npcAvatarUrl: '/sprites/npc-teacher.png',
    };

    const knightHtml = renderToStaticMarkup(
      React.createElement(DirectRoomClient, {
        rawCode: 'K6A1X9',
        initialBootstrap: bootstrap,
        initialPhase: 'playing',
      }),
    );

    expect(knightHtml).toContain('Xem Bảng Vàng Phòng');
    expect(knightHtml).toContain('Ải 1 (Phần 1): Ngôi Trường Mới');
    expect(knightHtml).toContain('She ___ to school every morning.');
    expect(knightHtml).not.toMatch(/secret_room_token/i);
  });

  it('freezes knight run stage/player snapshot across mid-run score updates and guards SideScrollerLevel load effect against reference churn', () => {
    const room = buildFixtureRoom({ gameMode: 'knight' });
    const initialPlayer = buildFixturePlayer({
      bestScore: 100,
      stars: 1,
      cleared: false,
      attempts: 0,
    });
    const cache: { current: ActiveKnightRunSnapshot | null } = { current: null };

    const firstSnap = getOrFreezeActiveKnightRunSnapshot(
      cache,
      `${room.id}:${initialPlayer.id}:0`,
      { ...room.stage },
      initialPlayer,
    );

    // Simulate post-battle state update while Victory/Defeat modal is still open (playNonce still 0)
    const updatedAfterBattle = buildFixturePlayer({
      bestScore: 680,
      stars: 3,
      cleared: true,
      attempts: 1,
    });
    const secondSnap = getOrFreezeActiveKnightRunSnapshot(
      cache,
      `${room.id}:${updatedAfterBattle.id}:0`,
      { ...room.stage },
      updatedAfterBattle,
    );

    expect(secondSnap).toBe(firstSnap);
    expect(secondSnap.stage).toBe(firstSnap.stage);
    expect(secondSnap.kingdomPlayer).toBe(firstSnap.kingdomPlayer);

    // Starting a new replay (playNonce increments to 1) refreshes the snapshot cleanly
    const replaySnap = getOrFreezeActiveKnightRunSnapshot(
      cache,
      `${room.id}:${updatedAfterBattle.id}:1`,
      { ...room.stage },
      updatedAfterBattle,
    );
    expect(replaySnap).not.toBe(firstSnap);
    expect(replaySnap.stage.bestScore).toBe(680);
    expect(replaySnap.stage.stars).toBe(3);

    // Also guard SideScrollerLevel auto-load effect so it only re-triggers on [stage.id, player.playerToken]
    const sideScrollerSource = fs.readFileSync(
      path.resolve(__dirname, '../src/components/platformer/SideScrollerLevel.tsx'),
      'utf8',
    );
    expect(sideScrollerSource).toContain('void loadStageQuestionsRef.current();');
    expect(sideScrollerSource).toContain('}, [stage.id, player.playerToken]);');
  });

  it('shares 409 closed-room bootstrap refresh across both knight and speed completion requests', async () => {
    const events: string[] = [];
    const mockFetch409 = vi.fn(async () => {
      events.push('post_complete_409');
      return new Response(JSON.stringify({ error: 'Room is closed' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as unknown as typeof fetch;

    await expect(
      submitRoomCompletionRequest({
        normalizedCode: 'K6A1X9',
        payload: {
          playerToken: 'tok_6a1',
          answers: [{ questionId: 'q-mcq-1', answer: 'goes' }],
          heartsLeft: 3,
          maxCombo: 1,
          timeSpentMs: 8500,
        },
        fetchImpl: mockFetch409,
        onRoomClosed409: async () => {
          events.push('refreshed_closed_bootstrap');
        },
      }),
    ).rejects.toThrow('Phòng chơi đã được giáo viên khóa sổ.');

    expect(events).toEqual(['post_complete_409', 'refreshed_closed_bootstrap']);

    // And HTTP 200 resolves CompleteStageGameRoomResponse cleanly
    const room = buildFixtureRoom({ gameMode: 'speed' });
    const player = buildFixturePlayer();
    const expectedResponse: CompleteStageGameRoomResponse = {
      roomId: room.id,
      roomCode: room.roomCode,
      gameMode: 'speed',
      cleared: true,
      baseRunScore: 10,
      speedBonus: 0,
      runScore: 10,
      bestScore: 10,
      isNewRecord: true,
      stars: 3,
      correctCount: 4,
      totalQuestions: 4,
      totalScore: 10,
      rank: resolveRoyalRank(10, 1),
      position: 1,
      timeSpentMs: 17000,
      attempts: 2,
      player,
      leaderboard: room.leaderboard,
    };

    const mockFetch200 = vi.fn(async () =>
      new Response(JSON.stringify(expectedResponse), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as unknown as typeof fetch;

    const okResult = await submitRoomCompletionRequest({
      normalizedCode: 'K6A1X9',
      payload: {
        playerToken: player.playerToken,
        answers: [],
        heartsLeft: 3,
        maxCombo: 4,
        timeSpentMs: 17000,
      },
      fetchImpl: mockFetch200,
      onRoomClosed409: async () => {
        throw new Error('should not be called on 200');
      },
    });
    expect(okResult.runScore).toBe(10);
    expect(okResult.speedBonus).toBe(0);
  });
});
