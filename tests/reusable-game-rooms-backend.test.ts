import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST as completeRoom } from '@/app/api/rooms/[code]/complete/route';
import { POST as joinRoom } from '@/app/api/rooms/[code]/join/route';
import { GET as getRoomBootstrap } from '@/app/api/rooms/[code]/route';
import { DELETE as deletePresetRoute } from '@/app/api/teacher/presets/[presetId]/route';
import {
  GET as listPresetsRoute,
  POST as createPresetRoute,
} from '@/app/api/teacher/presets/route';
import { PATCH as patchRoomRoute } from '@/app/api/teacher/rooms/[roomId]/route';
import {
  GET as listRoomsRoute,
  POST as createRoomRoute,
} from '@/app/api/teacher/rooms/route';
import { POST as duplicateStageRoute } from '@/app/api/teacher/stages/[stageId]/duplicate/route';
import * as bootstrap from '@/server/db/bootstrap';
import * as client from '@/server/db/client';
import { ensureSchema } from '@/server/db/schema';
import { findPublishedTutorQuestion } from '@/server/modules/questions/repository';
import { compareRoomPlayerRows } from '@/server/modules/rooms/mapper';
import * as settings from '@/server/modules/settings/service';
import {
  computeSpeedRaidBonus,
  toKingdomPlayerProfile,
} from '@/types/game-room';

const TEACHER_PIN = 'test-pin-2026';
const SESSION_ID = '11111111-1111-4111-8111-111111111111';
const MISSING_UUID = '99999999-9999-4999-8999-999999999999';
const Q1_ID = '00000000-0000-4000-8000-000000000001';
const Q2_ID = '00000000-0000-4000-8000-000000000002';
const Q3_ID = '00000000-0000-4000-8000-000000000003';
const Q4_ID = '00000000-0000-4000-8000-000000000004';
const NO_PRIVATE_LEAK = /player_?token|teacher_?pin|ai_?api_?key|test-pin-2026/i;

type Row = Record<string, any>;

function teacherReq(
  method = 'GET',
  body?: unknown,
  query = '',
  authenticated = true,
) {
  const headers: Record<string, string> = {};
  if (authenticated) headers['x-teacher-pin'] = TEACHER_PIN;
  return new NextRequest(`http://localhost/api/teacher/test${query}`, {
    method,
    headers,
    body:
      body === undefined
        ? undefined
        : typeof body === 'string'
          ? body
          : JSON.stringify(body),
  });
}

function studentReq(method = 'GET', body?: unknown, query = '') {
  return new NextRequest(`http://localhost/api/rooms/test${query}`, {
    method,
    body:
      body === undefined
        ? undefined
        : typeof body === 'string'
          ? body
          : JSON.stringify(body),
  });
}

const roomIdCtx = (roomId: string) => ({ params: Promise.resolve({ roomId }) });
const presetIdCtx = (presetId: string) => ({
  params: Promise.resolve({ presetId }),
});
const stageIdCtx = (stageId: string) => ({
  params: Promise.resolve({ stageId }),
});
const codeCtx = (code: string) => ({ params: Promise.resolve({ code }) });

