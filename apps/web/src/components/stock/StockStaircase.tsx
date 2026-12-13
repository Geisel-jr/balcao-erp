import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type DotProps,
} from 'recharts';
import { formatDateTime, formatQty, shortDay, toInputDate } from '../../lib/format';
import type { Movement, MovementType } from '../../lib/types';
import { GlyphShape, MOVEMENT_META } from '../ui/MovementGlyph';

type Group = 'in' | 'sale' | 'adjust' | 'loss';
const GROUPS: { key: Group; label: string; types: MovementType[]; glyph: MovementType }[] = [
  {
    key: 'in',
    label: 'Entradas',
    types: ['PURCHASE', 'ADJUSTMENT_IN', 'SALE_CANCEL'],
    glyph: 'PURCHASE',
  },
  { key: 'sale', label: 'Vendas', types: ['SALE'], glyph: 'SALE' },
  { key: 'adjust', label: 'Ajustes de saída', types: ['ADJUSTMENT_OUT'], glyph: 'ADJUSTMENT_OUT' },
  { key: 'loss', label: 'Perdas', types: ['LOSS'], glyph: 'LOSS' },
];
const groupOf = (t: MovementType): Group => GROUPS.find((g) => g.types.includes(t))!.key;

/** Opacidade dos tipos fora de foco. */
const DIM = 0.25;

interface Point {
  t: number;
  balance: number;
  m: Movement;
}

/**
 * Assinatura do Balcão: o saldo desenhado como escada do livro-razão.
 * Só ângulos retos; cada degrau tem a cor e o glifo do movimento que o causou.
 */
