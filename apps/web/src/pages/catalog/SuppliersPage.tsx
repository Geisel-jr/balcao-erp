import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, Truck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../../auth/AuthProvider';
import { PageBody, PageHeader } from '../../components/layout/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { Button, IconButton } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Checkbox, Input, TextField } from '../../components/ui/Field';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { SkeletonRows, Table, Td, Th, THead, Tr } from '../../components/ui/Table';
import { useDebounced } from '../../hooks/useDebounced';
import { ApiError, api, qs } from '../../lib/api';
import { formatDocument } from '../../lib/document';
import { formatQty } from '../../lib/format';
import type { Paged, Supplier } from '../../lib/types';

export default function SuppliersPage() {
  const { can } = useAuth();
  const write = can('products:write');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null);
  const q = useDebounced(search);
  const params = { search: q, page, pageSize: 25 };
  const list = useQuery({
    queryKey: ['suppliers', params],
    queryFn: () => api<Paged<Supplier>>(`/suppliers${qs(params)}`),
    placeholderData: (p) => p,
  });

  return (
    <>
      <PageHeader
        title="Fornecedores"
        description={
          list.data ? `${formatQty(list.data.meta.total)} fornecedores` : 'Quem abastece a loja'
        }
        actions={
          write && (
            <Button
              variant="primary"
              icon={<Plus className="size-4" />}
              onClick={() => setEditing('new')}
            >
              Novo fornecedor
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
            aria-label="Buscar fornecedor"
            placeholder="Nome, CNPJ ou contato"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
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
                    <Th>Fornecedor</Th>
                    <Th>CNPJ / CPF</Th>
                    <Th>Contato</Th>
                    <Th align="right">Produtos</Th>
                    <Th align="right">Entradas</Th>
                    <Th>Situação</Th>
                    {write && (
                      <Th>
                        <span className="sr-only">Ações</span>
                      </Th>
                    )}
                  </tr>
                </THead>
                <tbody>
                  {list.isPending ? (
                    <SkeletonRows cols={write ? 7 : 6} />
                  ) : (
                    list.data.data.map((s) => (
                      <Tr key={s.id}>
                        <Td>
                          <div className="font-medium">{s.name}</div>
                          {s.email && <div className="text-[12.5px] text-ink-3">{s.email}</div>}
                        </Td>
                        <Td className="num text-ink-2">{formatDocument(s.document)}</Td>
                        <Td className="text-ink-2">
                          {s.contactName ?? '—'}
                          {s.phone && <div className="num text-[12.5px] text-ink-3">{s.phone}</div>}
                        </Td>
                        <Td align="right">{formatQty(s.productCount ?? 0)}</Td>
                        <Td align="right">{formatQty(s.purchaseCount ?? 0)}</Td>
                        <Td>
                          {s.active ? <Badge tone="mata">Ativo</Badge> : <Badge>Inativo</Badge>}
                        </Td>
                        {write && (
                          <Td align="right">
                            <IconButton label={`Editar ${s.name}`} onClick={() => setEditing(s)}>
                              <Pencil className="size-4" />
                            </IconButton>
                          </Td>
                        )}
                      </Tr>
                    ))
                  )}
                </tbody>
              </Table>
              {list.data?.data.length === 0 && (
                <EmptyState icon={Truck} title="Nenhum fornecedor encontrado" />
              )}
              <Pagination meta={list.data?.meta} onPage={setPage} noun="fornecedores" />
            </>
          )}
        </div>
      </PageBody>
      <SupplierDialog supplier={editing} onClose={() => setEditing(null)} />
    </>
  );
}

const empty = { name: '', document: '', contactName: '', phone: '', email: '', active: true };

function SupplierDialog({
  supplier,
  onClose,
}: {
  supplier: Supplier | 'new' | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const editing = supplier && supplier !== 'new' ? supplier : null;
  const [form, setForm] = useState(empty);
  useEffect(() => {
    setForm(
      editing
        ? {
            name: editing.name,
            document: editing.document ? formatDocument(editing.document) : '',
            contactName: editing.contactName ?? '',
            phone: editing.phone ?? '',
            email: editing.email ?? '',
            active: editing.active,
          }
        : empty,
    );
  }, [supplier, editing]);
  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: () =>
      editing
        ? api(`/suppliers/${editing.id}`, { method: 'PUT', json: form })
        : api('/suppliers', { method: 'POST', json: form }),
    onSuccess: () => {
      toast.success(editing ? 'Fornecedor atualizado' : 'Fornecedor cadastrado');
      void qc.invalidateQueries({ queryKey: ['suppliers'] });
      onClose();
    },
  });
  const err = save.error instanceof ApiError ? save.error : null;

  return (
    <Dialog
      open={supplier !== null}
      onClose={onClose}
      title={editing ? 'Editar fornecedor' : 'Novo fornecedor'}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="sup-form" loading={save.isPending}>
            Salvar
          </Button>
        </>
      }
    >
      <form
        id="sup-form"
        className="grid grid-cols-2 gap-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate();
        }}
        noValidate
      >
        <TextField
          wrapperClassName="col-span-2"
          label="Razão social ou nome"
          required
          autoFocus
          value={form.name}
          onChange={(e) => set('name', e.target.value)}
          error={err?.field('name')}
        />
        <TextField
          label="CNPJ ou CPF"
          value={form.document}
          onChange={(e) => set('document', e.target.value)}
          error={
            err?.field('document') ??
            (err?.code === 'CONFLICT' ? 'Documento já cadastrado em outro fornecedor' : undefined)
          }
          className="num"
          inputMode="numeric"
        />
        <TextField
          label="Telefone"
          value={form.phone}
          onChange={(e) => set('phone', e.target.value)}
          className="num"
          inputMode="tel"
        />
        <TextField
          label="Pessoa de contato"
          value={form.contactName}
          onChange={(e) => set('contactName', e.target.value)}
        />
        <TextField
          label="E-mail"
          type="email"
          value={form.email}
          onChange={(e) => set('email', e.target.value)}
          error={err?.field('email')}
        />
        {editing && (
          <Checkbox
            className="col-span-2"
            label="Ativo (aceita novas entradas)"
            checked={form.active}
            onChange={(e) => set('active', e.target.checked)}
          />
        )}
      </form>
    </Dialog>
  );
}
