import { clsx } from 'clsx';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';

export function Table({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={clsx('overflow-x-auto', className)}>
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return <thead className="sticky top-0 z-[1] bg-wash">{children}</thead>;
}

export function Th({
  className,
  align = 'left',
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement> & { align?: 'left' | 'right' | 'center' }) {
  return (
    <th
      scope="col"
      className={clsx(
        'h-10 border-b border-line-strong px-4 text-[12.5px] font-semibold whitespace-nowrap text-ink-2',
        align === 'left' && 'text-left',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className,
      )}
      {...rest}
    />
  );
}

export function SortTh<K extends string>({
  label,
  field,
  sort,
  order,
  onSort,
  align,
}: {
  label: string;
  field: K;
  sort: K;
  order: 'asc' | 'desc';
  onSort: (field: K, order: 'asc' | 'desc') => void;
  align?: 'left' | 'right';
}) {
  const active = sort === field;
  return (
    <Th align={align} aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(field, active && order === 'asc' ? 'desc' : 'asc')}
        className={clsx('inline-flex items-center gap-1 hover:text-ink', active && 'text-ink')}
      >
        {label}
        {active &&
          (order === 'asc' ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />)}
      </button>
    </Th>
  );
}

export function Tr({
  className,
  interactive,
  ...rest
}: HTMLAttributes<HTMLTableRowElement> & { interactive?: boolean }) {
  return (
    <tr
      className={clsx(
        'border-b border-line last:border-b-0',
        interactive && 'cursor-pointer transition-colors hover:bg-ultra-50/60',
        className,
      )}
      {...rest}
    />
  );
}

export function Td({
  className,
  align = 'left',
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement> & { align?: 'left' | 'right' | 'center' }) {
  return (
    <td
      className={clsx(
        'h-12 px-4 align-middle',
        align === 'right' && 'num text-right',
        align === 'center' && 'text-center',
        className,
      )}
      {...rest}
    />
  );
}

export function SkeletonRows({ cols, rows = 8 }: { cols: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} className="border-b border-line">
          {Array.from({ length: cols }, (_, c) => (
            <td key={c} className="h-12 px-4">
              <div
                className="h-3 animate-pulse rounded-xs bg-line"
                style={{ width: `${40 + ((r * 7 + c * 13) % 45)}%` }}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
