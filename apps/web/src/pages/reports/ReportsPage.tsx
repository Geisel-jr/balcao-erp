import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { TooltipBox } from '../../components/charts/ChartTooltip';
import { RankBars } from '../../components/charts/RankBars';
import { RevenueBars } from '../../components/charts/RevenueBars';
import { PageBody, PageHeader, Panel } from '../../components/layout/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DateRangeControl, lastDays, type Range } from '../../components/ui/DateRange';
import { Select } from '../../components/ui/Field';
import { LedgerStrip } from '../../components/ui/LedgerStrip';
import { ErrorState, Skeleton } from '../../components/ui/States';
import { Table, Td, Th, THead, Tr } from '../../components/ui/Table';
import { Tabs } from '../../components/ui/Tabs';
import { api, download, errorMessage, qs } from '../../lib/api';
import { formatMoney, formatPct, formatQty, shortDay } from '../../lib/format';
import type { AbcReport, ReorderReport, SalesReport, ValuationReport } from '../../lib/reports';

type Tab = 'vendas' | 'abc' | 'reposicao' | 'valorizacao';
const TABS: { key: Tab; label: string }[] = [
  { key: 'vendas', label: 'Vendas por período' },
  { key: 'abc', label: 'Curva ABC' },
  { key: 'reposicao', label: 'Reposição' },
  { key: 'valorizacao', label: 'Valor do estoque' },
];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function CsvButton({ path }: { path: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      icon={<Download className="size-4" />}
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await download(path);
        } catch (err) {
          toast.error(errorMessage(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      Exportar CSV
    </Button>
  );
}

export default function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.key === params.get('aba')) ? params.get('aba') : 'vendas') as Tab;
  const [range, setRange] = useState<Range>(lastDays(90));
  const [groupBy, setGroupBy] = useState<'day' | 'month'>('month');
  const usesRange = tab === 'vendas' || tab === 'abc';

  return (
    <>
      <PageHeader
        title="Relatórios"
        description="Números derivados do livro-razão e das vendas concluídas"
      >
        <div className="w-full border-b border-line">
          <Tabs
            label="Relatórios"
            tabs={TABS}
            value={tab}
            onChange={(k) => setParams({ aba: k }, { replace: true })}
          />
        </div>
        {usesRange && <DateRangeControl value={range} onChange={setRange} />}
        {tab === 'vendas' && (
          <Select
            aria-label="Agrupar por"
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value as 'day' | 'month')}
            className="w-auto"
          >
            <option value="day">Por dia</option>
            <option value="month">Por mês</option>
          </Select>
        )}
      </PageHeader>
      <PageBody className="flex flex-col gap-6" key={tab}>
        <div role="tabpanel" className="flex flex-col gap-6">
          {tab === 'vendas' && <SalesTab range={range} groupBy={groupBy} />}
          {tab === 'abc' && <AbcTab range={range} />}
          {tab === 'reposicao' && <ReorderTab />}
          {tab === 'valorizacao' && <ValuationTab />}
        </div>
      </PageBody>
    </>
  );
}

