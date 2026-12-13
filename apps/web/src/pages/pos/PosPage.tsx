import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import {
  Banknote,
  CreditCard,
  Minus,
  Plus,
  QrCode,
  ScanBarcode,
  ShoppingBasket,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '../../auth/AuthProvider';
import { Button, IconButton } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/Field';
import { useDebounced } from '../../hooks/useDebounced';
import { ApiError, api, errorMessage, qs } from '../../lib/api';
import {
  PAYMENT_LABELS,
  centsToInput,
  dayStartIso,
  formatMoney,
  formatQty,
  parseMoneyInput,
  plural,
  toInputDate,
} from '../../lib/format';
import { parseEntry, resolveEntry } from '../../lib/pos';
import type { Paged, PaymentMethod, Product, SaleDetail, SaleSummary } from '../../lib/types';

interface CartLine {
  product: Product;
  quantity: number;
}

const PAYMENTS: { value: PaymentMethod; icon: typeof QrCode; key: string }[] = [
  { value: 'PIX', icon: QrCode, key: '1' },
  { value: 'DEBIT', icon: CreditCard, key: '2' },
  { value: 'CREDIT', icon: Wallet, key: '3' },
  { value: 'CASH', icon: Banknote, key: '4' },
];

/** Quantidade editável: apagar para redigitar não remove o item (remover é pela lixeira). */
function QtyInput({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number;
  onCommit: (q: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <input
      aria-label={label}
      value={text}
      inputMode="numeric"
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, '').slice(0, 5);
        setText(digits);
        if (Number(digits) > 0) onCommit(Number(digits));
      }}
      onBlur={() => {
        if (!(Number(text) > 0)) setText(String(value));
      }}
      className="num h-8 w-12 border-x border-line-strong text-center outline-none focus:bg-ultra-50"
    />
  );
}

