'use client';

import { useEffect, useRef, useState } from 'react';
import { getAvatarSpriteUrl } from '@/lib/constants';
import { frameCounts, getActorFrame } from '@/lib/platformer/sprite-cache';
import type { Pose } from '@/lib/platformer/types';
import { getActorImage, preloadWorldAssets } from '@/lib/platformer/world-assets';

export type CharacterEmoteKind = 'hop' | 'salute' | 'coronation';

export interface CharacterSpriteProps {
  avatarId: string;
  avatarUrl?: string;
  size: number;
  facing?: 1 | -1;
  phaseOffset?: number;
  animated?: boolean;
  emoteNonce?: number;
  emoteKind?: CharacterEmoteKind;
  shadowColor?: string;
  className?: string;
}

interface EmoteState {
  startMs: number;
  kind: CharacterEmoteKind;
}

const SALUTE_DURATION_MS = 920;
const HOP_DURATION_MS = 480;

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
  emoteNonce = 0,
  emoteKind = 'salute',
  shadowColor = 'rgba(8, 12, 22, 0.52)',
  className = '',
}: CharacterSpriteProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const emoteRef = useRef<EmoteState | null>(null);
  const lastEmoteNonceRef = useRef<number>(emoteNonce);
  const [canvasReady, setCanvasReady] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);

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

  // Extra vertical headroom above character so jump arcs never clip
  const jumpHeadroom = Math.ceil(size * 0.22);
  const canvasW = Math.ceil(size * 1.18);
  const canvasH = size + jumpHeadroom;

  useEffect(() => {
    preloadWorldAssets();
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

      const img = getActorImage(avatarId, false);
      if (!img) {
        if (animated && !document.hidden) {
          rafId = window.requestAnimationFrame(drawFrame);
        }
        return;
      }

      if (!readyFlag) {
        readyFlag = true;
        setCanvasReady(true);
      }

      let pose: Pose = 'idle';
      let yOffset = 0;
      let flash = false;

      if (animated && emoteRef.current) {
        const sampled = sampleEmote(
          emoteRef.current.kind,
          nowMs - emoteRef.current.startMs,
          size,
        );
        pose = sampled.pose;
        yOffset = sampled.yOffset;
        flash = sampled.flash;
        if (!sampled.active) {
          emoteRef.current = null;
        }
      }

      const idleFrame = animated
        ? Math.floor((nowMs / 1000) * 3.1 + phaseOffset * frameCounts.idle) %
          frameCounts.idle
        : 0;
      const frame = pose === 'idle' ? idleFrame : 0;
      const sprite = getActorFrame(img, pose, frame, flash);

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvasW, canvasH);
      ctx.imageSmoothingEnabled = false;

      const footY = canvasH - 3;
      const centerX = Math.round(canvasW / 2);

      // Grounded pixel oval shadow that subtly shrinks during jump arcs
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

      // Draw crisp integer-scaled sprite frame
      const targetH = Math.round(size * 0.94);
      const scale = targetH / img.naturalHeight;
      const pad = sprite ? Math.round(sprite.pad * scale) : 0;
      const drawW = Math.round(img.naturalWidth * scale) + 2 * pad;
      const drawH = targetH + 2 * pad;

      ctx.translate(centerX, footY + yOffset);
      if (facing < 0) {
        ctx.scale(-1, 1);
      }

      const left = -Math.round(drawW / 2);
      if (sprite) {
        ctx.drawImage(
          sprite.canvas,
          sprite.x,
          sprite.y,
          sprite.width,
          sprite.height,
          left,
          pad - drawH,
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
  }, [avatarId, size, canvasW, canvasH, facing, phaseOffset, animated, shadowColor]);

  const fallbackSrc =
    !fallbackFailed && /^knight-[1-6]$/.test(avatarId)
      ? `/world/actors/${avatarId}.png`
      : avatarUrl || getAvatarSpriteUrl(avatarId);

  return (
    <span
      className={`relative inline-flex shrink-0 items-end justify-center select-none ${className}`}
      style={{
        width: `${canvasW}px`,
        height: `${canvasH}px`,
        marginTop: `-${jumpHeadroom}px`,
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`pixel-art block h-full w-full transition-opacity duration-150 ${
          canvasReady ? 'opacity-100' : 'opacity-0'
        }`}
        style={{ width: `${canvasW}px`, height: `${canvasH}px` }}
      />
      {!canvasReady && (
        <img
          src={fallbackSrc}
          alt=""
          onError={() => setFallbackFailed(true)}
          className="pixel-art pointer-events-none absolute bottom-[3px] left-1/2 -translate-x-1/2 object-contain"
          style={{
            height: `${Math.round(size * 0.94)}px`,
            width: 'auto',
            transform: facing < 0 ? 'translateX(-50%) scaleX(-1)' : 'translateX(-50%)',
          }}
        />
      )}
    </span>
  );
}