function createMockRoomDb() {
  let clock = 1_700_000_000_000;
  const nextIso = () => {
    clock += 1000;
    return new Date(clock).toISOString();
  };

  const classroomSessions: Row[] = [
    {
      id: SESSION_ID,
      name: 'Lớp 6A5',
      status: 'active',
      is_active: true,
      updated_at: '2026-01-01T00:00:00.000Z',
    },
  ];

  const stages: Row[] = [
    {
      id: 'unit-1-part-a',
      slug: 'unit-1-part-a',
      title: 'Unit 1 — My New School (Part A)',
      monster_name: 'Người Đá Phấn Trắng',
      monster_sprite: 'chalk-golem',
      description: 'Từ vựng đồ dùng học tập lớp 6',
      is_royal_arena: false,
      is_published: false,
      sort_order: 1,
      created_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'empty-draft-stage',
      slug: 'empty-draft-stage',
      title: 'Ải nháp chưa có câu hỏi',
      monster_name: 'Slime Nháp',
      monster_sprite: 'friendly-slime',
      description: 'Chưa có câu hỏi',
      is_royal_arena: false,
      is_published: false,
      sort_order: 2,
      created_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'royal-arena-boss',
      slug: 'royal-arena-boss',
      title: 'Đấu Trường Hoàng Gia',
      monster_name: 'Đại Vương Rồng',
      monster_sprite: 'royal-boss',
      description: 'Tổng hợp toàn bộ vương quốc',
      is_royal_arena: true,
      is_published: true,
      sort_order: 99,
      created_at: '2026-01-01T00:00:00.000Z',
    },
  ];

  const questions: Row[] = [
    {
      id: Q1_ID,
      stage_id: 'unit-1-part-a',
      question_type: 'multiple_choice',
      prompt: 'We ___ new uniforms on Mondays.',
      tts_text: 'We wear new uniforms on Mondays.',
      options: ['wear', 'wears', 'wearing', 'wore'],
      correct_answer: 'wear',
      accepted_answers: null,
      explanation_vi: 'Chủ ngữ We đi với động từ nguyên mẫu wear.',
      points: 100,
      created_at: '2026-01-01T00:00:01.000Z',
    },
    {
      id: Q2_ID,
      stage_id: 'unit-1-part-a',
      question_type: 'fill_blank',
      prompt: 'Ghép chữ cái: dụng cụ tính toán = ___',
      tts_text: 'calculator',
      options: null,
      correct_answer: 'calculator',
      accepted_answers: null,
      explanation_vi: 'Calculator là máy tính bỏ túi.',
      points: 120,
      created_at: '2026-01-01T00:00:02.000Z',
    },
    {
      id: Q3_ID,
      stage_id: 'unit-1-part-a',
      question_type: 'word_order',
      prompt: 'Sắp xếp câu: Bạn ấy học chăm chỉ.',
      tts_text: 'She studies hard every day.',
      options: ['every day', 'studies', 'She', 'hard'],
      correct_answer: 'She studies hard every day',
      accepted_answers: null,
      explanation_vi: 'Cấu trúc: She + studies + hard + every day.',
      points: 130,
      created_at: '2026-01-01T00:00:03.000Z',
    },
    {
      id: Q4_ID,
      stage_id: 'unit-1-part-a',
      question_type: 'typing',
      prompt: 'Dịch sang tiếng Anh: chiếc compa',
      tts_text: 'compass',
      options: null,
      correct_answer: 'compass',
      accepted_answers: ['a compass'],
      explanation_vi: 'Compass / a compass là chiếc compa.',
      points: 150,
      created_at: '2026-01-01T00:00:04.000Z',
    },
  ];

  const rooms: Row[] = [];
  const roomPlayers: Row[] = [];
  const presets: Row[] = [];
  const calls: { sql: string; args: unknown[] }[] = [];

  function sortedPlayersForRoom(roomId: string): Row[] {
    return roomPlayers
      .filter((p) => p.room_id === roomId)
      .sort(compareRoomPlayerRows);
  }

  function execute(rawSql: string, args: any[]): Row[] {
    const sql = rawSql.replace(/\s+/g, ' ').trim();

    if (sql.includes('SELECT npc_name, npc_greeting, npc_avatar_id FROM kingdom_settings')) {
      return [
        {
          npc_name: 'Cô Pháp Sư Phước Tân',
          npc_greeting: 'Quét QR xong vào thẳng trận đấu nhé các hiệp sĩ!',
          npc_avatar_id: 'teacher-mage',
        },
      ];
    }

    if (sql.includes('SELECT COUNT(*)::int AS cnt FROM questions q JOIN stages s')) {
      const cnt = questions.filter((q) => {
        const st = stages.find((s) => s.id === q.stage_id);
        return st && st.is_published && !st.is_royal_arena;
      }).length;
      return [{ cnt }];
    }

    if (sql.includes('FROM stages s WHERE s.id =') && sql.includes('AS question_count')) {
      const [stageId] = args;
      const found = stages.find((s) => s.id === stageId);
      if (!found) return [];
      const cnt = questions.filter((q) => q.stage_id === stageId).length;
      return [{ ...found, question_count: cnt }];
    }

    if (sql === 'SELECT * FROM stages WHERE id = $1 LIMIT 1' || (sql.startsWith('SELECT * FROM stages WHERE id =') && !sql.includes('is_royal_arena'))) {
      const [stageId] = args;
      const found = stages.find((s) => s.id === stageId);
      return found ? [{ ...found }] : [];
    }

    if (sql.includes('SELECT q.* FROM questions q WHERE q.stage_id =')) {
      const [stageId] = args;
      return questions
        .filter((q) => q.stage_id === stageId)
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
    }

    if (sql.includes('SELECT COALESCE(MAX(sort_order), 5)::int AS max_order FROM stages')) {
      const maxOrder = stages
        .filter((s) => !s.is_royal_arena)
        .reduce((m, s) => Math.max(m, Number(s.sort_order ?? 0)), 5);
      return [{ max_order: maxOrder }];
    }

    if (sql.includes('SELECT id AS stage_id FROM stages WHERE id =')) {
      const [baseId] = args;
      return stages
        .filter(
          (s) =>
            s.id === baseId ||
            s.id.startsWith(`${baseId}-`) ||
            s.slug === baseId ||
            s.slug.startsWith(`${baseId}-`),
        )
        .map((s) => ({ stage_id: s.id }));
    }

    if (sql.includes('INSERT INTO stages (id, slug, title, monster_name, monster_sprite, description, is_royal_arena, is_published, sort_order)')) {
      const [id, slug, title, monsterName, monsterSprite, description, isPublished, sortOrder] = args;
      if (stages.some((s) => s.id === id || s.slug === slug)) return [];
      const row = {
        id,
        slug,
        title,
        monster_name: monsterName,
        monster_sprite: monsterSprite,
        description,
        is_royal_arena: false,
        is_published: isPublished,
        sort_order: sortOrder,
        created_at: nextIso(),
      };
      stages.push(row);
      return [row];
    }

    if (sql.includes('INSERT INTO questions (')) {
      const [
        stageId,
        questionType,
        prompt,
        ttsText,
        optionsJson,
        correctAnswer,
        acceptedAnswersJson,
        explanationVi,
        points,
      ] = args;
      const row = {
        id: randomUUID(),
        stage_id: stageId,
        question_type: questionType,
        prompt,
        tts_text: ttsText,
        options: optionsJson ? JSON.parse(optionsJson) : null,
        correct_answer: correctAnswer,
        accepted_answers: acceptedAnswersJson ? JSON.parse(acceptedAnswersJson) : null,
        explanation_vi: explanationVi,
        points,
        created_at: nextIso(),
      };
      questions.push(row);
      return [row];
    }

    if (sql.includes('FROM saved_room_presets WHERE LOWER(BTRIM(class_name))')) {
      const [className, gameMode, _s1, stageId] =
        args.length === 3 ? [args[0], args[1], null, args[2]] : args;
      const normClass = String(className).trim().toLowerCase();
      const normStage = stageId ?? '';
      const found = presets.find(
        (p) =>
          p.class_name.trim().toLowerCase() === normClass &&
          p.game_mode === gameMode &&
          (p.stage_id ?? '') === normStage,
      );
      return found ? [{ ...found }] : [];
    }

    if (sql.includes('INSERT INTO saved_room_presets')) {
      const [name, className, gameMode, stageId, stageTitleSnapshot] = args;
      const ts = nextIso();
      const row = {
        id: randomUUID(),
        name,
        class_name: className,
        game_mode: gameMode,
        stage_id: stageId ?? null,
        stage_title_snapshot: stageTitleSnapshot ?? null,
        created_at: ts,
        updated_at: ts,
      };
      presets.unshift(row);
      return [row];
    }

    if (sql.includes('UPDATE saved_room_presets SET')) {
      const [name, stageTitleSnapshot, presetId] = args;
      const found = presets.find((p) => p.id === presetId);
      if (!found) return [];
      found.name = name;
      if (stageTitleSnapshot) found.stage_title_snapshot = stageTitleSnapshot;
      found.updated_at = nextIso();
      return [{ ...found }];
    }

    if (sql.includes('DELETE FROM saved_room_presets')) {
      const [presetId] = args;
      const idx = presets.findIndex((p) => p.id === presetId);
      if (idx < 0) return [];
      const [removed] = presets.splice(idx, 1);
      return [{ id: removed.id }];
    }

    if (sql.includes('FROM saved_room_presets pr LEFT JOIN stages s')) {
      return [...presets]
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .map((p) => {
          const st = stages.find((s) => s.id === p.stage_id);
          return { ...p, live_stage_title: st?.title ?? null };
        });
    }

    if (sql.includes('SELECT class_name, MAX(seen_at) AS last_seen FROM (')) {
      const entries: { class_name: string; seen_at: string }[] = [];
      for (const r of rooms) entries.push({ class_name: r.class_name, seen_at: r.updated_at });
      for (const p of presets) entries.push({ class_name: p.class_name, seen_at: p.updated_at });
      for (const c of classroomSessions) entries.push({ class_name: c.name, seen_at: c.updated_at });
      entries.sort((a, b) => b.seen_at.localeCompare(a.seen_at));
      return entries.map((e) => ({ class_name: e.class_name, last_seen: e.seen_at }));
    }

    if (sql.includes('FROM stage_game_rooms r WHERE r.stage_id =') && sql.includes("AND r.status = 'open'")) {
      const [stageId, className, gameMode] = args;
      const normClass = String(className).trim().toLowerCase();
      const found = rooms.find(
        (r) =>
          r.stage_id === stageId &&
          r.class_name.trim().toLowerCase() === normClass &&
          r.game_mode === gameMode &&
          r.status === 'open',
      );
      return found ? [{ ...found }] : [];
    }

    if (sql.includes('INSERT INTO stage_game_rooms (')) {
      const [
        roomCode,
        title,
        stageId,
        stageSlugSnapshot,
        stageTitleSnapshot,
        monsterNameSnapshot,
        monsterSpriteSnapshot,
        descriptionSnapshot,
        isRoyalArenaSnapshot,
        questionCountSnapshot,
        className,
        schoolYear,
        semester,
        gradeLabel,
        notes,
        gameMode,
        presetId,
      ] = args;
      if (rooms.some((r) => r.room_code === roomCode)) return [];
      const ts = nextIso();
      const row = {
        id: randomUUID(),
        room_code: roomCode,
        title,
        stage_id: stageId,
        stage_slug_snapshot: stageSlugSnapshot,
        stage_title_snapshot: stageTitleSnapshot,
        monster_name_snapshot: monsterNameSnapshot,
        monster_sprite_snapshot: monsterSpriteSnapshot,
        description_snapshot: descriptionSnapshot,
        is_royal_arena_snapshot: isRoyalArenaSnapshot,
        question_count_snapshot: questionCountSnapshot,
        class_name: className,
        school_year: schoolYear,
        semester,
        grade_label: gradeLabel,
        notes,
        game_mode: gameMode,
        status: 'open',
        preset_id: presetId,
        created_at: ts,
        updated_at: ts,
        closed_at: null,
      };
      rooms.push(row);
      return [row];
    }

    if (sql.includes('UPDATE stage_game_rooms SET preset_id =')) {
      const [presetId, roomId] = args;
      const found = rooms.find((r) => r.id === roomId);
      if (!found) return [];
      found.preset_id = presetId;
      found.updated_at = nextIso();
      return [{ ...found }];
    }

    if (sql.includes('FROM stage_game_rooms r LEFT JOIN stages s')) {
      const stageId = args[0] as string | null;
      const status = args[2] as string;
      const className = args[4] as string | null;
      const gameMode = args[6] as string;
      const searchPattern = args[8] as string | null;
      const searchTerm = searchPattern
        ? searchPattern.slice(1, -1).replace(/\\(.)/g, '$1').toLowerCase()
        : null;

      return rooms
        .map((r) => {
          const st = stages.find((s) => s.id === r.stage_id);
          const qCnt = st ? questions.filter((q) => q.stage_id === st.id).length : null;
          const players = sortedPlayersForRoom(r.id);
          const avg =
            players.length > 0
              ? Math.round(
                  (players.reduce((s, p) => s + Number(p.best_score), 0) / players.length) * 100,
                ) / 100
              : 0;
          return {
            ...r,
            live_stage_slug: st?.slug ?? null,
            live_stage_title: st?.title ?? null,
            live_monster_name: st?.monster_name ?? null,
            live_monster_sprite: st?.monster_sprite ?? null,
            live_stage_description: st?.description ?? null,
            live_is_royal_arena: st?.is_royal_arena ?? null,
            live_is_published: st?.is_published ?? null,
            live_sort_order: st?.sort_order ?? null,
            live_question_count: qCnt,
            player_count: players.length,
            completed_count: players.filter((p) => p.cleared).length,
            avg_score: avg,
            top_score: players[0]?.best_score ?? 0,
            top_player_name: players[0]?.display_name ?? null,
          } as Row;
        })
        .filter((r) => {
          if (stageId && r.stage_id !== stageId) return false;
          if (status !== 'all' && r.status !== status) return false;
          if (
            className &&
            r.class_name.trim().toLowerCase() !== className.trim().toLowerCase()
          ) {
            return false;
          }
          if (gameMode !== 'all' && r.game_mode !== gameMode) return false;
          if (searchTerm) {
            const hay = [
              r.title,
              r.class_name,
              r.room_code,
              r.live_stage_title ?? r.stage_title_snapshot,
              r.top_player_name ?? '',
            ]
              .join(' ')
              .toLowerCase();
            if (!hay.includes(searchTerm)) return false;
          }
          return true;
        })
        .sort((a, b) => {
          const openDiff = (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1);
          if (openDiff !== 0) return openDiff;
          return b.updated_at.localeCompare(a.updated_at);
        });
    }

    if (sql.startsWith('UPDATE stage_game_rooms r SET')) {
      const hasTitle = Boolean(args[0]);
      const titleVal = args[1];
      const hasClassName = Boolean(args[2]);
      const classNameVal = args[3];
      const hasStatus = Boolean(args[4]);
      const statusVal = args[5];
      const hasSchoolYear = Boolean(args[10]);
      const schoolYearVal = args[11];
      const hasSemester = Boolean(args[12]);
      const semesterVal = args[13];
      const hasGradeLabel = Boolean(args[14]);
      const gradeLabelVal = args[15];
      const hasNotes = Boolean(args[16]);
      const notesVal = args[17];
      const roomId = args[18];

      const found = rooms.find((r) => r.id === roomId);
      if (!found) return [];
      const ts = nextIso();
      if (hasTitle) found.title = titleVal;
      if (hasClassName) found.class_name = classNameVal;
      if (hasStatus) {
        found.status = statusVal;
        if (statusVal === 'closed') found.closed_at = found.closed_at ?? ts;
        if (statusVal === 'open') found.closed_at = null;
      }
      if (hasSchoolYear) found.school_year = schoolYearVal;
      if (hasSemester) found.semester = semesterVal;
      if (hasGradeLabel) found.grade_label = gradeLabelVal;
      if (hasNotes) found.notes = notesVal;
      found.updated_at = ts;
      return [{ ...found }];
    }

    if (sql.startsWith('SELECT r.* FROM stage_game_rooms r WHERE r.room_code =')) {
      const [roomCode] = args;
      const found = rooms.find((r) => r.room_code === roomCode);
      return found ? [{ ...found }] : [];
    }

    if (sql.startsWith('SELECT r.* FROM stage_game_rooms r WHERE r.id =')) {
      const [roomId] = args;
      const found = rooms.find((r) => r.id === roomId);
      return found ? [{ ...found }] : [];
    }

    if (sql.includes('FROM stage_game_room_players p WHERE p.room_id =') && sql.includes('AND p.player_token =')) {
      const [roomId, playerToken] = args;
      const found = roomPlayers.find(
        (p) => p.room_id === roomId && p.player_token === playerToken,
      );
      return found ? [{ ...found }] : [];
    }

    if (sql.includes('FROM stage_game_room_players p WHERE p.room_id =')) {
      const [roomId] = args;
      return sortedPlayersForRoom(roomId).map((p) => ({ ...p }));
    }

    if (sql.includes('SELECT display_name FROM stage_game_room_players')) {
      const [roomId, excludeId] = args;
      return roomPlayers
        .filter((p) => p.room_id === roomId && (!excludeId || p.id !== excludeId))
        .map((p) => ({ display_name: p.display_name }));
    }

    if (sql.includes('INSERT INTO stage_game_room_players (')) {
      const [roomId, playerToken, displayName, avatarId, totalQuestions] = args;
      const room = rooms.find((r) => r.id === roomId);
      if (!room || room.status !== 'open') return [];
      if (roomPlayers.some((p) => p.player_token === playerToken)) {
        throw new Error('duplicate key value violates unique constraint player_token');
      }
      const ts = nextIso();
      const row = {
        id: randomUUID(),
        room_id: roomId,
        player_token: playerToken,
        display_name: displayName,
        avatar_id: avatarId,
        best_score: 0,
        last_score: 0,
        stars: 0,
        attempts: 0,
        cleared: false,
        best_correct_count: 0,
        total_questions: totalQuestions,
        best_combo: 0,
        best_hearts_left: 0,
        best_time_ms: null,
        score_rev: 0,
        created_at: ts,
        updated_at: ts,
      };
      roomPlayers.push(row);
      return [{ ...row }];
    }

    if (sql.includes('UPDATE stage_game_room_players p SET display_name =')) {
      const [displayName, avatarId, playerId, roomId] = args;
      const room = rooms.find((r) => r.id === roomId);
      if (!room || room.status !== 'open') return [];
      const found = roomPlayers.find(
        (p) => p.id === playerId && p.room_id === roomId,
      );
      if (!found) return [];
      found.display_name = displayName;
      found.avatar_id = avatarId;
      found.updated_at = nextIso();
      return [{ ...found }];
    }

    if (sql.includes('WITH vals AS (') && sql.includes('open_room AS (')) {
      const [
        roomId,
        playerId,
        totalRunScore,
        runStars,
        runCleared,
        correctCount,
        totalQuestions,
        effectiveCombo,
        effectiveHearts,
        rawTimeSpentMs,
      ] = args;
      const timeSpentMs = (rawTimeSpentMs as number | null) ?? null;

      const room = rooms.find((r) => r.id === roomId && r.status === 'open');
      if (!room) return [];
      const player = roomPlayers.find(
        (p) => p.id === playerId && p.room_id === roomId,
      );
      if (!player) return [];

      const ts = nextIso();
      room.updated_at = ts;
      const prevBestScore = Number(player.best_score);

      if (runCleared && timeSpentMs !== null) {
        if (totalRunScore > player.best_score) {
          player.best_time_ms = timeSpentMs;
        } else if (totalRunScore === player.best_score) {
          player.best_time_ms =
            player.best_time_ms === null
              ? timeSpentMs
              : Math.min(player.best_time_ms, timeSpentMs);
        } else if (player.best_time_ms === null) {
          player.best_time_ms = timeSpentMs;
        }
      }

      player.best_score = Math.max(player.best_score, totalRunScore);
      player.last_score = totalRunScore;
      player.stars = Math.max(player.stars, runStars);
      player.attempts += 1;
      player.cleared = Boolean(player.cleared || runCleared);
      player.best_correct_count = Math.max(player.best_correct_count, correctCount);
      if (totalQuestions > 0) player.total_questions = totalQuestions;
      player.best_combo = Math.max(player.best_combo, effectiveCombo);
      player.best_hearts_left = Math.max(player.best_hearts_left, effectiveHearts);
      player.score_rev += 1;
      player.updated_at = ts;

      return [{ ...player, prev_best_score: prevBestScore }];
    }

    throw new Error(`Unhandled SQL in mock room DB: ${sql}`);
  }

  vi.spyOn(bootstrap, 'ensureSchemaAndSeed').mockResolvedValue();
  vi.spyOn(settings, 'getKingdomSettings').mockResolvedValue({
    id: 1,
    active_session_id: SESSION_ID,
    session_name: 'Lớp 6A5',
    npc_name: 'Cô Pháp Sư',
    npc_greeting: 'Xin chào',
    npc_avatar_id: 'teacher-mage',
    teacher_pin: TEACHER_PIN,
    ai_provider: 'auto',
    ai_api_key: 'private-secret-ai-key',
    ai_base_url: null,
    ai_model: null,
  });

  const sqlFn = vi.fn(async (parts: TemplateStringsArray, ...args: unknown[]) => {
    const rawSql = parts.reduce(
      (acc, part, idx) => acc + part + (idx < args.length ? `$${idx + 1}` : ''),
      '',
    );
    calls.push({ sql: rawSql, args });
    return execute(rawSql, args);
  });

  vi.spyOn(client, 'getSql').mockReturnValue(sqlFn as unknown as client.SqlQueryFn);

  return {
    classroomSessions,
    stages,
    questions,
    rooms,
    roomPlayers,
    presets,
    calls,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Schema migration & Socratic Tutor seam for parallel Stage Game Rooms', () => {
  it('declares saved_room_presets, stage_game_rooms (without stage cascade delete), and stage_game_room_players', async () => {
    const sql = vi.fn().mockResolvedValue([]);
    vi.spyOn(client, 'getSql').mockReturnValue(sql as unknown as client.SqlQueryFn);

    await ensureSchema();
    expect(sql).toHaveBeenCalledTimes(1);

    const ddl = sql.mock.calls[0][0].join('').replace(/\s+/g, ' ');
    expect(ddl).toMatch(
      /DO \$migration\$ .*pg_advisory_xact_lock\(94827165\).*END \$migration\$/,
    );
    expect(ddl).toContain('CREATE TABLE IF NOT EXISTS saved_room_presets');
    expect(ddl).toContain('CREATE TABLE IF NOT EXISTS stage_game_rooms');
    expect(ddl).toContain('CREATE TABLE IF NOT EXISTS stage_game_room_players');
    expect(ddl).toContain(
      'room_id UUID NOT NULL REFERENCES stage_game_rooms(id) ON DELETE CASCADE',
    );
    // Must snapshot stage metadata without ON DELETE CASCADE from stages(id)
    const roomTableSection = ddl.slice(
      ddl.indexOf('CREATE TABLE IF NOT EXISTS stage_game_rooms'),
      ddl.indexOf('CREATE TABLE IF NOT EXISTS stage_game_room_players'),
    );
    expect(roomTableSection).not.toMatch(/REFERENCES\s+stages/i);
    expect(roomTableSection).toContain('stage_title_snapshot TEXT NOT NULL');
    expect(ddl).toContain('COALESCE(best_time_ms, 2147483647) ASC');
  });

  it('allows Socratic Tutor lookups for unpublished stages used by an open stage_game_rooms row', async () => {
    const sql = vi.fn().mockResolvedValue([]);
    vi.spyOn(client, 'getSql').mockReturnValue(sql as unknown as client.SqlQueryFn);

    await findPublishedTutorQuestion(Q1_ID);
    expect(sql).toHaveBeenCalledTimes(1);
    const query = sql.mock.calls[0][0].join('').replace(/\s+/g, ' ');
    expect(query).toContain('s.is_published = TRUE');
    expect(query).toMatch(
      /OR EXISTS \(\s*SELECT 1 FROM stage_game_rooms r WHERE r\.stage_id = q\.stage_id AND r\.status = 'open'\s*\)/,
    );
  });
});

