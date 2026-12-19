import crypto from 'node:crypto';
import {
  DEFAULT_NPC_GREETING,
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
} from '@/lib/constants';
import { isAnswerCorrect, scoreBattleRun } from '@/lib/ranking';
import { ensureSchemaAndSeed } from '@/server/db/bootstrap';
import { badRequest, conflict, notFound } from '@/server/http/errors';
import { loadRoyalQuestions } from '@/server/modules/battle/repository';
import { mapQuestionRow } from '@/server/modules/questions/mapper';
import {
  listStageQuestions,
  sampleRoyalQuestions,
} from '@/server/modules/questions/repository';
import { getPublishedRegularQuestionCount } from '@/server/modules/questions/service';
import {
  computeSpeedRaidBonus,
  GAME_ROOM_MODE_META,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  SPEED_MAX_RUN_MS,
  type CompleteStageGameRoomResponse,
  type CreateSavedRoomPresetResponse,
  type CreateStageGameRoomResponse,
  type DeleteSavedRoomPresetResponse,
  type GameRoomMode,
  type JoinStageGameRoomResponse,
  type SavedRoomPreset,
  type StageGameRoomDetail,
  type StudentRoomBootstrapResponse,
  type TeacherPresetsListResponse,
  type TeacherRoomsListResponse,
  type UpdateStageGameRoomResponse,
} from '@/types/game-room';
import {
  deduplicateClassNames,
  mapRoomDetail,
  mapRoomLeaderboard,
  mapRoomPlayerProfile,
  mapRoomSummaryRow,
  mapSavedPresetRow,
} from './mapper';
import * as rooms from './repository';
import {
  CANONICAL_UUID_REGEX,
  parseCompleteRoomInput,
  parseCreatePresetInput,
  parseCreateRoomInput,
  parseJoinRoomInput,
  parseRoomCode,
  parseTeacherRoomListQuery,
  parseUpdateRoomInput,
  parseUuidId,
} from './schema';

