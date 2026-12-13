import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '../../auth/AuthProvider';
import { PageBody, PageHeader } from '../../components/layout/PageHeader';
import { Button, IconButton } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { TextAreaField, TextField } from '../../components/ui/Field';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { SkeletonRows, Table, Td, Th, THead, Tr } from '../../components/ui/Table';
import { useCategories } from '../../hooks/queries';
import { ApiError, api, errorMessage } from '../../lib/api';
import { formatQty } from '../../lib/format';
import type { Category } from '../../lib/types';

export default function CategoriesPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const list = useCategories();
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const write = can('products:write');

  const remove = useMutation({
    mutationFn: (c: Category) => api(`/categories/${c.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Categoria excluída');
      void qc.invalidateQueries({ queryKey: ['categories'] });
      setDeleting(null);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <>
      <PageHeader
        title="Categorias"
        description="Agrupam os produtos nos filtros e nos relatórios"
        actions={
          write && (
            <Button
              variant="primary"
              icon={<Plus className="size-4" />}
              onClick={() => setEditing('new')}
            >
              Nova categoria
            </Button>
          )
        }
      />
      <PageBody>
        <div className="max-w-4xl border border-line bg-plane">
          {list.isError ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : (
            <>
              <Table>
                <THead>
                  <tr>
                    <Th>Nome</Th>
                    <Th>Descrição</Th>
                    <Th align="right">Produtos</Th>
                    {write && (
                      <Th>
                        <span className="sr-only">Ações</span>
                      </Th>
                    )}
                  </tr>
                </THead>
                <tbody>
                  {list.isPending ? (
                    <SkeletonRows cols={write ? 4 : 3} rows={6} />
                  ) : (
                    list.data.data.map((c) => (
                      <Tr key={c.id}>
                        <Td className="font-medium">{c.name}</Td>
                        <Td className="text-ink-3">{c.description ?? '—'}</Td>
                        <Td align="right">
                          <Link to={`/produtos`} className="hover:underline">
                            {formatQty(c.productCount)}
                          </Link>
                        </Td>
                        {write && (
                          <Td align="right" className="w-28 whitespace-nowrap">
                            <IconButton label={`Editar ${c.name}`} onClick={() => setEditing(c)}>
                              <Pencil className="size-4" />
                            </IconButton>
                            <IconButton
                              label={`Excluir ${c.name}`}
                              onClick={() => setDeleting(c)}
                              className="hover:text-verm"
                            >
                              <Trash2 className="size-4" />
                            </IconButton>
                          </Td>
                        )}
                      </Tr>
                    ))
                  )}
                </tbody>
              </Table>
              {list.data?.data.length === 0 && (
                <EmptyState
                  icon={Tags}
                  title="Nenhuma categoria"
                  action={
                    write && (
                      <Button variant="primary" onClick={() => setEditing('new')}>
                        Criar a primeira
                      </Button>
                    )
                  }
                >
                  Todo produto pertence a uma categoria. Crie as seções da loja: Mercearia, Bebidas,
                  Limpeza…
                </EmptyState>
              )}
            </>
          )}
        </div>
      </PageBody>

      <CategoryDialog category={editing} onClose={() => setEditing(null)} />
      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        size="sm"
        title={`Excluir "${deleting?.name}"?`}
        description={
          deleting?.productCount
            ? `Ela tem ${formatQty(deleting.productCount)} produtos. Mova-os para outra categoria antes de excluir.`
            : 'A categoria está vazia e pode ser excluída.'
        }
        footer={
          <>
            <Button onClick={() => setDeleting(null)}>Voltar</Button>
            <Button
              variant="danger"
              disabled={Boolean(deleting?.productCount)}
              loading={remove.isPending}
              onClick={() => deleting && remove.mutate(deleting)}
            >
              Excluir
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">Esta ação fica registrada na auditoria.</p>
      </Dialog>
    </>
  );
}

function CategoryDialog({
  category,
  onClose,
}: {
  category: Category | 'new' | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const editing = category && category !== 'new' ? category : null;

  useEffect(() => {
    setName(editing?.name ?? '');
    setDescription(editing?.description ?? '');
  }, [category, editing]);

  const save = useMutation({
    mutationFn: () =>
      editing
        ? api(`/categories/${editing.id}`, { method: 'PUT', json: { name, description } })
        : api('/categories', { method: 'POST', json: { name, description } }),
    onSuccess: () => {
      toast.success(editing ? 'Categoria atualizada' : 'Categoria criada');
      void qc.invalidateQueries({ queryKey: ['categories'] });
      onClose();
    },
  });
  const err = save.error instanceof ApiError ? save.error : null;

  return (
    <Dialog
      open={category !== null}
      onClose={onClose}
      size="sm"
      title={editing ? 'Editar categoria' : 'Nova categoria'}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="cat-form" loading={save.isPending}>
            Salvar
          </Button>
        </>
      }
    >
      <form
        id="cat-form"
        className="flex flex-col gap-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate();
        }}
        noValidate
      >
        <TextField
          label="Nome"
          required
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={
            err?.field('name') ??
            (err?.code === 'CONFLICT' ? 'Já existe uma categoria com esse nome' : undefined)
          }
        />
        <TextAreaField
          label="Descrição"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
        />
      </form>
    </Dialog>
  );
}