export default function PosPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [entry, setEntry] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [highlight, setHighlight] = useState(0);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const [payment, setPayment] = useState<PaymentMethod>('PIX');
  const [discountText, setDiscountText] = useState('');
  const [receivedText, setReceivedText] = useState('');
  const [customer, setCustomer] = useState('');
  const [shortages, setShortages] = useState<Record<string, number>>({});
  const [receipt, setReceipt] = useState<(SaleDetail & { changeCents: number }) | null>(null);

  const { code } = parseEntry(entry);
  const term = useDebounced(code, 180);
  const looksLikeBarcode = /^\d{8,14}$/.test(term);
  const search = useQuery({
    queryKey: ['products', 'pos-search', term],
    queryFn: () =>
      api<Paged<Product>>(`/products${qs({ search: term, pageSize: 8, active: 'true' })}`),
    enabled: term.length >= 2 && !looksLikeBarcode,
  });
  const results = term.length >= 2 && !looksLikeBarcode ? (search.data?.data ?? []) : [];

  const today = toInputDate(new Date());
  const mine = useQuery({
    queryKey: ['sales', 'pos-today', user?.id, today],
    queryFn: () =>
      api<Paged<SaleSummary> & { summary: { completedTotalCents: number } }>(
        `/sales${qs({ from: dayStartIso(today), userId: user?.id, status: 'COMPLETED', pageSize: 1 })}`,
      ),
  });

  const focusEntry = useCallback(() => inputRef.current?.focus(), []);
  useEffect(focusEntry, [focusEntry]);

  const addProduct = useCallback((product: Product, qty = 1) => {
    setCart((lines) => {
      const found = lines.find((l) => l.product.id === product.id);
      if (found)
        return lines.map((l) =>
          l.product.id === product.id ? { ...l, quantity: l.quantity + qty } : l,
        );
      return [...lines, { product, quantity: qty }];
    });
    setShortages((s) => {
      const { [product.id]: _, ...rest } = s;
      return rest;
    });
    setLastAdded(product.id);
    setEntry('');
    setHighlight(0);
  }, []);

  async function submitEntry(raw = entry) {
    const { qty, code: c } = parseEntry(raw);
    const resolved = resolveEntry({
      code: c,
      searchedTerm: term,
      fetching: search.isFetching,
      results,
      highlight,
    });
    if (resolved.kind === 'none') return;
    if (resolved.kind === 'pick') return addProduct(resolved.item, qty);
    try {
      const product = await api<Product>(`/products/lookup${qs({ code: c })}`);
      addProduct(product, qty);
    } catch (err) {
      toast.error(
        err instanceof ApiError && err.status === 404
          ? `Nenhum produto ativo com o código "${c}"`
          : errorMessage(err),
      );
    }
  }

  const subtotal = cart.reduce((s, l) => s + l.product.priceCents * l.quantity, 0);
  const discountParsed = parseMoneyInput(discountText);
  const discountUnreadable = discountText.trim() !== '' && discountParsed === null;
  const discount = discountParsed ?? 0;
  const total = Math.max(0, subtotal - discount);
  const received = parseMoneyInput(receivedText);
  const receivedUnreadable = payment === 'CASH' && receivedText.trim() !== '' && received === null;
  const change = payment === 'CASH' && received !== null ? received - total : null;
  const units = cart.reduce((s, l) => s + l.quantity, 0);
  const overStock = cart.filter((l) => l.quantity > l.product.stockQty);
  const discountInvalid = discountUnreadable || discount > subtotal;
  const canFinish =
    cart.length > 0 &&
    !discountInvalid &&
    !receivedUnreadable &&
    !(payment === 'CASH' && change !== null && change < 0);

  const finish = useMutation({
    mutationFn: () =>
      api<SaleDetail>('/sales', {
        method: 'POST',
        json: {
          items: cart.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
          discountCents: discount,
          paymentMethod: payment,
          customerName: customer || null,
        },
      }),
    onSuccess: (sale) => {
      setReceipt({ ...sale, changeCents: change ?? 0 });
      setCart([]);
      setDiscountText('');
      setReceivedText('');
      setCustomer('');
      setShortages({});
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['sales'] });
      void qc.invalidateQueries({ queryKey: ['movements'] });
      void qc.invalidateQueries({ queryKey: ['reports'] });
    },
    onError: (err) => {
      if (
        err instanceof ApiError &&
        err.code === 'INSUFFICIENT_STOCK' &&
        Array.isArray(err.details)
      ) {
        const map: Record<string, number> = {};
        for (const d of err.details as { productId: string; available: number }[])
          map[d.productId] = d.available;
        setShortages(map);
      }
      toast.error(errorMessage(err));
    },
  });

  const tryFinish = useCallback(() => {
    if (canFinish && !finish.isPending) finish.mutate();
  }, [canFinish, finish]);

  // Leitura que chega com o comprovante aberto: o leitor de código de barras não espera.
  // Os caracteres são guardados, o comprovante fecha e o código vai para o campo.
  const scanBuffer = useRef<{ text: string; submit: boolean } | null>(null);
  useEffect(() => {
    if (receipt || !scanBuffer.current) return;
    const { text, submit } = scanBuffer.current;
    scanBuffer.current = null;
    focusEntry();
    setEntry(text);
    if (submit) void submitEntry(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dispara só quando o comprovante fecha
  }, [receipt]);

  // Atalhos do caixa
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (receipt || scanBuffer.current) {
        const printable = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
        if (printable) {
          e.preventDefault();
          const first = !scanBuffer.current;
          scanBuffer.current = { text: (scanBuffer.current?.text ?? '') + e.key, submit: false };
          if (first) setReceipt(null);
        } else if (e.key === 'Enter' && scanBuffer.current) {
          e.preventDefault();
          scanBuffer.current.submit = true;
        }
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        focusEntry();
      } else if (e.key === 'F9') {
        e.preventDefault();
        tryFinish();
      } else if (e.altKey && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        setPayment(PAYMENTS[Number(e.key) - 1]!.value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusEntry, tryFinish, receipt]);

  const onEntryKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void submitEntry();
    } else if (e.key === 'ArrowDown' && results.length) {
      e.preventDefault();
      setHighlight((h) => (h + 1) % results.length);
    } else if (e.key === 'ArrowUp' && results.length) {
      e.preventDefault();
      setHighlight((h) => (h - 1 + results.length) % results.length);
    } else if (e.key === 'Escape') {
      setEntry('');
    }
  };

  const setQty = (id: string, q: number) =>
    setCart((lines) =>
      q <= 0
        ? lines.filter((l) => l.product.id !== id)
        : lines.map((l) => (l.product.id === id ? { ...l, quantity: q } : l)),
    );

  const todayTotal = mine.data?.summary.completedTotalCents ?? 0;

  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col lg:h-dvh lg:min-h-0">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-plane px-5 py-3 md:px-8">
        <div className="flex items-baseline gap-4">
          <h1 className="condensed text-[30px] leading-none font-bold tracking-[-0.02em]">Caixa</h1>
          <p className="text-sm text-ink-3">
            {user?.name} · hoje{' '}
            <span className="num text-ink-2">
              {plural(mine.data?.meta.total ?? 0, 'venda', 'vendas')} · {formatMoney(todayTotal)}
            </span>
          </p>
        </div>
        <p className="hidden text-[13px] text-ink-3 md:block">
          <Kbd>F2</Kbd> buscar · <Kbd>3*código</Kbd> quantidade · <Kbd>Alt+1–4</Kbd> pagamento ·{' '}
          <Kbd>F9</Kbd> finalizar
        </p>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Esquerda: leitura e carrinho */}
        <section className="flex min-h-0 flex-col">
          <div className="relative border-b border-line bg-plane px-5 py-4 md:px-8">
            <label htmlFor="pos-entry" className="mb-1.5 block text-[13px] font-medium text-ink-2">
              Código de barras, SKU ou nome do produto
            </label>
            <div className="relative">
              <ScanBarcode
                className="pointer-events-none absolute top-1/2 left-4 size-6 -translate-y-1/2 text-ultra-600"
                aria-hidden
              />
              <input
                id="pos-entry"
                ref={inputRef}
                value={entry}
                onChange={(e) => {
                  setEntry(e.target.value);
                  setHighlight(0);
                }}
                onKeyDown={onEntryKey}
                autoComplete="off"
                role="combobox"
                aria-expanded={results.length > 0}
                aria-controls="pos-results"
                aria-activedescendant={
                  results[highlight] ? `pos-opt-${results[highlight].id}` : undefined
                }
                placeholder="Passe o leitor ou digite e tecle Enter"
                className="num h-14 w-full rounded-xs border-2 border-ink bg-plane pr-4 pl-14 text-xl outline-none placeholder:text-ink-3 focus:border-ultra-600 focus:ring-4 focus:ring-ultra-600/15"
              />
            </div>
            {results.length > 0 && (
              <ul
                id="pos-results"
                role="listbox"
                className="absolute inset-x-5 top-full z-20 -mt-2 border border-ink bg-plane shadow-[0_16px_40px_-16px_rgb(21_23_28/0.4)] md:inset-x-8"
              >
                {results.map((p, i) => (
                  <li
                    key={p.id}
                    id={`pos-opt-${p.id}`}
                    role="option"
                    aria-selected={i === highlight}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      addProduct(p, parseEntry(entry).qty);
                      focusEntry();
                    }}
                    onMouseEnter={() => setHighlight(i)}
                    className={clsx(
                      'flex cursor-pointer items-center gap-4 border-b border-line px-4 py-2.5 last:border-b-0',
                      i === highlight && 'bg-sol-50',
                    )}
                  >
                    <span className="num w-20 shrink-0 text-[13px] text-ink-3">{p.sku}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                    <span
                      className={clsx(
                        'num text-[13px]',
                        p.stockQty === 0 ? 'text-verm' : 'text-ink-3',
                      )}
                    >
                      {p.stockQty === 0 ? 'sem estoque' : `${formatQty(p.stockQty)} ${p.unit}`}
                    </span>
                    <span className="num w-24 text-right font-semibold">
                      {formatMoney(p.priceCents)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto bg-plane">
            {cart.length === 0 ? (
              <div className="flex h-full min-h-72 flex-col items-center justify-center px-6 text-center">
                <ShoppingBasket className="size-10 text-line-strong" aria-hidden />
                <p className="mt-3 font-semibold">Caixa livre</p>
                <p className="mt-1 max-w-sm text-sm text-ink-3">
                  Passe o primeiro item no leitor. Para vários iguais, digite a quantidade antes:{' '}
                  <span className="num text-ink-2">6*7898…</span>
                </p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-[1] bg-wash">
                  <tr className="border-b border-line-strong text-[12.5px] text-ink-2">
                    <th scope="col" className="h-10 w-12 pl-5 text-left font-semibold md:pl-8">
                      #
                    </th>
                    <th scope="col" className="text-left font-semibold">
                      Produto
                    </th>
                    <th scope="col" className="w-36 text-center font-semibold">
                      Qtd.
                    </th>
                    <th scope="col" className="w-28 text-right font-semibold">
                      Unitário
                    </th>
                    <th scope="col" className="w-32 text-right font-semibold">
                      Total
                    </th>
                    <th scope="col" className="w-14 pr-5 md:pr-8">
                      <span className="sr-only">Remover</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {cart.map((l, i) => {
                    const short =
                      shortages[l.product.id] ??
                      (l.quantity > l.product.stockQty ? l.product.stockQty : undefined);
                    return (
                      <tr
                        key={l.product.id}
                        className={clsx(
                          'border-b border-line',
                          l.product.id === lastAdded &&
                            'animate-[pop-in_220ms_var(--ease-out-expo)] bg-sol-50/50',
                        )}
                      >
                        <td className="num h-14 pl-5 text-ink-3 md:pl-8">{i + 1}</td>
                        <td className="py-2">
                          <div className="font-medium">{l.product.name}</div>
                          <div className="num text-[12.5px] text-ink-3">
                            {l.product.sku}
                            {short !== undefined && (
                              <span className="ml-2 font-semibold text-verm">
                                Só {formatQty(short)} em estoque
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="mx-auto flex w-fit items-center border border-line-strong">
                            <IconButton
                              label={`Diminuir ${l.product.name}`}
                              className="size-8 rounded-none"
                              onClick={() => setQty(l.product.id, l.quantity - 1)}
                            >
                              <Minus className="size-3.5" />
                            </IconButton>
                            <QtyInput
                              label={`Quantidade de ${l.product.name}`}
                              value={l.quantity}
                              onCommit={(q) => setQty(l.product.id, q)}
                            />
                            <IconButton
                              label={`Aumentar ${l.product.name}`}
                              className="size-8 rounded-none"
                              onClick={() => setQty(l.product.id, l.quantity + 1)}
                            >
                              <Plus className="size-3.5" />
                            </IconButton>
                          </div>
                        </td>
                        <td className="num text-right text-ink-2">
                          {formatMoney(l.product.priceCents)}
                        </td>
                        <td className="num text-right font-semibold">
                          {formatMoney(l.product.priceCents * l.quantity)}
                        </td>
                        <td className="pr-5 text-right md:pr-8">
                          <IconButton
                            label={`Remover ${l.product.name}`}
                            onClick={() => setQty(l.product.id, 0)}
                            className="hover:text-verm"
                          >
                            <Trash2 className="size-4" />
                          </IconButton>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Direita: fechamento */}
        <aside className="flex flex-col border-l border-line bg-wash">
          <div className="bg-ink px-6 py-5 text-white">
            <div className="flex justify-between text-sm text-white/70">
              <span>
                {formatQty(cart.length)} {cart.length === 1 ? 'item' : 'itens'} · {formatQty(units)}{' '}
                un.
              </span>
              <span className="num">Subtotal {formatMoney(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="num mt-1 flex justify-between text-sm text-white/70">
                <span>Desconto</span>
                <span>−{formatMoney(discount)}</span>
              </div>
            )}
            <p className="mt-3 text-[13px] font-medium text-white/70">Total a pagar</p>
            <p
              key={total}
              className="num condensed animate-[tick_160ms_var(--ease-out-expo)] text-[52px] leading-none font-bold text-sol"
              aria-live="polite"
            >
              {formatMoney(total)}
            </p>
          </div>

          <div className="flex flex-1 flex-col gap-5 px-6 py-5">
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium text-ink-2">
                Forma de pagamento
              </legend>
              <div className="grid grid-cols-2 gap-px border border-line-strong bg-line-strong">
                {PAYMENTS.map(({ value, icon: Icon, key }) => (
                  <label
                    key={value}
                    className="flex h-12 cursor-pointer items-center gap-2.5 bg-plane px-3 text-sm transition-colors hover:bg-ultra-50 has-checked:bg-sol has-checked:font-semibold has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ink"
                  >
                    <input
                      type="radio"
                      name="payment"
                      className="sr-only"
                      checked={payment === value}
                      onChange={() => setPayment(value)}
                    />
                    <Icon className="size-[18px]" aria-hidden />
                    <span className="flex-1">{PAYMENT_LABELS[value]}</span>
                    <span className="num text-[11.5px] opacity-60">Alt+{key}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pos-discount" className="text-[13px] font-medium text-ink-2">
                  Desconto (R$)
                </label>
                <Input
                  id="pos-discount"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={discountText}
                  onChange={(e) => setDiscountText(e.target.value)}
                  aria-invalid={discountInvalid}
                  className="num h-10 text-right"
                />
              </div>
              {payment === 'CASH' ? (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pos-received" className="text-[13px] font-medium text-ink-2">
                    Valor recebido
                  </label>
                  <Input
                    id="pos-received"
                    inputMode="decimal"
                    placeholder={centsToInput(total)}
                    value={receivedText}
                    onChange={(e) => setReceivedText(e.target.value)}
                    aria-invalid={receivedUnreadable}
                    className="num h-10 text-right"
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pos-customer" className="text-[13px] font-medium text-ink-2">
                    Cliente (opcional)
                  </label>
                  <Input
                    id="pos-customer"
                    value={customer}
                    onChange={(e) => setCustomer(e.target.value)}
                    className="h-10"
                  />
                </div>
              )}
            </div>

            {(discountInvalid || receivedUnreadable) && (
              <p role="alert" className="-mt-3 text-[13px] text-verm">
                {discountUnreadable || receivedUnreadable
                  ? 'Valor não reconhecido. Use vírgula para os centavos, ex.: 2,50.'
                  : 'O desconto passa do subtotal.'}
              </p>
            )}
            {change !== null && (
              <div
                className={clsx(
                  'flex items-baseline justify-between border-t border-line pt-3',
                  change < 0 && 'text-verm',
                )}
              >
                <span className="text-sm font-medium">
                  {change < 0 ? 'Falta receber' : 'Troco'}
                </span>
                <span className="num condensed text-[28px] font-bold">
                  {formatMoney(Math.abs(change))}
                </span>
              </div>
            )}
            {overStock.length > 0 && (
              <p className="bg-sol-50 px-3 py-2 text-[13px] text-sol-ink">
                {overStock.length === 1 ? 'Um item passa' : `${overStock.length} itens passam`} do
                saldo registrado. Confira a prateleira ou ajuste a quantidade.
              </p>
            )}

            <div className="mt-auto flex flex-col gap-2">
              <Button
                variant="primary"
                size="lg"
                className="h-14 w-full text-lg"
                disabled={!canFinish}
                loading={finish.isPending}
                onClick={tryFinish}
              >
                Finalizar venda <span className="num ml-1 text-sm font-normal opacity-70">F9</span>
              </Button>
              <Button
                variant="ghost"
                disabled={cart.length === 0}
                onClick={() => {
                  setCart([]);
                  setShortages({});
                  focusEntry();
                }}
              >
                Limpar carrinho
              </Button>
            </div>
          </div>
        </aside>
      </div>

      <Dialog
        open={receipt !== null}
        onClose={() => {
          setReceipt(null);
          setTimeout(focusEntry, 0);
        }}
        size="sm"
        title={receipt ? `Venda #${receipt.number} concluída` : ''}
        description={
          receipt
            ? `${PAYMENT_LABELS[receipt.paymentMethod]} · ${receipt.items.length} ${receipt.items.length === 1 ? 'item' : 'itens'}`
            : undefined
        }
        footer={
          <>
            {receipt && (
              <Link to={`/vendas/${receipt.id}`}>
                <Button>Ver venda</Button>
              </Link>
            )}
            <Button
              variant="primary"
              data-autofocus
              onClick={() => {
                setReceipt(null);
                setTimeout(focusEntry, 0);
              }}
            >
              Próxima venda
            </Button>
          </>
        }
      >
        {receipt && (
          <div className="num text-sm">
            <ul className="divide-y divide-line border-y border-line">
              {receipt.items.map((it) => (
                <li key={it.id} className="flex justify-between gap-4 py-2">
                  <span className="min-w-0 truncate">
                    {formatQty(it.quantity)}× {it.product.name}
                  </span>
                  <span>{formatMoney(it.totalCents)}</span>
                </li>
              ))}
            </ul>
            {receipt.discountCents > 0 && (
              <div className="mt-3 flex justify-between text-ink-3">
                <span>Desconto</span>
                <span>−{formatMoney(receipt.discountCents)}</span>
              </div>
            )}
            <div className="mt-2 flex items-baseline justify-between">
              <span className="font-semibold">Total</span>
              <span className="condensed text-[32px] font-bold">
                {formatMoney(receipt.totalCents)}
              </span>
            </div>
            {receipt.paymentMethod === 'CASH' && receipt.changeCents > 0 && (
              <div className="flex items-baseline justify-between bg-sol-50 px-3 py-2">
                <span className="font-semibold">Troco</span>
                <span className="condensed text-2xl font-bold">
                  {formatMoney(receipt.changeCents)}
                </span>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="num rounded-xs border border-line-strong bg-wash px-1.5 py-0.5 text-[12px] text-ink-2">
      {children}
    </kbd>
  );
}