export function generateRandomRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    const idx = crypto.randomInt(0, ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

async function resolveUniqueRoomDisplayName(
  roomId: string,
  desiredName: string,
  excludePlayerId?: string,
): Promise<string> {
  const baseName = desiredName.replace(/\s+/g, ' ').trim().slice(0, 32);
  const existingRows = await rooms.listRoomDisplayNames(roomId, excludePlayerId);
  const takenLower = new Set(
    existingRows.map((r) => String(r.display_name ?? '').trim().toLowerCase()),
  );

  if (!takenLower.has(baseName.toLowerCase())) {
    return baseName;
  }

  let suffix = 2;
  while (suffix < 500) {
    const candidate = `${baseName} #${suffix}`;
    if (!takenLower.has(candidate.toLowerCase())) {
      return candidate;
    }
    suffix += 1;
  }

  return `${baseName} #${crypto.randomInt(100, 999)}`;
}

async function buildRoomDetailById(
  roomRow: Record<string, unknown>,
  preloadedStage?: Record<string, unknown> | null,
  preloadedRoyalCount?: number,
): Promise<StageGameRoomDetail> {
  const liveStageRow =
    preloadedStage !== undefined
      ? preloadedStage
      : ((await rooms.findStageForRoom(String(roomRow.stage_id)))[0] ?? null);
  const isRoyalArena = Boolean(
    liveStageRow?.is_royal_arena ?? roomRow.is_royal_arena_snapshot,
  );
  const royalCount =
    preloadedRoyalCount !== undefined
      ? preloadedRoyalCount
      : isRoyalArena
        ? await getPublishedRegularQuestionCount()
        : 12;
  const playerRows = await rooms.listRoomPlayers(String(roomRow.id));
  return mapRoomDetail(roomRow, playerRows, liveStageRow, royalCount);
}

export async function listTeacherRooms(
  searchParams: URLSearchParams,
): Promise<TeacherRoomsListResponse> {
  const filters = parseTeacherRoomListQuery(searchParams);
  await ensureSchemaAndSeed();

  const [roomRows, presetRows, classRows, royalCount] = await Promise.all([
    rooms.listRooms(filters),
    rooms.listPresets(),
    rooms.listKnownClassNames(),
    getPublishedRegularQuestionCount(),
  ]);

  return {
    rooms: roomRows.map((row) => mapRoomSummaryRow(row, royalCount)),
    presets: presetRows.map(mapSavedPresetRow),
    classNames: deduplicateClassNames(
      classRows.map((row) => String(row.class_name ?? '')),
    ),
  };
}

export async function createOrReuseTeacherRoom(rawBody: unknown): Promise<{
  status: 200 | 201;
  payload: CreateStageGameRoomResponse;
}> {
  const input = parseCreateRoomInput(rawBody);
  await ensureSchemaAndSeed();

  const [stageRow] = await rooms.findStageForRoom(input.stageId);
  if (!stageRow) {
    throw notFound('Không tìm thấy ải câu hỏi đã chọn.');
  }

  const stageId = String(stageRow.id);
  const isRoyalArena = Boolean(stageRow.is_royal_arena);
  const royalCount = isRoyalArena ? await getPublishedRegularQuestionCount() : 12;
  const questionCount = isRoyalArena
    ? royalCount
    : Number(stageRow.question_count ?? 0);

  if (questionCount < 1) {
    throw badRequest(
      'Ải này chưa có câu hỏi nào. Vui lòng thêm ít nhất 1 câu hỏi trước khi tạo phòng QR.',
    );
  }

  const stageTitle = String(stageRow.title ?? '').trim() || stageId;
  let savedPreset: SavedRoomPreset | null = null;

  if (input.saveAsPreset) {
    const modeLabel = GAME_ROOM_MODE_META[input.gameMode].shortLabelVi;
    const presetName =
      input.presetName || `${input.className} — ${stageTitle} (${modeLabel})`;
    const [existingPreset] = await rooms.findMatchingPreset(
      input.className,
      input.gameMode,
      stageId,
    );
    const [presetRow] = existingPreset
      ? await rooms.updatePreset({
          presetId: String(existingPreset.id),
          name: presetName,
          stageTitleSnapshot: stageTitle,
        })
      : await rooms.insertPreset({
          name: presetName,
          className: input.className,
          gameMode: input.gameMode,
          stageId,
          stageTitleSnapshot: stageTitle,
        });
    if (presetRow) {
      savedPreset = mapSavedPresetRow({
        ...presetRow,
        live_stage_title: stageTitle,
      });
    }
  }

  if (input.reuseOpenRoom) {
    const [openRoom] = await rooms.findOpenMatchingRoom(
      stageId,
      input.className,
      input.gameMode,
    );
    if (openRoom) {
      let roomRow = openRoom;
      if (savedPreset && !openRoom.preset_id) {
        const [attached] = await rooms.attachRoomPreset(
          String(openRoom.id),
          savedPreset.id,
        );
        if (attached) roomRow = attached;
      }
      const room = await buildRoomDetailById(roomRow, stageRow, royalCount);
      return {
        status: 200,
        payload: {
          room,
          reusedExisting: true,
          savedPreset,
        },
      };
    }
  }

  const title = input.title || `${input.className} — ${stageTitle}`;
  const presetId = savedPreset?.id ?? input.presetId ?? null;
  let createdRoomRow: Record<string, unknown> | undefined;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const roomCode = generateRandomRoomCode();
    const [inserted] = await rooms.insertRoom({
      roomCode,
      title,
      stageId,
      stageSlugSnapshot: String(stageRow.slug ?? stageId),
      stageTitleSnapshot: stageTitle,
      monsterNameSnapshot: String(stageRow.monster_name ?? 'Quái Vật Tri Thức'),
      monsterSpriteSnapshot: String(stageRow.monster_sprite ?? 'chalk-golem'),
      descriptionSnapshot: String(stageRow.description ?? ''),
      isRoyalArenaSnapshot: isRoyalArena,
      questionCountSnapshot: questionCount,
      className: input.className,
      schoolYear: input.schoolYear,
      semester: input.semester,
      gradeLabel: input.gradeLabel,
      notes: input.notes,
      gameMode: input.gameMode,
      presetId,
    });
    if (inserted) {
      createdRoomRow = inserted;
      break;
    }
  }

  if (!createdRoomRow) {
    throw conflict('Không thể tạo mã phòng QR duy nhất lúc này. Vui lòng thử lại.');
  }

  const room = mapRoomDetail(createdRoomRow, [], stageRow, royalCount);
  return {
    status: 201,
    payload: {
      room,
      reusedExisting: false,
      savedPreset,
    },
  };
}

