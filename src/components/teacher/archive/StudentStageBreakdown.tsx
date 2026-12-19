import React from 'react';
import { formatScore10 } from '@/lib/ranking';
import { getFallbackMonsterSpriteUrl, getWorldMonsterSpriteUrl } from '../types';
import { formatClassroomTime, type HistoricalStageColumn, type StudentStageProgressCell } from './types';

interface StudentStageBreakdownProps {
  stagesCatalog: HistoricalStageColumn[];
  stageBreakdown: StudentStageProgressCell[];
}

export function mergeStudentStages({ stagesCatalog, stageBreakdown }: StudentStageBreakdownProps) {
  const stages = new Map(stageBreakdown.map(cell => [cell.stageId, cell]));
  for (const stage of stagesCatalog) {
    if (stages.has(stage.stageId)) continue;
    stages.set(stage.stageId, {
      stageId: stage.stageId,
      stageTitle: stage.title,
      sortOrder: stage.sortOrder,
      monsterName: stage.monsterName,
      monsterSprite: stage.monsterSprite,
      isStageDeleted: stage.isStageDeleted,
      bestScore: 0,
      stars: 0,
      attempts: 0,
      cleared: false,
      updatedAt: null,
    });
  }
  return [...stages.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.stageId.localeCompare(b.stageId));
}

export function StudentStageBreakdown(props: StudentStageBreakdownProps) {
  const stages = mergeStudentStages(props);
  if (!stages.length) return <p className="p-4 text-sm text-stone-500">Chưa có dữ liệu ải.</p>;
  return (
    <ul className="grid gap-2.5 border-t border-stone-200/80 bg-stone-50/70 p-3.5 sm:grid-cols-2 sm:p-4">
      {stages.map(cell => {
        const stars = Math.max(0, Math.min(3, cell.stars));
        return (
          <li key={cell.stageId} className="flex min-w-0 items-start gap-3 rounded-xl border border-stone-200 bg-white p-3 shadow-2xs">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-stone-200/80 bg-stone-50 p-1">
              <img alt={cell.monsterName} src={getWorldMonsterSpriteUrl(cell.monsterSprite)}
                className="size-full object-contain [image-rendering:pixelated]"
                onError={event => {
                  const fallback = getFallbackMonsterSpriteUrl(cell.monsterSprite);
                  if (event.currentTarget.getAttribute('src') !== fallback) event.currentTarget.src = fallback;
                }} />
            </span>
            <div className="min-w-0 flex-1 space-y-1 wrap-anywhere text-xs text-stone-500">
              <div className="flex flex-wrap items-start justify-between gap-1.5">
                <h4 className="font-sans text-sm font-semibold text-stone-900">{cell.stageTitle}</h4>
                <span className="inline-flex items-center gap-1 rounded-md border border-stone-200/80 bg-stone-50 px-1.5 py-0.5 text-[11px] font-medium text-stone-600 tabular-nums">
                  <span aria-hidden="true" className="tracking-tight text-amber-600">{'★'.repeat(stars)}{'☆'.repeat(3 - stars)}</span>
                  <span className="sr-only">{stars}/3 ★</span>
                </span>
              </div>
              {cell.isStageDeleted && (
                <span className="inline-block rounded-md border border-amber-200 bg-amber-50/80 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">
                  Ải đã ngừng phát hành
                </span>
              )}
              <p className="flex flex-wrap items-center gap-x-2 tabular-nums">
                <strong className="font-semibold text-stone-900">{formatScore10(cell.bestScore)} / 10 điểm</strong>
                <span aria-hidden="true" className="text-stone-300">·</span>
                <span>{cell.attempts} lượt thử</span>
                <span aria-hidden="true" className="text-stone-300">·</span>
                <span className={cell.cleared ? 'font-medium text-emerald-700' : 'text-stone-500'}>
                  {cell.cleared ? 'Đã vượt ải' : 'Chưa qua ải'}
                </span>
              </p>
              {cell.updatedAt && (
                <time className="block text-[11px] text-stone-400 tabular-nums" dateTime={cell.updatedAt}>
                  {formatClassroomTime(cell.updatedAt)}
                </time>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
