import { useQuery } from '@tanstack/react-query';
import { Receipt, ScanBarcode } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { PageBody, PageHeader } from '../../components/layout/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DateRangeControl, lastDays, type Range } from '../../components/ui/DateRange';
import { Input, Select } from '../../components/ui/Field';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { SkeletonRows, Table, Td, Th, THead, Tr } from '../../components/ui/Table';
import { useDebounced } from '../../hooks/useDebounced';
import { api, qs } from '../../lib/api';
import {
  PAYMENT_LABELS,
  dayEndIso,
  dayStartIso,
  formatDateTime,
  formatMoney,
  formatQty,
} from '../../lib/format';
import type { Paged, SaleSummary } from '../../lib/types';

export default function SalesPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const all = can('sales:read_all');
  const [range, setRange] = useState<Range>(lastDays(7));
  const [status, setStatus] = useState('');
  const [payment, setPayment] = useState('');
  const [numberText, setNumberText] = useState('');
  const [page, setPage] = useState(1);
  const number = useDebounced(numberText.replace(/\D/g, ''));

  const params = {
    from: number ? undefined : dayStartIso(range.from),
    to: number ? undefined : dayEndIso(range.to),
    status,
    paymentMethod: payment,
    number,
    page,
    pageSize: 25,
  };
  const sales = useQuery({
    queryKey: ['sales', params],
    queryFn: () =>
      api<Paged<SaleSummary> & { summary: { completedTotalCents: number } }>(`/sales${qs(params)}`),
    placeholderData: (prev) => prev,
  });

  const reset =
    <T,>(fn: (v: T) => void) =>
    (v: T) => {
      fn(v);
      setPage(1);
    };

  return (
    <>
      <PageHeader
        title="Vendas"
        description={
          sales.data
            ? `${formatQty(sales.data.meta.total)} vendas no período · ${formatMoney(sales.data.summary.completedTotalCents)} concluídas${all ? '' : ' (só as suas)'}`
            : 'Histórico de vendas'
        }
        actions={
          can('sales:create') && (
            <Link to="/pdv">
              <Button variant="primary" icon={<ScanBarcode className="size-4" />}>
                Abrir caixa
              </Button>
            </Link>
          )
        }
      >
        <DateRangeControl value={range} onChange={reset(setRange)} />
        <Select
          aria-label="Situação"
          value={status}
          onChange={(e) => reset(setStatus)(e.target.value)}
          className="w-auto"
        >
          <option value="">Todas</option>
          <option value="COMPLETED">Concluídas</option>
          <option value="CANCELED">Canceladas</option>
        </Select>
        <Select
          aria-label="Pagamento"
          value={payment}
          onChange={(e) => reset(setPayment)(e.target.value)}
          className="w-auto"
        >
          <option value="">Qualquer pagamento</option>
          {Object.entries(PAYMENT_LABELS).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Select>
        <Input
          aria-label="Número da venda"
          placeholder="Nº da venda"
          inputMode="numeric"
          value={numberText}
          onChange={(e) => reset(setNumberText)(e.target.value)}
          className="num w-32"
        />
      </PageHeader>

      <PageBody>
        <div className="border border-line bg-plane">
          {sales.isError ? (
            <ErrorState error={sales.error} onRetry={() => void sales.refetch()} />
          ) : (
            <>
              <Table>
                <THead>
                  <tr>
                    <Th>Nº</Th>
                    <Th>Data e hora</Th>
                    {all && <Th>Vendedor</Th>}
                    <Th>Cliente</Th>
                    <Th align="right">Itens</Th>
                    <Th>Pagamento</Th>
                    <Th align="right">Total</Th>
                    <Th>Situação</Th>
                  </tr>
                </THead>
                <tbody className={sales.isPlaceholderData ? 'opacity-60' : undefined}>
                  {sales.isPending ? (
                    <SkeletonRows cols={all ? 8 : 7} />
                  ) : (
                    sales.data.data.map((s) => (
                      <Tr key={s.id} interactive onClick={() => navigate(`/vendas/${s.id}`)}>
                        <Td>
                          <Link
                            to={`/vendas/${s.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="num font-semibold hover:underline"
                          >
                            #{s.number}
                          </Link>
                        </Td>
                        <Td className="num text-ink-2">{formatDateTime(s.createdAt)}</Td>
                        {all && <Td className="text-ink-2">{s.user.name}</Td>}
                        <Td className="text-ink-2">
                          {s.customerName ?? <span className="text-ink-3">—</span>}
                        </Td>
                        <Td align="right">{formatQty(s.itemCount)}</Td>
                        <Td className="text-ink-2">{PAYMENT_LABELS[s.paymentMethod]}</Td>
                        <Td
                          align="right"
                          className={
                            s.status === 'CANCELED' ? 'text-ink-3 line-through' : 'font-semibold'
                          }
                        >
                          {formatMoney(s.totalCents)}
                        </Td>
                        <Td>
                          {s.status === 'CANCELED' ? (
                            <Badge tone="verm">Cancelada</Badge>
                          ) : (
                            <Badge tone="mata">Concluída</Badge>
                          )}
                        </Td>
                      </Tr>
                    ))
                  )}
                </tbody>
              </Table>
              {sales.data?.data.length === 0 && (
                <EmptyState icon={Receipt} title="Nenhuma venda neste filtro">
                  Amplie o período ou limpe os filtros de situação e pagamento.
                </EmptyState>
              )}
              <Pagination meta={sales.data?.meta} onPage={setPage} noun="vendas" />
            </>
          )}
        </div>
      </PageBody>
    </>
  );
}
