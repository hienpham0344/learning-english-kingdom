'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, GraduationCap, Menu, QrCode, X } from 'lucide-react';
import { playClick } from '@/lib/audio/sound-8bit';
import { LiveUpdateStatus } from '@/components/leaderboard/LiveUpdateStatus';
import { PixelCrownEmblem } from '@/components/leaderboard/RankInsignia';

export interface GameNavigationHUDProps {
  sessionName: string;
  isLoading: boolean;
  autoUpdateEnabled: boolean;
  isRefreshing: boolean;
  pollError: string | null;
  lastFetchedTime: string;
  onOpenQr: () => void;
  onGoKingdom: () => void;
  onGoTeacher: () => void;
  onToggleAutoUpdate: () => void;
  onManualRefresh: () => void;
}

/**
 * Compact metallic/stone RPG top HUD for Bảng Vàng Hoàng Gia.
 * Preserves all 6 core navigation & live-status controls with restrained hierarchy.
 */
export function GameNavigationHUD({
  sessionName,
  isLoading,
  autoUpdateEnabled,
  isRefreshing,
  pollError,
  lastFetchedTime,
  onOpenQr,
  onGoKingdom,
  onGoTeacher,
  onToggleAutoUpdate,
  onManualRefresh,
}: GameNavigationHUDProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function handleOutside(event: Event) {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        toggleRef.current?.focus();
      }
    }

    function handleResize() {
      if (window.innerWidth >= 768) {
        setMenuOpen(false);
      }
    }

    document.addEventListener('pointerdown', handleOutside, true);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResize);
    };
  }, [menuOpen]);

  return (
    <header className="royal-hud-bar sticky top-0 z-40 w-full">
      <div className="mx-auto flex min-h-[3.375rem] w-full max-w-[72rem] items-center justify-between gap-2 px-3 sm:px-5">
        {/* Left: Emblem + Title + Session Context */}
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
          <div className="flex shrink-0 items-center justify-center rounded-[2px] border border-[#C5A36A]/40 bg-[#252F45] p-1.5">
            <PixelCrownEmblem size={18} />
          </div>
          <div className="min-w-0">
            <h1 className="truncate font-heading text-sm leading-tight font-bold tracking-wide text-[#F1ECE2] sm:text-base">
              Bảng Vàng Hoàng Gia
            </h1>
            <p
              className="truncate text-xs leading-tight text-[#A0ACC2]"
              title={sessionName}
            >
              Ca học: <span className="text-[#D4DFEE]">{isLoading ? 'Đang tải…' : sessionName}</span>
            </p>
          </div>
        </div>

        {/* Right: Primary QR + Compact Live Status + Restrained Secondary Navigation */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden lg:block">
            <LiveUpdateStatus
              autoUpdateEnabled={autoUpdateEnabled}
              isRefreshing={isRefreshing}
              pollError={pollError}
              lastFetchedTime={lastFetchedTime}
              onToggleAutoUpdate={onToggleAutoUpdate}
              onManualRefresh={onManualRefresh}
            />
          </div>

          <button
            type="button"
            onClick={() => {
              playClick();
              onOpenQr();
            }}
            aria-haspopup="dialog"
            title="Mã QR Lớp"
            className="royal-hud-btn-gold inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[2px] px-3 font-heading text-xs font-bold tracking-wide"
          >
            <QrCode className="size-4 shrink-0" aria-hidden="true" />
            <span className="hidden min-[420px]:inline">Mã QR Lớp</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playClick();
              onGoKingdom();
            }}
            title="Về Vương Quốc"
            className="royal-hud-btn hidden h-9 cursor-pointer items-center gap-1.5 rounded-[2px] px-2.5 font-heading text-xs font-semibold text-[#F1ECE2] md:inline-flex"
          >
            <ArrowLeft className="size-4 shrink-0 text-[#ABB8CC]" aria-hidden="true" />
            <span>Về Vương Quốc</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playClick();
              onGoTeacher();
            }}
            title="Cổng Giáo Viên"
            className="royal-hud-btn hidden h-9 cursor-pointer items-center gap-1.5 rounded-[2px] px-2.5 font-heading text-xs font-semibold text-[#A0ACC2] hover:text-[#F1ECE2] md:inline-flex"
          >
            <GraduationCap className="size-4 shrink-0 text-[#ABB8CC]" aria-hidden="true" />
            <span className="hidden xl:inline">Cổng Giáo Viên</span>
          </button>

          {/* Compact Mobile / Tablet Menu for secondary actions & live status */}
          <div ref={menuRef} className="relative lg:hidden">
            <button
              ref={toggleRef}
              type="button"
              onClick={() => {
                playClick();
                setMenuOpen((prev) => !prev);
              }}
              aria-expanded={menuOpen}
              aria-controls={menuId}
              aria-label="Menu điều hướng"
              className="royal-hud-btn inline-flex size-9 cursor-pointer items-center justify-center rounded-[2px] text-[#F1ECE2]"
            >
              {menuOpen ? (
                <X className="size-4" aria-hidden="true" />
              ) : (
                <Menu className="size-4" aria-hidden="true" />
              )}
            </button>

            {menuOpen && (
              <div
                id={menuId}
                className="absolute top-[calc(100%+0.5rem)] right-0 z-50 w-[min(17.5rem,calc(100vw-1.5rem))] rounded-[2px] border border-[#303B52] bg-[#1B243A] p-3 shadow-[0_12px_28px_rgba(6,10,20,0.65)]"
              >
                <div className="mb-2.5 border-b border-[#303B52]/70 pb-2 text-xs text-[#A0ACC2]">
                  Ca học: <span className="font-semibold text-[#F1ECE2]">{sessionName}</span>
                </div>
                <div className="flex flex-col gap-2">
                  <LiveUpdateStatus
                    compact
                    autoUpdateEnabled={autoUpdateEnabled}
                    isRefreshing={isRefreshing}
                    pollError={pollError}
                    lastFetchedTime={lastFetchedTime}
                    onToggleAutoUpdate={onToggleAutoUpdate}
                    onManualRefresh={onManualRefresh}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setMenuOpen(false);
                      onGoKingdom();
                    }}
                    className="royal-hud-btn inline-flex h-10 w-full cursor-pointer items-center gap-2 rounded-[2px] px-3 font-heading text-xs font-semibold md:hidden"
                  >
                    <ArrowLeft className="size-4 text-[#ABB8CC]" aria-hidden="true" />
                    Về Vương Quốc
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setMenuOpen(false);
                      onGoTeacher();
                    }}
                    className="royal-hud-btn inline-flex h-10 w-full cursor-pointer items-center gap-2 rounded-[2px] px-3 font-heading text-xs font-semibold"
                  >
                    <GraduationCap className="size-4 text-[#ABB8CC]" aria-hidden="true" />
                    Cổng Giáo Viên
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

