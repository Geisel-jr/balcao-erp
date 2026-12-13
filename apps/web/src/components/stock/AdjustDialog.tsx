import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { ApiError, api, errorMessage } from '../../lib/api';
import { formatQty } from '../../lib/format';
import type { Movement, Product } from '../../lib/types';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { TextAreaField, TextField } from '../ui/Field';
import { MoneyField } from '../ui/MoneyField';
import { MovementGlyph } from '../ui/MovementGlyph';
import { ProductPicker } from '../products/ProductPicker';

type AdjustType = 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT' | 'LOSS';

export function AdjustDialog({
  open,
  onClose,
  product: fixed,
}: {
  open: boolean;
  onClose: () => void;
  product: Product | null;
}) {
  const qc = useQueryClient();
  const [picked, setPicked] = useState<Product | null>(null);
  const product = fixed ?? picked;
  const [type, setType] = useState<AdjustType>('LOSS');
  const [quantity, setQuantity] = useState('1');
  const [cost, setCost] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (open) {
      setType('LOSS');
      setQuantity('1');
      setCost(null);
      setNote('');
      setError(null);
      setPicked(null);
    }
  }, [open]);

  const qty = Number(quantity || 0);
  const after = product ? product.stockQty + (type === 'ADJUSTMENT_IN' ? qty : -qty) : 0;

  const save = useMutation({
    mutationFn: () =>
      api<Movement>('/stock/adjustments', {
        method: 'POST',
        json: {
          productId: product!.id,
          type,
          quantity: qty,
          note,
          ...(type === 'ADJUSTMENT_IN' && cost !== null && { unitCostCents: cost }),
        },
      }),
    onSuccess: (m) => {
      toast.success('Movimento registrado', {
        description: `${m.product.name}: saldo agora ${formatQty(m.balanceAfter)}`,
      });
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['movements'] });
      void qc.invalidateQueries({ queryKey: ['reports'] });
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err : null);
      if (!(err instanceof ApiError && err.code === 'VALIDATION')) toast.error(errorMessage(err));
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title="Ajustar estoque"
      description={product ? `${product.sku} · ${product.name}` : undefined}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button
            variant="primary"
            type="submit"
            form="adjust-form"
            loading={save.isPending}
            disabled={!product}
          >
            Registrar
          </Button>
        </>
      }
    >
      <form id="adjust-form" onSubmit={submit} className="flex flex-col gap-5" noValidate>
        {!fixed &&
          (picked ? (
            <div className="flex items-center justify-between gap-3 border border-line bg-wash px-3 py-2 text-sm">
              <span className="min-w-0 truncate">
                <span className="num text-ink-3">{picked.sku}</span> · {picked.name}
              </span>
              <button
                type="button"
                className="text-ultra-600 hover:underline"
                onClick={() => setPicked(null)}
              >
                Trocar
              </button>
            </div>
          ) : (
            <ProductPicker label="Produto" onPick={setPicked} autoFocus />
          ))}
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-2">Tipo de movimento</legend>
          <div className="grid grid-cols-3 border border-line-strong">
            {(
              [
                ['LOSS', 'Perda'],
                ['ADJUSTMENT_OUT', 'Saída'],
                ['ADJUSTMENT_IN', 'Entrada'],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className="flex cursor-pointer items-center justify-center gap-2 border-r border-line-strong py-2.5 text-sm last:border-r-0 has-checked:bg-sol has-checked:font-semibold has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-ultra-600"
              >
                <input
                  type="radio"
                  name="adj-type"
                  value={value}
                  checked={type === value}
                  onChange={() => setType(value)}
                  className="sr-only"
                />
                <MovementGlyph type={value} size={10} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid grid-cols-2 gap-4">
          <TextField
            label="Quantidade"
            type="number"
            min={1}
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            error={
              error?.field('quantity') ??
              (error?.code === 'INSUFFICIENT_STOCK' ? error.message : undefined)
            }
            className="num"
          />
          {type === 'ADJUSTMENT_IN' ? (
            <MoneyField
              label="Custo unitário"
              value={cost}
              onChange={setCost}
              hint="Opcional; entra no custo médio"
            />
          ) : (
            <div className="flex flex-col justify-end pb-2 text-sm text-ink-3">
              {product && (
                <span>
                  Saldo: <span className="num text-ink">{formatQty(product.stockQty)}</span> →{' '}
                  <span className={`num font-semibold ${after < 0 ? 'text-verm' : 'text-ink'}`}>
                    {formatQty(after)}
                  </span>
                </span>
              )}
            </div>
          )}
        </div>

        <TextAreaField
          label="Motivo"
          required
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ex.: produto vencido na prateleira"
          error={error?.field('note')}
          hint="Fica registrado no histórico e na auditoria"
          rows={2}
        />
      </form>
    </Dialog>
  );
}
