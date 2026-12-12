'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  DEFAULT_NPC_GREETING,
  DEFAULT_NPC_NAME,
  NPC_TEACHER_SPRITE,
  getAvatarSpriteUrl,
  getMonsterSpriteUrl,
} from '@/lib/constants';
import { playClick } from '@/lib/sound-8bit';
import type {
  LeaderboardEntry,
  LeaderboardResponse,
  PlayerProfile,
  StageSummary,
} from '@/types/kingdom';
import {
  PixelButton,
  PixelFrame,
  PixelStars,
  RoyalRankBadge,
} from '@/components/pixel/PixelFrame';
import { NpcSpeechBox } from '@/components/npc/TeacherNpcDialog';

interface KingdomMapProps {
  player: PlayerProfile;
  stages: StageSummary[];
  sessionName: string;
  npcName?: string;
  npcGreeting?: string;
  npcAvatarUrl?: string;
  onSelectStage: (stage: StageSummary) => void;
  onOpenRules: () => void;
}

function getNextRankHint(player: PlayerProfile): string {
  if (player.rank.id === 'king') {
    return '👑 Em đang trị vì ngôi QUỐC VƯƠNG! Hãy phá thêm kỷ lục các ải để giữ vững ngai vàng nhé!';
  }
  if (player.rank.id === 'prime_minister') {
    return '📜 Em đang giữ tước TỂ TƯỚNG (Top 2–3)! Chỉ còn một bước nữa là chạm tới ngôi Quốc Vương!';
  }
  if (player.rank.id === 'general') {
    return '⚔️ Em đang là ĐẠI TƯỚNG QUÂN (Top 4–6)! Bứt phá điểm kỷ lục để tiến vào Top 3 Tể Tướng nhé!';
  }
  if (player.totalScore < 400) {
    const needed = 400 - player.totalScore;
    return `🌱 Ghi thêm ${needed.toLocaleString('vi-VN')} điểm để thăng tước 📖 Học Giả Tập Sự (hoặc lọt Top 6 để phong Đại Tướng Quân / Quốc Vương)!`;
  }
  if (player.totalScore < 1200) {
    const needed = 1200 - player.totalScore;
    return `📖 Ghi thêm ${needed.toLocaleString('vi-VN')} điểm để thăng tước 🛡️ Hiệp Sĩ Hoàng Gia (hoặc đua vào Top 6 Bảng Phong Thần)!`;
  }
  return '🛡️ Em đã đạt chuẩn Hiệp Sĩ Hoàng Gia! Hãy phá kỷ lục để đua vào Top 6 Đại Tướng Quân, Tể Tướng & Quốc Vương!';
}

