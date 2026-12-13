import { useQuery } from '@tanstack/react-query';
import { Boxes, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { PageBody, PageHeader } from '../../components/layout/PageHeader';
import { ProductFormDialog } from '../../components/products/ProductFormDialog';
import { StockBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Field';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { SkeletonRows, SortTh, Table, Td, Th, THead, Tr } from '../../components/ui/Table';
import { useCategories } from '../../hooks/queries';
import { useDebounced } from '../../hooks/useDebounced';
import { api, qs } from '../../lib/api';
import { formatMoney, formatPct, formatQty } from '../../lib/format';
import type { Paged, Product } from '../../lib/types';

type Sort = 'name' | 'sku' | 'stockQty' | 'priceCents';

export default function ProductsPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const categories = useCategories();
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [lowStock, setLowStock] = useState(false);
  const [active, setActive] = useState<'true' | 'false' | 'all'>('true');
  const [sort, setSort] = useState<Sort>('name');
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const q = useDebounced(search);

  const params = {
    search: q,
    categoryId,
    lowStock: lowStock || undefined,
    active,
    sort,
    order,
    page,
    pageSize: 25,
  };
  const products = useQuery({
    queryKey: ['products', params],
    queryFn: () => api<Paged<Product>>(`/products${qs(params)}`),
    placeholderData: (prev) => prev,
  });

  const resetPage =
    <T,>(fn: (v: T) => void) =>
    (v: T) => {
      fn(v);
      setPage(1);
    };

  return (
    <>
      <PageHeader
        title="Produtos"
        description={
          products.data
            ? `${formatQty(products.data.meta.total)} itens neste filtro`
            : 'Catálogo da loja'
        }
        actions={
          can('products:write') && (
            <Button
              variant="primary"
              icon={<Plus className="size-4" />}
              onClick={() => setCreating(true)}
            >
              Novo produto
            </Button>
          )
        }
      >
        <div className="relative w-full sm:w-80">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Buscar por nome, SKU ou código de barras"
            placeholder="Nome, SKU ou código de barras"
            value={search}
            onChange={(e) => resetPage(setSearch)(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          aria-label="Categoria"
          value={categoryId}
          onChange={(e) => resetPage(setCategoryId)(e.target.value)}
          className="w-auto"
        >
          <option value="">Todas as categorias</option>
          {categories.data?.data.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Situação"
          value={active}
          onChange={(e) => resetPage(setActive)(e.target.value as typeof active)}
          className="w-auto"
        >
          <option value="true">Ativos</option>
          <option value="false">Inativos</option>
          <option value="all">Ativos e inativos</option>
        </Select>
        <Button
          size="sm"
          aria-pressed={lowStock}
          onClick={() => resetPage(setLowStock)(!lowStock)}
          className={`h-9 ${lowStock ? 'border-sol !bg-sol font-semibold' : ''}`}
          icon={<span className={`size-2 ${lowStock ? 'bg-ink' : 'bg-sol'}`} aria-hidden />}
        >
          Abaixo do mínimo
        </Button>
      </PageHeader>

      <PageBody>
        <div className="border border-line bg-plane">
          {products.isError ? (
            <ErrorState error={products.error} onRetry={() => void products.refetch()} />
          ) : (
            <>
              <Table>
                <THead>
                  <tr>
                    <SortTh
                      label="SKU"
                      field="sku"
                      sort={sort}
                      order={order}
                      onSort={(f, o) => {
                        setSort(f);
                        setOrder(o);
                      }}
                    />
                    <SortTh
                      label="Produto"
                      field="name"
                      sort={sort}
                      order={order}
                      onSort={(f, o) => {
                        setSort(f);
                        setOrder(o);
                      }}
                    />
                    <Th>Categoria</Th>
                    <SortTh
                      label="Saldo"
                      field="stockQty"
                      sort={sort}
                      order={order}
                      onSort={(f, o) => {
                        setSort(f);
                        setOrder(o);
                      }}
                    />
                    <Th align="right">Custo médio</Th>
                    <SortTh
                      label="Preço"
                      field="priceCents"
                      sort={sort}
                      order={order}
                      onSort={(f, o) => {
                        setSort(f);
                        setOrder(o);
                      }}
                      align="right"
                    />
                    <Th align="right">Margem</Th>
                  </tr>
                </THead>
                <tbody
                  className={
                    products.isPlaceholderData ? 'opacity-60 transition-opacity' : undefined
                  }
                >
                  {products.isPending ? (
                    <SkeletonRows cols={7} />
                  ) : (
                    products.data.data.map((p) => {
                      const margin =
                        p.priceCents > 0 ? (p.priceCents - p.costCents) / p.priceCents : 0;
                      return (
                        <Tr key={p.id} interactive onClick={() => navigate(`/produtos/${p.id}`)}>
                          <Td className="num whitespace-nowrap text-ink-2">{p.sku}</Td>
                          <Td className="min-w-52">
                            <a
                              href={`/produtos/${p.id}`}
                              onClick={(e) => {
                                e.preventDefault();
                                navigate(`/produtos/${p.id}`);
                              }}
                              className={`font-medium hover:underline ${p.active ? '' : 'text-ink-3 line-through'}`}
                            >
                              {p.name}
                            </a>
                            {p.barcode && (
                              <div className="num text-[12.5px] text-ink-3">{p.barcode}</div>
                            )}
                          </Td>
                          <Td className="text-ink-2">{p.category.name}</Td>
                          <Td>
                            <StockBadge qty={p.stockQty} min={p.minStock} unit={p.unit} />
                          </Td>
                          <Td align="right" className="text-ink-2">
                            {formatMoney(p.costCents)}
                          </Td>
                          <Td align="right" className="font-medium">
                            {formatMoney(p.priceCents)}
                          </Td>
                          <Td align="right" className={margin < 0.2 ? 'text-verm' : 'text-ink-2'}>
                            {formatPct(margin)}
                          </Td>
                        </Tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
              {products.data?.data.length === 0 && (
                <EmptyState
                  icon={Boxes}
                  title={
                    q || categoryId || lowStock
                      ? 'Nenhum produto neste filtro'
                      : 'Nenhum produto cadastrado'
                  }
                  action={
                    q || categoryId || lowStock ? (
                      <Button
                        onClick={() => {
                          setSearch('');
                          setCategoryId('');
                          setLowStock(false);
                        }}
                      >
                        Limpar filtros
                      </Button>
                    ) : can('products:write') ? (
                      <Button variant="primary" onClick={() => setCreating(true)}>
                        Cadastrar o primeiro produto
                      </Button>
                    ) : undefined
                  }
                >
                  {q ? `Nada encontrado para "${q}". Tente parte do nome ou o código.` : undefined}
                </EmptyState>
              )}
              <Pagination meta={products.data?.meta} onPage={setPage} noun="produtos" />
            </>
          )}
        </div>
      </PageBody>

      <ProductFormDialog open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