export function StockStaircase({
  movements,
  minStock,
}: {
  movements: Movement[];
  minStock: number;
}) {
  const [focus, setFocus] = useState<Group | null>(null);

  const points = useMemo<Point[]>(
    () =>
      [...movements]
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((m) => ({ t: new Date(m.createdAt).getTime(), balance: m.balanceAfter, m })),
    [movements],
  );

  // Cada degrau vira um segmento vertical colorido: do saldo anterior ao novo, no mesmo instante.
  const risers = useMemo(() => {
    const byGroup: Record<Group, { t: number; y: number | null }[]> = {
      in: [],
      sale: [],
      adjust: [],
      loss: [],
    };
    for (const p of points) {
      const g = byGroup[groupOf(p.m.type)];
      g.push(
        { t: p.t, y: p.balance - p.m.quantity },
        { t: p.t, y: p.balance },
        { t: p.t + 1, y: null },
      );
    }
    return byGroup;
  }, [points]);

  const counts = useMemo(() => {
    const c: Record<Group, number> = { in: 0, sale: 0, adjust: 0, loss: 0 };
    for (const m of movements) c[groupOf(m.type)]++;
    return c;
  }, [movements]);

  if (points.length === 0) {
    return (
      <p className="px-4 py-16 text-center text-sm text-ink-3">
        Sem movimentações ainda. O primeiro degrau aparece com a primeira entrada.
      </p>
    );
  }

  const dense = points.length > 60;
  const Dot = (props: DotProps & { payload?: Point }) => {
    const { cx, cy, payload } = props;
    if (cx === undefined || cy === undefined || !payload) return null;
    const group = groupOf(payload.m.type);
    const dim = focus !== null && group !== focus;
    const size = dense && group === 'sale' ? 6 : 10;
    return (
      <g transform={`translate(${cx},${cy})`} opacity={dim ? DIM : 1}>
        <circle r={size / 2 + 2} fill="var(--color-plane)" />
        <GlyphShape type={payload.m.type} size={size} />
      </g>
    );
  };

  return (
    <div>
      <div
        className="flex flex-wrap items-center gap-1 px-4 pt-3"
        role="group"
        aria-label="Destacar tipo de movimento"
      >
        {GROUPS.map((g) => {
          const on = focus === g.key;
          return (
            <button
              key={g.key}
              type="button"
              aria-pressed={on}
              onClick={() => setFocus(on ? null : g.key)}
              className={`inline-flex h-8 items-center gap-2 rounded-xs border px-2.5 text-[13px] transition-colors ${
                on
                  ? 'border-sol bg-sol font-semibold text-ink'
                  : 'border-line text-ink-2 hover:border-line-strong'
              }`}
            >
              <svg width="12" height="12" viewBox="-6 -6 12 12" aria-hidden>
                <GlyphShape type={g.glyph} size={10} />
              </svg>
              {g.label}
              <span className={`num ${on ? 'text-ink/70' : 'text-ink-3'}`}>{counts[g.key]}</span>
            </button>
          );
        })}
      </div>
      <div className="h-72 px-2 pt-2 pb-1">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="var(--color-line)" vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={['dataMin', 'dataMax']}
              tickFormatter={(t: number) => shortDay(toInputDate(new Date(t)))}
              tick={{ fill: 'var(--color-ink-3)', fontSize: 12 }}
              axisLine={{ stroke: 'var(--color-line-strong)' }}
              tickLine={false}
              minTickGap={40}
            />
            <YAxis
              tick={{ fill: 'var(--color-ink-3)', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={44}
              allowDecimals={false}
            />
            {minStock > 0 && (
              <Line
                dataKey={() => minStock}
                stroke="var(--color-sol)"
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={false}
                activeDot={false}
                isAnimationActive={false}
                name="Mínimo"
              />
            )}
            <Line
              type="stepAfter"
              dataKey="balance"
              stroke="var(--color-ink)"
              strokeOpacity={focus ? 0.35 : 1}
              strokeWidth={1.5}
              dot={false}
              activeDot={{
                r: 6,
                fill: 'var(--color-sol)',
                stroke: 'var(--color-ink)',
                strokeWidth: 2,
              }}
              isAnimationActive={false}
            />
            {GROUPS.map((g) => (
              <Line
                key={g.key}
                data={risers[g.key]}
                dataKey="y"
                type="linear"
                stroke={MOVEMENT_META[g.glyph].color}
                strokeOpacity={focus !== null && focus !== g.key ? DIM : 1}
                strokeWidth={3}
                connectNulls={false}
                dot={false}
                activeDot={false}
                isAnimationActive={false}
                tooltipType="none"
              />
            ))}
            <Line
              dataKey="balance"
              stroke="none"
              dot={<Dot />}
              activeDot={false}
              isAnimationActive={false}
              tooltipType="none"
            />
            <Tooltip
              cursor={{ stroke: 'var(--color-ink-3)', strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                const p = active
                  ? (payload?.find((x) => x.dataKey === 'balance')?.payload as Point | undefined)
                  : undefined;
                if (!p?.m) return null;
                const meta = MOVEMENT_META[p.m.type];
                return (
                  <div className="min-w-52 border border-line bg-plane px-3 py-2 text-[13px] shadow-[0_8px_24px_-8px_rgb(21_23_28/0.3)]">
                    <div className="flex items-center gap-2 font-semibold">
                      <svg width="12" height="12" viewBox="-6 -6 12 12" aria-hidden>
                        <GlyphShape type={p.m.type} size={10} />
                      </svg>
                      {meta.label}
                    </div>
                    <div className="mt-0.5 text-ink-3">{formatDateTime(p.m.createdAt)}</div>
                    <div className="num mt-2 flex justify-between gap-6">
                      <span className="text-ink-3">Quantidade</span>
                      <span className="font-semibold">
                        {p.m.quantity > 0 ? `+${formatQty(p.m.quantity)}` : formatQty(p.m.quantity)}
                      </span>
                    </div>
                    <div className="num flex justify-between gap-6">
                      <span className="text-ink-3">Saldo após</span>
                      <span className="font-semibold">{formatQty(p.balance)}</span>
                    </div>
                    {(p.m.sale || p.m.purchase) && (
                      <div className="mt-1 text-ink-3">
                        {p.m.sale
                          ? `Venda #${p.m.sale.number}`
                          : `Entrada #${p.m.purchase!.number}`}
                      </div>
                    )}
                  </div>
                );
              }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="px-4 pb-3 text-[12.5px] text-ink-3">
        Cada degrau é um movimento do livro-razão, com a cor e a forma do seu tipo. A linha
        tracejada amarela é o estoque mínimo.
      </p>
    </div>
  );
}
