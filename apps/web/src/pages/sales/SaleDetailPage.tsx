import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Ban } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '../../auth/AuthProvider';
import { PageBody, PageHeader, Panel } from '../../components/layout/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { TextAreaField } from '../../components/ui/Field';
import { LedgerStrip } from '../../components/ui/LedgerStrip';
import { ErrorState, Skeleton } from '../../components/ui/States';
import { Table, Td, Th, THead, Tr } from '../../components/ui/Table';
import { ApiError, api, errorMessage } from '../../lib/api';
import {
  PAYMENT_LABELS,
  formatDateTime,
  formatMoney,
  formatPct,
  formatQty,
} from '../../lib/format';
import type { SaleDetail } from '../../lib/types';

export default function SaleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const qc = useQueryClient();
  const [canceling, setCanceling] = useState(false);
  const [reason, setReason] = useState('');
  const showCost = can('reports:read');

  const sale = useQuery({
    queryKey: ['sales', id],
    queryFn: () => api<SaleDetail>(`/sales/${id}`),
  });
  const cancel = useMutation({
    mutationFn: () => api<SaleDetail>(`/sales/${id}/cancel`, { method: 'POST', json: { reason } }),
    onSuccess: (s) => {
      qc.setQueryData(['sales', id], s);
      void qc.invalidateQueries({ queryKey: ['sales'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['movements'] });
      void qc.invalidateQueries({ queryKey: ['reports'] });
      toast.success(`Venda #${s.number} cancelada`, {
        description: 'Os itens voltaram para o estoque.',
      });
      setCanceling(false);
    },
    onError: (err) => {
      if (!(err instanceof ApiError && err.code === 'VALIDATION')) toast.error(errorMessage(err));
    },
  });

  if (sale.isError) return <ErrorState error={sale.error} onRetry={() => void sale.refetch()} />;
  const s = sale.data;
  const cost = s?.items.reduce((sum, i) => sum + i.unitCostCents * i.quantity, 0) ?? 0;
  const margin = s ? s.totalCents - cost : 0;

  return (
    <>
      <PageHeader
        title={
          s ? (
            <span className="flex flex-wrap items-center gap-3">
              <span className="num condensed text-[34px] font-bold">Venda #{s.number}</span>
              {s.status === 'CANCELED' ? (
                <Badge tone="verm">Cancelada</Badge>
              ) : (
                <Badge tone="mata">Concluída</Badge>
              )}
            </span>
          ) : (
            <Skeleton className="h-9 w-64" />
          )
        }
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link
              to="/vendas"
              className="inline-flex items-center gap-1 text-ultra-600 hover:underline"
            >
              <ArrowLeft className="size-3.5" /> Vendas
            </Link>
            {s && (
              <>
                <span className="num">{formatDateTime(s.createdAt)}</span>
                <span>Vendedor: {s.user.name}</span>
                {s.customerName && <span>Cliente: {s.customerName}</span>}
              </>
            )}
          </span>
        }
        actions={
          s?.status === 'COMPLETED' &&
          can('sales:cancel') && (
            <Button
              variant="danger"
              icon={<Ban className="size-4" />}
              onClick={() => setCanceling(true)}
            >
              Cancelar venda
            </Button>
          )
        }
      />
      <PageBody className="flex flex-col gap-6">
        {s?.status === 'CANCELED' && (
          <div
            role="status"
            className="flex flex-wrap items-baseline gap-x-4 gap-y-1 bg-verm-50 px-5 py-3 text-sm text-verm"
          >
            <strong>Cancelada {s.canceledAt && `em ${formatDateTime(s.canceledAt)}`}</strong>
            {s.canceledBy && <span>por {s.canceledBy.name}</span>}
            {s.cancelReason && <span className="text-ink-2">Motivo: {s.cancelReason}</span>}
          </div>
        )}

        {s ? (
          <LedgerStrip
            items={[
              {
                label: 'Total',
                value: formatMoney(s.totalCents),
                note: PAYMENT_LABELS[s.paymentMethod],
              },
              {
                label: 'Subtotal',
                value: formatMoney(s.subtotalCents),
                note: `${formatQty(s.items.length)} itens`,
              },
              {
                label: 'Desconto',
                value: formatMoney(s.discountCents),
                note: s.subtotalCents ? formatPct(s.discountCents / s.subtotalCents) : undefined,
              },
              showCost
                ? {
                    label: 'Margem bruta',
                    value: formatMoney(margin),
                    note: s.totalCents ? formatPct(margin / s.totalCents) : undefined,
                    tone: margin < 0 ? 'verm' : undefined,
                  }
                : {
                    label: 'Unidades',
                    value: formatQty(s.items.reduce((u, i) => u + i.quantity, 0)),
                  },
            ]}
          />
        ) : (
          <Skeleton className="h-28" />
        )}

        <Panel title="Itens">
          <Table>
            <THead>
              <tr>
                <Th>Produto</Th>
                <Th align="right">Qtd.</Th>
                <Th align="right">Preço un.</Th>
                {showCost && <Th align="right">Custo un.</Th>}
                <Th align="right">Total</Th>
              </tr>
            </THead>
            <tbody>
              {s?.items.map((i) => (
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
                  <Td align="right">{formatMoney(i.unitPriceCents)}</Td>
                  {showCost && (
                    <Td align="right" className="text-ink-3">
                      {formatMoney(i.unitCostCents)}
                    </Td>
                  )}
                  <Td align="right" className="font-semibold">
                    {formatMoney(i.totalCents)}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <p className="border-t border-line px-4 py-2.5 text-[12.5px] text-ink-3">
            Preço e custo são os do momento da venda; mudanças posteriores no cadastro não alteram
            este registro.
          </p>
        </Panel>
      </PageBody>

      <Dialog
        open={canceling}
        onClose={() => setCanceling(false)}
        size="sm"
        title={`Cancelar a venda #${s?.number ?? ''}?`}
        description="Os itens voltam ao estoque com movimentos de estorno. A venda continua no histórico, marcada como cancelada."
        footer={
          <>
            <Button onClick={() => setCanceling(false)}>Voltar</Button>
            <Button
              variant="danger"
              loading={cancel.isPending}
              disabled={reason.trim().length < 5}
              onClick={() => cancel.mutate()}
            >
              Cancelar venda
            </Button>
          </>
        }
      >
        <TextAreaField
          label="Motivo do cancelamento"
          required
          autoFocus
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ex.: cliente desistiu no caixa"
          hint="Mínimo de 5 caracteres. Fica na auditoria."
          error={cancel.error instanceof ApiError ? cancel.error.field('reason') : undefined}
          rows={3}
        />
      </Dialog>
    </>
  );
}
