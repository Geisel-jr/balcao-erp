import { useQuery } from '@tanstack/react-query';
import { ListOrdered, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { PageBody, PageHeader } from '../../components/layout/PageHeader';
import { AdjustDialog } from '../../components/stock/AdjustDialog';
import { MovementRow } from '../../components/stock/MovementRows';
import { Button } from '../../components/ui/Button';
import { DateRangeControl, lastDays, type Range } from '../../components/ui/DateRange';
import { MOVEMENT_META, MovementGlyph } from '../../components/ui/MovementGlyph';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { SkeletonRows, Table, Th, THead } from '../../components/ui/Table';
import { api, qs } from '../../lib/api';
import { dayEndIso, dayStartIso, formatQty } from '../../lib/format';
import type { Movement, MovementType, Paged } from '../../lib/types';

const TYPES = Object.keys(MOVEMENT_META) as MovementType[];

export default function MovementsPage() {
  const { can } = useAuth();
  const [range, setRange] = useState<Range>(lastDays(30));
  const [type, setType] = useState<MovementType | ''>('');
  const [page, setPage] = useState(1);
  const [adjusting, setAdjusting] = useState(false);

  const params = {
    type,
    from: dayStartIso(range.from),
    to: dayEndIso(range.to),
    page,
    pageSize: 30,
  };
  const list = useQuery({
    queryKey: ['movements', 'all', params],
    queryFn: () => api<Paged<Movement>>(`/stock/movements${qs(params)}`),
    placeholderData: (prev) => prev,
  });

  return (
    <>
      <PageHeader
        title="Movimentações"
        description={
          list.data
            ? `${formatQty(list.data.meta.total)} movimentos no livro-razão neste filtro. Nenhum pode ser editado ou apagado.`
            : 'Livro-razão do estoque'
        }
        actions={
          can('stock:adjust') && (
            <Button
              variant="primary"
              icon={<SlidersHorizontal className="size-4" />}
              onClick={() => setAdjusting(true)}
            >
              Registrar ajuste
            </Button>
          )
        }
      >
        <DateRangeControl
          value={range}
          onChange={(r) => {
            setRange(r);
            setPage(1);
          }}
        />
        <div
          className="flex flex-wrap border border-line-strong"
          role="group"
          aria-label="Tipo de movimento"
        >
          <button
            type="button"
            aria-pressed={type === ''}
            onClick={() => {
              setType('');
              setPage(1);
            }}
            className={`h-9 border-r border-line-strong px-3 text-[13px] ${type === '' ? 'bg-ink font-semibold text-white' : 'bg-plane text-ink-2 hover:bg-wash'}`}
          >
            Todos
          </button>
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={type === t}
              onClick={() => {
                setType(t);
                setPage(1);
              }}
              className={`inline-flex h-9 items-center gap-1.5 border-r border-line-strong px-3 text-[13px] last:border-r-0 ${
                type === t ? 'bg-ink font-semibold text-white' : 'bg-plane text-ink-2 hover:bg-wash'
              }`}
            >
              <MovementGlyph type={t} size={9} />
              {MOVEMENT_META[t].short}
            </button>
          ))}
        </div>
      </PageHeader>
      <PageBody>
        <div className="border border-line bg-plane">
          {list.isError ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : (
            <>
              <Table>
                <THead>
                  <tr>
                    <Th>Data</Th>
                    <Th>Produto</Th>
                    <Th>Tipo</Th>
                    <Th>Documento</Th>
                    <Th align="right">Qtd.</Th>
                    <Th align="right">Saldo após</Th>
                    <Th align="right">Custo un.</Th>
                    <Th>Responsável</Th>
                    <Th>Observação</Th>
                  </tr>
                </THead>
                <tbody className={list.isPlaceholderData ? 'opacity-60' : undefined}>
                  {list.isPending ? (
                    <SkeletonRows cols={9} />
                  ) : (
                    list.data.data.map((m) => <MovementRow key={m.id} m={m} showProduct />)
                  )}
                </tbody>
              </Table>
              {list.data?.data.length === 0 && (
                <EmptyState icon={ListOrdered} title="Nenhum movimento neste filtro">
                  Troque o tipo ou amplie o período.
                </EmptyState>
              )}
              <Pagination meta={list.data?.meta} onPage={setPage} noun="movimentos" />
            </>
          )}
        </div>
      </PageBody>
      <AdjustDialog open={adjusting} onClose={() => setAdjusting(false)} product={null} />
    </>
  );
}
