'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, Volume2, VolumeX } from 'lucide-react';
import { CharacterSprite } from '@/components/leaderboard/CharacterSprite';
import { preloadWorldAssets } from '@/lib/platformer';
import { stageTheme } from '@/lib/platformer/stage-world';
import type { PlayerProfile, StageSummary } from '@/types/kingdom';
import {
  normalizeLoadingFeedback,
  parseChapterHeading,
  resolveChapterTheme,
} from './chapter-entrance-meta';

export interface ChapterEntranceScreenProps {
  stage: StageSummary;
  player: Pick<PlayerProfile, 'avatarId' | 'avatarUrl' | 'displayName'>;
  /** True during the brief non-blocking visual dissolve right as gameplay starts. */
  exiting?: boolean;
  /** True when the error modal is displayed over the chapter backdrop instead of loading UI. */
  errorBackdropOnly?: boolean;
  muted?: boolean;
  loadingMessage?: string | null;
  /** Real determinate loading fraction (0..1) if available; omit for indeterminate animation. */
  progress?: number | null;
  reducedMotion?: boolean;
  onToggleSound?: () => void;
  onExitToMap: () => void;
}

/**
 * Full-screen Adventure Fantasy RPG chapter introduction replacing the gray popup loader.
 * Preserves real loading timing (zero artificial delay), supports reduced motion,
 * and transitions smoothly into gameplay once stage resources are ready.
 */
