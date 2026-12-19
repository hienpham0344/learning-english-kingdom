import { randomUUID } from 'node:crypto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST as completeBattle } from '@/app/api/battle/complete/route';
import { GET as getKingdomState } from '@/app/api/kingdom/state/route';
import { GET as getLeaderboard } from '@/app/api/leaderboard/route';
import { POST as joinPlayer } from '@/app/api/player/join/route';
import { GET as getStageQuestions } from '@/app/api/stages/[stageId]/questions/route';
import { POST as activateSession } from '@/app/api/teacher/sessions/[sessionId]/activate/route';
import { PUT as putSessionStages } from '@/app/api/teacher/sessions/[sessionId]/stages/route';
import { POST as createSession } from '@/app/api/teacher/sessions/route';
import { ClassPlaylistsBar } from '@/components/teacher/playlists/ClassPlaylistsBar';
import {
  countPlaylistStages,
  resolveOrderedPlaylistStageIds,
  resolvePlaylistStageIdSet,
  sortPlaylistsActiveFirst,
  toggleStageIdInPlaylist,
} from '@/components/teacher/playlists/playlist-helpers';
import { QuestionBankImportTab } from '@/components/teacher/QuestionBankImportTab';
import { StageQuestionManager } from '@/components/teacher/questions/StageQuestionManager';
import type { TeacherStageWithQuestions } from '@/components/teacher/types';
import * as bootstrap from '@/server/db/bootstrap';
import * as client from '@/server/db/client';
import { ensureSchema } from '@/server/db/schema';
import * as teacherGuard from '@/server/auth/teacher-guard';
import type { ClassroomSessionSummary } from '@/types/archive';

const now = '2026-12-01T00:00:00.000Z';
const noop = () => {};
const asyncNoop = async () => {};