function SalesTab({ range, groupBy }: { range: Range; groupBy: 'day' | 'month' }) {
  const q = { ...range, groupBy };
  const r = useQuery({
    queryKey: ['reports', 'sales', q],
    queryFn: () => api<SalesReport>(`/reports/sales${qs(q)}`),
    placeholderData: (p) => p,
  });
  if (r.isError) return <ErrorState error={r.error} onRetry={() => void r.refetch()} />;
  if (!r.data) return <Skeleton className="h-96" />;
  const t = r.data.totals;
  const label = (p: string) =>
    groupBy === 'month' ? `${MONTHS[Number(p.slice(5, 7)) - 1]}/${p.slice(2, 4)}` : shortDay(p);
  return (
    <>
      <LedgerStrip
        items={[
          {
            label: 'Faturamento',
            value: formatMoney(t.revenueCents),
            note: `${formatQty(t.salesCount)} vendas`,
          },
          {
            label: 'Custo das mercadorias',
            value: formatMoney(t.costCents),
            note: `Descontos: ${formatMoney(t.discountCents)}`,
          },
          {
            label: 'Margem bruta',
            value: formatMoney(t.marginCents),
            note: t.revenueCents ? formatPct(t.marginCents / t.revenueCents) : '—',
          },
          {
            label: 'Cancelamentos',
            value: formatQty(t.canceledCount),
            note: t.salesCount
              ? `${formatPct(t.canceledCount / (t.salesCount + t.canceledCount))} das vendas`
              : undefined,
            tone: t.canceledCount ? 'verm' : undefined,
          },
        ]}
      />
      <Panel
        title="Faturamento (R$)"
        actions={<CsvButton path={`/reports/sales${qs({ ...q, format: 'csv' })}`} />}
      >
        <RevenueBars
          data={r.data.data.map((d) => ({
            date: d.period,
            revenueCents: d.revenueCents,
            salesCount: d.salesCount,
          }))}
          label={label}
        />
      </Panel>
      <Panel title="Detalhamento">
        <Table>
          <THead>
            <tr>
              <Th>Período</Th>
              <Th align="right">Vendas</Th>
              <Th align="right">Canceladas</Th>
              <Th align="right">Faturamento</Th>
              <Th align="right">Descontos</Th>
              <Th align="right">Custo</Th>
              <Th align="right">Margem</Th>
              <Th align="right">Ticket médio</Th>
            </tr>
          </THead>
          <tbody>
            {[...r.data.data].reverse().map((d) => (
              <Tr key={d.period}>
                <Td className="num font-medium">{label(d.period)}</Td>
                <Td align="right">{formatQty(d.salesCount)}</Td>
                <Td align="right" className={d.canceledCount ? 'text-verm' : 'text-ink-3'}>
                  {formatQty(d.canceledCount)}
                </Td>
                <Td align="right" className="font-semibold">
                  {formatMoney(d.revenueCents)}
                </Td>
                <Td align="right" className="text-ink-2">
                  {formatMoney(d.discountCents)}
                </Td>
                <Td align="right" className="text-ink-2">
                  {formatMoney(d.costCents)}
                </Td>
                <Td align="right">{formatMoney(d.marginCents)}</Td>
                <Td align="right" className="text-ink-2">
                  {formatMoney(d.averageTicketCents)}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Panel>
    </>
  );
}

const CLASS_TONE = { A: 'ink', B: 'ultra', C: 'neutral' } as const;
const CLASS_TEXT = {
  A: 'Poucos itens que fazem 80% do faturamento. Nunca podem faltar.',
  B: 'Os próximos 15%. Acompanhe a cobertura.',
  C: 'A cauda longa: 5% do faturamento. Compre com cautela.',
};

function AbcTab({ range }: { range: Range }) {
  const r = useQuery({
    queryKey: ['reports', 'abc', range],
    queryFn: () => api<AbcReport>(`/reports/abc${qs(range)}`),
    placeholderData: (p) => p,
  });
  if (r.isError) return <ErrorState error={r.error} onRetry={() => void r.refetch()} />;
  if (!r.data) return <Skeleton className="h-96" />;
  const curve = r.data.data.map((d, i) => ({
    rank: i + 1,
    pct: d.cumulativeShare * 100,
    name: d.name,
    cls: d.class,
  }));
  const firstB = curve.find((c) => c.cls !== 'A')?.rank;
  const firstC = curve.find((c) => c.cls === 'C')?.rank;
  return (
    <>
      <div className="grid gap-px border border-line bg-line md:grid-cols-3">
        {(['A', 'B', 'C'] as const).map((k) => {
          const s = r.data.summary[k];
          return (
            <div key={k} className="flex gap-4 bg-plane px-5 py-4">
              <span
                className={`condensed grid size-12 shrink-0 place-items-center text-2xl font-bold ${k === 'A' ? 'bg-ink text-sol' : k === 'B' ? 'bg-ultra-600 text-white' : 'bg-paper text-ink-2'}`}
              >
                {k}
              </span>
              <div className="min-w-0">
                <p className="num text-[15px] font-semibold">
                  {formatQty(s.products)} produtos · {formatPct(s.share)} do faturamento
                </p>
                <p className="mt-0.5 text-[13px] text-ink-3">{CLASS_TEXT[k]}</p>
              </div>
            </div>
          );
        })}
      </div>
      <Panel
        title="Faturamento acumulado por produto"
        actions={<CsvButton path={`/reports/abc${qs({ ...range, format: 'csv' })}`} />}
      >
        <div className="h-72 px-2 pt-4 pb-1">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={curve} margin={{ top: 8, right: 24, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="var(--color-line)" vertical={false} />
              <XAxis
                dataKey="rank"
                tick={{ fill: 'var(--color-ink-3)', fontSize: 12 }}
                axisLine={{ stroke: 'var(--color-line-strong)' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[0, 20, 40, 60, 80, 95, 100]}
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fill: 'var(--color-ink-3)', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                width={48}
              />
              {firstB && (
                <ReferenceLine
                  x={firstB}
                  stroke="var(--color-ink)"
                  strokeDasharray="4 3"
                  label={{
                    value: 'início da classe B',
                    position: 'insideBottomLeft',
                    offset: 10,
                    fill: 'var(--color-ink)',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                />
              )}
              {firstC && (
                <ReferenceLine
                  x={firstC}
                  stroke="var(--color-ink)"
                  strokeDasharray="4 3"
                  label={{
                    value: 'início da classe C',
                    position: 'insideBottomLeft',
                    offset: 10,
                    fill: 'var(--color-ink)',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                />
              )}
              <Tooltip
                cursor={{ stroke: 'var(--color-ink-3)', strokeDasharray: '3 3' }}
                content={({ active, payload }) => {
                  const p = active
                    ? (payload?.[0]?.payload as (typeof curve)[number] | undefined)
                    : undefined;
                  return p ? (
                    <TooltipBox
                      title={`${p.rank}º · ${p.name}`}
                      rows={[
                        ['Acumulado', formatPct(p.pct / 100)],
                        ['Classe', p.cls],
                      ]}
                    />
                  ) : null;
                }}
              />
              <Area
                type="linear"
                dataKey="pct"
                stroke="var(--color-ultra-600)"
                strokeWidth={2}
                fill="var(--color-ultra-600)"
                fillOpacity={0.12}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <p className="px-4 pb-3 text-[12.5px] text-ink-3">
          Produtos ordenados do maior para o menor faturamento. Os tracejados marcam onde começam as
          classes B e C.
        </p>
      </Panel>
      <Panel title="Produtos">
        <Table>
          <THead>
            <tr>
              <Th>Classe</Th>
              <Th>Produto</Th>
              <Th>Categoria</Th>
              <Th align="right">Qtd. vendida</Th>
              <Th align="right">Faturamento</Th>
              <Th align="right">Participação</Th>
              <Th align="right">Acumulado</Th>
            </tr>
          </THead>
          <tbody>
            {r.data.data.map((d) => (
              <Tr key={d.productId}>
                <Td>
                  <Badge tone={CLASS_TONE[d.class]} className="num w-7 justify-center font-bold">
                    {d.class}
                  </Badge>
                </Td>
                <Td>
                  <Link to={`/produtos/${d.productId}`} className="font-medium hover:underline">
                    {d.name}
                  </Link>
                  <div className="num text-[12.5px] text-ink-3">{d.sku}</div>
                </Td>
                <Td className="text-ink-2">{d.category}</Td>
                <Td align="right">{formatQty(d.quantity)}</Td>
                <Td align="right" className="font-semibold">
                  {formatMoney(d.revenueCents)}
                </Td>
                <Td align="right" className="text-ink-2">
                  {formatPct(d.share)}
                </Td>
                <Td align="right" className="text-ink-2">
                  {formatPct(d.cumulativeShare)}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Panel>
    </>
  );
}

function ReorderTab() {
  const r = useQuery({
    queryKey: ['reports', 'reorder'],
    queryFn: () => api<ReorderReport>('/reports/reorder'),
  });
  if (r.isError) return <ErrorState error={r.error} onRetry={() => void r.refetch()} />;
  if (!r.data) return <Skeleton className="h-96" />;
  return (
    <>
      <LedgerStrip
        items={[
          {
            label: 'Produtos para repor',
            value: formatQty(r.data.totals.products),
            tone: r.data.totals.products ? 'sol' : undefined,
          },
          {
            label: 'Zerados',
            value: formatQty(r.data.data.filter((d) => d.stockQty === 0).length),
            tone: 'verm',
          },
          {
            label: 'Investimento estimado',
            value: formatMoney(r.data.totals.estimatedCostCents),
            note: 'Pelo custo médio atual',
          },
        ]}
      />
      <Panel
        title="Sugestão de compra"
        actions={
          <>
            <span className="hidden text-[13px] text-ink-3 md:inline">
              Cobre 30 dias de venda, nunca menos que 2× o mínimo
            </span>
            <CsvButton path="/reports/reorder?format=csv" />
          </>
        }
      >
        <Table>
          <THead>
            <tr>
              <Th>Produto</Th>
              <Th>Fornecedor</Th>
              <Th align="right">Saldo</Th>
              <Th align="right">Mínimo</Th>
              <Th align="right">Vendido 30d</Th>
              <Th align="right">Cobertura</Th>
              <Th align="right">Comprar</Th>
              <Th align="right">Custo estimado</Th>
            </tr>
          </THead>
          <tbody>
            {r.data.data.map((d) => (
              <Tr key={d.productId}>
                <Td>
                  <Link to={`/produtos/${d.productId}`} className="font-medium hover:underline">
                    {d.name}
                  </Link>
                  <div className="num text-[12.5px] text-ink-3">{d.sku}</div>
                </Td>
                <Td className="text-ink-2">{d.supplier ?? '—'}</Td>
                <Td
                  align="right"
                  className={d.stockQty === 0 ? 'font-semibold text-verm' : 'font-semibold'}
                >
                  {formatQty(d.stockQty)}
                </Td>
                <Td align="right" className="text-ink-2">
                  {formatQty(d.minStock)}
                </Td>
                <Td align="right" className="text-ink-2">
                  {formatQty(d.sold30d)}
                </Td>
                <Td align="right" className="text-ink-2">
                  {d.stockQty === 0 ? (
                    <span className="text-verm">acabou</span>
                  ) : d.daysOfCover === null ? (
                    '—'
                  ) : (
                    `${formatQty(d.daysOfCover)} dias`
                  )}
                </Td>
                <Td align="right">
                  <span className="bg-sol-50 px-2 py-1 font-bold">
                    {formatQty(d.suggestedQty)} {d.unit}
                  </span>
                </Td>
                <Td align="right">{formatMoney(d.estimatedCostCents)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
        {r.data.data.length === 0 && (
          <p className="px-4 py-10 text-center text-sm text-ink-3">
            Nenhum produto abaixo do mínimo.
          </p>
        )}
      </Panel>
    </>
  );
}

function ValuationTab() {
  const r = useQuery({
    queryKey: ['reports', 'valuation'],
    queryFn: () => api<ValuationReport>('/reports/valuation'),
  });
  if (r.isError) return <ErrorState error={r.error} onRetry={() => void r.refetch()} />;
  if (!r.data) return <Skeleton className="h-96" />;
  const t = r.data.totals;
  return (
    <>
      <LedgerStrip
        items={[
          {
            label: 'Valor a custo',
            value: formatMoney(t.costValueCents),
            note: `${formatQty(t.units)} unidades`,
          },
          {
            label: 'Valor de venda',
            value: formatMoney(t.saleValueCents),
            note: `${formatQty(t.products)} produtos (inclui inativos com saldo)`,
          },
          {
            label: 'Margem potencial',
            value: formatMoney(t.potentialMarginCents),
            note: t.saleValueCents ? formatPct(t.potentialMarginCents / t.saleValueCents) : '—',
          },
        ]}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Panel title="Capital parado por categoria">
          <RankBars
            ranked={false}
            rows={r.data.data.map((d) => ({
              key: d.categoryId,
              label: d.name,
              value: d.costValueCents,
              display: formatMoney(d.costValueCents),
            }))}
          />
        </Panel>
        <Panel title="Por categoria" actions={<CsvButton path="/reports/valuation?format=csv" />}>
          <Table>
            <THead>
              <tr>
                <Th>Categoria</Th>
                <Th align="right">Produtos</Th>
                <Th align="right">Unidades</Th>
                <Th align="right">A custo</Th>
                <Th align="right">A preço de venda</Th>
                <Th align="right">Margem potencial</Th>
              </tr>
            </THead>
            <tbody>
              {r.data.data.map((d) => (
                <Tr key={d.categoryId}>
                  <Td className="font-medium">{d.name}</Td>
                  <Td align="right">{formatQty(d.products)}</Td>
                  <Td align="right">{formatQty(d.units)}</Td>
                  <Td align="right" className="font-semibold">
                    {formatMoney(d.costValueCents)}
                  </Td>
                  <Td align="right" className="text-ink-2">
                    {formatMoney(d.saleValueCents)}
                  </Td>
                  <Td align="right" className="text-ink-2">
                    {formatMoney(d.potentialMarginCents)}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      </div>
    </>
  );
}
