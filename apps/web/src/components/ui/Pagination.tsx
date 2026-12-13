import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatQty } from '../../lib/format';
import type { PageMeta } from '../../lib/types';
import { IconButton } from './Button';

export function Pagination({
  meta,
  onPage,
  noun = 'registros',
}: {
  meta?: PageMeta;
  onPage: (p: number) => void;
  noun?: string;
}) {
  if (!meta) return null;
  const from = meta.total === 0 ? 0 : (meta.page - 1) * meta.pageSize + 1;
  const to = Math.min(meta.page * meta.pageSize, meta.total);
  return (
    <nav
      aria-label="Paginação"
      className="flex items-center justify-between gap-4 border-t border-line px-4 py-2.5 text-[13px] text-ink-3"
    >
      <span className="num">
        {formatQty(from)}–{formatQty(to)} de {formatQty(meta.total)} {noun}
      </span>
      <div className="flex items-center gap-1">
        <IconButton
          label="Página anterior"
          disabled={meta.page <= 1}
          onClick={() => onPage(meta.page - 1)}
        >
          <ChevronLeft className="size-4" />
        </IconButton>
        <span className="num min-w-16 text-center text-ink-2">
          {meta.page} / {meta.totalPages}
        </span>
        <IconButton
          label="Próxima página"
          disabled={meta.page >= meta.totalPages}
          onClick={() => onPage(meta.page + 1)}
        >
          <ChevronRight className="size-4" />
        </IconButton>
      </div>
    </nav>
  );
}
