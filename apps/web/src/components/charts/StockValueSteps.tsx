import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMoney, shortDay } from '../../lib/format';
import { TooltipBox } from './ChartTooltip';

const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });

/** Capital em estoque dia a dia, em degraus (o livro-razão em reais). */
export function StockValueSteps({ data }: { data: { date: string; valueCents: number }[] }) {
  return (
    <div className="h-48 px-2 pt-3 pb-1">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={shortDay}
            tick={{ fill: 'var(--color-ink-3)', fontSize: 12 }}
            axisLine={{ stroke: 'var(--color-line-strong)' }}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            domain={['auto', 'auto']}
            tickFormatter={(c: number) => compact.format(c / 100)}
            tick={{ fill: 'var(--color-ink-3)', fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={44}
          />
          <Tooltip
            cursor={{ stroke: 'var(--color-ink-3)', strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              const r = active
                ? (payload?.[0]?.payload as { date: string; valueCents: number } | undefined)
                : undefined;
              return r ? (
                <TooltipBox
                  title={shortDay(r.date)}
                  rows={[['Capital em estoque', formatMoney(r.valueCents)]]}
                />
              ) : null;
            }}
          />
          <Line
            type="stepAfter"
            dataKey="valueCents"
            stroke="var(--color-ink)"
            strokeWidth={2}
            dot={false}
            activeDot={{
              r: 6,
              fill: 'var(--color-sol)',
              stroke: 'var(--color-ink)',
              strokeWidth: 2,
            }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
