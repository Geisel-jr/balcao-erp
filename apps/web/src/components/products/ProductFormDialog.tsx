import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { useCategories, useSuppliers } from '../../hooks/queries';
import { ApiError, api, errorMessage } from '../../lib/api';
import type { Product } from '../../lib/types';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Checkbox, SelectField, TextAreaField, TextField } from '../ui/Field';
import { MoneyField } from '../ui/MoneyField';

const UNITS = [
  ['UN', 'Unidade'],
  ['CX', 'Caixa'],
  ['PCT', 'Pacote'],
  ['FD', 'Fardo'],
  ['DZ', 'Dúzia'],
  ['KIT', 'Kit'],
  ['PAR', 'Par'],
] as const;

interface FormState {
  sku: string;
  barcode: string;
  name: string;
  description: string;
  unit: string;
  categoryId: string;
  supplierId: string;
  priceCents: number | null;
  minStock: string;
  active: boolean;
  initialStock: string;
  initialCostCents: number | null;
}

const fromProduct = (p?: Product): FormState => ({
  sku: p?.sku ?? '',
  barcode: p?.barcode ?? '',
  name: p?.name ?? '',
  description: p?.description ?? '',
  unit: p?.unit ?? 'UN',
  categoryId: p?.categoryId ?? '',
  supplierId: p?.supplierId ?? '',
  priceCents: p?.priceCents ?? null,
  minStock: String(p?.minStock ?? 0),
  active: p?.active ?? true,
  initialStock: '0',
  initialCostCents: null,
});

export function ProductFormDialog({
  open,
  onClose,
  product,
}: {
  open: boolean;
  onClose: () => void;
  product?: Product;
}) {
  const qc = useQueryClient();
  const categories = useCategories();
  const suppliers = useSuppliers();
  const [form, setForm] = useState<FormState>(fromProduct(product));
  const [error, setError] = useState<ApiError | null>(null);
  const editing = Boolean(product);

  useEffect(() => {
    if (open) {
      setForm(fromProduct(product));
      setError(null);
    }
  }, [open, product]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: () => {
      const body = {
        sku: form.sku,
        barcode: form.barcode || null,
        name: form.name,
        description: form.description || null,
        unit: form.unit,
        categoryId: form.categoryId,
        supplierId: form.supplierId || null,
        priceCents: form.priceCents ?? -1,
        minStock: Number(form.minStock || 0),
        active: form.active,
        ...(!editing && {
          initialStock: Number(form.initialStock || 0),
          initialCostCents: form.initialCostCents ?? 0,
        }),
      };
      return editing
        ? api<Product>(`/products/${product!.id}`, { method: 'PUT', json: body })
        : api<Product>('/products', { method: 'POST', json: body });
    },
    onSuccess: (p) => {
      toast.success(editing ? 'Produto atualizado' : 'Produto cadastrado', {
        description: `${p.sku} · ${p.name}`,
      });
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['categories'] });
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err : null);
      if (!(err instanceof ApiError && err.code === 'VALIDATION')) toast.error(errorMessage(err));
    },
  });

  const fieldError = (path: string) => error?.field(path);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="side"
      title={editing ? 'Editar produto' : 'Novo produto'}
      description={
        editing
          ? 'Saldo e custo médio mudam só por movimentações.'
          : 'O saldo inicial entra no histórico como ajuste de entrada.'
      }
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="product-form" loading={save.isPending}>
            {editing ? 'Salvar alterações' : 'Cadastrar produto'}
          </Button>
        </>
      }
    >
      <form
        id="product-form"
        onSubmit={submit}
        className="grid grid-cols-2 gap-x-4 gap-y-5"
        noValidate
      >
        <TextField
          wrapperClassName="col-span-2"
          label="Nome"
          required
          value={form.name}
          onChange={(e) => set('name', e.target.value)}
          error={fieldError('name')}
          autoFocus
        />
        <TextField
          label="SKU"
          required
          value={form.sku}
          onChange={(e) => set('sku', e.target.value.toUpperCase())}
          error={
            fieldError('sku') ??
            (error?.code === 'CONFLICT'
              ? 'SKU ou código de barras já usado em outro produto'
              : undefined)
          }
          hint="Código interno, ex.: MER-012"
          className="num"
        />
        <TextField
          label="Código de barras"
          inputMode="numeric"
          value={form.barcode}
          onChange={(e) => set('barcode', e.target.value.replace(/\D/g, ''))}
          error={fieldError('barcode')}
          hint="EAN de 8 a 14 dígitos"
          className="num"
        />
        <SelectField
          label="Categoria"
          required
          value={form.categoryId}
          onChange={(e) => set('categoryId', e.target.value)}
          error={fieldError('categoryId')}
        >
          <option value="">Selecione…</option>
          {categories.data?.data.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Fornecedor preferencial"
          value={form.supplierId}
          onChange={(e) => set('supplierId', e.target.value)}
        >
          <option value="">Nenhum</option>
          {suppliers.data?.data.map((s) => (
            <option key={s.id} value={s.id} disabled={!s.active}>
              {s.name}
              {!s.active ? ' (inativo)' : ''}
            </option>
          ))}
        </SelectField>
        <MoneyField
          label="Preço de venda"
          required
          value={form.priceCents}
          onChange={(v) => set('priceCents', v)}
          error={fieldError('priceCents')}
        />
        <SelectField
          label="Unidade"
          value={form.unit}
          onChange={(e) => set('unit', e.target.value)}
        >
          {UNITS.map(([v, l]) => (
            <option key={v} value={v}>
              {l} ({v})
            </option>
          ))}
        </SelectField>
        <TextField
          label="Estoque mínimo"
          type="number"
          min={0}
          value={form.minStock}
          onChange={(e) => set('minStock', e.target.value)}
          error={fieldError('minStock')}
          hint="Abaixo disso, entra na reposição"
          className="num"
        />
        {editing ? (
          <div className="flex items-end pb-2">
            <Checkbox
              label="Produto ativo (aparece no caixa)"
              checked={form.active}
              onChange={(e) => set('active', e.target.checked)}
            />
          </div>
        ) : (
          <div />
        )}

        {!editing && (
          <fieldset className="col-span-2 grid grid-cols-2 gap-4 border-t border-line pt-5">
            <legend className="sr-only">Saldo inicial</legend>
            <TextField
              label="Saldo inicial"
              type="number"
              min={0}
              value={form.initialStock}
              onChange={(e) => set('initialStock', e.target.value)}
              className="num"
              error={fieldError('initialStock')}
            />
            <MoneyField
              label="Custo unitário inicial"
              value={form.initialCostCents}
              onChange={(v) => set('initialCostCents', v)}
              hint="Base do custo médio"
            />
          </fieldset>
        )}

        <TextAreaField
          wrapperClassName="col-span-2"
          label="Descrição"
          value={form.description}
          onChange={(e) => set('description', e.target.value)}
          rows={3}
        />
      </form>
    </Dialog>
  );
}
