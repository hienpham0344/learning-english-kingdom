import { PixelCoinPip } from '@/components/leaderboard/RankInsignia';
import { formatScoreVi, ROYAL_HALL_COLORS } from '@/components/leaderboard/royal-hall-tokens';

export interface ScoreDisplayProps {
  score: number;
  tone?: 'gold' | 'silver' | 'bronze' | 'default';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showCoin?: boolean;
  className?: string;
}

const TONE_COLORS: Record<NonNullable<ScoreDisplayProps['tone']>, string> = {
  gold: ROYAL_HALL_COLORS.antiqueGoldBright,
  silver: ROYAL_HALL_COLORS.silverBright,
  bronze: ROYAL_HALL_COLORS.bronzeBright,
  default: ROYAL_HALL_COLORS.textPrimary,
};

const SIZE_CLASSES: Record<NonNullable<ScoreDisplayProps['size']>, string> = {
  sm: 'text-xl',
  md: 'text-2xl',
  lg: 'text-[28px] sm:text-[30px]',
  xl: 'text-[30px] sm:text-[32px]',
};

export function ScoreDisplay({
  score,
  tone = 'default',
  size = 'md',
  showCoin = false,
  className = '',
}: ScoreDisplayProps) {
  return (
    <span
      className={`inline-flex items-baseline gap-1.5 font-pixel leading-none tracking-wide tabular-nums ${SIZE_CLASSES[size]} ${className}`}
      style={{ color: TONE_COLORS[tone] }}
    >
      {showCoin && (
        <PixelCoinPip size={size === 'xl' || size === 'lg' ? 16 : 13} className="self-center" />
      )}
      <span>{formatScoreVi(score)}</span>
      <span className="text-[0.55em] font-sans font-bold opacity-75">/10</span>
      <span className="sr-only"> điểm trên 10</span>
    </span>
  );
}

