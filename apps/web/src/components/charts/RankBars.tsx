import type { ReactNode } from 'react';

export interface RankRow {
  key: string;
  label: ReactNode;
  sub?: ReactNode;
  value: number;
  display: ReactNode;
}

/**
 * Ranking como estado vivo: numeral da posição à frente, barra exatamente
 * proporcional ao valor, sem tampas decorativas.
 */
export function RankBars({ rows, ranked = true }: { rows: RankRow[]; ranked?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ol className="divide-y divide-line">
      {rows.map((r, i) => (
        <li key={r.key} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4 px-4 py-2.5">
          {ranked ? (
            <span className="num condensed w-6 text-[22px] leading-none font-bold text-ink-3">
              {i + 1}
            </span>
          ) : (
            <span className="w-0" />
          )}
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="truncate text-sm font-medium">{r.label}</span>
              {r.sub && <span className="shrink-0 text-[12.5px] text-ink-3">{r.sub}</span>}
            </div>
            <div className="mt-1.5 h-2 bg-paper">
              <div className="h-full bg-ultra-600" style={{ width: `${(r.value / max) * 100}%` }} />
            </div>
          </div>
          <span className="num text-right text-sm font-semibold">{r.display}</span>
        </li>
      ))}
    </ol>
  );
}
