import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../../auth/AuthProvider';
import { PageBody, PageHeader } from '../../components/layout/PageHeader';
import { Button, IconButton } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { SelectField, TextField } from '../../components/ui/Field';
import { ErrorState, Skeleton } from '../../components/ui/States';
import { ApiError, api, errorMessage } from '../../lib/api';
import { formatQty } from '../../lib/format';
import type { PermissionInfo, PermissionKey, Role } from '../../lib/types';

export default function RolesPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api<{ data: Role[] }>('/roles') });
  const perms = useQuery({
    queryKey: ['permissions'],
    queryFn: () => api<{ data: PermissionInfo[] }>('/permissions'),
    staleTime: Infinity,
  });
  const [draft, setDraft] = useState<Record<string, Set<PermissionKey>>>({});
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Role | null>(null);

  useEffect(() => {
    if (roles.data)
      setDraft(Object.fromEntries(roles.data.data.map((r) => [r.id, new Set(r.permissions)])));
  }, [roles.data]);

  const changed = useMemo(
    () =>
      (roles.data?.data ?? []).filter((r) => {
        const d = draft[r.id];
        return d && (d.size !== r.permissions.length || r.permissions.some((p) => !d.has(p)));
      }),
    [roles.data, draft],
  );

  const groups = useMemo(() => {
    const map = new Map<string, PermissionInfo[]>();
    for (const p of perms.data?.data ?? []) map.set(p.group, [...(map.get(p.group) ?? []), p]);
    return [...map];
  }, [perms.data]);

  const save = useMutation({
    mutationFn: async () => {
      for (const r of changed)
        await api(`/roles/${r.id}/permissions`, {
          method: 'PUT',
          json: { keys: [...draft[r.id]!] },
        });
    },
    onSuccess: () => {
      toast.success('Permissões salvas', {
        description: 'Valem a partir da próxima ação de cada usuário.',
      });
      void qc.invalidateQueries({ queryKey: ['roles'] });
      void qc.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
    onError: (err) => {
      toast.error(errorMessage(err));
      void qc.invalidateQueries({ queryKey: ['roles'] });
    },
  });

  const remove = useMutation({
    mutationFn: (r: Role) => api(`/roles/${r.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Perfil excluído');
      setDeleting(null);
      void qc.invalidateQueries({ queryKey: ['roles'] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const toggle = (roleId: string, key: PermissionKey) =>
    setDraft((d) => {
      const next = new Set(d[roleId]);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return { ...d, [roleId]: next };
    });

  if (roles.isError) return <ErrorState error={roles.error} onRetry={() => void roles.refetch()} />;
  const list = roles.data?.data ?? [];

  return (
    <>
      <PageHeader
        title="Perfis de acesso"
        description="As permissões são dados, não código: mudanças valem na próxima ação de cada usuário."
        actions={
          <>
            <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
              Novo perfil
            </Button>
            <Button
              variant="primary"
              disabled={changed.length === 0}
              loading={save.isPending}
              onClick={() => save.mutate()}
            >
              {changed.length
                ? `Salvar ${changed.length === 1 ? '1 perfil' : `${changed.length} perfis`}`
                : 'Nada a salvar'}
            </Button>
          </>
        }
      />
      <PageBody>
        {!roles.data || !perms.data ? (
          <Skeleton className="h-[480px]" />
        ) : (
          <div className="overflow-x-auto border border-line bg-plane">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line-strong bg-wash">
                  <th
                    scope="col"
                    className="sticky left-0 z-[1] bg-wash px-4 py-3 text-left text-[12.5px] font-semibold text-ink-2"
                  >
                    Permissão
                  </th>
                  {list.map((r) => (
                    <th
                      key={r.id}
                      scope="col"
                      className="min-w-32 border-l border-line px-3 py-3 text-center align-top"
                    >
                      <div className="flex items-start justify-center gap-1">
                        <span>
                          <span className="block font-semibold">{r.label}</span>
                          <span className="block text-[12px] font-normal text-ink-3">
                            {formatQty(r.userCount)} {r.userCount === 1 ? 'usuário' : 'usuários'}
                            {r.id === user?.role.id && ' · seu'}
                          </span>
                        </span>
                        {r.userCount === 0 && (
                          <IconButton
                            label={`Excluir perfil ${r.label}`}
                            className="-mt-1 size-7 hover:text-verm"
                            onClick={() => setDeleting(r)}
                          >
                            <Trash2 className="size-3.5" />
                          </IconButton>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map(([group, items]) => (
                  <Fragment key={group}>
                    <tr className="border-b border-line bg-paper/60">
                      <th
                        scope="colgroup"
                        colSpan={list.length + 1}
                        className="sticky left-0 px-4 py-2 text-left text-[12.5px] font-semibold text-ink-2"
                      >
                        {group}
                      </th>
                    </tr>
                    {items.map((p) => (
                      <tr key={p.key} className="border-b border-line hover:bg-ultra-50/40">
                        <th
                          scope="row"
                          className="sticky left-0 z-[1] bg-plane px-4 py-2.5 text-left font-normal"
                        >
                          <span className="block">{p.label}</span>
                          <code className="num text-[12px] text-ink-3">{p.key}</code>
                        </th>
                        {list.map((r) => {
                          const on = draft[r.id]?.has(p.key) ?? false;
                          const was = r.permissions.includes(p.key);
                          return (
                            <td
                              key={r.id}
                              className={`border-l border-line text-center ${on !== was ? 'bg-sol-50' : ''}`}
                            >
                              <input
                                type="checkbox"
                                className="size-[18px] cursor-pointer"
                                checked={on}
                                onChange={() => toggle(r.id, p.key)}
                                aria-label={`${p.label} para ${r.label}`}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
            {changed.length > 0 && (
              <p className="border-t border-line bg-sol-50 px-4 py-2.5 text-[13px] text-sol-ink">
                Células destacadas foram alteradas e ainda não foram salvas.
              </p>
            )}
          </div>
        )}
      </PageBody>

      <NewRoleDialog open={creating} onClose={() => setCreating(false)} roles={list} />
      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        size="sm"
        title={`Excluir o perfil "${deleting?.label}"?`}
        description="Nenhum usuário usa este perfil. A exclusão fica na auditoria."
        footer={
          <>
            <Button onClick={() => setDeleting(null)}>Voltar</Button>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={() => deleting && remove.mutate(deleting)}
            >
              Excluir perfil
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">
          Os perfis padrão podem ser recriados pelo seed de demonstração.
        </p>
      </Dialog>
    </>
  );
}

function NewRoleDialog({
  open,
  onClose,
  roles,
}: {
  open: boolean;
  onClose: () => void;
  roles: Role[];
}) {
  const qc = useQueryClient();
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [base, setBase] = useState('');
  useEffect(() => {
    if (open) {
      setLabel('');
      setDescription('');
      setBase('');
    }
  }, [open]);

  const save = useMutation({
    mutationFn: () => {
      const name = label
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
      const keys = roles.find((r) => r.id === base)?.permissions ?? [];
      return api('/roles', { method: 'POST', json: { name, label, description, keys } });
    },
    onSuccess: () => {
      toast.success('Perfil criado', { description: 'Ajuste as permissões na matriz.' });
      void qc.invalidateQueries({ queryKey: ['roles'] });
      onClose();
    },
  });
  const err = save.error instanceof ApiError ? save.error : null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title="Novo perfil"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="role-form" loading={save.isPending}>
            Criar perfil
          </Button>
        </>
      }
    >
      <form
        id="role-form"
        className="flex flex-col gap-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate();
        }}
        noValidate
      >
        <TextField
          label="Nome do perfil"
          required
          autoFocus
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Ex.: Caixa do turno da noite"
          error={
            err?.field('label') ??
            err?.field('name') ??
            (err?.code === 'CONFLICT' ? 'Já existe um perfil com esse nome' : undefined)
          }
        />
        <TextField
          label="Descrição"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <SelectField
          label="Começar com as permissões de"
          value={base}
          onChange={(e) => setBase(e.target.value)}
        >
          <option value="">Nenhuma (perfil vazio)</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </SelectField>
      </form>
    </Dialog>
  );
}
