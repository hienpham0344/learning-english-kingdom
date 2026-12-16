'use client';

import { useEffect, useRef, useState } from 'react';
import { getAvatarSpriteUrl } from '@/lib/constants';
import { frameCounts, getActorFrame } from '@/lib/platformer/sprite-cache';
import type { Pose } from '@/lib/platformer/types';
import { getActorImage, preloadWorldAssets } from '@/lib/platformer/world-assets';

export type CharacterEmoteKind = 'hop' | 'salute' | 'coronation';
export type CharacterPoseMode = 'idle' | 'walk';

export interface CharacterSpriteProps {
  avatarId: string;
  avatarUrl?: string;
  size: number;
  facing?: 1 | -1;
  phaseOffset?: number;
  animated?: boolean;
  poseMode?: CharacterPoseMode;
  emoteNonce?: number;
  emoteKind?: CharacterEmoteKind;
  shadowColor?: string;
  className?: string;
}

interface EmoteState {
  startMs: number;
  kind: CharacterEmoteKind;
}

interface SpriteAnchor {
  /** Horizontal stance center ratio (0..1) of the idle frame so weapons never shift boots off-center. */
  stanceCenterRatio: number;
  /** Vertical boot sole ratio (0..1) of the idle frame so feet rest directly on ground. */
  footBottomRatio: number;
}

const SALUTE_DURATION_MS = 920;
const HOP_DURATION_MS = 480;
const anchorCache = new WeakMap<HTMLImageElement, SpriteAnchor>();

const FALLBACK_STANCE_X: Record<string, number> = {
  'knight-1': 0.4,
  'knight-2': 0.46,
  'knight-3': 0.47,
  'knight-4': 0.47,
  'knight-5': 0.49,
  'knight-6': 0.45,
};

function measureSpriteAnchor(
  img: HTMLImageElement,
  sprite: NonNullable<ReturnType<typeof getActorFrame>>,
): SpriteAnchor {
  const cached = anchorCache.get(img);
  if (cached) return cached;

  const fallback: SpriteAnchor = { stanceCenterRatio: 0.5, footBottomRatio: 1 };
  const ctx = sprite.canvas.getContext('2d');
  if (!ctx?.getImageData || sprite.width < 1 || sprite.height < 1) {
    anchorCache.set(img, fallback);
    return fallback;
  }

  try {
    const { data } = ctx.getImageData(
      sprite.x,
      sprite.y,
      sprite.width,
      sprite.height,
    );

    let minY = sprite.height;
    let maxY = 0;
    for (let y = 0; y < sprite.height; y += 1) {
      for (let x = 0; x < sprite.width; x += 1) {
        if (data[(y * sprite.width + x) * 4 + 3] > 20) {
          if (y < minY) minY = y;
          if (y + 1 > maxY) maxY = y + 1;
        }
      }
    }

    if (maxY <= minY) {
      anchorCache.set(img, fallback);
      return fallback;
    }

    // Measure horizontal center of mass across the lower 24% (boots/stance),
    // excluding protruding swords/bows/staves higher up.
    const bandTop = Math.max(minY, Math.floor(maxY - (maxY - minY) * 0.24));
    let sumX = 0;
    let count = 0;
    for (let y = bandTop; y < maxY; y += 1) {
      for (let x = 0; x < sprite.width; x += 1) {
        if (data[(y * sprite.width + x) * 4 + 3] > 40) {
          sumX += x + 0.5;
          count += 1;
        }
      }
    }

    const stanceCenterRatio =
      count > 0 ? sumX / count / sprite.width : 0.5;
    const footBottomRatio = maxY / sprite.height;
    const anchor = { stanceCenterRatio, footBottomRatio };
    anchorCache.set(img, anchor);
    return anchor;
  } catch {
    anchorCache.set(img, fallback);
    return fallback;
  }
}