export function KingdomMap({
  player,
  stages,
  sessionName,
  npcName = DEFAULT_NPC_NAME,
  npcGreeting = DEFAULT_NPC_GREETING,
  npcAvatarUrl = NPC_TEACHER_SPRITE,
  onSelectStage,
  onOpenRules,
}: KingdomMapProps) {
  const [topEntries, setTopEntries] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);

  const fetchQuickLeaderboard = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch('/api/leaderboard', {
        cache: 'no-store',
        signal,
      });
      if (!res.ok) return;
      const data = (await res.json()) as LeaderboardResponse;
      if (Array.isArray(data.entries)) {
        setTopEntries(data.entries);
      }
    } catch {
      // Ignore abort / transient polling errors
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchQuickLeaderboard(controller.signal);

    const timer = window.setInterval(() => {
      fetchQuickLeaderboard(controller.signal);
    }, 4000);

    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [fetchQuickLeaderboard]);

  const publishedStages = stages.filter((s) => s.isPublished !== false);
  const totalStars = publishedStages.reduce((acc, s) => acc + (s.stars || 0), 0);
  const maxPossibleStars = publishedStages.length * 3;
  const clearedCount = publishedStages.filter((s) => s.cleared).length;

  const topFive = topEntries.slice(0, 5);
  const myLeaderboardEntry = topEntries.find((e) => e.playerId === player.id);

  return (
    <section className="mx-auto w-full max-w-7xl px-3 py-6 sm:px-5 sm:py-8">
      {/* Top Welcome & Knight Progress Banner */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <NpcSpeechBox
            npcName={npcName}
            npcSpriteUrl={npcAvatarUrl}
            badgeText="Dẫn Đường"
          >
            <p>{npcGreeting}</p>
            <p className="mt-2 text-base font-bold text-amber-300">
              {getNextRankHint(player)}
            </p>
          </NpcSpeechBox>
        </div>

        <PixelFrame
          variant="royal"
          className="flex flex-col justify-between p-4 sm:p-5 lg:col-span-5"
        >
          <div className="flex items-center gap-3.5">
            <img
              src={player.avatarUrl || getAvatarSpriteUrl(player.avatarId)}
              alt={player.displayName}
              className="pixel-art h-16 w-16 shrink-0 rounded-xl border-3 border-amber-300 bg-[#0b1022] object-contain p-1"
            />
            <div className="min-w-0 flex-1">
              <p className="font-pixel text-base tracking-wider text-indigo-300 uppercase">
                Hồ Sơ Hiệp Sĩ
              </p>
              <h2 className="truncate text-xl font-extrabold text-white">
                {player.displayName}
              </h2>
              <div className="mt-1">
                <RoyalRankBadge
                  rank={myLeaderboardEntry?.rank ?? player.rank}
                  position={myLeaderboardEntry?.position ?? player.position}
                  size="sm"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-indigo-400/30 bg-[#0c1226] p-3 text-center">
            <div>
              <p className="font-pixel text-sm text-slate-400 uppercase">
                Tổng Điểm
              </p>
              <p className="font-heading text-lg font-extrabold text-amber-300 sm:text-xl">
                {(
                  myLeaderboardEntry?.totalScore ?? player.totalScore
                ).toLocaleString('vi-VN')}
              </p>
            </div>
            <div className="border-x border-indigo-400/20">
              <p className="font-pixel text-sm text-slate-400 uppercase">
                Ải Đã Qua
              </p>
              <p className="font-heading text-lg font-extrabold text-emerald-300 sm:text-xl">
                {clearedCount}/{publishedStages.length}
              </p>
            </div>
            <div>
              <p className="font-pixel text-sm text-slate-400 uppercase">
                Sao Đạt Được
              </p>
              <p className="font-heading text-lg font-extrabold text-yellow-300 sm:text-xl">
                ⭐ {totalStars}/{maxPossibleStars}
              </p>
            </div>
          </div>
        </PixelFrame>
      </div>

      {/* Main Content: Stage Map Grid (Left) + Live Top 5 Royal Leaderboard (Right) */}
      <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Quest Stages Grid */}
        <div className="lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-2xl font-extrabold text-white sm:text-3xl">
                🗺️ Bản Đồ Chinh Phục Vương Quốc
              </h2>
              <p className="text-base font-semibold text-slate-300">
                Chọn một ải quái vật bên dưới để vung kiếm luyện Tiếng Anh 6!
              </p>
            </div>
            <PixelButton variant="wood" size="sm" onClick={onOpenRules}>
              ❓ Xem Mẹo Chiến Đấu
            </PixelButton>
          </div>

          {publishedStages.length === 0 ? (
            <PixelFrame variant="royal" className="p-8 text-center">
              <p className="text-xl font-bold text-amber-200">
                🏰 Hiện chưa có ải nào được mở trong ca học này.
              </p>
              <p className="mt-2 text-base text-slate-300">
                Giáo viên có thể tạo đề mới hoặc bật hiển thị ải tại Trang Giáo Viên.
              </p>
            </PixelFrame>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {publishedStages.map((stage, idx) => {
                const isBoss = stage.isRoyalArena;
                const spriteUrl =
                  stage.monsterSpriteUrl ||
                  getMonsterSpriteUrl(stage.monsterSprite);

                return (
                  <PixelFrame
                    key={stage.id}
                    variant={isBoss ? 'gold' : 'royal'}
                    glowBoss={isBoss}
                    className={`flex flex-col justify-between p-5 transition-transform hover:-translate-y-0.5 ${
                      isBoss ? 'sm:col-span-2' : ''
                    }`}
                  >
                    <div>
                      {/* Top Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 font-pixel text-base font-bold tracking-wider uppercase ${
                            isBoss
                              ? 'border-amber-300 bg-amber-400/25 text-amber-200'
                              : 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200'
                          }`}
                        >
                          {isBoss
                            ? '👑 ĐẤU TRƯỜNG HOÀNG GIA • BOSS'
                            : `⚔️ ẢI ${idx + 1}`}
                        </span>

                        <div className="flex items-center gap-2">
                          {stage.cleared && (
                            <span className="rounded-md border border-emerald-400/60 bg-emerald-500/20 px-2 py-0.5 text-xs font-extrabold text-emerald-300">
                              ✓ ĐÃ QUA
                            </span>
                          )}
                          <PixelStars stars={stage.stars || 0} size="sm" />
                        </div>
                      </div>

                      {/* Monster Arena Preview */}
                      <div
                        className={`mt-4 flex items-center gap-4 rounded-xl border-2 p-3.5 ${
                          isBoss
                            ? 'border-amber-400/50 bg-gradient-to-r from-[#1c1335] via-[#2b1a3d] to-[#1c1335]'
                            : 'border-indigo-500/30 bg-[#0d1328]'
                        }`}
                      >
                        <div
                          className={`relative flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border-2 p-1.5 sm:h-24 sm:w-24 ${
                            isBoss
                              ? 'border-amber-300 bg-amber-500/15 shadow-[0_0_20px_rgba(251,191,36,0.35)]'
                              : 'border-indigo-400/40 bg-[#141d3b]'
                          }`}
                        >
                          <img
                            src={spriteUrl}
                            alt={stage.monsterName}
                            className="pixel-art animate-rpg-float h-full w-full object-contain"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm font-extrabold uppercase ${
                              isBoss ? 'text-amber-300' : 'text-rose-300'
                            }`}
                          >
                            👾 {stage.monsterName}
                          </p>
                          <h3 className="mt-0.5 text-lg font-extrabold text-white sm:text-xl">
                            {stage.title}
                          </h3>
                          <p className="mt-1 line-clamp-2 text-sm font-semibold text-slate-300 sm:text-base">
                            {stage.description}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Record & Battle Button */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
                        <span className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-2.5 py-1 text-amber-200">
                          🏆 Kỷ lục: {(stage.bestScore || 0).toLocaleString('vi-VN')} điểm
                        </span>
                        {stage.questionCount > 0 && (
                          <span className="rounded-lg border border-slate-600 bg-slate-800/80 px-2.5 py-1 text-slate-300">
                            📜 {stage.questionCount} câu
                          </span>
                        )}
                      </div>

                      <PixelButton
                        variant={isBoss ? 'gold' : stage.cleared ? 'royal' : 'emerald'}
                        size="md"
                        onClick={() => onSelectStage(stage)}
                        className={isBoss ? 'w-full sm:w-auto' : 'w-full'}
                      >
                        {isBoss
                          ? '👑 THÁCH ĐẤU ĐẤU TRƯỜNG HOÀNG GIA!'
                          : stage.cleared
                            ? '🔄 ĐÁNH PHÁ KỶ LỤC'
                            : '⚔️ KHIÊU CHIẾN NGAY!'}
                      </PixelButton>
                    </div>
                  </PixelFrame>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Top 5 Bảng Phong Thần Nhanh Sidebar */}
        <aside className="lg:col-span-4">
          <PixelFrame variant="gold" className="sticky top-22 p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1.5 font-pixel text-sm tracking-wider text-emerald-300 uppercase">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                  Cập nhật trực tiếp 4s
                </span>
                <h2 className="text-xl font-extrabold text-amber-300">
                  🏆 Top 5 Bảng Phong Thần
                </h2>
              </div>
              <span className="rounded-md border border-amber-300/40 bg-black/30 px-2 py-0.5 text-xs font-bold text-amber-100">
                {sessionName}
              </span>
            </div>

            <div className="mt-4 space-y-2.5">
              {leaderboardLoading && topFive.length === 0 ? (
                <div className="rounded-xl border border-indigo-400/30 bg-black/30 p-5 text-center text-sm font-semibold text-slate-300">
                  ⏳ Đang triệu hồi Bảng Phong Thần...
                </div>
              ) : topFive.length === 0 ? (
                <div className="rounded-xl border border-amber-400/30 bg-black/30 p-5 text-center text-sm font-semibold text-amber-100">
                  👑 Ngai vàng Quốc Vương đang bỏ trống! Hãy vượt ải đầu tiên để đăng quang nhé!
                </div>
              ) : (
                topFive.map((entry) => {
                  const isMe = entry.playerId === player.id;
                  return (
                    <div
                      key={entry.playerId}
                      className={`flex items-center gap-2.5 rounded-xl border-2 p-2.5 transition ${
                        isMe
                          ? 'border-amber-300 bg-amber-400/20 shadow-[0_0_14px_rgba(251,191,36,0.28)]'
                          : 'border-indigo-400/30 bg-[#10162e]'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-pixel text-lg font-bold ${
                          entry.position === 1
                            ? 'bg-amber-400 text-slate-950'
                            : entry.position <= 3
                              ? 'bg-purple-400/30 text-purple-200 border border-purple-300'
                              : 'bg-slate-800 text-slate-200 border border-slate-600'
                        }`}
                      >
                        #{entry.position}
                      </span>

                      <img
                        src={entry.avatarUrl || getAvatarSpriteUrl(entry.avatarId)}
                        alt={entry.displayName}
                        className="pixel-art h-10 w-10 shrink-0 rounded-lg border border-amber-300/60 bg-[#0b1022] object-contain p-0.5"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-extrabold text-white">
                            {entry.displayName}
                          </p>
                          {isMe && (
                            <span className="rounded bg-amber-300 px-1.5 py-0.2 text-[10px] font-extrabold text-slate-950">
                              EM
                            </span>
                          )}
                        </div>
                        <p className={`text-xs font-bold ${entry.rank.textColor}`}>
                          {entry.rank.emoji} {entry.rank.titleVi}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="font-heading text-sm font-extrabold text-amber-300">
                          {entry.totalScore.toLocaleString('vi-VN')}
                        </p>
                        <p className="text-[11px] font-semibold text-slate-400">
                          điểm
                        </p>
                      </div>
                    </div>
                  );
                })
              )}

              {/* Show current player row below Top 5 if ranked #6+ */}
              {myLeaderboardEntry && myLeaderboardEntry.position > 5 && (
                <div className="mt-3 border-t border-amber-300/30 pt-3">
                  <p className="mb-1.5 text-xs font-bold text-amber-200">
                    📍 Vị trí hiện tại của em:
                  </p>
                  <div className="flex items-center gap-2.5 rounded-xl border-2 border-amber-300 bg-amber-400/20 p-2.5">
                    <span className="flex h-8 min-w-8 items-center justify-center rounded-lg bg-amber-300 px-1.5 font-pixel text-base font-bold text-slate-950">
                      #{myLeaderboardEntry.position}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold text-white">
                        {myLeaderboardEntry.displayName}
                      </p>
                      <p className={`text-xs font-bold ${myLeaderboardEntry.rank.textColor}`}>
                        {myLeaderboardEntry.rank.emoji} {myLeaderboardEntry.rank.titleVi}
                      </p>
                    </div>
                    <p className="font-heading text-sm font-extrabold text-amber-300">
                      {myLeaderboardEntry.totalScore.toLocaleString('vi-VN')} đ
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4">
              <Link
                href="/leaderboard"
                onClick={() => playClick()}
                className="pixel-arcade-btn inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border-2 border-yellow-200 bg-gradient-to-b from-amber-400 to-amber-600 px-4 py-2.5 text-base font-extrabold text-slate-950"
              >
                <span>👑</span>
                <span>Xem Toàn Bộ Bảng Phong Thần</span>
              </Link>
            </div>
          </PixelFrame>
        </aside>
      </div>
    </section>
  );
}
