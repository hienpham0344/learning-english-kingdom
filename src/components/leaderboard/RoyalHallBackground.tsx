'use client';

export interface RoyalHallBackgroundProps {
  /** Illuminates the center throne beam only when #1 has earned > 0 points. */
  hasCrownedLeader?: boolean;
  /** Subtle coronation radiance when a new player claims #1. */
  isCoronation?: boolean;
  /** Reduced-motion flag to keep banners still. */
  reducedMotion?: boolean;
}

/**
 * Handcrafted 2D pixel-art Royal Hall architectural backdrop.
 * Built with crisp pixel-stepped SVG layers (background arches, midground pillars
 * & royal banners, center ceremonial throne alcove, perspective stone floor).
 */
export function RoyalHallBackground({
  hasCrownedLeader = false,
  isCoronation = false,
  reducedMotion = false,
}: RoyalHallBackgroundProps) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Layer 1: Midnight-blue atmospheric depth gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, #0E1424 0%, #141B2D 48%, #182138 78%, #111829 100%)',
        }}
      />

      {/* Layer 2: Restrained warm ceremonial spotlight behind #1 (only when #1 scored > 0) */}
      {hasCrownedLeader && (
        <div
          className={`absolute top-0 left-1/2 h-full w-[min(30rem,68vw)] -translate-x-1/2 ${
            isCoronation && !reducedMotion ? 'animate-hall-coronation-aura' : ''
          }`}
          style={{
            background:
              'radial-gradient(ellipse 46% 52% at 50% 30%, rgba(228, 201, 146, 0.22) 0%, rgba(197, 163, 106, 0.13) 34%, rgba(121, 91, 157, 0.06) 56%, rgba(20, 27, 45, 0) 78%)',
          }}
        />
      )}

      {/* Layer 3: Crisp pixel-art castle architecture, pillars, banners, throne alcove, stone floor */}
      <svg
        viewBox="0 0 640 260"
        preserveAspectRatio="xMidYMax slice"
        shapeRendering="crispEdges"
        className="absolute inset-0 h-full w-full"
      >
        {/* Distant arched hall wall & masonry bands */}
        <rect x="0" y="0" width="640" height="202" fill="#141B2D" />
        <rect x="0" y="24" width="640" height="4" fill="#192238" />
        <rect x="0" y="64" width="640" height="2" fill="#182036" />
        <rect x="0" y="108" width="640" height="2" fill="#182036" />
        <rect x="0" y="154" width="640" height="2" fill="#1A243C" />

        {/* Subtle arched clerestory windows (left & right symmetrical bays) */}
        {[82, 178, 422, 518].map((wx) => (
          <g key={wx}>
            {/* Stone arch surround */}
            <rect x={wx - 4} y="32" width="44" height="118" fill="#1C263E" />
            <rect x={wx} y="24" width="36" height="8" fill="#1C263E" />
            <rect x={wx + 6} y="18" width="24" height="6" fill="#1C263E" />
            {/* Window recess */}
            <rect x={wx + 2} y="36" width="32" height="108" fill="#0E1424" />
            <rect x={wx + 6} y="28" width="24" height="8" fill="#0E1424" />
            <rect x={wx + 12} y="24" width="12" height="4" fill="#0E1424" />
            {/* Muted stained-glass vertical mullions */}
            <rect x={wx + 16} y="28" width="4" height="116" fill="#1B253D" />
            <rect x={wx + 2} y="76" width="32" height="3" fill="#1B253D" />
            <rect x={wx + 2} y="114" width="32" height="3" fill="#1B253D" />
            {/* Faint moonlight glass tint */}
            <rect x={wx + 6} y="38" width="8" height="34" fill="#18233C" />
            <rect x={wx + 22} y="38" width="8" height="34" fill="#18233C" />
          </g>
        ))}

        {/* Center Ceremonial Arch & Throne Alcove (behind #1) */}
        <g>
          {/* Outer royal arch frame */}
          <rect x="242" y="16" width="156" height="186" fill="#1D2740" />
          <rect x="252" y="8" width="136" height="10" fill="#1D2740" />
          <rect x="268" y="2" width="104" height="8" fill="#232E4B" />
          {/* Inner recessed velvet-midnight alcove */}
          <rect x="256" y="24" width="128" height="178" fill="#101728" />
          <rect x="266" y="16" width="108" height="10" fill="#101728" />
          {/* Subtle antique-gold arch trim */}
          <rect
            x="254"
            y="24"
            width="2"
            height="176"
            fill={hasCrownedLeader ? '#846637' : '#2C3752'}
          />
          <rect
            x="384"
            y="24"
            width="2"
            height="176"
            fill={hasCrownedLeader ? '#846637' : '#2C3752'}
          />
          <rect
            x="266"
            y="14"
            width="108"
            height="2"
            fill={hasCrownedLeader ? '#C5A36A' : '#303B52'}
          />

          {/* Ceremonial Royal Throne silhouette behind Champion */}
          <rect x="284" y="64" width="72" height="128" fill="#1E2740" />
          <rect x="292" y="54" width="56" height="12" fill="#252F45" />
          <rect x="304" y="44" width="32" height="12" fill="#2C3854" />
          {/* Throne crest */}
          <rect
            x="314"
            y="36"
            width="12"
            height="8"
            fill={hasCrownedLeader ? '#C5A36A' : '#4C5873'}
          />
          <rect
            x="318"
            y="32"
            width="4"
            height="4"
            fill={hasCrownedLeader ? '#E4C992' : '#6B7A94'}
          />
          {/* Royal purple throne tapestry back */}
          <rect x="294" y="70" width="52" height="114" fill="#3B2B54" />
          <rect x="298" y="74" width="44" height="106" fill="#4C366C" />
          {/* Gold vertical filigree inside throne back */}
          <rect
            x="319"
            y="78"
            width="2"
            height="92"
            fill={hasCrownedLeader ? '#C5A36A' : '#655186'}
          />
          <rect
            x="306"
            y="96"
            width="28"
            height="2"
            fill={hasCrownedLeader ? '#C5A36A' : '#655186'}
          />
          {/* Throne armrests */}
          <rect x="276" y="128" width="12" height="64" fill="#252F45" />
          <rect x="352" y="128" width="12" height="64" fill="#252F45" />
          <rect x="274" y="124" width="16" height="6" fill="#35425E" />
          <rect x="350" y="124" width="16" height="6" fill="#35425E" />
        </g>

        {/* Tall Carved Stone Pillars (4 structural columns) */}
        {[26, 214, 398, 586].map((px) => (
          <g key={px}>
            {/* Pillar shaft */}
            <rect x={px} y="0" width="28" height="202" fill="#1F2942" />
            <rect x={px + 2} y="0" width="6" height="202" fill="#293552" />
            <rect x={px + 22} y="0" width="6" height="202" fill="#151D31" />
            {/* Capital */}
            <rect x={px - 6} y="16" width="40" height="8" fill="#2B3754" />
            <rect x={px - 4} y="24" width="36" height="5" fill="#1A2236" />
            {/* Base plinth */}
            <rect x={px - 4} y="186" width="36" height="16" fill="#28334E" />
            <rect x={px - 4} y="186" width="36" height="2" fill="#3A4766" />
          </g>
        ))}

        {/* Hanging Royal Purple Banners with Antique Gold Trim */}
        {[
          { x: 132, delay: '0s' },
          { x: 478, delay: '-2.6s' },
        ].map((banner) => (
          <g
            key={banner.x}
            className={reducedMotion ? undefined : 'animate-hall-banner'}
            style={reducedMotion ? undefined : { animationDelay: banner.delay }}
          >
            {/* Banner rod */}
            <rect x={banner.x - 4} y="26" width="38" height="4" fill="#846637" />
            <rect x={banner.x - 6} y="25" width="4" height="6" fill="#C5A36A" />
            <rect x={banner.x + 32} y="25" width="4" height="6" fill="#C5A36A" />
            {/* Banner cloth */}
            <rect x={banner.x} y="30" width="30" height="92" fill="#5D4480" />
            <rect x={banner.x + 4} y="30" width="22" height="88" fill="#795B9D" />
            {/* Pointed swallowtail bottom */}
            <rect x={banner.x + 4} y="122" width="22" height="6" fill="#5D4480" />
            <rect x={banner.x + 8} y="128" width="14" height="6" fill="#5D4480" />
            <rect x={banner.x + 12} y="134" width="6" height="4" fill="#C5A36A" />
            {/* Antique gold border trim */}
            <rect x={banner.x + 2} y="30" width="2" height="90" fill="#C5A36A" />
            <rect x={banner.x + 26} y="30" width="2" height="90" fill="#C5A36A" />
            {/* Minimal royal diamond crest */}
            <rect x={banner.x + 13} y="60" width="4" height="16" fill="#C5A36A" />
            <rect x={banner.x + 9} y="64" width="12" height="8" fill="#C5A36A" />
            <rect x={banner.x + 13} y="66" width="4" height="4" fill="#E4C992" />
          </g>
        ))}

        {/* Wall Torch Sconces (subtle warm candle points, never harsh neon) */}
        {[225, 409].map((tx) => (
          <g key={tx}>
            <rect x={tx} y="82" width="6" height="14" fill="#303B52" />
            <rect x={tx - 2} y="78" width="10" height="4" fill="#846637" />
            <rect x={tx + 1} y="72" width="4" height="6" fill="#C5A36A" />
            <rect x={tx + 2} y="70" width="2" height="4" fill="#E4C992" />
          </g>
        ))}

        {/* Perspective Stone Hall Floor */}
        <rect x="0" y="202" width="640" height="58" fill="#182136" />
        <rect x="0" y="202" width="640" height="2" fill="#2A3652" />
        <rect x="0" y="218" width="640" height="2" fill="#12192B" />
        <rect x="0" y="236" width="640" height="2" fill="#12192B" />

        {/* Subtle flagstone perspective joints */}
        {[64, 148, 232, 320, 408, 492, 576].map((fx) => {
          const offset = Math.round((fx - 320) * 0.16);
          return (
            <path
              key={fx}
              d={`M${fx} 204 L${fx + offset} 260`}
              stroke="#111728"
              strokeWidth="2"
            />
          );
        })}

        {/* Royal runner carpet leading to center dais */}
        <polygon points="274,202 366,202 394,260 246,260" fill="#3A2954" />
        <polygon points="280,202 360,202 384,260 256,260" fill="#4B3669" />
        <polygon
          points="277,202 280,202 256,260 252,260"
          fill={hasCrownedLeader ? '#C5A36A' : '#6A568C'}
        />
        <polygon
          points="360,202 363,202 388,260 384,260"
          fill={hasCrownedLeader ? '#C5A36A' : '#6A568C'}
        />
      </svg>

      {/* Soft architectural dimming scrim around lower podium & nameplates for crisp contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(14, 20, 36, 0.08) 0%, rgba(14, 20, 36, 0.18) 46%, rgba(13, 19, 34, 0.68) 76%, rgba(14, 20, 36, 0.94) 100%)',
        }}
      />
    </div>
  );
}