function sampleEmote(
  kind: CharacterEmoteKind,
  elapsedMs: number,
  size: number,
): { pose: Pose; yOffset: number; flash: boolean; active: boolean } {
  const duration = kind === 'hop' ? HOP_DURATION_MS : SALUTE_DURATION_MS;
  if (elapsedMs >= duration) {
    return { pose: 'idle', yOffset: 0, flash: false, active: false };
  }

  const scale = Math.max(0.55, size / 96);

  if (kind === 'hop') {
    const t = elapsedMs / HOP_DURATION_MS;
    if (t < 0.72) {
      const arc = Math.sin((t / 0.72) * Math.PI);
      const pose: Pose = t < 0.25 ? 'jump' : t < 0.5 ? 'apex' : 'fall';
      return {
        pose,
        yOffset: -Math.round(arc * 8 * scale),
        flash: false,
        active: true,
      };
    }
    return { pose: 'land', yOffset: 0, flash: false, active: true };
  }

  // Salute / Coronation sequence: crisp jump arc -> land -> heroic salute
  if (elapsedMs < 420) {
    const t = elapsedMs / 420;
    const arc = Math.sin(t * Math.PI);
    const pose: Pose = t < 0.3 ? 'jump' : t < 0.62 ? 'apex' : 'fall';
    const jumpPeak = kind === 'coronation' ? 14 : 11;
    return {
      pose,
      yOffset: -Math.round(arc * jumpPeak * scale),
      flash: kind === 'coronation' && elapsedMs > 120 && elapsedMs < 210,
      active: true,
    };
  }
  if (elapsedMs < 540) {
    return { pose: 'land', yOffset: 0, flash: false, active: true };
  }
  if (elapsedMs < 860) {
    return {
      pose: 'attack',
      yOffset: 0,
      flash: kind === 'coronation' && elapsedMs > 560 && elapsedMs < 640,
      active: true,
    };
  }
  return { pose: 'idle', yOffset: 0, flash: false, active: true };
}

