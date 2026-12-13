import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { formatPct } from '../../lib/format';

/** Variação vs. período anterior: seta + texto, nunca só cor. */
export function Delta({
  current,
  previous,
  label = 'vs. período anterior',
}: {
  current: number;
  previous: number;
  label?: string;
}) {
  if (previous === 0) return <span className="text-ink-3">sem base anterior</span>;
  const change = (current - previous) / Math.abs(previous);
  const flat = Math.abs(change) < 0.005;
  const up = change > 0;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-1">
      <span
        className={`num inline-flex items-center gap-0.5 font-semibold ${flat ? 'text-ink-2' : up ? 'text-mata' : 'text-verm'}`}
      >
        <Icon className="size-3.5" aria-hidden />
        {flat ? 'estável' : `${up ? '+' : '−'}${formatPct(Math.abs(change))}`}
      </span>
      <span className="text-ink-3">{label}</span>
    </span>
  );
}