export async function updateTeacherRoom(
  rawRoomId: string,
  rawBody: unknown,
): Promise<UpdateStageGameRoomResponse> {
  const roomId = parseUuidId(rawRoomId, 'Mã phòng chơi');
  const patch = parseUpdateRoomInput(rawBody);
  await ensureSchemaAndSeed();

  const [updated] = await rooms.updateRoom(roomId, patch);
  if (!updated) {
    throw notFound('Không tìm thấy phòng chơi cần cập nhật.');
  }

  const room = await buildRoomDetailById(updated);
  return { room };
}

export async function listTeacherPresets(): Promise<TeacherPresetsListResponse> {
  await ensureSchemaAndSeed();
  const [presetRows, classRows] = await Promise.all([
    rooms.listPresets(),
    rooms.listKnownClassNames(),
  ]);

  return {
    presets: presetRows.map(mapSavedPresetRow),
    classNames: deduplicateClassNames(
      classRows.map((row) => String(row.class_name ?? '')),
    ),
  };
}

export async function createTeacherPreset(
  rawBody: unknown,
): Promise<CreateSavedRoomPresetResponse> {
  const input = parseCreatePresetInput(rawBody);
  await ensureSchemaAndSeed();

  let stageTitleSnapshot: string | null = null;
  if (input.stageId) {
    const [stageRow] = await rooms.findStageForRoom(input.stageId);
    if (!stageRow) {
      throw notFound('Không tìm thấy ải câu hỏi cho gói mẫu.');
    }
    stageTitleSnapshot = String(stageRow.title ?? '').trim() || input.stageId;
  }

  const modeLabel = GAME_ROOM_MODE_META[input.gameMode].shortLabelVi;
  const name =
    input.name ||
    `${input.className} • ${modeLabel}${stageTitleSnapshot ? ` • ${stageTitleSnapshot}` : ''}`;

  const [presetRow] = await rooms.insertPreset({
    name,
    className: input.className,
    gameMode: input.gameMode,
    stageId: input.stageId,
    stageTitleSnapshot,
  });

  if (!presetRow) {
    throw conflict('Không thể lưu gói mẫu phòng chơi. Vui lòng thử lại.');
  }

  return {
    preset: mapSavedPresetRow({
      ...presetRow,
      live_stage_title: stageTitleSnapshot,
    }),
  };
}

export async function deleteTeacherPreset(
  rawPresetId: string,
): Promise<DeleteSavedRoomPresetResponse> {
  const presetId = parseUuidId(rawPresetId, 'Mã gói mẫu');
  await ensureSchemaAndSeed();

  const [deleted] = await rooms.deletePreset(presetId);
  if (!deleted) {
    throw notFound('Không tìm thấy gói mẫu cần xóa.');
  }

  return {
    deleted: true,
    presetId,
  };
}

export async function getStudentRoomBootstrap(
  rawCode: string,
  rawPlayerToken?: string | null,
): Promise<StudentRoomBootstrapResponse> {
  const roomCode = parseRoomCode(rawCode);
  const playerToken = String(rawPlayerToken ?? '').trim();
  await ensureSchemaAndSeed();

  const [roomRow] = await rooms.findRoomByCode(roomCode);
  if (!roomRow) {
    throw notFound('Không tìm thấy phòng chơi theo mã QR này.');
  }

  const stageId = String(roomRow.stage_id);
  const [liveStageRow] = await rooms.findStageForRoom(stageId);
  const isRoyalArena = Boolean(
    liveStageRow?.is_royal_arena ?? roomRow.is_royal_arena_snapshot,
  );

  const [questionRows, playerRows, npcRows] = await Promise.all([
    isRoyalArena ? sampleRoyalQuestions() : listStageQuestions(stageId),
    rooms.listRoomPlayers(String(roomRow.id)),
    rooms.readNpcSettings(),
  ]);

  const questions = questionRows.map((row) => mapQuestionRow(row, true));
  const royalCount = isRoyalArena
    ? Math.max(questions.length, await getPublishedRegularQuestionCount())
    : 12;

  const room = mapRoomDetail(roomRow, playerRows, liveStageRow ?? null, royalCount);
  const matchedPlayerRow = playerToken
    ? playerRows.find((row) => String(row.player_token) === playerToken)
    : undefined;
  const player = matchedPlayerRow
    ? mapRoomPlayerProfile(
        matchedPlayerRow,
        room.roomCode,
        room.leaderboard,
        room.questionCount,
      )
    : null;

  const npcRow = npcRows[0];
  return {
    room,
    questions,
    player,
    npcName: String(npcRow?.npc_name || DEFAULT_NPC_NAME),
    npcGreeting: String(npcRow?.npc_greeting || DEFAULT_NPC_GREETING),
    npcAvatarUrl: NPC_TEACHER_SPRITE,
  };
}