export function CharacterSprite({
  avatarId,
  avatarUrl,
  size,
  facing = 1,
  phaseOffset = 0,
  animated = true,
  poseMode = 'idle',
  emoteNonce = 0,
  emoteKind = 'salute',
  shadowColor = 'rgba(8, 12, 22, 0.52)',
  className = '',
}: CharacterSpriteProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const emoteRef = useRef<EmoteState | null>(null);
  const lastEmoteNonceRef = useRef<number>(emoteNonce);
  const [readyAvatarId, setReadyAvatarId] = useState<string | null>(null);
  const [actorLoad, setActorLoad] = useState<{
    avatarId: string;
    image: HTMLImageElement | null;
  } | null>(null);
  const canvasReady = readyAvatarId === avatarId;
  const loadedActor = actorLoad?.avatarId === avatarId ? actorLoad.image : undefined;
  const fallbackFailed = loadedActor === null;

  // Trigger emote smoothly without resetting the continuous idle loop
  useEffect(() => {
    if (emoteNonce !== lastEmoteNonceRef.current) {
      lastEmoteNonceRef.current = emoteNonce;
      if (animated && emoteNonce > 0) {
        emoteRef.current = {
          startMs: typeof performance !== 'undefined' ? performance.now() : Date.now(),
          kind: emoteKind,
        };
      }
    }
  }, [emoteNonce, emoteKind, animated]);

  // Hit box stays compact around the warrior while canvas allows wide swords/staves without clipping
  const jumpHeadroom = Math.ceil(size * 0.22);
  const boxW = Math.ceil(size * 1.06);
  const canvasW = Math.ceil(size * 1.65);
  const canvasH = size + jumpHeadroom;

  useEffect(() => {
    preloadWorldAssets();
    // The shared cache returns null for both loading and failed images. Use the
    // visible actor PNG's load/error events instead of polling that cache.
    const img = getActorImage(avatarId, false) ?? loadedActor;
    if (!img) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, Math.max(1, Math.round(window.devicePixelRatio || 1)));
    canvas.width = canvasW * dpr;
    canvas.height = canvasH * dpr;

    let rafId = 0;
    let cancelled = false;
    let readyFlag = false;

    const drawFrame = (nowMs: number) => {
      if (cancelled) return;

      if (!readyFlag) {
        readyFlag = true;
        setReadyAvatarId(avatarId);
      }

      const basePose: Pose = poseMode === 'walk' && animated ? 'run' : 'idle';
      let pose: Pose = basePose;
      let yOffset = 0;
      let flash = false;

      if (animated && emoteRef.current) {
        const sampled = sampleEmote(
          emoteRef.current.kind,
          nowMs - emoteRef.current.startMs,
          size,
        );
        pose = sampled.pose === 'idle' ? basePose : sampled.pose;
        yOffset = sampled.yOffset;
        flash = sampled.flash;
        if (!sampled.active) {
          emoteRef.current = null;
        }
      }

      const loopFrameCount = frameCounts[basePose];
      const frameRate = basePose === 'run' ? 6.8 : 3.1;
      const loopFrame = animated
        ? Math.floor((nowMs / 1000) * frameRate + phaseOffset * loopFrameCount) %
          loopFrameCount
        : 0;
      const frame = pose === basePose ? loopFrame : 0;
      const sprite = getActorFrame(img, pose, frame, flash);
      const idleSprite = getActorFrame(img, 'idle', 0, false);
      const anchor = idleSprite
        ? measureSpriteAnchor(img, idleSprite)
        : { stanceCenterRatio: 0.5, footBottomRatio: 1 };

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvasW, canvasH);
      ctx.imageSmoothingEnabled = false;

      const footY = canvasH - 3;
      const centerX = Math.round(canvasW / 2);

      // Grounded pixel shadow anchored cleanly beneath boots
      const shadowScale = Math.max(0.58, 1 + yOffset / (size * 0.42));
      const shadowW = Math.round(size * 0.48 * shadowScale);
      const shadowH = Math.max(4, Math.round(size * 0.08 * shadowScale));
      ctx.fillStyle = shadowColor;
      ctx.fillRect(
        centerX - Math.round(shadowW / 2),
        footY - Math.round(shadowH / 2),
        shadowW,
        shadowH,
      );

      // Draw crisp integer-scaled sprite anchored at actual boot stance center & sole bottom
      const targetH = Math.round(size * 0.94);
      const scale = targetH / img.naturalHeight;
      const pad = sprite ? Math.round(sprite.pad * scale) : 0;
      const drawW = Math.round(img.naturalWidth * scale) + 2 * pad;
      const drawH = targetH + 2 * pad;

      ctx.translate(centerX, footY + yOffset);
      if (facing < 0) {
        ctx.scale(-1, 1);
      }

      const left = -Math.round(drawW * anchor.stanceCenterRatio);
      const top = -Math.round(drawH * anchor.footBottomRatio);
      if (sprite) {
        ctx.drawImage(
          sprite.canvas,
          sprite.x,
          sprite.y,
          sprite.width,
          sprite.height,
          left,
          top,
          drawW,
          drawH,
        );
      } else {
        ctx.drawImage(img, left, -drawH, drawW, drawH);
      }

      ctx.restore();

      if (animated && !document.hidden) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const handleVisibility = () => {
      if (cancelled) return;
      if (document.hidden) {
        window.cancelAnimationFrame(rafId);
      } else {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [avatarId, loadedActor, size, canvasW, canvasH, facing, phaseOffset, animated, poseMode, shadowColor]);

  const fallbackSrc =
    !fallbackFailed && /^knight-[1-6]$/.test(avatarId)
      ? `/world/actors/${avatarId}.png`
      : avatarUrl || getAvatarSpriteUrl(avatarId);
  const fallbackStance = FALLBACK_STANCE_X[avatarId] ?? 0.5;
  const fallbackShiftPct = -Math.round(fallbackStance * 100);

  return (
    <span
      className={`relative inline-flex shrink-0 items-end justify-center overflow-visible select-none ${className}`}
      style={{
        width: `${boxW}px`,
        height: `${canvasH}px`,
        marginTop: `-${jumpHeadroom}px`,
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`pixel-art pointer-events-none absolute bottom-0 left-1/2 block -translate-x-1/2 transition-opacity duration-150 ${
          canvasReady ? 'opacity-100' : 'opacity-0'
        }`}
        style={{ width: `${canvasW}px`, height: `${canvasH}px` }}
      />
      {!canvasReady && (
        <img
          src={fallbackSrc}
          alt=""
          onLoad={(event) => {
            if (!fallbackFailed) setActorLoad({ avatarId, image: event.currentTarget });
          }}
          onError={() => {
            if (!fallbackFailed) setActorLoad({ avatarId, image: null });
          }}
          className="pixel-art pointer-events-none absolute bottom-[3px] left-1/2 object-contain"
          style={{
            height: `${Math.round(size * 0.94)}px`,
            width: 'auto',
            transform:
              facing < 0
                ? `translateX(${fallbackShiftPct}%) scaleX(-1)`
                : `translateX(${fallbackShiftPct}%)`,
          }}
        />
      )}
    </span>
  );
}
