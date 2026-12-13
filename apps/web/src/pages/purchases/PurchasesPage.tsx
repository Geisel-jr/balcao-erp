import { useQuery } from '@tanstack/react-query';
import { ArrowDownToLine, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { PageBody, PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { DateRangeControl, lastDays, type Range } from '../../components/ui/DateRange';
import { Select } from '../../components/ui/Field';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { SkeletonRows, Table, Td, Th, THead, Tr } from '../../components/ui/Table';
import { useSuppliers } from '../../hooks/queries';
import { api, qs } from '../../lib/api';
import { dayEndIso, dayStartIso, formatDateTime, formatMoney, formatQty } from '../../lib/format';
import type { Paged, PurchaseSummary } from '../../lib/types';

export default function PurchasesPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const suppliers = useSuppliers();
  const [range, setRange] = useState<Range>(lastDays(90));
  const [supplierId, setSupplierId] = useState('');
  const [page, setPage] = useState(1);
  const params = {
    supplierId,
    from: dayStartIso(range.from),
    to: dayEndIso(range.to),
    page,
    pageSize: 25,
  };
  const list = useQuery({
    queryKey: ['purchases', params],
    queryFn: () => api<Paged<PurchaseSummary>>(`/purchases${qs(params)}`),
    placeholderData: (prev) => prev,
  });

  return (
    <>
      <PageHeader
        title="Entradas de mercadoria"
        description={
          list.data
            ? `${formatQty(list.data.meta.total)} notas no período`
            : 'Notas de compra recebidas'
        }
        actions={
          can('purchases:create') && (
            <Link to="/entradas/nova">
              <Button variant="primary" icon={<Plus className="size-4" />}>
                Lançar entrada
              </Button>
            </Link>
          )
        }
      >
        <DateRangeControl
          value={range}
          onChange={(r) => {
            setRange(r);
            setPage(1);
          }}
        />
        <Select
          aria-label="Fornecedor"
          value={supplierId}
          onChange={(e) => {
            setSupplierId(e.target.value);
            setPage(1);
          }}
          className="w-auto max-w-72"
        >
          <option value="">Todos os fornecedores</option>
          {suppliers.data?.data.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </PageHeader>
      <PageBody>
        <div className="border border-line bg-plane">
          {list.isError ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : (
            <>
              <Table>
                <THead>
                  <tr>
                    <Th>Nº</Th>
                    <Th>Data</Th>
                    <Th>Fornecedor</Th>
                    <Th>Nota fiscal</Th>
                    <Th align="right">Itens</Th>
                    <Th align="right">Total</Th>
                    <Th>Lançada por</Th>
                  </tr>
                </THead>
                <tbody className={list.isPlaceholderData ? 'opacity-60' : undefined}>
                  {list.isPending ? (
                    <SkeletonRows cols={7} />
                  ) : (
                    list.data.data.map((p) => (
                      <Tr key={p.id} interactive onClick={() => navigate(`/entradas/${p.id}`)}>
                        <Td>
                          <Link
                            to={`/entradas/${p.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="num font-semibold hover:underline"
                          >
                            #{p.number}
                          </Link>
                        </Td>
                        <Td className="num text-ink-2">{formatDateTime(p.createdAt)}</Td>
                        <Td className="font-medium">{p.supplier.name}</Td>
                        <Td className="num text-ink-2">{p.invoiceNumber ?? '—'}</Td>
                        <Td align="right">{formatQty(p.itemCount)}</Td>
                        <Td align="right" className="font-semibold">
                          {formatMoney(p.totalCents)}
                        </Td>
                        <Td className="text-ink-2">{p.user.name}</Td>
                      </Tr>
                    ))
                  )}
                </tbody>
              </Table>
              {list.data?.data.length === 0 && (
                <EmptyState icon={ArrowDownToLine} title="Nenhuma entrada no período">
                  Quando a mercadoria chegar, lance a nota para somar ao estoque e atualizar o custo
                  médio.
                </EmptyState>
              )}
              <Pagination meta={list.data?.meta} onPage={setPage} noun="notas" />
            </>
          )}
        </div>
      </PageBody>
    </>
  );
}