export async function joinStudentRoom(
  rawCode: string,
  rawBody: unknown,
): Promise<JoinStageGameRoomResponse> {
  const roomCode = parseRoomCode(rawCode);
  const input = parseJoinRoomInput(rawBody);
  await ensureSchemaAndSeed();

  const [roomRow] = await rooms.findRoomByCode(roomCode);
  if (!roomRow) {
    throw notFound('Không tìm thấy phòng chơi theo mã QR này.');
  }
  if (roomRow.status !== 'open') {
    throw conflict('Phòng chơi đã đóng. Em chỉ có thể xem bảng vàng của lớp.');
  }

  const roomId = String(roomRow.id);
  const [liveStageRow] = await rooms.findStageForRoom(String(roomRow.stage_id));
  const isRoyalArena = Boolean(
    liveStageRow?.is_royal_arena ?? roomRow.is_royal_arena_snapshot,
  );
  const royalCount = isRoyalArena ? await getPublishedRegularQuestionCount() : 12;
  const totalQuestions = isRoyalArena
    ? royalCount
    : Number(liveStageRow?.question_count ?? roomRow.question_count_snapshot ?? 0);

  const [existingInRoom] = input.playerToken
    ? await rooms.findRoomPlayerByToken(roomId, input.playerToken)
    : [];

  let savedPlayerRow: Record<string, unknown> | undefined;
  if (existingInRoom) {
    const existingId = String(existingInRoom.id);
    const uniqueName = await resolveUniqueRoomDisplayName(
      roomId,
      input.displayName,
      existingId,
    );
    const [updated] = await rooms.updateRoomPlayerIdentity({
      roomId,
      playerId: existingId,
      displayName: uniqueName,
      avatarId: input.avatarId,
    });
    savedPlayerRow = updated;
  } else {
    const uniqueName = await resolveUniqueRoomDisplayName(roomId, input.displayName);
    const freshToken = crypto.randomUUID();
    const [created] = await rooms.insertRoomPlayer({
      roomId,
      playerToken: freshToken,
      displayName: uniqueName,
      avatarId: input.avatarId,
      totalQuestions,
    });
    savedPlayerRow = created;
  }

  if (!savedPlayerRow) {
    throw conflict('Phòng chơi đã đóng. Em chỉ có thể xem bảng vàng của lớp.');
  }

  const room = await buildRoomDetailById(roomRow, liveStageRow ?? null, royalCount);
  const player = mapRoomPlayerProfile(
    savedPlayerRow,
    room.roomCode,
    room.leaderboard,
    room.questionCount,
  );

  return { room, player };
}

