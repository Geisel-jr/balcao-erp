import { useQuery } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { Search } from 'lucide-react';
import { useId, useState, type KeyboardEvent } from 'react';
import { useDebounced } from '../../hooks/useDebounced';
import { api, qs } from '../../lib/api';
import { formatMoney, formatQty } from '../../lib/format';
import type { Paged, Product } from '../../lib/types';

/** Busca de produto com teclado (↑ ↓ Enter), para formulários. */
export function ProductPicker({
  onPick,
  label = 'Adicionar produto',
  placeholder = 'Nome, SKU ou código de barras',
  exclude = [],
  showCost,
  autoFocus,
}: {
  onPick: (p: Product) => void;
  label?: string;
  placeholder?: string;
  exclude?: string[];
  showCost?: boolean;
  autoFocus?: boolean;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [hl, setHl] = useState(0);
  const term = useDebounced(text.trim(), 180);
  const q = useQuery({
    queryKey: ['products', 'picker', term],
    queryFn: () =>
      api<Paged<Product>>(`/products${qs({ search: term, pageSize: 8, active: 'all' })}`),
    enabled: term.length >= 2,
  });
  const results = (term.length >= 2 ? (q.data?.data ?? []) : []).filter(
    (p) => !exclude.includes(p.id),
  );

  const pick = (p: Product) => {
    onPick(p);
    setText('');
    setOpen(false);
    setHl(0);
  };

  const onKey = (e: KeyboardEvent) => {
    if (!results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setHl((h) => (h + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHl((h) => (h - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const p = results[hl];
      if (p) pick(p);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink-2">
        {label}
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
          aria-hidden
        />
        <input
          id={id}
          value={text}
          autoFocus={autoFocus}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setHl(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKey}
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={results[hl] ? `${id}-${results[hl].id}` : undefined}
          autoComplete="off"
          placeholder={placeholder}
          className="h-10 w-full rounded-xs border border-line-strong bg-plane pr-3 pl-9 text-sm outline-none placeholder:text-ink-3 hover:border-ink-3 focus:border-ultra-600 focus:ring-2 focus:ring-ultra-600/25"
        />
      </div>
      {open && results.length > 0 && (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="absolute inset-x-0 top-full z-20 mt-1 border border-line-strong bg-plane shadow-[0_16px_40px_-16px_rgb(21_23_28/0.35)]"
        >
          {results.map((p, i) => (
            <li
              key={p.id}
              id={`${id}-${p.id}`}
              role="option"
              aria-selected={i === hl}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(p);
              }}
              onMouseEnter={() => setHl(i)}
              className={clsx(
                'flex cursor-pointer items-center gap-3 border-b border-line px-3 py-2 text-sm last:border-b-0',
                i === hl && 'bg-ultra-50',
              )}
            >
              <span className="num w-16 shrink-0 text-[12.5px] text-ink-3">{p.sku}</span>
              <span
                className={clsx('min-w-0 flex-1 truncate', !p.active && 'text-ink-3 line-through')}
              >
                {p.name}
              </span>
              <span className="num text-[12.5px] text-ink-3">
                {formatQty(p.stockQty)} {p.unit}
              </span>
              {showCost && (
                <span className="num w-20 text-right text-[12.5px] text-ink-2">
                  {formatMoney(p.costCents)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {open && term.length >= 2 && q.isSuccess && results.length === 0 && (
        <p className="absolute inset-x-0 top-full z-20 mt-1 border border-line-strong bg-plane px-3 py-3 text-sm text-ink-3">
          Nenhum produto encontrado.
        </p>
      )}
    </div>
  );
}
