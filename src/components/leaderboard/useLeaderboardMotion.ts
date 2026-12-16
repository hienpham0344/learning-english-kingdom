'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { playVictoryFanfare } from '@/lib/audio/sound-8bit';
import type { LeaderboardEntry } from '@/types/kingdom';
import { ROYAL_HALL_TIMING } from '@/components/leaderboard/royal-hall-tokens';

export interface LeaderboardDiffResult {
  improvedPositions: Record<string, number>;
  newChampionId: string | null;
}

/**
 * Pure diff helper comparing previous and current leaderboard snapshots.
 * Follows existing game rules: a new champion is only crowned when totalScore > 0.
 */
export function computeLeaderboardDiff(
  prevPositions: ReadonlyMap<string, number>,
  prevChampionId: string | null,
  nextEntries: readonly LeaderboardEntry[],
): LeaderboardDiffResult {
  const improvedPositions: Record<string, number> = {};

  if (prevPositions.size > 0) {
    for (const entry of nextEntries) {
      const prevPos = prevPositions.get(entry.playerId);
      if (prevPos !== undefined && entry.position < prevPos) {
        improvedPositions[entry.playerId] = prevPos - entry.position;
      }
    }
  }

  const nextLeader = nextEntries[0];
  const nextChampionId =
    nextLeader && nextLeader.position === 1 && nextLeader.totalScore > 0
      ? nextLeader.playerId
      : null;

  const newChampionId =
    prevPositions.size > 0 &&
    nextChampionId !== null &&
    nextChampionId !== prevChampionId
      ? nextChampionId
      : null;

  return { improvedPositions, newChampionId };
}

/**
 * Identifies players with identical positive scores to an adjacent ranked entry.
 * Pure visual cue — preserves exact server ranking & tie-break order.
 */
export function computeTiedPlayerIds(entries: readonly LeaderboardEntry[]): Set<string> {
  const tied = new Set<string>();
  for (let i = 0; i < entries.length - 1; i += 1) {
    const curr = entries[i];
    const next = entries[i + 1];
    if (curr.totalScore > 0 && curr.totalScore === next.totalScore) {
      tied.add(curr.playerId);
      tied.add(next.playerId);
    }
  }
  return tied;
}

export interface LeaderboardMotionState {
  improvedPositions: Record<string, number>;
  coronationPlayerId: string | null;
  coronationNonce: number;
  tiedPlayerIds: Set<string>;
  prefersReducedMotion: boolean;
}

export function syncCoronationTimer(
  timerRef: { current: ReturnType<typeof setTimeout> | null },
  championId: string | null,
  isNewChampion: boolean,
  setPlayerId: (id: string | null) => void,
) {
  // Unchanged polls arrive before the current coronation has finished.
  if (championId !== null && !isNewChampion) return;
  if (timerRef.current !== null) {
    clearTimeout(timerRef.current);
    timerRef.current = null;
  }
  setPlayerId(championId);
  if (championId !== null) {
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setPlayerId(null);
    }, ROYAL_HALL_TIMING.coronationMs);
  }
}

export function useLeaderboardMotion(
  entries: readonly LeaderboardEntry[],
): LeaderboardMotionState {
  const [improvedPositions, setImprovedPositions] = useState<Record<string, number>>({});
  const [coronationPlayerId, setCoronationPlayerId] = useState<string | null>(null);
  const [coronationNonce, setCoronationNonce] = useState<number>(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);

  const prevPositionsRef = useRef<Map<string, number>>(new Map());
  const prevChampionIdRef = useRef<string | null>(null);
  const coronationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rankHighlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasInteractedRef = useRef<boolean>(false);

  // Track prefers-reduced-motion live
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setPrefersReducedMotion(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Only allow victory fanfare after user interaction so browsers never complain about autoplay
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const markInteracted = () => {
      hasInteractedRef.current = true;
    };
    window.addEventListener('pointerdown', markInteracted, { once: true, passive: true });
    window.addEventListener('keydown', markInteracted, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', markInteracted);
      window.removeEventListener('keydown', markInteracted);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (coronationTimerRef.current !== null) clearTimeout(coronationTimerRef.current);
      if (rankHighlightTimerRef.current !== null) clearTimeout(rankHighlightTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const { improvedPositions: nextImproved, newChampionId } = computeLeaderboardDiff(
      prevPositionsRef.current,
      prevChampionIdRef.current,
      entries,
    );

    // Update snapshots immediately for next poll
    const nextMap = new Map<string, number>();
    for (const entry of entries) {
      nextMap.set(entry.playerId, entry.position);
    }
    prevPositionsRef.current = nextMap;
    const leader = entries[0];
    prevChampionIdRef.current =
      leader && leader.position === 1 && leader.totalScore > 0 ? leader.playerId : null;

    syncCoronationTimer(
      coronationTimerRef,
      prevChampionIdRef.current,
      newChampionId !== null,
      setCoronationPlayerId,
    );

    if (newChampionId) {
      setCoronationNonce((n) => n + 1);
      if (hasInteractedRef.current) {
        playVictoryFanfare();
      }
    }

    if (entries.length === 0) {
      if (rankHighlightTimerRef.current !== null) {
        clearTimeout(rankHighlightTimerRef.current);
        rankHighlightTimerRef.current = null;
      }
      setImprovedPositions((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }

    if (Object.keys(nextImproved).length > 0) {
      if (rankHighlightTimerRef.current !== null) {
        clearTimeout(rankHighlightTimerRef.current);
      }
      setImprovedPositions(nextImproved);
      rankHighlightTimerRef.current = setTimeout(() => {
        rankHighlightTimerRef.current = null;
        setImprovedPositions({});
      }, ROYAL_HALL_TIMING.rankHighlightMs);
    }
  }, [entries]);

  const tiedPlayerIds = useMemo(() => computeTiedPlayerIds(entries), [entries]);

  return {
    improvedPositions,
    coronationPlayerId,
    coronationNonce,
    tiedPlayerIds,
    prefersReducedMotion,
  };
}