function req(method = 'GET', body?: unknown) {
  return new NextRequest('http://localhost/api/test', {
    method,
    headers: { 'x-teacher-pin': 'test-only', 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function makeStage(id: string, title: string, sortOrder: number, isPublished = true): TeacherStageWithQuestions {
  return {
    id,
    slug: id,
    title,
    monsterName: 'Slime',
    monsterSprite: 'slime-green',
    monsterSpriteUrl: '/sprites/slime-green.png',
    description: '',
    isRoyalArena: false,
    isPublished,
    sortOrder,
    questionCount: 1,
    bestScore: 0,
    stars: 0,
    cleared: false,
    questions: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        stageId: id,
        questionType: 'multiple_choice',
        prompt: '1 + 1 = ?',
        options: ['1', '2', '3', '4'],
        correctAnswer: '2',
        explanationVi: '1 + 1 = 2',
        points: 100,
      },
    ],
  };
}

function makePlaylist(
  id: string,
  name: string,
  isActive: boolean,
  usesCustomPlaylist: boolean,
  stageIds: string[],
): ClassroomSessionSummary {
  return {
    id,
    name,
    status: isActive ? 'active' : 'archived',
    isActive,
    schoolYear: null,
    semester: null,
    gradeLabel: 'Khối 6',
    notes: null,
    createdAt: now,
    archivedAt: isActive ? null : now,
    updatedAt: now,
    usesCustomPlaylist,
    stageIds,
    kpis: {
      playerCount: isActive ? 3 : 1,
      avgScore: 200,
      topScore: 300,
      topPlayerName: 'Minh',
      stagesClearedTotal: 2,
    },
  };
}

function createPlaylistSimulator() {
  const classAId = '11111111-1111-4111-8111-111111111111';
  const sessions = [
    {
      id: classAId,
      name: 'Lớp 6A',
      status: 'active' as 'active' | 'archived',
      is_active: true,
      uses_custom_playlist: false,
      school_year: null as string | null,
      semester: null as string | null,
      grade_label: 'Khối 6' as string | null,
      notes: null as string | null,
      created_at: now,
      archived_at: null as string | null,
      updated_at: now,
    },
  ];
  const sessionStages: Array<{ session_id: string; stage_id: string; sort_order: number }> = [];
  const stages = [
    {
      id: 'stage-a',
      slug: 'stage-a',
      title: 'Bài A',
      monster_name: 'Slime A',
      monster_sprite: 'slime-green',
      description: 'Desc A',
      is_royal_arena: false,
      is_published: true,
      sort_order: 1,
      created_at: now,
    },
    {
      id: 'stage-b',
      slug: 'stage-b',
      title: 'Bài B',
      monster_name: 'Slime B',
      monster_sprite: 'slime-blue',
      description: 'Desc B',
      is_royal_arena: false,
      is_published: true,
      sort_order: 2,
      created_at: now,
    },
  ];
  const questions = [
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      stage_id: 'stage-a',
      question_type: 'multiple_choice',
      prompt: 'Choose A',
      tts_text: null,
      options: ['a', 'b', 'c', 'd'],
      correct_answer: 'a',
      accepted_answers: null,
      explanation_vi: 'A is right',
      points: 100,
    },
    {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      stage_id: 'stage-b',
      question_type: 'multiple_choice',
      prompt: 'Choose B',
      tts_text: null,
      options: ['a', 'b', 'c', 'd'],
      correct_answer: 'b',
      accepted_answers: null,
      explanation_vi: 'B is right',
      points: 100,
    },
  ];
  const players: Array<{
    id: string;
    session_id: string;
    player_token: string;
    display_name: string;
    avatar_id: string;
    total_score: number;
    stages_cleared: number;
    score_rev: number;
    updated_at: string;
  }> = [];
  const progress: Array<{
    player_id: string;
    stage_id: string;
    best_score: number;
    stars: number;
    attempts: number;
    cleared: boolean;
  }> = [];

  const getActiveSession = () => sessions.find((s) => s.is_active)!;
  const stageIdsFor = (sessionId: string) =>
    sessionStages
      .filter((item) => item.session_id === sessionId)
      .sort((a, b) => a.sort_order - b.sort_order || a.stage_id.localeCompare(b.stage_id))
      .map((item) => item.stage_id);

  const stageAllowedInSession = (sessionId: string, stageId: string) => {
    const sess = sessions.find((s) => s.id === sessionId);
    if (!sess || !sess.uses_custom_playlist) return true;
    return sessionStages.some((item) => item.session_id === sessionId && item.stage_id === stageId);
  };

  const summaryRow = (sess: (typeof sessions)[number]) => {
    const sessPlayers = players.filter((p) => p.session_id === sess.id);
    const sorted = [...sessPlayers].sort((a, b) => b.total_score - a.total_score);
    return {
      ...sess,
      player_count: sessPlayers.length,
      avg_score: sessPlayers.length
        ? Math.round(sessPlayers.reduce((sum, p) => sum + p.total_score, 0) / sessPlayers.length)
        : 0,
      top_score: sorted[0]?.total_score ?? 0,
      top_player_name: sorted[0]?.display_name ?? null,
      stages_cleared_total: sessPlayers.reduce((sum, p) => sum + p.stages_cleared, 0),
      stage_ids: stageIdsFor(sess.id),
    };
  };

  const sql = vi.fn(async (strings: TemplateStringsArray, ...params: unknown[]) => {
    const query = strings.join('?');

    if (query.includes('FROM made dst') && query.includes('playlist_items')) {
      if (query.includes('retired AS')) {
        const [name, , cohortJson, , , stageIdsParam] = params as [
          string | null,
          boolean,
          string,
          string,
          string | null,
          string[],
        ];
        const cohort = JSON.parse(cohortJson || '{}') as { gradeLabel?: string | null };
        const prev = getActiveSession();
        prev.is_active = false;
        prev.status = 'archived';
        prev.archived_at = now;
        const created = {
          id: randomUUID(),
          name: name || prev.name,
          status: 'active' as 'active' | 'archived',
          is_active: true,
          uses_custom_playlist: true,
          school_year: null,
          semester: null,
          grade_label: cohort.gradeLabel ?? null,
          notes: null,
          created_at: now,
          archived_at: null,
          updated_at: now,
        };
        sessions.push(created);
        for (const [idx, sid] of (stageIdsParam ?? []).entries()) {
          if (stages.some((st) => st.id === sid)) {
            sessionStages.push({ session_id: created.id, stage_id: sid, sort_order: idx });
          }
        }
        return [{ ...summaryRow(created), archived_session_id: prev.id }];
      }

      // Standby playlist creation (activate: false)
      const [name, hasCustom, schoolYear, semester, gradeLabel, notes, stageIdsParam] = params as [
        string,
        boolean,
        string | null,
        string | null,
        string | null,
        string | null,
        string[],
      ];
      const created = {
        id: randomUUID(),
        name,
        status: 'archived' as 'active' | 'archived',
        is_active: false,
        uses_custom_playlist: Boolean(hasCustom),
        school_year: schoolYear,
        semester,
        grade_label: gradeLabel,
        notes,
        created_at: now,
        archived_at: now,
        updated_at: now,
      };
      sessions.push(created);
      if (hasCustom) {
        for (const [idx, sid] of (stageIdsParam ?? []).entries()) {
          if (stages.some((st) => st.id === sid)) {
            sessionStages.push({ session_id: created.id, stage_id: sid, sort_order: idx });
          }
        }
      }
      return [summaryRow(created)];
    }

    if (query.includes('pruned AS') && query.includes('upserted AS')) {
      const [sessionId, , stageIdsParam] = params as [string, string[], string[]];
      const target = sessions.find((s) => s.id === sessionId);
      if (!target) return [];
      target.uses_custom_playlist = true;
      target.updated_at = now;
      for (let i = sessionStages.length - 1; i >= 0; i--) {
        if (sessionStages[i].session_id === sessionId) sessionStages.splice(i, 1);
      }
      for (const [idx, sid] of (stageIdsParam ?? []).entries()) {
        if (stages.some((st) => st.id === sid)) {
          sessionStages.push({ session_id: sessionId, stage_id: sid, sort_order: idx });
        }
      }
      return [summaryRow(target)];
    }

    if (query.includes('retired AS') && query.includes('revived AS')) {
      const [targetId] = params as [string];
      const target = sessions.find((s) => s.id === targetId);
      if (!target) return [];
      const current = getActiveSession();
      if (current.id === target.id) return [{ id: null }];
      current.is_active = false;
      current.status = 'archived';
      current.archived_at = now;
      target.is_active = true;
      target.status = 'active';
      target.archived_at = null;
      return [{ ...summaryRow(target), archived_session_id: current.id }];
    }

    if (query.includes('FROM kingdom_settings ks') && query.includes('ks.active_session_id')) {
      const active = getActiveSession();
      return [
        {
          id: 1,
          active_session_id: active.id,
          session_name: active.name,
          npc_name: 'Cô Giáo',
          npc_greeting: 'Chào các con!',
          npc_avatar_id: 'teacher-mage',
          ai_provider: 'auto',
          ai_model: null,
          ai_base_url: null,
          has_ai_api_key: false,
          teacher_pin: 'test-only',
        },
      ];
    }

    if (query.includes('COUNT(*)::int AS cnt') && query.includes('FROM questions q')) {
      const [sessionId] = params as [string | null];
      const count = questions.filter((q) => !sessionId || stageAllowedInSession(sessionId, q.stage_id)).length;
      return [{ cnt: count }];
    }

    if (query.includes('FROM stages s') && query.includes('question_count')) {
      const hasPlayer = params.length === 2;
      const playerId = hasPlayer ? (params[0] as string) : undefined;
      const sessionId = (hasPlayer ? params[1] : params[0]) as string | null;
      return stages
        .filter((s) => s.is_published && (!sessionId || stageAllowedInSession(sessionId, s.id)))
        .map((s) => {
          const cell = playerId
            ? progress.find((c) => c.player_id === playerId && c.stage_id === s.id)
            : undefined;
          return {
            ...s,
            question_count: questions.filter((q) => q.stage_id === s.id).length,
            best_score: cell?.best_score ?? 0,
            stars: cell?.stars ?? 0,
            cleared: cell?.cleared ?? false,
          };
        });
    }

    if (query.includes('FROM stages s') && query.includes('s.is_published = TRUE') && query.includes('LIMIT 1')) {
      const hasPlayer = query.includes('sp.player_id =');
      const stageId = (hasPlayer ? params[1] : params[0]) as string;
      const sessionId = (hasPlayer ? params[3] : params[2]) as string | null;
      const matched = stages.find(
        (s) => (s.id === stageId || s.slug === stageId) && s.is_published && (!sessionId || stageAllowedInSession(sessionId, s.id)),
      );
      return matched ? [{ ...matched, best_score: 0, stars: 0, cleared: false }] : [];
    }

    if (query.includes('FROM questions q') && query.includes('WHERE q.stage_id =')) {
      const [stageId] = params as [string];
      return questions.filter((q) => q.stage_id === stageId);
    }

    if (query.includes('FROM players') && query.includes('WHERE player_token =') && query.includes('AND session_id =')) {
      const [token, sessionId] = params as [string, string];
      const player = players.find((p) => p.player_token === token && p.session_id === sessionId);
      return player ? [{ ...player, session_name: sessions.find((s) => s.id === sessionId)?.name }] : [];
    }

    if (query.includes('FROM players p') && query.includes('WHERE player_token =')) {
      const [token] = params as [string];
      const active = getActiveSession();
      const player = players.find((p) => p.player_token === token);
      if (!player) return [];
      return [{ ...player, is_current: player.session_id === active.id }];
    }

    if (query.includes('SELECT display_name FROM players')) {
      const [sessionId] = params as [string];
      return players.filter((p) => p.session_id === sessionId).map((p) => ({ display_name: p.display_name }));
    }

    if (query.includes('INSERT INTO players')) {
      const [sessionId, token, displayName, avatarId] = params as [string, string, string, string];
      players.push({
        id: randomUUID(),
        session_id: sessionId,
        player_token: token,
        display_name: displayName,
        avatar_id: avatarId,
        total_score: 0,
        stages_cleared: 0,
        score_rev: 0,
        updated_at: now,
      });
      return [];
    }

    if (query.includes('FROM players') && query.includes('ORDER BY total_score DESC')) {
      const [sessionId] = params as [string];
      return players
        .filter((p) => p.session_id === sessionId)
        .sort((a, b) => b.total_score - a.total_score || a.display_name.localeCompare(b.display_name));
    }

    if (query.includes('INSERT INTO stage_progress')) {
      const [earnedScore, stars, cleared, token, stageId, scoreRev] = params as [
        number,
        number,
        boolean,
        string,
        string,
        string,
      ];
      const active = getActiveSession();
      const player = players.find((p) => p.session_id === active.id && p.player_token === token);
      if (!player || String(player.score_rev) !== String(scoreRev)) return [];
      if (!stageAllowedInSession(active.id, stageId)) return [];
      const existing = progress.find((c) => c.player_id === player.id && c.stage_id === stageId);
      const prevBest = existing?.best_score ?? 0;
      if (existing) {
        existing.best_score = Math.max(existing.best_score, earnedScore);
        existing.stars = Math.max(existing.stars, stars);
        existing.attempts += 1;
        existing.cleared = existing.cleared || cleared;
      } else {
        progress.push({
          player_id: player.id,
          stage_id: stageId,
          best_score: earnedScore,
          stars,
          attempts: 1,
          cleared,
        });
      }
      const pCells = progress.filter((c) => c.player_id === player.id);
      player.total_score = pCells.reduce((sum, c) => sum + c.best_score, 0);
      player.stages_cleared = pCells.filter((c) => c.cleared).length;
      player.score_rev += 1;
      const updated = progress.find((c) => c.player_id === player.id && c.stage_id === stageId)!;
      return [
        {
          total_score: player.total_score,
          best_score: updated.best_score,
          is_record: cleared && earnedScore > prevBest,
        },
      ];
    }

    return [];
  });

  return { sql, sessions, sessionStages, players, getActiveSession };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Class Playlists schema, API, and student isolation', () => {
  it('adds uses_custom_playlist and classroom_session_stages in the single schema migration block', async () => {
    const sql = vi.fn().mockResolvedValue([]);
    vi.spyOn(client, 'getSql').mockReturnValue(sql as unknown as ReturnType<typeof client.getSql>);

    await ensureSchema();

    expect(sql).toHaveBeenCalledTimes(1);
    const ddl = sql.mock.calls[0][0].join('').replace(/\s+/g, ' ');
    expect(ddl).toContain('ADD COLUMN IF NOT EXISTS uses_custom_playlist BOOLEAN NOT NULL DEFAULT FALSE');
    expect(ddl).toContain('CREATE TABLE IF NOT EXISTS classroom_session_stages');
    expect(ddl).toContain('PRIMARY KEY (session_id, stage_id)');
  });

  it('creates standby playlists, updates ticked stages, filters / and battles, and isolates progress per class', async () => {
    vi.spyOn(bootstrap, 'ensureSchemaAndSeed').mockResolvedValue(undefined);
    vi.spyOn(teacherGuard, 'requireTeacherAuth').mockResolvedValue(null);
    const sim = createPlaylistSimulator();
    vi.spyOn(client, 'getSql').mockReturnValue(sim.sql as unknown as ReturnType<typeof client.getSql>);

    // 1. Create Class 6B as standby playlist with only stage-b
    const createRes = await createSession(
      req('POST', { name: 'Lớp 6B', gradeLabel: 'Khối 6', stageIds: ['stage-b'], activate: false }),
    );
    expect(createRes.status).toBe(200);
    const createdBody = await createRes.json();
    expect(createdBody.sessionName).toBe('Lớp 6B');
    expect(createdBody.session.isActive).toBe(false);
    expect(createdBody.session.usesCustomPlaylist).toBe(true);
    expect(createdBody.session.stageIds).toEqual(['stage-b']);
    expect(sim.getActiveSession().name).toBe('Lớp 6A');

    // 2. Class 6A is active (usesCustomPlaylist = false) -> sees both stage-a and stage-b
    const state6A = await (await getKingdomState(req('GET'))).json();
    expect(state6A.sessionName).toBe('Lớp 6A');
    expect(state6A.stages.map((s: { id: string }) => s.id)).toEqual(['stage-a', 'stage-b']);

    // Join student Minh in Class 6A and clear stage-a
    const join6ARes = await (
      await joinPlayer(req('POST', { displayName: 'Minh 6A', avatarId: 'knight-1' }))
    ).json();
    const token6A = join6ARes.player.playerToken as string;
    const battle6ARes = await completeBattle(
      req('POST', {
        playerToken: token6A,
        stageId: 'stage-a',
        answers: [{ questionId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', answer: 'a' }],
        heartsLeft: 5,
        maxCombo: 1,
      }),
    );
    expect(battle6ARes.status).toBe(200);

    // 3. Switch active playlist to Class 6B -> / only shows stage-b, stage-a returns 404, leaderboard resets for 6B
    const act6BRes = await activateSession(req('POST', {}), {
      params: Promise.resolve({ sessionId: createdBody.sessionId }),
    });
    expect(act6BRes.status).toBe(200);
    expect(sim.getActiveSession().name).toBe('Lớp 6B');

    const state6B = await (
      await getKingdomState(new NextRequest(`http://localhost/api/kingdom/state?playerToken=${token6A}`))
    ).json();
    expect(state6B.sessionName).toBe('Lớp 6B');
    expect(state6B.stages.map((s: { id: string }) => s.id)).toEqual(['stage-b']);
    expect(state6B.player).toBeNull();

    const blockedStageA = await getStageQuestions(
      new NextRequest('http://localhost/api/stages/stage-a/questions'),
      { params: Promise.resolve({ stageId: 'stage-a' }) },
    );
    expect(blockedStageA.status).toBe(404);

    const archivedPlayerBattle = await completeBattle(
      req('POST', {
        playerToken: token6A,
        stageId: 'stage-a',
        answers: [],
        heartsLeft: 5,
        maxCombo: 0,
      }),
    );
    expect(archivedPlayerBattle.status).toBe(409);

    const join6BRes = await (
      await joinPlayer(req('POST', { displayName: 'Lan 6B', avatarId: 'knight-2' }))
    ).json();
    const token6B = join6BRes.player.playerToken as string;

    const blockedBattleA = await completeBattle(
      req('POST', {
        playerToken: token6B,
        stageId: 'stage-a',
        answers: [],
        heartsLeft: 5,
        maxCombo: 0,
      }),
    );
    expect(blockedBattleA.status).toBe(404);

    const battle6BRes = await completeBattle(
      req('POST', {
        playerToken: token6B,
        stageId: 'stage-b',
        answers: [{ questionId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', answer: 'b' }],
        heartsLeft: 5,
        maxCombo: 1,
      }),
    );
    expect(battle6BRes.status).toBe(200);

    const lb6B = await (await getLeaderboard(new NextRequest('http://localhost/api/leaderboard'))).json();
    expect(lb6B.entries).toHaveLength(1);
    expect(lb6B.entries[0].displayName).toBe('Lan 6B');

    // 4. Update Class 6B stages via PUT /stages to include stage-a as well
    const putRes = await putSessionStages(
      req('PUT', { stageIds: ['stage-a', 'stage-b'] }),
      { params: Promise.resolve({ sessionId: createdBody.sessionId }) },
    );
    expect(putRes.status).toBe(200);
    expect((await putRes.json()).stageIds).toEqual(['stage-a', 'stage-b']);

    // Bad payload rejected
    const badPutRes = await putSessionStages(
      req('PUT', { stageIds: 'not-an-array' }),
      { params: Promise.resolve({ sessionId: createdBody.sessionId }) },
    );
    expect(badPutRes.status).toBe(400);

    // 5. Switch back to Class 6A -> Minh 6A and his score are still preserved!
    const classAId = sim.sessions[0].id;
    await activateSession(req('POST', {}), { params: Promise.resolve({ sessionId: classAId }) });
    const lb6ARestored = await (
      await getLeaderboard(new NextRequest('http://localhost/api/leaderboard'))
    ).json();
    expect(lb6ARestored.sessionName).toBe('Lớp 6A');
    expect(lb6ARestored.entries).toHaveLength(1);
    expect(lb6ARestored.entries[0].displayName).toBe('Minh 6A');
    expect(lb6ARestored.entries[0].totalScore).toBeGreaterThan(0);
  });
});

describe('Playlist helpers & Teacher Playlist UI SSR', () => {
  const stageA = makeStage('unit-1', 'Unit 1: School', 1, true);
  const stageB = makeStage('unit-2', 'Unit 2: House', 2, true);
  const stageHidden = makeStage('unit-3', 'Unit 3: Hidden', 3, false);
  const bank = [stageA, stageB, stageHidden];

  it('resolves default vs custom playlist stage sets and toggles cleanly in bank order', () => {
    const legacy = makePlaylist('p1', 'Lớp 6A', true, false, []);
    expect(resolveOrderedPlaylistStageIds(legacy, bank)).toEqual(['unit-1', 'unit-2']);
    expect(countPlaylistStages(legacy, bank)).toBe(2);

    const custom = makePlaylist('p2', 'Lớp 6B', false, true, ['unit-2']);
    expect([...resolvePlaylistStageIdSet(custom, bank)]).toEqual(['unit-2']);
    expect(toggleStageIdInPlaylist(['unit-2'], 'unit-1', bank)).toEqual(['unit-1', 'unit-2']);
    expect(toggleStageIdInPlaylist(['unit-1', 'unit-2'], 'unit-2', bank)).toEqual(['unit-1']);
    expect(sortPlaylistsActiveFirst([custom, legacy]).map((p) => p.id)).toEqual(['p1', 'p2']);
  });

  it('renders ClassPlaylistsBar, StageQuestionManager checkboxes, and clean two-row header without QR controls', () => {
    const active = makePlaylist('p1', 'Lớp 6A', true, true, ['unit-1']);
    const standby = makePlaylist('p2', 'Lớp 6B', false, true, ['unit-2']);

    const barHtml = renderToStaticMarkup(
      createElement(ClassPlaylistsBar, {
        playlists: [standby, active],
        stages: bank,
        activePlaylistId: active.id,
        viewingPlaylistId: standby.id,
        onRefresh: noop,
        onSelectPlaylist: noop,
        onActivatePlaylist: noop,
        onCreatePlaylist: async () => true,
        onRenamePlaylist: async () => true,
        onReplaceViewingStages: noop,
      }),
    );

    expect(barHtml).toContain('Playlist theo lớp');
    expect(barHtml).toContain('Web chính (/) đang mở: Lớp 6A');
    expect(barHtml).toContain('Đang mở trên web');
    expect(barHtml).toContain('Kích hoạt');
    expect(barHtml).toContain('Tạo playlist lớp');
    expect(barHtml).toContain('Đang chỉnh bộ ải: Lớp 6B (1/3 ải)');

    const managerHtml = renderToStaticMarkup(
      createElement(StageQuestionManager, {
        stages: bank,
        selectedStage: stageA,
        isLoadingStages: false,
        viewingPlaylist: standby,
        playlistStageIds: new Set(['unit-2']),
        onToggleStageInPlaylist: noop,
        onSelectStage: noop,
        onAddQuestion: noop,
        onEditQuestion: noop,
        onImport: noop,
        onRefreshStages: asyncNoop,
        onNotify: noop,
      }),
    );

    expect(managerHtml).toContain('Kho ải chung (3)');
    expect(managerHtml).toContain('type="checkbox"');
    expect(managerHtml).toContain('Trong playlist (1)');
    expect(managerHtml).toContain('+ Thêm vào playlist');
    expect(managerHtml).not.toContain('Cho lớp chơi &amp; Lấy QR');

    const tabHtml = renderToStaticMarkup(
      createElement(QuestionBankImportTab, {
        stages: bank,
        isLoadingStages: false,
        onRefreshStages: asyncNoop,
        onNotify: noop,
      }),
    );
    expect(tabHtml).toContain('Playlist theo lớp');
    expect(tabHtml).not.toContain('Phòng lớp đang mở song song');
    expect(tabHtml).not.toContain('Cho lớp chơi &amp; Lấy QR');
  });
});