export function ChapterEntranceScreen({
  stage,
  player,
  exiting = false,
  errorBackdropOnly = false,
  muted = false,
  loadingMessage,
  progress = null,
  reducedMotion: reducedMotionProp,
  onToggleSound,
  onExitToMap,
}: ChapterEntranceScreenProps) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    Boolean(reducedMotionProp),
  );
  const [isCompactViewport, setIsCompactViewport] = useState(false);
  const [heroHopNonce, setHeroHopNonce] = useState(0);

  useEffect(() => {
    preloadWorldAssets();
  }, []);

  useEffect(() => {
    if (typeof reducedMotionProp === 'boolean') {
      setPrefersReducedMotion(reducedMotionProp);
      return;
    }
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const handleChange = (event: MediaQueryListEvent) =>
      setPrefersReducedMotion(event.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [reducedMotionProp]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateSize = () => setIsCompactViewport(window.innerWidth < 640);
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const reducedMotion = reducedMotionProp ?? prefersReducedMotion;
  const heading = parseChapterHeading(stage);
  const theme = resolveChapterTheme(stageTheme(stage));
  const feedbackText = normalizeLoadingFeedback(loadingMessage);

  const hasDeterminateProgress =
    typeof progress === 'number' && Number.isFinite(progress);
  const clampedPct = hasDeterminateProgress
    ? Math.max(0, Math.min(100, Math.round(progress * 100)))
    : null;

  const spriteSize = isCompactViewport ? 94 : 118;

  return (
    <section
      aria-label={`${heading.chapterBadge}: ${heading.mainTitle}`}
      aria-busy={!exiting && !errorBackdropOnly}
      style={{ backgroundColor: theme.skyBackdrop }}
      className={`fixed inset-0 z-40 overflow-hidden select-none ${
        reducedMotion
          ? exiting
            ? 'pointer-events-none opacity-0'
            : 'opacity-100'
          : `transition-all duration-300 ease-out ${
              exiting
                ? 'pointer-events-none scale-[1.015] opacity-0'
                : 'scale-100 opacity-100'
            }`
      }`}
    >
      {/* Layer 0: Bright 16-bit Adventure Fantasy Academy Environment */}
      <img
        src={theme.backdropSrc}
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        draggable={false}
        className="pixel-art pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_58%] sm:object-[50%_54%]"
      />

      {/* Layer 1: Clean biome-aware lighting & subtle lower/top edge legibility gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: theme.atmosphereOverlay }}
      />

      {!errorBackdropOnly && (
        <>
          {/* Minimized Top Bar: replaces full combat HUD while preserving safe exit & audio control */}
          <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between px-3 pt-3 sm:px-5 sm:pt-4">
            <button
              type="button"
              onClick={onExitToMap}
              className="pointer-events-auto inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[2px] border-2 border-[#183370] bg-[#FFFDF5]/95 px-3 py-1.5 font-heading text-xs font-extrabold text-[#162854] shadow-[0_2px_0_rgba(20,42,92,0.45)] transition-transform hover:-translate-y-0.5 active:translate-y-0 sm:text-sm"
            >
              <ArrowLeft size={16} strokeWidth={2.75} aria-hidden="true" />
              <span>Bản Đồ</span>
            </button>

            {onToggleSound && (
              <button
                type="button"
                onClick={onToggleSound}
                aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                className="pointer-events-auto grid h-10 w-10 cursor-pointer place-items-center rounded-[2px] border-2 border-[#183370] bg-[#FFFDF5]/95 text-[#162854] shadow-[0_2px_0_rgba(20,42,92,0.45)] transition-transform hover:-translate-y-0.5 active:translate-y-0"
              >
                {muted ? (
                  <VolumeX size={18} className="text-[#b91c1c]" aria-hidden="true" />
                ) : (
                  <Volume2 size={18} aria-hidden="true" />
                )}
              </button>
            )}
          </div>

          {/* Center Chapter Title + Grounded Warrior + Compact Pixel Loading Indicator */}
          <div className="relative z-10 flex h-full w-full flex-col items-center justify-between px-4 pt-16 pb-7 sm:pt-14 sm:pb-9 md:pt-16">
            {/* Upper-Center Chapter Title framed directly against open sky */}
            <header className="flex max-w-2xl flex-col items-center text-center">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <span
                  aria-hidden="true"
                  className="hidden h-[2px] w-8 sm:block sm:w-12"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${theme.accentBar})`,
                  }}
                />
                <span
                  style={{
                    backgroundColor: theme.badgeBg,
                    borderColor: theme.badgeBorder,
                    color: theme.badgeText,
                  }}
                  className="inline-flex items-center gap-2 rounded-[2px] border-2 px-3.5 py-1 font-heading text-xs font-extrabold tracking-[0.14em] uppercase shadow-[0_3px_0_rgba(14,27,60,0.45)] sm:text-sm"
                >
                  <span
                    aria-hidden="true"
                    className="inline-block size-1.5 rotate-45"
                    style={{ backgroundColor: theme.accentBar }}
                  />
                  <span>{heading.chapterBadge}</span>
                  <span
                    aria-hidden="true"
                    className="inline-block size-1.5 rotate-45"
                    style={{ backgroundColor: theme.accentBar }}
                  />
                </span>
                <span
                  aria-hidden="true"
                  className="hidden h-[2px] w-8 sm:block sm:w-12"
                  style={{
                    background: `linear-gradient(270deg, transparent, ${theme.accentBar})`,
                  }}
                />
              </div>

              <h1
                style={{
                  color: theme.titleColor,
                  textShadow: theme.titleShadow,
                }}
                className="mt-2.5 font-heading text-[32px] leading-[1.12] font-extrabold tracking-tight wrap-anywhere sm:mt-3 sm:text-[46px] lg:text-[54px]"
              >
                {heading.mainTitle}
              </h1>
            </header>

            {/* Foreground Courtyard: Warrior Sprite on cobblestone pathway + Pixel Loader */}
            <div className="flex w-full max-w-md flex-col items-center">
              <button
                type="button"
                onClick={() => {
                  if (!reducedMotion) setHeroHopNonce((n) => n + 1);
                }}
                aria-label={`Chiến binh ${player.displayName}`}
                className="group relative cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
              >
                <CharacterSprite
                  avatarId={player.avatarId}
                  avatarUrl={player.avatarUrl}
                  size={spriteSize}
                  facing={1}
                  poseMode={reducedMotion ? 'idle' : 'walk'}
                  animated={!reducedMotion}
                  emoteNonce={heroHopNonce}
                  emoteKind="hop"
                  shadowColor={theme.groundShadow}
                />
              </button>

              {player.displayName && (
                <p
                  className="mt-1 font-heading text-xs font-extrabold tracking-wide text-[#FFFDF7] sm:text-sm"
                  style={{
                    textShadow:
                      '-1px -1px 0 rgba(16, 30, 64, 0.92), 1px -1px 0 rgba(16, 30, 64, 0.92), -1px 1px 0 rgba(16, 30, 64, 0.92), 1px 1px 0 rgba(16, 30, 64, 0.92), 0 3px 6px rgba(10, 20, 44, 0.78)',
                  }}
                >
                  {player.displayName}
                </p>
              )}

              {/* Compact 16-bit Pixel-Art Progress Track */}
              <div
                role="progressbar"
                aria-label="Tiến trình vào chương học"
                aria-valuetext={feedbackText}
                aria-valuemin={hasDeterminateProgress ? 0 : undefined}
                aria-valuemax={hasDeterminateProgress ? 100 : undefined}
                aria-valuenow={clampedPct ?? undefined}
                style={{
                  backgroundColor: theme.progressTrackBg,
                  borderColor: theme.progressTrackBorder,
                }}
                className="relative mt-3 h-3.5 w-52 overflow-hidden rounded-[2px] border-2 p-[2px] shadow-[0_3px_0_rgba(11,22,46,0.65)] sm:w-64"
              >
                {hasDeterminateProgress && clampedPct !== null ? (
                  <div
                    className="h-full transition-[width] duration-200"
                    style={{
                      width: `${clampedPct}%`,
                      backgroundColor: theme.progressFill,
                    }}
                  />
                ) : (
                  <div className="relative h-full w-full overflow-hidden">
                    {/* Subtle stepped pixel grid markings */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 opacity-20"
                      style={{
                        backgroundImage:
                          'repeating-linear-gradient(90deg, transparent, transparent 10px, rgba(255,255,255,0.4) 10px, rgba(255,255,255,0.4) 12px)',
                      }}
                    />
                    {reducedMotion ? (
                      <div
                        className="h-full w-1/2 opacity-90"
                        style={{ backgroundColor: theme.progressFill }}
                      />
                    ) : (
                      <div
                        className="animate-chapter-loader h-full w-2/5"
                        style={{
                          backgroundColor: theme.progressFill,
                          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.65)',
                        }}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Small Contextual Game Feedback */}
              <p
                role="status"
                aria-live="polite"
                style={{
                  color: theme.feedbackText,
                  textShadow:
                    '-1px -1px 0 rgba(12, 22, 46, 0.9), 1px -1px 0 rgba(12, 22, 46, 0.9), -1px 1px 0 rgba(12, 22, 46, 0.9), 1px 1px 0 rgba(12, 22, 46, 0.9), 0 3px 8px rgba(8, 15, 34, 0.88)',
                }}
                className="mt-2 text-center text-xs font-bold tracking-wide sm:text-sm"
              >
                {feedbackText}
              </p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
