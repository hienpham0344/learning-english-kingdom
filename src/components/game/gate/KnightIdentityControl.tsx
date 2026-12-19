'use client';

export interface KnightIdentityControlProps {
  value: string;
  error: string | null;
  disabled?: boolean;
  onChange: (nextValue: string) => void;
}

/**
 * Compact dark-RPG player name input integrated directly into the bottom of the
 * courtyard scene — no oversized form card around it.
 */
export function KnightIdentityControl({
  value,
  error,
  disabled = false,
  onChange,
}: KnightIdentityControlProps) {
  const charCount = value.trim().length;
  const errorId = 'student-display-name-error';

  return (
    <div className="w-full sm:col-start-1 sm:row-span-3 sm:grid sm:grid-rows-subgrid">
      <div className="mb-1 flex items-baseline justify-between gap-2 px-0.5">
        <label
          htmlFor="student-display-name"
          className="font-heading text-xs font-bold tracking-wide text-[#F4EFE6] drop-shadow-[0_1px_2px_rgba(6,10,20,0.9)] sm:text-[13px]"
        >
          Tên Hiệp Sĩ
        </label>
        <span
          className={`font-pixel text-base leading-none tabular-nums drop-shadow-[0_1px_2px_rgba(6,10,20,0.9)] ${
            charCount >= 32 ? 'text-[#D8B66E]' : 'text-[#A8B2C4]'
          }`}
        >
          {charCount}/32
        </span>
      </div>

      <input
        id="student-display-name"
        type="text"
        value={value}
        maxLength={32}
        autoComplete="off"
        disabled={disabled}
        placeholder="Ví dụ: Minh Khôi 6A1"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`min-h-12 w-full rounded-[2px] border bg-[#12192A]/92 px-3.5 py-2 font-sans text-[15px] font-bold text-[#F4EFE6] shadow-[0_6px_18px_rgba(6,10,20,0.55)] transition-colors placeholder:font-normal placeholder:text-[#7A88A3] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-base ${
          error
            ? 'border-[#E06C75] ring-1 ring-[#E06C75]/75'
            : 'border-[#3A4866] focus:border-[#D8B66E] focus:ring-1 focus:ring-[#D8B66E]/65'
        }`}
      />

      <div className={error ? 'mt-1.5 sm:mt-0 sm:pt-1.5' : 'hidden sm:block'}>
        {error && (
          <p
            id={errorId}
            role="alert"
            className="rounded-[2px] bg-[#141B2D]/90 px-2 py-1 text-xs leading-4 font-semibold text-[#F4A6AE]"
          >
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

