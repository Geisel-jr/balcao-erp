import { clsx } from 'clsx';
import type { ReactNode } from 'react';

type Tone = 'neutral' | 'ultra' | 'sol' | 'verm' | 'mata' | 'ink';

const tones: Record<Tone, string> = {
  neutral: 'bg-paper text-ink-2 ring-line-strong',
  ultra: 'bg-ultra-50 text-ultra-700 ring-ultra-100',
  sol: 'bg-sol-50 text-sol-ink ring-sol/50',
  verm: 'bg-verm-50 text-verm ring-verm/25',
  mata: 'bg-mata-50 text-mata ring-mata/25',
  ink: 'bg-ink text-white ring-ink',
};

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        'inline-flex h-6 items-center gap-1.5 rounded-xs px-2 text-[12.5px] font-medium whitespace-nowrap ring-1 ring-inset',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Situação do saldo: texto + marca, nunca só cor. */
export function StockBadge({ qty, min, unit }: { qty: number; min: number; unit?: string }) {
  if (qty === 0)
    return (
      <Badge tone="verm">
        <span className="size-2 bg-verm" aria-hidden />
        Zerado
      </Badge>
    );
  if (min > 0 && qty <= min)
    return (
      <Badge tone="sol">
        <span className="size-2 bg-sol" aria-hidden />
        Baixo · {qty} {unit}
      </Badge>
    );
  return (
    <Badge tone="neutral">
      <span className="size-2 bg-mata" aria-hidden />
      {qty} {unit}
    </Badge>
  );
}