describe('Teacher parallel room launch, reuseOpenRoom, presets, and stage duplication', () => {
  it('enforces teacher authentication on all room, preset, and stage duplication endpoints', async () => {
    createMockRoomDb();

    expect((await listRoomsRoute(teacherReq('GET', undefined, '', false))).status).toBe(401);
    expect(
      (
        await createRoomRoute(
          teacherReq(
            'POST',
            { stageId: 'unit-1-part-a', className: 'Lớp 6A1', gameMode: 'knight' },
            '',
            false,
          ),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await patchRoomRoute(
          teacherReq('PATCH', { status: 'closed' }, '', false),
          roomIdCtx(MISSING_UUID),
        )
      ).status,
    ).toBe(401);
    expect((await listPresetsRoute(teacherReq('GET', undefined, '', false))).status).toBe(401);
    expect(
      (
        await createPresetRoute(
          teacherReq(
            'POST',
            { className: 'Lớp 6A1', gameMode: 'speed' },
            '',
            false,
          ),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await deletePresetRoute(
          teacherReq('DELETE', undefined, '', false),
          presetIdCtx(MISSING_UUID),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await duplicateStageRoute(
          teacherReq('POST', {}, '', false),
          stageIdCtx('unit-1-part-a'),
        )
      ).status,
    ).toBe(401);
  });

  it('opens parallel rooms for Lớp 6A1 and Lớp 6A2 without closing each other or touching classroom_sessions, and honors reuseOpenRoom', async () => {
    const db = createMockRoomDb();

    // Rejects missing stage (404) and 0-question stage (400)
    expect(
      (
        await createRoomRoute(
          teacherReq('POST', {
            stageId: 'non-existent-stage',
            className: 'Lớp 6A1',
            gameMode: 'knight',
          }),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await createRoomRoute(
          teacherReq('POST', {
            stageId: 'empty-draft-stage',
            className: 'Lớp 6A1',
            gameMode: 'knight',
          }),
        )
      ).status,
    ).toBe(400);

    // 1. Open Lớp 6A1 (knight) + saveAsPreset
    const res6A1 = await createRoomRoute(
      teacherReq('POST', {
        stageId: 'unit-1-part-a',
        className: 'Lớp 6A1',
        gameMode: 'knight',
        saveAsPreset: true,
        presetLabel: 'Gói 6A1 Unit 1A',
      }),
    );
    expect(res6A1.status).toBe(201);
    const body6A1 = await res6A1.json();
    expect(body6A1.reusedExisting).toBe(false);
    expect(body6A1.room.roomCode).toMatch(/^[A-Z0-9]{6}$/);
    expect(body6A1.room.joinPath).toBe(`/play/${body6A1.room.roomCode}`);
    expect(body6A1.room.status).toBe('open');
    expect(body6A1.room.questionCount).toBe(4);
    expect(body6A1.savedPreset).toMatchObject({
      name: 'Gói 6A1 Unit 1A',
      className: 'Lớp 6A1',
      gameMode: 'knight',
      stageId: 'unit-1-part-a',
    });

    // 2. Open Lớp 6A2 (knight) on the SAME stage — must NOT close Lớp 6A1!
    const res6A2 = await createRoomRoute(
      teacherReq('POST', {
        stageId: 'unit-1-part-a',
        className: 'Lớp 6A2',
        gameMode: 'knight',
      }),
    );
    expect(res6A2.status).toBe(201);
    const body6A2 = await res6A2.json();
    expect(body6A2.reusedExisting).toBe(false);
    expect(body6A2.room.roomCode).not.toBe(body6A1.room.roomCode);

    // 3. Open Lớp 6A1 (speed) on the SAME stage — distinct gameMode runs in parallel too!
    const res6A1Speed = await createRoomRoute(
      teacherReq('POST', {
        stageId: 'unit-1-part-a',
        className: 'Lớp 6A1',
        gameMode: 'speed',
      }),
    );
    expect(res6A1Speed.status).toBe(201);
    const body6A1Speed = await res6A1Speed.json();
    expect(body6A1Speed.room.roomCode).not.toBe(body6A1.room.roomCode);

    // 4. Re-requesting open Lớp 6A1 (knight) reuses the active room (HTTP 200)
    const reuseRes = await createRoomRoute(
      teacherReq('POST', {
        stageId: 'unit-1-part-a',
        className: '  lớp   6a1 ',
        gameMode: 'knight',
      }),
    );
    expect(reuseRes.status).toBe(200);
    const reuseBody = await reuseRes.json();
    expect(reuseBody.reusedExisting).toBe(true);
    expect(reuseBody.room.id).toBe(body6A1.room.id);
    expect(reuseBody.room.roomCode).toBe(body6A1.room.roomCode);

    // 5. Explicit reuseOpenRoom: false mints a fresh scoreboard room (HTTP 201)
    const freshRes = await createRoomRoute(
      teacherReq('POST', {
        stageId: 'unit-1-part-a',
        className: 'Lớp 6A1',
        gameMode: 'knight',
        reuseOpenRoom: false,
      }),
    );
    expect(freshRes.status).toBe(201);
    const freshBody = await freshRes.json();
    expect(freshBody.reusedExisting).toBe(false);
    expect(freshBody.room.roomCode).not.toBe(body6A1.room.roomCode);

    // All 4 rooms remain open concurrently, and legacy classroom_sessions is completely untouched
    expect(db.rooms.filter((r) => r.status === 'open')).toHaveLength(4);
    expect(db.classroomSessions).toHaveLength(1);
    expect(db.classroomSessions[0]).toMatchObject({
      id: SESSION_ID,
      name: 'Lớp 6A5',
      is_active: true,
    });

    // GET /api/teacher/rooms filters + deduplicated classNames (including legacy Lớp 6A5)
    const listAll = await (await listRoomsRoute(teacherReq('GET'))).json();
    expect(listAll.rooms).toHaveLength(4);
    expect(listAll.presets).toHaveLength(1);
    expect(listAll.classNames).toEqual(
      expect.arrayContaining(['Lớp 6A1', 'Lớp 6A2', 'Lớp 6A5']),
    );
    expect(JSON.stringify(listAll)).not.toMatch(NO_PRIVATE_LEAK);

    const speedOnly = await (
      await listRoomsRoute(teacherReq('GET', undefined, '?gameMode=speed&className=Lớp%206A1'))
    ).json();
    expect(speedOnly.rooms).toHaveLength(1);
    expect(speedOnly.rooms[0].id).toBe(body6A1Speed.room.id);
  });

  it('supports preset CRUD and stage duplication (full copy & subset Part split)', async () => {
    createMockRoomDb();

    // Create preset
    const createPresetRes = await createPresetRoute(
      teacherReq('POST', {
        name: 'Tiết Ôn Tập Tốc Chiến 6A3',
        className: 'Lớp 6A3',
        gameMode: 'speed',
        stageId: 'unit-1-part-a',
      }),
    );
    expect(createPresetRes.status).toBe(201);
    const { preset } = await createPresetRes.json();
    expect(preset).toMatchObject({
      name: 'Tiết Ôn Tập Tốc Chiến 6A3',
      className: 'Lớp 6A3',
      gameMode: 'speed',
      stageId: 'unit-1-part-a',
      stageTitle: 'Unit 1 — My New School (Part A)',
    });

    const listedPresets = await (await listPresetsRoute(teacherReq('GET'))).json();
    expect(listedPresets.presets).toHaveLength(1);
    expect(listedPresets.classNames).toContain('Lớp 6A3');

    const delRes = await deletePresetRoute(
      teacherReq('DELETE'),
      presetIdCtx(preset.id),
    );
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ deleted: true, presetId: preset.id });
    expect(
      (await deletePresetRoute(teacherReq('DELETE'), presetIdCtx(preset.id))).status,
    ).toBe(404);

    // Reject duplicating Royal Arena (400) and missing stage (404)
    expect(
      (
        await duplicateStageRoute(
          teacherReq('POST', {}),
          stageIdCtx('royal-arena-boss'),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await duplicateStageRoute(
          teacherReq('POST', {}),
          stageIdCtx('missing-stage'),
        )
      ).status,
    ).toBe(404);

    // Full duplication with empty request body (matching 1-click teacher UI button)
    const fullDupRes = await duplicateStageRoute(
      teacherReq('POST'),
      stageIdCtx('unit-1-part-a'),
    );
    expect(fullDupRes.status).toBe(201);
    const fullDupBody = await fullDupRes.json();
    expect(fullDupBody.sourceStageId).toBe('unit-1-part-a');
    expect(fullDupBody.copiedQuestionCount).toBe(4);
    expect(fullDupBody.stage.id).not.toBe('unit-1-part-a');
    expect(fullDupBody.stage.title).toContain('(Bản sao)');
    expect(fullDupBody.stage.questions).toHaveLength(4);
    const copiedTyping = fullDupBody.stage.questions.find(
      (q: any) => q.questionType === 'typing',
    );
    expect(copiedTyping?.acceptedAnswers).toEqual(['a compass']);

    // Subset duplication to split a stage into a 2-question Part B
    const partDupRes = await duplicateStageRoute(
      teacherReq('POST', {
        title: 'Unit 1 — Part B (Từ vựng nhanh)',
        questionIds: [Q2_ID, Q4_ID],
        isPublished: false,
      }),
      stageIdCtx('unit-1-part-a'),
    );
    expect(partDupRes.status).toBe(201);
    const partDupBody = await partDupRes.json();
    expect(partDupBody.copiedQuestionCount).toBe(2);
    expect(partDupBody.stage.questionCount).toBe(2);
    expect(partDupBody.stage.questions.map((q: any) => q.correctAnswer)).toEqual([
      'calculator',
      'compass',
    ]);

    // Foreign questionId rejected with 400
    expect(
      (
        await duplicateStageRoute(
          teacherReq('POST', { questionIds: [MISSING_UUID] }),
          stageIdCtx('unit-1-part-a'),
        )
      ).status,
    ).toBe(400);
  });
});

describe('Student Direct QR bootstrap, isolated join, knight/speed scoring, closed 409 guard & zero token leak', () => {
  it('runs isolated QR gameplay across parallel classes in knight & speed modes and blocks mutations when closed', async () => {
    createMockRoomDb();

    // Teacher creates two parallel rooms: Lớp 6A1 (knight) and Lớp 6A2 (speed)
    const room6A1 = (
      await (
        await createRoomRoute(
          teacherReq('POST', {
            stageId: 'unit-1-part-a',
            className: 'Lớp 6A1',
            gameMode: 'knight',
          }),
        )
      ).json()
    ).room;

    const room6A2 = (
      await (
        await createRoomRoute(
          teacherReq('POST', {
            stageId: 'unit-1-part-a',
            className: 'Lớp 6A2',
            gameMode: 'speed',
          }),
        )
      ).json()
    ).room;

    // Invalid code -> 400, unknown 6-char code -> 404
    expect((await getRoomBootstrap(studentReq('GET'), codeCtx('BAD!'))).status).toBe(400);
    expect((await getRoomBootstrap(studentReq('GET'), codeCtx('ZZZZ99'))).status).toBe(404);

    // Bootstrap normalizes lowercase code & pre-tokenizes fill_blank / word_order questions
    const bootRes = await getRoomBootstrap(
      studentReq('GET'),
      codeCtx(`  ${room6A1.roomCode.toLowerCase()}  `),
    );
    expect(bootRes.status).toBe(200);
    const bootBody = await bootRes.json();
    expect(bootBody.player).toBeNull();
    expect(bootBody.npcName).toBe('Cô Pháp Sư Phước Tân');
    expect(bootBody.questions).toHaveLength(4);
    const fillQ = bootBody.questions.find((q: any) => q.id === Q2_ID);
    const orderQ = bootBody.questions.find((q: any) => q.id === Q3_ID);
    expect(fillQ.letterTiles?.length).toBeGreaterThanOrEqual(10);
    expect(orderQ.wordTokens).toHaveLength(4);

    // Two students named "Minh" join Lớp 6A1 -> "Minh" and "Minh #2"
    const join6A1First = await (
      await joinRoom(
        studentReq('POST', { displayName: 'Minh', avatarId: 'knight-2' }),
        codeCtx(room6A1.roomCode),
      )
    ).json();
    expect(join6A1First.player.displayName).toBe('Minh');
    expect(join6A1First.player.avatarId).toBe('knight-2');
    expect(toKingdomPlayerProfile(join6A1First.player).sessionId).toBe(room6A1.id);

    const join6A1Second = await (
      await joinRoom(
        studentReq('POST', { displayName: '  minh ', avatarId: 'knight-3' }),
        codeCtx(room6A1.roomCode),
      )
    ).json();
    expect(join6A1Second.player.displayName).toBe('minh #2');
    expect(join6A1Second.player.playerToken).not.toBe(join6A1First.player.playerToken);

    // Another student named "Minh" joins Lớp 6A2 (even sending 6A1's token!) -> isolated "Minh" with fresh token!
    const join6A2Minh = await (
      await joinRoom(
        studentReq('POST', {
          displayName: 'Minh',
          avatarId: 'knight-5',
          playerToken: join6A1First.player.playerToken,
        }),
        codeCtx(room6A2.roomCode),
      )
    ).json();
    expect(join6A2Minh.player.displayName).toBe('Minh');
    expect(join6A2Minh.player.playerToken).not.toBe(join6A1First.player.playerToken);

    // Passing 6A1's token to 6A2 bootstrap returns player: null (strict per-room token scope)
    const crossBoot = await (
      await getRoomBootstrap(
        studentReq('GET', undefined, `?playerToken=${join6A1First.player.playerToken}`),
        codeCtx(room6A2.roomCode),
      )
    ).json();
    expect(crossBoot.player).toBeNull();
    expect(JSON.stringify(crossBoot)).not.toMatch(NO_PRIVATE_LEAK);

    // Knight mode completion in Lớp 6A1 (speedBonus must be 0 even if timeSpentMs is sent)
    const knightCompleteRes = await completeRoom(
      studentReq('POST', {
        playerToken: join6A1First.player.playerToken,
        stageId: 'unit-1-part-a',
        answers: [
          { questionId: Q1_ID, answer: 'wear' },
          { questionId: Q2_ID, answer: 'calculator' },
          { questionId: Q3_ID, answer: 'She studies hard every day' },
          { questionId: Q4_ID, answer: 'a compass' },
        ],
        heartsLeft: 5,
        maxCombo: 4,
        timeSpentMs: 18_000,
      }),
      codeCtx(room6A1.roomCode),
    );
    expect(knightCompleteRes.status).toBe(200);
    const knightComplete = await knightCompleteRes.json();
    // 4/4 correct on 10-point scale = 10 (no combo/heart/speed bonuses)
    expect(knightComplete).toMatchObject({
      cleared: true,
      baseRunScore: 10,
      speedBonus: 0,
      runScore: 10,
      bestScore: 10,
      isNewRecord: true,
      stars: 3,
      correctCount: 4,
      totalQuestions: 4,
      position: 1,
    });

    // Updating existing player's name/avatar in 6A1 keeps their 10 bestScore!
    const renamed6A1 = await (
      await joinRoom(
        studentReq('POST', {
          displayName: 'Minh Hiệp Sĩ',
          avatarId: 'knight-6',
          playerToken: join6A1First.player.playerToken,
        }),
        codeCtx(room6A1.roomCode),
      )
    ).json();
    expect(renamed6A1.player.id).toBe(join6A1First.player.id);
    expect(renamed6A1.player.displayName).toBe('Minh Hiệp Sĩ');
    expect(renamed6A1.player.bestScore).toBe(10);

    // Speed mode completion in Lớp 6A2: 10-point scale with speedBonus=0 & tie-breaking by bestTimeMs
    const join6A2Lan = await (
      await joinRoom(
        studentReq('POST', { displayName: 'Lan', avatarId: 'knight-4' }),
        codeCtx(room6A2.roomCode),
      )
    ).json();

    const expectedSpeedBonus = computeSpeedRaidBonus({
      gameMode: 'speed',
      cleared: true,
      correctCount: 4,
      totalQuestions: 4,
      timeSpentMs: 16_000,
    });
    expect(expectedSpeedBonus).toBe(0);

    const speedMinh = await (
      await completeRoom(
        studentReq('POST', {
          playerToken: join6A2Minh.player.playerToken,
          answers: [
            { questionId: Q1_ID, answer: 'wear' },
            { questionId: Q2_ID, answer: 'calculator' },
            { questionId: Q3_ID, answer: 'She studies hard every day' },
            { questionId: Q4_ID, answer: 'compass' },
          ],
          heartsLeft: 5,
          maxCombo: 4,
          timeSpentMs: 16_000,
        }),
        codeCtx(room6A2.roomCode),
      )
    ).json();
    expect(speedMinh.speedBonus).toBe(0);
    expect(speedMinh.runScore).toBe(10);
    expect(speedMinh.player.bestTimeMs).toBe(16_000);

    // Quick 0-pt loss (1_500ms) must NOT lower bestScore OR overwrite bestTimeMs!
    const failedRun = await (
      await completeRoom(
        studentReq('POST', {
          playerToken: join6A2Minh.player.playerToken,
          answers: [{ questionId: Q1_ID, answer: 'wrong' }],
          heartsLeft: 0,
          maxCombo: 0,
          timeSpentMs: 1_500,
        }),
        codeCtx(room6A2.roomCode),
      )
    ).json();
    expect(failedRun.cleared).toBe(false);
    expect(failedRun.runScore).toBe(0);
    expect(failedRun.bestScore).toBe(10);
    expect(failedRun.player.bestTimeMs).toBe(16_000);

    // Lan achieves the exact same 10-point score faster (12_000ms < 16_000ms) -> ties bestScore and wins #1!
    const speedLan = await (
      await completeRoom(
        studentReq('POST', {
          playerToken: join6A2Lan.player.playerToken,
          answers: [
            { questionId: Q1_ID, answer: 'wear' },
            { questionId: Q2_ID, answer: 'calculator' },
            { questionId: Q3_ID, answer: 'She studies hard every day' },
            { questionId: Q4_ID, answer: 'compass' },
          ],
          heartsLeft: 5,
          maxCombo: 4,
          timeSpentMs: 12_000,
        }),
        codeCtx(room6A2.roomCode),
      )
    ).json();
    expect(speedLan.bestScore).toBe(10);
    expect(speedLan.bestScore).toBe(speedMinh.bestScore);
    expect(speedLan.position).toBe(1);
    expect(speedLan.leaderboard.map((e: any) => e.displayName)).toEqual(['Lan', 'Minh']);

    // Verify ZERO token/secret leak in leaderboard & public room bootstrap
    for (const entry of speedLan.leaderboard) {
      expect(entry).not.toHaveProperty('playerToken');
      expect(entry).not.toHaveProperty('player_token');
    }
    const public6A2Boot = await (
      await getRoomBootstrap(studentReq('GET'), codeCtx(room6A2.roomCode))
    ).json();
    expect(JSON.stringify(public6A2Boot)).not.toMatch(NO_PRIVATE_LEAK);

    // Close Lớp 6A1 room -> 6A1 bootstrap still returns 200 read-only leaderboard,
    // 6A1 join & complete fail with 409, while Lớp 6A2 remains open & playable!
    const closeRes = await patchRoomRoute(
      teacherReq('PATCH', { status: 'closed', notes: 'Kết thúc tiết 1' }),
      roomIdCtx(room6A1.id),
    );
    expect(closeRes.status).toBe(200);
    const closed6A1 = (await closeRes.json()).room;
    expect(closed6A1.status).toBe('closed');
    expect(closed6A1.closedAt).toBeTruthy();

    const closedBootRes = await getRoomBootstrap(
      studentReq('GET'),
      codeCtx(room6A1.roomCode),
    );
    expect(closedBootRes.status).toBe(200);
    expect((await closedBootRes.json()).room.status).toBe('closed');

    expect(
      (
        await joinRoom(
          studentReq('POST', { displayName: 'Học sinh trễ' }),
          codeCtx(room6A1.roomCode),
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await completeRoom(
          studentReq('POST', {
            playerToken: join6A1First.player.playerToken,
            answers: [{ questionId: Q1_ID, answer: 'wear' }],
            heartsLeft: 3,
            maxCombo: 1,
          }),
          codeCtx(room6A1.roomCode),
        )
      ).status,
    ).toBe(409);

    // Parallel room Lớp 6A2 is still 100% open!
    expect(
      (
        await joinRoom(
          studentReq('POST', { displayName: 'Tuấn 6A2' }),
          codeCtx(room6A2.roomCode),
        )
      ).status,
    ).toBe(200);

    // Reopen Lớp 6A1 room -> clears closedAt and accepts joins again
    const reopenRes = await patchRoomRoute(
      teacherReq('PATCH', { status: 'open' }),
      roomIdCtx(room6A1.id),
    );
    expect(reopenRes.status).toBe(200);
    const reopened6A1 = (await reopenRes.json()).room;
    expect(reopened6A1.status).toBe('open');
    expect(reopened6A1.closedAt).toBeNull();
  });
});
