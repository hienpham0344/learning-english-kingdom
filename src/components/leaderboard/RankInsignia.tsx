import type { RoyalRankId } from '@/types/kingdom';
import { RANK_VISUAL_TOKENS } from '@/components/leaderboard/royal-hall-tokens';

export interface RankInsigniaProps {
  rankId: RoyalRankId;
  size?: number;
  className?: string;
}

/**
 * Crisp 16x16 handcrafted pixel-art RPG insignias for each of the 6 royal ranks.
 */
export function RankInsignia({ rankId, size = 16, className = '' }: RankInsigniaProps) {
  const token = RANK_VISUAL_TOKENS[rankId];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {rankId === 'king' && (
        <>
          <path d="M2 12h12v2H2z" fill="#846637" />
          <path d="M2 6h2v2h2V4h4v4h2V6h2v6H2z" fill="#C5A36A" />
          <path d="M7 2h2v2H7zM2 5h2v1H2zM12 5h2v1h-2z" fill="#E4C992" />
          <path d="M7 8h2v2H7z" fill="#795B9D" />
          <path d="M4 9h1v1H4zM11 9h1v1h-1z" fill="#F1ECE2" />
        </>
      )}

      {rankId === 'prime_minister' && (
        <>
          <path d="M4 2h8v12H4z" fill="#795B9D" />
          <path d="M3 2h10v2H3zM3 12h10v2H3z" fill="#C5A36A" />
          <path d="M5 5h6v1H5zM5 7h6v1H5zM5 9h4v1H5z" fill="#F1ECE2" />
          <path d="M10 9h1v2h-1z" fill="#E4C992" />
        </>
      )}

      {rankId === 'general' && (
        <>
          <path d="M3 2h2v2H3zM5 4h2v2H5zM7 6h2v2H7zM9 8h2v2H9z" fill="#ABB8CC" />
          <path d="M11 2h2v2h-2zM9 4h2v2H9zM5 8h2v2H5z" fill="#D4DFEE" />
          <path d="M3 10h4v2H3zM9 10h4v2H9z" fill="#A67752" />
          <path d="M2 12h2v2H2zM12 12h2v2h-2z" fill="#C5A36A" />
        </>
      )}

      {rankId === 'knight' && (
        <>
          <path d="M3 2h10v6H3zM4 8h8v3H4zM6 11h4v2H6zM7 13h2v1H7z" fill="#6B7A94" />
          <path d="M4 3h8v5H4zM5 8h6v2H5zM7 10h2v2H7z" fill="#ABB8CC" />
          <path d="M7 4h2v6H7zM5 6h6v1H5z" fill="#F1ECE2" />
        </>
      )}

      {rankId === 'scholar' && (
        <>
          <path d="M2 3h12v10H2z" fill="#3B6E60" />
          <path d="M3 4h4v8H3zM9 4h4v8H9z" fill="#F1ECE2" />
          <path d="M7 4h2v8H7z" fill="#5FA692" />
          <path d="M4 6h2v1H4zM4 8h2v1H4zM10 6h2v1h-2zM10 8h2v1h-2z" fill="#6B7A94" />
        </>
      )}

      {rankId === 'citizen' && (
        <>
          <path d="M7 6h2v7H7z" fill="#6B7A94" />
          <path d="M5 13h6v1H5z" fill={token.accent} />
          <path d="M4 4h3v3H4zM9 3h3v3H9z" fill="#9CD3C2" />
          <path d="M5 5h1v1H5zM10 4h1v1h-1z" fill="#F1ECE2" />
        </>
      )}
    </svg>
  );
}

export function PixelCrownEmblem({
  size = 28,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={Math.round(size * 0.72)}
      viewBox="0 0 22 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* Dark pixel contour */}
      <path
        d="M1 4h3v2h2V3h3V1h4v2h3v3h2V4h3v11H1z"
        fill="#0D1322"
      />
      {/* Antique gold body */}
      <path
        d="M2 6h2v3h3V5h3V2h2v3h3v4h3V6h2v7H2z"
        fill="#C5A36A"
      />
      {/* Top highlight */}
      <path
        d="M10 2h2v2h-2zM2 5h2v2H2zM18 5h2v2h-2zM7 5h2v2H7zM13 5h2v2h-2z"
        fill="#E4C992"
      />
      {/* Base band */}
      <path d="M2 12h18v2H2z" fill="#846637" />
      <path d="M3 12h16v1H3z" fill="#C5A36A" />
      {/* Royal purple center gem & silver side studs */}
      <path d="M10 8h2v3h-2z" fill="#795B9D" />
      <path d="M10 8h1v1h-1z" fill="#C7B2E3" />
      <path d="M5 10h2v1H5zM15 10h2v1h-2z" fill="#F1ECE2" />
    </svg>
  );
}

export function PixelCoinPip({ size = 14, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d="M4 1h4v1h2v2h1v4h-1v2H8v1H4v-1H2V8H1V4h1V2h2z" fill="#0D1322" />
      <path d="M4 2h4v1h1v1h1v4H9v1H8v1H4V9H3V8H2V4h1V3h1z" fill="#C5A36A" />
      <path d="M4 3h3v1H4zM3 4h1v3H3z" fill="#E4C992" />
      <path d="M5 4h2v4H5z" fill="#846637" />
      <path d="M5 4h1v3H5z" fill="#F1ECE2" />
    </svg>
  );
}

