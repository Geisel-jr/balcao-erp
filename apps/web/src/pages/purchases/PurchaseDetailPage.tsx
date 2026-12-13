import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { PageBody, PageHeader, Panel } from '../../components/layout/PageHeader';
import { LedgerStrip } from '../../components/ui/LedgerStrip';
import { ErrorState, Skeleton } from '../../components/ui/States';
import { Table, Td, Th, THead, Tr } from '../../components/ui/Table';
import { api } from '../../lib/api';
import { formatDateTime, formatMoney, formatQty } from '../../lib/format';
import type { PurchaseDetail } from '../../lib/types';

export default function PurchaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({
    queryKey: ['purchases', id],
    queryFn: () => api<PurchaseDetail>(`/purchases/${id}`),
  });
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const p = q.data;
  const units = p?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;

  return (
    <>
      <PageHeader
        title={
          p ? (
            <span className="num condensed text-[34px] font-bold">Entrada #{p.number}</span>
          ) : (
            <Skeleton className="h-9 w-64" />
          )
        }
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link
              to="/entradas"
              className="inline-flex items-center gap-1 text-ultra-600 hover:underline"
            >
              <ArrowLeft className="size-3.5" /> Entradas
            </Link>
            {p && (
              <>
                <span className="num">{formatDateTime(p.createdAt)}</span>
                <span>Lançada por {p.user.name}</span>
              </>
            )}
          </span>
        }
      />
      <PageBody className="flex flex-col gap-6">
        {p ? (
          <LedgerStrip
            items={[
              {
                label: 'Fornecedor',
                value: <span className="text-[22px]">{p.supplier.name}</span>,
                note: p.supplier.document
                  ? `CNPJ ${p.supplier.document.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')}`
                  : undefined,
              },
              { label: 'Nota fiscal', value: p.invoiceNumber ?? '—', note: p.note ?? undefined },
              {
                label: 'Total da nota',
                value: formatMoney(p.totalCents),
                note: `${formatQty(p.items.length)} itens · ${formatQty(units)} unidades`,
              },
            ]}
          />
        ) : (
          <Skeleton className="h-28" />
        )}
        <Panel title="Itens recebidos">
          <Table>
            <THead>
              <tr>
                <Th>Produto</Th>
                <Th align="right">Quantidade</Th>
                <Th align="right">Custo unitário</Th>
                <Th align="right">Total</Th>
              </tr>
            </THead>
            <tbody>
              {p?.items.map((i) => (
                <Tr key={i.id}>
                  <Td>
                    <Link to={`/produtos/${i.product.id}`} className="font-medium hover:underline">
                      {i.product.name}
                    </Link>
                    <div className="num text-[12.5px] text-ink-3">{i.product.sku}</div>
                  </Td>
                  <Td align="right">
                    {formatQty(i.quantity)} {i.product.unit}
                  </Td>
                  <Td align="right">{formatMoney(i.unitCostCents)}</Td>
                  <Td align="right" className="font-semibold">
                    {formatMoney(i.totalCents)}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      </PageBody>
    </>
  );
}
