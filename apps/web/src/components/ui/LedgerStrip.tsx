import { clsx } from 'clsx';
import type { ReactNode } from 'react';

export interface LedgerFigure {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  tone?: 'default' | 'verm' | 'sol';
}

/** Faixa de números do livro: colunas divididas por fios, sem cartões. */
export function LedgerStrip({ items, className }: { items: LedgerFigure[]; className?: string }) {
  return (
    <dl
      className={clsx(
        'grid border border-line bg-plane sm:grid-cols-2',
        items.length >= 4 && 'lg:grid-cols-4',
        items.length === 3 && 'lg:grid-cols-3',
        items.length >= 6 && 'xl:grid-cols-6',
        className,
      )}
    >
      {items.map((it) => (
        <div
          key={it.label}
          className="flex flex-col gap-1 border-b border-line px-5 py-4 last:border-b-0 sm:border-r sm:[&:nth-child(2n)]:border-r-0 lg:border-b-0 lg:[&:nth-child(2n)]:border-r lg:last:border-r-0"
        >
          <dt className="text-[13px] font-medium text-ink-3">{it.label}</dt>
          <dd
            className={clsx(
              'num condensed text-[30px] leading-none font-semibold tracking-[-0.01em]',
              it.tone === 'verm' && 'text-verm',
              it.tone === 'sol' && 'text-sol-ink',
            )}
          >
            {it.value}
          </dd>
          {it.note && <dd className="text-[13px] text-ink-3">{it.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
