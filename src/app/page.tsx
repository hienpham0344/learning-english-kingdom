import {
  DEFAULT_NPC_GREETING,
  DEFAULT_NPC_NAME,
  KINGDOM_TITLE,
  ROYAL_RANK_LIST,
  SCHOOL_NAME,
} from '@/lib/constants';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center gap-6 px-4 py-12 text-center">
      <div className="rounded-2xl border-2 border-amber-400/50 bg-[#141b2d] p-8 shadow-2xl">
        <p className="font-pixel text-xl tracking-wider text-amber-300 uppercase">
          {SCHOOL_NAME}
        </p>
        <h1 className="mt-2 text-3xl font-bold text-white sm:text-4xl">
          {KINGDOM_TITLE} — Đấu Trường Tiếng Anh 6
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base text-slate-300">
          <span className="font-semibold text-amber-300">{DEFAULT_NPC_NAME}:</span>{' '}
          {DEFAULT_NPC_GREETING}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {ROYAL_RANK_LIST.map((rank) => (
            <span
              key={rank.id}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-sm font-semibold ${rank.badgeBg} ${rank.badgeBorder} ${rank.textColor}`}
            >
              <span>{rank.emoji}</span>
              <span>{rank.titleVi}</span>
            </span>
          ))}
        </div>
      </div>
    </main>
  );
}
