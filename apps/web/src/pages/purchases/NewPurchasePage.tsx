import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, PackagePlus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { PageBody, PageHeader, Panel } from '../../components/layout/PageHeader';
import { ProductPicker } from '../../components/products/ProductPicker';
import { Button, IconButton } from '../../components/ui/Button';
import { Input, SelectField, TextField } from '../../components/ui/Field';
import { Table, Td, Th, THead, Tr } from '../../components/ui/Table';
import { useSuppliers } from '../../hooks/queries';
import { ApiError, api, errorMessage } from '../../lib/api';
import { centsToInput, formatMoney, formatQty, parseMoneyInput } from '../../lib/format';
import type { Product, PurchaseDetail } from '../../lib/types';

interface Line {
  product: Product;
  qty: string;
  cost: string;
}

/** Mesmo cálculo do servidor: média ponderada, arredondada ao centavo. */
const projectedCost = (p: Product, qty: number, cost: number) =>
  p.stockQty <= 0 ? cost : Math.round((p.stockQty * p.costCents + qty * cost) / (p.stockQty + qty));

export default function NewPurchasePage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const suppliers = useSuppliers({ activeOnly: true });
  const [supplierId, setSupplierId] = useState('');
  const [invoice, setInvoice] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState<ApiError | null>(null);

  const parsed = lines.map((l) => ({ ...l, q: Number(l.qty) || 0, c: parseMoneyInput(l.cost) }));
  const total = parsed.reduce((s, l) => s + l.q * (l.c ?? 0), 0);
  const invalid = parsed.some((l) => l.q <= 0 || l.c === null);

  const save = useMutation({
    mutationFn: () =>
      api<PurchaseDetail>('/purchases', {
        method: 'POST',
        json: {
          supplierId,
          invoiceNumber: invoice || null,
          note: note || null,
          items: parsed.map((l) => ({
            productId: l.product.id,
            quantity: l.q,
            unitCostCents: l.c,
          })),
        },
      }),
    onSuccess: (p) => {
      toast.success(`Entrada #${p.number} lançada`, {
        description: `${formatQty(p.items.length)} itens somados ao estoque`,
      });
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['purchases'] });
      void qc.invalidateQueries({ queryKey: ['movements'] });
      void qc.invalidateQueries({ queryKey: ['reports'] });
      navigate(`/entradas/${p.id}`);
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err : null);
      toast.error(errorMessage(err));
    },
  });

  const update = (id: string, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.product.id === id ? { ...l, ...patch } : l)));

  return (
    <>
      <PageHeader
        title="Lançar entrada"
        description={
          <Link
            to="/entradas"
            className="inline-flex items-center gap-1 text-ultra-600 hover:underline"
          >
            <ArrowLeft className="size-3.5" /> Entradas
          </Link>
        }
      />
      <PageBody className="flex flex-col gap-6">
        <Panel title="Nota">
          <div className="grid gap-4 p-4 md:grid-cols-[2fr_1fr_2fr]">
            <SelectField
              label="Fornecedor"
              required
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              error={error?.field('supplierId')}
            >
              <option value="">Selecione…</option>
              {suppliers.data?.data.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Número da nota fiscal"
              value={invoice}
              onChange={(e) => setInvoice(e.target.value)}
              className="num"
            />
            <TextField
              label="Observação"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex.: entrega parcial"
            />
          </div>
        </Panel>

        <Panel title="Itens">
          <div className="border-b border-line p-4">
            <ProductPicker
              showCost
              exclude={lines.map((l) => l.product.id)}
              onPick={(p) =>
                setLines((ls) => [...ls, { product: p, qty: '1', cost: centsToInput(p.costCents) }])
              }
            />
          </div>
          {lines.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-12 text-center">
              <PackagePlus className="size-9 text-line-strong" aria-hidden />
              <p className="mt-3 font-semibold">Nenhum item na nota</p>
              <p className="mt-1 max-w-sm text-sm text-ink-3">
                Busque cada produto recebido. O custo vem preenchido com o custo médio atual;
                corrija pelo valor da nota.
              </p>
            </div>
          ) : (
            <Table>
              <THead>
                <tr>
                  <Th>Produto</Th>
                  <Th align="right">Saldo atual</Th>
                  <Th align="right">Quantidade</Th>
                  <Th align="right">Custo unitário (R$)</Th>
                  <Th align="right">Total</Th>
                  <Th align="right">Custo médio depois</Th>
                  <Th>
                    <span className="sr-only">Remover</span>
                  </Th>
                </tr>
              </THead>
              <tbody>
                {parsed.map((l) => {
                  const after = l.q > 0 && l.c !== null ? projectedCost(l.product, l.q, l.c) : null;
                  const delta = after !== null ? after - l.product.costCents : 0;
                  return (
                    <Tr key={l.product.id}>
                      <Td>
                        <div className="font-medium">{l.product.name}</div>
                        <div className="num text-[12.5px] text-ink-3">{l.product.sku}</div>
                      </Td>
                      <Td align="right" className="text-ink-2">
                        {formatQty(l.product.stockQty)} {l.product.unit}
                      </Td>
                      <Td align="right">
                        <Input
                          aria-label={`Quantidade de ${l.product.name}`}
                          inputMode="numeric"
                          value={l.qty}
                          onChange={(e) =>
                            update(l.product.id, { qty: e.target.value.replace(/\D/g, '') })
                          }
                          aria-invalid={l.q <= 0}
                          className="num ml-auto w-24 text-right"
                        />
                      </Td>
                      <Td align="right">
                        <Input
                          aria-label={`Custo unitário de ${l.product.name}`}
                          inputMode="decimal"
                          value={l.cost}
                          onChange={(e) => update(l.product.id, { cost: e.target.value })}
                          aria-invalid={l.c === null}
                          className="num ml-auto w-28 text-right"
                        />
                      </Td>
                      <Td align="right" className="font-semibold">
                        {formatMoney(l.q * (l.c ?? 0))}
                      </Td>
                      <Td align="right">
                        {after === null ? (
                          '—'
                        ) : (
                          <span className="inline-flex flex-col items-end leading-tight">
                            <span className="font-semibold">{formatMoney(after)}</span>
                            <span
                              className={`text-[12px] ${delta > 0 ? 'text-verm' : delta < 0 ? 'text-mata' : 'text-ink-3'}`}
                            >
                              {delta === 0
                                ? 'sem mudança'
                                : `${delta > 0 ? '+' : '−'}${formatMoney(Math.abs(delta))}`}
                            </span>
                          </span>
                        )}
                      </Td>
                      <Td align="right">
                        <IconButton
                          label={`Remover ${l.product.name}`}
                          onClick={() =>
                            setLines((ls) => ls.filter((x) => x.product.id !== l.product.id))
                          }
                          className="hover:text-verm"
                        >
                          <Trash2 className="size-4" />
                        </IconButton>
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          )}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-wash px-4 py-3">
            <p className="text-sm text-ink-3">
              {formatQty(lines.length)} {lines.length === 1 ? 'item' : 'itens'} ·{' '}
              {formatQty(parsed.reduce((s, l) => s + l.q, 0))} unidades
            </p>
            <div className="flex items-center gap-5">
              <p className="text-sm">
                Total da nota{' '}
                <span className="num condensed ml-2 text-2xl font-bold">{formatMoney(total)}</span>
              </p>
              <Button
                variant="primary"
                size="lg"
                disabled={!supplierId || lines.length === 0 || invalid}
                loading={save.isPending}
                onClick={() => save.mutate()}
              >
                Lançar entrada
              </Button>
            </div>
          </div>
        </Panel>
      </PageBody>
    </>
  );
}
