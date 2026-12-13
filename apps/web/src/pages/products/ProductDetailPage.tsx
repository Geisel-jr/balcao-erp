import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Pencil, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { PageBody, PageHeader, Panel } from '../../components/layout/PageHeader';
import { ProductFormDialog } from '../../components/products/ProductFormDialog';
import { AdjustDialog } from '../../components/stock/AdjustDialog';
import { MovementRow } from '../../components/stock/MovementRows';
import { StockStaircase } from '../../components/stock/StockStaircase';
import { Badge, StockBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { LedgerStrip } from '../../components/ui/LedgerStrip';
import { Pagination } from '../../components/ui/Pagination';
import { ErrorState, Skeleton } from '../../components/ui/States';
import { SkeletonRows, Table, Th, THead } from '../../components/ui/Table';
import { api } from '../../lib/api';
import { formatMoney, formatPct, formatQty } from '../../lib/format';
import type { Movement, Paged, Product } from '../../lib/types';

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const [editing, setEditing] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [page, setPage] = useState(1);

  const product = useQuery({
    queryKey: ['products', id],
    queryFn: () => api<Product>(`/products/${id}`),
  });
  const chart = useQuery({
    queryKey: ['movements', 'chart', id],
    queryFn: () => api<Paged<Movement>>(`/stock/movements?productId=${id}&pageSize=100`),
    enabled: can('stock:read'),
  });
  const ledger = useQuery({
    queryKey: ['movements', 'ledger', id, page],
    queryFn: () =>
      api<Paged<Movement>>(`/stock/movements?productId=${id}&page=${page}&pageSize=15`),
    enabled: can('stock:read'),
    placeholderData: (prev) => prev,
  });

  if (product.isError)
    return <ErrorState error={product.error} onRetry={() => void product.refetch()} />;
  const p = product.data;
  const margin = p && p.priceCents > 0 ? (p.priceCents - p.costCents) / p.priceCents : 0;

  return (
    <>
      <PageHeader
        title={
          p ? (
            <span className="flex flex-wrap items-center gap-3">
              {p.name}
              {!p.active && <Badge>Inativo</Badge>}
            </span>
          ) : (
            <Skeleton className="h-8 w-72" />
          )
        }
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link
              to="/produtos"
              className="inline-flex items-center gap-1 text-ultra-600 hover:underline"
            >
              <ArrowLeft className="size-3.5" /> Produtos
            </Link>
            {p && (
              <>
                <span className="num">SKU {p.sku}</span>
                {p.barcode && <span className="num">EAN {p.barcode}</span>}
                <span>{p.category.name}</span>
                {p.supplier && <span>Fornecedor: {p.supplier.name}</span>}
              </>
            )}
          </span>
        }
        actions={
          p && (
            <>
              {can('stock:adjust') && (
                <Button
                  icon={<SlidersHorizontal className="size-4" />}
                  onClick={() => setAdjusting(true)}
                >
                  Ajustar estoque
                </Button>
              )}
              {can('products:write') && (
                <Button
                  variant="primary"
                  icon={<Pencil className="size-4" />}
                  onClick={() => setEditing(true)}
                >
                  Editar
                </Button>
              )}
            </>
          )
        }
      />
      <PageBody className="flex flex-col gap-6">
        {p ? (
          <LedgerStrip
            items={[
              {
                label: 'Saldo',
                value: `${formatQty(p.stockQty)} ${p.unit}`,
                note: <StockBadge qty={p.stockQty} min={p.minStock} unit={p.unit} />,
                tone: p.stockQty === 0 ? 'verm' : undefined,
              },
              {
                label: 'Estoque mínimo',
                value: formatQty(p.minStock),
                note: p.minStock ? 'Gatilho de reposição' : 'Sem mínimo definido',
              },
              {
                label: 'Custo médio',
                value: formatMoney(p.costCents),
                note: 'Ponderado pelas entradas',
              },
              {
                label: 'Preço de venda',
                value: formatMoney(p.priceCents),
                note: `Margem ${formatPct(margin)}`,
              },
              {
                label: 'Valor a custo',
                value: formatMoney(p.stockQty * p.costCents),
                note: 'Saldo × custo médio',
              },
              {
                label: 'Valor de venda',
                value: formatMoney(p.stockQty * p.priceCents),
                note: 'Saldo × preço',
              },
            ]}
          />
        ) : (
          <Skeleton className="h-28" />
        )}

        {can('stock:read') && (
          <>
            <Panel
              title="Escada de estoque"
              actions={
                chart.data && (
                  <span className="text-[13px] text-ink-3">
                    Últimos {formatQty(chart.data.data.length)} movimentos
                  </span>
                )
              }
            >
              {chart.isPending ? (
                <Skeleton className="m-4 h-72" />
              ) : chart.data ? (
                <StockStaircase movements={chart.data.data} minStock={p?.minStock ?? 0} />
              ) : null}
            </Panel>

            <Panel title="Livro-razão do produto">
              <Table>
                <THead>
                  <tr>
                    <Th>Data</Th>
                    <Th>Tipo</Th>
                    <Th>Documento</Th>
                    <Th align="right">Qtd.</Th>
                    <Th align="right">Saldo após</Th>
                    <Th align="right">Custo un.</Th>
                    <Th>Responsável</Th>
                    <Th>Observação</Th>
                  </tr>
                </THead>
                <tbody>
                  {ledger.isPending ? (
                    <SkeletonRows cols={8} rows={6} />
                  ) : (
                    ledger.data?.data.map((m) => <MovementRow key={m.id} m={m} />)
                  )}
                </tbody>
              </Table>
              <Pagination meta={ledger.data?.meta} onPage={setPage} noun="movimentos" />
            </Panel>
          </>
        )}
      </PageBody>

      {p && <ProductFormDialog open={editing} onClose={() => setEditing(false)} product={p} />}
      <AdjustDialog open={adjusting} onClose={() => setAdjusting(false)} product={p ?? null} />
    </>
  );
}
