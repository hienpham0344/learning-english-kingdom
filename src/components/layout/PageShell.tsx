import type { ReactNode } from 'react';

export type PageShellVariant = 'kingdom' | 'hall' | 'admin';
export type PageShellMaxWidth = 'standard' | 'admin' | 'narrow' | 'full';

export interface PageShellProps {
  variant?: PageShellVariant;
  maxWidth?: PageShellMaxWidth;
  header?: ReactNode;
  toast?: ReactNode;
  mainClassName?: string;
  className?: string;
  children: ReactNode;
}

const SURFACES: Record<PageShellVariant, string> = {
  kingdom: 'kingdom-starfield',
  hall: 'rpg-tapestry-bg',
  admin: 'bg-[#161219] pixel-dither-backdrop',
};

const CONTAINER = 'mx-auto w-full px-3 py-4 sm:px-5 sm:py-6';
const WIDTHS: Record<PageShellMaxWidth, string> = {
  standard: `${CONTAINER} max-w-[var(--shell-max-w)]`,
  admin: `${CONTAINER} max-w-[var(--admin-max-w)]`,
  narrow: `${CONTAINER} max-w-3xl`,
  full: 'w-full',
};

export function PageShell({
  variant = 'kingdom',
  maxWidth = variant === 'admin' ? 'admin' : 'standard',
  header,
  toast,
  mainClassName = '',
  className = '',
  children,
}: PageShellProps) {
  return (
    <div className={`flex min-h-dvh flex-col text-[#fff8e7] ${SURFACES[variant]} ${className}`}>
      {header}
      <main className={`flex-1 ${WIDTHS[maxWidth]} ${mainClassName}`}>
        {children}
      </main>
      {toast && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed right-3 bottom-3 z-50 max-w-[calc(100vw-1.5rem)] sm:right-5 sm:bottom-5 [&>*]:pointer-events-auto"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
