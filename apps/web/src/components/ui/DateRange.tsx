import { addDays, toInputDate } from '../../lib/format';
import { Input } from './Field';

export interface Range {
  from: string;
  to: string;
}

export const lastDays = (n: number): Range => {
  const to = toInputDate(new Date());
  return { from: addDays(to, -(n - 1)), to };
};

const PRESETS: { label: string; days: number }[] = [
  { label: 'Hoje', days: 1 },
  { label: '7 dias', days: 7 },
  { label: '30 dias', days: 30 },
  { label: '90 dias', days: 90 },
];

/** Período: atalhos + datas exatas. Datas são dias do calendário da loja. */
export function DateRangeControl({
  value,
  onChange,
}: {
  value: Range;
  onChange: (r: Range) => void;
}) {
  const active = PRESETS.find((p) => {
    const r = lastDays(p.days);
    return r.from === value.from && r.to === value.to;
  });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex border border-line-strong" role="group" aria-label="Período rápido">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            aria-pressed={active === p}
            onClick={() => onChange(lastDays(p.days))}
            className={`h-9 border-r border-line-strong px-3 text-[13px] last:border-r-0 transition-colors ${
              active === p ? 'bg-ink font-semibold text-white' : 'bg-plane text-ink-2 hover:bg-wash'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1.5">
        <Input
          type="date"
          aria-label="De"
          value={value.from}
          max={value.to}
          onChange={(e) => e.target.value && onChange({ ...value, from: e.target.value })}
          className="num w-38"
        />
        <span className="text-ink-3">até</span>
        <Input
          type="date"
          aria-label="Até"
          value={value.to}
          min={value.from}
          onChange={(e) => e.target.value && onChange({ ...value, to: e.target.value })}
          className="num w-38"
        />
      </div>
    </div>
  );
}
