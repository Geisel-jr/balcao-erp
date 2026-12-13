import { useQuery } from '@tanstack/react-query';
import { ArrowRight, PackageCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { RankBars } from '../../components/charts/RankBars';
import { RevenueBars } from '../../components/charts/RevenueBars';
import { StockValueSteps } from '../../components/charts/StockValueSteps';
import { PageBody, PageHeader, Panel } from '../../components/layout/PageHeader';
import { DateRangeControl, lastDays, type Range } from '../../components/ui/DateRange';
import { Delta } from '../../components/ui/Delta';
import { LedgerStrip } from '../../components/ui/LedgerStrip';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';
import { api, qs } from '../../lib/api';
import { PAYMENT_LABELS, formatDate, formatMoney, formatPct, formatQty } from '../../lib/format';
import type { DashboardData, ReorderReport } from '../../lib/reports';

export default function DashboardPage() {
  const [range, setRange] = useState<Range>(lastDays(30));
  const dash = useQuery({
    queryKey: ['reports', 'dashboard', range],
    queryFn: () => api<DashboardData>(`/reports/dashboard${qs(range)}`),
    placeholderData: (prev) => prev,
  });
  const reorder = useQuery({
    queryKey: ['reports', 'reorder'],
    queryFn: () => api<ReorderReport>('/reports/reorder'),
  });
  const d = dash.data;

  return (
    <>
      <PageHeader
        title="Painel"
        description={
          d
            ? `${formatDate(`${d.range.from}T12:00:00Z`)} a ${formatDate(`${d.range.to}T12:00:00Z`)}`
            : 'Como a loja está indo'
        }
      >
        <DateRangeControl value={range} onChange={setRange} />
      </PageHeader>

      <PageBody
        className={`flex flex-col gap-6 ${dash.isPlaceholderData ? 'opacity-70 transition-opacity' : ''}`}
      >
        {dash.isError ? (
          <ErrorState error={dash.error} onRetry={() => void dash.refetch()} />
        ) : !d ? (
          <>
            <Skeleton className="h-28" />
            <Skeleton className="h-80" />
          </>
        ) : (
          <>
            <LedgerStrip
              items={[
                {
                  label: 'Faturamento',
                  value: formatMoney(d.revenueCents),
                  note: <Delta current={d.revenueCents} previous={d.previous.revenueCents} />,
                },
                {
                  label: 'Vendas concluídas',
                  value: formatQty(d.salesCount),
                  note: <Delta current={d.salesCount} previous={d.previous.salesCount} />,
                },
                {
                  label: 'Ticket médio',
                  value: formatMoney(d.averageTicketCents),
                  note: (
                    <Delta
                      current={d.averageTicketCents}
                      previous={d.previous.averageTicketCents}
                    />
                  ),
                },
                {
                  label: `Margem bruta · ${formatPct(d.marginPct)}`,
                  value: formatMoney(d.grossMarginCents),
                  note: (
                    <Delta current={d.grossMarginCents} previous={d.previous.grossMarginCents} />
                  ),
                },
              ]}
            />

            <Panel title="Faturamento por dia (R$)">
              <RevenueBars data={d.dailySales} />
            </Panel>

            <Panel
              title="Capital em estoque"
              actions={
                <span className="text-[13px] text-ink-3">
                  Hoje{' '}
                  <span className="num font-semibold text-ink">
                    {formatMoney(d.stockValueDaily.at(-1)?.valueCents ?? d.stockValueCents)}
                  </span>
                  {d.stockValueDaily.length > 1 && (
                    <>
                      {' · '}
                      <Delta
                        current={d.stockValueDaily.at(-1)!.valueCents}
                        previous={d.stockValueDaily[0]!.valueCents}
                        label="no período"
                      />
                    </>
                  )}
                </span>
              }
            >
              <StockValueSteps data={d.stockValueDaily} />
            </Panel>

            <div className="grid gap-6 xl:grid-cols-2">
              <Panel
                title="Mais vendidos"
                actions={
                  <Link
                    to="/relatorios?aba=abc"
                    className="inline-flex items-center gap-1 text-[13px] text-ultra-600 hover:underline"
                  >
                    Curva ABC <ArrowRight className="size-3.5" />
                  </Link>
                }
              >
                {d.topProducts.length ? (
                  <RankBars
                    rows={d.topProducts.map((p) => ({
                      key: p.productId,
                      label: (
                        <Link to={`/produtos/${p.productId}`} className="hover:underline">
                          {p.name}
                        </Link>
                      ),
                      sub: `${formatQty(p.quantity)} un.`,
                      value: p.revenueCents,
                      display: formatMoney(p.revenueCents),
                    }))}
                  />
                ) : (
                  <p className="px-4 py-10 text-center text-sm text-ink-3">
                    Sem vendas no período.
                  </p>
                )}
              </Panel>

              <Panel
                title={
                  <span className="flex items-center gap-2">
                    Repor agora
                    {d.lowStockCount > 0 && (
                      <span className="num bg-sol px-1.5 text-[13px] font-bold text-ink">
                        {d.lowStockCount}
                      </span>
                    )}
                  </span>
                }
                actions={
                  <Link
                    to="/relatorios?aba=reposicao"
                    className="inline-flex items-center gap-1 text-[13px] text-ultra-600 hover:underline"
                  >
                    Sugestão completa <ArrowRight className="size-3.5" />
                  </Link>
                }
              >
                {reorder.data?.data.length === 0 ? (
                  <EmptyState icon={PackageCheck} title="Nada abaixo do mínimo">
                    Todos os produtos com mínimo definido estão abastecidos.
                  </EmptyState>
                ) : (
                  <ul className="divide-y divide-line">
                    {(reorder.data?.data ?? []).slice(0, 6).map((r) => (
                      <li
                        key={r.productId}
                        className="grid grid-cols-[1fr_auto_auto] items-center gap-x-5 px-4 py-2.5"
                      >
                        <div className="min-w-0">
                          <Link
                            to={`/produtos/${r.productId}`}
                            className="block truncate text-sm font-medium hover:underline"
                          >
                            {r.name}
                          </Link>
                          <span className="text-[12.5px] text-ink-3">
                            {r.supplier ?? 'Sem fornecedor'}
                          </span>
                        </div>
                        <div className="num text-right text-[13px]">
                          <span
                            className={
                              r.stockQty === 0 ? 'font-semibold text-verm' : 'font-semibold'
                            }
                          >
                            {formatQty(r.stockQty)}
                          </span>
                          <span className="text-ink-3"> / mín. {formatQty(r.minStock)}</span>
                        </div>
                        <div className="num w-24 text-right text-sm">
                          <span className="text-ink-3">comprar </span>
                          <span className="font-semibold">{formatQty(r.suggestedQty)}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel title="Formas de pagamento">
                <RankBars
                  ranked={false}
                  rows={d.byPaymentMethod.map((p) => ({
                    key: p.method,
                    label: PAYMENT_LABELS[p.method],
                    sub: `${formatQty(p.salesCount)} vendas · ${d.revenueCents ? formatPct(p.revenueCents / d.revenueCents) : '—'}`,
                    value: p.revenueCents,
                    display: formatMoney(p.revenueCents),
                  }))}
                />
              </Panel>

              <Panel title="Faturamento por categoria">
                <RankBars
                  ranked={false}
                  rows={d.byCategory.slice(0, 8).map((c) => ({
                    key: c.categoryId,
                    label: c.name,
                    value: c.revenueCents,
                    display: formatMoney(c.revenueCents),
                  }))}
                />
              </Panel>
            </div>
          </>
        )}
      </PageBody>
    </>
  );
}