export async function completeStudentRoomRun(
  rawCode: string,
  rawBody: unknown,
): Promise<CompleteStageGameRoomResponse> {
  const roomCode = parseRoomCode(rawCode);
  const input = parseCompleteRoomInput(rawBody);
  await ensureSchemaAndSeed();

  const [roomRow] = await rooms.findRoomByCode(roomCode);
  if (!roomRow) {
    throw notFound('Không tìm thấy phòng chơi theo mã QR này.');
  }
  if (roomRow.status !== 'open') {
    throw conflict('Phòng chơi đã đóng, không thể ghi nhận thêm lượt chơi mới.');
  }

  const roomId = String(roomRow.id);
  const gameMode: GameRoomMode = roomRow.game_mode === 'speed' ? 'speed' : 'knight';
  const [playerRow] = await rooms.findRoomPlayerByToken(roomId, input.playerToken);
  if (!playerRow) {
    throw notFound(
      'Không tìm thấy hiệp sĩ trong phòng chơi này. Vui lòng nhập tên tham gia phòng trước!',
    );
  }

  const stageId = String(roomRow.stage_id);
  const [liveStageRow] = await rooms.findStageForRoom(stageId);
  const isRoyalArena = Boolean(
    liveStageRow?.is_royal_arena ?? roomRow.is_royal_arena_snapshot,
  );

  const answerByQuestionId = new Map<string, string>();
  for (const item of input.answers) {
    const qId = item.questionId.trim();
    if (qId) {
      answerByQuestionId.set(qId, String(item.answer ?? ''));
    }
  }

  let questionRows: Record<string, unknown>[] = [];
  let totalQuestions = 0;

  if (isRoyalArena) {
    const royalTargetCount = await getPublishedRegularQuestionCount();
    const validIds = Array.from(answerByQuestionId.keys())
      .filter((id) => CANONICAL_UUID_REGEX.test(id))
      .slice(0, 12);
    if (validIds.length > 0) {
      questionRows = await loadRoyalQuestions(validIds);
    }
    totalQuestions = Math.max(royalTargetCount, questionRows.length);
  } else {
    questionRows = await listStageQuestions(stageId);
    totalQuestions = questionRows.length;
  }

  let correctCount = 0;
  let correctPoints = 0;
  for (const row of questionRows) {
    const question = mapQuestionRow(row, false);
    const submitted = answerByQuestionId.get(question.id);
    if (submitted !== undefined && isAnswerCorrect(question, submitted)) {
      correctCount += 1;
      correctPoints += question.points;
    }
  }

  const wrongCount = Math.max(0, totalQuestions - correctCount);
  const rawHearts = Number.isFinite(input.heartsLeft)
    ? Math.floor(input.heartsLeft)
    : 0;
  const effectiveHearts =
    rawHearts <= 0 ? 0 : Math.max(0, Math.min(5, rawHearts, 5 - wrongCount));

  const rawCombo = Number.isFinite(input.maxCombo)
    ? Math.floor(input.maxCombo)
    : 0;
  const effectiveCombo = Math.min(correctCount, 15, Math.max(0, rawCombo));

  const baseScored = scoreBattleRun({
    correctPoints,
    correctCount,
    totalQuestions,
    heartsLeft: effectiveHearts,
    maxCombo: effectiveCombo,
  });

  const sanitizedTimeMs =
    typeof input.timeSpentMs === 'number' &&
    Number.isFinite(input.timeSpentMs) &&
    input.timeSpentMs > 0
      ? Math.min(SPEED_MAX_RUN_MS, Math.max(1, Math.floor(input.timeSpentMs)))
      : null;

  const speedBonus = computeSpeedRaidBonus({
    gameMode,
    cleared: baseScored.cleared,
    correctCount,
    totalQuestions,
    timeSpentMs: sanitizedTimeMs,
  });

  const baseRunScore = baseScored.runScore;
  const totalRunScore = baseScored.cleared ? baseRunScore + speedBonus : 0;

  const [updatedRow] = await rooms.recordRoomRunCompletion({
    roomId,
    playerId: String(playerRow.id),
    totalRunScore,
    runStars: baseScored.stars,
    runCleared: baseScored.cleared,
    correctCount,
    totalQuestions,
    effectiveCombo,
    effectiveHearts,
    timeSpentMs: sanitizedTimeMs,
  });

  if (!updatedRow) {
    throw conflict('Phòng chơi đã đóng, không thể ghi nhận thêm lượt chơi mới.');
  }

  const prevBestScore = Number(
    updatedRow.prev_best_score ?? playerRow.best_score ?? 0,
  );
  const isNewRecord = baseScored.cleared && totalRunScore > prevBestScore;

  const playerRows = await rooms.listRoomPlayers(roomId);
  const leaderboard = mapRoomLeaderboard(playerRows, totalQuestions);
  const player = mapRoomPlayerProfile(
    updatedRow,
    roomCode,
    leaderboard,
    totalQuestions,
  );

  return {
    cleared: baseScored.cleared,
    runScore: totalRunScore,
    bestScore: player.bestScore,
    isNewRecord,
    stars: baseScored.stars,
    correctCount,
    totalQuestions,
    totalScore: player.bestScore,
    rank: player.rank,
    position: player.position,
    roomId,
    roomCode,
    gameMode,
    baseRunScore,
    speedBonus,
    timeSpentMs: sanitizedTimeMs,
    attempts: player.attempts,
    player,
    leaderboard,
  };
}
