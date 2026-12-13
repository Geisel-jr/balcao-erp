import { useQuery } from '@tanstack/react-query';
import { ChevronDown, FileClock } from 'lucide-react';
import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import { PageBody, PageHeader } from '../../components/layout/PageHeader';
import { DateRangeControl, lastDays, type Range } from '../../components/ui/DateRange';
import { Select } from '../../components/ui/Field';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { SkeletonRows, Table, Td, Th, THead, Tr } from '../../components/ui/Table';
import { api, qs } from '../../lib/api';
import { dayEndIso, dayStartIso, formatDateTime } from '../../lib/format';
import type { AuditEntry, Paged } from '../../lib/types';

const ACTIONS: Record<string, string> = {
  'auth.login': 'Entrou no sistema',
  'sale.create': 'Registrou venda',
  'sale.cancel': 'Cancelou venda',
  'purchase.create': 'Lançou entrada',
  'stock.adjust': 'Ajustou estoque',
  'product.create': 'Cadastrou produto',
  'product.update': 'Editou produto',
  'category.create': 'Criou categoria',
  'category.update': 'Editou categoria',
  'category.delete': 'Excluiu categoria',
  'supplier.create': 'Cadastrou fornecedor',
  'supplier.update': 'Editou fornecedor',
  'user.create': 'Criou usuário',
  'user.update': 'Editou usuário',
  'role.create': 'Criou perfil',
  'role.permissions': 'Alterou permissões',
  'role.delete': 'Excluiu perfil',
};
const ENTITIES: Record<string, string> = {
  sale: 'Vendas',
  purchase: 'Entradas',
  product: 'Produtos e estoque',
  category: 'Categorias',
  supplier: 'Fornecedores',
  user: 'Usuários e acessos',
  role: 'Perfis',
};

function entityLink(e: AuditEntry) {
  if (!e.entityId) return null;
  const to = {
    sale: `/vendas/${e.entityId}`,
    purchase: `/entradas/${e.entityId}`,
    product: `/produtos/${e.entityId}`,
  }[e.entity];
  const data = e.data as Record<string, unknown> | null;
  const text =
    e.entity === 'sale' && data?.number
      ? `Venda #${String(data.number)}`
      : e.entity === 'purchase' && data?.number
        ? `Entrada #${String(data.number)}`
        : (ENTITIES[e.entity] ?? e.entity);
  return to ? (
    <Link to={to} className="text-ultra-600 hover:underline">
      {text}
    </Link>
  ) : (
    <span className="text-ink-2">{text}</span>
  );
}

function DataView({ data }: { data: unknown }) {
  if (data === null || data === undefined) return <p className="text-ink-3">Sem detalhes.</p>;
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1">
      {Object.entries(data as Record<string, unknown>).map(([k, v]) => (
        <Fragment key={k}>
          <dt className="text-ink-3">{k}</dt>
          <dd className="num break-all">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

export default function AuditPage() {
  const [range, setRange] = useState<Range>(lastDays(7));
  const [entity, setEntity] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const params = {
    entity,
    from: dayStartIso(range.from),
    to: dayEndIso(range.to),
    page,
    pageSize: 30,
  };
  const list = useQuery({
    queryKey: ['audit', params],
    queryFn: () => api<Paged<AuditEntry>>(`/audit${qs(params)}`),
    placeholderData: (p) => p,
  });

  return (
    <>
      <PageHeader
        title="Auditoria"
        description="Quem fez o quê, quando e de onde. Somente leitura."
      >
        <DateRangeControl
          value={range}
          onChange={(r) => {
            setRange(r);
            setPage(1);
          }}
        />
        <Select
          aria-label="Área"
          value={entity}
          onChange={(e) => {
            setEntity(e.target.value);
            setPage(1);
          }}
          className="w-auto"
        >
          <option value="">Todas as áreas</option>
          {Object.entries(ENTITIES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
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
                    <Th>Quando</Th>
                    <Th>Quem</Th>
                    <Th>Ação</Th>
                    <Th>Registro</Th>
                    <Th>IP</Th>
                    <Th>
                      <span className="sr-only">Detalhes</span>
                    </Th>
                  </tr>
                </THead>
                <tbody className={list.isPlaceholderData ? 'opacity-60' : undefined}>
                  {list.isPending ? (
                    <SkeletonRows cols={6} />
                  ) : (
                    list.data.data.map((e) => (
                      <Fragment key={e.id}>
                        <Tr>
                          <Td className="num whitespace-nowrap text-ink-2">
                            {formatDateTime(e.createdAt)}
                          </Td>
                          <Td className="font-medium">{e.user?.name ?? 'Sistema'}</Td>
                          <Td>{ACTIONS[e.action] ?? e.action}</Td>
                          <Td>{entityLink(e)}</Td>
                          <Td className="num text-ink-3">{e.ip ?? '—'}</Td>
                          <Td align="right">
                            <button
                              type="button"
                              aria-expanded={open === e.id}
                              onClick={() => setOpen(open === e.id ? null : e.id)}
                              className="inline-flex items-center gap-1 text-[13px] text-ultra-600 hover:underline"
                            >
                              Detalhes{' '}
                              <ChevronDown
                                className={`size-3.5 transition-transform ${open === e.id ? 'rotate-180' : ''}`}
                              />
                            </button>
                          </Td>
                        </Tr>
                        {open === e.id && (
                          <tr className="border-b border-line bg-wash">
                            <td colSpan={6} className="px-4 py-3 text-[13px]">
                              <DataView data={e.data} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))
                  )}
                </tbody>
              </Table>
              {list.data?.data.length === 0 && (
                <EmptyState icon={FileClock} title="Nenhum registro no período" />
              )}
              <Pagination meta={list.data?.meta} onPage={setPage} noun="registros" />
            </>
          )}
        </div>
      </PageBody>
    </>
  );
}
