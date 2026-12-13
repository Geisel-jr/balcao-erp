import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMoney, formatQty, shortDay } from '../../lib/format';
import { TooltipBox } from './ChartTooltip';

const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });

interface Row {
  date: string;
  revenueCents: number;
  salesCount: number;
}

/** Faturamento por dia: uma série, uma cor, ponta das barras com 4px. */
export function RevenueBars({
  data,
  label = (d: string) => shortDay(d),
  height = 280,
}: {
  data: Row[];
  label?: (key: string) => string;
  height?: number;
}) {
  return (
    <div style={{ height }} className="px-2 pt-4 pb-1">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 4, right: 16, bottom: 0, left: 0 }}
          barCategoryGap={data.length > 45 ? 1 : 3}
        >
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={label}
            tick={{ fill: 'var(--color-ink-3)', fontSize: 12 }}
            axisLine={{ stroke: 'var(--color-line-strong)' }}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            tickFormatter={(c: number) => compact.format(c / 100)}
            tick={{ fill: 'var(--color-ink-3)', fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={44}
            label={{
              value: 'R$',
              position: 'insideTopLeft',
              offset: 0,
              dy: -4,
              fill: 'var(--color-ink-3)',
              fontSize: 12,
            }}
          />
          <Tooltip
            cursor={{ fill: 'var(--color-ultra-50)' }}
            content={({ active, payload }) => {
              const r = active ? (payload?.[0]?.payload as Row | undefined) : undefined;
              if (!r) return null;
              return (
                <TooltipBox
                  title={label(r.date)}
                  rows={[
                    ['Faturamento', formatMoney(r.revenueCents)],
                    ['Vendas', formatQty(r.salesCount)],
                    [
                      'Ticket médio',
                      r.salesCount ? formatMoney(Math.round(r.revenueCents / r.salesCount)) : '—',
                    ],
                  ]}
                />
              );
            }}
          />
          <Bar
            dataKey="revenueCents"
            fill="var(--color-ultra-600)"
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
            activeBar={{ fill: 'var(--color-ultra)' }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
