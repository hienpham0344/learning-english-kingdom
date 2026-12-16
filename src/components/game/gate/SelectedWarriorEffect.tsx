'use client';

export function SelectionChevron({ reducedMotion = false }: { reducedMotion?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none relative z-20 -mb-4 flex items-center justify-center select-none sm:-mb-5 ${
        reducedMotion ? '' : 'animate-hall-crown'
      }`}
    >
      <svg
        width="26"
        height="17"
        viewBox="0 0 18 12"
        shapeRendering="crispEdges"
        className="drop-shadow-[0_2px_6px_rgba(216,182,110,0.7)]"
      >
        <path d="M1 1h4v2h2v2h4V3h2V1h4v4h-2v2h-2v2h-2v2H7V9H5V7H3V5H1z" fill="#0D1322" />
        <path d="M2 2h3v2h2v2h4V4h2V2h3v2h-2v2h-2v2h-2v2H8V8H6V6H4V4H2z" fill="#D8B66E" />
        <path d="M3 2h2v1H3zM13 2h2v1h-2zM8 7h2v2H8z" fill="#F4EFE6" />
      </svg>
    </div>
  );
}

/**
 * Restrained ground-level magical seal & localized warm illumination anchored
 * directly onto the cobblestone floor beneath the selected protagonist.
 */
export function SelectedFloorSeal({
  reducedMotion = false,
}: {
  reducedMotion?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -bottom-2.5 left-1/2 -z-10 h-12 w-[158%] -translate-x-1/2 select-none"
    >
      {/* Localized warm antique-gold halo behind the selected hero */}
      <div
        className="pointer-events-none absolute -top-28 left-1/2 h-44 w-48 -translate-x-1/2 rounded-full"
        style={{
          background:
            'radial-gradient(ellipse 60% 64% at 50% 62%, rgba(236, 210, 151, 0.24) 0%, rgba(216, 182, 110, 0.1) 44%, rgba(20, 27, 45, 0) 76%)',
        }}
      />

      {/* Restrained floor illumination across cobblestones */}
      <div
        className={`h-full w-full rounded-full ${
          reducedMotion ? '' : 'animate-hall-torch'
        }`}
        style={{
          background:
            'radial-gradient(ellipse 66% 52% at 50% 56%, rgba(216, 182, 110, 0.34) 0%, rgba(121, 91, 157, 0.18) 46%, rgba(20, 27, 45, 0) 78%)',
        }}
      />

      {/* Perspective-flattened pixel arcane floor ring */}
      <svg
        viewBox="0 0 140 44"
        shapeRendering="crispEdges"
        className="absolute inset-0 h-full w-full opacity-90"
      >
        <ellipse
          cx="70"
          cy="24"
          rx="54"
          ry="13"
          fill="none"
          stroke="#D8B66E"
          strokeWidth="2"
          strokeDasharray="6 4"
        />
        <ellipse
          cx="70"
          cy="24"
          rx="40"
          ry="9"
          fill="rgba(121, 91, 157, 0.18)"
          stroke="#ECD297"
          strokeWidth="1"
          opacity="0.78"
        />
        <rect x="68" y="9" width="4" height="3" fill="#ECD297" />
        <rect x="68" y="36" width="4" height="3" fill="#ECD297" />
        <rect x="13" y="22" width="4" height="3" fill="#D8B66E" />
        <rect x="123" y="22" width="4" height="3" fill="#D8B66E" />
      </svg>

      {/* Crisp contact shadow directly under the boots */}
      <div
        className="absolute top-1/2 left-1/2 h-3.5 w-[46%] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(6, 10, 20, 0.9) 0%, rgba(6, 10, 20, 0.48) 58%, transparent 82%)',
        }}
      />
    </div>
  );
}
