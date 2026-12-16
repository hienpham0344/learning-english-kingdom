'use client';

export interface KingdomEntranceSceneProps {
  reducedMotion?: boolean;
  entering?: boolean;
}

/**
 * Full-bleed twilight castle courtyard environment covering the playable scene
 * directly beneath the top navigation bar. Keeps the central castle gate and
 * cobblestone path visible without ungrounded floating light spots.
 */
export function KingdomEntranceScene({
  reducedMotion = false,
  entering = false,
}: KingdomEntranceSceneProps) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#141B2D] select-none transition-transform duration-500 ease-out ${
        entering && !reducedMotion ? 'scale-[1.04] brightness-105' : 'scale-100'
      }`}
    >
      {/* Original 16-bit pixel-art symmetrical castle courtyard */}
      <img
        src="/world/courtyard-gate-bg.jpg"
        alt=""
        fetchPriority="high"
        className="pixel-art absolute inset-0 h-full w-full object-cover object-[50%_70%] sm:object-[50%_bottom]"
      />

      {/* Restrained localized warm illumination framing the central archway & protagonist */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 34% 48% at 50% 58%, rgba(216, 182, 110, 0.14) 0%, rgba(121, 91, 157, 0.06) 46%, rgba(14, 20, 36, 0.24) 100%)',
        }}
      />

      {/* Subtle top twilight vignette so the centered heading blends with the night sky */}
      <div
        className="absolute inset-x-0 top-0 h-28"
        style={{
          background:
            'linear-gradient(180deg, rgba(14, 20, 36, 0.68) 0%, rgba(14, 20, 36, 0) 100%)',
        }}
      />

      {/* Restrained lower vignette for crisp readability of names & bottom controls */}
      <div
        className="absolute inset-x-0 bottom-0 h-44 sm:h-40"
        style={{
          background:
            'linear-gradient(180deg, rgba(14, 20, 36, 0) 0%, rgba(14, 20, 36, 0.58) 46%, rgba(14, 20, 36, 0.9) 100%)',
        }}
      />
    </div>
  );
}
