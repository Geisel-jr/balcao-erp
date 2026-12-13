import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, Users } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../../auth/AuthProvider';
import { PageBody, PageHeader } from '../../components/layout/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { Button, IconButton } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Checkbox, Input, Select, SelectField, TextField } from '../../components/ui/Field';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { SkeletonRows, Table, Td, Th, THead, Tr } from '../../components/ui/Table';
import { useDebounced } from '../../hooks/useDebounced';
import { ApiError, api, errorMessage, qs } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { AppUser, Paged, Role } from '../../lib/types';

export default function UsersPage() {
  const { user: me } = useAuth();
  const [search, setSearch] = useState('');
  const [roleId, setRoleId] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<AppUser | 'new' | null>(null);
  const q = useDebounced(search);
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api<{ data: Role[] }>('/roles') });
  const params = { search: q, roleId, page, pageSize: 25 };
  const list = useQuery({
    queryKey: ['users', params],
    queryFn: () => api<Paged<AppUser>>(`/users${qs(params)}`),
    placeholderData: (p) => p,
  });

  return (
    <>
      <PageHeader
        title="Usuários"
        description="Quem acessa o sistema e com qual perfil"
        actions={
          <Button
            variant="primary"
            icon={<Plus className="size-4" />}
            onClick={() => setEditing('new')}
          >
            Novo usuário
          </Button>
        }
      >
        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Buscar usuário"
            placeholder="Nome ou e-mail"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <Select
          aria-label="Perfil"
          value={roleId}
          onChange={(e) => {
            setRoleId(e.target.value);
            setPage(1);
          }}
          className="w-auto"
        >
          <option value="">Todos os perfis</option>
          {roles.data?.data.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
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
                    <Th>Nome</Th>
                    <Th>Perfil</Th>
                    <Th>Situação</Th>
                    <Th>Último acesso</Th>
                    <Th>
                      <span className="sr-only">Ações</span>
                    </Th>
                  </tr>
                </THead>
                <tbody>
                  {list.isPending ? (
                    <SkeletonRows cols={5} rows={6} />
                  ) : (
                    list.data.data.map((u) => (
                      <Tr key={u.id}>
                        <Td>
                          <div className="font-medium">
                            {u.name}{' '}
                            {u.id === me?.id && (
                              <span className="text-[12.5px] font-normal text-ink-3">(você)</span>
                            )}
                          </div>
                          <div className="text-[12.5px] text-ink-3">{u.email}</div>
                        </Td>
                        <Td>
                          <Badge tone={u.role.name === 'ADMIN' ? 'ink' : 'ultra'}>
                            {u.role.label}
                          </Badge>
                        </Td>
                        <Td>
                          {u.active ? <Badge tone="mata">Ativo</Badge> : <Badge>Desativado</Badge>}
                        </Td>
                        <Td className="num text-ink-2">
                          {u.lastLoginAt ? (
                            formatDateTime(u.lastLoginAt)
                          ) : (
                            <span className="text-ink-3">nunca entrou</span>
                          )}
                        </Td>
                        <Td align="right">
                          <IconButton label={`Editar ${u.name}`} onClick={() => setEditing(u)}>
                            <Pencil className="size-4" />
                          </IconButton>
                        </Td>
                      </Tr>
                    ))
                  )}
                </tbody>
              </Table>
              {list.data?.data.length === 0 && (
                <EmptyState icon={Users} title="Nenhum usuário neste filtro" />
              )}
              <Pagination meta={list.data?.meta} onPage={setPage} noun="usuários" />
            </>
          )}
        </div>
      </PageBody>
      <UserDialog
        user={editing}
        roles={roles.data?.data ?? []}
        onClose={() => setEditing(null)}
        self={editing !== 'new' && editing?.id === me?.id}
      />
    </>
  );
}

function UserDialog({
  user,
  roles,
  onClose,
  self,
}: {
  user: AppUser | 'new' | null;
  roles: Role[];
  onClose: () => void;
  self: boolean;
}) {
  const qc = useQueryClient();
  const editing = user && user !== 'new' ? user : null;
  const [form, setForm] = useState({ name: '', email: '', roleId: '', active: true, password: '' });
  useEffect(() => {
    setForm({
      name: editing?.name ?? '',
      email: editing?.email ?? '',
      roleId: editing?.role.id ?? '',
      active: editing?.active ?? true,
      password: '',
    });
  }, [user, editing]);
  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name,
        email: form.email,
        roleId: form.roleId,
        active: form.active,
        ...(form.password && { password: form.password }),
      };
      return editing
        ? api(`/users/${editing.id}`, { method: 'PUT', json: body })
        : api('/users', { method: 'POST', json: body });
    },
    onSuccess: () => {
      toast.success(editing ? 'Usuário atualizado' : 'Usuário criado', {
        description: editing
          ? undefined
          : 'Passe a senha inicial para a pessoa por um canal seguro.',
      });
      void qc.invalidateQueries({ queryKey: ['users'] });
      void qc.invalidateQueries({ queryKey: ['roles'] });
      onClose();
    },
    onError: (err) => {
      if (!(err instanceof ApiError && err.code === 'VALIDATION')) toast.error(errorMessage(err));
    },
  });
  const err = save.error instanceof ApiError ? save.error : null;

  return (
    <Dialog
      open={user !== null}
      onClose={onClose}
      title={editing ? `Editar ${editing.name}` : 'Novo usuário'}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="user-form" loading={save.isPending}>
            Salvar
          </Button>
        </>
      }
    >
      <form
        id="user-form"
        className="grid grid-cols-2 gap-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate();
        }}
        noValidate
      >
        <TextField
          wrapperClassName="col-span-2"
          label="Nome"
          required
          autoFocus
          value={form.name}
          onChange={(e) => set('name', e.target.value)}
          error={err?.field('name')}
        />
        <TextField
          label="E-mail"
          type="email"
          required
          value={form.email}
          onChange={(e) => set('email', e.target.value)}
          error={
            err?.field('email') ??
            (err?.code === 'CONFLICT' && err.message.includes('registro')
              ? 'E-mail já usado por outro usuário'
              : undefined)
          }
        />
        <SelectField
          label="Perfil"
          required
          value={form.roleId}
          onChange={(e) => set('roleId', e.target.value)}
          error={err?.field('roleId')}
          hint={self ? 'Cuidado: mudar o próprio perfil pode tirar seu acesso.' : undefined}
        >
          <option value="">Selecione…</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </SelectField>
        <TextField
          wrapperClassName="col-span-2"
          label={editing ? 'Nova senha' : 'Senha inicial'}
          type="password"
          autoComplete="new-password"
          required={!editing}
          value={form.password}
          onChange={(e) => set('password', e.target.value)}
          error={err?.field('password')}
          hint={editing ? 'Deixe em branco para manter a senha atual.' : 'Mínimo de 8 caracteres.'}
        />
        {editing && (
          <Checkbox
            className="col-span-2"
            label="Ativo (pode entrar no sistema)"
            checked={form.active}
            disabled={self}
            onChange={(e) => set('active', e.target.checked)}
          />
        )}
      </form>
    </Dialog>
  );
}
