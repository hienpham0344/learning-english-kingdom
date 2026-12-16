import { describe, expect, it } from 'vitest';
import { resolveRoyalRank } from '@/lib/constants';
import type { LeaderboardEntry } from '@/types/kingdom';
import {
  computeLeaderboardDiff,
  computeTiedPlayerIds,
} from '@/components/leaderboard/useLeaderboardMotion';

function makeEntry(
  playerId: string,
  position: number,
  totalScore: number,
  stagesCleared = 1,
): LeaderboardEntry {
  return {
    playerId,
    position,
    displayName: `Hiệp sĩ ${playerId}`,
    avatarId: 'knight-1',
    avatarUrl: '/sprites/avatars/knight-1.png',
    totalScore,
    stagesCleared,
    rank: resolveRoyalRank(totalScore, position),
  };
}

describe('Royal Hall Leaderboard Motion & Diff Logic', () => {
  it('does not trigger coronation or rank-up highlights on initial load', () => {
    const entries = [
      makeEntry('p1', 1, 1200),
      makeEntry('p2', 2, 900),
      makeEntry('p3', 3, 400),
    ];

    const diff = computeLeaderboardDiff(new Map(), null, entries);
    expect(diff.improvedPositions).toEqual({});
    expect(diff.newChampionId).toBeNull();
  });

  it('detects rank improvements and crowns a new #1 only when score > 0', () => {
    const prevPositions = new Map<string, number>([
      ['p1', 1],
      ['p2', 2],
      ['p3', 3],
      ['p4', 4],
    ]);

    const nextEntries = [
      makeEntry('p2', 1, 1400),
      makeEntry('p1', 2, 1200),
      makeEntry('p4', 3, 700),
      makeEntry('p3', 4, 400),
    ];

    const diff = computeLeaderboardDiff(prevPositions, 'p1', nextEntries);
    expect(diff.newChampionId).toBe('p2');
    expect(diff.improvedPositions).toEqual({
      p2: 1,
      p4: 1,
    });
  });

  it('never triggers coronation when #1 has zero points or remains the same champion', () => {
    const prevPositions = new Map<string, number>([
      ['p1', 1],
      ['p2', 2],
    ]);

    // Zero-score #1 cannot be crowned
    const zeroDiff = computeLeaderboardDiff(prevPositions, null, [
      makeEntry('p2', 1, 0, 0),
      makeEntry('p1', 2, 0, 0),
    ]);
    expect(zeroDiff.newChampionId).toBeNull();

    // Same #1 keeps crown without re-triggering coronation
    const sameLeaderDiff = computeLeaderboardDiff(prevPositions, 'p1', [
      makeEntry('p1', 1, 1500),
      makeEntry('p2', 2, 900),
    ]);
    expect(sameLeaderDiff.newChampionId).toBeNull();
  });

  it('identifies adjacent positive score ties without marking zero-score players', () => {
    const entries = [
      makeEntry('p1', 1, 1200),
      makeEntry('p2', 2, 800),
      makeEntry('p3', 3, 800),
      makeEntry('p4', 4, 0, 0),
      makeEntry('p5', 5, 0, 0),
    ];

    const tied = computeTiedPlayerIds(entries);
    expect(tied.has('p1')).toBe(false);
    expect(tied.has('p2')).toBe(true);
    expect(tied.has('p3')).toBe(true);
    expect(tied.has('p4')).toBe(false);
    expect(tied.has('p5')).toBe(false);
  });
});

